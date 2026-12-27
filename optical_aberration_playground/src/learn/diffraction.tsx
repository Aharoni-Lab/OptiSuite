/**
 * Figures, animations and interactive labs for the diffraction chapter (diffraction, Huygens’ principle and
 * gratings): the Huygens construction (plane wave, slit, refraction), the Fresnel-number regimes,
 * a wavelet-sum wave field behind 1…N slits with its far field, the grating equation with order
 * beams and white-light spectra, blazed and other groove profiles, coherent versus incoherent
 * illumination, and a DMD as a two-dimensional blazed grating. Physics in diffractionLogic.ts.
 */
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Segmented, Select, Slider, Toggle } from '../ui/controls';
import { LinePlot, type Series } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import { useLoop } from './games/common';
import { useReducedMotion } from './lenses';
import {
  DEG, blazeAlpha, blazeEnvelope, coherenceLength, coherenceWidth, dispersionDegPerNm, dmdBlazeWavelengths, dmdGeometry, dmdOrders,
  effectiveResolvingPower, fresnelNumber, fresnelSlit, freeSpectralRange, gratingFarField, gratingOrders, littrowIncidence,
  missingOrders, nSlitIntensity, periodUm, profileEfficiency, regime, sawtoothEfficiency, slitCenters, slitEnvelope, slitEnvelope2D,
  slitField, snell, wavelengthCss, wavelengthRGB, type Profile,
  DMD_N, DMD_PERIOD, dmdPattern, filterMask, fourierFilter, orderPixel, orderPower, type DmdPattern, type FourierFilter,
} from './diffractionLogic';

/* ------------------------------------------------------------------ shared helpers */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** False while the element is scrolled out of view (animations pause off screen). */
function useInView(ref: RefObject<Element | null>): boolean {
  const [v, setV] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setV(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return v;
}

function PlayButton({ playing, onToggle, reduce }: { playing: boolean; onToggle: () => void; reduce: boolean }) {
  return (
    <button className="btn" onClick={onToggle} title={reduce ? 'Your system asks for reduced motion; press to play anyway' : undefined}>
      {playing ? '❚❚ Pause' : '▶ Play'}
    </button>
  );
}

function Fig({ children, caption, w, h, label, scale = 'Schematic, not to scale.', wide = false, grid = false }: { children: ReactNode; caption?: ReactNode; w: number; h: number; label: string; scale?: string; wide?: boolean; grid?: boolean }) {
  return (
    <figure className={`df-fig ${wide ? 'df-wide' : ''} ${grid ? 'df-square' : ''}`}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>{children}</svg>
      {(caption || scale) && <figcaption>{caption} <span className="df-kind">{scale}</span></figcaption>}
    </figure>
  );
}

const pts = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Clip the line a·x + b·y = c to the rectangle [x0, x1] × [y0, y1]; null if it misses. */
function clipLine(a: number, b: number, c: number, x0: number, x1: number, y0: number, y1: number): [number, number][] | null {
  const out: [number, number][] = [];
  const add = (x: number, y: number) => {
    if (x < x0 - 1e-6 || x > x1 + 1e-6 || y < y0 - 1e-6 || y > y1 + 1e-6) return;
    if (!out.some(([u, v]) => Math.abs(u - x) < 1e-6 && Math.abs(v - y) < 1e-6)) out.push([x, y]);
  };
  if (Math.abs(b) > 1e-12) { add(x0, (c - a * x0) / b); add(x1, (c - a * x1) / b); }
  if (Math.abs(a) > 1e-12) { add((c - b * y0) / a, y0); add((c - b * y1) / a, y1); }
  return out.length >= 2 ? [out[0], out[1]] : null;
}

/** A 1D strip of colors (what the eye would see on a screen); rgb has 3 values per column. */
function Strip({ rgb, gamma = 0.6, label, height = 26 }: { rgb: Float32Array; gamma?: number; label: string; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const n = rgb.length / 3;
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    let mx = 1e-12;
    for (let i = 0; i < rgb.length; i++) mx = Math.max(mx, rgb[i]);
    const img = ctx.createImageData(n, 1);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) img.data[4 * i + c] = Math.round(255 * Math.pow(Math.max(0, rgb[3 * i + c]) / mx, gamma));
    for (let i = 0; i < n; i++) img.data[4 * i + 3] = 255;
    ctx.putImageData(img, 0, 0);
  }, [rgb, n, gamma]);
  return <canvas ref={ref} width={n} height={1} className="df-strip" style={{ height }} role="img" aria-label={label} />;
}

/** Resample a pattern given at sin θ samples onto `cols` columns uniform in θ (degrees) between th0 and th1. */
function stripFromPattern(s: ArrayLike<number>, I: ArrayLike<number>, color: [number, number, number] | ((i: number) => [number, number, number]), th0: number, th1: number, cols = 480): Float32Array {
  const out = new Float32Array(cols * 3), n = s.length, s0 = s[0], ds = (s[n - 1] - s0) / (n - 1);
  for (let c = 0; c < cols; c++) {
    const th = th0 + ((c + 0.5) * (th1 - th0)) / cols, sv = Math.sin(th * DEG), f = (sv - s0) / ds;
    if (f < 0 || f > n - 1) continue;
    const i = Math.min(n - 2, Math.floor(f)), u = f - i, v = I[i] * (1 - u) + I[i + 1] * u;
    const col = typeof color === 'function' ? color(i) : color;
    out[3 * c] = v * col[0]; out[3 * c + 1] = v * col[1]; out[3 * c + 2] = v * col[2];
  }
  return out;
}

const pct = (v: number) => (v < 1e-9 ? '0%' : `${fmt(100 * v, 3)}%`);

/** Order efficiencies as bars from 0 to 100%, with the percentage written above each bar. */
function EffBars({ bars, max = 1 }: { bars: { label: string; value: number; color?: string; title?: string }[]; max?: number }) {
  const W = 300, H = 150, l = 30, b = 22, t = 14, pw = W - l - 6, ph = H - b - t, bw = pw / bars.length;
  const Y = (v: number) => t + ph * (1 - v / max);
  return (
    <figure className="df-fig">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Efficiency of each diffraction order">
        {[0, 0.5, 1].map((f) => f * max).map((v) => <g key={v}><line x1={l} x2={W - 6} y1={Y(v)} y2={Y(v)} className="df-gridline" /><text x={l - 4} y={Y(v) + 3} textAnchor="end" className="df-tiny">{+(v * 100).toFixed(1)}%</text></g>)}
        {bars.map((q, i) => {
          const x = l + i * bw, v = Math.max(0, Math.min(max, q.value));
          return (
            <g key={i}>
              <title>{q.title ?? q.label}</title>
              <rect x={x + bw * 0.18} width={bw * 0.64} y={Y(v)} height={Math.max(0.5, (ph * v) / max)} fill={q.color ?? 'var(--accent)'} />
              {v >= 0.0005 && <text x={x + bw / 2} y={Y(v) - 3} textAnchor="middle" className="df-tiny">{v >= 0.1 ? Math.round(100 * v) : fmt(100 * v, 2)}%</text>}
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="df-small">{q.label}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/* ------------------------------------------------------------------ 1. Huygens construction */

type HMode = 'plane' | 'slit' | 'refraction';

export function HuygensAnim() {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<HMode>('plane');
  const [playing, setPlaying] = useState(!reduce);
  const [tau, setTau] = useState(0.6);
  const [n2, setN2] = useState(1.5);
  const [th1, setTh1] = useState(35);
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const W = 480, H = 240, D = 45;
  // loop lengths (in units of one wavelet radius D of travel)
  const th2 = snell(th1, 1, n2) ?? 0;
  const xi = 210;
  const sMin = -50, sMax = H * Math.sin(th1 * DEG) + (W - xi) * n2 * Math.cos(th2 * DEG) * 0.55 + 40;
  const period = mode === 'plane' ? 7 : mode === 'slit' ? 9 : (sMax - sMin) / D;
  useLoop(playing && inView, (dt) => setTau((t) => (t + dt / 1.4) % period));
  const step = () => { setPlaying(false); setTau((t) => (t + 0.25) % period); };
  const pick = (m: HMode) => { setMode(m); setTau(m === 'refraction' ? 1.5 : 0.6); };

  let body: ReactNode = null, caption: ReactNode = null;
  if (mode === 'plane' || mode === 'slit') {
    const x0 = 40, xw = x0 + 2 * D, h = 26, k = Math.floor(tau), p = tau - k;
    const frontAt = (X: number): [number, number][] => (mode === 'plane' || X < xw - 0.01 ? [[X, 0], [X, H]]
      : X <= xw + 0.01 ? [[xw, H / 2 - h], [xw, H / 2 + h]]
        : slitEnvelope2D(h, X - xw).map(([x, y]) => [xw + x, H / 2 + y] as [number, number]));
    const Xk = x0 + k * D, Xn = Xk + p * D;
    // secondary sources on the current front, spaced ~20 px along it
    const srcs: [number, number][] = [];
    if (mode === 'plane' || Xk < xw) for (let y = 10; y < H; y += 20) srcs.push([Xk, y]);
    else if (Xk === xw) for (let y = -h; y <= h + 0.1; y += (2 * h) / 3) srcs.push([xw, H / 2 + y]);
    else {
      const f = frontAt(Xk);
      let acc = 0, next = 0;
      for (let i = 0; i < f.length; i++) {
        if (i) acc += Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1]);
        if (acc >= next) { srcs.push(f[i]); next += 20; }
      }
    }
    const blocked = mode === 'slit' && Xk === xw;
    const r = p * D;
    body = (
      <>
        <defs><clipPath id="df-h-clip"><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
        <rect x={0} y={0} width={W} height={H} className="df-bg" />
        <g clipPath="url(#df-h-clip)">
          {Array.from({ length: k }, (_, j) => <polyline key={j} points={pts(frontAt(x0 + j * D))} className="df-front-old" />)}
          {srcs.map(([sx, sy], i) => (
            <g key={i}>
              <path d={`M ${sx} ${sy - r} A ${r} ${r} 0 0 1 ${sx} ${sy + r}`} className="df-wavelet" />
              <path d={`M ${sx} ${sy - r} A ${r} ${r} 0 0 0 ${sx} ${sy + r}`} className="df-wavelet-back" />
              <circle cx={sx} cy={sy} r={2.2} className="df-src" />
            </g>
          ))}
          <polyline points={pts(frontAt(Xk))} className="df-front" />
          {p > 0.02 && <polyline points={pts(frontAt(Xn))} className="df-env" />}
        </g>
        {mode === 'slit' && <>
          <rect x={xw - 4} y={0} width={8} height={H / 2 - h} className="df-wall" />
          <rect x={xw - 4} y={H / 2 + h} width={8} height={H / 2 - h} className="df-wall" />
          {blocked && <text x={xw + 8} y={20} className="df-tiny">the wall blocks the other wavelets</text>}
          {/* geometric shadow boundaries */}
          <line x1={xw} y1={H / 2 - h} x2={W} y2={H / 2 - h} className="df-shadow" />
          <line x1={xw} y1={H / 2 + h} x2={W} y2={H / 2 + h} className="df-shadow" />
          <text x={W - 6} y={H / 2 - h - 4} textAnchor="end" className="df-tiny">edge of the geometric shadow</text>
        </>}
        <g className="df-legend">
          <rect x={4} y={H - 24} width={196} height={18} rx={3} className="df-legend-bg" />
          <line x1={8} y1={H - 14} x2={22} y2={H - 14} className="df-front" /><text x={26} y={H - 11} className="df-tiny">wavefront</text>
          <line x1={80} y1={H - 14} x2={94} y2={H - 14} className="df-env" /><text x={98} y={H - 11} className="df-tiny">envelope = next wavefront</text>
        </g>
      </>
    );
    caption = mode === 'plane'
      ? <>Every point of the <b>wavefront</b> (solid) sends out a small wavelet. After a short time all wavelets have the same radius, and the surface that touches them all, their <b>envelope</b> (dashed), is the new wavefront: still flat, one step further on. Huygens drew only the forward half; the faint backward halves show the envelope his rule simply discards.</>
      : <>At the slit, only the points inside the opening still emit. Their wavelets form an envelope that is flat in the middle but <b>curves around the edges</b> into the region that ray optics says should be dark (beyond the dotted shadow lines). That bending into the shadow is diffraction. The narrower the opening compared with the wavelength, the more of the wave is "edge" and the more it spreads.</>;
  } else {
    const t1 = th1 * DEG, t2 = th2 * DEG, c1 = Math.cos(t1), s1 = Math.sin(t1), c2 = Math.cos(t2);
    const S = sMin + tau * D, lam = 34;
    const fronts: ReactNode[] = [];
    for (let j = -12; j <= 12; j++) {
      const Sj = S - j * lam;
      const a = clipLine(c1, s1, Sj + xi * c1, 0, xi, 0, H);
      const b = clipLine(n2 * c2, s1, Sj + xi * n2 * c2, xi, W, 0, H);
      const cls = j === 0 ? 'df-front' : 'df-front-old';
      if (a) fronts.push(<polyline key={`a${j}`} points={pts(a)} className={cls} />);
      if (b) fronts.push(<polyline key={`b${j}`} points={pts(b)} className={j === 0 ? 'df-env' : 'df-front-old'} />);
    }
    // wavelets in the glass from interface points the highlighted front has already reached
    const wl: ReactNode[] = [];
    for (let y = 8; y < H; y += 22) {
      const r = (S - y * s1) / n2;
      if (r <= 0) continue;
      wl.push(<g key={y}><path d={`M ${xi} ${y - r} A ${r} ${r} 0 0 1 ${xi} ${y + r}`} className="df-wavelet" /><circle cx={xi} cy={y} r={2} className="df-src" /></g>);
    }
    const ym = H / 2;
    body = (
      <>
        <defs><clipPath id="df-r-clip"><rect x={xi} y={0} width={W - xi} height={H} /></clipPath></defs>
        <rect x={0} y={0} width={xi} height={H} className="df-bg" />
        <rect x={xi} y={0} width={W - xi} height={H} className="df-glass" />
        {fronts}
        <g clipPath="url(#df-r-clip)">{wl}</g>
        <line x1={xi} y1={0} x2={xi} y2={H} className="df-iface" />
        {/* a ray (normal to the wavefronts) in each medium */}
        <line x1={xi - 150 * c1} y1={ym - 150 * s1} x2={xi} y2={ym} className="df-ray" markerEnd="url(#df-arrow)" />
        <line x1={xi} y1={ym} x2={xi + 150 * c2} y2={ym + 150 * Math.sin(t2)} className="df-ray" />
        <line x1={xi - 40} y1={ym} x2={xi + 60} y2={ym} className="df-normal" />
        <text x={8} y={14} className="df-small">air, n = 1</text>
        <text x={xi + 8} y={14} className="df-small">glass, n = {fmt(n2, 3)}</text>
        <text x={xi - 46} y={ym + 14} className="df-tiny">θ₁ = {fmt(th1, 3)}°</text>
        <text x={xi + 30} y={ym + 26} className="df-tiny">θ₂ = {fmt(th2, 3)}°</text>
      </>
    );
    caption = <>Each point of the surface starts a wavelet the moment the incoming wavefront reaches it. In glass the wavelets grow {fmt(n2, 3)}× more slowly, so the ones started earlier (at the top) are only a little ahead of the ones just started. Their envelope (dashed) is the refracted wavefront, tilted less steeply: sin θ₁ / sin θ₂ = {fmt(n2, 3)} = n. The wavefronts are also {fmt(n2, 3)}× closer together: the wavelength in glass is λ/n.</>;
  }

  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <PlayButton playing={playing} reduce={reduce} onToggle={() => setPlaying(!playing)} />
        <button className="btn" onClick={step}>Step ▸</button>
        <Segmented value={mode} onChange={pick} options={[
          { value: 'plane', label: 'plane wave' }, { value: 'slit', label: 'through a slit' }, { value: 'refraction', label: 'refraction' },
        ]} />
      </div>
      {mode === 'refraction' && (
        <div className="cols cols-2">
          <Slider label="Angle of incidence θ₁" value={th1} min={0} max={70} step={1} unit="°" onChange={setTh1} />
          <Slider label="Refractive index of the glass" value={n2} min={1} max={2.4} step={0.01} onChange={setN2} />
        </div>
      )}
      <Fig w={W} h={H} label="Huygens construction: secondary wavelets from each point of a wavefront and their envelope" scale="Illustrative construction; geometry exact.">
        <defs><marker id="df-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="df-arrowhead" /></marker></defs>
        {body}
      </Fig>
      <p className="note">{caption}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 1b. Fresnel number lab */

export function FresnelLab() {
  const [aUm, setA] = useState(100);
  const [Lmm, setL] = useState(20);
  const [nm, setNm] = useState(550);
  const NF = fresnelNumber(aUm, Lmm * 1000, nm / 1000);
  const data = useMemo(() => {
    const vmax = Math.min(4000, Math.max(2.2, 1.6 / NF)), n = 801;
    const v = Float64Array.from({ length: n }, (_, i) => -vmax + (2 * vmax * i) / (n - 1));
    const I = fresnelSlit(NF, v);
    return { v, I, vmax };
  }, [NF]);
  const shadow = { x: [-data.vmax, -1, -1, 1, 1, data.vmax], y: [0, 0, 1, 1, 0, 0] };
  const col = wavelengthCss(nm, 0.9);
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Slit half-width a" value={aUm} min={20} max={2000} log unit="µm" onChange={setA} />
        <Slider label="Distance to the screen L" value={Lmm} min={0.1} max={2000} log unit="mm" onChange={setL} />
        <Slider label="Wavelength" value={nm} min={400} max={700} step={1} unit="nm" onChange={setNm} color={col} />
      </div>
      <p className="df-readout">Fresnel number N<sub>F</sub> = a²/(λL) = <b>{fmt(NF, 3)}</b>: <b>{regime(NF)}</b>.</p>
      <LinePlot height={210} xLabel="position on the screen x / a" yLabel="intensity (incident = 1)"
        series={[
          { x: shadow.x, y: shadow.y, color: 'var(--muted)', dash: '4 3', label: 'geometric shadow' },
          { x: data.v, y: data.I, color: col, width: 2, label: 'Fresnel diffraction' },
        ]} legend="tr" />
      <p className="note">The slit is between x/a = −1 and +1. Large N<sub>F</sub> (close, wide, short wavelength): the light fills the geometric image of the slit, with ripples near the edges; exactly at the edge of a wide slit the intensity is ¼. Small N<sub>F</sub> (far, narrow): the pattern has forgotten the slit's shape and becomes the far-field sinc², much wider than the slit and much dimmer (the x axis rescales). Paraxial Fresnel integral, computed live.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 2. one, two and N slits: wave field + far field */

export function SlitLab() {
  const reduce = useReducedMotion();
  const [N, setN] = useState(2);
  const [a, setA] = useState(0.8);
  const [d, setD] = useState(3);
  const [nm, setNm] = useState(532);
  const [view, setView] = useState<'wave' | 'intensity'>('wave');
  const [playing, setPlaying] = useState(!reduce);
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const dd = N > 1 ? Math.max(d, a + 0.2) : d;
  const lam = nm / 1000;
  const q = useDeferredValue({ N, a, d: dd, lam });
  const nx = 170, nz = 260;
  const xHalf = clamp(0.6 * q.N * q.d + 3, 6, 20);
  const field = useMemo(() => slitField({ a: q.a, d: q.d, N: q.N, lambda: q.lam, xHalf, zBefore: 0.4 * xHalf, zAfter: 2.6 * xHalf, nx, nz }), [q, xHalf]);
  const scale = useMemo(() => {
    const amps: number[] = [];
    for (let i = 0; i < nz; i += 2) if (field.z[i] > 0) for (let j = 0; j < nx; j += 2) amps.push(Math.hypot(field.re[i * nx + j], field.im[i * nx + j]));
    amps.sort((x, y) => x - y);
    return amps[Math.floor(amps.length * 0.97)] || 1;
  }, [field]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  const img = useRef<ImageData | null>(null);
  const rgb = wavelengthRGB(q.lam * 1000);
  const draw = () => {
    const cv = canvas.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    if (!img.current) img.current = ctx.createImageData(nz, nx);
    const data = img.current.data, c = Math.cos(phase.current), s = Math.sin(phase.current);
    const iz0 = field.z.findIndex((z) => z >= 0);
    const centers = slitCenters(q.d, q.N);
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
      const k = i * nx + j, re = field.re[k], im = field.im[k];
      let b: number;
      if (view === 'wave') { const v = clamp((re * c + im * s) / scale, -1, 1); b = 0.5 + 0.5 * v; b = b * b; }
      else b = Math.min(1, Math.sqrt((re * re + im * im) / (scale * scale)));
      const o = 4 * ((nx - 1 - j) * nz + i);
      let R = b * rgb[0], G = b * rgb[1], B = b * rgb[2];
      if (i === iz0 || i === iz0 - 1) {
        const xj = field.x[j];
        if (!centers.some((cx) => Math.abs(xj - cx) <= q.a / 2)) { R = G = B = 0.55; }
      }
      data[o] = 255 * R; data[o + 1] = 255 * G; data[o + 2] = 255 * B; data[o + 3] = 255;
    }
    ctx.putImageData(img.current, 0, 0);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(draw, [field, view, scale]);
  useLoop(playing && inView && view === 'wave', (dt) => { phase.current = (phase.current + dt * 2 * Math.PI * 0.7) % (2 * Math.PI); draw(); });

  const ff = useMemo(() => {
    const n = 3001, s = new Float64Array(n), I = new Float64Array(n), E = new Float64Array(n), th = new Float64Array(n);
    for (let i = 0; i < n; i++) { s[i] = -0.985 + (1.97 * i) / (n - 1); th[i] = Math.asin(s[i]) / DEG; I[i] = nSlitIntensity(s[i], a, dd, N, lam); E[i] = slitEnvelope(s[i], a, lam); }
    return { s, I, E, th };
  }, [a, dd, N, lam]);
  const col = wavelengthCss(nm, 0.9);
  const miss = N > 1 ? missingOrders(a, dd, Math.floor(dd / lam)) : [];
  const vl = N > 1 ? Array.from({ length: 2 * Math.floor(0.985 * dd / lam) + 1 }, (_, i) => i - Math.floor(0.985 * dd / lam)).filter((m) => Math.abs(m) <= 4).map((m) => ({
    x: Math.asin((m * lam) / dd) / DEG, label: miss.includes(m) ? `m=${m} missing` : `m=${m}`, color: 'var(--muted)', dash: '2 3',
  })) : [];
  const series: Series[] = [{ x: ff.th, y: ff.I, color: col, width: 1.6, label: N === 1 ? 'one slit' : `${N} slits`, area: true }];
  if (N > 1) series.push({ x: ff.th, y: ff.E, color: 'var(--fg)', dash: '5 3', width: 1, label: 'single-slit envelope' });
  const strip = useMemo(() => stripFromPattern(ff.s, ff.I, wavelengthRGB(lam * 1000), -80, 80), [ff, lam]);
  const th1 = N > 1 && lam / dd < 1 ? Math.asin(lam / dd) / DEG : null;
  const hw = N > 1 ? Math.asin(Math.min(1, lam / (N * dd))) / DEG : null;
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <PlayButton playing={playing} reduce={reduce} onToggle={() => setPlaying(!playing)} />
        <Segmented value={view} onChange={setView} options={[{ value: 'wave', label: 'wave (animated)' }, { value: 'intensity', label: 'intensity (time average)' }]} />
      </div>
      <div className="cols cols-2">
        <Slider label="Number of slits N" value={N} min={1} max={8} step={1} onChange={setN} />
        <Slider label="Wavelength" value={nm} min={400} max={700} step={1} unit="nm" onChange={setNm} color={col} />
        <Slider label="Slit width a" value={a} min={0.3} max={3} step={0.05} unit="µm" onChange={setA} />
        <Slider label="Slit spacing d" value={d} min={1} max={6} step={0.05} unit="µm" onChange={setD} disabled={N === 1} />
      </div>
      <figure className="df-fig df-wide">
        <canvas ref={canvas} width={nz} height={nx} className="df-field" role="img" aria-label="Wave field behind the slits computed as a sum of Huygens wavelets" />
        <figcaption>Wave field computed by adding the Huygens wavelets from points spaced ≤ λ/2 across every slit ({fmt(2 * xHalf, 3)} µm tall window, light from the left, screen in gray). Bright = crest, dark = trough. <span className="df-kind">Numerical (scalar Huygens–Fresnel sum, 2D).</span></figcaption>
      </figure>
      <LinePlot height={200} xLabel="angle θ (degrees)" yLabel="far-field intensity" yRange={[0, 1.05]} xRange={[-80, 80]} series={series} vlines={vl} legend="tr" />
      <Strip rgb={strip} label="The far-field pattern as it would look on a distant screen" />
      <p className="note">
        {N === 1 ? <>One slit: a central maximum of half-width sin θ = λ/a = {fmt(lam / a, 3)} with weak side lobes. Narrow the slit and the pattern widens.</>
          : <>Orders at d sin θ = mλ (first order at {th1 !== null ? `${fmt(th1, 3)}°` : 'none: d < λ'}); each has a half-width of about λ/(Nd) ({hw !== null ? `${fmt(hw, 2)}°` : '–'}){N === 2 ? ': the cos² fringes of two slits' : <>, with {N - 2} weak secondary maxima between neighboring orders</>}. The single-slit envelope (dashed) sets their heights{miss.length ? <>; orders {miss.filter((m) => m > 0).join(', ')} (and negatives) fall on its zeros and are <b>missing</b></> : ''}.</>}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ 3a. path difference between neighboring grooves */

export function GroovePathFig() {
  const W = 420, H = 210, gy = 110, A = 170, B = 250, d = B - A, ti = 22 * DEG, tm = 40 * DEG, L = 120;
  // incident rays traveling down-right at θi; diffracted rays leaving downward at θm (transmission)
  const inc = (x: number): [number, number][] => [[x - L * Math.sin(ti), gy - L * Math.cos(ti)], [x, gy]];
  const out = (x: number): [number, number][] => [[x, gy], [x + L * Math.sin(tm), gy + L * Math.cos(tm)]];
  // extra paths: B's ray before the incoming wavefront through A reaches B, A's ray before it reaches the outgoing wavefront through B
  const fIn: [number, number] = [B - d * Math.sin(ti) * Math.sin(ti), gy - d * Math.sin(ti) * Math.cos(ti)];
  const fOut: [number, number] = [A + d * Math.sin(tm) * Math.sin(tm), gy + d * Math.sin(tm) * Math.cos(tm)];
  return (
    <Fig w={W} h={H} label="Two neighboring grooves and the path difference between the light through each" caption={<>Light through groove B travels <b style={{ color: '#2f6fdb' }}>d sin θ<sub>i</sub> farther</b> before the grating, and light through groove A travels <b style={{ color: '#d9532c' }}>d sin θ<sub>m</sub> farther</b> after it (thin lines: wavefronts). The two arrive in step, and so do all N grooves, when the difference d (sin θ<sub>m</sub> − sin θ<sub>i</sub>) is a whole number m of wavelengths: that is the grating equation, and m is the diffraction order.</>}>
      <line x1={40} y1={gy} x2={380} y2={gy} className="df-grating" />
      {[90, 170, 250, 330].map((x) => <rect key={x} x={x - 3} y={gy - 3} width={6} height={6} className="df-groove" />)}
      <polyline points={pts(inc(A))} className="df-ray" /><polyline points={pts(inc(B))} className="df-ray" />
      <polyline points={pts(out(A))} className="df-ray" /><polyline points={pts(out(B))} className="df-ray" />
      <line x1={A} y1={gy} x2={fIn[0]} y2={fIn[1]} className="df-thin" />
      <line x1={fIn[0]} y1={fIn[1]} x2={B} y2={gy} className="df-path-in" />
      <line x1={B} y1={gy} x2={fOut[0]} y2={fOut[1]} className="df-thin" />
      <line x1={A} y1={gy} x2={fOut[0]} y2={fOut[1]} className="df-path-out" />
      <line x1={A} y1={gy - 70} x2={A} y2={gy + 80} className="df-normal" />
      <text x={A - 4} y={gy - 6} textAnchor="end" className="df-small">A</text>
      <text x={B + 4} y={gy - 6} className="df-small">B</text>
      <text x={(A + B) / 2} y={gy - 8} textAnchor="middle" className="df-tiny">d</text>
      <text x={A - 60} y={gy - 80} className="df-tiny">θi</text>
      <text x={A + 30} y={gy + 92} className="df-tiny">θm</text>
      <text x={fIn[0] + 8} y={fIn[1] + 4} className="df-tiny" style={{ fill: '#2f6fdb' }}>d sin θi</text>
      <text x={fOut[0] - 6} y={fOut[1] + 4} textAnchor="end" className="df-tiny" style={{ fill: '#d9532c' }}>d sin θm</text>
      <text x={44} y={gy + 16} className="df-tiny">grating</text>
    </Fig>
  );
}

/* ------------------------------------------------------------------ 3b. the grating equation lab */

export function GratingLab() {
  const [lpmm, setLpmm] = useState(600);
  const [nm, setNm] = useState(532);
  const [thi, setThi] = useState(0);
  const [kind, setKind] = useState<'transmission' | 'reflection'>('transmission');
  const [white, setWhite] = useState(false);
  const [Wmm, setWmm] = useState(10);
  const d = periodUm(lpmm), lam = nm / 1000;
  const orders = gratingOrders(d, lam, thi, 3);
  const W = 480, H = 300, cx = 240, cy = 150, L = 125;
  const dir = (th: number): [number, number] => [Math.sin(th * DEG), (kind === 'transmission' ? 1 : -1) * Math.cos(th * DEG)];
  const incStart: [number, number] = [cx - L * Math.sin(thi * DEG), cy - L * Math.cos(thi * DEG)];
  const col = wavelengthCss(nm, 0.9);
  const N = Math.round(Wmm * lpmm);
  const fan: ReactNode[] = [];
  if (white) for (let m = -3; m <= 3; m++) {
    if (m === 0) continue;
    for (let l = 400; l <= 700; l += 6) {
      const s = Math.sin(thi * DEG) + (m * l) / 1000 / d;
      if (Math.abs(s) > 1) continue;
      const [ux, uy] = dir(Math.asin(s) / DEG);
      fan.push(<line key={`${m}-${l}`} x1={cx} y1={cy} x2={cx + L * ux} y2={cy + L * uy} stroke={wavelengthCss(l, 0.95)} className="df-fanray" />);
    }
  }
  const lit2 = white && Math.abs(Math.sin(thi * DEG) + (2 * 0.7) / d) <= 1 && Math.abs(Math.sin(thi * DEG) + (3 * 0.4) / d) <= 1;
  const evan = orders.filter((o) => o.theta === null);
  const litM = littrowIncidence(-1, lam, d);
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={kind} onChange={setKind} options={[{ value: 'transmission', label: 'transmission grating' }, { value: 'reflection', label: 'reflection grating' }]} />
        <Toggle label="white light (400–700 nm)" value={white} onChange={setWhite} />
        {kind === 'reflection' && litM !== null && <button className="btn" onClick={() => setThi(Math.round(litM * 10) / 10)}>Littrow for m = −1</button>}
      </div>
      <div className="cols cols-2">
        <Slider label="Groove density" value={lpmm} min={100} max={2400} step={10} unit="lines/mm" onChange={setLpmm} />
        <Slider label="Wavelength" value={nm} min={380} max={780} step={1} unit="nm" onChange={setNm} color={col} disabled={white} />
        <Slider label="Incidence angle θi" value={thi} min={-70} max={70} step={0.5} unit="°" onChange={setThi} />
        <Slider label="Illuminated width" value={Wmm} min={1} max={100} step={1} unit="mm" onChange={setWmm} />
      </div>
      <Fig w={W} h={H} label="A beam hitting a grating and the diffraction orders it produces" scale="Angles exact; beam lengths arbitrary." wide>
        <line x1={cx} y1={20} x2={cx} y2={H - 20} className="df-normal" />
        {kind === 'transmission'
          ? <rect x={60} y={cy - 3} width={360} height={6} className="df-plate" />
          : <rect x={60} y={cy} width={360} height={14} className="df-substrate" />}
        {Array.from({ length: 45 }, (_, i) => <line key={i} x1={62 + i * 8} y1={cy - 3} x2={62 + i * 8} y2={cy + 3} className="df-groove-line" />)}
        <line x1={incStart[0]} y1={incStart[1]} x2={cx} y2={cy} className="df-beam-under" />
        <line x1={incStart[0]} y1={incStart[1]} x2={cx} y2={cy} className="df-beam df-flow" stroke={white ? 'var(--fg)' : col} />
        <text x={incStart[0]} y={incStart[1] - 6} textAnchor="middle" className="df-small">incident, θi = {fmt(thi, 3)}°</text>
        {fan}
        {orders.filter((o) => o.theta !== null && (!white || o.m === 0)).map((o) => {
          const [ux, uy] = dir(o.theta!);
          const ex = cx + L * ux, ey = cy + L * uy;
          return (
            <g key={o.m}>
              <line x1={cx} y1={cy} x2={ex} y2={ey} className="df-beam-under" />
              <line x1={cx} y1={cy} x2={ex} y2={ey} className="df-beam df-flow" stroke={white ? 'var(--fg)' : col} />
            </g>
          );
        })}
        {orders.filter((o) => o.theta !== null).map((o) => {
          const [ux, uy] = dir(o.theta!);
          return <text key={o.m} x={cx + (L + 16) * ux} y={cy + (L + 16) * uy + 3} textAnchor="middle" className="df-small df-strong">{o.m > 0 ? `+${o.m}` : o.m}</text>;
        })}
        <text x={64} y={kind === 'transmission' ? cy + 18 : cy + 26} className="df-tiny">{kind === 'transmission' ? 'grating (transmits)' : 'grating (reflects)'}, d = {fmt(d, 3)} µm</text>
      </Fig>
      <p className="note">
        {evan.length ? <>Not drawn: {evan.map((o) => `m = ${o.m > 0 ? '+' : ''}${o.m}`).join(', ')}, where |sin θ| would exceed 1 (evanescent: those waves cling to the surface and carry no power away). </> : 'All orders from −3 to +3 propagate. '}
        {white ? <>Order 0 stays white: it is the same direction for every color. Every other order is a spectrum, violet closest to order 0. In the visible, orders 1 and 2 do not overlap (2 × 400 nm = 800 nm is beyond 700 nm), but orders 2 and 3 always do (3 × 400 = 1200 nm &lt; 2 × 700 = 1400 nm){lit2 ? ': look where the second-order red meets the third-order violet' : ''}. Spectrometers block the unwanted orders with order-sorting filters.</> : <>Change the wavelength: order 0 does not move; the others move more the higher their order.</>}
      </p>
      <div className="table-scroll">
        <table className="calc-table">
          <caption className="small muted" style={{ captionSide: 'bottom', textAlign: 'left' }}>Values at λ = {nm} nm{white ? ' (the wavelength slider)' : ''}.</caption>
          <thead><tr><th>Order m</th><th>Angle θm</th><th>Dispersion dθ/dλ</th><th>Resolving power R = |m|N</th><th>Smallest δλ = λ/R</th><th>Free spectral range λ/|m|</th></tr></thead>
          <tbody>
            {orders.filter((o) => o.m !== 0 && o.theta !== null).map((o) => (
              <tr key={o.m}>
                <td>{o.m > 0 ? `+${o.m}` : o.m}</td>
                <td>{fmt(o.theta!, 4)}°</td>
                <td>{fmt(Math.abs(dispersionDegPerNm(o.m, d, o.theta!)), 3)} °/nm</td>
                <td>{(Math.abs(o.m) * N).toLocaleString('en-US')}</td>
                <td>{fmt((nm / (Math.abs(o.m) * N)) * 1000, 3)} pm</td>
                <td>{fmt(freeSpectralRange(nm, o.m), 4)} nm</td>
              </tr>
            ))}
            {orders.every((o) => o.m === 0 || o.theta === null) && <tr><td colSpan={6}>Only order 0 propagates: the grooves are closer than λ/(1 + |sin θi|), so the grating acts like a mirror or a plain window (a subwavelength grating).</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="note">N = {N.toLocaleString('en-US')} grooves lit ({Wmm} mm × {lpmm} lines/mm). Resolving the sodium doublet (589.0 and 589.6 nm, R ≈ 1000) needs only about 1000 grooves in first order; the same R in third order needs a third as many.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 4a. blazed grating lab */

export function BlazeLab() {
  const reduce = useReducedMotion();
  const [thB, setThB] = useState(8.7);
  const [nm, setNm] = useState(500);
  const [lpmm, setLpmm] = useState(600);
  const [thi, setThi] = useState(0);
  const [sweep, setSweep] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const t = useRef(0);
  useLoop(sweep && inView, (dt) => { t.current = (t.current + dt / 6) % 1; const tri = t.current < 0.5 ? 2 * t.current : 2 - 2 * t.current; setThB(Math.round(tri * 300) / 10); });
  const d = periodUm(lpmm), lam = nm / 1000;
  const alpha = blazeAlpha(d, lam, thi, thB);
  const orders = gratingOrders(d, lam, thi, 3);
  const prop = orders.filter((o) => o.theta !== null);
  const etas = prop.map((o) => ({ m: o.m, theta: o.theta!, eta: sawtoothEfficiency(o.m, alpha) }));
  const best = etas.reduce((p, q) => (q.eta > p.eta ? q : p), etas[0]);
  const sum = etas.reduce((s, o) => s + o.eta, 0);
  const env = useMemo(() => {
    const n = 1201, x = new Float64Array(n), y = new Float64Array(n), si = Math.sin(thi * DEG);
    for (let i = 0; i < n; i++) { const s = -0.999 + (1.998 * i) / (n - 1); x[i] = Math.asin(s) / DEG; y[i] = blazeEnvelope((d * (s - si)) / lam, alpha); }
    return { x, y };
  }, [d, lam, thi, alpha]);
  const facetDir = thi + 2 * thB;
  const col = wavelengthCss(nm, 0.9);
  const series: Series[] = [{ x: env.x, y: env.y, color: 'var(--muted)', dash: '5 3', label: 'one-facet envelope' }];
  for (const o of etas) series.push({ x: [o.theta, o.theta], y: [0, o.eta], color: col, width: 4 });
  const lB = 2 * d * Math.sin(thB * DEG) * 1000;
  // micro view of the sawtooth: facets descend to the right (normal tilted toward +x by θB)
  const P = 92, x0 = 40, y0 = 52, tb = Math.tan(thB * DEG);
  const saw: [number, number][] = [];
  for (let k = 0; k < 4; k++) { saw.push([x0 + k * P, y0]); saw.push([x0 + (k + 1) * P, y0 + P * tb]); }
  const fc: [number, number] = [x0 + 1.5 * P, y0 + 0.5 * P * tb];
  const nrm: [number, number] = [Math.sin(thB * DEG), -Math.cos(thB * DEG)];
  const Lr = 70;
  const incS: [number, number] = [fc[0] - Lr * Math.sin(thi * DEG), fc[1] - Lr * Math.cos(thi * DEG)];
  const outE: [number, number] = [fc[0] + Lr * Math.sin(facetDir * DEG), fc[1] - Lr * Math.cos(facetDir * DEG)];
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <PlayButton playing={sweep} reduce={reduce} onToggle={() => setSweep(!sweep)} />
        <span className="small muted">sweeps the blaze angle from 0° to 30° and back</span>
        <button className="btn" onClick={() => { setSweep(false); setThi(-thB); setNm(Math.round(clamp(lB, 300, 1100))); }}>Littrow at the blaze wavelength</button>
      </div>
      <div className="cols cols-2">
        <Slider label="Blaze angle θB" value={thB} min={0} max={40} step={0.1} unit="°" onChange={(v) => { setSweep(false); setThB(v); }} />
        <Slider label="Wavelength" value={nm} min={300} max={1100} step={1} unit="nm" onChange={setNm} color={col} />
        <Slider label="Groove density" value={lpmm} min={150} max={1800} step={10} unit="lines/mm" onChange={setLpmm} />
        <Slider label="Incidence angle θi" value={thi} min={-70} max={70} step={0.1} unit="°" onChange={setThi} />
      </div>
      <Fig wide w={460} h={156} label="Sawtooth grooves of a blazed grating with the facet normal and the facet's mirror reflection" scale="Groove shape to scale; one period shown 92 px wide.">
        <polyline points={pts([[x0 - 20, y0], ...saw, [x0 + 4 * P + 10, y0]])} className="df-saw" />
        <line x1={fc[0]} y1={fc[1]} x2={fc[0] + 55 * nrm[0]} y2={fc[1] + 55 * nrm[1]} className="df-normal" />
        <line x1={incS[0]} y1={incS[1]} x2={fc[0]} y2={fc[1]} className="df-ray" markerEnd="url(#df-arrow2)" />
        <line x1={fc[0]} y1={fc[1]} x2={outE[0]} y2={outE[1]} className="df-ray df-ray-out" markerEnd="url(#df-arrow2)" />
        <defs><marker id="df-arrow2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="df-arrowhead" /></marker></defs>
        <text x={fc[0] + 58 * nrm[0]} y={Math.max(10, fc[1] + 58 * nrm[1] - 2)} className="df-tiny">facet normal</text>
        <text x={10} y={138} className="df-tiny">facet tilted by θB = {fmt(thB, 3)}°; one period d = {fmt(d, 3)} µm</text>
        <text x={10} y={150} className="df-tiny">the facet reflects like a mirror toward θ = θi + 2θB = {fmt(facetDir, 3)}°</text>
      </Fig>
      <div className="cols cols-2">
        <div>
          <LinePlot height={190} xLabel="angle θ (degrees)" yLabel="efficiency" yRange={[0, 1.05]} xRange={[-90, 90]} series={series} legend="none"
            vlines={Math.abs(facetDir) < 90 ? [{ x: facetDir, label: 'facet mirror direction', color: 'var(--muted)', dash: '2 2' }] : []} />
          <div className="small muted">Bars: the orders (positions from the grating equation). Dashed: the diffraction pattern of one facet, centered on its mirror direction. Each order gets the envelope's value at its angle.</div>
        </div>
        <div>
          <EffBars bars={[-3, -2, -1, 0, 1, 2, 3].map((m) => {
        const e = etas.find((o) => o.m === m);
        return { label: `${m > 0 ? '+' : ''}${m}${e ? '' : ' ev.'}`, value: e ? e.eta : 0, color: e && e.m === best.m ? col : 'var(--muted)', title: e ? `order ${m}: ${fmt(100 * e.eta, 3)}%` : `order ${m} is evanescent` };
      })} />
          <div className="small muted">Efficiency of each order (ev. = evanescent).</div>
        </div>
      </div>
      <p className="note">
        Blaze parameter α = d [sin(θi + 2θB) − sin θi]/λ = <b>{fmt(alpha, 3)}</b> (the facet mirror direction in units of orders). Brightest: order {best.m > 0 ? '+' : ''}{best.m}, <b>{fmt(100 * best.eta, 3)}%</b>; all propagating orders together {fmt(100 * sum, 3)}%. Littrow blaze wavelength for order 1: λB = 2d sin θB = <b>{fmt(lB, 4)} nm</b>{lB / 2 > 300 ? <> (order 2: {fmt(lB / 2, 4)} nm)</> : null}. Scalar theory, perfect sawtooth, perfectly reflecting.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ 4b. groove profiles compared */

const PROFILES: { value: Profile; label: string; depth?: { label: string; min: number; max: number; step: number; init: number; unit: string } }[] = [
  { value: 'sawtooth', label: 'blazed (sawtooth)', depth: { label: 'Phase depth', min: 0, max: 3, step: 0.01, init: 1, unit: 'waves' } },
  { value: 'binary-phase', label: 'binary phase', depth: { label: 'Phase step', min: 0, max: 2 * Math.PI, step: 0.01, init: Math.PI, unit: 'rad' } },
  { value: 'sine-phase', label: 'sinusoidal phase', depth: { label: 'Phase amplitude', min: 0, max: 4, step: 0.01, init: 1.84, unit: 'rad' } },
  { value: 'binary-amplitude', label: 'bars (amplitude)' },
  { value: 'sine-amplitude', label: 'sinusoidal amplitude' },
];

export function ProfileCompare() {
  const [kind, setKind] = useState<Profile>('binary-phase');
  const spec = PROFILES.find((p) => p.value === kind)!;
  const [depths, setDepths] = useState<Record<string, number>>(() => Object.fromEntries(PROFILES.map((p) => [p.value, p.depth?.init ?? 0])));
  const depth = depths[kind];
  const ms = [-3, -2, -1, 0, 1, 2, 3];
  const etas = ms.map((m) => profileEfficiency(kind, m, depth));
  const W = 300, H = 70, per = 100;
  const prof: [number, number][] = [];
  for (let i = 0; i <= 300; i++) {
    const x = i / per, f = x - Math.floor(x);
    let y = 0;
    if (kind === 'sawtooth') y = f;
    else if (kind === 'binary-phase' || kind === 'binary-amplitude') y = f < 0.5 ? 1 : 0;
    else if (kind === 'sine-phase') y = 0.5 + 0.5 * Math.sin(2 * Math.PI * f);
    else y = 0.5 + 0.5 * Math.cos(2 * Math.PI * f);
    prof.push([i, H - 10 - y * (H - 25)]);
  }
  const phaseKind = kind === 'sawtooth' || kind === 'binary-phase' || kind === 'sine-phase';
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented small value={kind} onChange={setKind} options={PROFILES.map((p) => ({ value: p.value, label: p.label }))} />
      </div>
      <div className="cols cols-2">
        <div>
          <Fig w={W} h={H} label="Groove profile over three periods" scale={phaseKind ? 'Phase delay over three periods.' : 'Transmission over three periods.'}>
            <polyline points={pts(prof)} className="df-profile" />
            <line x1={0} y1={H - 10} x2={W} y2={H - 10} className="df-thin" />
            <text x={2} y={10} className="df-tiny">{phaseKind ? 'phase delay' : 'transmission'}</text>
          </Fig>
          {spec.depth && <Slider label={spec.depth.label} value={depth} min={spec.depth.min} max={spec.depth.max} step={spec.depth.step} unit={spec.depth.unit} onChange={(v) => setDepths({ ...depths, [kind]: v })} />}
        </div>
        <EffBars bars={ms.map((m, i) => ({ label: `${m > 0 ? '+' : ''}${m}`, value: etas[i], color: m === 0 ? 'var(--muted)' : 'var(--accent)', title: `order ${m}: ${fmt(100 * etas[i], 3)}%` }))} />
      </div>
      <p className="note">Order 0: {pct(etas[3])}; order +1: {pct(etas[4])}; order −1: {pct(etas[2])}. Reference values (scalar theory, all exact): sawtooth of one wave depth, 100% in +1; binary phase of π depth, 0% in order 0 and 4/π² = 40.5% in each of ±1; sinusoidal phase, at most J₁²(1.84) = 33.9% in each of ±1; 50% bars, 25% in order 0 and 1/π² = 10.1% in each of ±1; sinusoidal amplitude, 25% and 6.25%. Symmetric profiles always split equally between +m and −m; only an asymmetric profile (the sawtooth) can favor one side.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 5. coherent versus incoherent illumination */

const SOURCES = [
  { name: 'laser', bw: 0, src: 0 },
  { name: 'LED, collimated', bw: 30, src: 0.3 },
  { name: 'white light through a pinhole', bw: 300, src: 0.03 },
  { name: 'extended white source', bw: 300, src: 1.5 },
  { name: 'laser, diverging 1°', bw: 0, src: 1 },
];

export function CoherenceLab() {
  const [nm, setNm] = useState(550);
  const [bw, setBw] = useState(0);
  const [src, setSrc] = useState(0);
  const [N, setN] = useState(60);
  const [lpmm, setLpmm] = useState(300);
  const [norm, setNorm] = useState(false);
  const d = periodUm(lpmm), lam = nm / 1000;
  const q = useDeferredValue({ nm, bw, src, N, lpmm });
  const res = useMemo(() => {
    const dq = periodUm(q.lpmm), lq = q.nm / 1000;
    const sMax = Math.sin(50 * DEG);
    const ns = clamp(Math.ceil((2 * sMax) / (lq / (q.N * dq)) * 8), 2000, 14000);
    const r = gratingFarField({ d: dq, a: dq / 2, N: q.N, lambda0: lq, bandwidth: q.bw / 1000, sourceDeg: q.src, thetaIDeg: 0, sMin: -sMax, sMax, ns });
    const th = Float64Array.from(r.s, (s) => Math.asin(s) / DEG);
    // strip: resample RGB onto columns uniform in angle
    const cols = 480, strip = new Float32Array(cols * 3), s0 = r.s[0], ds = r.s[1] - r.s[0];
    for (let c = 0; c < cols; c++) {
      const t = -50 + ((c + 0.5) * 100) / cols, f = (Math.sin(t * DEG) - s0) / ds, i = clamp(Math.floor(f), 0, ns - 2);
      for (let k = 0; k < 3; k++) strip[3 * c + k] = r.rgb[3 * i + k];
    }
    let mx = 0;
    for (let i = 0; i < ns; i++) mx = Math.max(mx, r.I[i]);
    return { th, I: r.I, strip, mx };
  }, [q]);
  const Nc = src > 0 ? lam / (d * src * DEG) : Infinity;
  const Lc = coherenceLength(lam, bw / 1000);
  const R1 = effectiveResolvingPower(1, N, lam, d, src);
  const col = bw > 0 ? 'var(--fg)' : wavelengthCss(nm, 0.9);
  return (
    <div className="demo">
      <div className="row tight">
        {SOURCES.map((s) => <button key={s.name} className="btn" onClick={() => { setBw(s.bw); setSrc(s.src); }}>{s.name}</button>)}
      </div>
      <div className="cols cols-2">
        <Slider label="Source angular size Δθ" value={src} min={0} max={2} step={0.01} unit="°" onChange={setSrc} />
        <Slider label="Spectral width Δλ" value={bw} min={0} max={300} step={1} unit="nm" onChange={setBw} />
        <Slider label="Center wavelength" value={nm} min={400} max={700} step={1} unit="nm" onChange={setNm} color={wavelengthCss(nm, 0.9)} />
        <Slider label="Illuminated grooves N" value={N} min={5} max={300} step={1} onChange={setN} />
        <Slider label="Groove density" value={lpmm} min={100} max={1200} step={10} unit="lines/mm" onChange={setLpmm} />
        <Toggle label="scale the plot to its highest peak" value={norm} onChange={setNorm} />
      </div>
      <LinePlot height={210} xLabel="angle θ (degrees)" yLabel={norm ? 'intensity (highest peak = 1)' : 'intensity (laser order 0 = 1)'} yRange={[0, 1.05]} xRange={[-50, 50]}
        series={[{ x: res.th, y: norm ? Array.from(res.I, (v) => v / (res.mx || 1)) : res.I, color: col, width: 1.4, area: true }]} legend="none" />
      <Strip rgb={res.strip} label="The far-field pattern in color as it would appear on a screen" gamma={0.55} />
      <table className="calc-table">
        <tbody>
          <tr><td>Spatial coherence width at the grating, λ/Δθ</td><td>{isFinite(Nc) ? `${fmt(coherenceWidth(lam, src), 3)} µm ≈ ${fmt(Nc, 3)} grooves` : 'whole grating (point source)'}</td><td className="muted">lit width: {fmt(N * d, 4)} µm = {N} grooves</td></tr>
          <tr><td>Coherence length λ²/Δλ</td><td>{isFinite(Lc) ? `${fmt(Lc, 3)} µm` : 'unlimited (ideal laser)'}</td><td className="muted">path difference across the grating in order 1: Nλ = {fmt(N * lam, 4)} µm</td></tr>
          <tr><td>Resolving power in order 1</td><td>{R1 >= 10 ? Math.round(R1).toLocaleString('en-US') : fmt(R1, 3)}</td><td className="muted">{R1 < N ? 'limited by the source size, not by N' : 'set by the number of grooves'}</td></tr>
        </tbody>
      </table>
      <p className="note">Computed as an incoherent sum: every wavelength and every point of the source makes its own sharp set of orders, and their intensities add. A tilt of the source point shifts every order by the same angle, so source size broadens all orders equally (order 0 included). A change of wavelength moves order m by m·Δλ/(d cos θ), so bandwidth leaves order 0 sharp and smears higher orders into longer and longer spectra. Energy is conserved: broadened orders are lower. (Flat-top source and spectrum; slit width d/2.)</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 6. the DMD */

const PITCHES = [
  { value: 5.4, label: '5.4 µm (e.g. 0.2-inch class)' },
  { value: 7.56, label: '7.56 µm (e.g. DLP6500, DLP9000)' },
  { value: 10.8, label: '10.8 µm' },
  { value: 13.68, label: '13.68 µm (e.g. DLP7000)' },
];

export function DmdLab() {
  const [pitch, setPitch] = useState(7.56);
  const [tilt, setTilt] = useState<'12' | '17'>('12');
  const [nm, setNm] = useState(532);
  const [inc, setInc] = useState(24);
  const [ang, setAng] = useState(12);
  const [flip, setFlip] = useState(false);
  const flipT = useRef(0);
  const [light, setLight] = useState<'laser' | 'led'>('laser');
  const gid = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const T = Number(tilt), lam = nm / 1000;
  // continuous tilt: the sign says ON (+) or OFF (−); the flip animation swings OFF → ON → OFF
  useLoop(flip && inView, (dt) => { flipT.current += dt; setAng(-T * Math.cos((Math.PI * flipT.current) / 3)); });
  const state: 'on' | 'off' = ang >= 0 ? 'on' : 'off', tiltDeg = Math.abs(ang);
  const setTiltKind = (v: '12' | '17') => { setTilt(v); setAng((a) => (a >= 0 ? 1 : -1) * Number(v) * Math.min(1, Math.abs(a) / T)); };
  const opts = { pitch, tiltDeg, lambda: lam, incDeg: inc, state };
  const r = useMemo(() => dmdOrders(opts), [pitch, tiltDeg, lam, inc, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = dmdGeometry(opts);
  const offG = dmdGeometry({ ...opts, tiltDeg: T, state: 'off' }), onG = dmdGeometry({ ...opts, tiltDeg: T, state: 'on' });
  const blz = dmdBlazeWavelengths({ pitch, tiltDeg, incDeg: inc, state }, 0.4, 1.1);
  const col = wavelengthCss(nm, 0.9);
  const ranked = [...r.orders].sort((a, b) => b.eta - a.eta);
  const top4 = ranked.slice(0, 4), top6 = ranked.slice(0, 6);
  const totalProp = r.orders.reduce((a, o) => a + o.eta, 0);
  const bars = [...top6.map((o) => ({ label: `${o.mx},${o.my}`, value: o.eta, color: col, title: `order (${o.mx}, ${o.my}): ${fmt(100 * o.eta, 3)}% of the power` })),
    { label: 'rest', value: Math.max(0, totalProp - top6.reduce((a, o) => a + o.eta, 0)), color: 'var(--muted)', title: 'all other propagating orders together' }];
  const mis = r.alpha[0] - Math.round(r.alpha[0]);
  // side view in the diagonal plane
  const W = 460, H = 200, cx = 230, cy = 170, L = 140;
  const tb = ang * DEG;
  const mirrors = Array.from({ length: 7 }, (_, i) => {
    const mx = cx + (i - 3) * 40, hw = 17;
    return [[mx - hw * Math.cos(tb), cy - hw * Math.sin(tb)], [mx + hw * Math.cos(tb), cy + hw * Math.sin(tb)]] as [number, number][];
  });
  const sInU = -Math.sin(inc * DEG);
  const diag: { m: number; th: number; eta: number }[] = [];
  for (let m = -60; m <= 60; m++) {
    const su = sInU + (Math.SQRT2 * m * lam) / pitch;
    if (Math.abs(su) >= 1) continue;
    const eta = sawtoothEfficiency(m, r.alpha[0]) * sawtoothEfficiency(m, r.alpha[1]);
    if (eta > 0.002) diag.push({ m, th: Math.asin(su) / DEG, eta });
  }
  const ray = (th: number, len = L): [number, number] => [cx + len * Math.sin(th * DEG), cy - len * Math.cos(th * DEG)];
  const incS = ray(inc, L);
  // order grid in direction-cosine space
  const G = 240, gc = G / 2 + 10, gs = G / 2;
  const P = (sx: number, sy: number): [number, number] => [gc + gs * sx, gc - gs * sy];
  const [bx, by] = P(r.sSpec[0], r.sSpec[1]);
  const envR = gs * (lam / pitch);
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <Segmented value={light} onChange={setLight} options={[{ value: 'laser', label: 'laser (coherent)' }, { value: 'led', label: 'LED (incoherent, broadband)' }]} />
        <Segmented value={tilt} onChange={setTiltKind} options={[{ value: '12', label: '±12°' }, { value: '17', label: '±17°' }]} />
        <button className={`btn ${ang <= -T + 1e-9 && !flip ? 'primary' : ''}`} onClick={() => { setFlip(false); setAng(-T); }}>mirrors OFF</button>
        <button className={`btn ${ang >= T - 1e-9 && !flip ? 'primary' : ''}`} onClick={() => { setFlip(false); setAng(T); }}>mirrors ON</button>
        <button className="btn" onClick={() => { if (!flip) flipT.current = Math.acos(Math.max(-1, Math.min(1, -ang / T))) * 3 / Math.PI; setFlip(!flip); }}>{flip ? '❚❚ Stop' : '▶ Flip the mirrors slowly'}</button>
      </div>
      <Slider label="Mirror tilt now (− = OFF side, + = ON side)" value={+ang.toFixed(1)} min={-T} max={T} step={0.1} unit="°" onChange={(v) => { setFlip(false); setAng(v); }} />
      <p className="note">Real mirrors snap between −{T}° and +{T}° in a few microseconds; the slider and the slow flip show what happens on the way, so you can watch the blaze envelope (+) slide across the fixed grid of orders and the power hop from order to order.</p>
      <div className="cols cols-2">
        <Slider label="Wavelength" value={nm} min={400} max={1100} step={1} unit="nm" onChange={setNm} color={col} />
        <Slider label="Incidence angle (diagonal plane)" value={inc} min={0} max={50} step={0.1} unit="°" onChange={setInc} />
        <Select label="Mirror pitch" value={pitch} options={PITCHES} onChange={setPitch} />
        <div className="row tight">
          <button className="btn" onClick={() => setInc(2 * tiltDeg)}>Incidence = 2 × tilt (ON beam along the normal)</button>
          {blz.length > 0 && <button className="btn" onClick={() => { const b = blz.reduce((p, q2) => (Math.abs(q2.lambda * 1000 - nm) < Math.abs(p.lambda * 1000 - nm) ? q2 : p)); setNm(Math.round(b.lambda * 1000)); }}>Nearest blazed wavelength</button>}
        </div>
      </div>
      <Fig wide w={W} h={H} label="Side view of tilted micromirrors in the diagonal plane, with the incident beam and the diffraction orders" scale="Cut through the diagonal plane; mirrors enlarged, angles exact.">
        <line x1={cx} y1={20} x2={cx} y2={cy + 30} className="df-normal" />
        {mirrors.map((m, i) => <polyline key={i} points={pts(m)} className="df-mirror" />)}
        <line x1={incS[0]} y1={incS[1]} x2={cx} y2={cy} className="df-beam-under" />
        <line x1={incS[0]} y1={incS[1]} x2={cx} y2={cy} className="df-beam df-flow" stroke={light === 'laser' ? col : 'var(--fg)'} />
        {light === 'laser'
          ? diag.map((o) => { const e = ray(o.th), t2 = ray(o.th, L - 30); return <g key={o.m}><line x1={cx} y1={cy} x2={e[0]} y2={e[1]} stroke={col} strokeWidth={0.8 + 4 * o.eta} opacity={0.25 + 0.75 * Math.sqrt(o.eta)} className="df-order" />{o.eta > 0.04 && <text x={t2[0] + (o.th <= g.specDeg ? -6 : 6)} y={t2[1]} textAnchor={o.th <= g.specDeg ? 'end' : 'start'} className="df-tiny df-olabel">({o.m},{o.m}) {Math.round(100 * o.eta)}%</text>}</g>; })
          : <path d={`M ${cx} ${cy} L ${ray(g.specDeg - 4)[0]} ${ray(g.specDeg - 4)[1]} L ${ray(g.specDeg + 4)[0]} ${ray(g.specDeg + 4)[1]} Z`} className="df-ledcone" />}
        <line x1={cx} y1={cy} x2={ray(g.specDeg, L + 10)[0]} y2={ray(g.specDeg, L + 10)[1]} className="df-specline" />
        <text x={ray(g.specDeg, L + 16)[0]} y={ray(g.specDeg, L + 16)[1]} textAnchor="middle" className="df-tiny">mirror reflection ({fmt(g.specDeg, 3)}°)</text>
        <text x={incS[0]} y={incS[1] - 6} textAnchor="middle" className="df-tiny">incident ({fmt(inc, 3)}°)</text>
        <text x={8} y={H - 6} className="df-tiny">{Math.abs(ang) < 0.05 ? 'mirrors flat (0°): the array acts like a plain mirror plus a grid' : `${state === 'on' ? 'ON side' : 'OFF side'}: mirrors tilted ${ang > 0 ? '+' : '−'}${fmt(Math.abs(ang), 3)}° about the diagonal`}</text>
      </Fig>
        <Fig grid w={G + 20} h={G + 20} label="Two-dimensional grid of diffraction orders of the DMD in direction-cosine space with the blaze envelope" scale="Direction cosines (sx, sy); circle = 90°.">
          <defs><radialGradient id={`df-g-${gid}`}><stop offset="0%" stopColor={col} stopOpacity={0.85} /><stop offset="100%" stopColor={col} stopOpacity={0} /></radialGradient></defs>
          <circle cx={gc} cy={gc} r={gs} className="df-unit" />
          <line x1={gc - gs} y1={gc + gs} x2={gc + gs} y2={gc - gs} className="df-thin" />
          {light === 'led' && <ellipse cx={bx} cy={by} rx={envR * 1.6} ry={envR * 1.6} fill={`url(#df-g-${gid})`} />}
          {r.orders.map((o) => {
            const [x, y] = P(o.sx, o.sy);
            const big = o.eta > 0.01;
            return <circle key={`${o.mx},${o.my}`} cx={x} cy={y} r={light === 'laser' ? (big ? 1 + 7 * Math.sqrt(o.eta) : 0.7) : 0.6} fill={light === 'laser' && big ? col : 'var(--muted)'} opacity={light === 'laser' ? 1 : 0.35} />;
          })}
          {(() => { const [x, y] = P(r.sIn[0], r.sIn[1]); return <g><circle cx={x} cy={y} r={4} className="df-zero" /><text x={x + 6} y={y + 12} className="df-tiny">(0,0): flat-mirror direction</text></g>; })()}
          {light === 'laser' && <circle cx={P(r.best.sx, r.best.sy)[0]} cy={P(r.best.sx, r.best.sy)[1]} r={11} className="df-best" />}
          <path d={`M ${bx - 6} ${by} L ${bx + 6} ${by} M ${bx} ${by - 6} L ${bx} ${by + 6}`} className="df-cross" />
          <text x={6} y={14} className="df-tiny">{light === 'laser' ? 'dots: orders (area ∝ efficiency)' : 'orders smeared: the light follows the mirrors'}</text>
          <text x={6} y={G + 16} className="df-tiny">+ = mirror (blaze) direction</text>
        </Fig>
        {light === 'laser' && (() => {
          const Z = 260, top = 18, zc = Z / 2, sp = 58; // pixels per order
          const step = lam / pitch;
          const Q = (sx: number, sy: number): [number, number] => [zc + ((sx - r.sSpec[0]) / step) * sp, top + zc - ((sy - r.sSpec[1]) / step) * sp];
          const near = r.orders.filter((o) => { const [x, y] = Q(o.sx, o.sy); return x > 14 && x < Z - 14 && y > top + 10 && y < top + Z - 30; });
          const [ex, ey] = Q(r.sSpec[0], r.sSpec[1]);
          return (
            <Fig grid w={Z} h={Z + 2 * top} label="Zoom on the brightest orders of the DMD, with the share of power in each" scale="Zoom on the blaze envelope; dot area ∝ power.">
              <rect x={0} y={top} width={Z} height={Z} className="df-screen" />
              <circle cx={ex} cy={ey} r={sp * 0.9} className="df-env" />
              {near.map((o) => {
                const [x, y] = Q(o.sx, o.sy), rr = 1.2 + 22 * Math.sqrt(o.eta);
                return <g key={`z${o.mx},${o.my}`}>
                  <circle cx={x} cy={y} r={rr} fill={col} opacity={0.3 + 0.7 * Math.min(1, Math.sqrt(o.eta) * 1.5)} />
                  <text x={x} y={y + Math.max(rr, 4) + 10} textAnchor="middle" className="df-tiny df-zlab">({o.mx},{o.my})</text>
                  {o.eta >= 0.005 && <text x={x} y={y + Math.max(rr, 4) + 20} textAnchor="middle" className="df-tiny df-zlab df-olabel">{o.eta >= 0.1 ? Math.round(100 * o.eta) : fmt(100 * o.eta, 2)}%</text>}
                </g>;
              })}
              <path d={`M ${ex - 7} ${ey} L ${ex + 7} ${ey} M ${ex} ${ey - 7} L ${ex} ${ey + 7}`} className="df-cross" />
              <text x={0} y={12} className="df-tiny">Each dot: order (mx, my) and its share of the power</text>
              <text x={0} y={Z + top + 13} className="df-tiny">+ and dashed circle: blaze envelope (main lobe)</text>
            </Fig>
          );
        })()}
        <table className="calc-table">
          <tbody>
            <tr><td>Blaze parameter along each mirror edge (αx = αy)</td><td><b>{fmt(r.alpha[0], 4)}</b></td><td className="muted">{Math.abs(mis) < 0.1 ? 'close to an integer: blazed' : Math.abs(mis) > 0.4 ? 'near a half-integer: worst case, light split over four orders' : 'between orders: light split'}</td></tr>
            {light === 'laser' && <tr><td>Brightest order (mx, my)</td><td>({r.best.mx}, {r.best.my}): <b>{fmt(100 * r.best.eta, 3)}%</b></td><td className="muted">next: {top4.slice(1).map((o) => `(${o.mx}, ${o.my}) ${fmt(100 * o.eta, 2)}%`).join(', ')}</td></tr>}
            <tr><td>Order spacing λ/p</td><td>{fmt((lam / pitch) / DEG, 3)}°</td><td className="muted">{light === 'led' ? 'an LED beam usually spans more than this, and Δλ smears order m by m·Δλ/p' : 'orders are this far apart near the normal'}</td></tr>
            <tr><td>Blazed wavelengths for this geometry (400–1100 nm)</td><td colSpan={2}>{blz.length ? blz.map((b) => `${fmt(b.lambda * 1000, 4)} nm (m = ${b.m})`).join(', ') : 'none'}</td></tr>
            <tr><td>ON / OFF beam directions</td><td colSpan={2}>{fmt(onG.specDeg, 3)}° / {fmt(offG.specDeg, 3)}° from the normal, in the diagonal plane</td></tr>
          </tbody>
        </table>
      {light === 'laser' && <>
        <h4>Where the power goes</h4>
        <EffBars bars={bars} />
        <p className="note">Share of the reflected power in the six brightest orders (mx, my) and in all the others together; hover a bar for its exact value. Flip the mirrors and watch the bars: at each instant only the orders under the blaze envelope get light.</p>
      </>}
      <p className="note">Scalar model: every mirror a flat tilted reflector filling its pitch, so the order efficiencies are sinc²[π(mx − αx)]·sinc²[π(my − αy)] and sum to 100%. Real devices lose a further 10–30% to the gaps between mirrors (fill factor about 90%), the window and the aluminum reflectivity.</p>
    </div>
  );
}


/* ------------------------------------------------------------------ 7. what each order carries: a DMD pattern in a 4f system */

/** Draws a gray-scale N×N (or cropped) array into a small canvas shown with crisp, enlarged pixels. */
function PixelCanvas({ data, N, crop = N, map, label }: { data: Float64Array; N: number; crop?: number; map: (v: number) => number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    c.width = crop; c.height = crop;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const img = ctx.createImageData(crop, crop), o = (N - crop) / 2;
    for (let y = 0; y < crop; y++) for (let x = 0; x < crop; x++) {
      const g = Math.round(255 * clamp(map(data[(y + o) * N + x + o]), 0, 1)), k = 4 * (y * crop + x);
      img.data[k] = g; img.data[k + 1] = g; img.data[k + 2] = g; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [data, N, crop, map]);
  return <canvas ref={ref} className="ff-canvas" role="img" aria-label={label} />;
}

const FILTERS_PERIODIC: { value: FourierFilter; label: string }[] = [
  { value: 'all', label: 'keep all' },
  { value: 'block0', label: 'block order 0' },
  { value: 'only0', label: 'only order 0' },
  { value: 'pm1', label: 'only ±1' },
  { value: '0pm1', label: '0 and ±1' },
  { value: 'lowpass', label: 'iris (low-pass)' },
];
const FILTERS_LETTER: { value: FourierFilter; label: string }[] = [
  { value: 'all', label: 'keep all' },
  { value: 'block0', label: 'block order 0' },
  { value: 'only0', label: 'only order 0' },
  { value: 'lowpass', label: 'iris (low-pass)' },
  { value: 'highpass', label: 'stop (high-pass)' },
];

function filterStory(kind: DmdPattern, f: FourierFilter, nBlocked: number, iris: number): ReactNode {
  if (nBlocked && f === 'all') return 'You blocked orders by hand. Each order is one plane wave leaving the pattern; removing it removes one spatial frequency (one set of fringes) from the image. Blocking only +1 (and not −1) leaves an asymmetric spectrum, which shifts and distorts the bars: the image needs both partners of a pair.';
  if (kind === 'letter') {
    switch (f) {
      case 'all': return 'Every order passes, so the image is a perfect copy of the pattern. The letter and the bars are not periodic, so their light spreads over a continuous spectrum: coarse features near the center, fine features (the bars, the sharp edges) far out.';
      case 'block0': return 'A tiny stop on the center removes the average brightness. Large uniform areas go dark and only the edges glow: the principle of dark-field and Schlieren imaging.';
      case 'only0': return 'Only the center passes: a nearly uniform haze. The center of the spectrum says how much light there is, not where it is.';
      case 'lowpass': return `An iris of radius ${iris} frequency units, like the aperture (NA) of an objective. Fine detail lives far from the center, so it goes first: shrink the iris and the fine bars wash out before the letter does, and every edge rings. This is why resolution is set by the aperture.`;
      default: return `Only frequencies beyond radius ${iris}: the smooth parts vanish and the edges and fine bars remain, like a sharpening filter taken to the extreme.`;
    }
  }
  const lines = kind === 'lines';
  switch (f) {
    case 'all': return 'All orders pass: the image is a perfect copy of the pattern. Each spot in the middle panel is one plane wave; together, with their exact strengths and phases, they rebuild the sharp-edged pattern.';
    case 'block0': return lines
      ? 'Order 0 is the average of the field (0.5 here). Without it the field becomes +0.5 on the bars and −0.5 between them. The camera records |field|², which is 0.25 on both, so the bars disappear: the pattern is still in the light, but only in its phase. Phase-contrast microscopy undoes exactly this. In practice, order 0 is blocked to remove the strong undiffracted background.'
      : 'Without order 0 the average is removed; the dots and the gaps between them now have the same sign problem as the bars, and the image turns into a grid of bright edges and lines, not the dots you displayed.';
    case 'only0': return `Only the average survives: a uniform gray at ${lines ? '25%' : '6.25%'} of full brightness (the fraction of ON mirrors, squared). Order 0 carries how much light there is, never where it is.`;
    case 'pm1': return lines
      ? 'Only the two first orders: two plane waves crossing at a small angle, which interfere into pure cos² fringes with HALF the period of the bars. DMD structured illumination (SIM) uses this on purpose: block order 0 and every higher order, keep ±1, and get a clean, high-contrast sinusoid at the sample.'
      : 'Only the four first orders: two crossed pairs of beams. Their interference makes a smooth egg-crate pattern with half the period along each axis, plus a checkerboard of cross terms.';
    case '0pm1': return 'Orders 0 and ±1 give a smooth sinusoid at the period of the pattern: its coarse shape without sharp edges. The sharp edges live in the higher orders (±3, ±5, …), which the mask removes.';
    default: return `An iris of radius ${iris} frequency units passes the orders inside it, like a lens aperture. With only order 0 inside you see uniform gray; once the first orders fit, the bars appear as a sinusoid; more orders sharpen the edges.`;
  }
}

export function DmdFourierLab() {
  const [kind, setKind] = useState<DmdPattern>('lines');
  const [f, setF] = useState<FourierFilter>('all');
  const [iris, setIris] = useState(12);
  const [blocked, setBlocked] = useState<[number, number][]>([]);
  const N = DMD_N, CROP = 64, f0 = N / DMD_PERIOD, periodic = kind !== 'letter';
  const t = useMemo(() => dmdPattern(kind), [kind]);
  const mask = useMemo(() => filterMask(f, kind, blocked, iris), [f, kind, blocked, iris]);
  const res = useMemo(() => fourierFilter(t, mask), [t, mask]);
  const full = useMemo(() => fourierFilter(t, null), [t]);
  const imgMax = Math.max(1e-12, ...res.image);
  const onFrac = full.passed;
  // spectrum shown with a log scale, the blocked region darkened
  const spec = useMemo(() => {
    const out = new Float64Array(N * N);
    for (let i = 0; i < N * N; i++) out[i] = (Math.log10(res.spectrum[i] + 1e-9) + 6) / 6 * (mask[i] ? 1 : 0.18);
    return out;
  }, [res, mask, N]);
  const ident = useMemo(() => (v: number) => v, []);
  const imgMap = useMemo(() => (v: number) => v / imgMax, [imgMax]);
  const S = 256, sc = S / CROP, o = (N - CROP) / 2;
  const orders: [number, number][] = [];
  if (periodic) for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
    if (orderPower(full.spectrum, ox, oy) > 1e-6) orders.push([ox, oy]);
  }
  const isBlocked = (ox: number, oy: number) => { const [u, v] = orderPixel(ox, oy); return !mask[Math.round(v) * N + Math.round(u)]; };
  const toggle = (ox: number, oy: number) => setBlocked((b) => (b.some(([a, c]) => a === ox && c === oy) ? b.filter(([a, c]) => !(a === ox && c === oy)) : [...b, [ox, oy]]));
  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!periodic) return;
    const r = e.currentTarget.getBoundingClientRect();
    const u = o + ((e.clientX - r.left) / r.width) * CROP, v = o + ((e.clientY - r.top) / r.height) * CROP;
    const ox = Math.round((u - N / 2) / f0), oy = Math.round((v - N / 2) / f0);
    if (Math.abs(ox) <= 3 && Math.abs(oy) <= 3) { setF('all'); toggle(ox, oy); }
  };
  const barOrders = periodic ? (kind === 'lines' ? [-3, -2, -1, 0, 1, 2, 3].map((m) => [m, 0] as [number, number]) : orders.filter(([a, b]) => Math.abs(a) <= 1 && Math.abs(b) <= 1)) : [];
  const bars = barOrders.map(([a, b]) => ({ label: kind === 'lines' ? `${a}` : `${a},${b}`, value: orderPower(full.spectrum, a, b), color: isBlocked(a, b) ? 'var(--muted)' : 'var(--accent)', title: `order (${a}, ${b}): ${fmt(100 * orderPower(full.spectrum, a, b), 3)}% of the light on the DMD${isBlocked(a, b) ? ' (blocked)' : ''}` }));
  const pick = (k: DmdPattern) => { setKind(k); setBlocked([]); setF('all'); };
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={kind} onChange={pick} options={[{ value: 'lines', label: 'bars' }, { value: 'grid', label: 'dot grid' }, { value: 'letter', label: 'letter + fine bars' }]} />
      </div>
      <div className="row tight">
        <Segmented value={f} onChange={(v) => { setF(v); setBlocked([]); }} options={periodic ? FILTERS_PERIODIC : FILTERS_LETTER} />
      </div>
      {(f === 'lowpass' || f === 'highpass') && <Slider label="Iris radius" value={iris} min={1} max={32} step={1} unit=" px" onChange={setIris} />}
      <div className="ff-row">
        <figure className="ff-panel">
          <div className="ff-box"><PixelCanvas data={t} N={N} crop={periodic ? CROP : N} map={ident} label="Binary pattern displayed on the DMD" /></div>
          <figcaption><b>1. On the DMD</b><br />white = mirror ON (light sent into the optics); black = OFF (light sent to the beam dump)</figcaption>
        </figure>
        <figure className="ff-panel">
          <div className="ff-box">
            <PixelCanvas data={spec} N={N} crop={CROP} map={ident} label="Fourier plane: the diffraction orders of the pattern, log scale" />
            <svg viewBox={`0 0 ${S} ${S}`} className="ff-over" onClick={click} style={{ cursor: periodic ? 'pointer' : 'default' }} aria-label="Click an order to block or unblock it">
              {periodic && orders.map(([ox, oy]) => {
                const [u, v] = orderPixel(ox, oy), x = (u - o + 0.5) * sc, y = (v - o + 0.5) * sc, bl = isBlocked(ox, oy);
                if (x < 0 || y < 0 || x > S || y > S) return null;
                return <g key={`${ox},${oy}`}>
                  <circle cx={x} cy={y} r={0.45 * f0 * sc} className={bl ? 'ff-stop' : 'ff-ring'} />
                  {bl && <path d={`M ${x - 6} ${y - 6} L ${x + 6} ${y + 6} M ${x + 6} ${y - 6} L ${x - 6} ${y + 6}`} className="ff-x" />}
                  {(kind === 'lines' ? oy === 0 : Math.abs(ox) + Math.abs(oy) <= 1) && <text x={x} y={y + 0.45 * f0 * sc + 10} textAnchor="middle" className="df-tiny ff-lab">{kind === 'lines' ? (ox > 0 ? `+${ox}` : ox) : `${ox},${oy}`}</text>}
                </g>;
              })}
              {!periodic && (f === 'lowpass' || f === 'highpass') && <circle cx={S / 2 + sc / 2} cy={S / 2 + sc / 2} r={iris * sc} className="ff-iris" />}
            </svg>
          </div>
          <figcaption><b>2. Fourier plane (orders)</b><br />{periodic ? 'click a spot to block or unblock that order; dimmed = blocked' : 'continuous spectrum; dimmed = blocked'}</figcaption>
        </figure>
        <figure className="ff-panel">
          <div className="ff-box"><PixelCanvas data={res.image} N={N} crop={periodic ? CROP : N} map={imgMap} label="Image after the spatial filter" /></div>
          <figcaption><b>3. Image</b><br />brightest point = {fmt(100 * imgMax, 3)}% of an unfiltered ON mirror{imgMax < 0.6 ? ' (display brightened)' : imgMax > 1.05 ? ' (ringing: edges overshoot when orders are cut)' : ''}</figcaption>
        </figure>
      </div>
      <p className="ff-story">{filterStory(kind, f, blocked.length, iris)}</p>
      <table className="calc-table">
        <tbody>
          <tr><td>Light falling on the DMD</td><td><b>100%</b></td><td className="muted">a uniform coherent beam</td></tr>
          <tr><td>Sent into the optics by ON mirrors</td><td><b>{fmt(100 * onFrac, 3)}%</b></td><td className="muted">the rest ({fmt(100 * (1 - onFrac), 3)}%) goes to the OFF beam dump (in the blazed order of the mirror grid, ideal mirrors)</td></tr>
          <tr><td>Passing your filter</td><td><b>{fmt(100 * res.passed, 3)}%</b></td><td className="muted">{fmt((100 * res.passed) / onFrac, 3)}% of the light the ON mirrors sent</td></tr>
        </tbody>
      </table>
      {periodic && <>
        <EffBars bars={bars} max={Math.max(0.05, Math.ceil(Math.max(...bars.map((b) => b.value)) * 20) / 20)} />
        <p className="note">Power in each order of the displayed pattern, as a share of all the light on the DMD; gray bars are blocked. For 50% bars: order 0 gets (½)² = 25%, each first order (1/π)² ≈ 10%, the even orders nothing, and the third orders (1/3π)² ≈ 1.1% for ideal bars (1.3% here, because each bar is exactly eight mirrors wide and the sharp mirror steps add a little to the higher orders).</p>
      </>}
    </div>
  );
}
