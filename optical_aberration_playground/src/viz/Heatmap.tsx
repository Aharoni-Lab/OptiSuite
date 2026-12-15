import { useEffect, useRef, useState } from 'react';
import { COLORMAPS, type ColormapName } from './colormaps';
import { niceTicks, fmt } from './format';

export interface Overlay {
  circles?: { x: number; y: number; r: number; color?: string; dash?: boolean; label?: string }[];
  points?: { x: number; y: number; color?: string; r?: number }[];
  lines?: { x1: number; y1: number; x2: number; y2: number; color?: string; dash?: boolean; width?: number }[];
  texts?: { x: number; y: number; text: string; color?: string }[];
  scatter?: { pts: ArrayLike<number>; color?: string };
}

export interface HeatmapProps {
  data: ArrayLike<number>;
  nx: number; ny: number;
  cmap?: ColormapName;
  vmin?: number; vmax?: number;
  symmetric?: boolean;
  log?: boolean; logDecades?: number;
  extent?: [number, number, number, number]; // x0, x1, y0, y1 (physical)
  origin?: 'lower' | 'upper';
  xLabel?: string; yLabel?: string; cLabel?: string;
  axes?: boolean; colorbar?: boolean;
  overlay?: Overlay;
  unit?: string; valueScale?: number;
  maxWidth?: number;
  aspect?: number;   // height/width of the plot area, default from extent
  smooth?: boolean;
  nanColor?: string;
  onPointer?: (x: number, y: number, kind: 'down' | 'move' | 'up') => void;
  title?: string;
  rgb?: [ArrayLike<number>, ArrayLike<number>, ArrayLike<number>]; // optional RGB image (0..1)
}

export function Heatmap(p: HeatmapProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(300);
  const [hover, setHover] = useState<string | null>(null);
  const dragging = useRef(false);
  const axes = p.axes ?? !!p.extent;
  const colorbar = p.colorbar ?? true;
  const ext = p.extent ?? [0, p.nx, 0, p.ny];
  const aspect = p.aspect ?? Math.abs((ext[3] - ext[2]) / (ext[1] - ext[0]));
  const m = { l: axes ? 44 : 4, r: colorbar ? 58 : 4, t: p.title ? 18 : 6, b: axes ? 32 : 4 };
  const maxW = p.maxWidth ?? 520;
  const W = Math.min(maxW, width);
  const plotW = Math.max(40, W - m.l - m.r);
  const plotH = plotW * aspect;
  const H = plotH + m.t + m.b;

  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver((e) => setWidth(Math.floor(e[0].contentRect.width)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  // compute value range
  let vmin = p.vmin, vmax = p.vmax;
  if (vmin === undefined || vmax === undefined) {
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < p.data.length; i++) { const v = p.data[i]; if (!isNaN(v)) { if (v < mn) mn = v; if (v > mx) mx = v; } }
    if (!isFinite(mn)) { mn = 0; mx = 1; }
    if (p.symmetric) { const a = Math.max(Math.abs(mn), Math.abs(mx)) || 1e-12; mn = -a; mx = a; }
    if (mx === mn) { mx = mn + 1e-12; }
    vmin = vmin ?? mn; vmax = vmax ?? mx;
  }
  const decades = p.logDecades ?? 4;

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = Math.max(2, window.devicePixelRatio || 1);
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    c.style.width = `${W}px`; c.style.height = `${H}px`;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const style = getComputedStyle(c);
    const fg = style.getPropertyValue('--fg').trim() || '#222';
    const muted = style.getPropertyValue('--muted').trim() || '#777';
    const nan = p.nanColor ?? (style.getPropertyValue('--plot-bg').trim() || '#00000000');
    // image
    const off = document.createElement('canvas');
    off.width = p.nx; off.height = p.ny;
    const octx = off.getContext('2d')!;
    const img = octx.createImageData(p.nx, p.ny);
    const L = COLORMAPS[p.cmap ?? 'inferno'];
    const lo = vmin!, hi = vmax!;
    const logMax = Math.log10(Math.max(hi, 1e-300));
    for (let i = 0; i < p.ny; i++) {
      const row = p.origin === 'upper' ? i : p.ny - 1 - i;
      for (let j = 0; j < p.nx; j++) {
        const k = (i * p.nx + j) * 4;
        if (p.rgb) {
          const idx = row * p.nx + j;
          img.data[k] = 255 * clamp01(p.rgb[0][idx]); img.data[k + 1] = 255 * clamp01(p.rgb[1][idx]); img.data[k + 2] = 255 * clamp01(p.rgb[2][idx]); img.data[k + 3] = 255;
          continue;
        }
        const v = p.data[row * p.nx + j];
        if (isNaN(v)) { img.data[k + 3] = 0; continue; }
        let t: number;
        if (p.log) t = 1 + (Math.log10(Math.max(v, 1e-300)) - logMax) / decades;
        else t = (v - lo) / (hi - lo);
        const ci = Math.round(255 * clamp01(t)) * 3;
        img.data[k] = L[ci]; img.data[k + 1] = L[ci + 1]; img.data[k + 2] = L[ci + 2]; img.data[k + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    if (nan && nan !== '#00000000') { ctx.fillStyle = nan; ctx.fillRect(m.l, m.t, plotW, plotH); }
    ctx.imageSmoothingEnabled = !!p.smooth;
    ctx.drawImage(off, m.l, m.t, plotW, plotH);
    // overlays (physical coords → canvas)
    const X = (x: number) => m.l + ((x - ext[0]) / (ext[1] - ext[0])) * plotW;
    const Y = (y: number) => m.t + (1 - (y - ext[2]) / (ext[3] - ext[2])) * plotH;
    ctx.save();
    ctx.beginPath(); ctx.rect(m.l, m.t, plotW, plotH); ctx.clip();
    const o = p.overlay;
    if (o?.scatter) {
      ctx.fillStyle = o.scatter.color ?? '#fff';
      for (let k = 0; k < o.scatter.pts.length; k += 2) ctx.fillRect(X(o.scatter.pts[k]) - 0.8, Y(o.scatter.pts[k + 1]) - 0.8, 1.6, 1.6);
    }
    o?.circles?.forEach((cc) => {
      ctx.beginPath(); ctx.strokeStyle = cc.color ?? '#fff'; ctx.lineWidth = 1;
      ctx.setLineDash(cc.dash ? [4, 3] : []);
      ctx.ellipse(X(cc.x), Y(cc.y), Math.abs(X(cc.x + cc.r) - X(cc.x)), Math.abs(Y(cc.y + cc.r) - Y(cc.y)), 0, 0, 2 * Math.PI);
      ctx.stroke();
      if (cc.label) { ctx.fillStyle = cc.color ?? '#fff'; ctx.font = '10px var(--font-ui, sans-serif)'; ctx.fillText(cc.label, X(cc.x + cc.r * 0.72) + 2, Y(cc.y + cc.r * 0.72) - 2); }
    });
    o?.lines?.forEach((l) => {
      ctx.beginPath(); ctx.strokeStyle = l.color ?? '#fff'; ctx.lineWidth = l.width ?? 1; ctx.setLineDash(l.dash ? [4, 3] : []);
      ctx.moveTo(X(l.x1), Y(l.y1)); ctx.lineTo(X(l.x2), Y(l.y2)); ctx.stroke();
    });
    ctx.setLineDash([]);
    o?.points?.forEach((pt) => { ctx.beginPath(); ctx.fillStyle = pt.color ?? '#fff'; ctx.arc(X(pt.x), Y(pt.y), pt.r ?? 3, 0, 2 * Math.PI); ctx.fill(); });
    o?.texts?.forEach((t) => { ctx.fillStyle = t.color ?? '#fff'; ctx.font = '10px sans-serif'; ctx.fillText(t.text, X(t.x), Y(t.y)); });
    ctx.restore();
    // axes
    ctx.fillStyle = fg; ctx.strokeStyle = muted; ctx.lineWidth = 1;
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
    if (p.title) { ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.fillText(p.title, m.l, 12); }
    if (axes) {
      ctx.strokeRect(m.l + 0.5, m.t + 0.5, plotW, plotH);
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      for (const t of niceTicks(Math.min(ext[0], ext[1]), Math.max(ext[0], ext[1]), Math.max(3, Math.floor(plotW / 60)))) {
        const x = X(t);
        ctx.beginPath(); ctx.moveTo(x, m.t + plotH); ctx.lineTo(x, m.t + plotH + 3); ctx.stroke();
        ctx.fillText(fmt(t), x, m.t + plotH + 13);
      }
      ctx.textAlign = 'right';
      for (const t of niceTicks(Math.min(ext[2], ext[3]), Math.max(ext[2], ext[3]), Math.max(3, Math.floor(plotH / 45)))) {
        const y = Y(t);
        ctx.beginPath(); ctx.moveTo(m.l - 3, y); ctx.lineTo(m.l, y); ctx.stroke();
        ctx.fillText(fmt(t), m.l - 5, y + 3);
      }
      ctx.fillStyle = fg; ctx.textAlign = 'center';
      if (p.xLabel) ctx.fillText(p.xLabel, m.l + plotW / 2, H - 4);
      if (p.yLabel) { ctx.save(); ctx.translate(10, m.t + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(p.yLabel, 0, 0); ctx.restore(); }
    }
    if (colorbar && !p.rgb) {
      const cx = W - m.r + 8, cw = 9;
      for (let i = 0; i < plotH; i++) {
        const t = 1 - i / plotH;
        const ci = Math.round(255 * t) * 3;
        ctx.fillStyle = `rgb(${L[ci]},${L[ci + 1]},${L[ci + 2]})`;
        ctx.fillRect(cx, m.t + i, cw, 1.5);
      }
      ctx.strokeStyle = muted; ctx.strokeRect(cx + 0.5, m.t + 0.5, cw, plotH);
      ctx.fillStyle = muted; ctx.textAlign = 'left';
      const s = p.valueScale ?? 1;
      if (p.log) {
        for (let d = 0; d <= decades; d++) {
          const y = m.t + (d / decades) * plotH;
          ctx.fillText(d === 0 ? '1' : `1e-${d}`, cx + cw + 3, y + 3);
        }
      } else {
        for (const t of niceTicks(lo * s, hi * s, Math.max(3, Math.floor(plotH / 40)))) {
          const y = m.t + (1 - (t / s - lo) / (hi - lo)) * plotH;
          ctx.fillText(fmt(t), cx + cw + 3, y + 3);
        }
      }
      if (p.cLabel) { ctx.save(); ctx.translate(W - 4, m.t + plotH / 2); ctx.rotate(Math.PI / 2); ctx.textAlign = 'center'; ctx.fillStyle = fg; ctx.fillText(p.cLabel, 0, 0); ctx.restore(); }
    }
  });

  const toPhys = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const px = e.clientX - r.left - m.l, py = e.clientY - r.top - m.t;
    const x = ext[0] + (px / plotW) * (ext[1] - ext[0]);
    const y = ext[2] + (1 - py / plotH) * (ext[3] - ext[2]);
    const j = Math.floor((px / plotW) * p.nx), i = Math.floor((py / plotH) * p.ny);
    const row = p.origin === 'upper' ? i : p.ny - 1 - i;
    const inside = j >= 0 && i >= 0 && j < p.nx && i < p.ny;
    const v = inside ? p.data[row * p.nx + j] : NaN;
    return { x, y, v, inside };
  };

  return (
    <div ref={wrap} className="heatmap" style={{ position: 'relative', width: '100%' }}>
      <canvas
        ref={canvas}
        onPointerDown={(e) => { if (!p.onPointer) return; const q = toPhys(e); dragging.current = true; (e.target as Element).setPointerCapture(e.pointerId); p.onPointer(q.x, q.y, 'down'); }}
        onPointerUp={(e) => { if (dragging.current && p.onPointer) { const q = toPhys(e); p.onPointer(q.x, q.y, 'up'); } dragging.current = false; }}
        onPointerMove={(e) => {
          const q = toPhys(e);
          if (dragging.current && p.onPointer) p.onPointer(q.x, q.y, 'move');
          if (!q.inside) { setHover(null); return; }
          const s = p.valueScale ?? 1;
          setHover(`x ${fmt(q.x)}  y ${fmt(q.y)}  ${p.rgb ? '' : `v ${isNaN(q.v) ? '—' : fmt(q.v * s)}${p.unit ? ' ' + p.unit : ''}`}`);
        }}
        onPointerLeave={() => setHover(null)}
        style={{ cursor: p.onPointer ? 'crosshair' : 'default', touchAction: p.onPointer ? 'none' : 'auto' }}
      />
      {hover && <div className="readout">{hover}</div>}
    </div>
  );
}

function clamp01(v: number) { return v < 0 ? 0 : v > 1 ? 1 : v; }
