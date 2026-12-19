/**
 * Pupil builder: a two-lens system with an iris, where the object, the lenses, the iris and the lens rims
 * can be dragged. An animation constructs the entrance pupil (the stop imaged by the lenses in front of it)
 * and the exit pupil (the stop imaged by the lenses behind it) with the two classic construction rays, then
 * draws the marginal and chief rays and shows that they pass through the pupil edges and center.
 * Paraxial thin lenses; heights are exaggerated relative to lengths.
 */
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Kind, Segmented, Slider, Toggle, useAnimation } from '../ui/controls';
import { fmt } from '../viz/format';
import { T } from './kit';

export interface PbLens { x: number; f: number; r: number }
export interface PbScene { xo: number; ho: number; l1: PbLens; l2: PbLens; xs: number; a: number }
export type ApId = 'stop' | 'l1' | 'l2';
interface Pt { x: number; h: number }
/** One imaging step of the construction: point P imaged by lens L (traveling in direction dir) to I. */
export interface PbStep { lens: PbLens; dir: 1 | -1; P: Pt; I: Pt; real: boolean; inf: boolean }

export const PB_DEFAULT: PbScene = { xo: -80, ho: 10, l1: { x: 0, f: 60, r: 16 }, l2: { x: 45, f: 60, r: 16 }, xs: 22.5, a: 6 };
export const PB_PRESETS: Record<string, { label: string; scene: PbScene }> = {
  between: { label: 'stop between the lenses', scene: PB_DEFAULT },
  front: { label: 'stop in front', scene: { ...PB_DEFAULT, xs: -25, l2: { x: 45, f: 35, r: 16 } } },
  rear: { label: 'stop behind (wide-angle)', scene: { ...PB_DEFAULT, l1: { x: 0, f: -60, r: 16 }, l2: { x: 45, f: 30, r: 16 }, xs: 60 } },
  rim: { label: 'a lens rim is the stop', scene: { ...PB_DEFAULT, l1: { x: 0, f: 60, r: 6 }, a: 8 } },
  tele: { label: 'telecentric (4f)', scene: { xo: -40, ho: 10, l1: { x: 0, f: 35, r: 15 }, l2: { x: 70, f: 35, r: 15 }, xs: 35, a: 5 } },
};

const BIG = 1e5;

/** Paraxial image of a point through one thin lens, light traveling in direction dir (+1: left to right). */
export function imageThrough(P: Pt, L: PbLens, dir: 1 | -1): Pt & { m: number } {
  const zo = dir * (P.x - L.x);
  if (Math.abs(zo) < 1e-9) return { x: P.x, h: P.h, m: 1 };
  const inv = 1 / L.f + 1 / zo;
  const zi = Math.abs(inv) < 1 / BIG ? Math.sign(inv || 1) * BIG : 1 / inv;
  const m = zi / zo;
  return { x: L.x + dir * zi, h: P.h * m, m };
}

/** Image the point P through a chain of lenses (in the order given), keeping every step for the construction. */
function chain(P: Pt, lenses: PbLens[], dir: 1 | -1): PbStep[] {
  const steps: PbStep[] = [];
  let cur = P;
  for (const L of lenses) {
    const I = imageThrough(cur, L, dir);
    const inf = Math.abs(I.x - L.x) >= BIG / 2;
    steps.push({ lens: L, dir, P: cur, I: { x: I.x, h: I.h }, real: !inf && dir * (I.x - L.x) > 0, inf });
    cur = { x: I.x, h: I.h };
  }
  return steps;
}

/** Height at x of a ray that starts at (xo, y0) with slope u, refracted by the thin lenses (left to right). */
export function rayHeight(s: PbScene, y0: number, u: number, x: number): number {
  let xc = s.xo, y = y0, uu = u;
  for (const L of [s.l1, s.l2]) {
    if (L.x > x) break;
    y += uu * (L.x - xc); xc = L.x; uu -= y / L.f;
  }
  return y + uu * (x - xc);
}
/** Ray polyline from the object to xEnd, and its final slope. */
function rayPath(s: PbScene, y0: number, u: number, xEnd: number) {
  const pts: Pt[] = [{ x: s.xo, h: y0 }];
  let xc = s.xo, y = y0, uu = u;
  for (const L of [s.l1, s.l2]) {
    y += uu * (L.x - xc); xc = L.x; pts.push({ x: L.x, h: y }); uu -= y / L.f;
  }
  pts.push({ x: xEnd, h: y + uu * (xEnd - xc) });
  return { pts, uOut: uu, uIn: u };
}

export function solvePupils(s: PbScene) {
  const aps: { id: ApId; x: number; r: number }[] = [
    { id: 'stop', x: s.xs, r: s.a }, { id: 'l1', x: s.l1.x, r: s.l1.r }, { id: 'l2', x: s.l2.x, r: s.l2.r },
  ];
  // the aperture stop is the opening that limits the axial cone: the smallest r / (height of a unit-slope ray)
  const lim = aps.map((p) => ({ ...p, k: p.r / Math.max(1e-9, Math.abs(rayHeight(s, 0, 1, p.x))) }));
  const stop = lim.reduce((b, p) => (p.k < b.k ? p : b));
  const uM = stop.k;
  const lenses = [s.l1, s.l2];
  const front = lenses.filter((L) => L.x < stop.x - 1e-9).sort((p, q) => q.x - p.x);
  const rear = lenses.filter((L) => L.x > stop.x + 1e-9).sort((p, q) => p.x - q.x);
  const edge = { x: stop.x, h: stop.r };
  const epSteps = chain(edge, front, -1), xpSteps = chain(edge, rear, 1);
  const last = (st: PbStep[]) => (st.length ? st[st.length - 1].I : edge);
  const epI = last(epSteps), xpI = last(xpSteps);
  const ep = { x: epI.x, r: Math.abs(epI.h), inf: Math.abs(epI.x) >= BIG / 2 };
  const xp = { x: xpI.x, r: Math.abs(xpI.h), inf: Math.abs(xpI.x) >= BIG / 2 };
  // the off-axis beam: height at each aperture is A + B·u for a ray from (xo, ho) with slope u
  const AB = aps.map((p) => { const A = rayHeight(s, s.ho, 0, p.x); return { ...p, A, B: rayHeight(s, s.ho, 1, p.x) - A }; });
  const st = AB.find((p) => p.id === stop.id)!;
  const uC = -st.A / st.B;
  const nom = [(-st.r - st.A) / st.B, (st.r - st.A) / st.B].sort((p, q) => p - q);
  let lo = -Infinity, hi = Infinity, clipBy: ApId | null = null;
  for (const p of AB) {
    const [a, b] = [(-p.r - p.A) / p.B, (p.r - p.A) / p.B].sort((x, y) => x - y);
    if (a > lo + 1e-12) { lo = a; if (p.id !== stop.id && a > nom[0] + 1e-9) clipBy = p.id; }
    if (b < hi - 1e-12) { hi = b; if (p.id !== stop.id && b < nom[1] - 1e-9) clipBy = p.id; }
  }
  const vignetting = Math.max(0, Math.min(1, 1 - Math.max(0, hi - lo) / (nom[1] - nom[0])));
  // the image of the object
  const ax = rayPath(s, 0, 1, s.l2.x);
  const yL = ax.pts[2].h, uL = ax.uOut;
  const xImg = Math.abs(uL) < 1e-9 ? Infinity : s.l2.x - yL / uL;
  const imgReal = isFinite(xImg) && xImg > s.l2.x;
  const hImg = isFinite(xImg) ? rayHeight(s, s.ho, uC, xImg) : NaN;
  const uMOut = rayPath(s, 0, uM, s.l2.x).uOut;
  const uCOut = rayPath(s, s.ho, uC, s.l2.x).uOut;
  return {
    stop: { id: stop.id, x: stop.x, r: stop.r }, limits: lim, uM, uMOut, uC, uCOut, ep, xp, epSteps, xpSteps,
    beam: { lo, hi, nom }, vignetting, clipBy, xImg, imgReal, hImg, mag: hImg / s.ho, pupilMag: xp.r / ep.r,
  };
}

/* ---------------------------------------------------------------- drawing ---------------------------------------------------------------- */

export const W = 640, H = 300, XMIN = -100, XMAX = 110, Y0 = 146, SX = (W - 20) / (XMAX - XMIN), SY = 6.2;
export const X = (x: number) => 10 + (x - XMIN) * SX;
export const Y = (y: number) => Y0 - y * SY;
export const PB_X_RANGE = [XMIN, XMAX] as const;
export const toMmX = (px: number) => XMIN + (px - 10) / SX;
type Seg = { pts: Pt[]; cls: string; t0: number; t1: number };

/** Truncate a polyline (in screen units) to the fraction p of its length. */
function partial(pts: [number, number][], p: number): [number, number][] {
  if (p >= 1) return pts;
  const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
  let left = p * lens.reduce((a, b) => a + b, 0);
  const out: [number, number][] = [pts[0]];
  for (let i = 0; i < lens.length; i++) {
    if (left >= lens[i]) { out.push(pts[i + 1]); left -= lens[i]; continue; }
    const f = lens[i] ? left / lens[i] : 0;
    out.push([pts[i][0] + f * (pts[i + 1][0] - pts[i][0]), pts[i][1] + f * (pts[i + 1][1] - pts[i][1])]);
    break;
  }
  return out;
}
const clampX = (x: number) => Math.max(XMIN - 40, Math.min(XMAX + 40, x));

/** The two construction rays of one imaging step: parallel to the axis, and through the lens center. */
function constructionSegs(st: PbStep, t0: number, t1: number, cls: string): Seg[] {
  const { lens: L, dir, P, I } = st;
  const out: Seg[] = [];
  const pOnIn = dir * (L.x - P.x) > 0; // the point lies on the incoming side (a real object for this lens)
  const half = (t0 + t1) / 2;
  const rays: { q: number; slope: number }[] = [
    { q: P.h, slope: -P.h / L.f }, // parallel in → through the focal point
    { q: 0, slope: Math.abs(L.x - P.x) > 1e-9 ? (0 - P.h) / Math.abs(L.x - P.x) : 0 }, // through the center → undeviated
  ];
  rays.forEach(({ q, slope }, k) => {
    const Q = { x: L.x, h: q };
    out.push({ pts: [P, Q], cls: `${cls} ${pOnIn ? '' : 'virt'}`, t0: t0 + k * 0.08, t1: half });
    const K = st.real ? Math.abs(I.x - L.x) + 14 : 38;
    out.push({ pts: [Q, { x: L.x + dir * K, h: q + slope * K }], cls, t0: half, t1: t1 - 0.25 });
    if (!st.real && !st.inf) out.push({ pts: [Q, { x: clampX(I.x), h: q + slope * dir * (clampX(I.x) - L.x) }], cls: `${cls} virt`, t0: t1 - 0.3, t1 });
  });
  return out;
}

const PHASES = [
  { id: 'stop', label: '1 · the stop' },
  { id: 'ep', label: '2 · entrance pupil' },
  { id: 'xp', label: '3 · exit pupil' },
  { id: 'marginal', label: '4 · marginal ray' },
  { id: 'chief', label: '5 · chief ray' },
] as const;
type PhaseId = typeof PHASES[number]['id'];
const T_PH: Record<PhaseId, [number, number]> = { stop: [0, 1], ep: [1, 3.6], xp: [3.6, 6.2], marginal: [6.2, 7.8], chief: [7.8, 9.6] };
const T_END = 9.6;

type DragId = 'obj' | 'l1' | 'l2' | 'l1r' | 'l2r' | 'stop' | 'stopr';

export function PupilBuilder({ initial, hidePresets = false }: { initial?: PbScene; hidePresets?: boolean } = {}) {
  const [s, setS] = useState<PbScene>(initial ?? PB_DEFAULT);
  const [preset, setPreset] = useState(initial ? '' : 'between');
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [construct, setConstruct] = useState(true);
  const [drag, setDrag] = useState<DragId | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const sol = useMemo(() => solvePupils(s), [s]);

  useAnimation(playing, 1, (dt) => setT((v) => { const n = v + dt; if (n >= T_END) { setPlaying(false); return T_END; } return n; }));

  const phase: PhaseId = (PHASES.find((p) => t < T_PH[p.id][1])?.id ?? 'chief');
  const done = t >= T_END;
  const prog = (t0: number, t1: number) => Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));

  /* --- dragging ---------------------------------------------------------------------------------- */
  const toMm = (e: RPointerEvent) => {
    const el = svg.current!; const pt = el.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(el.getScreenCTM()!.inverse());
    return { x: XMIN + (p.x - 10) / SX, y: (Y0 - p.y) / SY };
  };
  const start = (id: DragId) => (e: RPointerEvent) => {
    e.stopPropagation(); svg.current?.setPointerCapture(e.pointerId); setDrag(id); setPlaying(false); setT(T_END); setPreset('');
  };
  const move = (e: RPointerEvent) => {
    if (!drag) return;
    const { x, y } = toMm(e);
    const c = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    setS((q) => {
      const r = Math.round(x * 2) / 2;
      switch (drag) {
        case 'obj': return { ...q, xo: c(r, XMIN + 4, Math.min(q.l1.x, q.xs) - 6), ho: c(Math.round(y * 2) / 2, 2, 24) };
        case 'l1': return { ...q, l1: { ...q.l1, x: c(r, q.xo + 6, q.l2.x - 6) } };
        case 'l2': return { ...q, l2: { ...q.l2, x: c(r, q.l1.x + 6, XMAX - 10) } };
        case 'l1r': return { ...q, l1: { ...q.l1, r: c(Math.round(Math.abs(y) * 2) / 2, 2, 26) } };
        case 'l2r': return { ...q, l2: { ...q.l2, r: c(Math.round(Math.abs(y) * 2) / 2, 2, 26) } };
        case 'stop': return { ...q, xs: c(r, q.xo + 4, XMAX - 6) };
        case 'stopr': return { ...q, a: c(Math.round(Math.abs(y) * 2) / 2, 1, 24) };
      }
    });
  };
  const end = () => setDrag(null);
  const replay = () => { setT(0); setPlaying(true); };
  const jump = (id: PhaseId) => { setPlaying(false); setT(T_PH[id][1] - 0.001); };
  const choose = (k: string) => { setPreset(k); setS(PB_PRESETS[k].scene); setT(0); setPlaying(true); };
  const setLens = (k: 'l1' | 'l2', p: Partial<PbLens>) => { setS((q) => ({ ...q, [k]: { ...q[k], ...p } })); setT(T_END); setPlaying(false); setPreset(''); };

  /* --- what to draw ------------------------------------------------------------------------------ */
  const segs: Seg[] = [];
  const stepsIn = (steps: PbStep[], [t0, t1]: [number, number], cls: string) => {
    const n = Math.max(1, steps.length), dt = (t1 - t0 - 0.6) / n;
    steps.forEach((st, i) => segs.push(...constructionSegs(st, t0 + i * dt, t0 + (i + 1) * dt, cls)));
  };
  if (construct || !done) { stepsIn(sol.epSteps, T_PH.ep, 'pb-c-ep'); stepsIn(sol.xpSteps, T_PH.xp, 'pb-c-xp'); }
  const xEnd = sol.imgReal && sol.xImg < XMAX + 30 ? sol.xImg + 6 : XMAX + 30;
  const mUp = rayPath(s, 0, sol.uM, xEnd), mDn = rayPath(s, 0, -sol.uM, xEnd);
  const cRay = rayPath(s, s.ho, sol.uC, xEnd);
  const bLo = rayPath(s, s.ho, sol.beam.lo, xEnd), bHi = rayPath(s, s.ho, sol.beam.hi, xEnd);
  const [tm0, tm1] = T_PH.marginal, [tc0, tc1] = T_PH.chief;
  segs.push({ pts: mUp.pts, cls: 'pb-mr', t0: tm0, t1: tm1 - 0.3 }, { pts: mDn.pts, cls: 'pb-mr', t0: tm0, t1: tm1 - 0.3 });
  segs.push({ pts: cRay.pts, cls: 'pb-cr', t0: tc0, t1: tc1 - 0.3 });
  // dashed extensions: incoming rays toward the entrance pupil, outgoing rays back to the exit pupil
  const ext = (r: ReturnType<typeof rayPath>, cls: string, t0: number) => {
    const first = r.pts[1], lastL = r.pts[2];
    if (!sol.ep.inf && sol.ep.x > first.x + 0.5) segs.push({ pts: [first, { x: clampX(sol.ep.x), h: first.h + r.uIn * (clampX(sol.ep.x) - first.x) }], cls: `${cls} virt`, t0, t1: t0 + 0.6 });
    if (!sol.xp.inf && sol.xp.x < lastL.x - 0.5) segs.push({ pts: [lastL, { x: clampX(sol.xp.x), h: lastL.h + r.uOut * (clampX(sol.xp.x) - lastL.x) }], cls: `${cls} virt`, t0: t0 + 0.3, t1: t0 + 0.9 });
  };
  ext(mUp, 'pb-mr', tm1 - 0.6);
  ext(cRay, 'pb-cr', tc1 - 0.6);

  const pPts = (p: Pt[]) => p.map((q) => [X(q.x), Y(q.h)] as [number, number]);
  const fill = (a: Pt[], b: Pt[]) => [...pPts(a), ...pPts(b).reverse()].map((q) => q.join(',')).join(' ');
  const pulse = (t0: number) => { const u = (t - t0) / 0.9; return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; };

  const pupilBar = (x: number, r: number, inf: boolean, cls: string, label: string, p: number, glow: number, dy: number) => {
    if (p <= 0) return null;
    if (inf) return <text x={x > 0 ? W - 14 : 14} y={24} textAnchor={x > 0 ? 'end' : 'start'} className={`pb-t ${cls}-t`}>{label} at infinity {x > 0 ? '→' : '←'}</text>;
    if (x < XMIN - 2 || x > XMAX + 2) return <text x={x > XMAX ? W - 14 : 14} y={x > XMAX ? 24 : 38} textAnchor={x > XMAX ? 'end' : 'start'} className={`pb-t ${cls}-t`}>{x > XMAX ? '' : '← '}{label} at x = {fmt(x)} mm (off the drawing){x > XMAX ? ' →' : ''}</text>;
    const hh = r * SY * p;
    return <g className={cls}>
      {glow > 0 && <rect x={X(x) - 6} y={Y0 - hh - 4} width={12} height={2 * hh + 8} rx={6} className="pb-glow" opacity={glow} />}
      <line x1={X(x)} x2={X(x)} y1={Y0 - hh} y2={Y0 + hh} />
      <line x1={X(x)} x2={X(x)} y1={Y0 + hh} y2={Y0 + r * SY + dy - 9} className="pb-lead" />
      <text x={X(x)} y={Y0 + r * SY + dy} textAnchor="middle" className={`pb-t ${cls}-t`}>{label}</text>
    </g>;
  };

  const lensG = (L: PbLens, id: 'l1' | 'l2', name: string, isStop: boolean) => {
    const top = Y(L.r), bot = Y(-L.r), cx = X(L.x), neg = L.f < 0;
    const head = (y: number, up: boolean) => {
      const s2 = up !== neg ? -1 : 1;
      return <path d={`M${cx - 4},${y - 4 * s2} L${cx},${y} L${cx + 4},${y - 4 * s2}`} className="pb-lens-l" />;
    };
    return <g className={`pb-lens ${isStop ? 'is-stop' : ''}`}>
      <ellipse cx={cx} cy={Y0} rx={5} ry={L.r * SY} className="pb-lens-f" />
      <line x1={cx} x2={cx} y1={top} y2={bot} className="pb-lens-l" />
      {head(top, true)}{head(bot, false)}
      <line x1={cx} x2={cx} y1={top} y2={bot} className="pb-hit" onPointerDown={start(id)} style={{ cursor: 'ew-resize' }} />
      <circle cx={cx} cy={top} r={5} className="pb-handle" onPointerDown={start(`${id}r` as DragId)} style={{ cursor: 'ns-resize' }} />
      <text x={cx} y={top - 9} textAnchor="middle" className="pb-t pb-lname">{name}</text>
    </g>;
  };

  const stopIsIris = sol.stop.id === 'stop';
  const stopPulse = pulse(T_PH.stop[0]);
  const epP = prog(T_PH.ep[1] - 0.6, T_PH.ep[1]), xpP = prog(T_PH.xp[1] - 0.6, T_PH.xp[1]);
  const stopName = stopIsIris ? 'the iris' : sol.stop.id === 'l1' ? 'the rim of lens L1' : 'the rim of lens L2';

  const caption: Record<PhaseId, ReactNode> = {
    stop: <>The <T id="aperture-stop">aperture stop</T> is the opening that limits the cone of light from the axial object point. Here it is <b>{stopName}</b>{stopIsIris ? '' : ': the iris is larger than the beam this rim lets through, so the rim limits the light'}. Drag the round handles to change the openings and watch which one wins.</>,
    ep: sol.epSteps.length
      ? <>Looking into the system from the object, you do not see the stop itself but its image formed by the lens{sol.epSteps.length > 1 ? 'es' : ''} in front of it: the <T id="entrance-pupil">entrance pupil</T>. Two rays leave the edge of the stop: one parallel to the axis, which the lens bends through its focal point, and one through the lens center, which goes straight. Where they{sol.epSteps.some((q) => !q.real) ? <>, or their <b>dashed</b> backward extensions,</> : ''} cross is the image of the stop edge. Here it is {sol.ep.inf ? <b>at infinity</b> : <><b>{sol.epSteps[sol.epSteps.length - 1].real ? 'real' : 'virtual'}</b>, at x = {fmt(sol.ep.x)} mm, Ø {fmt(2 * sol.ep.r)} mm</>} ({fmt(sol.ep.r / sol.stop.r)}× the stop).</>
      : <>Nothing refracts in front of the stop, so the <T id="entrance-pupil">entrance pupil</T> is the stop itself: Ø {fmt(2 * sol.stop.r)} mm at x = {fmt(sol.stop.x)} mm.</>,
    xp: sol.xpSteps.length
      ? <>From the image side, the stop is seen through the lens{sol.xpSteps.length > 1 ? 'es' : ''} behind it: that image is the <T id="exit-pupil">exit pupil</T>, where the wavefront and its aberrations are defined. Same two rays, now traveling to the right. Exit pupil: {sol.xp.inf ? <b>at infinity</b> : <><b>{sol.xpSteps[sol.xpSteps.length - 1].real ? 'real' : 'virtual'}</b>, at x = {fmt(sol.xp.x)} mm, Ø {fmt(2 * sol.xp.r)} mm</>}.</>
      : <>Nothing refracts behind the stop, so the <T id="exit-pupil">exit pupil</T> is the stop itself.</>,
    marginal: <>The <T id="marginal-ray">marginal ray</T> leaves the axial object point aimed at the <b>edge of the entrance pupil</b>. Inside, it really grazes the edge of the stop, and it leaves as if it came from the <b>edge of the exit pupil</b> (dashed extensions). Its angles give the object-side NA ≈ {fmt(sol.uM)} and the image-side NA′ ≈ {fmt(Math.abs(sol.uMOut))}.</>,
    chief: <>The <T id="chief-ray">chief ray</T> leaves the top of the object aimed at the <b>center of the entrance pupil</b>, crosses the axis at the stop, and leaves as if from the <b>center of the exit pupil</b>. The shaded band is the whole beam from that point{sol.vignetting > 0.005 ? <>: the rim of {sol.clipBy === 'l1' ? 'L1' : 'L2'} cuts off <b>{fmt(100 * sol.vignetting)}%</b> of it (<T id="vignetting">vignetting</T>)</> : ': nothing clips it, so there is no vignetting'}. Chief-ray angle: {fmt((Math.atan(sol.uC) * 180) / Math.PI)}° in object space{Math.abs(sol.uC) < 1e-3 ? ' (object-side telecentric)' : ''}, {fmt((Math.atan(sol.uCOut) * 180) / Math.PI)}° in image space{Math.abs(sol.uCOut) < 1e-3 ? ' (image-side telecentric)' : ''}.</>,
  };

  const eye = (x: number, right: boolean, op: number) => op > 0 && <g transform={`translate(${x} ${Y0}) scale(${right ? 1 : -1} 1)`} opacity={op} className="pb-eye">
    <path d="M-9,0 Q0,-8 9,0 Q0,8 -9,0 Z" /><circle cx={3} cy={0} r={2.6} />
  </g>;
  const epEye = phase === 'ep' && !done ? Math.min(1, prog(T_PH.ep[0], T_PH.ep[0] + 0.4)) : 0;
  const xpEye = phase === 'xp' && !done ? Math.min(1, prog(T_PH.xp[0], T_PH.xp[0] + 0.4)) : 0;
  const shown = (seg: Seg) => prog(seg.t0, seg.t1);

  return (
    <div className="demo pb">
      <div className="row tight pb-bar">
        <button className="btn primary" onClick={replay}>{done ? '↺ Replay construction' : playing ? '… constructing' : '▶ Play construction'}</button>
        {!done && playing && <button className="btn" onClick={() => { setPlaying(false); setT(T_END); }}>Skip</button>}
        <Toggle label="Keep construction rays" value={construct} onChange={setConstruct} />
      </div>
      {!hidePresets && <div className="row tight">
        <Segmented small value={preset} onChange={choose} options={Object.entries(PB_PRESETS).map(([k, v]) => ({ value: k, label: v.label }))} />
      </div>}
      <figure className="fig pb-fig">
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Two-lens system with an iris: construction of the entrance and exit pupils, with the marginal and chief rays"
          onPointerMove={move} onPointerUp={end} onPointerCancel={end} className={drag ? 'dragging' : ''}>
          <defs><clipPath id="pb-clip"><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          <g clipPath="url(#pb-clip)">
            <line x1={0} x2={W} y1={Y0} y2={Y0} className="axis" />
            {/* beams */}
            {prog(tc0, tc1) > 0 && sol.beam.hi > sol.beam.lo && <polygon points={fill(bHi.pts, bLo.pts)} className="pb-beam-c" opacity={0.25 * prog(tc0, tc1)} />}
            {prog(tm0, tm1) > 0 && <polygon points={fill(mUp.pts, mDn.pts)} className="pb-beam-m" opacity={0.22 * prog(tm0, tm1)} />}
            {/* lenses and stop */}
            {lensG(s.l1, 'l1', 'L1', sol.stop.id === 'l1')}
            {lensG(s.l2, 'l2', 'L2', sol.stop.id === 'l2')}
            <g className={`pb-stop ${stopIsIris ? 'is-stop' : 'idle'}`}>
              {stopPulse > 0 && stopIsIris && <circle cx={X(s.xs)} cy={Y(s.a)} r={6 + 10 * stopPulse} className="pb-ring" opacity={1 - stopPulse * 0.6} />}
              <line x1={X(s.xs)} x2={X(s.xs)} y1={Y(s.a)} y2={Y(s.a + 9)} /><line x1={X(s.xs)} x2={X(s.xs)} y1={Y(-s.a)} y2={Y(-s.a - 9)} />
              <line x1={X(s.xs)} x2={X(s.xs)} y1={Y(s.a + 9)} y2={Y(-s.a - 9)} className="pb-hit" onPointerDown={start('stop')} style={{ cursor: 'ew-resize' }} />
              <rect x={X(s.xs) - 4.5} y={Y(s.a) - 4.5} width={9} height={9} transform={`rotate(45 ${X(s.xs)} ${Y(s.a)})`} className="pb-handle" onPointerDown={start('stopr')} style={{ cursor: 'ns-resize' }} />
              <text x={X(s.xs)} y={Y(s.a + 9) - 5} textAnchor="middle" className="pb-t">iris</text>
            </g>
            {!stopIsIris && stopPulse > 0 && <circle cx={X(sol.stop.x)} cy={Y(sol.stop.r)} r={6 + 10 * stopPulse} className="pb-ring" opacity={1 - stopPulse * 0.6} />}
            {/* construction rays and intermediate images */}
            {segs.filter((q) => q.cls.startsWith('pb-c')).map((q, i) => { const p = shown(q); return p > 0 && <polyline key={`c${i}`} points={partial(pPts(q.pts), p).map((z) => z.join(',')).join(' ')} className={q.cls} />; })}
            {[...(construct || !done ? sol.epSteps.slice(0, -1) : []), ...(construct || !done ? sol.xpSteps.slice(0, -1) : [])].map((st, i) => Math.abs(st.I.x) < XMAX + 30 && <circle key={`im${i}`} cx={X(st.I.x)} cy={Y(st.I.h)} r={2.5} className="pb-mid" />)}
            {/* pupils */}
            {pupilBar(sol.ep.x, sol.ep.r, sol.ep.inf, 'pb-ep', 'entrance pupil', epP, phase === 'ep' && !done ? pulse(T_PH.ep[1] - 0.5) : 0, 14)}
            {pupilBar(sol.xp.x, sol.xp.r, sol.xp.inf, 'pb-xp', 'exit pupil', xpP, phase === 'xp' && !done ? pulse(T_PH.xp[1] - 0.5) : 0, 30)}
            {/* rays */}
            {segs.filter((q) => !q.cls.startsWith('pb-c')).map((q, i) => { const p = shown(q); return p > 0 && <polyline key={`r${i}`} points={partial(pPts(q.pts), p).map((z) => z.join(',')).join(' ')} className={q.cls} />; })}
            {/* object and image */}
            <g className="pb-obj">
              <line x1={X(s.xo)} x2={X(s.xo)} y1={Y0} y2={Y(s.ho)} />
              <path d={`M${X(s.xo) - 4},${Y(s.ho) + 6} L${X(s.xo)},${Y(s.ho)} L${X(s.xo) + 4},${Y(s.ho) + 6}`} />
              <circle cx={X(s.xo)} cy={Y(s.ho)} r={6} className="pb-handle" onPointerDown={start('obj')} style={{ cursor: 'move' }} />
              <text x={X(s.xo)} y={Y0 + 14} textAnchor="middle" className="pb-t">object</text>
            </g>
            {sol.imgReal && sol.xImg < XMAX && prog(tc0, tc1) >= 0.95 && <g className="pb-img">
              <line x1={X(sol.xImg)} x2={X(sol.xImg)} y1={Y0} y2={Y(sol.hImg)} />
              <text x={X(sol.xImg)} y={sol.hImg < 0 ? Y(sol.hImg) + 12 : Y0 + 14} textAnchor="middle" className="pb-t">image</text>
            </g>}
            {eye(16, true, epEye)}
            {eye(W - 16, false, xpEye)}
          </g>
        </svg>
        <figcaption className="pb-cap">{caption[done ? 'chief' : phase]}</figcaption>
      </figure>
      <div className="pb-steps" role="tablist" aria-label="Construction steps">
        {PHASES.map((p) => <button key={p.id} role="tab" aria-selected={!done && phase === p.id} className={`chip ${(!done && phase === p.id) ? 'on' : ''} ${t >= T_PH[p.id][1] ? 'past' : ''}`} onClick={() => jump(p.id)}>{p.label}</button>)}
      </div>
      {done && <div className="pb-allcap small">{PHASES.slice(0, 4).map((p) => <p key={p.id}>{caption[p.id]}</p>)}</div>}
      <div className="cols cols-2">
        <Slider label="L1 focal length (negative: diverging)" value={s.l1.f} min={-80} max={120} unit="mm" onChange={(v) => setLens('l1', { f: Math.abs(v) < 12 ? (v < 0 ? -12 : 12) : v })} />
        <Slider label="L2 focal length (negative: diverging)" value={s.l2.f} min={-80} max={120} unit="mm" onChange={(v) => setLens('l2', { f: Math.abs(v) < 12 ? (v < 0 ? -12 : 12) : v })} />
      </div>
      <table className="calc-table pb-table">
        <thead><tr><th></th><th>Position x</th><th>Diameter</th><th>What it is</th></tr></thead>
        <tbody>
          <tr className={sol.stop.id === 'stop' ? 'pb-row-stop' : ''}><td>Iris</td><td>{fmt(s.xs)} mm</td><td>{fmt(2 * s.a)} mm</td><td>{stopIsIris ? <b>the aperture stop</b> : 'larger than the beam: not the stop'}</td></tr>
          <tr className={sol.stop.id === 'l1' ? 'pb-row-stop' : ''}><td>L1 rim</td><td>{fmt(s.l1.x)} mm</td><td>{fmt(2 * s.l1.r)} mm</td><td>{sol.stop.id === 'l1' ? <b>the aperture stop</b> : sol.clipBy === 'l1' && sol.vignetting > 0.005 ? 'vignettes the off-axis beam' : 'does not limit the beams'}</td></tr>
          <tr className={sol.stop.id === 'l2' ? 'pb-row-stop' : ''}><td>L2 rim</td><td>{fmt(s.l2.x)} mm</td><td>{fmt(2 * s.l2.r)} mm</td><td>{sol.stop.id === 'l2' ? <b>the aperture stop</b> : sol.clipBy === 'l2' && sol.vignetting > 0.005 ? 'vignettes the off-axis beam' : 'does not limit the beams'}</td></tr>
          <tr className="pb-row-ep"><td>Entrance pupil</td><td>{sol.ep.inf ? '∞' : `${fmt(sol.ep.x)} mm`}</td><td>{sol.ep.inf ? '—' : `${fmt(2 * sol.ep.r)} mm`}</td><td>stop seen from the object</td></tr>
          <tr className="pb-row-xp"><td>Exit pupil</td><td>{sol.xp.inf ? '∞' : `${fmt(sol.xp.x)} mm`}</td><td>{sol.xp.inf ? '—' : `${fmt(2 * sol.xp.r)} mm`}</td><td>stop seen from the image</td></tr>
          <tr><td>Image</td><td>{sol.imgReal ? `${fmt(sol.xImg)} mm` : 'virtual or at infinity'}</td><td>{sol.imgReal ? `m = ${fmt(sol.mag)}` : '—'}</td><td>pupil magnification m<sub>p</sub> = D<sub>XP</sub>/D<sub>EP</sub> = {sol.ep.inf || sol.xp.inf ? '—' : fmt(sol.pupilMag)}</td></tr>
        </tbody>
      </table>
      <p className="note">Drag the object tip, either lens, or the iris sideways; drag the round and diamond handles up and down to resize the lens rims and the iris. Paraxial thin lenses, so the construction is exact; heights are drawn {fmt(SY / SX)}× larger than lengths. <Kind k="exact" /></p>
    </div>
  );
}
