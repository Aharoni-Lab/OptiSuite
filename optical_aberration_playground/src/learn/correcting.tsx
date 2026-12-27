/**
 * Figures, animations and labs for the chapter on correcting aberrations. Numbers come from
 * correctingLogic.ts (paraxial Seidel sums, stop shift, optimizer, Monte Carlo) and from the exact
 * meridional ray tracer of lensTypes.ts; drawings that are schematic say so.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { Kind, Segmented, Slider, Toggle } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { BarChart } from '../viz/BarChart';
import { COLORMAPS } from '../viz/colormaps';
import { fmt } from '../viz/format';
import { besselJ1 } from '../engine/fourier';
import { T } from './kit';
import { useReducedMotion } from './lenses';
import { useOpenChapter } from './HelpDrawer';
import { chapterById } from './chapters';
import { focusMetrics, traceBundle, traceSystem, type BundleRay, type Surface } from './lensTypes';
import { GLASSES, LINES, achromatShare, doubletFocus, glassN, glassV, type GlassId } from './games/arcade';
import * as X from './correctingLogic';

/* ================================================================== shared helpers */

export const AB_COLORS = { spherical: '#d9532c', coma: '#2f6fdb', astigmatism: '#1a9e77', field: '#8a5cc4', distortion: '#c9741f', axial: '#d6417f', lateral: '#8a7a1f' };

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

/** Phase in [0, 1) cycling every `period` seconds while running. */
function usePhase(running: boolean, period: number): number {
  const [phase, setPhase] = useState(0);
  const ph = useRef(0);
  useEffect(() => {
    if (!running) return;
    let last = performance.now(), f = 0;
    const tick = (t: number) => {
      ph.current = (ph.current + Math.max(0, t - last) / 1000 / period) % 1;
      last = t; setPhase(ph.current);
      f = requestAnimationFrame(tick);
    };
    f = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(f);
  }, [running, period]);
  return phase;
}

/** Play state, reduced-motion default and pause-off-screen in one hook. */
function useAnim(period: number) {
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(!reduce);
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const phase = usePhase(playing && inView, period);
  const button = (
    <button className="btn" onClick={() => setPlaying(!playing)} title={reduce ? 'Your system asks for reduced motion; press to play anyway' : undefined}>
      {playing ? '❚❚ Pause' : '▶ Play'}
    </button>
  );
  return { box, phase, playing, button };
}

function Fig({ w, h, label, caption, children, kind = 'Schematic, not to scale.' }: { w: number; h: number; label: string; caption?: ReactNode; children: ReactNode; kind?: string }) {
  return (
    <figure className="cx-fig">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>{children}</svg>
      {caption !== undefined && <figcaption>{caption} <span className="cx-kind">{kind}</span></figcaption>}
    </figure>
  );
}

const sagSafe = (c: number, r: number) => { const q = 1 - c * c * r * r; return q > 0 ? (c * r * r) / (1 + Math.sqrt(q)) : (c * r * r) / 2; };

/** SVG path of a lens with curvatures c1, c2 (1/mm) and semi-diameter semi (mm), centered at screen x0. */
function lensPath(x0: number, yc: number, c1: number, c2: number, semi: number, s: number, minT = 2.5): string {
  const tc = Math.max(minT, minT + (sagSafe(c1, semi) - sagSafe(c2, semi)) * s);
  const xa = x0 - tc / 2, N = 24, pts: string[] = [];
  for (let i = 0; i <= N; i++) { const h = -semi + (2 * semi * i) / N; pts.push(`${(xa + sagSafe(c1, h) * s).toFixed(1)},${(yc - h * s).toFixed(1)}`); }
  for (let i = N; i >= 0; i--) { const h = -semi + (2 * semi * i) / N; pts.push(`${(xa + tc + sagSafe(c2, h) * s).toFixed(1)},${(yc - h * s).toFixed(1)}`); }
  return `M${pts.join(' L')} Z`;
}

/** Outline of a real singlet between surfaces s1 and s2 (positions and curvatures in mm), screen origin X0, Y0. */
function exactOutline(s1: Surface, s2: Surface, semi: number, X0: number, Y0: number, s: number): string {
  const N = 24, pts: string[] = [];
  for (let i = 0; i <= N; i++) { const h = -semi + (2 * semi * i) / N; pts.push(`${(X0 + (s1.z + sagSafe(s1.c, h)) * s).toFixed(1)},${(Y0 - h * s).toFixed(1)}`); }
  for (let i = N; i >= 0; i--) { const h = -semi + (2 * semi * i) / N; pts.push(`${(X0 + (s2.z + sagSafe(s2.c, h)) * s).toFixed(1)},${(Y0 - h * s).toFixed(1)}`); }
  return `M${pts.join(' L')} Z`;
}

/** Thin-lens drawing from focal length, index and bending. */
const thinLensPath = (x0: number, yc: number, f: number, n: number, B: number, semi: number, s: number, minT?: number) => {
  const [c1, c2] = X.bentCurvatures(f, n, B);
  return lensPath(x0, yc, c1, c2, semi, s, minT);
};

/** Link to another chapter by id. */
export function ChapterRef({ id, children }: { id: string; children?: ReactNode }) {
  const open = useOpenChapter();
  const c = chapterById(id);
  if (!c) return <>{children}</>;
  return <button className="linkbtn" onClick={() => open(id)}>{children ?? `Chapter ${c.num}: ${c.title}`}</button>;
}

/* ================================================================== 1. the workflow */

const STEPS: { name: string; short: string; body: ReactNode }[] = [
  { name: 'Specify', short: 'what must the lens do?', body: <>Write down focal length, <T id="f-number">f-number</T>, field of view, wavelength band, object distance, the image-quality target (an <T id="mtf">MTF</T> at a spatial frequency, an RMS <T id="strehl">Strehl</T> or spot size), size, weight, cost and environment. A target without numbers cannot be optimized or toleranced.</> },
  { name: 'Diagnose', short: 'which aberration dominates?', body: <>Read the <T id="ray-fan">ray fans</T>, spot diagrams and the <T id="seidel">Seidel sums</T> surface by surface. Find the largest contributor and where it comes from (which surface, which element). Fixing a small aberration first wastes the degrees of freedom you will need for the big one.</> },
  { name: 'Choose a lever', short: 'bend, move, split, add', body: <>Pick the change that attacks the dominant aberration and costs least elsewhere: bending, stop position, splitting power, symmetry, glass choice, an asphere, a field flattener. Most levers trade one aberration for another, so watch all of them while you pull one.</> },
  { name: 'Optimize', short: 'merit function, DLS', body: <>Give the computer the variables (curvatures, spacings, glasses) and a <T id="merit-function">merit function</T> (weighted squared errors plus constraints). Damped least squares walks downhill to the nearest minimum; a global search looks for other valleys.</> },
  { name: 'Tolerance', short: 'will it survive the factory?', body: <>Every radius, thickness, index and centering is made with an error. <T id="tolerancing">Tolerancing</T> finds which ones matter (sensitivity), runs Monte Carlo builds, and predicts the yield. A design that is perfect on paper but too sensitive goes back to the lever step.</> },
  { name: 'Build & compensate', short: 'focus, spacing, AO, software', body: <>At assembly, <T id="compensator">compensators</T> (focus, one air space, a centering adjustment) absorb the errors. In use, correction collars, <T id="adaptive-optics">adaptive optics</T> and software remove what is left or what the sample adds.</> },
];

export function WorkflowFig() {
  const { box, phase, button } = useAnim(9);
  const [sel, setSel] = useState<number | null>(null);
  const P: [number, number][] = [[66, 46], [200, 46], [334, 46], [334, 150], [200, 150], [66, 150]];
  // the main path visits the six steps in order; position of the moving token
  const segs = 5, u = phase * (segs + 1);
  const k = Math.min(segs - 1, Math.floor(u)), t = Math.min(1, u - k);
  const tok = u >= segs ? P[5] : [P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t];
  const active = sel ?? Math.min(5, Math.round(u));
  const hw = 58, hh = 20;
  return (
    <div className="demo" ref={box}>
      <div className="row tight">{button}<span className="small muted">Click a step for what happens in it.</span></div>
      <Fig w={400} h={222} label="The lens design workflow: specify, diagnose, choose a lever, optimize, tolerance, build and compensate, with loops back" caption={<>The design loop. The dashed arrows are the loops that take most of the time: after optimizing, diagnose again; when the tolerance analysis predicts a poor yield, go back and choose a less sensitive solution.</>}>
        <defs>
          <marker id="cx-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 Z" className="cx-arrowhead" /></marker>
        </defs>
        {P.slice(0, 5).map((p, i) => {
          const q = P[i + 1];
          const dx = Math.sign(q[0] - p[0]), dy = Math.sign(q[1] - p[1]);
          return <line key={i} x1={p[0] + dx * hw} y1={p[1] + dy * hh} x2={q[0] - dx * (hw + 1)} y2={q[1] - dy * (hh + 1)} className="cx-flow" markerEnd="url(#cx-arr)" />;
        })}
        <path d="M 300 129 L 236 68" className="cx-flow cx-loop" markerEnd="url(#cx-arr)" />
        <text x={262} y={104} textAnchor="end" className="cx-tiny">re-diagnose</text>
        <path d="M 200 171 L 200 202 L 397 202 L 397 46 L 394 46" className="cx-flow cx-loop" markerEnd="url(#cx-arr)" />
        <text x={296} y={214} textAnchor="middle" className="cx-tiny">low yield: back to the levers</text>
        <circle cx={tok[0]} cy={tok[1]} r={4.5} className="cx-token" />
        {STEPS.map((s, i) => (
          <g key={i} className={`cx-node ${active === i ? 'on' : ''}`} onClick={() => setSel(sel === i ? null : i)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setSel(i); }}>
            <rect x={P[i][0] - hw} y={P[i][1] - hh} width={2 * hw} height={2 * hh} rx={7} />
            <text x={P[i][0]} y={P[i][1] - 3} textAnchor="middle" className="cx-node-t">{i + 1}. {s.name}</text>
            <text x={P[i][0]} y={P[i][1] + 11} textAnchor="middle" className="cx-tiny">{s.short}</text>
          </g>
        ))}
      </Fig>
      <div className="cx-step-detail"><b>{active + 1}. {STEPS[active].name}.</b> {STEPS[active].body}</div>
    </div>
  );
}

/* ================================================================== diagnose: an aberration budget */

const DN_BK7 = (glassN('N-BK7', LINES.F) - glassN('N-BK7', LINES.C));

export function DiagnoseLab() {
  const [N, setN] = useState(4);
  const [deg, setDeg] = useState(10);
  const [B, setB] = useState(0.75);
  const f = 50, n = glassN('N-BK7', LINES.d), lam = 0.00055;
  const r = useMemo(() => X.seidel(X.singletSystem({ f, n, B, Y: f / N / 2, field: Math.tan((deg * Math.PI) / 180), dn: DN_BK7 })), [N, deg, B, n]);
  const b = X.aberrationBudget(r, lam);
  const items = [
    { label: 'spherical', value: b.spherical, color: AB_COLORS.spherical },
    { label: 'coma', value: b.coma, color: AB_COLORS.coma },
    { label: 'astigm.', value: b.astigmatism, color: AB_COLORS.astigmatism },
    { label: 'field curv.', value: b.fieldCurvature, color: AB_COLORS.field },
    { label: 'axial color', value: b.axialColor, color: AB_COLORS.axial },
  ];
  const tot = Math.sqrt(items.reduce((s, i) => s + i.value * i.value, 0));
  const top = items.reduce((a, c) => (c.value > a.value ? c : a));
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="f-number" value={N} min={1.4} max={22} log onChange={setN} />
        <Slider label="Field angle" value={deg} min={0} max={25} step={0.5} unit="°" onChange={setDeg} />
        <Slider label="Bending B" value={B} min={-2} max={4} step={0.05} onChange={setB} />
      </div>
      <BarChart bars={items.map((i) => ({ ...i, title: `${i.label}: RMS wavefront error at the edge of the field (waves)` }))} height={180} yLabel="RMS (waves)" />
      <div className="inline-stats">
        <span>dominant: <b style={{ color: top.color }}>{top.label}</b></span>
        <span>total ≈ {fmt(tot, 3)} waves RMS (diffraction-limited below 0.07)</span>
        <span>distortion {fmt(b.distortionPct, 2)} % · lateral color {fmt(b.lateralColorUm, 2)} µm (zero: stop at the lens)</span>
      </div>
      <p className="note">A 50 mm N-BK7 singlet with the stop at the lens, 550 nm, at the edge of the field. Each bar is the RMS wavefront error of one Seidel term balanced by its best reference (spherical against defocus, coma against tilt, astigmatism against defocus); field curvature is the defocus of the field edge relative to the center, axial color the defocus between blue (486 nm) and red (656 nm). Open the aperture and spherical aberration dominates (∝ D⁴); widen the field and astigmatism and field curvature take over (∝ field²). That decides which lever comes first. <Kind k="exact" /> (third-order theory)</p>
    </div>
  );
}

/* ================================================================== splitting the power */

function splitExact(N: number, best: boolean, f = 100): Surface[] {
  const n = glassN('N-BK7', LINES.d), out: Surface[] = [];
  let z = 0;
  for (let k = 0; k < N; k++) {
    const [c1, c2] = X.bentCurvatures(f * N, n, best ? X.bestShape(n, -(2 * k + 1)) : 1);
    const t = 2 + 4 / N + Math.max(0, (sagSafe(c1, 13) - sagSafe(c2, 13)));
    out.push({ z, c: c1, n }, { z: z + t, c: c2, n: 1 });
    z += t + 0.6;
  }
  return out;
}

/** Screen points of an exact ray from a collimated beam at height h, extended to zEnd. */
function rayScreen(surfs: Surface[], h: number, zEnd: number, X0: number, Y0: number, s: number, angle = 0, z0 = -12): [number, number][] | null {
  const a = (angle * Math.PI) / 180, y0 = h - (surfs[0].z - z0) * Math.tan(a);
  const tr = traceSystem(surfs, { z: z0, y: y0, dz: Math.cos(a), dy: Math.sin(a) });
  if (!tr.ray) return null;
  const r = tr.ray, end: [number, number] = [zEnd, r.y + ((zEnd - r.z) * r.dy) / r.dz];
  return [...tr.pts, end].map(([z, y]) => [X0 + z * s, Y0 - y * s]);
}
const ptsStr = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const hue = (u: number) => `hsl(${Math.round(215 - 205 * Math.min(1, Math.abs(u)))} 72% 50%)`;

export function SplitLab() {
  const [N, setN] = useState(2);
  const [mode, setMode] = useState<'best' | 'same'>('best');
  const n = glassN('N-BK7', LINES.d), semi = 12.5;
  const surfs = useMemo(() => splitExact(N, mode === 'best'), [N, mode]);
  const m = useMemo(() => focusMetrics(traceBundle(surfs, semi, 48)), [surfs]);
  const rel = (k: number, best: boolean) => X.seidel({ surfs: X.splitThinLenses(k, 100, n, best), stopZ: 0, objZ: -Infinity, aperture: 10, field: 0 }).sums.SI;
  const Ns = [1, 2, 3, 4, 5];
  const s0b = rel(1, true), s0s = rel(1, false);
  const s = 3.2, X0 = 14, Y0 = 70, zEnd = 112;
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'best', label: 'each element bent for its own conjugates' }, { value: 'same', label: 'identical plano-convex elements' }]} />
      </div>
      <Slider label="Number of elements N (same total power)" value={N} min={1} max={5} step={1} onChange={setN} />
      <div className="cols cols-2">
        <Fig w={380} h={140} label="Exact ray trace through N lenses sharing the power of one" caption={<>Exact trace, f ≈ 100 mm, 25 mm beam (f/4). RMS spot at best focus <b>{fmt(m.rms * 1000, 3)} µm</b>; edge and center rays cross {fmt(Math.abs(m.paraxial - m.marginal), 3)} mm apart.</>} kind="Exact ray trace, to scale.">
          <line x1={4} y1={Y0} x2={376} y2={Y0} className="cx-axis" />
          {Array.from({ length: N }, (_, k) => <path key={k} d={exactOutline(surfs[2 * k], surfs[2 * k + 1], 13.5, X0, Y0, s)} className="cx-glass" />)}
          {Array.from({ length: 9 }, (_, i) => -semi + (2 * semi * i) / 8).map((h, i) => { const p = rayScreen(surfs, h, zEnd, X0, Y0, s); return p && <polyline key={i} points={ptsStr(p)} className="cx-ray" style={{ stroke: hue(h / semi) }} />; })}
        </Fig>
        <LinePlot height={190} xLabel="number of elements N" yLabel="spherical S_I (relative)" yRange={[-0.1, 1.05]} series={[
          { x: Ns, y: Ns.map((k) => rel(k, true) / s0b), label: 'bent for own conjugates', color: AB_COLORS.spherical, width: 2 },
          { x: Ns, y: Ns.map((k) => rel(k, false) / s0s), label: 'identical plano-convex', color: '#687385', width: 2, dash: '5 3' },
          { x: Ns, y: Ns.map((k) => 1 / (k * k)), label: '1/N²', color: '#2f6fdb', dash: '2 3' },
          { x: [N], y: [rel(N, mode === 'best') / (mode === 'best' ? s0b : s0s)], scatter: true, color: 'var(--fg)' },
        ]} hlines={[{ y: 0, color: 'var(--muted)' }]} legend="tr" />
      </div>
      <p className="note">Each element of N bends the rays by only 1/N of the total, and spherical aberration grows with the cube of the bending, so the sum falls roughly as N·(1/N)³ = 1/N² — but only if each element is bent for the beam it actually receives (the second one sits in converging light and wants to be a meniscus). Identical plano-convex elements gain little after two. Bent correctly, the later elements can even be bent past zero and cancel the rest: this is how microscope objectives reach high NA with aplanatic menisci. <Kind k="exact" /> (thin-lens Seidel sums and an exact ray trace)</p>
    </div>
  );
}

/* ================================================================== stop position */

const SL = X.LANDSCAPE;
/** Stop position for a stop-shift parameter E (front or rear stop) of the thin singlet. */
function zsForE(E: number): number {
  const front = (-E * SL.Y) / SL.field;
  if (front <= 0) return front;
  return (E * SL.Y) / ((E * SL.Y) / SL.f - SL.field);
}

export function StopShiftLab() {
  const [B, setB] = useState(2);
  const [zs, setZs] = useState(-20);
  const sys = (z: number) => X.singletSystem({ f: SL.f, n: SL.n, B, Y: SL.Y, field: SL.field, stopZ: z });
  const zsArr = useMemo(() => Array.from({ length: 121 }, (_, i) => -40 + (80 * i) / 120), []);
  const curves = useMemo(() => zsArr.map((z) => X.seidelToW(X.seidel(sys(z)).sums)), [B]); // eslint-disable-line react-hooks/exhaustive-deps
  const S0 = X.seidel(sys(0)).sums;
  const E0 = X.comaFreeE(S0), zNat = zsForE(E0);
  const cur = X.seidel(sys(zs));
  const w = X.seidelToW(cur.sums), wl = (v: number) => v / SL.lambda;
  const E = X.stopShiftE(sys(0), zs);
  // drawing: lens at X0; the collimated oblique beam keeps its width Y at the lens, centered on the chief ray
  const s = 1.4, sv = 2.24, X0 = 150, Y0 = 92;
  const semiStop = Math.abs(X.heightAt(sys(zs).surfs, cur.marg, zs));
  const yb = cur.chief.y[0], yImg = SL.f * SL.field;
  const fan = [-1, 0, 1].map((p) => ({ p, yl: yb + p * SL.Y }));
  const zImg = 100;
  const toX = (z: number) => X0 + z * s, toY = (y: number) => Y0 - y * sv;
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Stop position (− in front of the lens)" value={zs} min={-40} max={40} step={0.5} unit="mm" onChange={setZs} />
        <Slider label="Bending B of the lens" value={B} min={-6} max={6} step={0.05} onChange={setB} />
      </div>
      <div className="row tight">
        <button className="btn" onClick={() => setZs(0)}>stop at the lens</button>
        {Math.abs(zNat) <= 40 && <button className="btn" onClick={() => setZs(Math.round(zNat * 10) / 10)}>coma-free (“natural”) stop: {fmt(zNat, 3)} mm</button>}
        <button className="btn" onClick={() => { setB(-2.5); setZs(-21.5); }}>Wollaston landscape lens</button>
      </div>
      <div className="cols cols-12">
        <Fig w={330} h={170} label="A lens with the aperture stop in front of or behind it; the oblique beam passes through a different part of the lens" caption={<>The oblique beam (12°) must pass through the stop, so moving the stop moves the patch of lens it uses. The on-axis beam (gray) always fills the same zone.</>} kind="Paraxial rays, vertical scale exaggerated.">
          <line x1={4} y1={Y0} x2={326} y2={Y0} className="cx-axis" />
          <path d={thinLensPath(X0, Y0, SL.f, SL.n, B, 15, sv, 3)} className="cx-glass" />
          {[-1, 1].map((p) => <line key={p} x1={toX(-30)} y1={toY(p * SL.Y)} x2={toX(0)} y2={toY(p * SL.Y)} className="cx-ray-gray" />)}
          {fan.map(({ p, yl }) => {
            const zA = Math.min(zs, 0) - 30, yA = yl - SL.field * (0 - zA);
            return <polyline key={p} points={`${toX(zA)},${toY(yA)} ${toX(0)},${toY(yl)} ${toX(zImg)},${toY(yImg)}`} className={p === 0 ? 'cx-chief' : 'cx-ray-off'} />;
          })}
          <g className="cx-stop">
            <line x1={toX(zs)} y1={toY(semiStop) - 2} x2={toX(zs)} y2={toY(semiStop) - 16} />
            <line x1={toX(zs)} y1={toY(-semiStop) + 2} x2={toX(zs)} y2={toY(-semiStop) + 16} />
          </g>
          <text x={toX(zs)} y={Y0 + 70} textAnchor="middle" className="cx-tiny">stop</text>
          <text x={toX(zImg) - 2} y={toY(yImg) - 6} textAnchor="end" className="cx-tiny">image point</text>
          <text x={6} y={14} className="cx-tiny">light →</text>
        </Fig>
        <LinePlot height={210} xLabel="stop position (mm)" yLabel="Seidel coefficient (waves)" series={[
          { x: zsArr, y: curves.map((c) => wl(c.W040)), label: 'W040 spherical', color: AB_COLORS.spherical, width: 2 },
          { x: zsArr, y: curves.map((c) => wl(c.W131)), label: 'W131 coma', color: AB_COLORS.coma, width: 2 },
          { x: zsArr, y: curves.map((c) => wl(c.W222)), label: 'W222 astigmatism', color: AB_COLORS.astigmatism, width: 2 },
          { x: zsArr, y: curves.map((c) => wl(c.W220 - c.W222 / 2)), label: 'Petzval part of W220', color: AB_COLORS.field, width: 1.5, dash: '4 3' },
          { x: zsArr, y: curves.map((c) => wl(c.W311) / 10), label: 'W311 distortion (÷10)', color: AB_COLORS.distortion, width: 1.5 },
        ]} hlines={[{ y: 0, color: 'var(--muted)' }]} vlines={[{ x: zs, color: 'var(--fg)', dash: '3 3' }]} legend="tl" />
      </div>
      <div className="inline-stats">
        <span>E = ȳ/y = {fmt(E, 3)}</span>
        <span style={{ color: AB_COLORS.spherical }}>W040 {fmt(wl(w.W040), 3)}</span>
        <span style={{ color: AB_COLORS.coma }}>W131 {fmt(wl(w.W131), 3)}</span>
        <span style={{ color: AB_COLORS.astigmatism }}>W222 {fmt(wl(w.W222), 3)}</span>
        <span style={{ color: AB_COLORS.distortion }}>W311 {fmt(wl(w.W311), 3)} waves</span>
      </div>
      <p className="note">A thin N-BK7 lens, f = 100 mm, f/10, 12° field, 550 nm. Spherical aberration and the Petzval term are flat lines: the on-axis beam does not care where the stop is. Coma changes linearly with the stop shift, astigmatism as a parabola, distortion as a cubic. The parabola of astigmatism has its minimum exactly where coma crosses zero (the natural stop position), which is why the old landscape lenses put a meniscus behind a front stop. <Kind k="exact" /> (paraxial Seidel sums, recomputed for every stop position)</p>
    </div>
  );
}

/* ================================================================== symmetry */

export function SymmetryLab() {
  const { box, phase, button } = useAnim(3.5);
  const [mode, setMode] = useState<'sym' | 'inf' | 'asym'>('sym');
  const n = glassN('N-BK7', LINES.d), a = 12, f = 60, B = 1.4;
  const sys = useMemo(() => (mode === 'inf'
    ? X.symmetricPair({ f, n, B, a, NA: 0.0025, h: 200, dn: DN_BK7, objZ: -2000 })
    : X.symmetricPair({ f, n, B, a, NA: 0.08, h: 8, dn: DN_BK7, Brear: mode === 'asym' ? -0.4 : B })), [mode, n]);
  const r = useMemo(() => X.seidel(sys), [sys]);
  const half = (from: number, to: number) => r.surf.slice(from, to).reduce((s, c) => ({ SII: s.SII + c.SII, SV: s.SV + c.SV, CII: s.CII + c.CII, SI: s.SI + c.SI }), { SII: 0, SV: 0, CII: 0, SI: 0 });
  const fr = half(0, 2), rr = half(2, 4);
  const norm = Math.max(1e-12, Math.abs(fr.SII), Math.abs(rr.SII));
  const normV = Math.max(1e-12, Math.abs(fr.SV), Math.abs(rr.SV)), normC = Math.max(1e-12, Math.abs(fr.CII), Math.abs(rr.CII));
  const bars = [
    { label: 'front', value: fr.SII / norm, color: AB_COLORS.coma, group: 'coma' },
    { label: 'rear', value: rr.SII / norm, color: AB_COLORS.coma, group: 'coma' },
    { label: 'sum', value: (fr.SII + rr.SII) / norm, color: 'var(--fg)', group: 'coma' },
    { label: 'front', value: fr.SV / normV, color: AB_COLORS.distortion },
    { label: 'rear', value: rr.SV / normV, color: AB_COLORS.distortion },
    { label: 'sum', value: (fr.SV + rr.SV) / normV, color: 'var(--fg)' },
    { label: 'front', value: fr.CII / normC, color: AB_COLORS.lateral },
    { label: 'rear', value: rr.CII / normC, color: AB_COLORS.lateral },
    { label: 'sum', value: (fr.CII + rr.CII) / normC, color: 'var(--fg)' },
  ];
  // drawing (paraxial rays from an off-axis object point, each aimed through the stop)
  const sv = 2.75, Xc = 190, Y0 = 82, s = 1.25;
  const zStart = Math.max(sys.objZ, -150), toX = (z: number) => Xc + z * s, toY = (y: number) => Y0 - y * sv;
  const stopR = Math.abs(X.heightAt(sys.surfs, r.marg, 0));
  const rays = [-1, -0.5, 0, 0.5, 1].map((p) => {
    const hObj = sys.field, yStop = p * stopR;
    // the slope that reaches the stop at yStop (linear in the slope)
    const at = (u0: number) => X.heightAt(sys.surfs, X.traceParax(sys.surfs, sys.objZ, hObj, u0), 0);
    const a0 = at(0), a1 = at(1), u0 = (yStop - a0) / (a1 - a0);
    const tr = X.traceParax(sys.surfs, sys.objZ, hObj, u0);
    const last = sys.surfs.length - 1, zEnd = r.imageZ;
    const pts: [number, number][] = [[zStart, hObj + u0 * (zStart - sys.objZ)], ...sys.surfs.map((q, i) => [q.z, tr.y[i]] as [number, number]), [zEnd, tr.y[last] + (zEnd - sys.surfs[last].z) * tr.u2[last]]];
    return { p, pts };
  });
  const L = (pts: [number, number][]) => pts.reduce((acc, q, i) => (i ? acc + Math.hypot(toX(q[0]) - toX(pts[i - 1][0]), toY(q[1]) - toY(pts[i - 1][1])) : 0), 0);
  const along = (pts: [number, number][], frac: number): [number, number] => {
    const scr = pts.map(([z, y]) => [toX(z), toY(y)] as [number, number]), tot = L(pts);
    let d = frac * tot;
    for (let i = 1; i < scr.length; i++) { const sl = Math.hypot(scr[i][0] - scr[i - 1][0], scr[i][1] - scr[i - 1][1]); if (d <= sl) return [scr[i - 1][0] + ((scr[i][0] - scr[i - 1][0]) * d) / sl, scr[i - 1][1] + ((scr[i][1] - scr[i - 1][1]) * d) / sl]; d -= sl; }
    return scr[scr.length - 1];
  };
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        {button}
        <Segmented value={mode} onChange={setMode} options={[{ value: 'sym', label: 'symmetric, 1:1' }, { value: 'inf', label: 'object at infinity' }, { value: 'asym', label: 'halves differ' }]} />
      </div>
      <div>
        <Fig w={380} h={170} label="Two identical lenses mirrored about a central stop; at unit magnification the ray path is point-symmetric about the stop" caption={mode === 'sym' ? <>At 1:1 the rear half is the mirror image of the front half and every ray path is point-symmetric about the center of the stop. Whatever the front half does to the ray heights, the rear half undoes with the opposite sign: the odd aberrations cancel.</> : mode === 'inf' ? <>With the object at infinity the two halves work at different conjugates, so their odd aberrations no longer match: the cancellation is partial (still useful: most camera lenses are roughly symmetric).</> : <>The rear lens is bent differently: the halves are no longer mirror images and coma and distortion reappear. Lateral color stays at zero, because the shape of a thin lens does not change it.</>} kind="Paraxial rays, vertical scale exaggerated.">
          <line x1={4} y1={Y0} x2={376} y2={Y0} className="cx-axis" />
          <line x1={Xc} y1={10} x2={Xc} y2={160} className="cx-mirror" />
          <path d={thinLensPath(toX(-a), Y0, f, n, B, 9, sv, 3)} className="cx-glass" />
          <path d={thinLensPath(toX(a), Y0, f, n, mode === 'asym' ? 0.4 : -B, 9, sv, 3)} className="cx-glass" />
          <g className="cx-stop"><line x1={Xc} y1={toY(stopR) - 2} x2={Xc} y2={toY(stopR) - 16} /><line x1={Xc} y1={toY(-stopR) + 2} x2={Xc} y2={toY(-stopR) + 16} /></g>
          {rays.map(({ p, pts }) => <polyline key={p} points={ptsStr(pts.map(([z, y]) => [toX(z), toY(y)]))} className={p === 0 ? 'cx-chief' : 'cx-ray-off'} />)}
          {rays.map(({ p, pts }) => { const q = along(pts, phase); return <circle key={p} cx={q[0]} cy={q[1]} r={2.2} className="cx-pulse" />; })}
          <text x={toX(zStart) + 2} y={14} className="cx-tiny">{mode === 'inf' ? 'from infinity' : 'object'}</text>
          <text x={372} y={14} textAnchor="end" className="cx-tiny">image</text>
          <text x={Xc} y={168} textAnchor="middle" className="cx-tiny">stop (center of symmetry)</text>
        </Fig>
        <div>
          <BarChart bars={bars} height={190} yLabel="relative contribution" />
          <p className="note">Contributions of the front and rear halves and their sum, for <b style={{ color: AB_COLORS.coma }}>coma</b>, <b style={{ color: AB_COLORS.distortion }}>distortion</b> and <b style={{ color: AB_COLORS.lateral }}>lateral color</b> (each group normalized to its larger half). Spherical aberration, astigmatism and field curvature are even and add; coma, distortion and lateral color are odd and cancel. <Kind k="exact" /> (paraxial Seidel sums)</p>
        </div>
      </div>
    </div>
  );
}

/* ================================================================== glass choice and secondary spectrum */

const PAIRS: [GlassId, GlassId][] = [['N-BK7', 'F2'], ['N-BK7', 'N-SF11'], ['N-FK51A', 'F2'], ['N-FK51A', 'N-SF11']];
const pgF = (g: GlassId) => (glassN(g, LINES.g) - glassN(g, LINES.F)) / (glassN(g, LINES.F) - glassN(g, LINES.C));

export function SecondarySpectrumLab() {
  const [pair, setPair] = useState(0);
  const lams = useMemo(() => Array.from({ length: 91 }, (_, i) => 0.43 + (0.27 * i) / 90), []);
  const curve = (p: [GlassId, GlassId]) => { const s = achromatShare(p[0], p[1]); return lams.map((l) => (doubletFocus(p[0], p[1], 100, s, l) - 100) * 1000); };
  const spread = (p: [GlassId, GlassId]) => { const c = curve(p); return Math.max(...c) - Math.min(...c); };
  const glasses = Object.keys(GLASSES) as GlassId[];
  const vs = glasses.map(glassV), ps = glasses.map(pgF);
  const best = PAIRS.reduce((b, p, i) => (spread(p) < spread(PAIRS[b]) ? i : b), 0);
  const colors = ['#2f6fdb', '#687385', '#d9532c', '#1a9e77'];
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={String(pair)} onChange={(v) => setPair(Number(v))} options={PAIRS.map((p, i) => ({ value: String(i), label: `${p[0]} + ${p[1]}` }))} small />
      </div>
      <div className="cols cols-2">
        <LinePlot height={200} xLabel="wavelength (nm)" yLabel="focus shift (µm), f = 100 mm" series={PAIRS.map((p, i) => ({ x: lams.map((l) => l * 1000), y: curve(p), label: `${p[0]} + ${p[1]}`, color: colors[i], width: i === pair ? 2.6 : 1, dash: i === pair ? undefined : '4 3' }))} legend="tl" />
        <LinePlot height={200} xLabel="Abbe number V (lower = more dispersion)" yLabel="partial dispersion P_g,F" xRange={[20, 90]} yRange={[0.52, 0.63]} series={[
          { x: [vs[glasses.indexOf(PAIRS[pair][0])], vs[glasses.indexOf(PAIRS[pair][1])]], y: [ps[glasses.indexOf(PAIRS[pair][0])], ps[glasses.indexOf(PAIRS[pair][1])]], color: colors[pair], width: 2, label: 'chosen pair' },
          ...glasses.map((g, i) => ({ x: [vs[i]], y: [ps[i]], scatter: true, color: GLASSES[g].kind === 'crown' ? '#2f6fdb' : '#d9532c', label: g })),
        ]} legend="bl" />
      </div>
      <p className="note">Each doublet is achromatized at F (486 nm) and C (656 nm), total f = 100 mm. The remaining parabola is the <b>secondary spectrum</b>, proportional to the slope ΔP/ΔV of the line joining the two glasses on the glass map: a flatter, longer line is better. N-FK51A, a fluorophosphate crown with a very high Abbe number and an unusual partial dispersion, gives the smallest residual here ({PAIRS[best][0]} + {PAIRS[best][1]}, {fmt(spread(PAIRS[best]), 3)} µm over 430–700 nm against {fmt(spread(PAIRS[0]), 3)} µm for N-BK7 + F2). An apochromat brings three wavelengths to one focus by pairing such glasses with partial dispersions that match (or by using three glasses, or calcium fluoride). <Kind k="exact" /> (thin lenses, Schott Sellmeier data)</p>
    </div>
  );
}

/* ================================================================== field flattening */

export function PetzvalLab() {
  const [n1, setN1] = useState(1.5168);
  const [phi2, setPhi2] = useState(0);
  const [n2, setN2] = useState(1.62);
  const [sensor, setSensor] = useState<'flat' | 'curved'>('flat');
  const f = 50, phi1 = 1 / f;
  const kP = X.petzvalSum([{ phi: phi1, n: n1 }, { phi: phi2, n: n2 }]);
  const s = X.focalSurfaces(phi1, kP);
  const hs = Array.from({ length: 41 }, (_, i) => -12 + (24 * i) / 40);
  const dz = (k: number) => hs.map((h) => (-k * h * h) / 2);
  const zMed = (-s.M * 144) / 2;
  const curvedSensor = sensor === 'curved' ? [{ x: dz(s.M), y: hs, label: 'curved sensor (follows M)', color: 'var(--fg)', width: 3 }] : [];
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Index of the main lens n₁" value={n1} min={1.45} max={2} step={0.001} digits={3} onChange={setN1} />
        <Slider label="Flattener power φ₂ (at the image)" value={phi2} min={-0.1} max={0} step={0.0005} digits={4} unit="1/mm" onChange={setPhi2} />
        <Slider label="Flattener index n₂" value={n2} min={1.45} max={2} step={0.001} digits={3} onChange={setN2} />
      </div>
      <div className="row tight">
        <button className="btn" onClick={() => setPhi2(0)}>no flattener</button>
        <button className="btn" onClick={() => setPhi2(Math.max(-0.1, (-phi1 / n1) * n2))}>zero Petzval sum</button>
        <button className="btn" onClick={() => setPhi2(Math.max(-0.1, (-2 * phi1 - phi1 / n1) * n2))}>flat medial surface</button>
        <Segmented value={sensor} onChange={setSensor} options={[{ value: 'flat', label: 'flat sensor' }, { value: 'curved', label: 'curved sensor' }]} small />
      </div>
      <LinePlot height={230} xLabel="focus shift from the axial focus (mm)" yLabel="image height (mm)" xRange={[-6, 4]} series={[
        { x: dz(s.P), y: hs, label: 'P  Petzval surface', color: AB_COLORS.field, width: 2 },
        { x: dz(s.S), y: hs, label: 'S  sagittal focus', color: '#2f6fdb', width: 1.6, dash: '5 3' },
        { x: dz(s.T), y: hs, label: 'T  tangential focus', color: '#d9532c', width: 1.6, dash: '5 3' },
        { x: dz(s.M), y: hs, label: 'M  medial (best) focus', color: AB_COLORS.astigmatism, width: 2 },
        ...curvedSensor,
      ]} vlines={sensor === 'flat' ? [{ x: 0, color: 'var(--fg)', label: 'flat sensor' }] : []} legend="br" />
      <div className="inline-stats">
        <span>Petzval sum Σφ/n = {fmt(kP * 1000, 3)} ×10⁻³ /mm</span>
        <span>Petzval radius {Math.abs(kP) < 1e-7 ? '∞ (flat)' : `${fmt(1 / kP, 3)} mm`}</span>
        <span>medial focus at 12 mm image height: {fmt(zMed, 3)} mm from the flat sensor</span>
      </div>
      <p className="note">A 50 mm thin lens at the stop and a thin negative “field flattener” at the image. The Petzval surface depends only on Σφ/n, not on bending or stop position; a lens sitting at the image changes it without changing the focal length (the marginal ray height there is zero). Astigmatism (here fixed by the stop at the lens) splits the T and S surfaces around P, with T three times as far from P as S. Zeroing the Petzval sum still leaves T and S curved; designers of anastigmats often over-correct the Petzval sum so that the medial surface, where the blur is smallest, is flat. A curved sensor simply follows the surface. <Kind k="exact" /> (third-order, thin lenses)</p>
    </div>
  );
}

/* ================================================================== aspheres away from the stop */

export function AsphereStopLab() {
  const [E, setE] = useState(0);
  const d = X.stopShift({ SI: 1, SII: 0, SIII: 0, SIV: 0, SV: 0, CI: 0, CII: 0 }, E);
  return (
    <div className="demo">
      <Slider label="Where the asphere sits: E = ȳ/y (0 at the stop, large near an image or far from the stop)" value={E} min={-1.5} max={1.5} step={0.01} onChange={setE} />
      <BarChart height={170} yLabel="added Seidel sum" bars={[
        { label: 'ΔS_I spherical', value: d.SI, color: AB_COLORS.spherical },
        { label: 'ΔS_II coma', value: d.SII, color: AB_COLORS.coma },
        { label: 'ΔS_III astigm.', value: d.SIII, color: AB_COLORS.astigmatism },
        { label: 'ΔS_IV Petzval', value: d.SIV, color: AB_COLORS.field },
        { label: 'ΔS_V distort.', value: d.SV, color: AB_COLORS.distortion },
      ]} />
      <p className="note">An aspheric departure adds a ρ⁴ term to one surface: a pure change ΔS_I of spherical aberration for the beam that crosses that surface. Seen through the stop-shift equations, an asphere where the chief ray is at height ȳ also adds ΔS_II = E ΔS_I, ΔS_III = E² ΔS_I and ΔS_V = E³ ΔS_I. At the stop it touches only spherical; far from the stop (eyepieces, field lenses, the rear elements of phone lenses) it is a powerful tool for coma, astigmatism and distortion. It never changes the Petzval sum. <Kind k="exact" /> (third order)</p>
    </div>
  );
}

/* ================================================================== higher-order balancing */

export function BalanceLab() {
  const [w4, setW4] = useState(1);
  const [w6, setW6] = useState(0);
  const [w2, setW2] = useState(0);
  const rhos = useMemo(() => Array.from({ length: 121 }, (_, i) => -1 + i / 60), []);
  const W = (r: number) => w2 * r * r + w4 * r ** 4 + w6 * r ** 6;
  const rms = X.rmsEven([w2, w4, w6]), strehl = X.marechal(rms);
  const pv = Math.max(...rhos.map(W)) - Math.min(...rhos.map(W));
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Third-order spherical W₀₄₀ (waves)" value={w4} min={-3} max={3} step={0.01} color={AB_COLORS.spherical} onChange={setW4} />
        <Slider label="Fifth-order spherical W₀₆₀ (waves)" value={w6} min={-2} max={2} step={0.01} color="#8a5cc4" onChange={setW6} />
        <Slider label="Defocus W₀₂₀ (waves)" value={w2} min={-4} max={4} step={0.01} color="#2f6fdb" onChange={setW2} />
      </div>
      <div className="row tight">
        <button className="btn" onClick={() => { setW6(0); setW4(1); setW2(0); }}>W₀₄₀ = 1, paraxial focus</button>
        <button className="btn" onClick={() => setW2(Math.round(X.bestDefocus(w4, w6) * 1000) / 1000)}>best focus</button>
        <button className="btn" onClick={() => { const b = X.balanceFifth(w6 || -1); if (!w6) setW6(-1); setW4(Math.round(b.a4 * 1000) / 1000); setW2(Math.round(b.a2 * 1000) / 1000); }}>balance a fifth-order residual with third order and focus</button>
      </div>
      <div className="cols cols-2">
        <LinePlot height={200} xLabel="pupil coordinate ρ" yLabel="wavefront W (waves)" series={[
          { x: rhos, y: rhos.map(W), label: 'total', color: 'var(--fg)', width: 2.4 },
          { x: rhos, y: rhos.map((r) => w4 * r ** 4), label: 'W₀₄₀ρ⁴', color: AB_COLORS.spherical, dash: '4 3' },
          { x: rhos, y: rhos.map((r) => w6 * r ** 6), label: 'W₀₆₀ρ⁶', color: '#8a5cc4', dash: '4 3' },
          { x: rhos, y: rhos.map((r) => w2 * r * r), label: 'W₀₂₀ρ²', color: '#2f6fdb', dash: '4 3' },
        ]} hlines={[{ y: 0, color: 'var(--muted)' }]} legend="tl" />
        <LinePlot height={200} xLabel="pupil coordinate ρ" yLabel="ray error −dW/dρ (relative)" series={[
          { x: rhos, y: rhos.map((r) => X.rayFanEven([w2, w4, w6], r)), label: 'ray-intercept curve', color: 'var(--fg)', width: 2.4 },
        ]} hlines={[{ y: 0, color: 'var(--muted)' }]} legend="none" />
      </div>
      <div className="inline-stats">
        <span>RMS {fmt(rms, 3)} waves</span><span>P–V {fmt(pv, 3)} waves</span>
        <span>Strehl ≈ <b>{fmt(strehl, 3)}</b> (Maréchal)</span>
        <span>{strehl >= 0.8 ? 'diffraction-limited (Strehl ≥ 0.8)' : 'not diffraction-limited'}</span>
      </div>
      <p className="note">One wave of third-order spherical aberration at the paraxial focus is far from diffraction-limited (RMS 0.30 λ). Refocusing by W₀₂₀ = −W₀₄₀ turns the ρ⁴ bowl into the flatter Zernike shape ρ⁴ − ρ² (Z₄⁰ already contains this defocus) and cuts the RMS four times. Lens designers go one step further: when a fifth-order residual W₀₆₀ cannot be removed, they deliberately leave third-order spherical of the opposite sign (W₀₄₀ = −1.5 W₀₆₀) plus defocus (0.6 W₀₆₀), the shape of Zernike Z₆⁰. The <T id="ray-fan">ray-intercept curve</T> then crosses zero at the edge and wiggles in between: the classic “corrected for the marginal ray, zonal residual near 0.7” of a well-designed lens. <Kind k="exact" /></p>
    </div>
  );
}

/* ================================================================== vignetting */

export function VignetteLab() {
  const [deg, setDeg] = useState(12);
  const [top, setTop] = useState(0);
  const [bot, setBot] = useState(0);
  const n = glassN('N-BK7', LINES.d), semi = 10;
  const lens: Surface[] = useMemo(() => [{ z: 0, c: 1 / ((n - 1) * 50), n }, { z: 6, c: 0, n: 1 }], [n]);
  const fan = useMemo(() => traceBundle(lens, semi, 41, deg), [lens, deg]);
  const keep = (b: BundleRay) => b.h / semi <= 1 - 2 * top + 1e-9 && b.h / semi >= -1 + 2 * bot - 1e-9;
  const kept = fan.filter(keep);
  const full = focusMetrics(fan, 'centroid'), cut = focusMetrics(kept.length >= 2 ? kept : fan, 'centroid');
  const s = 3.4, X0 = 40, Y0 = 70, zEnd = 58;
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Field angle" value={deg} min={0} max={20} step={0.5} unit="°" onChange={setDeg} />
        <Slider label="Clip the upper rim of the beam" value={top} min={0} max={0.45} step={0.01} onChange={setTop} />
        <Slider label="Clip the lower rim" value={bot} min={0} max={0.45} step={0.01} onChange={setBot} />
      </div>
      <Fig w={380} h={150} label="An oblique beam through a plano-convex lens with part of the beam blocked by element rims" caption={<>Exact trace of the tangential fan of a 50 mm f/2.5 plano-convex lens. Blocked rays are faint. RMS spread at best focus: <b>{fmt(cut.rms * 1000, 3)} µm</b>{kept.length < fan.length ? <> instead of {fmt(full.rms * 1000, 3)} µm, keeping {fmt((100 * kept.length) / fan.length, 3)}% of the fan</> : ' with nothing clipped'}.</>} kind="Exact ray trace, to scale.">
        <line x1={4} y1={Y0} x2={376} y2={Y0} className="cx-axis" />
        <path d={exactOutline(lens[0], lens[1], 11, X0, Y0, s)} className="cx-glass" />
        {fan.filter((_, i) => i % 4 === 0).map((b, i) => {
          const p = rayScreen(lens, b.h, zEnd, X0, Y0, s, deg);
          return p && <polyline key={i} points={ptsStr(p)} className={keep(b) ? 'cx-ray' : 'cx-ray-cut'} style={keep(b) ? { stroke: hue(b.h / semi) } : undefined} />;
        })}
      </Fig>
      <p className="note">The most aberrated rays of an oblique beam are usually the outermost ones (aberrations grow with ρ³ and faster). Letting the rims of the front and rear elements clip them, <T id="vignetting">vignetting</T> on purpose, sharpens the edge of the field and lets the elements be smaller. The price is a darker image corner (on top of the natural cos⁴ fall-off) and a smaller effective aperture there, so more diffraction. Almost every fast camera lens does this. <Kind k="exact" /> (meridional fan only)</p>
    </div>
  );
}

/* ================================================================== the playbook */

interface PlayRow { id: string; name: string; term: string; color: string; cause: ReactNode; looks: ReactNode; levers: ReactNode; cost: ReactNode; software: string }
export const PLAYBOOK: PlayRow[] = [
  { id: 'sph', name: 'Spherical aberration', term: 'spherical-aberration', color: AB_COLORS.spherical, cause: 'Outer zones of spherical surfaces focus closer (∝ aperture⁴ in wavefront); present on axis.', looks: 'Symmetric halo; ray fan an S-shaped cubic, identical in T and S.', levers: 'Bending, splitting power, high index, positive + negative elements, an asphere at the stop, focus and fifth-order balancing, stopping down.', cost: 'More or aspheric elements; stopping down costs light and adds diffraction.', software: 'partly (deconvolution, if SNR is high)' },
  { id: 'coma', name: 'Coma', term: 'coma', color: AB_COLORS.coma, cause: 'Different pupil zones give different magnifications off axis (sine condition violated); ∝ field × aperture³.', looks: 'Comet pointing along the field; tangential fan U-shaped.', levers: 'Bending to the zero-coma shape, stop position, symmetry about the stop, aplanatic design, asphere away from the stop.', cost: 'Symmetry fixes the layout and works fully only at 1:1.', software: 'no (spatially varying blur)' },
  { id: 'ast', name: 'Astigmatism', term: 'astigmatism', color: AB_COLORS.astigmatism, cause: 'The oblique beam sees different curvatures in its tangential and sagittal sections; ∝ field² × aperture².', looks: 'Two line foci; T and S fans with different slopes.', levers: 'Stop position (natural stop), separated positive and negative elements (anastigmats, Cooke triplet), asphere away from the stop.', cost: 'Air-spaced elements, longer and more sensitive lens.', software: 'no' },
  { id: 'fc', name: 'Field curvature', term: 'field-curvature', color: AB_COLORS.field, cause: 'The Petzval sum Σφ/n: positive lenses curve the image toward the lens. Not changed by bending or stop position.', looks: 'Sharp center, soft edge; refocusing moves the sharp ring.', levers: 'Negative elements (low index) separated from positive ones (high index), a field flattener near the image, a curved sensor, balancing with astigmatism.', cost: 'Negative power must be paid back with stronger positive surfaces (more higher order); a flattener near the image shows dust.', software: 'no (focus stacking only)' },
  { id: 'dist', name: 'Distortion', term: 'distortion', color: AB_COLORS.distortion, cause: 'Magnification changes with field (chief ray bends); ∝ field³. No blur.', looks: 'Straight lines bow (barrel or pincushion).', levers: 'Stop position, symmetry about the stop, telecentric or orthoscopic designs, software remapping.', cost: 'Software remapping stretches and resamples the corners and crops the frame.', software: 'yes (geometric remap)' },
  { id: 'lca', name: 'Axial color', term: 'chromatic-aberration', color: AB_COLORS.axial, cause: 'Dispersion: the focal length changes with wavelength (≈ f/V).', looks: 'Colored halos that change color through focus.', levers: 'Crown + flint achromat, apochromat with anomalous-dispersion glass, diffractive surface (V ≈ −3.45), mirrors.', cost: 'Secondary spectrum remains; special glasses are expensive and fragile.', software: 'no (each color is blurred)' },
  { id: 'tca', name: 'Lateral color', term: 'chromatic-aberration', color: AB_COLORS.lateral, cause: 'Magnification changes with wavelength; ∝ field; zero for a thin lens at the stop.', looks: 'Color fringes at the edge of the field, growing outward.', levers: 'Symmetry about the stop, achromatizing each group, stop position, software rescaling of color channels.', cost: 'Software fixes only the channel averages; color within one channel stays smeared.', software: 'mostly (rescale channels)' },
];

function PlayIcon({ id, color }: { id: string; color: string }) {
  const g: Record<string, ReactNode> = {
    sph: <><circle cx={30} cy={22} r={15} fill={color} opacity={0.15} /><circle cx={30} cy={22} r={9} fill={color} opacity={0.25} /><circle cx={30} cy={22} r={3.5} fill={color} /></>,
    coma: <><ellipse cx={40} cy={22} rx={14} ry={9} fill={color} opacity={0.18} /><ellipse cx={30} cy={22} rx={8} ry={6} fill={color} opacity={0.3} /><circle cx={22} cy={22} r={3} fill={color} /></>,
    ast: <><rect x={14} y={20} width={32} height={4} rx={2} fill={color} /><rect x={28} y={6} width={4} height={32} rx={2} fill={color} opacity={0.45} /></>,
    fc: <><path d="M 12 6 Q 36 22 12 38" stroke={color} strokeWidth={2.5} fill="none" /><line x1={44} y1={6} x2={44} y2={38} stroke="currentColor" strokeWidth={1} strokeDasharray="3 2" /></>,
    dist: <>{[0, 1, 2].map((i) => <path key={i} d={`M ${12 + 12 * i + (i === 1 ? 0 : (i - 1) * -3)} 6 Q ${12 + 12 * i + (i - 1) * 4} 22 ${12 + 12 * i + (i === 1 ? 0 : (i - 1) * -3)} 38`} stroke={color} strokeWidth={1.6} fill="none" />)}</>,
    lca: <><circle cx={30} cy={22} r={13} fill="none" stroke="#3a6fe0" strokeWidth={2} /><circle cx={30} cy={22} r={8} fill="none" stroke="#2ea84a" strokeWidth={2} /><circle cx={30} cy={22} r={3} fill="#e0403a" /></>,
    tca: <><circle cx={26} cy={22} r={5} fill="#3a6fe0" opacity={0.8} /><circle cx={30} cy={22} r={5} fill="#2ea84a" opacity={0.8} /><circle cx={34} cy={22} r={5} fill="#e0403a" opacity={0.8} /></>,
  };
  return <svg viewBox="0 0 60 44" className="cx-icon" aria-hidden="true">{g[id]}</svg>;
}

export function Playbook() {
  const [open, setOpen] = useState<string>('sph');
  const row = PLAYBOOK.find((r) => r.id === open)!;
  return (
    <div className="demo">
      <div className="cx-cards">
        {PLAYBOOK.map((r) => (
          <button key={r.id} className={`cx-card ${open === r.id ? 'on' : ''}`} onClick={() => setOpen(r.id)} style={{ borderTopColor: r.color }}>
            <PlayIcon id={r.id} color={r.color} />
            <span>{r.name}</span>
          </button>
        ))}
      </div>
      <div className="cx-play-detail" style={{ borderLeftColor: row.color }}>
        <h4><T id={row.term}>{row.name}</T></h4>
        <dl>
          <dt>Cause</dt><dd>{row.cause}</dd>
          <dt>How to recognize it</dt><dd>{row.looks}</dd>
          <dt>Levers that fix it</dt><dd>{row.levers}</dd>
          <dt>What it costs</dt><dd>{row.cost}</dd>
          <dt>Can software fix it afterward?</dt><dd>{row.software}</dd>
        </dl>
      </div>
      <div className="table-scroll">
        <table className="calc-table cx-table">
          <thead><tr><th>Aberration</th><th>Main levers</th><th>Trade-off</th><th>Software?</th></tr></thead>
          <tbody>{PLAYBOOK.map((r) => <tr key={r.id}><td><span className="cx-dot" style={{ background: r.color }} />{r.name}</td><td className="small">{r.levers}</td><td className="small">{r.cost}</td><td className="small">{r.software}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

/* ================================================================== optimization */

const OPT_BOX = { lo: [SL.B[0], SL.zs[0]], hi: [SL.B[1], SL.zs[1]], h: [1e-3, 1e-3] };
const GN = 72;

export function OptimizerLab() {
  const [start, setStart] = useState<[number, number]>([0, 0]);
  const [shown, setShown] = useState(0);
  const [minima, setMinima] = useState<ReturnType<typeof X.multiStart> | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const grid = useMemo(() => {
    const g = new Float64Array(GN * GN);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const B = SL.B[0] + ((SL.B[1] - SL.B[0]) * (i + 0.5)) / GN, zs = SL.zs[1] - ((SL.zs[1] - SL.zs[0]) * (j + 0.5)) / GN;
      g[j * GN + i] = Math.log10(X.meritOf(X.landscapeResiduals([B, zs])));
    }
    return g;
  }, []);
  const path = useMemo(() => X.dampedLeastSquares((x) => X.landscapeResiduals(x), start, OPT_BOX), [start]);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const img = ctx.createImageData(GN, GN), lut = COLORMAPS.viridis;
    let lo = Infinity, hi = -Infinity;
    for (const v of grid) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let k = 0; k < grid.length; k++) {
      const t = Math.round(((grid[k] - lo) / (hi - lo)) * 255), q = Math.floor(t / 16) % 2 ? 0.92 : 1; // banding reads as contours
      img.data[4 * k] = lut[3 * t] * q; img.data[4 * k + 1] = lut[3 * t + 1] * q; img.data[4 * k + 2] = lut[3 * t + 2] * q; img.data[4 * k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [grid]);
  useEffect(() => {
    setShown(0);
    let i = 0;
    const id = setInterval(() => { i++; setShown(i); if (i >= path.length) clearInterval(id); }, 260);
    return () => clearInterval(id);
  }, [path]);
  const toPx = (x: number[]) => [((x[0] - SL.B[0]) / (SL.B[1] - SL.B[0])) * 100, ((SL.zs[1] - x[1]) / (SL.zs[1] - SL.zs[0])) * 100];
  const vis = path.slice(0, Math.max(1, shown));
  const cur = vis[vis.length - 1];
  const res = X.landscapeResiduals(cur.x);
  const click = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const B = SL.B[0] + ((e.clientX - r.left) / r.width) * (SL.B[1] - SL.B[0]), zs = SL.zs[1] - ((e.clientY - r.top) / r.height) * (SL.zs[1] - SL.zs[0]);
    setStart([B, zs]);
  };
  return (
    <div className="demo">
      <div className="row tight">
        <button className="btn" onClick={() => setStart([0, 0])}>start: equiconvex, stop at the lens</button>
        <button className="btn" onClick={() => setStart([5, -30])}>start: B = 5, front stop</button>
        <button className="btn primary" onClick={() => setMinima(X.multiStart((x) => X.landscapeResiduals(x), OPT_BOX))}>global search (25 starts)</button>
      </div>
      <div className="cols cols-2">
        <div>
          <div className="cx-map" onClick={click} role="button" aria-label="Merit function map; click to start the optimizer there" tabIndex={0}>
            <canvas ref={cv} width={GN} height={GN} />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline points={vis.map((p) => toPx(p.x).join(',')).join(' ')} className="cx-path" vectorEffect="non-scaling-stroke" />
              {vis.map((p, i) => { const [x, y] = toPx(p.x); return <circle key={i} cx={x} cy={y} r={i === 0 ? 1.8 : 1.1} className={i === 0 ? 'cx-start' : 'cx-step'} />; })}
              {minima?.map((m, i) => { const [x, y] = toPx(m.x); return <circle key={`m${i}`} cx={x} cy={y} r={2.4} className={i === 0 ? 'cx-global' : 'cx-local'} />; })}
            </svg>
          </div>
          <div className="cx-map-axes small muted"><span>bending B: −8 … +8 →</span><span>stop: +40 mm (top) … −40 mm (bottom)</span></div>
        </div>
        <div>
          <BarChart height={160} yLabel="weighted operand" bars={[
            { label: 'spherical', value: res[0], color: AB_COLORS.spherical },
            { label: 'coma', value: res[1], color: AB_COLORS.coma },
            { label: 'astigm.', value: res[2], color: AB_COLORS.astigmatism },
            { label: 'field curv.', value: res[3], color: AB_COLORS.field },
          ]} />
          <svg viewBox="0 0 200 70" className="cx-mini" role="img" aria-label="Current lens shape and stop position">
            <line x1={4} y1={35} x2={196} y2={35} className="cx-axis" />
            <path d={thinLensPath(110, 35, SL.f, SL.n, cur.x[0], 14, 1.6, 3)} className="cx-glass" />
            <g className="cx-stop"><line x1={110 + cur.x[1] * 1.6} y1={8} x2={110 + cur.x[1] * 1.6} y2={20} /><line x1={110 + cur.x[1] * 1.6} y1={50} x2={110 + cur.x[1] * 1.6} y2={62} /></g>
          </svg>
          <div className="inline-stats">
            <span>step {vis.length - 1} of {path.length - 1}</span>
            <span>B = {fmt(cur.x[0], 3)}, stop {fmt(cur.x[1], 3)} mm</span>
            <span>merit {fmt(cur.merit, 3)}</span>
            <span>damping λ {fmt(cur.damping, 2)}</span>
          </div>
          {minima && <p className="note">Global search: {minima.length} distinct minima. Best (gold): B = {fmt(minima[0].x[0], 3)}, stop {fmt(minima[0].x[1], 3)} mm, merit {fmt(minima[0].merit, 3)} (reached from {minima[0].starts} of 25 starts). {minima.length > 1 && <>Other (white): B = {fmt(minima[1].x[0], 3)}, stop {fmt(minima[1].x[1], 3)} mm, merit {fmt(minima[1].merit, 3)}.</>}</p>}
        </div>
      </div>
      <p className="note">The map is log₁₀ of the merit function (sum of the squared, weighted RMS contributions of spherical, coma, astigmatism and field curvature) of a 100 mm f/10 landscape lens with a 12° field; bright is bad. Click anywhere to start damped least squares there and watch it walk downhill. Starting points on different sides of the ridge end in different valleys: the front-stop meniscus (the classic Wollaston landscape lens) and its mirror image with the stop behind. Damped least squares only finds the bottom of the valley it starts in. <Kind k="numerical" /></p>
    </div>
  );
}

/* ================================================================== tolerancing */

export function ToleranceLab() {
  const [scale, setScale] = useState(1);
  const [seed, setSeed] = useState(1);
  const [comp, setComp] = useState(true);
  const mc = useMemo(() => X.monteCarlo(X.DEFAULT_TOL, 1500, seed, scale), [seed, scale]);
  const sens = useMemo(() => X.sensitivities({ ...X.DEFAULT_TOL, radiusPct: X.DEFAULT_TOL.radiusPct * scale, thickness: X.DEFAULT_TOL.thickness * scale, gap: X.DEFAULT_TOL.gap * scale, index: X.DEFAULT_TOL.index * scale, decenter: X.DEFAULT_TOL.decenter * scale }), [scale]);
  const hc = X.histogram(mc.comp, 10), hf = X.histogram(mc.fixed, 10), N = mc.comp.length;
  const main = comp ? hc : hf, ghost = comp ? hf : hc;
  const t = X.DEFAULT_TOL;
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Tolerance scale (1 = typical commercial)" value={scale} min={0.25} max={4} log onChange={setScale} />
        <div className="row tight">
          <Toggle label="refocus each build (focus compensator)" value={comp} onChange={setComp} />
          <button className="btn" onClick={() => setSeed(seed + 1)}>build another 1500</button>
        </div>
      </div>
      <div className="cols cols-2">
        <div>
          <BarChart height={240} yLabel="% of builds" bars={main.map((c, i) => ({ label: (i / 10).toFixed(1), value: (100 * c) / N, ghost: (100 * ghost[i]) / N, color: i >= 8 ? '#1a8a5f' : '#c0504d', title: `Strehl ${(i / 10).toFixed(1)}–${((i + 1) / 10).toFixed(1)}` }))} />
          <p className="note">Histogram of the field-averaged Strehl ratio of 1500 simulated builds {comp ? 'after refocusing' : 'at the nominal image plane'} (dashed outline: {comp ? 'without' : 'with'} refocusing). Green: Strehl ≥ 0.8.</p>
        </div>
        <div>
          <BarChart height={240} yLabel="added MS error (waves²)" bars={sens.map((s) => ({ label: ({ thickness: 't', 'air gap': 'gap', index: 'n', decenter: 'dec.' } as Record<string, string>)[s.label] ?? s.label.replace('radius ', ''), value: comp ? s.comp : s.fixed, color: s.label === 'decenter' ? AB_COLORS.coma : s.label.startsWith('radius') ? AB_COLORS.spherical : '#687385', title: s.label }))} />
          <p className="note">Sensitivity: the mean-square wavefront error each tolerance adds on its own at its limit, {comp ? 'with' : 'without'} refocusing. The tallest bar is where tighter manufacturing pays.</p>
        </div>
      </div>
      <div className="inline-stats">
        <span>nominal Strehl {fmt(mc.nominal.strehlComp, 3)}</span>
        <span>yield (Strehl ≥ 0.8): <b>{fmt(100 * (comp ? mc.yieldComp : mc.yieldFixed), 3)} %</b> {comp ? 'with' : 'without'} refocus, {fmt(100 * (comp ? mc.yieldFixed : mc.yieldComp), 3)} % {comp ? 'without' : 'with'}</span>
        <span>tolerances (±2σ): radii ±{fmt(t.radiusPct * scale, 2)} %, thickness and gap ±{fmt(t.thickness * scale * 1000, 3)} µm, index ±{fmt(t.index * scale, 2)}, decenter ±{fmt(t.decenter * scale * 1000, 3)} µm</span>
      </div>
      <p className="note">The lens: a strong positive and a strong negative N-BK7 element (f₁ = 30 mm, f₂ = −45 mm) whose large spherical aberrations and comas cancel, f ≈ 85 mm, f/8.5, ±1° field. Without refocusing, radius and index errors shift the focus by tens of micrometers and few builds pass; refocusing absorbs all of that, and what is left is dominated by decenter, which tilts the strong elements' cancelling aberrations out of balance and leaves coma on axis. That is the typical picture: focus is the cheapest <T id="compensator">compensator</T>, centering the most expensive tolerance. <Kind k="numerical" /> (third-order model, decenter coma to first order)</p>
    </div>
  );
}

/* ================================================================== adaptive optics */

export function AdaptiveOpticsAnim() {
  const { box, phase, button } = useAnim(4);
  const [on, setOn] = useState(true);
  const [amp, setAmp] = useState(9);
  const ys = Array.from({ length: 41 }, (_, i) => 22 + (116 * i) / 40);
  const w = (y: number) => Math.sin((y - 22) / 18) * 0.8 + Math.sin((y - 22) / 7.5 + 1) * 0.5;
  const XM = 290, X0 = 20;
  const d = (y: number) => (on ? (amp * w(y)) / 2 : 0);
  const fronts = [0, 1, 2, 3, 4, 5].map((k) => {
    const s = ((phase + k / 6) % 1) * 2 * (XM - X0);
    const pts = ys.map((y) => {
      const pos = X0 + s + amp * w(y);
      const mirror = XM + d(y);
      return [pos < mirror ? pos : 2 * mirror - pos, y] as [number, number];
    });
    return { pts, out: s > XM - X0 };
  });
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        {button}
        <Toggle label="deformable mirror on" value={on} onChange={setOn} />
        <Slider label="Aberration strength" value={amp} min={0} max={16} step={0.5} onChange={setAmp} />
      </div>
      <Fig w={380} h={170} label="A distorted wavefront reflects from a deformable mirror shaped to half its error and leaves flat" caption={on ? <>The mirror takes the shape of half the incoming error (a reflection doubles any surface step), so the delayed and advanced parts of the wavefront come back level. A wavefront sensor measures what is left and a computer updates the actuators hundreds to thousands of times per second.</> : <>With the mirror flat, the wavefront leaves as distorted as it arrived.</>}>
        {fronts.map((f, k) => <polyline key={k} points={ptsStr(f.pts.filter(([x]) => x > 4 && x < 376))} className={f.out ? 'cx-wave out' : 'cx-wave'} />)}
        <path d={`M ${XM + d(ys[0]) + 4} ${ys[0]} ${ys.map((y) => `L ${(XM + d(y) + 4).toFixed(1)} ${y.toFixed(1)}`).join(' ')}`} className="cx-dm" />
        {ys.filter((_, i) => i % 5 === 2).map((y, i) => <line key={i} x1={XM + d(y) + 6} y1={y} x2={XM + 26} y2={y} className="cx-actuator" />)}
        <rect x={XM + 26} y={18} width={8} height={124} className="cx-dm-base" />
        <text x={XM + 30} y={156} textAnchor="middle" className="cx-tiny">deformable mirror</text>
        <text x={X0} y={14} className="cx-tiny">aberrated light in →</text>
        <text x={X0} y={160} className="cx-tiny">← {on ? 'corrected' : 'still aberrated'} light out</text>
      </Fig>
      <p className="note"><T id="adaptive-optics">Adaptive optics</T> corrects what changes in time or from sample to sample: the atmosphere above a telescope, the refractive index of tissue in a microscope, the eye. It needs a measurement (a Shack–Hartmann sensor, a guide star, or sensorless image-quality metrics) and as many actuators as the aberration has degrees of freedom. <Kind k="illustrative" /></p>
    </div>
  );
}

/* ================================================================== correction collar */

export function CollarLab() {
  const [NA, setNA] = useState(0.9);
  const [actual, setActual] = useState(0.15);
  const [collar, setCollar] = useState(0.17);
  const ts = useMemo(() => Array.from({ length: 81 }, (_, i) => 0.11 + (0.12 * i) / 80), []);
  const st = (t: number, set: number) => X.marechal(X.coverslipRms(NA, t - set, 1.523, 0.00055, 120));
  const now = st(actual, collar);
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Numerical aperture (dry objective)" value={NA} min={0.3} max={0.95} step={0.01} onChange={setNA} />
        <Slider label="Actual coverslip thickness" value={actual} min={0.11} max={0.23} step={0.001} digits={3} unit="mm" onChange={setActual} />
        <Slider label="Correction collar setting" value={collar} min={0.11} max={0.23} step={0.001} digits={3} unit="mm" onChange={setCollar} />
      </div>
      <div className="row tight"><button className="btn" onClick={() => setCollar(actual)}>turn the collar to match</button><span className="small">Strehl now: <b>{fmt(now, 3)}</b></span></div>
      <LinePlot height={200} xLabel="coverslip thickness (mm)" yLabel="Strehl ratio" yRange={[0, 1.02]} series={[
        { x: ts, y: ts.map((t) => st(t, 0.17)), label: 'collar fixed at 0.17 mm', color: '#687385', width: 1.6, dash: '5 3' },
        { x: ts, y: ts.map((t) => st(t, collar)), label: `collar at ${collar.toFixed(3)} mm`, color: AB_COLORS.spherical, width: 2.2 },
      ]} vlines={[{ x: actual, color: 'var(--fg)', label: 'actual' }]} hlines={[{ y: 0.8, color: '#1a8a5f', dash: '3 3', label: '0.8' }]} legend="bl" />
      <p className="note">A coverslip is a plane glass plate in a converging beam: it adds spherical aberration that grows roughly with the fourth power of the aperture angle. A high-NA dry objective is designed for one thickness (usually 0.17 mm, #1.5); a coverslip only 10–20 µm off ruins the Strehl at NA 0.9, while at NA 0.4 nobody notices. A correction collar moves a lens group inside the objective to cancel the plate's spherical aberration for the actual thickness (or for imaging deeper into an aqueous sample). The curve here is exact for the plate after the best refocus, assuming the collar cancels the plate's aberration perfectly. <Kind k="exact" /></p>
    </div>
  );
}

/* ================================================================== digital correction */

export function DistortionFixFig() {
  const [k, setK] = useState(-0.12);
  const [lc, setLc] = useState(0.015);
  const [fixed, setFixed] = useState(false);
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0, last = performance.now();
    const goal = fixed ? 1 : 0;
    const step = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      setT((v) => { const nv = v + Math.sign(goal - v) * dt * 1.4; return goal > v ? Math.min(goal, nv) : Math.max(goal, nv); });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const stop = setTimeout(() => cancelAnimationFrame(raf), 1200);
    return () => { cancelAnimationFrame(raf); clearTimeout(stop); };
  }, [fixed]);
  const W = 300, H = 200, cx = W / 2, cy = H / 2, S = 120;
  const map = (x: number, y: number, m: number): [number, number] => {
    const r2 = x * x + y * y, f = (1 + k * r2) * m;
    const dx = x * f, dy = y * f;
    return [cx + S * (dx + (x - dx) * t), cy - S * (dy + (y - dy) * t)];
  };
  const lines: [number, number][][] = [];
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.22, col: [number, number][] = [], row: [number, number][] = [];
    for (let j = 0; j <= 30; j++) { const v = -0.72 + (1.44 * j) / 30; col.push([x, v]); }
    lines.push(col);
    if (Math.abs(i) <= 3) { const y = i * 0.22; for (let j = 0; j <= 40; j++) row.push([-1.15 + (2.3 * j) / 40, y]); lines.push(row); }
  }
  const chans = [{ c: '#e0403a', m: 1 + lc }, { c: '#2ea84a', m: 1 }, { c: '#3a6fe0', m: 1 - lc }];
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Distortion k (− barrel, + pincushion)" value={k} min={-0.2} max={0.2} step={0.005} onChange={setK} />
        <Slider label="Lateral color (red/blue scale difference)" value={lc} min={0} max={0.04} step={0.001} onChange={setLc} />
        <div className="row tight"><button className={`btn ${fixed ? '' : 'primary'}`} onClick={() => setFixed(!fixed)}>{fixed ? 'show the raw image' : 'apply the software correction'}</button></div>
      </div>
      <Fig w={W} h={H} label="A grid imaged with barrel distortion and lateral color, and the same grid after software remapping" caption={<>A square grid as the lens draws it (r<sub>d</sub> = r(1 + k r²), red and blue channels at slightly different scales) and after the software remaps every pixel back. The remap is exact for geometry, but the stretched regions are resampled from fewer pixels, and the corners that fall outside the sensor are lost (the frame is cropped).</>} kind="Illustrative model.">
        <rect x={cx - S * 1.2} y={cy - S * 0.78} width={S * 2.4} height={S * 1.56} className="cx-frame" />
        {chans.map((ch) => <g key={ch.c} style={{ stroke: ch.c }} className="cx-grid">
          {lines.map((ln, i) => {
            const m = ch.m + (1 - ch.m) * t;
            return <polyline key={i} points={ptsStr(ln.map(([x, y]) => map(x, y, m)))} />;
          })}
        </g>)}
      </Fig>
    </div>
  );
}

export function WienerLab() {
  const [d, setD] = useState(5);
  const [snr, setSnr] = useState(100);
  const nus = useMemo(() => Array.from({ length: 241 }, (_, i) => i / 240), []);
  const H = nus.map((v) => X.defocusOtf(v, 1, d, besselJ1));
  const nsr = 1 / (snr * snr);
  const diff = nus.map((v) => X.defocusOtf(v, 1, 0, besselJ1));
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Defocus blur diameter (in units of λN)" value={d} min={0} max={12} step={0.1} onChange={setD} />
        <Slider label="Signal-to-noise ratio" value={snr} min={5} max={2000} log onChange={setSnr} />
      </div>
      <LinePlot height={220} xLabel="spatial frequency ν / ν_cutoff" yLabel="transfer (contrast)" yRange={[0, 1.02]} series={[
        { x: nus, y: diff, label: 'perfect lens (diffraction limit)', color: '#687385', dash: '4 3' },
        { x: nus, y: H.map(Math.abs), label: '|MTF| of the defocused lens', color: AB_COLORS.spherical, width: 2 },
        { x: nus, y: H.map((h, i) => X.wienerTransfer(h, nsr) * (diff[i] > 0 ? 1 : 0)), label: 'after Wiener deconvolution', color: '#2f6fdb', width: 2 },
      ]} legend="tr" />
      <p className="note"><T id="deconvolution">Deconvolution</T> divides by the transfer function where the signal is above the noise: a Wiener filter restores contrast to |H|²/(|H|² + 1/SNR²). Where the <T id="mtf">MTF</T> is zero, the lens sent no information at that frequency and no algorithm can bring it back; near the zeros the noise wins. More SNR moves the restored curve up but never through a zero. Software is excellent for distortion and lateral color, useful for a known, mild blur, and powerless against blur that removed the information. <Kind k="approx" /> (geometric defocus blur × diffraction-limited MTF)</p>
    </div>
  );
}
