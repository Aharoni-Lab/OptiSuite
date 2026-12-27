/**
 * Figures, animations and labs for chapter 14, "Reading ray-intercept curves". Every curve, spot and PSF is
 * computed from the classical wavefront (engine/classical.ts) through rayFansLogic.ts: ε = −(λ/NA′)∇W,
 * field on +y, tangential fan εy(ρy), sagittal fan εx(ρx). Side views and the 3D pupil view are
 * schematic drawings (the misses are magnified) and say so.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Segmented, Slider } from '../ui/controls';
import { LinePlot, type Series } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import { ImgCanvas, useLoop } from './games/common';
import { T } from './kit';
import {
  AIRY, DESIGN_PRESETS, GALLERY, K, LINES, QUIZ_WHY, colorReadouts, designFans, dzFromW020, fanS, fanSy, fanT, makeFanQuiz, niceScale,
  opdT, psfThumb, rmsSpot, rmsWave, sampleFan, sphericalFoci, spotPoints, w020FromDz,
  type Coeffs, type DesignSpec, type FanQuiz, type QuizId,
} from './rayFansLogic';

/* ------------------------------------------------------------------ shared helpers */

function useReducedMotion(): boolean {
  const [r] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  return r;
}

/** False while the element is scrolled out of view, so animations pause off screen. */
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

/** Pupil coordinate −1 … +1 → blue … gray … orange. */
export function rhoColor(r: number) {
  const a: [number, number, number] = [47, 111, 219], m: [number, number, number] = [138, 143, 152], b: [number, number, number] = [217, 83, 44];
  const u = Math.max(-1, Math.min(1, r));
  const [p, q, t] = u < 0 ? [m, a, -u] : [m, b, u];
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`;
}

const sign = (v: number, pos: string, neg: string) => (Math.abs(v) < 1e-9 ? 'exactly on the ideal point' : v > 0 ? pos : neg);

function Fig({ children, caption, schematic = false, wide = false, note = 'Schematic drawing; the misses at the image plane are magnified so they can be seen.' }: { children: ReactNode; caption: ReactNode; schematic?: boolean; wide?: boolean; note?: string }) {
  return (
    <figure className={`rf-fig ${wide ? 'rf-wide' : ''}`}>
      {children}
      <figcaption>{caption}{schematic && <span className="rf-kind"> {note}</span>}</figcaption>
    </figure>
  );
}

/**
 * Small ray-fan plot drawn in SVG: ρ from −1 to 1 horizontally, ε from −scale to +scale vertically.
 * Curves are functions of ρ; optional dashed curves and a marked ρ.
 */
export function MiniFan({ curves, scale, title, xLab = 'ρ', yLab = 'ε', w = 140, h = 124, mark, airy }: {
  curves: { f: (r: number) => number; color?: string; dash?: boolean; width?: number }[]; scale: number; title?: string; xLab?: string; yLab?: string;
  w?: number; h?: number; mark?: number; airy?: boolean;
}) {
  const L = 6, R = w - 6, Tp = title ? 16 : 6, B = h - 14;
  const X = (r: number) => L + ((r + 1) / 2) * (R - L), Y = (e: number) => (Tp + B) / 2 - (e / scale) * ((B - Tp) / 2);
  const path = (f: (r: number) => number) => {
    let d = '';
    for (let i = 0; i <= 60; i++) { const r = -1 + i / 30; const y = Math.max(Tp - 2, Math.min(B + 2, Y(f(r)))); d += `${i ? 'L' : 'M'}${X(r).toFixed(1)},${y.toFixed(1)}`; }
    return d;
  };
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="rf-mini" role="img" aria-label={title ?? 'ray fan'}>
      {title && <text x={w / 2} y={11} textAnchor="middle" className="rf-mini-title">{title}</text>}
      <rect x={L} y={Tp} width={R - L} height={B - Tp} className="rf-plotbox" />
      {airy && AIRY < scale && <rect x={L} y={Y(AIRY)} width={R - L} height={Y(-AIRY) - Y(AIRY)} className="rf-airyband" />}
      <line x1={L} x2={R} y1={Y(0)} y2={Y(0)} className="rf-zero" />
      <line x1={X(0)} x2={X(0)} y1={Tp} y2={B} className="rf-zero" />
      {curves.map((c, i) => <path key={i} d={path(c.f)} fill="none" stroke={c.color ?? 'var(--accent)'} strokeWidth={c.width ?? 1.8} strokeDasharray={c.dash ? '4 3' : undefined} />)}
      {mark !== undefined && curves[0] && <circle cx={X(mark)} cy={Y(curves[0].f(mark))} r={3} className="rf-markdot" />}
      <text x={R} y={h - 3} textAnchor="end" className="rf-tiny">{xLab} +1</text>
      <text x={L} y={h - 3} className="rf-tiny">−1</text>
      <text x={X(0) + 3} y={Tp + 8} className="rf-tiny">{yLab} +{fmt(scale)}</text>
    </svg>
  );
}

/** Spot diagram (µm) in a square of half-width `half`, with the Airy circle. */
export function MiniSpot({ c, H, half, size = 104, title, rings = 7 }: { c: Coeffs; H: number; half: number; size?: number; title?: string; rings?: number }) {
  const pts = useMemo(() => spotPoints(c, H, rings), [c, H, rings]);
  const s = (size / 2 - 3) / half, o = size / 2;
  return (
    <div className="rf-spotwrap">
      {title && <div className="rf-mini-title rf-psf-title">{title}</div>}
      <svg viewBox={`0 0 ${size} ${size}`} className="rf-mini rf-spot" role="img" aria-label={title ?? 'spot diagram'}>
        <rect x={1} y={1} width={size - 2} height={size - 2} className="rf-plotbox" />
        <line x1={o} x2={o} y1={2} y2={size - 2} className="rf-zero" /><line x1={2} x2={size - 2} y1={o} y2={o} className="rf-zero" />
        <circle cx={o} cy={o} r={AIRY * s} className="rf-airy" />
        {pts.xs.map((x, i) => {
          const px = o + x * s, py = o - pts.ys[i] * s;
          if (px < 0 || px > size || py < 0 || py > size) return null;
          return <circle key={i} cx={px} cy={py} r={1.1} fill={rhoColor(pts.py[i])} />;
        })}
      </svg>
    </div>
  );
}

function MiniPsf({ c, H, size = 104, title }: { c: Coeffs; H: number; size?: number; title?: string }) {
  const t = useMemo(() => psfThumb(c, H), [c, H]);
  return (
    <div className="rf-psf" style={{ width: size }}>
      {title && <div className="rf-mini-title rf-psf-title">{title}</div>}
      <ImgCanvas data={t.data} w={t.w} h={t.w} size={size} gamma={0.6} vmax={Math.max(t.peak, 1e-6)} label="diffraction PSF" />
    </div>
  );
}
const PSF_HALF = 26 * (K / 8); // µm half-width of a PSF thumbnail; spot diagrams use the same scale

/* ------------------------------------------------------------------ 1. building a ray fan */

type BuildId = 'spherical' | 'coma' | 'defocus' | 'astigmatism' | 'distortion' | 'mix';
const BUILD: Record<BuildId, { label: string; c: Coeffs; H: number; note: string }> = {
  spherical: { label: 'Spherical', c: { W040: 0.5 }, H: 0, note: 'Edge rays are bent too strongly and land on the far side of the axis; rays near the center land almost on target.' },
  coma: { label: 'Coma', c: { W131: 0.5 }, H: 1, note: 'Both the top and the bottom edge rays land on the same side (below the ideal point): the curve is a U.' },
  defocus: { label: 'Defocus', c: { W020: 0.5 }, H: 0, note: 'The plane is behind the focus: the rays have crossed, so a ray from the top lands below, in proportion to its height.' },
  astigmatism: { label: 'Astigmatism', c: { W222: 0.5 }, H: 1, note: 'In this (tangential) section astigmatism looks exactly like defocus; the sagittal section tells them apart (next section).' },
  distortion: { label: 'Distortion', c: { W311: 0.8 }, H: 1, note: 'Every ray misses by the same amount: the image is sharp but in the wrong place.' },
  mix: { label: 'Mix', c: { W040: 0.4, W131: 0.25, W020: -0.5 }, H: 1, note: 'A realistic mix: an S from spherical aberration, bent into a lopsided shape by coma and tilted by a focus shift.' },
};
const NR = 21;
const rhoOf = (i: number) => -1 + (2 * i) / (NR - 1);

/** Linked two-panel animation: a meridional side view and the ray fan being drawn ray by ray. */
export function FanBuilder() {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [id, setId] = useState<BuildId>('spherical');
  const [playing, setPlaying] = useState(!reduce);
  const [prog, setProg] = useState(reduce ? NR + 1 : 0);
  const [sel, setSel] = useState<number | null>(reduce ? 15 : null);
  useLoop(playing && inView, (dt) => setProg((p) => (p + dt * 3.2) % (NR + 7)));
  const cs = BUILD[id];
  const eps = useMemo(() => Array.from({ length: NR }, (_, i) => fanT(cs.c, cs.H, rhoOf(i))), [cs]);
  const maxE = Math.max(...eps.map(Math.abs), 1e-6);
  const scale = niceScale(maxE * 1.05);
  const done = Math.min(NR, Math.floor(prog));
  const frac = prog - Math.floor(prog);
  const select = (i: number | null) => { setSel(i); if (i !== null) { setPlaying(false); setProg(NR + 1); } };

  // side view geometry
  const AXY = 118, LX = 122, IX = 300, RP = 78, tanA = 0.16 * cs.H, G = 36 / maxE;
  const yImg = AXY - tanA * (IX - LX);
  const land = (i: number) => yImg - eps[i] * G;
  const rayPts = (i: number): [number, number][] => {
    const yL = AXY - rhoOf(i) * RP, yl = land(i);
    const ex = 334, ye = yl + ((yl - yL) / (IX - LX)) * (ex - IX);
    return [[8, yL + tanA * (LX - 8)], [LX, yL], [IX, yl], [ex, ye]];
  };
  const cut = (pts: [number, number][], u: number) => {
    const segs = pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]));
    let s = u * segs.reduce((a, b) => a + b, 0);
    const out: [number, number][] = [pts[0]];
    for (let k = 0; k < segs.length; k++) {
      if (s >= segs[k]) { out.push(pts[k + 1]); s -= segs[k]; continue; }
      const t = s / segs[k]; out.push([pts[k][0] + t * (pts[k + 1][0] - pts[k][0]), pts[k][1] + t * (pts[k + 1][1] - pts[k][1])]); break;
    }
    return out;
  };
  const shown = (i: number) => sel !== null || i < done;
  const flying = sel === null && done < NR ? done : -1;

  // plot geometry
  const PL = 44, PR = 258, PT = 14, PB = 196;
  const PX = (r: number) => PL + ((r + 1) / 2) * (PR - PL), PY = (e: number) => (PT + PB) / 2 - (e / scale) * ((PB - PT) / 2);
  const ghost = sampleFan((r) => fanT(cs.c, cs.H, r), 81);
  const ghostD = ghost.x.map((r, k) => `${k ? 'L' : 'M'}${PX(r).toFixed(1)},${PY(ghost.y[k]).toFixed(1)}`).join('');
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * 270;
    if (x < PL - 8 || x > PR + 8) return;
    const r = Math.max(-1, Math.min(1, ((x - PL) / (PR - PL)) * 2 - 1));
    select(Math.round(((r + 1) / 2) * (NR - 1)));
  };
  const si = sel ?? (flying >= 0 ? flying : null);

  return (
    <div ref={box} className="rf-lab">
      <div className="row tight">
        <Segmented small value={id} onChange={(v) => { setId(v as BuildId); setProg(0); setSel(null); setPlaying(true); }} options={(Object.keys(BUILD) as BuildId[]).map((k) => ({ value: k, label: BUILD[k].label }))} />
        <button className="btn" onClick={() => { if (playing) setPlaying(false); else { setSel(null); if (prog >= NR) setProg(0); setPlaying(true); } }}>{playing ? '❚❚ Pause' : '▶ Trace the rays'}</button>
      </div>
      <div className="rf-two">
        <Fig schematic caption={<>Side view of the <b>tangential</b> (meridional) section: parallel rays from {cs.H ? 'an off-axis' : 'an on-axis'} object point pass the pupil at height ρ<sub>y</sub> (color: blue −1 … gray 0 … orange +1) and reach the image plane. Where each lands, relative to the ideal image point, is ε<sub>y</sub>.</>}>
          <svg viewBox="0 0 340 236" role="img" aria-label="side view of rays focusing onto the image plane">
            <line x1={4} y1={AXY} x2={336} y2={AXY} className="rf-axis" />
            <ellipse cx={LX} cy={AXY} rx={7} ry={RP + 8} className="rf-glass" />
            <line x1={LX} y1={AXY - RP - 18} x2={LX} y2={AXY - RP - 9} className="rf-stop" /><line x1={LX} y1={AXY + RP + 9} x2={LX} y2={AXY + RP + 18} className="rf-stop" />
            <text x={LX} y={AXY - RP - 22} textAnchor="middle" className="rf-tiny">pupil (ρ<tspan dy="2" fontSize="7">y</tspan><tspan dy="-2"> = +1 at top)</tspan></text>
            <line x1={IX} y1={20} x2={IX} y2={224} className="rf-plane" />
            <text x={IX - 3} y={232} textAnchor="end" className="rf-tiny">image plane</text>
            {eps.map((_, i) => {
              if (!shown(i) && i !== flying) return null;
              const pts = i === flying ? cut(rayPts(i), Math.min(1, frac * 1.25)) : rayPts(i);
              const on = si === i;
              return <polyline key={i} points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={rhoColor(rhoOf(i))} strokeWidth={on ? 2.6 : 1} opacity={si !== null && !on ? 0.45 : 0.95} />;
            })}
            <line x1={IX - 7} x2={IX + 7} y1={yImg} y2={yImg} className="rf-ideal" /><line x1={IX} x2={IX} y1={yImg - 7} y2={yImg + 7} className="rf-ideal" />
            <text x={IX - 6} y={yImg - 9} textAnchor="end" className="rf-tiny rf-halo">ideal point</text>
            {si !== null && shown(si) && (
              <g>
                <line x1={IX + 14} x2={IX + 14} y1={yImg} y2={land(si)} className="rf-eps" />
                <line x1={IX + 10} x2={IX + 18} y1={land(si)} y2={land(si)} className="rf-eps" />
                <text x={IX + 20} y={(yImg + land(si)) / 2 + 3} className="rf-small rf-strong">ε<tspan dy="2" fontSize="7">y</tspan></text>
                <circle cx={LX} cy={AXY - rhoOf(si) * RP} r={3.5} fill={rhoColor(rhoOf(si))} />
                <text x={LX - 10} y={AXY - rhoOf(si) * RP + 3} textAnchor="end" className="rf-small rf-strong">ρ<tspan dy="2" fontSize="7">y</tspan><tspan dy="-2"> = {rhoOf(si).toFixed(1)}</tspan></text>
              </g>
            )}
          </svg>
        </Fig>
        <Fig caption={<>The <T id="ray-fan">ray fan</T> plot. Each dot is one ray: across, <b>which ray</b> (where it crossed the pupil); up and down, <b>how far it missed</b> (µm, at the same scale for both signs). Hover or drag over the plot to pick a ray.</>}>
          <svg viewBox="0 0 270 236" role="img" aria-label="ray fan plot being drawn" className="rf-pick"
            onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); }} onPointerDown={pick}>
            <rect x={PL} y={PT} width={PR - PL} height={PB - PT} className="rf-plotbox" />
            {[-1, -0.5, 0.5, 1].map((r) => <line key={r} x1={PX(r)} x2={PX(r)} y1={PT} y2={PB} className="rf-gridline" />)}
            {[-1, -0.5, 0.5, 1].map((f) => <line key={f} x1={PL} x2={PR} y1={PY(f * scale)} y2={PY(f * scale)} className="rf-gridline" />)}
            <line x1={PL} x2={PR} y1={PY(0)} y2={PY(0)} className="rf-zero" /><line x1={PX(0)} x2={PX(0)} y1={PT} y2={PB} className="rf-zero" />
            {(done >= NR || sel !== null) && <path d={ghostD} fill="none" className="rf-ghost" />}
            {eps.map((e, i) => (shown(i) || (i === flying && frac > 0.8)) && <circle key={i} cx={PX(rhoOf(i))} cy={PY(e)} r={si === i ? 5 : 3.3} fill={rhoColor(rhoOf(i))} className={si === i ? 'rf-seldot' : undefined} />)}
            {si !== null && (shown(si) || frac > 0.8) && (
              <g className="rf-guide">
                <line x1={PX(rhoOf(si))} x2={PX(rhoOf(si))} y1={PB} y2={PY(eps[si])} /><line x1={PL} x2={PX(rhoOf(si))} y1={PY(eps[si])} y2={PY(eps[si])} />
              </g>
            )}
            <text x={PL - 4} y={PY(scale) + 3} textAnchor="end" className="rf-tiny">+{fmt(scale)}</text>
            <text x={PL - 4} y={PY(0) + 3} textAnchor="end" className="rf-tiny">0</text>
            <text x={PL - 4} y={PY(-scale) + 3} textAnchor="end" className="rf-tiny">−{fmt(scale)}</text>
            <text x={PX(-1)} y={PB + 11} textAnchor="middle" className="rf-tiny">−1</text><text x={PX(0)} y={PB + 11} textAnchor="middle" className="rf-tiny">0</text><text x={PX(1)} y={PB + 11} textAnchor="middle" className="rf-tiny">+1</text>
            <text x={(PL + PR) / 2} y={PB + 24} textAnchor="middle" className="rf-small">ρ<tspan dy="2" fontSize="7">y</tspan><tspan dy="-2">: which ray (pupil position)</tspan></text>
            <text transform={`translate(11,${(PT + PB) / 2}) rotate(-90)`} textAnchor="middle" className="rf-small">ε<tspan dy="2" fontSize="7">y</tspan><tspan dy="-2"> (µm): how far it misses</tspan></text>
          </svg>
        </Fig>
      </div>
      <Slider label={<>Pick a ray: ρ<sub>y</sub></>} min={-1} max={1} step={0.1} value={si !== null ? rhoOf(si) : 0} onChange={(v) => select(Math.round(((v + 1) / 2) * (NR - 1)))} />
      <p className="rf-readout">
        {si !== null
          ? <>Ray at ρ<sub>y</sub> = {rhoOf(si).toFixed(1)} ({rhoOf(si) > 0 ? 'upper' : rhoOf(si) < 0 ? 'lower' : 'center'} part of the pupil) lands at ε<sub>y</sub> = <b>{fmt(eps[si])} µm</b>, {sign(eps[si], 'above the ideal point', 'below the ideal point')}. </>
          : <>Rays are traced one at a time, from the bottom edge of the pupil (ρ<sub>y</sub> = −1) to the top edge (+1). </>}
        {cs.note}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ 2. tangential and sagittal */

type TsHi = 'both' | 'tangential' | 'sagittal';
/** Oblique 3D view of the pupil, the meridional plane and the two fans. */
export function TanSagFig() {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [view, setView] = useState(0.75);
  const [spin, setSpin] = useState(!reduce);
  const [hi, setHi] = useState<TsHi>('both');
  const ph = useRef(0);
  useLoop(spin && inView, (dt) => { ph.current += dt * 0.45; setView(0.5 + 0.48 * Math.sin(ph.current)); });
  const beta = (32 * Math.PI) / 180, k = view * 0.95;
  const P = (x: number, y: number, z: number): [number, number] => [70 + z * 1.08 - x * Math.cos(beta) * k, 128 - y + x * Math.sin(beta) * k];
  const pts = (a: [number, number, number][]) => a.map((p) => P(...p).map((v) => v.toFixed(1)).join(',')).join(' ');
  const R = 58, Zi = 200, yI = 46, tanA = yI / Zi;
  const circle = Array.from({ length: 49 }, (_, i) => { const t = (2 * Math.PI * i) / 48; return [R * Math.cos(t), R * Math.sin(t), 0] as [number, number, number]; });
  const fan = (dir: 'T' | 'S') => [-1, -0.75, -0.5, -0.25, 0.25, 0.5, 0.75, 1].map((r) => {
    const x = dir === 'S' ? r * R : 0, y = dir === 'T' ? r * R : 0;
    return [[x, y - 40 * tanA, -40], [x, y, 0], [0, yI, Zi]] as [number, number, number][];
  });
  const showT = hi !== 'sagittal', showS = hi !== 'tangential';
  return (
    <div ref={box} className="rf-lab">
      <div className="row tight">
        <Segmented small value={hi} onChange={(v) => setHi(v as TsHi)} options={[{ value: 'both', label: 'Both fans' }, { value: 'tangential', label: 'Tangential' }, { value: 'sagittal', label: 'Sagittal' }]} />
        <button className="btn" onClick={() => setSpin(!spin)}>{spin ? '❚❚ Hold view' : '▶ Turn view'}</button>
      </div>
      <Fig schematic wide note="Schematic drawing, not to scale; the rays are drawn as if the lens were perfect." caption={<>The <b>tangential</b> (meridional) fan, purple, lies in the plane that contains the optical axis and the off-axis object point (shaded). The <b>sagittal</b> fan, green, crosses the pupil at right angles to it. Here the field point is on +y, so the tangential fan runs along ρ<sub>y</sub> and the sagittal fan along ρ<sub>x</sub>. Turn the view to a pure side view and the sagittal fan collapses into one line: a side view can only show the tangential fan.</>}>
        <svg viewBox="-20 0 350 220" role="img" aria-label="tangential and sagittal ray fans in three dimensions">
          <polygon points={pts([[0, -74, -46], [0, 80, -46], [0, 80, Zi + 18], [0, -74, Zi + 18]])} className="rf-meridional" />
          <line x1={P(0, 0, -50)[0]} y1={P(0, 0, -50)[1]} x2={P(0, 0, Zi + 30)[0]} y2={P(0, 0, Zi + 30)[1]} className="rf-axis" />
          <polygon points={pts([[-48, -40, Zi], [48, -40, Zi], [48, 70, Zi], [-48, 70, Zi]])} className="rf-imgplane" />
          <polyline points={pts(circle)} className="rf-pupil" />
          {showS && fan('S').map((f, i) => <polyline key={'s' + i} points={pts(f)} className="rf-fan-s" />)}
          {showT && fan('T').map((f, i) => <polyline key={'t' + i} points={pts(f)} className="rf-fan-t" />)}
          {showS && <polyline points={pts([[-R, 0, 0], [R, 0, 0]])} className="rf-line-s" />}
          {showT && <polyline points={pts([[0, -R, 0], [0, R, 0]])} className="rf-line-t" />}
          <polyline points={pts([[0, -40 * tanA, -40], [0, 0, 0], [0, yI, Zi]])} className="rf-chief" />
          <circle cx={P(0, yI, Zi)[0]} cy={P(0, yI, Zi)[1]} r={3.2} className="rf-imgpt" />
          <text x={P(0, yI, Zi)[0] - 4} y={P(0, yI, Zi)[1] - 9} textAnchor="end" className="rf-small">image point (field on +y)</text>
          {showT && <text x={P(0, R, 0)[0] + 4} y={P(0, R, 0)[1] - 4} className="rf-small rf-t">ρ<tspan dy="2" fontSize="7">y</tspan><tspan dy="-2">: tangential</tspan></text>}
          {showS && <text x={P(R, 0, 0)[0] - 4} y={P(R, 0, 0)[1] + 12} textAnchor="end" className="rf-small rf-s">ρ<tspan dy="2" fontSize="7">x</tspan><tspan dy="-2">: sagittal</tspan></text>}
          <text x={P(0, -74, -46)[0] + 2} y={P(0, -74, -46)[1] + 12} className="rf-tiny">meridional plane (axis + field point)</text>
          <text x={P(0, 0, Zi + 30)[0] - 2} y={P(0, 0, Zi + 30)[1] + 11} textAnchor="end" className="rf-tiny">optical axis</text>
          <text x={P(0, -R, 0)[0]} y={P(0, -R, 0)[1] + 12} textAnchor="middle" className="rf-tiny">pupil</text>
        </svg>
      </Fig>
      <Slider label="View: side → oblique" min={0} max={1} step={0.01} value={view} onChange={(v) => { setSpin(false); setView(v); }} />
    </div>
  );
}

const TS_CASES: { id: string; label: string; c: Coeffs }[] = [
  { id: 'spherical', label: 'Spherical', c: { W040: 0.5 } },
  { id: 'coma', label: 'Coma', c: { W131: 0.5 } },
  { id: 'astigmatism', label: 'Astigmatism', c: { W222: 0.5 } },
  { id: 'field-curvature', label: 'Field curvature', c: { W220: 0.5 } },
  { id: 'distortion', label: 'Distortion', c: { W311: 0.8 } },
];
const TS_NOTES: Record<string, string> = {
        spherical: 'Spherical aberration is rotationally symmetric: the tangential and sagittal fans are the same S-curve.',
        coma: 'Tangential: a U, εy = −3K·W131·H·ρy². Sagittal: εx is zero everywhere, but the sagittal rays still miss in y (dashed), by exactly one third as much: the 3 : 1 ratio of coma.',
        astigmatism: 'The tangential rays see an extra focus error; the sagittal rays do not (with W222 alone, the sagittal fan is flat). Two different slopes = two different foci.',
        'field-curvature': 'Both fans have the same slope: the whole image surface is curved, so at this field the plane is out of focus equally for both sections.',
        distortion: 'Only the tangential fan (the field direction) is shifted; the sagittal εx is zero. The shift is the same for every ray: no blur.',
      };

/** The two plots of one aberration side by side, with the sagittal εy shown dashed. */
export function TanSagPlots() {
  const [id, setId] = useState('coma');
  const cs = TS_CASES.find((c) => c.id === id)!;
  const t = sampleFan((r) => fanT(cs.c, 1, r)), s = sampleFan((r) => fanS(cs.c, 1, r)), sy = sampleFan((r) => fanSy(cs.c, 1, r));
  const sc = niceScale(Math.max(...t.y.map(Math.abs), ...s.y.map(Math.abs), ...sy.y.map(Math.abs), 1e-6) * 1.05);
  const syNonZero = sy.y.some((v) => Math.abs(v) > 1e-9);
  return (
    <div className="rf-lab">
      <Segmented small value={id} onChange={setId} options={TS_CASES.map((c) => ({ value: c.id, label: c.label }))} />
      <div className="rf-two">
        <LinePlot height={190} yRange={[-sc, sc]} xRange={[-1, 1]} title="Tangential fan" xLabel="ρy (tangential pupil coordinate)" yLabel="εy (µm)" series={[{ x: t.x, y: t.y, label: 'εy', color: '#7b5cc4', width: 2 }]} legend="none" />
        <LinePlot height={190} yRange={[-sc, sc]} xRange={[-1, 1]} title="Sagittal fan" xLabel="ρx (sagittal pupil coordinate)" yLabel="εx (µm)"
          series={[{ x: s.x, y: s.y, label: 'εx (plotted)', color: '#1a9e57', width: 2 }, ...(syNonZero ? [{ x: sy.x, y: sy.y, label: 'εy (not usually plotted)', color: '#1a9e57', dash: '5 4', width: 1.4 }] : [])]} legend="bl" />
      </div>
      <p className="rf-readout">{TS_NOTES[id]}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 3. gallery and quiz */

export function SignatureGallery() {
  const scale = useMemo(() => niceScale(Math.max(...GALLERY.flatMap((g) => [0, 0.5, 1].flatMap((r) => [Math.abs(fanT(g.coeffs, g.H, r)), Math.abs(fanT(g.coeffs, g.H, -r))])))), []);
  return (
    <div className="rf-gallery">
      {GALLERY.map((g) => (
        <div key={g.id} className="rf-card">
          <h4><T id={g.glossary}>{g.name}</T> <span className="muted small">{g.id === 'mix' ? 'W040 + W131 + W222 + W020' : g.key}</span></h4>
          <div className="rf-card-figs">
            <MiniFan title="Tangential εy(ρy)" scale={scale} curves={[{ f: (r) => fanT(g.coeffs, g.H, r), color: '#7b5cc4' }]} airy />
            <MiniFan title="Sagittal εx(ρx)" scale={scale} curves={[{ f: (r) => fanS(g.coeffs, g.H, r), color: '#1a9e57' }, ...(g.id === 'coma' || g.id === 'distortion' || g.id === 'mix' ? [{ f: (r: number) => fanSy(g.coeffs, g.H, r), color: '#1a9e57', dash: true, width: 1.1 }] : [])]} airy />
            <MiniSpot title="Spot diagram" c={g.coeffs} H={g.H} half={PSF_HALF} />
            <MiniPsf title="PSF" c={g.coeffs} H={g.H} />
          </div>
          <p className="rf-tell">{g.tell}</p>
        </div>
      ))}
    </div>
  );
}

const QUIZ_LABEL: Record<QuizId, string> = { defocus: 'Defocus', distortion: 'Distortion', spherical: 'Spherical aberration', coma: 'Coma', astigmatism: 'Astigmatism', 'field-curvature': 'Field curvature' };

export function FanQuizGame() {
  const [q, setQ] = useState<FanQuiz>(() => makeFanQuiz(Math.random));
  const [ans, setAns] = useState<QuizId | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const scale = useMemo(() => niceScale(Math.max(...[-1, -0.5, 0, 0.5, 1].flatMap((r) => [Math.abs(fanT(q.coeffs, 1, r)), Math.abs(fanS(q.coeffs, 1, r))]), 1e-6) * 1.1), [q]);
  const choose = (o: QuizId) => { if (ans) return; setAns(o); setScore((s) => ({ right: s.right + (o === q.id ? 1 : 0), total: s.total + 1 })); };
  return (
    <div className="rf-quiz">
      <div className="rf-quiz-head"><b>Name that fan</b><span className="muted small">Score {score.right} / {score.total}</span></div>
      <p className="small">One primary aberration, random size and sign. The plots show the tangential and sagittal fans on axis (H = 0) and at full field (H = 1), all at ±{fmt(scale)} µm.</p>
      <div className="rf-quiz-figs">
        <MiniFan title="On axis: tangential" scale={scale} curves={[{ f: (r) => fanT(q.coeffs, 0, r), color: '#7b5cc4' }]} w={140} />
        <MiniFan title="On axis: sagittal" scale={scale} curves={[{ f: (r) => fanS(q.coeffs, 0, r), color: '#1a9e57' }]} w={140} />
        <MiniFan title="Full field: tangential" scale={scale} curves={[{ f: (r) => fanT(q.coeffs, 1, r), color: '#7b5cc4' }]} w={140} />
        <MiniFan title="Full field: sagittal" scale={scale} curves={[{ f: (r) => fanS(q.coeffs, 1, r), color: '#1a9e57' }]} w={140} />
      </div>
      <div className="rf-quiz-options">
        {q.options.map((o) => (
          <button key={o} className={`btn ${ans ? (o === q.id ? 'rf-right' : o === ans ? 'rf-wrong' : '') : ''}`} disabled={!!ans && o !== ans && o !== q.id} onClick={() => choose(o)}>{QUIZ_LABEL[o]}</button>
        ))}
      </div>
      {ans && (
        <div className={`rf-feedback ${ans === q.id ? 'rf-good' : 'rf-bad'}`} role="status">
          <b>{ans === q.id ? 'Correct.' : `Not quite: this is ${QUIZ_LABEL[q.id].toLowerCase()}.`}</b> {QUIZ_WHY[q.id]}
          <div><button className="btn primary" onClick={() => { setQ(makeFanQuiz(Math.random, q.id)); setAns(null); }}>Next fan →</button></div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ 4. focus */

const FOCUS_BASES: Record<string, { label: string; W040: number }> = {
  perfect: { label: 'Perfect lens', W040: 0 },
  sa: { label: 'Spherical 0.5 λ', W040: 0.5 },
  sa2: { label: 'Spherical 1 λ', W040: 1 },
};

export function FocusLab() {
  const [base, setBase] = useState('sa');
  const [dz, setDz] = useState(0);
  const w040 = FOCUS_BASES[base].W040;
  const c = useMemo(() => ({ W040: w040, W020: w020FromDz(dz) }), [w040, dz]);
  const foci = sphericalFoci(w040);
  const dzOf = (w: number) => Math.round(dzFromW020(w));
  const range: [number, number] = [-240, 90];
  const curve = useMemo(() => {
    const x: number[] = [], y: number[] = [];
    for (let z = range[0]; z <= range[1]; z += 2) { x.push(z); y.push(rmsSpot({ W040: w040, W020: w020FromDz(z) }, 0).rms); }
    return { x, y };
  }, [w040]); // eslint-disable-line react-hooks/exhaustive-deps
  const fan = sampleFan((r) => fanT(c, 0, r)), fan0 = sampleFan((r) => fanT({ W040: w040 }, 0, r));
  const spot = rmsSpot(c, 0), wrms = rmsWave(c, 0), strehl = Math.exp(-((2 * Math.PI * wrms) ** 2));
  const jumps = w040 ? [
    { label: 'Paraxial focus', z: 0 }, { label: 'Smallest RMS wavefront', z: dzOf(foci.minRmsWave) },
    { label: 'Smallest RMS spot', z: dzOf(foci.minRmsSpot) }, { label: 'Smallest circle', z: dzOf(foci.leastCircle) }, { label: 'Marginal focus', z: dzOf(foci.marginal) },
  ] : [{ label: 'Focus', z: 0 }];
  return (
    <div className="rf-lab">
      <div className="row tight">
        <Segmented small value={base} onChange={(v) => { setBase(v); setDz(0); }} options={Object.entries(FOCUS_BASES).map(([k, v]) => ({ value: k, label: v.label }))} />
      </div>
      <Slider label="Focus shift Δz" unit="µm" min={range[0]} max={range[1]} step={1} value={dz} onChange={setDz} info="Moving the observation plane along the axis. Positive Δz = farther from the lens. In waves of defocus, W020 = NA² Δz / (2λ)." />
      <div className="row tight">{jumps.map((j) => <button key={j.label} className={`btn ${dz === j.z ? 'primary' : ''}`} onClick={() => setDz(j.z)}>{j.label}</button>)}</div>
      <div className="rf-two">
        <LinePlot height={210} xRange={[-1, 1]} yRange={[-30, 30]} title="Tangential ray fan (on axis)" xLabel="ρy" yLabel="εy (µm)" legend="tl"
          hlines={[{ y: AIRY, color: 'var(--muted)', label: 'Airy radius' }, { y: -AIRY, color: 'var(--muted)' }]}
          series={[{ x: fan.x, y: fan.y, label: `Δz = ${dz} µm`, color: 'var(--accent)', width: 2.2 }, ...(dz !== 0 ? [{ x: fan0.x, y: fan0.y, label: 'paraxial focus', color: 'var(--muted)', dash: '4 3' } as Series] : [])]} />
        <LinePlot height={210} xRange={range} title="RMS spot radius through focus" xLabel="Δz (µm)" yLabel="RMS spot (µm)" legend="none"
          vlines={[{ x: dz, color: 'var(--accent)', dash: '0', label: 'now' }, ...(w040 ? [{ x: dzOf(foci.minRmsSpot), color: 'var(--good)', label: 'best' }] : [])]}
          hlines={[{ y: AIRY, color: 'var(--muted)', label: 'Airy radius' }]}
          series={[{ x: curve.x, y: curve.y, label: 'RMS spot', color: '#d9532c', width: 2 }]} />
      </div>
      <div className="row rf-stats">
        <span>W020 = <b>{fmt(c.W020)} λ</b></span>
        <span>RMS spot <b>{fmt(spot.rms)} µm</b> ({fmt(spot.rms / AIRY)} × Airy radius)</span>
        <span>RMS wavefront <b>{fmt(wrms)} λ</b></span>
        <span>Strehl ≈ <b>{fmt(strehl)}</b> <span className="muted">(Maréchal)</span></span>
        <MiniSpot c={c} H={0} half={30} size={92} rings={8} />
      </div>
      <p className="rf-readout">
        {w040 === 0
          ? 'With a perfect lens, focusing only rotates a straight line about the center: the line is flat at focus and gets steeper on both sides.'
          : <>Spherical aberration alone is the S-curve. A focus shift adds a straight line (−2K·W020·ρ), which rotates the S about the center. At the smallest RMS spot (W020 = −4/3·W040) the curve is the classic tilted S: the center slope and the edge bend balance each other. At marginal focus the edge rays reach zero but the middle rays now miss.</>}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ 5. a design-program plot */

const FIELDS = [{ H: 0, label: 'On axis (0 field)' }, { H: 0.7, label: '0.7 field' }, { H: 1, label: 'Full field' }];
const SPEC_SLIDERS: { key: keyof DesignSpec; label: string; min: number; max: number }[] = [
  { key: 'W040', label: 'Spherical W040', min: -1.5, max: 1.5 },
  { key: 'W131', label: 'Coma W131', min: -1, max: 1 },
  { key: 'W222', label: 'Astigmatism W222', min: -1, max: 1 },
  { key: 'W220', label: 'Field curvature W220', min: -1, max: 1 },
  { key: 'W020', label: 'Focus W020', min: -2, max: 2 },
  { key: 'axial', label: 'Axial color (F − C)', min: -3, max: 3 },
  { key: 'lateral', label: 'Lateral color (F − C)', min: -1.5, max: 1.5 },
  { key: 'sphero', label: 'Spherochromatism', min: -1, max: 1 },
];

export function DesignPlot() {
  const [preset, setPreset] = useState<keyof typeof DESIGN_PRESETS>('singlet');
  const [spec, setSpec] = useState<DesignSpec>({ ...DESIGN_PRESETS.singlet.spec });
  const [showAiry, setShowAiry] = useState(true);
  const fans = useMemo(() => FIELDS.map((f) => designFans(spec, f.H)), [spec]);
  const maxAbs = Math.max(...fans.flatMap((fl) => fl.flatMap((l) => [...l.T.y, ...l.S.y].map(Math.abs))), 1e-6);
  const scale = niceScale(maxAbs);
  const rd = colorReadouts(spec);
  const hl = showAiry && AIRY < scale ? [{ y: AIRY, color: 'var(--muted)', label: 'Airy' }, { y: -AIRY, color: 'var(--muted)' }] : [];
  const verdict = maxAbs < AIRY ? 'every curve stays inside ± the Airy radius: close to diffraction-limited' : maxAbs < 3 * AIRY ? 'the curves leave the Airy band by a few times: visible but modest blur; check the RMS spot or MTF' : 'the curves are many Airy radii tall: geometric blur dominates and diffraction hardly matters';
  return (
    <div className="rf-lab">
      <div className="row tight">
        <Segmented small value={preset} onChange={(v) => { setPreset(v as keyof typeof DESIGN_PRESETS); setSpec({ ...DESIGN_PRESETS[v as keyof typeof DESIGN_PRESETS].spec }); }}
          options={(Object.keys(DESIGN_PRESETS) as (keyof typeof DESIGN_PRESETS)[]).map((k) => ({ value: k, label: DESIGN_PRESETS[k].label }))} />
        <label className="small"><input type="checkbox" checked={showAiry} onChange={(e) => setShowAiry(e.target.checked)} /> show ± Airy radius</label>
      </div>
      <details className="rf-details">
        <summary>Adjust the aberrations (waves at 550 nm)</summary>
        <div className="rf-sliders">
          {SPEC_SLIDERS.map((s) => <Slider key={s.key} label={s.label} min={s.min} max={s.max} step={0.01} value={spec[s.key]} onChange={(v) => setSpec({ ...spec, [s.key]: v })} />)}
        </div>
      </details>
      <div className="rf-design-head">
        <span><span className="rf-badge">1</span> Maximum scale <b>± {fmt(scale)} µm</b></span>
        {LINES.map((l) => <span key={l.id} className="rf-key"><i style={{ background: l.color }} />{l.name}{l.id === 'd' ? ' (primary)' : ''}</span>)}
      </div>
      <div className="rf-design">
        {FIELDS.map((f, fi) => (
          <div key={f.H} className="rf-design-row">
            <div className="rf-design-label">{f.label}</div>
            <LinePlot height={140} xRange={[-1, 1]} yRange={[-scale, scale]} title={`${f.label}: tangential`} xLabel="ρy" yLabel="εy µm" legend="none" hlines={hl}
              series={fans[fi].map((l) => ({ x: l.T.x, y: l.T.y, color: l.line.color, label: l.line.id, width: 1.6 }))} />
            <LinePlot height={140} xRange={[-1, 1]} yRange={[-scale, scale]} title={`${f.label}: sagittal`} xLabel="ρx" yLabel="εx µm" legend="none" hlines={hl}
              series={fans[fi].map((l) => ({ x: l.S.x, y: l.S.y, color: l.line.color, label: l.line.id, width: 1.6 }))} />
          </div>
        ))}
      </div>
      <ol className="rf-annot">
        <li><b>Scale.</b> All six plots share one vertical scale, ± {fmt(scale)} µm, printed once (design programs print it as "maximum scale"). Read it first: the same picture can be excellent at ± 2 µm and poor at ± 200 µm. The Airy radius here is {fmt(AIRY)} µm (f/5, 550 nm).</li>
        <li><b>Axial color.</b> On axis, the blue and red curves have different slopes through the center: each color has its own focus. F − C differ by {fmt(rd.axialEdge)} µm at the pupil edge, a focus difference of {fmt(Math.abs(rd.axialDz))} µm.</li>
        <li><b>Lateral color.</b> Off axis, the curves of different colors are shifted apart at ρ = 0 (the chief rays land in different places). At full field F − C = {fmt(rd.lateral)} µm, and 0.7 × that ({fmt(0.7 * rd.lateral)} µm) at 0.7 field: lateral color grows in proportion to the field, and is zero on axis.</li>
        <li><b>Verdict.</b> The tallest curve reaches {fmt(maxAbs)} µm, {fmt(maxAbs / AIRY)} × the Airy radius: {verdict}.</li>
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ 6. OPD fan versus ray fan */

const OPD_CASES: { id: string; label: string; c: Coeffs; deg: string }[] = [
  { id: 'defocus', label: 'Defocus', c: { W020: 0.5 }, deg: 'W ∝ ρ² (parabola) → ε ∝ ρ (line)' },
  { id: 'spherical', label: 'Spherical', c: { W040: 0.5 }, deg: 'W ∝ ρ⁴ → ε ∝ ρ³ (S-curve)' },
  { id: 'balanced', label: 'Spherical + focus', c: { W040: 0.5, W020: -0.5 }, deg: 'W ∝ ρ⁴ − ρ² (W shape) → ε ∝ 2ρ³ − ρ (tilted S)' },
  { id: 'coma', label: 'Coma', c: { W131: 0.5 }, deg: 'W ∝ ρ³ (odd cubic) → ε ∝ ρ² (U)' },
  { id: 'distortion', label: 'Distortion', c: { W311: 0.8 }, deg: 'W ∝ ρ (tilted line) → ε constant' },
];

export function OpdVsRay() {
  const [id, setId] = useState('spherical');
  const [r0, setR0] = useState(0.7);
  const cs = OPD_CASES.find((c) => c.id === id)!;
  const opd = sampleFan((r) => opdT(cs.c, 1, r)), ray = sampleFan((r) => fanT(cs.c, 1, r));
  const h = 1e-4, slope = (opdT(cs.c, 1, r0 + h) - opdT(cs.c, 1, r0 - h)) / (2 * h), w0 = opdT(cs.c, 1, r0);
  const tan = { x: [r0 - 0.35, r0 + 0.35], y: [w0 - 0.35 * slope, w0 + 0.35 * slope] };
  const e0 = fanT(cs.c, 1, r0);
  const ws = niceScale(Math.max(...opd.y.map(Math.abs), 1e-6) * 1.1), es = niceScale(Math.max(...ray.y.map(Math.abs), 1e-6) * 1.1);
  return (
    <div className="rf-lab">
      <Segmented small value={id} onChange={setId} options={OPD_CASES.map((c) => ({ value: c.id, label: c.label }))} />
      <Slider label="Pupil point ρy" min={-1} max={1} step={0.01} value={r0} onChange={setR0} />
      <div className="rf-two">
        <LinePlot height={190} xRange={[-1, 1]} yRange={[-ws, ws]} title="OPD fan: wavefront error W (waves)" xLabel="ρy" yLabel="W (λ)" legend="none" vlines={[{ x: r0, color: 'var(--muted)' }]}
          series={[{ x: opd.x, y: opd.y, color: '#7b5cc4', width: 2 }, { x: tan.x, y: tan.y, color: '#d9532c', width: 1.6, dash: '5 3' }, { x: [r0], y: [w0], scatter: true, width: 4, color: '#d9532c' }]} />
        <LinePlot height={190} xRange={[-1, 1]} yRange={[-es, es]} title="Ray fan: εy (µm)" xLabel="ρy" yLabel="εy (µm)" legend="none" vlines={[{ x: r0, color: 'var(--muted)' }]}
          series={[{ x: ray.x, y: ray.y, color: 'var(--accent)', width: 2 }, { x: [r0], y: [e0], scatter: true, width: 4, color: '#d9532c' }]} />
      </div>
      <p className="rf-readout">At ρ<sub>y</sub> = {r0.toFixed(2)} the wavefront's slope (dashed tangent) is <b>{fmt(slope)} waves per unit ρ</b>. Multiply by −λ/NA′ = −{fmt(K)} µm: ε<sub>y</sub> = <b>{fmt(e0)} µm</b>, the dot on the right. {cs.deg}: one power of ρ is lost in the derivative.</p>
    </div>
  );
}
