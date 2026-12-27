import { useEffect, useRef, useState, type ReactElement } from 'react';
import { niceTicks, fmt, sup } from './format';
import { SERIES } from './colormaps';

export interface Series {
  x: ArrayLike<number>; y: ArrayLike<number>;
  label?: string; color?: string; dash?: string; width?: number;
  scatter?: boolean; area?: boolean;
}

export interface LinePlotProps {
  series: Series[];
  xLabel?: string; yLabel?: string;
  xRange?: [number, number]; yRange?: [number, number];
  logY?: boolean; logX?: boolean;
  vlines?: { x: number; label?: string; color?: string; dash?: string }[];
  hlines?: { y: number; label?: string; color?: string; dash?: string }[];
  height?: number;
  legend?: 'tr' | 'tl' | 'br' | 'bl' | 'none';
  aspectEqual?: boolean;
  onClick?: (x: number, y: number) => void;
  title?: string;
}

export function LinePlot(p: LinePlotProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [hx, setHx] = useState<number | null>(null);
  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver((e) => setWidth(Math.floor(e[0].contentRect.width)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  const H = p.height ?? 200;
  const longest = Math.max(0, ...(p.yRange && !p.logY ? tickLabels(niceTicks(p.yRange[0], p.yRange[1], 5)) : []).map((t) => t.length));
  const m = { l: Math.max(48, 24 + longest * 6), r: 10, t: p.title ? 20 : 8, b: 32 };
  const W = Math.max(120, width);
  const pw = W - m.l - m.r, ph = H - m.t - m.b;

  let [x0, x1] = p.xRange ?? [Infinity, -Infinity];
  let [y0, y1] = p.yRange ?? [Infinity, -Infinity];
  if (!p.xRange || !p.yRange) {
    for (const s of p.series) for (let i = 0; i < s.x.length; i++) {
      const xv = s.x[i], yv = s.y[i];
      if (!isFinite(xv) || !isFinite(yv)) continue;
      if (p.logY && yv <= 0) continue;
      if (!p.xRange) { x0 = Math.min(x0, xv); x1 = Math.max(x1, xv); }
      if (!p.yRange) { y0 = Math.min(y0, yv); y1 = Math.max(y1, yv); }
    }
    if (!isFinite(x0)) { x0 = 0; x1 = 1; }
    if (!isFinite(y0)) { y0 = 0; y1 = 1; }
    if (y1 === y0) { y1 = y0 + 1; }
    if (x1 === x0) { x1 = x0 + 1; }
    if (!p.yRange && !p.logY) { const pad = (y1 - y0) * 0.05; y0 -= pad; y1 += pad; }
  }
  if (!isFinite(y0) || !isFinite(y1) || y1 <= y0) { y0 = 0; y1 = 1; }
  if (!isFinite(x0) || !isFinite(x1) || x1 <= x0) { x0 = 0; x1 = 1; }
  if (p.aspectEqual) {
    const sx = (x1 - x0) / pw, sy = (y1 - y0) / ph;
    if (sx > sy) { const c = (y0 + y1) / 2, h = (sx * ph) / 2; y0 = c - h; y1 = c + h; }
    else { const c = (x0 + x1) / 2, h = (sy * pw) / 2; x0 = c - h; x1 = c + h; }
  }
  const ly = (v: number) => (p.logY ? Math.log10(Math.max(v, 1e-300)) : v);
  const lx = (v: number) => (p.logX ? Math.log10(Math.max(v, 1e-300)) : v);
  const Y0 = ly(y0), Y1 = ly(y1), X0 = lx(x0), X1 = lx(x1);
  const X = (v: number) => m.l + ((lx(v) - X0) / (X1 - X0)) * pw;
  const Y = (v: number) => m.t + (1 - (ly(v) - Y0) / (Y1 - Y0)) * ph;
  const xt = p.logX ? logTicks(x0, x1) : niceTicks(x0, x1, Math.max(3, Math.floor(pw / 70)));
  const yt = p.logY ? logTicks(y0, y1) : niceTicks(y0, y1, Math.max(3, Math.floor(ph / 40)));

  const xl = p.logX ? xt.map(powerLabel) : tickLabels(xt), yl = p.logY ? yt.map(powerLabel) : tickLabels(yt);

  const paths = p.series.map((s, si) => {
    const color = s.color ?? SERIES[si % SERIES.length];
    if (s.scatter) {
      const pts: ReactElement[] = [];
      for (let i = 0; i < s.x.length; i++) {
        if (!isFinite(s.x[i]) || !isFinite(s.y[i])) continue;
        pts.push(<circle key={i} cx={X(s.x[i])} cy={Y(s.y[i])} r={s.width ?? 1.6} fill={color} />);
      }
      return <g key={si}>{pts}</g>;
    }
    let d = '';
    let pen = false;
    for (let i = 0; i < s.x.length; i++) {
      const xv = s.x[i], yv = s.y[i];
      if (!isFinite(xv) || !isFinite(yv) || (p.logY && yv <= 0)) { pen = false; continue; }
      const cx = X(xv), cy = Math.max(m.t - 2, Math.min(m.t + ph + 2, Y(yv)));
      d += `${pen ? 'L' : 'M'}${cx.toFixed(2)},${cy.toFixed(2)}`;
      pen = true;
    }
    return <path key={si} d={d} fill="none" stroke={color} strokeWidth={s.width ?? 1.6} strokeDasharray={s.dash} />;
  });

  // hover readout
  let readout: ReactElement | null = null;
  if (hx !== null) {
    const xv = p.logX ? Math.pow(10, X0 + ((hx - m.l) / pw) * (X1 - X0)) : x0 + ((hx - m.l) / pw) * (x1 - x0);
    const vals = p.series.filter((s) => !s.scatter && s.label).map((s) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < s.x.length; i++) { const dd = Math.abs(s.x[i] - xv); if (dd < bd) { bd = dd; best = i; } }
      return `${s.label}: ${fmt(s.y[best])}`;
    });
    readout = (
      <g pointerEvents="none">
        <line x1={hx} x2={hx} y1={m.t} y2={m.t + ph} stroke="var(--muted)" strokeDasharray="2 2" />
        <text x={Math.min(hx + 6, W - 150)} y={m.t + 12} className="plot-readout">{`x ${fmt(xv)}${vals.length ? '  ' + vals.join('  ') : ''}`}</text>
      </g>
    );
  }

  const legendItems = p.series.filter((s) => s.label);
  const legPos = p.legend ?? 'tr';
  const legX = legPos.endsWith('r') ? m.l + pw - 6 : m.l + 8;
  const legY = legPos.startsWith('t') ? m.t + 14 : m.t + ph - 6 - (legendItems.length - 1) * 13;

  return (
    <div ref={wrap} className="lineplot" style={{ width: '100%' }}>
      <svg
        width={W} height={H} xmlns="http://www.w3.org/2000/svg" className="plot-svg"
        onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const x = e.clientX - r.left; setHx(x >= m.l && x <= m.l + pw ? x : null); }}
        onMouseLeave={() => setHx(null)}
        onClick={(e) => {
          if (!p.onClick) return;
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const x = x0 + ((e.clientX - r.left - m.l) / pw) * (x1 - x0);
          const y = y0 + (1 - (e.clientY - r.top - m.t) / ph) * (y1 - y0);
          p.onClick(x, y);
        }}
      >
        <style>{`.plot-svg text{font:10px ui-sans-serif,system-ui,sans-serif;fill:var(--muted,#666)} .plot-svg .lab{fill:var(--fg,#222)} .plot-readout{fill:var(--fg,#222)!important} .plot-svg .plot-mark{paint-order:stroke;stroke:var(--panel,#fff);stroke-width:3px;stroke-linejoin:round}`}</style>
        {p.title && <text x={m.l} y={12} className="lab">{p.title}</text>}
        <rect x={m.l} y={m.t} width={pw} height={ph} fill="var(--plot-bg, transparent)" stroke="var(--border,#ccc)" />
        {xt.map((t, i) => (
          <g key={'x' + t}>
            <line x1={X(t)} x2={X(t)} y1={m.t} y2={m.t + ph} stroke="var(--grid,#eee)" />
            <text x={X(t)} y={m.t + ph + 13} textAnchor="middle">{xl[i]}</text>
          </g>
        ))}
        {yt.map((t, i) => (
          <g key={'y' + t}>
            <line x1={m.l} x2={m.l + pw} y1={Y(t)} y2={Y(t)} stroke="var(--grid,#eee)" />
            <text x={m.l - 5} y={Y(t) + 3} textAnchor="end">{yl[i]}</text>
          </g>
        ))}
        <svg x={m.l} y={m.t} width={pw} height={ph} viewBox={`${m.l} ${m.t} ${pw} ${ph}`} overflow="hidden">
          {p.hlines?.map((h, i) => <line key={'h' + i} x1={m.l} x2={m.l + pw} y1={Y(h.y)} y2={Y(h.y)} stroke={h.color ?? 'var(--muted)'} strokeDasharray={h.dash ?? '3 3'} />)}
          {p.vlines?.map((v, i) => <line key={'v' + i} x1={X(v.x)} x2={X(v.x)} y1={m.t} y2={m.t + ph} stroke={v.color ?? 'var(--muted)'} strokeDasharray={v.dash ?? '3 3'} />)}
          {paths}
        </svg>
        {p.vlines?.map((v, i) => v.label && <text key={'vl' + i} x={X(v.x) + (labelFlips(X(v.x), v.label, W - m.r) ? -3 : 3)} textAnchor={labelFlips(X(v.x), v.label, W - m.r) ? 'end' : 'start'} y={m.t + ph - 4 - i * 11} className="plot-mark" style={{ fill: v.color }}>{v.label}</text>)}
        {p.hlines?.map((h, i) => h.label && <text key={'hl' + i} x={m.l + 4} y={Y(h.y) - 3} className="plot-mark" style={{ fill: h.color }}>{h.label}</text>)}
        {legPos !== 'none' && legendItems.map((s, i) => (
          <g key={'l' + i} transform={`translate(${legX},${legY + i * 13})`}>
            <line x1={legPos.endsWith('r') ? -18 : 0} x2={legPos.endsWith('r') ? -4 : 14} y1={-3} y2={-3} stroke={s.color ?? SERIES[p.series.indexOf(s) % SERIES.length]} strokeWidth={2} strokeDasharray={s.dash} />
            <text x={legPos.endsWith('r') ? -22 : 18} y={0} textAnchor={legPos.endsWith('r') ? 'end' : 'start'} className="lab">{s.label}</text>
          </g>
        ))}
        {p.xLabel && <text x={m.l + pw / 2} y={H - 3} textAnchor="middle" className="lab">{p.xLabel}</text>}
        {p.yLabel && <text transform={`translate(11,${m.t + ph / 2}) rotate(-90)`} textAnchor="middle" className="lab">{p.yLabel}</text>}
        {readout}
      </svg>
    </div>
  );
}

/** A marker label that would run past the right edge goes to the left of its line. */
const labelFlips = (x: number, label: string, right: number) => x + 3 + label.length * 5.4 > right;

/** Tick labels of one axis share the same number of decimals (0, 0.2, 0.4 …); very large or small values keep the compact form. */
export function tickLabels(ticks: number[]): string[] {
  if (ticks.length < 2) return ticks.map((t) => fmt(t));
  const step = Math.abs(ticks[1] - ticks[0]), big = Math.max(...ticks.map(Math.abs));
  if (big >= 1e5 || step < 1e-4) return ticks.map((t) => (Math.abs(t) < step * 1e-6 ? '0' : fmt(t)));
  let d = 0; while (d < 5 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-6) d++;
  return ticks.map((t) => (Math.abs(t) < step * 1e-6 ? '0' : t.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: big >= 1e4 })));
}

/** 0.01 to 1000 written out, other powers of ten as 10ⁿ. */
const powerLabel = (t: number) => { const e = Math.log10(t); return Math.abs(e - Math.round(e)) < 1e-6 && (e < -2 || e > 3) ? `10${sup(Math.round(e))}` : `${Number(t.toPrecision(3))}`; };

function logTicks(lo: number, hi: number) {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(Math.max(lo, 1e-300))); e <= Math.ceil(Math.log10(hi)); e++) {
    const v = Math.pow(10, e);
    if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
  }
  return out.length ? out : [lo, hi];
}

