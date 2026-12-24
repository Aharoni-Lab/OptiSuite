/**
 * Figures, animations and interactive labs for the lens-types chapter: spherical aberration of a
 * spherical singlet, the conic family, an exact aspheric-singlet ray-trace lab with a best-k search,
 * a cylindrical-lens beam-footprint lab, anamorphic beam shaping, and a gallery of other lens types.
 * All ray traces are exact (meridional, from lensTypes.ts); drawings that are schematic say so.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Segmented, Slider } from '../ui/controls';
import { T } from './kit';
import { LinePlot } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import {
  N_BK7, ballLens, conicName, cylFootprint, findBestK, focusMetrics, planoConvex, sag, singletRms, splitPair, traceBundle, traceSystem,
  type Surface,
} from './lensTypes';

/* ------------------------------------------------------------------ animation helpers */

/** True when the user asked the system for reduced motion. */
export function useReducedMotion(): boolean {
  const q = '(prefers-reduced-motion: reduce)';
  const [r, setR] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = typeof window !== 'undefined' ? window.matchMedia?.(q) : undefined;
    if (!m) return;
    const h = () => setR(m.matches);
    m.addEventListener?.('change', h);
    return () => m.removeEventListener?.('change', h);
  }, []);
  return r;
}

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

/** Phase in [0, 1) that cycles every `period` seconds while `running`; it holds its value when paused. */
function useLoop(running: boolean, period: number): [number, (p: number) => void] {
  const [phase, setPhase] = useState(0);
  const ph = useRef(0);
  useEffect(() => {
    if (!running) return;
    let last = performance.now(), f = 0;
    const tick = (t: number) => {
      ph.current = (ph.current + (t - last) / 1000 / period) % 1;
      last = t; setPhase(ph.current);
      f = requestAnimationFrame(tick);
    };
    f = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(f);
  }, [running, period]);
  return [phase, (p: number) => { ph.current = p; setPhase(p); }];
}

function PlayButton({ playing, onToggle, reduce }: { playing: boolean; onToggle: () => void; reduce: boolean }) {
  return (
    <button className="btn" onClick={onToggle} title={reduce ? 'Your system asks for reduced motion; press to play anyway' : undefined}>
      {playing ? '❚❚ Pause' : '▶ Play'}
    </button>
  );
}

/** Polyline cut after arc length s (for rays that grow as the animation runs). */
function truncate(pts: [number, number][], s: number): [number, number][] {
  const out: [number, number][] = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0);
    if (acc + L >= s) { const u = L > 0 ? (s - acc) / L : 0; out.push([x0 + u * (x1 - x0), y0 + u * (y1 - y0)]); return out; }
    out.push(pts[i]); acc += L;
  }
  return out;
}
const polyLen = (pts: [number, number][]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
const toStr = (pts: [number, number][]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/* ------------------------------------------------------------------ drawing helpers */

function Fig({ children, caption, w, h, label, scale = 'Schematic, not to scale.', wide = false }: { children: ReactNode; caption: ReactNode; w: number; h: number; label: string; scale?: string; wide?: boolean }) {
  return (
    <figure className={`lt-fig ${wide ? 'lt-wide' : ''}`}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>{children}</svg>
      <figcaption>{caption} <span className="lt-kind">{scale}</span></figcaption>
    </figure>
  );
}

/** World (z, y in mm) to SVG pixels, isotropic. */
const mkMap = (z0: number, x0: number, yc: number, s: number) => ({ X: (z: number) => x0 + (z - z0) * s, Y: (y: number) => yc - y * s, s });
type Map2 = ReturnType<typeof mkMap>;

/** Closed outline of a singlet bounded by two surfaces, out to semi-diameter `semi`. */
function lensOutline(s1: Surface, s2: Surface, semi: number, M: Map2): string {
  const N = 48, pts: [number, number][] = [];
  const prof = (s: Surface, r: number) => { const v = sag(r, s.c, s.k, s.a4, s.a6); return s.z + (isFinite(v) ? v : 0); };
  for (let i = 0; i <= N; i++) { const r = -semi + (2 * semi * i) / N; pts.push([M.X(prof(s1, r)), M.Y(r)]); }
  for (let i = N; i >= 0; i--) { const r = -semi + (2 * semi * i) / N; pts.push([M.X(prof(s2, r)), M.Y(r)]); }
  return 'M' + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L') + ' Z';
}

/** Trace one collimated ray and extend it to z = zEnd; returns screen points. */
function rayPts(lens: Surface[], h: number, zEnd: number, M: Map2, angleDeg = 0, zStart = -10): [number, number][] | null {
  const a = (angleDeg * Math.PI) / 180;
  const y0 = h - (lens[0].z - zStart) * Math.tan(a);
  const tr = traceSystem(lens, { z: zStart, y: y0, dz: Math.cos(a), dy: Math.sin(a) });
  if (!tr.ray) return null;
  const r = tr.ray, end: [number, number] = [zEnd, r.y + ((zEnd - r.z) * r.dy) / r.dz];
  return [...tr.pts, end].map(([z, y]) => [M.X(z), M.Y(y)]);
}

/** Blue (center of the pupil) to red (edge) along normalized pupil height. */
const pupilColor = (u: number) => `hsl(${Math.round(215 - 205 * Math.min(1, Math.abs(u)))} 72% 50%)`;

/* ------------------------------------------------------------------ 1. spherical aberration animation */

export function SphericalAberrationAnim() {
  const reduce = useReducedMotion();
  const [aspheric, setAspheric] = useState<'sphere' | 'asphere'>('sphere');
  const [playing, setPlaying] = useState(!reduce);
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [phase] = useLoop(playing && inView, 4.6);
  const t = 8, semi = 15;
  const bestK = useMemo(() => findBestK({ t }, semi, -3, 1).k, []);
  const lens = useMemo(() => planoConvex({ t, k: aspheric === 'asphere' ? bestK : 0 }), [aspheric, bestK]);
  const M = mkMap(-12, 8, 112, 5.9);
  const zEnd = 66;
  const heights = Array.from({ length: 11 }, (_, i) => -semi + (2 * semi * i) / 10);
  const rays = heights.map((h) => ({ h, pts: rayPts(lens, h, zEnd, M, 0, -12) }));
  const m = useMemo(() => focusMetrics(traceBundle(lens, semi, 40)), [lens]);
  const Lmax = Math.max(...rays.map((r) => (r.pts ? polyLen(r.pts) : 0)));
  const prog = playing ? Math.min(1, phase / 0.72) : phase === 0 ? 1 : Math.min(1, phase / 0.72);
  const sphere = aspheric === 'sphere';
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <PlayButton playing={playing} reduce={reduce} onToggle={() => setPlaying(!playing)} />
        <Segmented value={aspheric} onChange={setAspheric} options={[
          { value: 'sphere', label: 'spherical surface (k = 0)' },
          { value: 'asphere', label: `aspheric surface (k = ${fmt(bestK, 3)})` },
        ]} />
      </div>
      <Fig w={480} h={236} label="Collimated rays through a plano-convex lens; with a spherical surface the edge rays cross the axis before the central rays" scale="Exact ray trace, to scale (N-BK7, f = 50 mm, 30 mm beam, f/1.7)." caption={sphere
        ? <>A spherical surface bends the <b style={{ color: pupilColor(1) }}>edge rays</b> too strongly: they cross the axis {fmt(m.paraxial - m.marginal, 2)} mm before the <b style={{ color: pupilColor(0) }}>central (paraxial) rays</b>. No single plane is sharp; the best one, between the two, still has an RMS spot of {fmt(m.rms * 1000, 3)} µm. This is <b>spherical aberration</b>.</>
        : <>The same lens with its first surface made a slightly prolate ellipsoid (k ≈ {fmt(bestK, 2)}): the edge is flatter than the sphere, so the edge rays are bent less and every ray meets the axis at the same point (RMS spot {m.rms * 1000 < 0.01 ? '< 0.01' : fmt(m.rms * 1000, 2)} µm, below the diffraction limit).</>}>
        <line x1={M.X(-12)} y1={M.Y(0)} x2={M.X(zEnd)} y2={M.Y(0)} className="lt-axis" />
        <path d={lensOutline(lens[0], lens[1], 16.5, M)} className="lt-glass" />
        {rays.map(({ h, pts }, i) => pts && (
          <g key={i}>
            <polyline points={toStr(truncate(pts, prog * Lmax))} className="lt-ray" style={{ stroke: pupilColor(h / semi) }} />
            {prog < 1 && (() => { const tp = truncate(pts, prog * Lmax), p = tp[tp.length - 1]; return <circle cx={p[0]} cy={p[1]} r={1.8} style={{ fill: pupilColor(h / semi) }} />; })()}
          </g>
        ))}
        {prog >= 1 && <g>
          {sphere ? <>
            <line x1={M.X(m.marginal)} y1={M.Y(0) + 4} x2={M.X(m.marginal)} y2={M.Y(-17)} className="lt-mark" />
            <line x1={M.X(m.paraxial)} y1={M.Y(0) + 4} x2={M.X(m.paraxial)} y2={M.Y(-17)} className="lt-mark" />
            <text x={M.X(m.marginal) - 3} y={M.Y(-19)} textAnchor="end" className="lt-tiny">marginal focus</text>
            <text x={M.X(m.paraxial) + 3} y={M.Y(-19)} className="lt-tiny">paraxial focus</text>
            <text x={(M.X(m.marginal) + M.X(m.paraxial)) / 2} y={M.Y(-14)} textAnchor="middle" className="lt-tiny">LSA</text>
          </> : <>
            <circle cx={M.X(m.z)} cy={M.Y(0)} r={2.5} className="lt-dot" />
            <text x={M.X(m.z)} y={M.Y(-19)} textAnchor="middle" className="lt-tiny">one sharp focus</text>
          </>}
        </g>}
        <text x={M.X(-11)} y={232} className="lt-tiny">collimated beam (object at infinity)</text>
      </Fig>
    </div>
  );
}

/* ------------------------------------------------------------------ 2. conic family */

export function ConicFamilyFig() {
  const R = 10, c = 1 / R;
  const fam = [
    { k: 1, name: 'oblate ellipsoid, k > 0', col: '#7b5cc4' },
    { k: 0, name: 'sphere, k = 0', col: 'var(--fg)' },
    { k: -0.5, name: 'prolate ellipsoid, −1 < k < 0', col: '#1a9e77' },
    { k: -1, name: 'paraboloid, k = −1', col: '#2f6fdb' },
    { k: -3, name: 'hyperboloid, k < −1', col: '#d9532c' },
  ];
  const X = (z: number) => 40 + z * 26, Y = (r: number) => 110 - r * 7.5;
  return (
    <Fig w={420} h={225} label="Profiles of conic surfaces with the same vertex radius" scale="Exact profiles, same vertex radius R." caption={<>All conics with the same vertex radius R touch the same sphere near the axis (same paraxial power) and differ only toward the edge. A negative k makes the surface flatter than the sphere at the edge, a positive k steeper. The <T2>conic constant</T2> k = −e², where e is the eccentricity.</>}>
      <line x1={X(0)} y1={Y(-13.5)} x2={X(0)} y2={Y(13.5)} className="lt-axis" />
      <line x1={X(-0.6)} y1={Y(0)} x2={X(14)} y2={Y(0)} className="lt-axis" />
      {fam.map((f) => {
        const pts: string[] = [];
        for (let i = 0; i <= 120; i++) {
          const r = -13 + (26 * i) / 120, z = sag(r, c, f.k);
          if (isFinite(z) && z < 13.8) pts.push(`${X(z).toFixed(1)},${Y(r).toFixed(1)}`);
        }
        return <polyline key={f.k} points={pts.join(' ')} style={{ stroke: f.col, fill: 'none', strokeWidth: f.k === 0 ? 1.8 : 1.4 }} />;
      })}
      {fam.map((f, i) => (
        <g key={f.name}>
          <line x1={262} y1={30 + i * 17} x2={282} y2={30 + i * 17} style={{ stroke: f.col, strokeWidth: 2 }} />
          <text x={287} y={33 + i * 17} className="lt-small">{f.name}</text>
        </g>
      ))}
      <text x={X(0) + 4} y={Y(13.5) + 2} className="lt-tiny">r</text>
      <text x={X(14)} y={Y(0) - 4} textAnchor="end" className="lt-tiny">z (sag)</text>
    </Fig>
  );
}
/** Plain styled term inside SVG captions (the T links live in the chapter text). */
const T2 = ({ children }: { children: ReactNode }) => <b>{children}</b>;

/* ------------------------------------------------------------------ 3. aspheric singlet lab */

const K_SCAN = Array.from({ length: 81 }, (_, i) => -4 + (5 * i) / 80);
const LAM_UM = 0.55;

export function AsphereLab() {
  const [orient, setOrient] = useState<'curved' | 'flat'>('curved');
  const [k, setK] = useState(0);
  const [a4u, setA4u] = useState(0);
  const [fno, setFno] = useState(2.5);
  const [ang, setAng] = useState(0);
  const [found, setFound] = useState<string | null>(null);
  const f = 50, t = 6, semi = f / (2 * fno);
  const flatFirst = orient === 'flat';
  const opts = { f, t, k, a4: a4u * 1e-6, flatFirst };
  const lens = planoConvex(opts);
  const bundle = useMemo(() => traceBundle(planoConvex({ f, t, k, a4: a4u * 1e-6, flatFirst }), semi, 48), [k, a4u, flatFirst, semi]);
  const m = useMemo(() => focusMetrics(bundle), [bundle]);
  const off = useMemo(() => (ang > 0 ? focusMetrics(traceBundle(planoConvex({ f, t, k, a4: a4u * 1e-6, flatFirst }), semi, 48, ang), 'centroid') : null), [k, a4u, flatFirst, semi, ang]);
  const scan = useMemo(() => K_SCAN.map((kk) => { const v = singletRms({ f, t, k: kk, a4: a4u * 1e-6, flatFirst }, semi, 24) * 1000; return isFinite(v) ? Math.max(v, 1e-3) : NaN; }), [a4u, flatFirst, semi]);
  const airy = 1.22 * LAM_UM * fno; // µm
  const fan = useMemo(() => {
    const xs: number[] = [], ys: number[] = [];
    const pts = bundle.filter((b) => b.trace.ray).map((b) => { const r = b.trace.ray!; return [b.h / semi, (r.y + ((m.z - r.z) * r.dy) / r.dz) * 1000] as const; });
    for (const [h, y] of [...pts].reverse()) { xs.push(-h); ys.push(-y); }
    for (const [h, y] of pts) { xs.push(h); ys.push(y); }
    return { xs, ys };
  }, [bundle, m.z, semi]);
  const M = mkMap(-6, 14, 104, 6.6);
  const zEnd = 62;
  const nDraw = 9;
  const drawn = Array.from({ length: nDraw }, (_, i) => -semi + (2 * semi * i) / (nDraw - 1));
  const lost = m.lost > 0;
  const findBest = () => {
    const b = findBestK({ f, t, a4: a4u * 1e-6, flatFirst }, semi, -4, 1);
    setK(Number(b.k.toFixed(4)));
    setFound(`best k = ${fmt(b.k, 4)} (${conicName(b.k)}), RMS spot ${b.rms * 1000 < 1e-3 ? '< 0.001' : fmt(b.rms * 1000, 3)} µm`);
  };
  const quality = m.rms * 1000 <= airy ? { t: 'diffraction-limited (spot smaller than the Airy radius)', c: 'lt-good' } : { t: `aberration-limited (${fmt((m.rms * 1000) / airy, 2)}× the Airy radius)`, c: 'lt-bad' };
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={orient} onChange={(v) => { setOrient(v); setFound(null); }} options={[
          { value: 'curved', label: 'aspheric side toward the beam', title: 'convex-plano: conic front surface, flat back' },
          { value: 'flat', label: 'flat side toward the beam', title: 'plano-convex: flat front, conic back surface' },
        ]} />
        <button className="btn primary" onClick={findBest}>Find the best k</button>
        <button className="btn" onClick={() => { setK(0); setA4u(0); setFound(null); }}>Reset to sphere</button>
      </div>
      <div className="cols cols-2">
        <Slider label={<>Conic constant k <span className="muted">({conicName(k)})</span></>} value={k} min={-4} max={1} step={0.01} onChange={(v) => { setK(v); setFound(null); }} />
        <Slider label={<>Aspheric term A₄ <span className="muted">(× 10⁻⁶ mm⁻³)</span></>} value={a4u} min={-20} max={20} step={0.1} onChange={(v) => { setA4u(v); setFound(null); }} />
        <Slider label="f-number (f = 50 mm)" value={fno} min={2} max={8} step={0.1} onChange={setFno} />
        <Slider label="Field angle (off-axis test)" value={ang} min={0} max={10} step={0.5} unit="°" onChange={setAng} />
      </div>
      {found && <p className="note lt-good">{found}</p>}
      <Fig wide w={500} h={210} label="Exact ray trace through the aspheric singlet" scale="Exact meridional ray trace, to scale. N-BK7 at 587.6 nm." caption={<>Rays colored from the <b style={{ color: pupilColor(0) }}>center</b> to the <b style={{ color: pupilColor(1) }}>edge</b> of the beam; the dashed line is the best-focus plane.{ang > 0 && <> Green rays: the same lens {fmt(ang, 2)}° off axis.</>}</>}>
        <line x1={M.X(-6)} y1={M.Y(0)} x2={M.X(zEnd)} y2={M.Y(0)} className="lt-axis" />
        <path d={lensOutline(lens[0], lens[1], Math.min(14, semi + 1.2), M)} className="lt-glass" />
        {ang > 0 && drawn.map((h, i) => { const p = rayPts(lens, h, zEnd, M, ang, -6); return p && <polyline key={'o' + i} points={toStr(p)} className="lt-ray lt-ray-off" />; })}
        {drawn.map((h, i) => { const p = rayPts(lens, h, zEnd, M, 0, -6); return p && <polyline key={i} points={toStr(p)} className="lt-ray" style={{ stroke: pupilColor(h / semi) }} />; })}
        {isFinite(m.z) && <line x1={M.X(m.z)} y1={M.Y(14)} x2={M.X(m.z)} y2={M.Y(-14)} className="lt-bestfocus" />}
        {isFinite(m.z) && <text x={M.X(m.z) + 3} y={M.Y(-13.5)} className="lt-tiny">best focus</text>}
      </Fig>
      <div className="cols cols-2">
        <div>
          <LinePlot height={190} logY xLabel="conic constant k" yLabel="RMS spot radius (µm)" series={[
            { x: K_SCAN, y: scan, label: 'on-axis RMS spot', color: '#d9532c', width: 2 },
          ]} vlines={[{ x: k, label: 'current k', color: '#2f6fdb' }, { x: 0, label: 'sphere', color: 'var(--muted)', dash: '3 3' }]} hlines={[{ y: airy, label: 'Airy radius', color: '#2e9e5b', dash: '4 3' }]} legend="none" />
          <div className="small muted">Spot size against k at this aperture and A₄ (log scale). The dip is the best conic.</div>
        </div>
        <div>
          <LinePlot height={190} xLabel="normalized pupil height" yLabel="ray error at best focus (µm)" xRange={[-1, 1]} series={[
            { x: fan.xs, y: fan.ys, label: 'transverse ray error', color: '#2f6fdb', width: 2 },
          ]} hlines={[{ y: 0, color: 'var(--muted)' }]} legend="none" />
          <div className="small muted">Ray fan: where each ray lands in the best-focus plane. A sphere gives the S-shaped cubic of spherical aberration; flat is perfect.</div>
        </div>
      </div>
      <table className="calc-table">
        <tbody>
          <tr><td>Surface</td><td>{conicName(k)}{a4u !== 0 ? ' + A₄ r⁴' : ''}, vertex radius {fmt((N_BK7 - 1) * f, 4)} mm</td></tr>
          <tr><td>Paraxial focus → marginal focus (from the lens vertex)</td><td>{fmt(m.paraxial, 4)} mm → {fmt(m.marginal, 4)} mm; longitudinal spherical aberration <b>{fmt(m.paraxial - m.marginal, 3)} mm</b></td></tr>
          <tr><td>RMS spot radius at best focus (on axis)</td><td><b>{m.rms * 1000 < 1e-3 ? '< 0.001' : fmt(m.rms * 1000, 3)} µm</b> vs Airy radius 1.22 λN = {fmt(airy, 3)} µm at 550 nm: <span className={quality.c}>{quality.t}</span></td></tr>
          {off && <tr><td>{fmt(ang, 2)}° off axis (tangential fan, refocused)</td><td><b>{fmt(off.rms * 1000, 3)} µm</b> RMS: {off.rms * 1000 > 3 * Math.max(m.rms * 1000, 0.1) ? 'much worse than on axis: coma and astigmatism are not corrected by the asphere' : 'still small at this angle'}</td></tr>}
          {lost && <tr><td colSpan={2} className="lt-bad">{m.lost} of {bundle.length} rays miss the surface or are totally internally reflected at this k.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/** One asphere versus several spheres at f/2.5, computed by exact ray trace. */
export function AsphereComparison() {
  const rows = useMemo(() => {
    const semi = 10, airy = 1.22 * LAM_UM * 2.5;
    const kc = findBestK({}, semi, -3, 1), kf = findBestK({ flatFirst: true }, semi, -4, 0);
    const r = [
      { name: 'Spherical plano-convex, flat side toward the beam', el: 1, rms: singletRms({ flatFirst: true }, semi) },
      { name: 'Spherical plano-convex, curved side toward the beam (near "best form")', el: 1, rms: singletRms({}, semi) },
      { name: 'Two spherical plano-convex lenses sharing the power (each f = 100 mm)', el: 2, rms: focusMetrics(traceBundle(splitPair(), semi)).rms },
      { name: `One asphere, curved side first, best conic k = ${fmt(kc.k, 3)}`, el: 1, rms: kc.rms },
      { name: `One asphere, flat side first, hyperboloid k = ${fmt(kf.k, 4)} (= −n²)`, el: 1, rms: kf.rms },
    ];
    return r.map((x) => ({ ...x, um: x.rms * 1000, ratio: (x.rms * 1000) / airy }));
  }, []);
  return (
    <div className="table-scroll">
      <table className="calc-table">
        <thead><tr><th>Design (f = 50 mm, 20 mm beam, f/2.5, N-BK7)</th><th>Elements</th><th>RMS spot</th><th>÷ Airy radius (1.68 µm)</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.name}><td>{r.name}</td><td className="num">{r.el}</td><td className="num">{r.um < 0.001 ? '< 0.001' : fmt(r.um, 3)} µm</td><td className={r.ratio <= 1 ? 'lt-good' : ''}>{r.ratio < 0.001 ? '≈ 0' : fmt(r.ratio, 3)}</td></tr>
        ))}</tbody>
      </table>
      <p className="note">Computed live by exact ray trace of 32 rays over the circular pupil, on axis, at the best-focus plane. Bending a spherical lens the right way gains about 4×, splitting the power over two spheres about 3× more; one aspheric surface gains a factor of hundreds and reaches the diffraction limit.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 4. cylindrical lens lab */

const W0 = 4, LAM_MM = 0.000633;

export function CylLensLab() {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<'single' | 'crossed'>('single');
  const [fx, setFx] = useState(80);
  const [fy, setFy] = useState(140);
  const [z, setZ] = useState(40);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const zMax = 240;
  const [phase, setPhase] = useLoop(playing && inView, 8);
  useEffect(() => { if (playing) setZ(Math.round(zMax * (0.5 - 0.5 * Math.cos(2 * Math.PI * phase)))); }, [phase, playing]);
  const fyE = mode === 'crossed' ? fy : Infinity;
  const fp = cylFootprint(z, { w0: W0, fx, fy: fyE, lam: LAM_MM });
  // oblique projection: z to the right, x (powered direction) up, y (depth) receding up-right
  const sz = 1.38, sx = 7.2, dX = 0.55 * sx * Math.cos(Math.PI / 6), dY = 0.55 * sx * Math.sin(Math.PI / 6);
  const P = (zz: number, x: number, y: number): [number, number] => [52 + zz * sz + y * dX, 112 - x * sx - y * dY];
  const S = (p: [number, number]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const ell = (zz: number) => { const w = cylFootprint(zz, { w0: W0, fx, fy: fyE, lam: LAM_MM }); return Array.from({ length: 33 }, (_, i) => { const a = (2 * Math.PI * i) / 32; return S(P(zz, w.wx * Math.cos(a), w.wy * Math.sin(a))); }).join(' '); };
  const edge = (fxn: (zz: number) => [number, number, number]) => Array.from({ length: 61 }, (_, i) => S(P(...fxn((zMax * i) / 60)))).join(' ');
  const wAt = (zz: number) => cylFootprint(zz, { w0: W0, fx, fy: fyE, lam: LAM_MM });
  const H = 6.5; // lens half-size
  // cylindrical lens powered in x: curved profile in (z, x), extruded along y
  const cylX = (y: number) => Array.from({ length: 21 }, (_, i) => { const x = -H + (2 * H * i) / 20; return S(P(-3 + 3 * (1 - (x / H) ** 2), x, y)); });
  const cylY = (x: number) => Array.from({ length: 21 }, (_, i) => { const y = -H + (2 * H * i) / 20; return S(P(9 + 3 * (1 - (y / H) ** 2), x, y)); });
  const plane = [P(z, -H, -H), P(z, H, -H), P(z, H, H), P(z, -H, H)].map(S).join(' ');
  const fmtW = (w: number) => (w < 0.1 ? `${fmt(w * 1000, 3)} µm` : `${fmt(w, 3)} mm`);
  const zCLC = mode === 'crossed' ? (2 * fx * fy) / (fx + fy) : NaN;
  // footprint panel
  const FS = 9; // px per mm
  const fwx = Math.max(0.6, fp.wx * FS), fwy = Math.max(0.6, fp.wy * FS);
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'single', label: 'one cylindrical lens' }, { value: 'crossed', label: 'two crossed cylinders (different f)' }]} />
        <PlayButton playing={playing} reduce={reduce} onToggle={() => { if (!playing) setPhase(Math.acos(1 - (2 * z) / zMax) / (2 * Math.PI)); setPlaying(!playing); }} />
      </div>
      <div className="cols cols-3">
        <Slider label="Distance behind the lens z" value={z} min={0} max={zMax} step={1} unit="mm" onChange={(v) => { setPlaying(false); setZ(v); }} />
        <Slider label="Focal length in x (f_x)" value={fx} min={40} max={160} step={1} unit="mm" onChange={setFx} />
        {mode === 'crossed' && <Slider label="Focal length in y (f_y)" value={fy} min={40} max={200} step={1} unit="mm" onChange={setFy} />}
      </div>
      <div className="lt-cyl">
        <Fig wide w={420} h={190} label="Oblique view of a round beam focused by a cylindrical lens into a line" scale="Exact Gaussian-beam widths (w₀ = 4 mm, 633 nm); oblique view, widths exaggerated relative to lengths." caption={<>The <b>red ring</b> is the beam at the chosen z; the bold line{mode === 'crossed' ? 's are the two line foci' : ' is the line focus'}.</>}>
          {/* beam envelope */}
          <polyline points={edge((zz) => [zz, wAt(zz).wx, 0])} className="lt-beam-edge" />
          <polyline points={edge((zz) => [zz, -wAt(zz).wx, 0])} className="lt-beam-edge" />
          <polyline points={edge((zz) => [zz, 0, wAt(zz).wy])} className="lt-beam-edge lt-faint" />
          <polyline points={edge((zz) => [zz, 0, -wAt(zz).wy])} className="lt-beam-edge lt-faint" />
          {[0, 30, 60, 120, 150, 180, 210, 240].map((zz) => <polyline key={zz} points={ell(zz)} className="lt-beam-ring" />)}
          {/* incoming beam */}
          <polyline points={[P(-30, W0, 0), P(-3, W0, 0)].map(S).join(' ')} className="lt-beam-edge" />
          <polyline points={[P(-30, -W0, 0), P(-3, -W0, 0)].map(S).join(' ')} className="lt-beam-edge" />
          {/* lens(es) */}
          <polygon points={[P(0, -H, -H), P(0, H, -H), P(0, H, H), P(0, -H, H)].map(S).join(' ')} className="lt-glass" />
          <polygon points={[...cylX(-H), ...cylX(H).reverse()].join(' ')} className="lt-glass" />
          {mode === 'crossed' && <>
            <polygon points={[P(12, -H, -H), P(12, H, -H), P(12, H, H), P(12, -H, H)].map(S).join(' ')} className="lt-glass lt-glass-2" />
            <polygon points={[...cylY(-H), ...cylY(H).reverse()].join(' ')} className="lt-glass lt-glass-2" />
          </>}
          {/* line foci */}
          <line x1={P(fx, 0, -wAt(fx).wy)[0]} y1={P(fx, 0, -wAt(fx).wy)[1]} x2={P(fx, 0, wAt(fx).wy)[0]} y2={P(fx, 0, wAt(fx).wy)[1]} className="lt-line-focus" />
          {mode === 'crossed' && fy <= zMax && <line x1={P(fy, -wAt(fy).wx, 0)[0]} y1={P(fy, -wAt(fy).wx, 0)[1]} x2={P(fy, wAt(fy).wx, 0)[0]} y2={P(fy, wAt(fy).wx, 0)[1]} className="lt-line-focus lt-line-focus-2" />}
          {/* current plane */}
          <polygon points={plane} className="lt-plane" />
          <polygon points={ell(z)} className="lt-foot" />
          <text x={P(fx, 0, 0)[0]} y={P(fx, -H - 1, 0)[1] + 12} textAnchor="middle" className="lt-tiny">line focus at f_x</text>
          {mode === 'crossed' && fy <= zMax && <text x={P(fy, 0, 0)[0]} y={P(fy, H + 1.5, 0)[1] - 2} textAnchor="middle" className="lt-tiny">line focus at f_y</text>}
          <text x={P(0, -H, -H)[0]} y={P(0, -H, -H)[1] + 12} textAnchor="middle" className="lt-tiny">{mode === 'crossed' ? 'x- and y-cylinders' : 'cylindrical lens'}</text>
          <g className="lt-tiny">
            <text x={12} y={30} className="lt-tiny">x ↑ (powered)</text>
            <text x={12} y={42} className="lt-tiny">y ↗ (no power{mode === 'crossed' ? ' in lens 1' : ''})</text>
          </g>
        </Fig>
        <Fig w={170} h={170} label="Beam footprint in the plane z" scale="Footprint to scale (1/e² radius)." caption={<>Footprint at z = {fmt(z, 3)} mm: 2w<sub>x</sub> = {fmtW(2 * fp.wx)}, 2w<sub>y</sub> = {fmtW(2 * fp.wy)}.</>}>
          <rect x={4} y={4} width={162} height={162} rx={6} className="lt-panel" />
          <line x1={85} y1={12} x2={85} y2={158} className="lt-axis" />
          <line x1={12} y1={85} x2={158} y2={85} className="lt-axis" />
          <circle cx={85} cy={85} r={W0 * FS} className="lt-ghost" />
          <ellipse cx={85} cy={85} rx={fwy} ry={fwx} className="lt-foot" />
          <text x={88} y={16} className="lt-tiny">x</text>
          <text x={156} y={81} textAnchor="end" className="lt-tiny">y</text>
          <text x={10} y={160} className="lt-tiny">dashed: incoming beam</text>
        </Fig>
      </div>
      <p className="note">
        {mode === 'single'
          ? <>Only x is focused: the footprint shrinks to a line {fmtW(2 * cylFootprint(fx, { w0: W0, fx, lam: LAM_MM }).wx)} thin (set by diffraction, λf<sub>x</sub>/(πw₀) for a Gaussian beam) and {fmt(2 * W0, 2)} mm long at z = f<sub>x</sub>, then opens again, upside down in x. In y the beam stays collimated.</>
          : <>Two foci: a line along y at f<sub>x</sub> = {fx} mm and a line along x at f<sub>y</sub> = {fy} mm, with the most nearly round spot (the circle of least confusion) between them, at 2f<sub>x</sub>f<sub>y</sub>/(f<sub>x</sub> + f<sub>y</sub>) = {fmt(zCLC, 3)} mm. This is exactly the geometry of astigmatism. With f<sub>x</sub> = f<sub>y</sub> the pair acts like one spherical lens.</>}
      </p>
    </div>
  );
}

/** Laser-diode beam circularization with two cylindrical lenses (side and top views). */
export function AnamorphicFig() {
  const x0 = 34, zF = 40, zS = 150, w = 23, xE = 400;
  const row = (y0: number, title: string, which: 'fast' | 'slow') => {
    const zL = which === 'fast' ? zF : zS, xL = x0 + zL;
    const cyl = (x: number, half: number) => <path d={`M ${x} ${y0 - half} Q ${x + 14} ${y0} ${x} ${y0 + half} Z`} className="lt-glass" />;
    const slab = (x: number, half: number) => <rect x={x} y={y0 - half} width={5} height={2 * half} className="lt-glass" />;
    return (
      <g>
        <text x={6} y={y0 - 31} className="lt-small lt-strong">{title}</text>
        <line x1={x0 - 10} y1={y0} x2={xE} y2={y0} className="lt-axis" />
        <rect x={x0 - 14} y={y0 - 4} width={14} height={8} className="lt-emitter" />
        <polygon points={`${x0},${y0} ${xL + 4},${y0 - w} ${xE},${y0 - w} ${xE},${y0 + w} ${xL + 4},${y0 + w}`} className="lt-beam" />
        <polyline points={`${x0},${y0} ${xL + 4},${y0 - w} ${xE},${y0 - w}`} className="lt-ray" />
        <polyline points={`${x0},${y0} ${xL + 4},${y0 + w} ${xE},${y0 + w}`} className="lt-ray" />
        {which === 'fast' ? cyl(x0 + zF - 2, 26) : slab(x0 + zF - 2, 26)}
        {which === 'slow' ? cyl(x0 + zS - 2, 28) : slab(x0 + zS - 2, 28)}
        <text x={xE} y={y0 + w + 11} textAnchor="end" className="lt-tiny">collimated, width 2w</text>
      </g>
    );
  };
  return (
    <Fig w={410} h={190} label="Circularizing a laser-diode beam with two cylindrical lenses" caption={<>A laser diode emits from a thin stripe, so its beam diverges fast in one direction (typically about 30°) and slowly in the other (about 8°). A short-focal-length cylinder close to the chip (the fast-axis collimator) collimates the fast axis; a second cylinder with about 30/8 ≈ 4× the focal length collimates the slow axis. Each cylinder leaves the other direction alone, so both widths can be made equal: a round, collimated beam.</>}>
      {row(58, 'Side view: fast axis', 'fast')}
      {row(150, 'Top view: slow axis', 'slow')}
      <text x={x0 + zF + 4} y={186} textAnchor="middle" className="lt-tiny">cylinder 1 (f₁)</text>
      <text x={x0 + zS + 4} y={186} textAnchor="middle" className="lt-tiny">cylinder 2 (f₂ ≈ 4 f₁)</text>
    </Fig>
  );
}

/* ------------------------------------------------------------------ 5. gallery */

function Card({ title, children, fig }: { title: ReactNode; children: ReactNode; fig: ReactNode }) {
  return (
    <div className="lt-card">
      <h4>{title}</h4>
      {fig}
      <div className="lt-card-text">{children}</div>
    </div>
  );
}
const CardSvg = ({ children, label, h = 110 }: { children: ReactNode; label: string; h?: number }) => <svg viewBox={`0 0 220 ${h}`} role="img" aria-label={label}>{children}</svg>;

/** Thin-lens style outline from two radii (∞ allowed), centered at cx, half-height a, center thickness tc. */
function shapePath(cx: number, cy: number, a: number, R1: number, R2: number, tc: number): string {
  const N = 24, pts: string[] = [];
  const s = (R: number, r: number) => (isFinite(R) ? sag(r, 1 / R) : 0);
  for (let i = 0; i <= N; i++) { const r = -a + (2 * a * i) / N; pts.push(`${(cx - tc / 2 + s(R1, r)).toFixed(1)},${(cy - r).toFixed(1)}`); }
  for (let i = N; i >= 0; i--) { const r = -a + (2 * a * i) / N; pts.push(`${(cx + tc / 2 + s(R2, r)).toFixed(1)},${(cy - r).toFixed(1)}`); }
  return 'M' + pts.join(' L') + ' Z';
}

function ShapesFig() {
  const L = [
    { R1: 40, R2: -40, tc: 12, n: 'biconvex', q: 'q = 0' },
    { R1: 30, R2: Infinity, tc: 10, n: 'plano-convex', q: 'q = +1' },
    { R1: 22, R2: 45, tc: 9, n: 'pos. meniscus', q: 'q > 1' },
    { R1: -40, R2: 40, tc: 3, n: 'biconcave', q: 'q = 0' },
    { R1: Infinity, R2: 30, tc: 3, n: 'plano-concave', q: '' },
    { R1: 45, R2: 22, tc: 3, n: 'neg. meniscus', q: '' },
  ];
  return (
    <CardSvg label="Six singlet shapes" h={120}>
      {L.map((l, i) => {
        const cx = 22 + (i % 3) * 72 + (i >= 3 ? 0 : 0), cy = i < 3 ? 32 : 88;
        return (
          <g key={i}>
            <path d={shapePath(cx + 10, cy, 18, l.R1, l.R2, l.tc)} className={i < 3 ? 'lt-glass' : 'lt-glass lt-glass-neg'} />
            <text x={cx + 10} y={cy + 27} textAnchor="middle" className="lt-tiny">{l.n}</text>
          </g>
        );
      })}
    </CardSvg>
  );
}

function DoubletFig() {
  return (
    <CardSvg label="Cemented achromatic doublet bringing red and blue to one focus">
      <line x1={4} y1={55} x2={216} y2={55} className="lt-axis" />
      <path d={shapePath(70, 55, 26, 60, -45, 17)} className="lt-glass" />
      <path d={shapePath(80.5, 55, 26, -45, Infinity, 4)} className="lt-flint" />
      {[-20, 20].map((h) => (
        <g key={h}>
          <polyline points={`4,${55 - h} 72,${55 - h} 190,55`} className="lt-ray lt-ray-red" />
          <polyline points={`4,${55 - h + (h > 0 ? 3 : -3)} 72,${55 - h + (h > 0 ? 3 : -3)} 190,55`} className="lt-ray lt-ray-blue" />
        </g>
      ))}
      <circle cx={190} cy={55} r={2.4} className="lt-dot" />
      <text x={62} y={100} textAnchor="middle" className="lt-tiny">crown (+)</text><text x={92} y={100} textAnchor="start" className="lt-tiny">flint (−)</text>
      <text x={212} y={72} textAnchor="end" className="lt-tiny">red and blue: one focus</text>
    </CardSvg>
  );
}

function BallFig() {
  const n = 1.5168, D = 50, { efl, bfl } = ballLens(D, n);
  const cx = 70, cy = 55, R = D / 2;
  const lens: Surface[] = [{ z: -R, c: 1 / R, n }, { z: R, c: -1 / R, n: 1 }];
  const M = mkMap(0, cx, cy, 1);
  const rays = [-15, -9, -3, 3, 9, 15].map((h) => {
    const tr = traceSystem(lens, { z: -70, y: h, dz: 1, dy: 0 });
    if (!tr.ray) return null;
    const r = tr.ray, zE = 105;
    return [...tr.pts, [zE, r.y + ((zE - r.z) * r.dy) / r.dz] as [number, number]].map(([z, y]) => `${M.X(z).toFixed(1)},${M.Y(y).toFixed(1)}`).join(' ');
  });
  return (
    <CardSvg label="Ball lens: a glass sphere focusing a collimated beam just behind itself">
      <line x1={0} y1={cy} x2={220} y2={cy} className="lt-axis" />
      <circle cx={cx} cy={cy} r={R} className="lt-glass" />
      {rays.map((p, i) => p && <polyline key={i} points={p} className="lt-ray" style={{ stroke: pupilColor((i - 2.5) / 2.5) }} />)}
      <line x1={cx + efl} y1={cy - 4} x2={cx + efl} y2={cy + 4} className="lt-mark" />
      <text x={cx + efl} y={cy + 40} textAnchor="middle" className="lt-tiny">paraxial focus, BFL = {fmt(bfl / D, 2)}·D</text>
    </CardSvg>
  );
}

function FresnelCard() {
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(!reduce);
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [phase, setPhase] = useLoop(playing && inView, 5);
  const [manual, setManual] = useState(1);
  const collapse = playing ? 0.5 - 0.5 * Math.cos(2 * Math.PI * phase) : manual;
  const R = 46, a = 40, step = 4.2, base = 3, x0 = 40, cy = 55;
  const sE = sag(a, 1 / R);
  const T = (r: number) => { const S = sE - sag(r, 1 / R); return base + S - collapse * step * Math.floor(S / step); };
  const pts: string[] = [];
  for (let i = 0; i <= 320; i++) { const r = -a + (2 * a * i) / 320; pts.push(`${(x0 - T(r)).toFixed(2)},${(cy - r).toFixed(2)}`); }
  const d = `M ${x0},${cy + a} L ${pts.join(' L ')} L ${x0},${cy - a} Z`;
  const F = 175;
  return (
    <div ref={box}>
      <CardSvg label="A plano-convex lens collapsing into a Fresnel lens">
        <line x1={0} y1={cy} x2={220} y2={cy} className="lt-axis" />
        <path d={d} className="lt-glass" />
        {[-32, -20, -8, 8, 20, 32].map((h) => <polyline key={h} points={`0,${cy - h} ${x0 - T(h)},${cy - h} ${x0},${cy - h} ${F},${cy}`} className="lt-ray" style={{ stroke: pupilColor(h / 34) }} />)}
        <circle cx={F} cy={cy} r={2.4} className="lt-dot" />
        <text x={110} y={106} textAnchor="middle" className="lt-tiny">{collapse < 0.05 ? 'full lens' : collapse > 0.95 ? 'Fresnel lens: same facet slopes, thin' : 'removing the dead glass…'}</text>
      </CardSvg>
      <div className="row tight">
        <PlayButton playing={playing} reduce={reduce} onToggle={() => { if (playing) setManual(collapse); else setPhase(Math.acos(1 - 2 * manual) / (2 * Math.PI)); setPlaying(!playing); }} />
        <input type="range" min={0} max={1} step={0.01} value={collapse} aria-label="Collapse the lens into zones" onChange={(e) => { setPlaying(false); setManual(Number(e.target.value)); }} className="lt-range" />
      </div>
    </div>
  );
}

function GrinFig() {
  const cy = 55, x0 = 30, L = 160, a = 26;
  // n(r) = n0 (1 − A r²/2): paraxial rays follow r(z) = r0 cos(√A z); a quarter pitch focuses a collimated beam
  const rays = [-18, -9, 9, 18].map((r0) => {
    const p: string[] = [`0,${cy - r0}`];
    for (let i = 0; i <= 60; i++) { const z = (L * i) / 60; p.push(`${(x0 + z).toFixed(1)},${(cy - r0 * Math.cos((Math.PI / 2) * (z / L))).toFixed(1)}`); }
    const slope = -r0 * (Math.PI / 2 / L); // dr/dz at the exit face inside; refraction at the flat face multiplies by n0 (~1.6)
    p.push(`${x0 + L + 20},${(cy - slope * 1.6 * 20).toFixed(1)}`);
    return p.join(' ');
  });
  return (
    <CardSvg label="GRIN rod lens: rays bend continuously inside a graded-index rod">
      <defs>
        <linearGradient id="lt-grin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="lt-grin-lo" /><stop offset="0.5" className="lt-grin-hi" /><stop offset="1" className="lt-grin-lo" />
        </linearGradient>
      </defs>
      <rect x={x0} y={cy - a} width={L} height={2 * a} fill="url(#lt-grin)" className="lt-grin-rod" />
      <line x1={0} y1={cy} x2={220} y2={cy} className="lt-axis" />
      {rays.map((p, i) => <polyline key={i} points={p} className="lt-ray" />)}
      <text x={x0 + L / 2} y={cy + a + 14} textAnchor="middle" className="lt-tiny">¼-pitch rod: index highest on axis</text>
    </CardSvg>
  );
}

function AxiconFig() {
  const cy = 55, x0 = 36, beta = 0.2;
  const hs = [-30, -18, 18, 30];
  return (
    <CardSvg label="Axicon: a conical lens that forms a line focus, a Bessel beam, and a ring far away">
      <line x1={0} y1={cy} x2={220} y2={cy} className="lt-axis" />
      <polygon points={`${x0},${cy - 34} ${x0 + 5},${cy - 34} ${x0 + 14},${cy} ${x0 + 5},${cy + 34} ${x0},${cy + 34}`} className="lt-glass" />
      <polygon points={`${x0 + 14},${cy} ${x0 + 14 + 30 / Math.tan(beta)},${cy - 0.001} ${x0 + 14 + 15 / Math.tan(beta)},${cy - 15} `} className="lt-bessel" />
      <polygon points={`${x0 + 14},${cy} ${x0 + 14 + 30 / Math.tan(beta)},${cy + 0.001} ${x0 + 14 + 15 / Math.tan(beta)},${cy + 15} `} className="lt-bessel" />
      {hs.map((h) => {
        const xs = x0 + 14 - (9 * Math.abs(h)) / 34, s = h > 0 ? 1 : -1;
        const x2 = 220, y2 = cy - h + s * beta * (x2 - xs);
        return <polyline key={h} points={`0,${cy - h} ${xs},${cy - h} ${x2},${y2}`} className="lt-ray" style={{ stroke: pupilColor(h / 34) }} />;
      })}
      <line x1={x0 + 14} y1={cy} x2={x0 + 14 + 30 / Math.tan(beta)} y2={cy} className="lt-line-focus" />
      <text x={110} y={104} textAnchor="middle" className="lt-tiny">long, thin focal line (Bessel core); a ring beyond it</text>
    </CardSvg>
  );
}

function MlaFig() {
  const cy = 45, n = 6, p = 30, x0 = 30;
  return (
    <CardSvg label="Microlens array: many small lenses side by side, each making its own focal spot" h={110}>
      {Array.from({ length: n }, (_, i) => {
        const y = cy - (p * (n - 1)) / 2 / 2.2 + (i * p) / 2.2;
        return (
          <g key={i}>
            <path d={`M ${x0} ${y - 6.6} Q ${x0 + 10} ${y} ${x0} ${y + 6.6} Z`} className="lt-glass" />
            <polyline points={`4,${y - 5} ${x0 + 4},${y - 5} ${x0 + 70},${y}`} className="lt-ray" />
            <polyline points={`4,${y + 5} ${x0 + 4},${y + 5} ${x0 + 70},${y}`} className="lt-ray" />
            <circle cx={x0 + 70} cy={y} r={1.8} className="lt-dot" />
          </g>
        );
      })}
      <rect x={x0 - 3} y={cy - 40} width={3} height={80} className="lt-glass" />
      <line x1={x0 + 70} y1={cy - 48} x2={x0 + 70} y2={cy + 48} className="lt-sensor" />
      {['spots on a sensor:', 'a tilted wavefront', 'shifts each spot', '(Shack–Hartmann)'].map((t, i) => <text key={t} x={x0 + 78} y={cy - 30 + i * 11} className="lt-tiny">{t}</text>)}
    </CardSvg>
  );
}

function FreeformFig() {
  const P = (u: number, v: number, w: number): [number, number] => [110 + u * 70 + v * 32, 58 - v * 20 - w * 26];
  const W = (u: number, v: number) => 0.25 * (u * u - 0.6 * v * v) + 0.2 * u * v * v + 0.12 * Math.sin(2.5 * u + 1.2 * v);
  const lines: string[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = -1 + (2 * i) / 8;
    lines.push(Array.from({ length: 21 }, (_, j) => { const b = -1 + (2 * j) / 20; return P(a, b, W(a, b)).map((x) => x.toFixed(1)).join(','); }).join(' '));
    lines.push(Array.from({ length: 21 }, (_, j) => { const b = -1 + (2 * j) / 20; return P(b, a, W(b, a)).map((x) => x.toFixed(1)).join(','); }).join(' '));
  }
  return (
    <CardSvg label="A freeform optical surface: no axis of symmetry">
      {lines.map((l, i) => <polyline key={i} points={l} className="lt-mesh" />)}
      <text x={110} y={106} textAnchor="middle" className="lt-tiny">sag z(x, y), no rotational symmetry</text>
    </CardSvg>
  );
}

function MetalensFig() {
  const cy = 52, x0 = 40;
  const pillars = Array.from({ length: 21 }, (_, i) => { const y = cy - 40 + i * 4; const r = Math.abs(y - cy) / 40; const ph = (((1 - r * r) * 3.2) % 1 + 1) % 1; return { y, w: 0.6 + 2.6 * ph }; });
  return (
    <CardSvg label="Metalens: nanopillars on a flat substrate; longer wavelengths focus closer">
      <line x1={0} y1={cy} x2={220} y2={cy} className="lt-axis" />
      <rect x={x0 - 6} y={cy - 44} width={6} height={88} className="lt-glass" />
      {pillars.map((p, i) => <rect key={i} x={x0} y={p.y - p.w / 2} width={7} height={p.w} className="lt-pillar" />)}
      {[-34, 34].map((h) => (
        <g key={h}>
          <polyline points={`0,${cy - h} ${x0 + 7},${cy - h} 150,${cy}`} className="lt-ray lt-ray-red" />
          <polyline points={`0,${cy - h + (h > 0 ? 3 : -3)} ${x0 + 7},${cy - h + (h > 0 ? 3 : -3)} 196,${cy}`} className="lt-ray lt-ray-blue" />
        </g>
      ))}
      <circle cx={150} cy={cy} r={2.2} className="lt-dot-red" /><circle cx={196} cy={cy} r={2.2} className="lt-dot-blue" />
      <text x={150} y={cy + 18} textAnchor="middle" className="lt-tiny">red</text>
      <text x={196} y={cy + 18} textAnchor="middle" className="lt-tiny">blue</text>
      <text x={110} y={106} textAnchor="middle" className="lt-tiny">pillar width sets the local phase; f ∝ 1/λ</text>
    </CardSvg>
  );
}

export function LensGallery() {
  return (
    <div className="lt-gallery">
      <Card title="Biconvex, plano-convex, meniscus: bending" fig={<ShapesFig />}>
        Lenses of the same focal length can be "bent": the same power split differently between the two surfaces. The shape factor q = (R₂ + R₁)/(R₂ − R₁) describes it. Bending changes the aberrations, not the power: for an object at infinity the least spherical aberration is at q = 2(n² − 1)/(n + 2) ≈ 0.7 for n = 1.5, nearly plano-convex with the curved side toward the light. Menisci (|q| &gt; 1) are used in camera lenses, eyeglasses and to add power without adding spherical aberration.
      </Card>
      <Card title="Achromatic doublet" fig={<DoubletFig />}>
        Glass bends blue more than red (dispersion), so a single lens has a different focus for each color. An <T id="achromat">achromatic doublet</T>, a positive lens of low-dispersion crown glass cemented to a weaker negative lens of high-dispersion flint glass, cancels the color difference at two wavelengths, while keeping net positive power. The extra surfaces also correct spherical aberration and coma: the standard lens for collimating and focusing lasers and for telescopes.
      </Card>
      <Card title="Ball lens" fig={<BallFig />}>
        A <T id="ball-lens">ball lens</T>, a glass sphere, is the simplest lens to make and to align: no orientation, no tilt. Its focal length, f = nD/(4(n − 1)) from the center, is short, and it has strong spherical aberration, so it is used where the beam is small: coupling light into optical fibers, laser diodes and small sensors.
      </Card>
      <Card title="Fresnel lens" fig={<FresnelCard />}>
        Only the slope of a surface bends light; the glass under it just adds thickness and weight. A <T id="fresnel-lens">Fresnel lens</T> keeps the slopes in concentric zones and drops the bulk, giving a thin, light, large lens: lighthouses, overhead projectors, solar concentrators, VR headsets. The zone steps scatter light and lower the contrast, so Fresnel lenses are for illumination and viewing more than for sharp imaging.
      </Card>
      <Card title="GRIN lens" fig={<GrinFig />}>
        A <T id="grin-lens">gradient-index (GRIN)</T> rod has flat faces; its refractive index decreases from the axis outward, so rays bend continuously inside and follow sine curves. The length (in fractions of the sine period, the pitch) sets what it does: a quarter-pitch rod focuses a collimated beam on its back face. Used in fiber collimators, endoscopes and miniature microscopes (miniscopes).
      </Card>
      <Card title="Axicon" fig={<AxiconFig />}>
        An <T id="axicon">axicon</T> has a cone instead of a curved surface: every ray is deviated by the same angle β toward the axis, so rays from each radius cross the axis at a different distance. The result is not a point focus but a long, narrow line focus whose cross-section is a Bessel beam (a bright core that stays thin over a long range), and a ring in the far field. Used for light-sheet microscopy, laser drilling and optical trapping.
      </Card>
      <Card title="Microlens array" fig={<MlaFig />}>
        A <T id="microlens-array">microlens array</T> is thousands of small lenses (typically 10 µm–1 mm) side by side, made by lithography and reflow or molding. On image sensors they funnel light into each pixel's photodiode. In a Shack–Hartmann wavefront sensor each lenslet's spot moves in proportion to the local wavefront slope. Also used in light-field cameras and laser beam homogenizers.
      </Card>
      <Card title="Freeform optics" fig={<FreeformFig />}>
        A <T id="freeform-optic">freeform</T> surface has no axis of rotational symmetry: z(x, y) is described by, for example, XY polynomials, Zernike polynomials or Q-polynomials. It lets folded, off-axis and very compact systems correct their aberrations: head-up displays, AR and VR headsets, compact spectrometers, progressive spectacle lenses. It needs diamond turning or computer-controlled polishing, and is hard to measure.
      </Card>
      <Card title="Metalens" fig={<MetalensFig />}>
        A <T id="metalens">metalens</T> is a flat layer of subwavelength nanostructures (pillars of TiO₂, silicon nitride or amorphous silicon, a few hundred nanometers tall) whose size sets a local phase delay, together reproducing the phase profile of a lens. Made with semiconductor lithography and very thin, but, like any diffractive lens, strongly chromatic: f ∝ 1/λ, so red focuses closer than blue (the opposite of glass). Best for single wavelengths (lasers, sensing) unless dispersion is engineered.
      </Card>
    </div>
  );
}
