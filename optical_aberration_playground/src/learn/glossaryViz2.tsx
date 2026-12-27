/**
 * Animated glossary figures: each one shows the idea behind a term moving, so the definition is
 * something to watch rather than only read. All of them start paused under prefers-reduced-motion.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Slider } from '../ui/controls';
import { zernike } from '../engine/zernike';
import { mtfDiffractionLimited } from '../engine/fourier';

/* ---------- shared animation helpers ---------- */

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Animation clock in seconds with a play/pause state. */
export function useClock(speed = 1) {
  const [on, setOn] = useState(() => !reducedMotion());
  const [t, setT] = useState(0);
  const sp = useRef(speed);
  sp.current = speed;
  useEffect(() => {
    if (!on) return;
    let raf = 0, last = performance.now();
    const f = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = Math.max(last, now);
      setT((x) => x + dt * sp.current);
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return { t, on, toggle: () => setOn((o) => !o), setT };
}

function PlayBtn({ on, toggle }: { on: boolean; toggle: () => void }) {
  return <button className="chip gv-play" onClick={toggle} aria-label={on ? 'Pause animation' : 'Play animation'}>{on ? '❚❚ pause' : '▶ play'}</button>;
}

function Caption({ children }: { children: ReactNode }) {
  return <div className="small muted gv-cap">{children}</div>;
}

const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
const linspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/** Diverging red/blue color for v in [−1, 1]. */
function diverge(v: number, alpha = 1): string {
  const a = Math.min(1, Math.abs(v));
  return v >= 0 ? `rgba(214,72,60,${(a * alpha).toFixed(3)})` : `rgba(47,111,219,${(a * alpha).toFixed(3)})`;
}

/** DPR-aware canvas of a fixed logical size that scales to its container. */
function useCanvas(w: number, h: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * d; c.height = h * d;
  }, [w, h]);
  const ctx = () => {
    const c = ref.current; const g = c?.getContext('2d');
    if (!c || !g) return null;
    const d = c.width / w;
    g.setTransform(d, 0, 0, d, 0, 0);
    return g;
  };
  return { ref, ctx, style: { width: '100%', maxWidth: w, aspectRatio: `${w} / ${h}`, display: 'block' } as const };
}

/* ---------- orthogonality ---------- */

type Shape = { id: string; label: string; f: (r: number, t: number) => number };
const SHAPES: Shape[] = [
  { id: 'z20', label: 'defocus Z₂⁰', f: (r, t) => zernike(2, 0, r, t, 'normalized') },
  { id: 'z22', label: 'astigmatism 0° Z₂²', f: (r, t) => zernike(2, 2, r, t, 'normalized') },
  { id: 'z2-2', label: 'astigmatism 45° Z₂⁻²', f: (r, t) => zernike(2, -2, r, t, 'normalized') },
  { id: 'z11', label: 'tilt Z₁¹', f: (r, t) => zernike(1, 1, r, t, 'normalized') },
  { id: 'z31', label: 'coma Z₃¹', f: (r, t) => zernike(3, 1, r, t, 'normalized') },
  { id: 'z40', label: 'spherical Z₄⁰', f: (r, t) => zernike(4, 0, r, t, 'normalized') },
  { id: 'r2', label: 'ρ² (Seidel defocus)', f: (r) => r * r },
  { id: 'r4', label: 'ρ⁴ (Seidel spherical)', f: (r) => r ** 4 },
];

const NG = 56;
interface Sampled { v: Float64Array; ang: Float64Array; inside: Uint8Array }
function sample(f: Shape['f']): Sampled {
  const v = new Float64Array(NG * NG), ang = new Float64Array(NG * NG), inside = new Uint8Array(NG * NG);
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
    const x = -1 + (2 * (j + 0.5)) / NG, y = 1 - (2 * (i + 0.5)) / NG, r = Math.hypot(x, y), k = i * NG + j;
    let a = Math.atan2(y, x); if (a < 0) a += 2 * Math.PI;
    ang[k] = a;
    if (r <= 1) { inside[k] = 1; v[k] = f(r, Math.atan2(y, x)); }
  }
  return { v, ang, inside };
}

/**
 * (1/π)∬ f g dA over the unit disk by midpoint polar quadrature (error ~1e-4 for low-order Zernikes),
 * with the running sum as a function of the polar angle swept so far (cum[i] = up to angle 2πi/NT).
 */
export function polarProducts(f: Shape['f'], g: Shape['f'], NT = 180, NR = 240) {
  const cum = new Float64Array(NT + 1);
  let aa = 0, bb = 0, s = 0;
  const dA = (1 / NR) * ((2 * Math.PI) / NT) / Math.PI;
  for (let i = 0; i < NT; i++) {
    const th = ((i + 0.5) * 2 * Math.PI) / NT;
    for (let j = 0; j < NR; j++) {
      const r = (j + 0.5) / NR, fv = f(r, th), gv = g(r, th);
      s += fv * gv * r * dA; aa += fv * fv * r * dA; bb += gv * gv * r * dA;
    }
    cum[i + 1] = s;
  }
  return { cum, aa, bb };
}

function VectorAnalogy() {
  const { t, on, toggle } = useClock(0.45);
  const ang = (t % 1) * 2 * Math.PI;
  const dot = Math.cos(ang);
  const O: [number, number] = [70, 70], L = 52;
  const B: [number, number] = [O[0] + L * Math.cos(ang), O[1] - L * Math.sin(ang)];
  const proj = O[0] + L * dot;
  const ortho = Math.abs(dot) < 0.06;
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 135" className="gv-svg" role="img" aria-label="Two arrows: the dot product vanishes when they are perpendicular">
        <line x1={10} y1={O[1]} x2={135} y2={O[1]} className="gv-axis" />
        <line x1={B[0]} y1={B[1]} x2={proj} y2={O[1]} className="gv-dash" />
        <line x1={O[0]} y1={O[1]} x2={proj} y2={O[1]} stroke="var(--good)" strokeWidth={5} strokeLinecap="round" opacity={0.75} />
        <line x1={O[0]} y1={O[1]} x2={O[0] + L} y2={O[1]} stroke="#d6483c" strokeWidth={2.5} markerEnd="url(#gv-ah-r)" />
        <line x1={O[0]} y1={O[1]} x2={B[0]} y2={B[1]} stroke="var(--accent)" strokeWidth={2.5} markerEnd="url(#gv-ah-b)" />
        <defs>
          <marker id="gv-ah-r" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L8,4L0,8z" fill="#d6483c" /></marker>
          <marker id="gv-ah-b" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L8,4L0,8z" fill="var(--accent)" /></marker>
        </defs>
        <text x={O[0] + L + 4} y={O[1] + 14} className="gv-t" fill="#d6483c">A</text>
        <text x={B[0] + 4} y={B[1] - 4} className="gv-t" fill="var(--accent)">B</text>
        <text x={150} y={34} className="gv-t">shadow of B on A</text>
        <text x={150} y={52} className="gv-t">A·B = cos {Math.round((ang * 180) / Math.PI)}° =</text>
        <text x={150} y={74} className="gv-big" fill={ortho ? 'var(--good)' : 'var(--fg)'}>{dot.toFixed(2)}</text>
        <text x={150} y={98} className="gv-t" fill={ortho ? 'var(--good)' : 'var(--muted)'}>{ortho ? 'orthogonal: no shadow' : Math.abs(dot) > 0.94 ? 'parallel: full overlap' : 'partly overlapping'}</text>
      </svg>
      <div className="row tight"><PlayBtn on={on} toggle={toggle} /></div>
      <Caption>For arrows, orthogonal means perpendicular: B casts no shadow on A, so moving along B never moves you along A. The dot product (multiply matching components, add them up) measures that shadow.</Caption>
    </div>
  );
}

function FunctionOrthogonality() {
  const [a, setA] = useState('z22');
  const [b, setB] = useState('z2-2');
  const { t, on, toggle } = useClock(1);
  const A = useMemo(() => sample(SHAPES.find((s) => s.id === a)!.f), [a]);
  const Bs = useMemo(() => sample(SHAPES.find((s) => s.id === b)!.f), [b]);
  const prod = useMemo(() => A.v.map((x, k) => x * Bs.v[k]), [A, Bs]);
  const q = useMemo(() => polarProducts(SHAPES.find((s) => s.id === a)!.f, SHAPES.find((s) => s.id === b)!.f), [a, b]);
  const nA = Math.sqrt(q.aa), nB = Math.sqrt(q.bb), total = q.cum[q.cum.length - 1];
  const phase = t % 5.2; // 4 s sweep, 1.2 s hold
  const sweep = Math.min(1, phase / 4) * 2 * Math.PI;
  const running = q.cum[Math.min(q.cum.length - 1, Math.floor((sweep / (2 * Math.PI)) * (q.cum.length - 1)))];
  const cosAng = total / (nA * nB || 1);
  const c = useCanvas(330, 118);
  useEffect(() => {
    const g = c.ctx(); if (!g) return;
    g.clearRect(0, 0, 330, 118);
    const S = 100, cell = S / NG;
    const maxA = Math.max(...A.v.map(Math.abs)) || 1, maxB = Math.max(...Bs.v.map(Math.abs)) || 1, maxP = Math.max(...prod.map(Math.abs)) || 1;
    const panels: [Float64Array, number, number, boolean][] = [[A.v, maxA, 5, false], [Bs.v, maxB, 115, false], [prod, maxP, 225, true]];
    for (const [v, m, x0, sw] of panels) for (let k = 0; k < v.length; k++) {
      if (!A.inside[k]) continue;
      const i = Math.floor(k / NG), j = k % NG;
      const dim = sw && A.ang[k] > sweep ? 0.18 : 1;
      g.fillStyle = diverge(v[k] / m, dim);
      g.fillRect(x0 + j * cell, 4 + i * cell, cell + 0.4, cell + 0.4);
    }
    // sweep hand on the product map
    const cx = 275, cy = 54;
    g.strokeStyle = 'rgba(128,128,128,0.9)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 50 * Math.cos(sweep), cy - 50 * Math.sin(sweep)); g.stroke();
    g.fillStyle = 'rgba(128,128,128,0.95)'; g.font = '13px sans-serif'; g.textAlign = 'center';
    g.fillText('×', 110, 58); g.fillText('=', 220, 58);
  }, [A, Bs, prod, sweep, c]);
  const frac = running / (nA * nB || 1);
  return (
    <div className="gv-block">
      <div className="row tight gv-selects">
        <label className="small">A <select value={a} onChange={(e) => setA(e.target.value)}>{SHAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label className="small">B <select value={b} onChange={(e) => setB(e.target.value)}>{SHAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <PlayBtn on={on} toggle={toggle} />
      </div>
      <canvas ref={c.ref} style={c.style} aria-label="Map A times map B gives a product map that the sweep adds up" />
      <div className="gv-labels small muted"><span>A</span><span>B</span><span>A·B, added up by the sweep</span></div>
      <div className="gv-bar" aria-label="Running sum of A times B">
        <div className="gv-bar-zero" />
        <div className="gv-bar-fill" style={{ left: `${50 + Math.min(0, frac) * 50}%`, width: `${Math.abs(frac) * 50}%`, background: frac >= 0 ? '#d6483c' : 'var(--accent)' }} />
      </div>
      <div className="small">running sum (scaled): <b>{frac.toFixed(2)}</b> · final ⟨A, B⟩ / (|A||B|) = <b style={{ color: Math.abs(cosAng) < 0.02 ? 'var(--good)' : 'var(--warn)' }}>{Math.abs(cosAng) < 0.005 ? '0.00' : cosAng.toFixed(2)}</b> → {Math.abs(cosAng) < 0.02 ? 'orthogonal' : a === b ? 'the same shape: fully parallel' : 'not orthogonal'}</div>
      <Caption>Functions are vectors with one component per point of the pupil. Multiply the two maps point by point and add up the result (the sweep): red adds, blue subtracts. For orthogonal shapes the positive and negative parts cancel exactly. Try ρ² with ρ⁴: the raw Seidel shapes overlap, which is why Zernike polynomials add the balancing terms (Z₄⁰ = √5(6ρ⁴ − 6ρ² + 1)).</Caption>
    </div>
  );
}

export function OrthogonalityAnim() {
  return (
    <div>
      <VectorAnalogy />
      <FunctionOrthogonality />
      <Caption><b>Why it matters:</b> with an orthogonal set, the amount of each shape is found independently (project the wavefront onto it), and adding or removing one term never changes the others. RMS error then adds in quadrature: σ² = Σ c<sub>j</sub>².</Caption>
    </div>
  );
}

/* ---------- gradient ---------- */

const GRAD_FNS = { x2: { label: 'W = x² (defocus)', f: (x: number) => x * x, d: (x: number) => 2 * x }, x3: { label: 'W = x³', f: (x: number) => x ** 3, d: (x: number) => 3 * x * x }, x4: { label: 'W = x⁴ (spherical)', f: (x: number) => x ** 4, d: (x: number) => 4 * x ** 3 } };
export function GradientAnim() {
  const [k, setK] = useState<keyof typeof GRAD_FNS>('x4');
  const { t, on, toggle } = useClock(0.35);
  const F = GRAD_FNS[k];
  const x0 = Math.sin(t * Math.PI) * 0.98;
  const dmax = k === 'x2' ? 2 : k === 'x3' ? 3 : 4;
  const X = (x: number) => 40 + (x + 1) * 100, Y1 = (y: number) => 62 - y * 46, Y2 = (y: number) => 140 - (y / dmax) * 36;
  const xs = linspace(-1, 1, 81);
  const slope = F.d(x0);
  const drawn = xs.filter((x) => x <= x0);
  return (
    <div className="gv-block">
      <div className="row tight">
        {Object.entries(GRAD_FNS).map(([id, g]) => <button key={id} className={`chip ${id === k ? 'on' : ''}`} onClick={() => setK(id as keyof typeof GRAD_FNS)}>{g.label}</button>)}
        <PlayBtn on={on} toggle={toggle} />
      </div>
      <svg viewBox="0 0 280 182" className="gv-svg" role="img" aria-label="A wavefront curve with its moving tangent, and the slope plotted below">
        <text x={4} y={14} className="gv-t">wavefront W(x)</text>
        <line x1={40} y1={62} x2={240} y2={62} className="gv-axis" />
        <path d={path(xs.map((x) => [X(x), Y1(F.f(x))]))} className="gv-curve" />
        {(() => { const ux = 100, uy = -46 * slope, n = Math.hypot(ux, uy), L = 34; return <line x1={X(x0) - (ux / n) * L} y1={Y1(F.f(x0)) - (uy / n) * L} x2={X(x0) + (ux / n) * L} y2={Y1(F.f(x0)) + (uy / n) * L} stroke="var(--accent2)" strokeWidth={2} />; })()}
        <circle cx={X(x0)} cy={Y1(F.f(x0))} r={4} fill="var(--accent2)" />
        <text x={4} y={96} className="gv-t">slope dW/dx = ray error</text>
        <line x1={40} y1={140} x2={240} y2={140} className="gv-axis" />
        <path d={path(xs.map((x) => [X(x), Y2(F.d(x))]))} className="gv-curve" opacity={0.18} />
        {drawn.length > 1 && <path d={path(drawn.map((x) => [X(x), Y2(F.d(x))]))} stroke="var(--accent2)" strokeWidth={2} fill="none" />}
        <circle cx={X(x0)} cy={Y2(slope)} r={4} fill="var(--accent2)" />
        <line x1={X(x0)} y1={Y1(F.f(x0))} x2={X(x0)} y2={Y2(slope)} className="gv-dash" />
        <text x={250} y={Y2(slope) + 4} className="gv-t">{slope.toFixed(2)}</text>
      </svg>
      <Caption>The gradient is the slope, in every direction, of a map. A ray leaves the pupil perpendicular to the wavefront, so where the wavefront tilts the ray misses the ideal image point by an amount proportional to the slope. Taking a slope lowers the power by one (x⁴ → 4x³): that is why a 4th-degree wavefront term is a 3rd-order ray aberration.</Caption>
    </div>
  );
}

/* ---------- convolution ---------- */

export function ConvolutionAnim() {
  const [sig, setSig] = useState(0.08);
  const { t, on, toggle } = useClock(0.22);
  const N = 241, xs = linspace(-1.2, 1.2, N), dx = xs[1] - xs[0];
  const obj = useMemo(() => xs.map((x) => (Math.abs(x + 0.55) < dx / 2 + 1e-9 ? 1 / dx * 0.06 : 0) + (Math.abs(x + 0.2) < dx / 2 + 1e-9 ? 1 / dx * 0.04 : 0) + (x > 0.3 && x < 0.75 ? 0.6 : 0)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const psf = (u: number) => Math.exp(-(u * u) / (2 * sig * sig)) / (sig * Math.sqrt(2 * Math.PI));
  const out = useMemo(() => xs.map((x) => { let s = 0; for (let j = 0; j < N; j++) s += obj[j] * psf(x - xs[j]) * dx; return s; }), [sig, obj]); // eslint-disable-line react-hooks/exhaustive-deps
  const s0 = -1.1 + ((t % 1.15) / 1) * 2.2;
  const pos = Math.min(1.1, s0);
  const X = (x: number) => 20 + (x + 1.2) * 100;
  const maxOut = Math.max(...out) || 1;
  const objShown = obj.map((v) => Math.min(v, 1.6));
  const prod = xs.map((x, j) => objShown[j] * psf(pos - x) / psf(0));
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 175" className="gv-svg" role="img" aria-label="A blur shape slides across the object; the overlap at each position gives the image there">
        <text x={4} y={12} className="gv-t">object (two points and a bar) and the sliding PSF</text>
        <line x1={20} y1={80} x2={260} y2={80} className="gv-axis" />
        <path d={path(xs.map((x, j) => [X(x), 80 - objShown[j] * 36]))} className="gv-curve" />
        <path d={path(xs.map((x, j) => [X(x), 80 - prod[j] * 36])) + `L${X(1.2)},80L${X(-1.2)},80Z`} fill="var(--accent2)" opacity={0.35} />
        <path d={path(xs.map((x) => [X(x), 80 - (psf(pos - x) / psf(0)) * 52]))} stroke="var(--accent2)" strokeWidth={1.6} fill="none" strokeDasharray="4 3" />
        <text x={4} y={104} className="gv-t">image = object ⊛ PSF</text>
        <line x1={20} y1={165} x2={260} y2={165} className="gv-axis" />
        <path d={path(xs.map((x, j) => [X(x), 165 - (out[j] / maxOut) * 52]))} className="gv-curve" opacity={0.15} />
        <path d={path(xs.filter((x) => x <= pos).map((x) => [X(x), 165 - (out[xs.indexOf(x)] / maxOut) * 52]))} stroke="var(--accent)" strokeWidth={2.2} fill="none" />
        <line x1={X(pos)} y1={84} x2={X(pos)} y2={165} className="gv-dash" />
      </svg>
      <div className="row tight"><Slider label="PSF width" value={sig} min={0.03} max={0.25} step={0.01} onChange={setSig} /><PlayBtn on={on} toggle={toggle} /></div>
      <Caption>Convolution: slide the blur shape (PSF) across the object, multiply, and add up the overlap (shaded); that sum is the image at that position. Each point becomes a copy of the PSF, and the bar's sharp edges become ramps. When the PSF is the same everywhere in the field the system is called isoplanatic, and image = object ⊛ PSF holds exactly.</Caption>
    </div>
  );
}

/* ---------- superposition ---------- */

export function SuperpositionAnim() {
  const { t, on, toggle } = useClock(0.32);
  const [inv, setInv] = useState(false);
  const [parts, setParts] = useState(true);
  const xs = linspace(-1, 1, 161);
  const p = ((t % 1.6) / 1.6) * 3.2 - 1.6;
  const e1 = (x: number) => 0.9 * Math.exp(-(((x - p) / 0.14) ** 2));
  const e2 = (x: number) => (inv ? -0.7 : 0.7) * Math.exp(-(((x + p) / 0.18) ** 2));
  const X = (x: number) => 20 + (x + 1) * 120, Y = (y: number) => 70 - y * 40;
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 128" className="gv-svg" role="img" aria-label="Two pulses pass through each other and leave unchanged">
        <line x1={20} y1={70} x2={260} y2={70} className="gv-axis" />
        {parts && <path d={path(xs.map((x) => [X(x), Y(e1(x))]))} stroke="var(--accent)" strokeWidth={1.4} fill="none" strokeDasharray="4 2" />}
        {parts && <path d={path(xs.map((x) => [X(x), Y(e2(x))]))} stroke="var(--accent2)" strokeWidth={1.4} fill="none" strokeDasharray="4 2" />}
        <path d={path(xs.map((x) => [X(x), Y(e1(x) + e2(x))]))} className="gv-curve" strokeWidth={2.4} />
        <text x={24} y={122} className="gv-t" fill="var(--accent)">pulse 1 →</text>
        <text x={256} y={122} className="gv-t" fill="var(--accent2)" textAnchor="end">← pulse 2</text>
        <text x={140} y={16} className="gv-t" textAnchor="middle">total field = pulse 1 + pulse 2</text>
      </svg>
      <div className="row tight">
        <PlayBtn on={on} toggle={toggle} />
        <label className="small"><input type="checkbox" checked={inv} onChange={(e) => setInv(e.target.checked)} /> flip pulse 2 (cancellation)</label>
        <label className="small"><input type="checkbox" checked={parts} onChange={(e) => setParts(e.target.checked)} /> show the two parts</label>
      </div>
      <Caption>In a linear medium (including vacuum) the total field is just the sum of the separate waves. Where they overlap they add up or cancel, but each pulse leaves the overlap exactly as it entered: neither one knows the other was there.</Caption>
    </div>
  );
}

/* ---------- interference ---------- */

export function InterferenceAnim() {
  const [sep, setSep] = useState(3);
  const [mode, setMode] = useState<'field' | 'intensity'>('field');
  const { t, on, toggle } = useClock(1);
  const W = 120, H = 80, c = useCanvas(280, 187);
  useEffect(() => {
    const g = c.ctx(); if (!g) return;
    const k = 2 * Math.PI / 6, w = 2 * Math.PI * 0.9, s1y = H / 2 - sep * 3, s2y = H / 2 + sep * 3, cell = 280 / W;
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
      const r1 = Math.hypot(j - 4, i - s1y) + 0.5, r2 = Math.hypot(j - 4, i - s2y) + 0.5;
      const a1 = 1 / Math.sqrt(r1 / 8 + 1), a2 = 1 / Math.sqrt(r2 / 8 + 1);
      let v: number;
      if (mode === 'field') v = (a1 * Math.cos(k * r1 - w * t) + a2 * Math.cos(k * r2 - w * t)) / 1.2;
      else { const I = a1 * a1 + a2 * a2 + 2 * a1 * a2 * Math.cos(k * (r1 - r2)); v = I / 1.4; }
      g.fillStyle = mode === 'field' ? diverge(v) : `rgba(240,160,80,${Math.min(1, v).toFixed(3)})`;
      g.fillRect(j * cell, i * cell, cell + 0.5, cell + 0.5);
    }
    g.fillStyle = '#fff'; g.strokeStyle = '#333';
    for (const y of [s1y, s2y]) { g.beginPath(); g.arc(4 * cell, y * cell, 3.5, 0, 7); g.fill(); g.stroke(); }
  }, [t, sep, mode, c]);
  return (
    <div className="gv-block">
      <canvas ref={c.ref} style={{ ...c.style, background: 'var(--plot-bg)', borderRadius: 6 }} aria-label="Waves from two sources overlapping" />
      <div className="row tight">
        <button className={`chip ${mode === 'field' ? 'on' : ''}`} onClick={() => setMode('field')}>field (snapshot)</button>
        <button className={`chip ${mode === 'intensity' ? 'on' : ''}`} onClick={() => setMode('intensity')}>intensity (time average)</button>
        <PlayBtn on={on} toggle={toggle} />
      </div>
      <Slider label="Source separation" value={sep} min={1} max={6} step={0.5} unit="λ" onChange={setSep} />
      <Caption>Two coherent sources: where crests meet crests the field doubles (bright, four times the intensity); where crests meet troughs it cancels (dark). A detector is far too slow to follow the field, so it records the time-averaged intensity, which shows fixed fringes.</Caption>
    </div>
  );
}

/* ---------- coherence ---------- */

export function CoherenceAnim() {
  const [jit, setJit] = useState(1.2);
  const { t, on, toggle } = useClock(1);
  const step = Math.floor(t * 8);
  const rnd = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
  const phi = (rnd(step) * 2 - 1) * jit;
  const V = jit < 1e-6 ? 1 : Math.abs(Math.sin(jit) / jit);
  const xs = linspace(0, 1, 120);
  const strip = (f: (x: number) => number) => xs.map((x, i) => { const v = Math.round(255 * Math.min(1, f(x) / 2)); return <rect key={i} x={20 + i * 2} width={2.2} height={22} fill={`rgb(${v},${Math.round(v * 0.8)},${Math.round(v * 0.45)})`} />; });
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 88" className="gv-svg" role="img" aria-label="Instantaneous and time-averaged fringes">
        <text x={20} y={11} className="gv-t">right now (phase jumps randomly)</text>
        <g transform="translate(0,15)">{strip((x) => 1 + Math.cos(2 * Math.PI * 6 * x + phi))}</g>
        <text x={20} y={56} className="gv-t">what a slow detector records</text>
        <g transform="translate(0,60)">{strip((x) => 1 + V * Math.cos(2 * Math.PI * 6 * x))}</g>
      </svg>
      <div className="row tight"><Slider label="Phase wander between the beams" value={jit} min={0} max={Math.PI} step={0.05} unit="rad" onChange={setJit} /><PlayBtn on={on} toggle={toggle} /></div>
      <div className="small">fringe visibility V = <b>{V.toFixed(2)}</b></div>
      <Caption>Coherence is how steady the phase relation between two waves stays. Fringes are always there at each instant, but if the relative phase wanders faster than the detector integrates, they smear out. Laser light stays coherent over meters to kilometers; sunlight over about a micrometer; an LED over a few to tens of micrometers.</Caption>
    </div>
  );
}

/* ---------- intensity ---------- */

export function IntensityAnim() {
  const { t, on, toggle } = useClock(0.5);
  const xs = linspace(0, 1, 160);
  const X = (x: number) => 30 + x * 230;
  const E = (x: number) => Math.cos(2 * Math.PI * (4 * x - t));
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 150" className="gv-svg" role="img" aria-label="Field oscillation and intensity with its average">
        <text x={4} y={12} className="gv-t" fill="var(--accent)">field E (oscillates ~5×10¹⁴ times per second)</text>
        <line x1={30} y1={45} x2={260} y2={45} className="gv-axis" />
        <path d={path(xs.map((x) => [X(x), 45 - E(x) * 26]))} stroke="var(--accent)" strokeWidth={1.8} fill="none" />
        <text x={4} y={88} className="gv-t" fill="var(--accent2)">E² and its average (what detectors report)</text>
        <line x1={30} y1={140} x2={260} y2={140} className="gv-axis" />
        <path d={path(xs.map((x) => [X(x), 140 - E(x) ** 2 * 44]))} stroke="var(--accent2)" strokeWidth={1.8} fill="none" />
        <line x1={30} y1={118} x2={260} y2={118} stroke="var(--fg)" strokeDasharray="5 3" />
        <text x={262} y={121} className="gv-t">½</text>
      </svg>
      <div className="row tight"><PlayBtn on={on} toggle={toggle} /></div>
      <Caption>Intensity is power per area. For light it is proportional to the time average of the squared field, I = ½ c ε₀ n |E₀|². Because it squares the field, intensities of overlapping coherent waves do not simply add: the cross term 2E₁·E₂ makes the fringes.</Caption>
    </div>
  );
}

/* ---------- Fourier series / transform ---------- */

export function FourierAnim() {
  const { t, on, toggle } = useClock(1);
  const [fixed, setFixed] = useState(0);
  const N = fixed || 1 + (Math.floor(t / 0.7) % 9) * 2;
  const xs = linspace(0, 1, 240);
  const term = (k: number, x: number) => (4 / Math.PI) * Math.sin(2 * Math.PI * k * x) / k;
  const sum = (x: number) => { let s = 0; for (let k = 1; k <= N; k += 2) s += term(k, x); return s; };
  const X = (x: number) => 20 + x * 170, Y = (y: number) => 60 - y * 36;
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 120" className="gv-svg" role="img" aria-label="Sine waves adding up to a square wave, and their amplitudes">
        <line x1={20} y1={60} x2={190} y2={60} className="gv-axis" />
        <path d={path(xs.map((x) => [X(x), Y(x < 0.5 ? 1 : -1)]))} className="gv-curve" opacity={0.25} />
        <path d={path(xs.map((x) => [X(x), Y(term(N, x))]))} stroke="var(--accent2)" strokeWidth={1.2} fill="none" />
        <path d={path(xs.map((x) => [X(x), Y(sum(x))]))} stroke="var(--accent)" strokeWidth={2.2} fill="none" />
        <text x={20} y={114} className="gv-t">sum of {Math.ceil(N / 2)} sine{N > 1 ? 's' : ''} (newest in orange)</text>
        <text x={205} y={12} className="gv-t">spectrum</text>
        <line x1={205} y1={100} x2={275} y2={100} className="gv-axis" />
        {Array.from({ length: 9 }, (_, i) => 2 * i + 1).map((k) => <line key={k} x1={208 + k * 3.6} x2={208 + k * 3.6} y1={100} y2={100 - (70 / k)} stroke={k <= N ? 'var(--accent)' : 'var(--border)'} strokeWidth={3} />)}
        <text x={205} y={114} className="gv-t">frequency →</text>
      </svg>
      <div className="row tight"><Slider label="Terms (0 = animate)" value={fixed} min={0} max={41} step={2} onChange={(v) => setFixed(v ? (v % 2 ? v : v + 1) : 0)} /><PlayBtn on={on} toggle={toggle} /></div>
      <Caption>Any reasonable pattern is a sum of sine waves of different frequencies; the Fourier transform lists how much of each (the spectrum). Sharp edges need high frequencies. A lens limits the highest frequency that gets through, which is why images of edges are never perfectly sharp; the MTF says how strongly each frequency is passed.</Caption>
    </div>
  );
}

/* ---------- autocorrelation (MTF as pupil overlap) ---------- */

export function AutocorrelationAnim() {
  const { t, on, toggle } = useClock(0.25);
  const s = (Math.sin(t * Math.PI - Math.PI / 2) * 0.5 + 0.5) * 2; // shift 0…2 radii
  const R = 34, cx = 70, cy = 62;
  const nu = s / 2;
  const nus = linspace(0, 1, 60);
  const PX = (v: number) => 160 + v * 105, PY = (m: number) => 110 - m * 90;
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 125" className="gv-svg" role="img" aria-label="Two pupil copies slide apart; their overlap area traces the MTF">
        <defs><clipPath id="gv-clipA"><circle cx={cx - s * R / 2} cy={cy} r={R} /></clipPath></defs>
        <circle cx={cx - s * R / 2} cy={cy} r={R} fill="var(--accent)" opacity={0.25} stroke="var(--accent)" />
        <circle cx={cx + s * R / 2} cy={cy} r={R} fill="var(--accent2)" opacity={0.25} stroke="var(--accent2)" />
        <circle cx={cx + s * R / 2} cy={cy} r={R} fill="var(--good)" opacity={0.6} clipPath="url(#gv-clipA)" />
        <text x={cx} y={118} className="gv-t" textAnchor="middle">pupil and a shifted copy</text>
        <line x1={160} y1={110} x2={270} y2={110} className="gv-axis" />
        <line x1={160} y1={110} x2={160} y2={16} className="gv-axis" />
        <path d={path(nus.map((v) => [PX(v), PY(mtfDiffractionLimited(v))]))} className="gv-curve" opacity={0.25} />
        <path d={path(nus.filter((v) => v <= nu).map((v) => [PX(v), PY(mtfDiffractionLimited(v))]))} stroke="var(--good)" strokeWidth={2.4} fill="none" />
        <circle cx={PX(nu)} cy={PY(mtfDiffractionLimited(Math.min(1, nu)))} r={4} fill="var(--good)" />
        <text x={166} y={14} className="gv-t">MTF = overlap area</text>
        <text x={266} y={122} className="gv-t" textAnchor="end">frequency</text>
      </svg>
      <div className="row tight"><PlayBtn on={on} toggle={toggle} /></div>
      <Caption>Autocorrelation: slide a copy of a function over itself and record the overlap. For a perfect lens the MTF at each spatial frequency is the overlap area of the pupil with a copy shifted in proportion to that frequency (normalized by the full area). At a shift of one pupil diameter the overlap vanishes: the cutoff frequency 2NA/λ.</Caption>
    </div>
  );
}

/* ---------- conic surfaces and aspheres ---------- */

export const conicSag = (r: number, c: number, k: number) => {
  const q = 1 - (1 + k) * c * c * r * r;
  return q < 0 ? NaN : (c * r * r) / (1 + Math.sqrt(q));
};

export function ConicAnim() {
  const [k, setK] = useState(-1);
  const c = 1 / 60;
  const rs = linspace(-55, 55, 111);
  const fam = [{ k: 0, label: 'sphere k = 0', col: 'var(--muted)' }, { k: -1, label: 'parabola k = −1', col: 'var(--good)' }, { k: -3, label: 'hyperbola k = −3', col: '#9467bd' }];
  const P = (kk: number) => path(rs.map((r) => [40 + conicSag(r, c, kk), 64 - r]).filter(([z]) => !isNaN(z)) as [number, number][]);
  const name = k > 0 ? 'oblate ellipse' : k === 0 ? 'sphere' : k > -1 ? 'prolate ellipse' : k === -1 ? 'parabola' : 'hyperbola';
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 130" className="gv-svg" role="img" aria-label="Surface profiles of a sphere, parabola and hyperbola with the same center curvature">
        <line x1={40} y1={8} x2={40} y2={122} className="gv-axis" />
        {fam.map((f) => <path key={f.k} d={P(f.k)} stroke={f.col} strokeWidth={1.2} fill="none" strokeDasharray="3 3" />)}
        <path d={P(k)} stroke="var(--accent2)" strokeWidth={2.6} fill="none" />
        {fam.map((f, i) => <text key={f.k} x={150} y={30 + i * 16} className="gv-t" fill={f.col}>{f.label}</text>)}
        <text x={150} y={90} className="gv-t" fill="var(--accent2)">yours: k = {k.toFixed(2)}</text>
        <text x={150} y={106} className="gv-t" fill="var(--accent2)">({name})</text>
      </svg>
      <Slider label="Conic constant k" value={k} min={-4} max={1} step={0.05} onChange={setK} />
      <Caption>All curves share the same curvature at the center (same paraxial focal power) and differ only toward the edge. A parabola (k = −1) focuses a parallel beam to a perfect point by reflection; an ellipse with k = −1/n² does the same by refraction into glass. Aspheres add further polynomial terms A₄r⁴ + A₆r⁶ + … to the conic sag.</Caption>
    </div>
  );
}

/* ---------- cylindrical lens ---------- */

export function CylinderAnim() {
  const { t, on, toggle } = useClock(0.25);
  const z = ((Math.sin(t * Math.PI - Math.PI / 2) + 1) / 2) * 2; // 0 … 2f
  const D = 36;
  const wy = Math.max(1.2, D * Math.abs(1 - z));
  const Z = (zz: number) => 40 + zz * 70;
  return (
    <div className="gv-block">
      <svg viewBox="0 0 302 160" className="gv-svg" role="img" aria-label="A cylindrical lens focuses in one direction only, giving a line">
        <text x={4} y={11} className="gv-t">top view (x): no power</text>
        <ellipse cx={40} cy={40} rx={2} ry={22} fill="none" stroke="var(--border)" />
        {[-1, 0, 1].map((u) => <line key={u} x1={8} x2={Z(2)} y1={40 + u * 18} y2={40 + u * 18} stroke="#d6483c" strokeWidth={1} opacity={0.7} />)}
        <text x={4} y={84} className="gv-t">side view (y): focuses</text>
        <ellipse cx={40} cy={118} rx={6} ry={22} fill="var(--hl)" stroke="var(--accent)" />
        {[-1, 0, 1].map((u) => <path key={u} d={`M8,${118 + u * 18}L40,${118 + u * 18}L${Z(2)},${118 - u * 18}`} stroke="#d6483c" strokeWidth={1} fill="none" opacity={0.7} />)}
        <line x1={Z(z)} x2={Z(z)} y1={14} y2={150} stroke="var(--accent2)" strokeDasharray="4 3" />
        <text x={Z(1)} y={156} className="gv-t" textAnchor="middle">f</text>
        <rect x={208} y={58} width={64} height={64} fill="var(--panel2)" stroke="var(--border)" />
        <ellipse cx={240} cy={90} rx={D / 2 * 0.8} ry={(wy / 2) * 0.8} fill="#d6483c" opacity={0.8} />
        <text x={240} y={52} className="gv-t" textAnchor="middle">beam at the dashed line</text>
        <text x={240} y={134} className="gv-t" textAnchor="middle">{Math.abs(1 - z) < 0.06 ? 'a line focus' : wy < D * 0.98 ? 'an ellipse' : 'round'}</text>
      </svg>
      <div className="row tight"><PlayBtn on={on} toggle={toggle} /></div>
      <Caption>A cylindrical lens is curved in one direction only, so it has focal power in that direction and none in the other. A round parallel beam therefore becomes a thin line at the focus. Two crossed cylinders with different focal lengths give astigmatism on purpose, the same two line foci as Seidel astigmatism.</Caption>
    </div>
  );
}

/* ---------- Fresnel lens ---------- */

export function FresnelAnim() {
  const [mSet, setMSet] = useState(1);
  const { t, on, toggle } = useClock(0.3);
  const m = on ? Math.min(1, Math.max(0, 0.5 - 0.6 * Math.cos(t * Math.PI))) : mSet;
  const c = 1 / 70, h = 6;
  const rs = linspace(0, 58, 300);
  const prof = (r: number) => { const s = (c * r * r) / (1 + Math.sqrt(1 - c * c * r * r)); return s - m * Math.floor(s / h) * h; };
  const pts = (sgn: number) => rs.map((r) => [70 - prof(r) * 1.4, 66 - sgn * r] as [number, number]);
  const top = pts(1), bot = pts(-1);
  const d = path([...top.reverse(), ...bot]) + `L90,${66 + 58}L90,${66 - 58}Z`;
  return (
    <div className="gv-block">
      <svg viewBox="0 0 280 132" className="gv-svg" role="img" aria-label="A lens profile collapsing into Fresnel zones">
        <path d={d} fill="var(--hl)" stroke="var(--accent)" strokeWidth={1.4} />
        <text x={110} y={40} className="gv-t">{m > 0.98 ? 'Fresnel lens: same surface slopes,' : m < 0.02 ? 'ordinary plano-convex lens' : 'removing the dead glass…'}</text>
        {m > 0.98 && <text x={110} y={56} className="gv-t">a fraction of the thickness</text>}
      </svg>
      <div className="row tight"><Slider label="Collapse into zones" value={m} min={0} max={1} step={0.02} onChange={(v) => { setMSet(v); if (on) toggle(); }} /><PlayBtn on={on} toggle={() => { if (on) setMSet(m); toggle(); }} /></div>
      <Caption>Refraction happens only at the surface, so the glass under it does nothing but add weight. A Fresnel lens keeps the local slope of each ring and drops the bulk. It is thin and light (lighthouses, projectors, solar concentrators), but the steps scatter light, so images are poorer than with a full lens.</Caption>
    </div>
  );
}

/* ---------- axicon ---------- */

export function AxiconFig() {
  const ys = [-36, -24, -12, 12, 24, 36];
  return (
    <div className="gv-block">
      <svg viewBox="0 0 288 120" className="gv-svg" role="img" aria-label="An axicon bends all rays by the same angle, forming a long line focus">
        <path d="M40,20 L40,100 L58,60 Z" fill="var(--hl)" stroke="var(--accent)" />
        {ys.map((y) => { const ang = y > 0 ? -0.3 : 0.3; const x1 = 58 - (18 * Math.abs(y)) / 40; const y1 = 60 + y; return <path key={y} d={`M6,${y1}L${x1},${y1}L${x1 + 200},${y1 + ang * 200}`} stroke="#d6483c" strokeWidth={1} fill="none" opacity={0.75} />; })}
        <line x1={92} y1={60} x2={185} y2={60} stroke="var(--accent2)" strokeWidth={4} strokeLinecap="round" opacity={0.85} />
        <text x={138} y={80} className="gv-t" textAnchor="middle">long, narrow line focus (Bessel beam)</text>
        <text x={240} y={36} className="gv-t" textAnchor="middle">ring in the far field</text>
      </svg>
      <Caption>An axicon is a cone-shaped lens. It bends every ray by the same angle, not in proportion to its height, so rays from each ring cross the axis at a different distance: the result is a long, thin line of focus instead of a point. It is used for light-sheet microscopy, laser drilling and alignment.</Caption>
    </div>
  );
}

/* ---------- event camera ---------- */

export function EventCameraAnim() {
  const [C, setC] = useState(0.2);
  const { t, on, toggle } = useClock(1);
  const W = 48, H = 30;
  const st = useRef<{ ref: Float32Array; ev: Float32Array; tPrev: number; count: number; rate: number; tRate: number }>({ ref: new Float32Array(W * H).fill(NaN), ev: new Float32Array(W * H), tPrev: 0, count: 0, rate: 0, tRate: 0 });
  const cv = useCanvas(300, 188);
  useEffect(() => {
    const S = st.current, g = cv.ctx(); if (!g) return;
    const dt = Math.max(0, t - S.tPrev); S.tPrev = t;
    const bx = W / 2 + 15 * Math.cos(t * 1.6), by = H / 2 + 9 * Math.sin(t * 1.6);
    const cell = 300 / W;
    g.fillStyle = '#20242b'; g.fillRect(0, 0, 300, 188);
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
      const k = i * W + j;
      const I = 0.08 + 0.05 * ((i + j) % 2) + 0.9 * Math.exp(-((j - bx) ** 2 + (i - by) ** 2) / 6);
      const L = Math.log(I);
      if (isNaN(S.ref[k])) S.ref[k] = L;
      const d = L - S.ref[k];
      if (Math.abs(d) >= C) { const n = Math.floor(Math.abs(d) / C); S.ref[k] += Math.sign(d) * n * C; S.ev[k] = Math.sign(d); S.count += n; }
      else S.ev[k] *= Math.exp(-dt * 6);
      const e = S.ev[k];
      if (Math.abs(e) > 0.04) { g.fillStyle = e > 0 ? `rgba(80,220,120,${Math.abs(e)})` : `rgba(240,80,80,${Math.abs(e)})`; g.fillRect(j * cell, i * cell, cell - 0.6, cell - 0.6); }
    }
    if (t - S.tRate > 0.5) { S.rate = S.count / (t - S.tRate); S.count = 0; S.tRate = t; }
  }, [t, C, cv]);
  return (
    <div className="gv-block">
      <canvas ref={cv.ref} style={{ ...cv.style, borderRadius: 6 }} aria-label="Event camera output: green ON and red OFF events where brightness changes" />
      <div className="row tight"><Slider label="Contrast threshold C" value={C} min={0.05} max={0.8} step={0.01} onChange={setC} /><PlayBtn on={on} toggle={toggle} /></div>
      <div className="small">≈ <b>{Math.round(st.current.rate).toLocaleString('en-US')}</b> events/s from {W}×{H} pixels (a frame camera at 30 fps would send {(W * H * 30).toLocaleString('en-US')} pixel values/s)</div>
      <Caption>A bright spot circles over a dim, static background. Each pixel of an event camera reports only when its log brightness has changed by more than C since its last report: green when brighter (ON), red when darker (OFF). The still background sends nothing at all.</Caption>
    </div>
  );
}

/* ---------- rolling shutter ---------- */

export function RollingShutterAnim() {
  const [ro, setRo] = useState(0.6);
  const { t, on, toggle } = useClock(1);
  const N = 70, cv = useCanvas(300, 150);
  const blade = (x: number, y: number, ang: number) => {
    const r = Math.hypot(x, y); if (r > 1 || r < 0.08) return r < 0.12;
    const a = Math.atan2(y, x) - ang;
    for (let b = 0; b < 3; b++) { const d = Math.atan2(Math.sin(a - (b * 2 * Math.PI) / 3), Math.cos(a - (b * 2 * Math.PI) / 3)); if (Math.abs(d) < 0.17) return true; }
    return false;
  };
  useEffect(() => {
    const g = cv.ctx(); if (!g) return;
    const w = 7, frame = 1.6, tf = t % frame, scanRow = Math.min(N, Math.floor((tf / (ro || 1e-3)) * N));
    const t0 = t - tf;
    g.clearRect(0, 0, 300, 150);
    const cell = 130 / N;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = (2 * (j + 0.5)) / N - 1, y = 1 - (2 * (i + 0.5)) / N;
      if (blade(x, y, w * t)) { g.fillStyle = 'rgba(120,130,145,0.9)'; g.fillRect(10 + j * cell, 10 + i * cell, cell + 0.3, cell + 0.3); }
      const tr = ro < 0.02 ? t0 : t0 + (i / N) * ro;
      if ((ro < 0.02 || i < scanRow) && blade(x, y, w * tr)) { g.fillStyle = '#e0864a'; g.fillRect(160 + j * cell, 10 + i * cell, cell + 0.3, cell + 0.3); }
    }
    if (ro >= 0.02 && scanRow < N) { g.strokeStyle = '#2f6fdb'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(158, 10 + scanRow * cell); g.lineTo(292, 10 + scanRow * cell); g.stroke(); }
  }, [t, ro, cv]);
  return (
    <div className="gv-block">
      <canvas ref={cv.ref} style={cv.style} aria-label="A spinning propeller and the picture a rolling-shutter sensor records" />
      <div className="gv-labels small muted"><span>the real propeller</span><span>the recorded picture</span></div>
      <div className="row tight"><Slider label="Readout time (0 = global shutter)" value={ro} min={0} max={1.2} step={0.02} unit="s, slowed down" onChange={setRo} /><PlayBtn on={on} toggle={toggle} /></div>
      <Caption>A rolling shutter exposes and reads the rows one after another (blue line), so each row sees the blades at a slightly later moment and straight blades come out bent. A global shutter captures every row at the same instant. Real readout takes about 5–30 ms; here time is slowed down.</Caption>
    </div>
  );
}

/* ---------- Huygens' principle ---------- */

export function HuygensAnim() {
  const [slit, setSlit] = useState(true);
  const { t, on, toggle } = useClock(0.35);
  const ph = t % 1;
  const wallX = 90, gap = 22, cy = 70, R = ph * 70;
  const ys = slit ? linspace(cy - gap, cy + gap, 6) : linspace(8, 132, 14);
  const front = slit
    ? `M${wallX},${cy - gap - R}A${R},${R} 0 0 1 ${wallX + R},${cy - gap}L${wallX + R},${cy + gap}A${R},${R} 0 0 1 ${wallX},${cy + gap + R}`
    : `M${wallX + R},4L${wallX + R},136`;
  return (
    <div className="gv-block">
      <svg viewBox="0 0 306 140" className="gv-svg" role="img" aria-label="Secondary wavelets from points of a wavefront and their envelope">
        {[0, 1, 2, 3].map((k) => <line key={k} x1={wallX - 70 + ((ph * 70 + k * 23) % 70)} x2={wallX - 70 + ((ph * 70 + k * 23) % 70)} y1={8} y2={132} stroke="var(--accent)" strokeWidth={1.4} opacity={0.6} />)}
        {slit && <><rect x={wallX - 3} y={0} width={6} height={cy - gap - 4} fill="var(--muted)" /><rect x={wallX - 3} y={cy + gap + 4} width={6} height={140 - cy - gap - 4} fill="var(--muted)" /></>}
        {ys.map((y) => <g key={y}><circle cx={wallX} cy={y} r={Math.max(0.1, R)} fill="none" stroke="var(--accent2)" strokeWidth={0.8} opacity={0.55} /><circle cx={wallX} cy={y} r={2} fill="var(--accent2)" /></g>)}
        <path d={front} fill="none" stroke="var(--fg)" strokeWidth={2.4} />
        <text x={200} y={14} className="gv-t">new wavefront =</text>
        <text x={200} y={26} className="gv-t">envelope of wavelets</text>
      </svg>
      <div className="row tight">
        <button className={`chip ${!slit ? 'on' : ''}`} onClick={() => setSlit(false)}>open space</button>
        <button className={`chip ${slit ? 'on' : ''}`} onClick={() => setSlit(true)}>through a slit</button>
        <PlayBtn on={on} toggle={toggle} />
      </div>
      <Caption>Each point of a wavefront (orange dots) sends out a small spherical wavelet. Where the wavelets line up, they build the next wavefront (black). In open space the envelope is again flat. Behind a slit only the wavelets from the opening survive, and those at the edges are not canceled by neighbors, so the wave bends around the edges: diffraction.</Caption>
    </div>
  );
}

/* ---------- grating orders ---------- */

/** Approximate sRGB color of a visible wavelength in nm. */
export function wavelengthColor(nm: number): string {
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = (440 - nm) / 60; b = 1; } else if (nm < 490) { g = (nm - 440) / 50; b = 1; } else if (nm < 510) { g = 1; b = (510 - nm) / 20; } else if (nm < 580) { r = (nm - 510) / 70; g = 1; } else if (nm < 645) { r = 1; g = (645 - nm) / 65; } else r = 1;
  const f = nm < 420 ? 0.4 + (0.6 * (nm - 380)) / 40 : nm > 700 ? 0.4 + (0.6 * (780 - nm)) / 80 : 1;
  const c = (v: number) => Math.round(255 * Math.pow(Math.max(0, v * f), 0.8));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

/** Angles (radians) of the existing transmitted orders at normal incidence: sin θ = mλ/d. */
export function gratingOrders(linesPerMm: number, nm: number, mMax = 4): { m: number; theta: number }[] {
  const d = 1e6 / linesPerMm; // nm
  const out: { m: number; theta: number }[] = [];
  for (let m = -mMax; m <= mMax; m++) { const s = (m * nm) / d; if (Math.abs(s) <= 1) out.push({ m, theta: Math.asin(s) }); }
  return out;
}

export function GratingOrdersViz() {
  const [lpmm, setLpmm] = useState(600);
  const [nm, setNm] = useState(532);
  const orders = gratingOrders(lpmm, nm);
  const col = wavelengthColor(nm);
  const gx = 90, cy = 75, L = 150;
  return (
    <div className="gv-block">
      <svg viewBox="0 -50 280 250" className="gv-svg" role="img" aria-label="A grating splits a beam into diffraction orders">
        <line x1={10} y1={cy} x2={gx} y2={cy} stroke={col} strokeWidth={3} />
        <line x1={gx} y1={-10} x2={gx} y2={160} stroke="var(--fg)" strokeWidth={2} strokeDasharray="2 2" />
        {orders.map(({ m, theta }) => {
          const x2 = gx + L * Math.cos(theta), y2 = cy - L * Math.sin(theta);
          return <g key={m}><line x1={gx} y1={cy} x2={x2} y2={y2} stroke={col} strokeWidth={m === 0 ? 2.6 : 1.8} opacity={m === 0 ? 0.9 : 0.8} /><text x={gx + 118 * Math.cos(theta) + 6} y={cy - 118 * Math.sin(theta) + 3} className="gv-t">m = {m > 0 ? `+${m}` : m}</text></g>;
        })}
        <text x={gx - 4} y={146} className="gv-t" textAnchor="middle">grating</text>
      </svg>
      <Slider label="Groove density" value={lpmm} min={100} max={1800} step={50} unit="lines/mm" onChange={setLpmm} />
      <Slider label="Wavelength" value={nm} min={400} max={700} step={5} unit="nm" onChange={setNm} />
      <div className="small">{orders.length} orders exist; first order at {orders.find((o) => o.m === 1) ? `${((orders.find((o) => o.m === 1)!.theta * 180) / Math.PI).toFixed(1)}°` : 'none (d < λ)'}</div>
      <Caption>Light from neighboring grooves adds in step only where its path difference is a whole number m of wavelengths: d sin θ = mλ. Finer grooves or longer wavelengths spread the orders wider; orders with |sin θ| &gt; 1 cannot exist.</Caption>
    </div>
  );
}
