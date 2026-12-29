/**
 * Simple labeled schematics for the glossary and lessons: what a chief ray, a pupil, the field
 * coordinate H or the pupil coordinates (ρ, θ) look like. These are drawings, not ray traces; each
 * one says so in its caption. Colors follow the theme through CSS classes (.fig …).
 */
import { MagnificationTypesFig } from './planes';
import { useState, type ReactNode } from 'react';
import { Slider } from '../ui/controls';
import { airy, mtfDiffractionLimited } from '../engine/fourier';
import { DistortionGrid } from './glossary';
import { MORE_FIGURES } from './figures2';
import { F as PAIRS } from './lookalikes/figs';
import { CARDS } from './targets/data';
import { SlidePic } from './targets/views';
import { SPACE_FIGURES } from './space/spaceFigures';
import { designPair, mtfOf } from './mtfResolutionLogic';

type P = [number, number];
const AX = 80; // optical axis height in the 340 × 160 side views

/** A ray drawn through points, with an arrowhead on one segment. */
function Ray({ pts, cls, head = 0, dash }: { pts: P[]; cls: string; head?: number; dash?: boolean }) {
  const [a, b] = [pts[head], pts[head + 1]];
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const h = (d: number, s: number) => `${mx + 7 * Math.cos(ang + s * 0.42) * d},${my + 7 * Math.sin(ang + s * 0.42) * d}`;
  return (
    <g className={cls}>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" strokeDasharray={dash ? '4 3' : undefined} />
      <polygon points={`${mx},${my} ${h(-1, 1)} ${h(-1, -1)}`} className="head" />
    </g>
  );
}
const Lens = ({ x, h = 55 }: { x: number; h?: number }) => <ellipse cx={x} cy={AX} rx={6} ry={h} className="lens" />;
const Stop = ({ x, gap, len = 14, cls = 'stop' }: { x: number; gap: number; len?: number; cls?: string }) => (
  <g className={cls}><line x1={x} y1={AX - gap - len} x2={x} y2={AX - gap} /><line x1={x} y1={AX + gap} x2={x} y2={AX + gap + len} /></g>
);
const Axis = ({ x1 = 8, x2 = 332 }: { x1?: number; x2?: number }) => <line x1={x1} y1={AX} x2={x2} y2={AX} className="axis" />;
const T = ({ x, y, children, a = 'start', cls = '' }: { x: number; y: number; children: ReactNode; a?: 'start' | 'middle' | 'end'; cls?: string }) => <text x={x} y={y} textAnchor={a} className={cls}>{children}</text>;
const Dot = ({ x, y, cls = '' }: { x: number; y: number; cls?: string }) => <circle cx={x} cy={y} r={3} className={`dot ${cls}`} />;
/** Where a line through a and b reaches x. */
const atX = (a: P, b: P, x: number): P => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];

/** `pad` widens the frame [left, right, top, bottom] where a label needs room beyond the drawing. */
function Fig({ children, caption, h = 160, label, pad: [l, r, t, b] = [0, 0, 0, 0] }: { children: ReactNode; caption: ReactNode; h?: number; label: string; pad?: [number, number, number, number] }) {
  return (
    <figure className="fig">
      <svg viewBox={`${-l} ${-t} ${340 + l + r} ${h + t + b}`} role="img" aria-label={label}>{children}</svg>
      <figcaption>{caption} <span className="fig-kind">Schematic, not to scale.</span></figcaption>
    </figure>
  );
}

export function ChiefMarginalFig() {
  const obj: P = [24, 34], ax: P = [24, AX], L = 170, img = 306;
  const chiefImg = atX(obj, [L, AX], img);
  return (
    <Fig label="Chief and marginal rays" caption={<><b className="c-mr">Marginal ray</b>: from the center of the object to the <i>edge</i> of the stop; its angle sets the NA. <b className="c-cr">Chief ray</b>: from an off-axis object point through the <i>center</i> of the stop; it sets where that point is imaged.</>}>
      <Axis />
      <Lens x={L} /><Stop x={L} gap={40} />
      <line x1={obj[0]} y1={AX} x2={obj[0]} y2={obj[1]} className="obj" /><polygon points={`${obj[0]},${obj[1] - 3} ${obj[0] - 4},${obj[1] + 6} ${obj[0] + 4},${obj[1] + 6}`} className="obj-head" />
      <line x1={img} y1={AX} x2={img} y2={chiefImg[1]} className="obj" />
      <Ray pts={[ax, [L, AX + 40], [img, AX]]} cls="mr faint" />
      <Ray pts={[ax, [L, AX - 40], [img, AX]]} cls="mr" />
      <Ray pts={[obj, [L, AX], chiefImg]} cls="cr" />
      <Dot x={ax[0]} y={ax[1]} /><Dot x={obj[0]} y={obj[1]} />
      <T x={ax[0] - 2} y={AX + 14}>axial point</T>
      <T x={obj[0] + 4} y={obj[1] - 6}>off-axis point</T>
      <T x={L} y={AX - 62} a="middle">stop</T>
      <T x={98} y={44} cls="c-mr">marginal</T>
      <T x={92} y={70} cls="c-cr">chief</T>
      <T x={img} y={AX + 52} a="middle">image</T>
    </Fig>
  );
}

export function TelecentricFig() {
  // two panels, same lens (x = 200, f = 60): stop at the lens (top) and at the back focal point F′ (bottom)
  const L = 200, F = 60, sensor = 305, h = 22, objs = [{ x: 60, c: 'far' }, { x: 130, c: 'near' }];
  const panel = (y0: number, stopX: number) => objs.map((o) => {
    const tip: P = [o.x, y0 - h];
    if (stopX === L) { const end = atX(tip, [L, y0], sensor); return { o, pts: [tip, end] as P[], end }; }
    const atLens: P = [L, y0 - h], end = atX(atLens, [stopX, y0], sensor);
    return { o, pts: [tip, atLens, end] as P[], end };
  });
  const rows = [{ y0: 52, stopX: L, title: 'Ordinary lens: stop at the lens', note: 'far object imaged smaller' }, { y0: 152, stopX: L + F, title: 'Object-side telecentric: stop at F′', note: 'same size at any distance' }];
  return (
    <Fig h={200} label="Chief rays of an ordinary lens and of an object-side telecentric lens" caption={<>Top: chief rays aim at the lens center, so a farther object makes a smaller image (perspective). Bottom: with the stop at the back focal point F′, chief rays enter parallel to the axis, so both objects make the same image. <b className="c-cr">Chief rays</b> drawn.</>}>
      {rows.map((r) => <g key={r.y0}>
        <line x1={8} y1={r.y0} x2={332} y2={r.y0} className="axis" />
        <ellipse cx={L} cy={r.y0} rx={5} ry={34} className="lens" />
        <g className="stop"><line x1={r.stopX} y1={r.y0 - 40} x2={r.stopX} y2={r.y0 - 5} /><line x1={r.stopX} y1={r.y0 + 5} x2={r.stopX} y2={r.y0 + 40} /></g>
        {panel(r.y0, r.stopX).map(({ o, pts, end }) => <g key={o.c}>
          <line x1={o.x} y1={r.y0} x2={o.x} y2={r.y0 - h} className="obj" />
          <Ray pts={pts} cls="cr" />
          <line x1={sensor} y1={r.y0} x2={sensor} y2={end[1]} className="obj" />
          <T x={o.x} y={r.y0 + 12} a="middle">{o.c}</T>
        </g>)}
        <T x={8} y={r.y0 - 36}>{r.title}</T>
        <T x={sensor + 4} y={r.y0 + 30} a="end">{r.note}</T>
      </g>)}
    </Fig>
  );
}

export function PupilsFig() {
  // Thin lenses f = 150 at x = 110 and 230, stop of radius 22 at x = 170. Imaged back through lens 1 the
  // stop appears at x = 210 (entrance pupil); imaged through lens 2 it appears at x = 130 (exit pupil),
  // both magnified 5/3. A ray aimed at the entrance-pupil edge passes the stop edge and leaves as if from
  // the exit-pupil edge: that is what "image of the stop" means.
  const L1 = 110, S = 170, L2 = 230, gap = 22, m = 5 / 3, xEP = 210, xXP = 130, src: P = [20, AX];
  const epE: P = [xEP, AX - gap * m], xpE: P = [xXP, AX - gap * m];
  const p1 = atX(src, epE, L1), p2: P = [S, AX - gap], p3 = atX(p1, p2, L2), out = atX(xpE, p3, 334);
  return (
    <Fig h={170} label="Aperture stop, entrance pupil and exit pupil" caption={<>The <b>aperture stop</b> (thick bars) is the physical opening that limits the beam. The <b className="c-ep">entrance pupil</b> is the stop as seen from the object side, through lens 1; the <b className="c-xp">exit pupil</b> is the stop as seen from the image side, through lens 2. Here both are virtual images. A ray aimed at the edge of the entrance pupil passes the edge of the stop and leaves as if it came from the edge of the exit pupil (dotted extensions).</>}>
      <Axis />
      <Lens x={L1} h={45} /><Lens x={L2} h={45} />
      <Stop x={S} gap={gap} len={18} />
      <Stop x={xEP} gap={gap * m} len={8} cls="ep" />
      <Stop x={xXP} gap={gap * m} len={8} cls="xp" />
      <Ray pts={[src, p1, p2, p3, out]} cls="mr" head={0} />
      <line x1={p1[0]} y1={p1[1]} x2={epE[0]} y2={epE[1]} className="ext c-ep-s" />
      <line x1={p3[0]} y1={p3[1]} x2={xpE[0]} y2={xpE[1]} className="ext c-xp-s" />
      <T x={S} y={AX + gap + 32} a="middle">aperture stop</T>
      <T x={xEP + 6} y={epE[1] - 12} cls="c-ep">entrance pupil</T>
      <T x={xXP - 6} y={xpE[1] - 12} a="end" cls="c-xp">exit pupil</T>
      <T x={L1} y={AX + 60} a="middle">lens 1</T><T x={L2} y={AX + 60} a="middle">lens 2</T>
      <Dot x={src[0]} y={src[1]} /><T x={src[0]} y={AX + 14}>object point</T>
    </Fig>
  );
}

export function NaFnumFig() {
  const L = 110, F = 286, D2 = 42;
  return (
    <Fig label="Numerical aperture and f-number" caption={<>A beam of diameter <b>D</b> focused at distance <b>f′</b>. The f-number is N = f′/D. The numerical aperture is NA′ = n′ sin α′, with α′ the half-angle of the cone at the focus. For an aplanatic lens with the object far away, NA′ = 1/(2N).</>}>
      <Axis />
      <Lens x={L} h={50} />
      {[-1, -0.5, 0.5, 1].map((s) => <Ray key={s} pts={[[16, AX - s * D2], [L, AX - s * D2], [F, AX]]} cls={Math.abs(s) === 1 ? 'mr' : 'mr faint'} />)}
      <line x1={30} y1={AX - D2} x2={30} y2={AX + D2} className="dim" /><T x={36} y={AX + 4}>D</T>
      <line x1={L} y1={AX + 62} x2={F} y2={AX + 62} className="dim" /><T x={(L + F) / 2} y={AX + 58} a="middle">f′</T>
      <path d={`M ${F - 46} ${AX} A 46 46 0 0 1 ${F - 46 * Math.cos(Math.atan(D2 / (F - L)))} ${AX - 46 * Math.sin(Math.atan(D2 / (F - L)))}`} className="arc" />
      <T x={F - 62} y={AX - 4}>α′</T>
      <Dot x={F} y={AX} /><T x={F + 4} y={AX + 14}>focus</T>
    </Fig>
  );
}

export function FieldFig() {
  const L = 170, img = 310;
  const pts = [0, 0.5, 1].map((H) => ({ H, o: [26, AX - 50 * H] as P }));
  return (
    <Fig pad={[20, 0, 0, 0]} label="Field of view and the normalized field coordinate H" caption={<>The <b>field</b> is the set of object points the system images. <b>H</b> says where an object point is: H = 0 at the center, H = 1 at the edge of the field (the largest field it is designed for). Each point has its own beam, here drawn by its chief ray.</>}>
      <Axis />
      <line x1={26} y1={AX + 50} x2={26} y2={AX - 50} className="plane" />
      <line x1={img} y1={AX - 50} x2={img} y2={AX + 50} className="plane" />
      <Lens x={L} h={52} /><Stop x={L} gap={30} />
      {pts.map(({ H, o }) => <Ray key={H} pts={[o, [L, AX], atX(o, [L, AX], img)]} cls={H === 1 ? 'cr' : 'cr faint'} />)}
      {pts.map(({ H, o }) => <g key={H}><Dot x={o[0]} y={o[1]} cls="c-h-f" /><T x={o[0] - 6} y={o[1] + 4} a="end" cls="c-h">H = {H}</T></g>)}
      <T x={26} y={AX + 64} a="middle">object</T><T x={img} y={AX + 64} a="middle">image</T>
    </Fig>
  );
}

export function RayWavefrontFig() {
  const F: P = [300, AX];
  const rays = [-0.3, -0.15, 0, 0.15, 0.3];
  return (
    <Fig pad={[0, 24, 0, 0]} label="Rays are perpendicular to wavefronts" caption={<><b>Wavefronts</b> (curves) are surfaces of equal phase; <b>rays</b> (arrows) are their normals and show where the light goes. A perfect converging wave is a sphere centered on the image point.</>}>
      <Axis x1={60} />
      {[200, 150, 100].map((R) => { const a = Math.min(0.5, 62 / R); return <path key={R} d={`M ${F[0] - R * Math.cos(a)} ${AX - R * Math.sin(a)} A ${R} ${R} 0 0 0 ${F[0] - R * Math.cos(a)} ${AX + R * Math.sin(a)}`} className="wf" />; })}
      {rays.map((s) => { const a = s; return <Ray key={s} pts={[[F[0] - 235 * Math.cos(a), AX - 235 * Math.sin(a)], F]} cls="mr faint" />; })}
      <Dot x={F[0]} y={F[1]} /><T x={F[0] + 2} y={AX + 16}>image point</T>
      <T x={100} y={14} a="middle" cls="c-wf">wavefronts</T>
    </Fig>
  );
}

export function OpdFig() {
  const C: P = [320, AX], R = 170, a0 = 0.42;
  const ref = (t: number): P => [C[0] - R * Math.cos(t), AX + R * Math.sin(t)];
  const real = (t: number): P => { const r = R - 14 * (t / a0) ** 4; return [C[0] - r * Math.cos(t), AX + r * Math.sin(t)]; };
  const ts = Array.from({ length: 41 }, (_, i) => -a0 + (2 * a0 * i) / 40);
  const tm = -0.36;
  return (
    <Fig label="Optical path difference between the real wavefront and the reference sphere" caption={<>The <b className="c-xp">reference sphere</b> (dashed) is the perfect wave, centered on the ideal image point. The <b>real wavefront</b> deviates from it. Their separation along each ray is the <b className="c-mr">optical path difference</b> W at that pupil point (greatly exaggerated here).</>}>
      <Axis x1={120} />
      <polyline points={ts.map((t) => ref(t).join(',')).join(' ')} className="refsph" />
      <polyline points={ts.map((t) => real(t).join(',')).join(' ')} className="wf" />
      <line x1={real(tm)[0]} y1={real(tm)[1]} x2={C[0]} y2={C[1]} className="ext" />
      <line x1={ref(tm)[0]} y1={ref(tm)[1]} x2={real(tm)[0]} y2={real(tm)[1]} className="opd" />
      <T x={ref(tm)[0] - 8} y={ref(tm)[1] + 2} a="end" cls="c-mr">W</T>
      <Dot x={C[0]} y={C[1]} /><T x={C[0] - 4} y={AX + 16} a="end">ideal image point</T>
      <T x={ref(0.4)[0] + 10} y={ref(0.4)[1] - 2} cls="c-xp">reference sphere</T>
      <T x={real(0.08)[0] - 6} y={real(0.08)[1] + 4} a="end">real wavefront</T>
    </Fig>
  );
}

export function LensAperturesFig() {
  return (
    <Fig h={150} label="Lens diameter, clear aperture and aperture stop" caption={<>Seen from the front: the <b>lens diameter</b> is the mechanical size, the <b>clear aperture</b> the part light can use, and the <b>aperture stop</b> the opening that actually limits the beam. The stop, not the glass, sets the NA.</>}>
      <circle cx={110} cy={75} r={62} className="lens-face" />
      <circle cx={110} cy={75} r={52} className="clear" />
      <circle cx={110} cy={75} r={30} className="stop-face" />
      {[['lens diameter', 62, 'c-muted'], ['clear aperture', 52, 'c-ep'], ['aperture stop', 30, 'c-mr']].map(([t, r, c], i) => (
        <g key={t as string}><line x1={110 + (r as number) * 0.7} y1={75 - (r as number) * 0.7} x2={214} y2={34 + i * 34} className="leader" /><T x={218} y={38 + i * 34} cls={c as string}>{t}</T></g>
      ))}
    </Fig>
  );
}

export function VignettingFig() {
  const L = 120, R = 196, rim = 32, src: P = [16, 48];
  const ys = [-20, -10, 0, 10, 20];
  return (
    <Fig label="Vignetting: an off-axis beam clipped by a lens rim" caption={<>The beam from an off-axis point (orange) passes the stop but part of it hits the rim of a later element and is blocked (×). The image of that point gets dimmer: <b>vignetting</b>. The on-axis beam (gray) passes completely.</>}>
      <Axis />
      <Lens x={L} h={50} /><Stop x={L} gap={24} />
      <g className="rim"><line x1={R} y1={AX - rim - 30} x2={R} y2={AX - rim} /><line x1={R} y1={AX + rim} x2={R} y2={AX + rim + 30} /></g>
      {ys.map((y) => <Ray key={`a${y}`} pts={[[16, AX], [L, AX + y], [326, AX - y * 0.3]]} cls="gr" />)}
      {ys.map((y) => {
        const p1: P = [L, AX + y], p2 = atX(src, p1, R);
        const blocked = Math.abs(p2[1] - AX) > rim;
        const end = blocked ? p2 : atX(src, p1, 326);
        return <g key={`o${y}`}><Ray pts={[src, p1, end]} cls={blocked ? 'cr2 faint' : 'cr2'} />{blocked && <T x={R + 5} y={p2[1] + 3} cls="c-mr">×</T>}</g>;
      })}
      <T x={R + 8} y={AX + rim + 28}>rim of lens 2</T>
    </Fig>
  );
}

export function ConjugatesFig() {
  const L = 150, s = 100, sp = 120, h = 34, hp = (h * sp) / s;
  return (
    <Fig label="Object and image distances, magnification and working distance" caption={<>An object of height h at distance s is imaged at s′ with height h′. The lateral <b>magnification</b> is m = h′/h (negative: the image is inverted). The <b>working distance</b> is the free space between the object and the front of the lens.</>}>
      <Axis />
      <Lens x={L} h={50} />
      <line x1={L - s} y1={AX} x2={L - s} y2={AX - h} className="obj" /><T x={L - s - 4} y={AX - h / 2} a="end">h</T>
      <line x1={L + sp} y1={AX} x2={L + sp} y2={AX + hp} className="obj" /><T x={L + sp + 4} y={AX + hp / 2}>h′</T>
      <Ray pts={[[L - s, AX - h], [L, AX], [L + sp, AX + hp]]} cls="cr" />
      <Ray pts={[[L - s, AX - h], [L, AX - h], [L + sp, AX + hp]]} cls="mr" />
      <line x1={L - s} y1={AX + 58} x2={L} y2={AX + 58} className="dim" /><T x={L - s / 2} y={AX + 54} a="middle">s</T>
      <line x1={L} y1={AX + 58} x2={L + sp} y2={AX + 58} className="dim" /><T x={L + sp / 2} y={AX + 54} a="middle">s′</T>
      <line x1={L - s} y1={AX - 58} x2={L - 6} y2={AX - 58} className="dim" /><T x={L - s / 2} y={AX - 62} a="middle">working distance</T>
    </Fig>
  );
}

export function ParaxialFig() {
  return (
    <Fig pad={[0, 24, 0, 0]} label="The paraxial region near the optical axis" caption={<>Rays close to the axis and at small angles (shaded band) obey sin θ ≈ θ: this is the <b>paraxial</b> region, where a lens images perfectly. Steeper rays leave it; the error they make is the aberration.</>}>
      <rect x={8} y={AX - 12} width={324} height={24} className="band" />
      <Axis />
      <Lens x={150} h={55} />
      {[6, -6].map((y) => <Ray key={y} pts={[[16, AX + y], [150, AX + y], [290, AX]]} cls="cr" />)}
      {[44, -44].map((y) => <Ray key={y} pts={[[16, AX + y], [150, AX + y], [266, AX], [326, AX - y * 0.52]]} cls="mr" />)}
      <T x={20} y={AX - 16}>paraxial region</T>
      <Dot x={290} y={AX} /><T x={292} y={AX + 16}>paraxial focus</T>
      <T x={262} y={AX + 66} a="middle" cls="c-mr">steep rays focus short</T>
    </Fig>
  );
}

export function SphericalRaysFig() {
  const L = 110, fp = 300;
  const hs = [12, 24, 36, 48];
  return (
    <Fig label="Spherical aberration: rays from different pupil zones focus at different distances" caption={<>With <b>spherical aberration</b>, rays through the outer zones of the pupil (orange) cross the axis before the paraxial focus of the central rays (blue). No single plane brings them all together.</>}>
      <Axis />
      <Lens x={L} h={55} />
      {hs.flatMap((h) => [h, -h]).map((h) => { const z = fp - 70 * (h / 48) ** 2; return <Ray key={h} pts={[[16, AX - h], [L, AX - h], [z, AX], atX([L, AX - h], [z, AX], 334)]} cls={Math.abs(h) > 30 ? 'mr' : 'cr2b'} />; })}
      <Dot x={fp} y={AX} /><T x={fp} y={AX + 52} a="middle">paraxial focus</T>
      <Dot x={fp - 70} y={AX} /><T x={fp - 70} y={AX - 46} a="middle" cls="c-mr">marginal focus</T>
    </Fig>
  );
}

export function AstigFociFig() {
  const L = 100, ft = 240, fs = 290;
  return (
    <Fig label="Astigmatism: tangential and sagittal sections focus at different distances" caption={<>With <b>astigmatism</b>, the rays in the tangential section (solid, the plane containing the field direction) focus at a different distance from those in the sagittal section (dashed). At each focus the spot is a short line; between them lies the most compact, roundest spot.</>}>
      <Axis />
      <Lens x={L} h={55} />
      {[40, 20, -20, -40].map((h) => <Ray key={`t${h}`} pts={[[16, AX - h], [L, AX - h], [ft, AX], atX([L, AX - h], [ft, AX], 330)]} cls="mr" />)}
      {[40, 20, -20, -40].map((h) => <Ray key={`s${h}`} pts={[[16, AX - h + 1], [L, AX - h + 1], [fs, AX], atX([L, AX - h + 1], [fs, AX], 330)]} cls="cr2b" dash />)}
      <T x={ft} y={AX + 54} a="middle" cls="c-mr">tangential focus</T>
      <T x={fs} y={AX - 46} a="middle" cls="c-xp">sagittal focus</T>
      <line x1={ft} y1={AX - 10} x2={ft} y2={AX + 10} className="line-focus c-mr-s" />
      <line x1={fs - 6} y1={AX} x2={fs + 6} y2={AX} className="line-focus c-xp-s" />
    </Fig>
  );
}

export function FieldCurvatureFig() {
  const L = 140, f = 150, R = 190;
  const surf = (y: number): number => L + f - (R - Math.sqrt(R * R - y * y));
  const ys = Array.from({ length: 21 }, (_, i) => -60 + i * 6);
  return (
    <Fig pad={[0, 10, 0, 0]} label="Field curvature: the sharp image lies on a curved surface" caption={<>With <b>field curvature</b>, the points imaged sharply lie on a curved surface (solid curve), not on the flat sensor (dashed). Focus on the center and the edges blur, or the reverse.</>}>
      <Axis />
      <Lens x={L} h={55} />
      <line x1={L + f} y1={AX - 62} x2={L + f} y2={AX + 62} className="plane" strokeDasharray="4 3" />
      <polyline points={ys.map((y) => `${surf(y)},${AX + y}`).join(' ')} className="curved" />
      {[0, -45].map((y) => { const tip: P = [surf(y), AX + y]; return [-30, 0, 30].map((h) => <Ray key={`${y}${h}`} pts={[[L - 100, AX + h - y * 0.55], [L, AX + h * 0.6], tip]} cls={y === 0 ? 'cr2b faint' : 'mr faint'} />); })}
      <T x={L + f + 4} y={AX + 72}>flat sensor</T>
      <T x={surf(-58) - 4} y={AX - 62} a="end" cls="c-mr">sharp images</T>
    </Fig>
  );
}

export function RayFanFig() {
  const xs = Array.from({ length: 41 }, (_, i) => -1 + i / 20);
  const X = (x: number) => 218 + x * 108, Y = (e: number) => AX - e * 52;
  return (
    <Fig label="A ray fan plot" caption={<>A <b>ray fan</b> plots where each ray lands in the image (ε, vertical) against where it crossed the pupil along one line (ρ, horizontal). A perfect lens gives a flat line at zero. The S-shaped curve here is spherical aberration (ε ∝ ρ³); its slope at the center is defocus.</>}>
      <line x1={X(-1)} y1={AX} x2={X(1)} y2={AX} className="axis" /><line x1={X(0)} y1={AX - 64} x2={X(0)} y2={AX + 64} className="axis" />
      <polyline points={xs.map((x) => `${X(x)},${Y(x ** 3)}`).join(' ')} className="curve" />
      <T x={X(1)} y={AX + 14} a="end">ρ (pupil)</T><T x={X(0) + 4} y={AX - 54}>ε (image)</T>
      <T x={X(-1)} y={AX - 6}>−1</T><T x={X(1)} y={AX - 6} a="end">+1</T>
      <circle cx={40} cy={AX} r={26} className="clear" /><line x1={14} y1={AX} x2={66} y2={AX} className="ext c-mr-s" /><T x={40} y={AX + 40} a="middle">fan = one line</T><T x={40} y={AX + 52} a="middle">across the pupil</T>
    </Fig>
  );
}

/**
 * What H, ρ and θ mean: the field disk (which object point) and the pupil disk (which ray of its beam),
 * with θ measured from the field direction. Interactive by default; compact for legends.
 */
export function FieldPupilFigure({ interactive = true, compact = false, H0 = 0.7, rho0 = 0.75, theta0 = 40 }: { interactive?: boolean; compact?: boolean; H0?: number; rho0?: number; theta0?: number }) {
  const [H, setH] = useState(H0), [rho, setRho] = useState(rho0), [th, setTh] = useState(theta0);
  const R = 52, cF: P = [70, 84], cP: P = [266, 84];
  const t = (th * Math.PI) / 180;
  const pt: P = [cP[0] + R * rho * Math.sin(t), cP[1] - R * rho * Math.cos(t)];
  return (
    <figure className={`fig fig-hp ${compact ? 'compact' : ''}`}>
      <svg viewBox="0 0 358 168" role="img" aria-label="Field coordinate H and pupil coordinates rho and theta">
        <T x={cF[0]} y={14} a="middle" cls="fig-title">1. Field: <tspan className="c-h">which object point</tspan></T>
        <circle cx={cF[0]} cy={cF[1]} r={R} className="disk" /><circle cx={cF[0]} cy={cF[1]} r={R / 2} className="ring" />
        <line x1={cF[0]} y1={cF[1]} x2={cF[0]} y2={cF[1] - R * H} className="vec-h" />
        <Dot x={cF[0]} y={cF[1] - R * H} cls="c-h-f" />
        <T x={cF[0] + 8} y={cF[1] - R * H + (H > 0.15 ? 4 : -8)} cls="c-h">H = {H.toFixed(2)}</T>
        <T x={cF[0]} y={cF[1] + 12} a="middle" cls="tiny">center, H = 0</T>
        <T x={cF[0]} y={cF[1] + R + 13} a="middle" cls="tiny">edge of the field, H = 1</T>

        <path d={`M ${cF[0] + R + 10} ${cF[1]} C ${cF[0] + R + 40} ${cF[1] - 28}, ${cP[0] - R - 40} ${cF[1] - 28}, ${cP[0] - R - 10} ${cF[1]}`} className="link" />
        <T x={(cF[0] + cP[0]) / 2} y={cF[1] - 26} a="middle" cls="tiny">its beam fills the pupil</T>

        <T x={cP[0]} y={14} a="middle" cls="fig-title">2. Pupil: <tspan className="c-r">which ray of that beam</tspan></T>
        <circle cx={cP[0]} cy={cP[1]} r={R} className="disk" /><circle cx={cP[0]} cy={cP[1]} r={R / 2} className="ring" />
        <line x1={cP[0]} y1={cP[1] + R + 4} x2={cP[0]} y2={cP[1] - R - 4} className="tan" />
        <line x1={cP[0] - R - 4} y1={cP[1]} x2={cP[0] + R + 4} y2={cP[1]} className="sag" />
        <T x={cP[0] + 3} y={cP[1] - R - 6} cls="tiny c-h">tangential (along H)</T>
        <T x={cP[0] + R + 2} y={cP[1] + 12} a="end" cls="tiny">sagittal</T>
        <line x1={cP[0]} y1={cP[1]} x2={pt[0]} y2={pt[1]} className="vec-r" />
        {th !== 0 && <path d={`M ${cP[0]} ${cP[1] - 18} A 18 18 0 0 ${th > 0 ? 1 : 0} ${cP[0] + 18 * Math.sin(t)} ${cP[1] - 18 * Math.cos(t)}`} className="arc" />}
        <Dot x={pt[0]} y={pt[1]} cls="c-r-f" />
        <T x={pt[0] + (Math.sin(t) >= 0 ? 7 : -7)} y={pt[1] + 12} a={Math.sin(t) >= 0 ? 'start' : 'end'} cls="c-r">ρ = {rho.toFixed(2)}</T>
        <T x={cP[0] + 20 * Math.sin(t / 2) + 2} y={cP[1] - 22 * Math.cos(t / 2) - 2} cls="c-t">θ</T>
        <T x={cP[0]} y={cP[1] + R + 13} a="middle" cls="tiny">ρ = 0 center, ρ = 1 rim of the pupil</T>
      </svg>
      {interactive && !compact && (
        <div className="cols cols-3 fig-ctl">
          <Slider label="H (field)" value={H} min={0} max={1} step={0.05} onChange={setH} />
          <Slider label="ρ (pupil radius)" value={rho} min={0} max={1} step={0.05} onChange={setRho} />
          <Slider label="θ (from the field direction)" value={th} min={-180} max={180} step={5} unit="°" onChange={setTh} />
        </div>
      )}
      {!compact && <figcaption><b className="c-h">H</b> picks <i>which object point</i> is imaged. All the light from that point fills the pupil; <b className="c-r">ρ</b> and <b className="c-t">θ</b> pick <i>which ray</i> of that beam. θ is measured from the field direction (the tangential axis). An aberration term H<sup>k</sup>ρ<sup>l</sup>cos<sup>m</sup>θ grows as H<sup>k</sup> across the field and as ρ<sup>l</sup> toward the rim of the pupil. <span className="fig-kind">Schematic, not to scale.</span></figcaption>}
    </figure>
  );
}

const line = (pts: P[]) => pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');

/** the wavefronts chapter: a tilted piece of wavefront sends its ray (the normal) off the ideal image point by ε. */
export function SlopeErrorFig() {
  const F: P = [312, AX], R = 210, a = 0.2, d = 0.085;
  const Q: P = [F[0] - R * Math.cos(a), AX - R * Math.sin(a)];
  const phi = Math.atan2(F[1] - Q[1], F[0] - Q[0]);
  const end = (ang: number): P => [F[0], Q[1] + Math.tan(ang) * (F[0] - Q[0])];
  const hit = end(phi + d);
  const seg = (ang: number, L: number): [P, P] => [[Q[0] + L * Math.sin(ang), Q[1] - L * Math.cos(ang)], [Q[0] - L * Math.sin(ang), Q[1] + L * Math.cos(ang)]];
  const [r1, r2] = seg(phi, 26), [w1, w2] = seg(phi + d, 26);
  const arc = Array.from({ length: 31 }, (_, i) => { const t = -0.36 + (0.72 * i) / 30; return [F[0] - R * Math.cos(t), AX - R * Math.sin(t)] as P; });
  return (
    <Fig label="Wavefront slope tilts the ray and moves where it lands" caption={<>Where the real wavefront (solid) is <b>tilted</b> relative to the reference sphere (dashed), its normal, the <b className="c-mr">real ray</b>, is tilted by the same angle and lands a distance <b className="c-mr">ε</b> from the ideal image point. A wavefront that is merely shifted but not tilted moves no ray, which is why ε follows the <i>slope</i> of W, not its height.</>}>
      <Axis x1={90} />
      <polyline points={line(arc)} className="refsph" />
      <line x1={r1[0]} y1={r1[1]} x2={r2[0]} y2={r2[1]} className="refsph" />
      <line x1={w1[0]} y1={w1[1]} x2={w2[0]} y2={w2[1]} className="wf" />
      <line x1={F[0]} y1={AX - 46} x2={F[0]} y2={AX + 46} className="plane" />
      <Ray pts={[Q, F]} cls="gr" />
      <Ray pts={[Q, hit]} cls="mr" />
      <line x1={F[0] + 8} y1={F[1]} x2={F[0] + 8} y2={hit[1]} className="opd" />
      <T x={F[0] + 13} y={(F[1] + hit[1]) / 2 + 4} cls="c-mr">ε</T>
      <Dot x={F[0]} y={F[1]} />
      <T x={F[0] - 4} y={AX - 50} a="end">image plane</T>
      <T x={w1[0] + 6} y={w1[1] + 2}>tilted wavefront</T>
      <T x={arc[0][0] + 6} y={arc[0][1] - 2} cls="c-xp">reference sphere</T>
      <T x={150} y={AX - 42} a="middle" cls="c-muted">ideal ray</T>
      <T x={215} y={hit[1] > AX ? AX + 28 : AX - 36} cls="c-mr">real ray</T>
    </Fig>
  );
}

/** the wavefronts chapter: geometric optics predicts a point; wave optics predicts the Airy pattern. */
export function PointVsAiryFig() {
  const vs = Array.from({ length: 161 }, (_, i) => -11 + (22 * i) / 160);
  const X = (v: number) => 262 + v * 6.2, Y = (I: number) => 128 - 92 * I;
  return (
    <Fig label="Ray optics focuses to a point; wave optics gives an Airy pattern" caption={<>Ray optics says a perfect lens focuses to a <b>point</b>. Light is a wave, so the real focus of a perfect lens is the <b>Airy pattern</b>: a bright core whose first dark ring sits at 0.61 λ/NA′, with faint rings around it. Aberrations matter only once they blur the spot more than this.</>}>
      <line x1={12} y1={AX} x2={160} y2={AX} className="axis" />
      <Lens x={40} h={42} />
      {[-34, -17, 17, 34].map((h) => <Ray key={h} pts={[[12, AX + h], [40, AX + h], [140, AX]]} cls="mr faint" />)}
      <Dot x={140} y={AX} />
      <T x={86} y={18} a="middle" cls="fig-title">ray optics: a point</T>
      <T x={262} y={18} a="middle" cls="fig-title">wave optics: the Airy pattern</T>
      <line x1={X(-11)} y1={128} x2={X(11)} y2={128} className="axis" />
      <polyline points={line(vs.map((v) => [X(v), Y(airy(v))]))} className="curve" />
      <line x1={X(0)} y1={138} x2={X(3.8317)} y2={138} className="dim" />
      <T x={X(1.9)} y={152} a="middle">0.61 λ/NA′</T>
      <T x={X(7.0)} y={Y(0.0175) - 6} a="middle" cls="tiny">rings</T>
      <T x={X(0) + 6} y={Y(1) + 8}>core</T>
    </Fig>
  );
}

/** the seidel chapter: coma's comet; each pupil zone images to a circle, displaced in proportion to its size. */
export function ComaFig() {
  const C: P = [120, 150], k = 30;
  const zones = [0.25, 0.45, 0.65, 0.85, 1];
  return (
    <Fig h={168} label="Coma: each pupil zone forms a circle; together they form a comet" caption={<>With <b>coma</b>, each ring of the pupil (radius ρ) images to a circle of radius ∝ ρ², displaced from the chief-ray point by twice that radius. The circles stack into a <b>comet</b> with a bright tip and a 60° fan, pointing along the <b className="c-h">field direction</b>. Its size grows linearly with H.</>}>
      {zones.map((r) => { const rr = k * r * r; return <circle key={r} cx={C[0]} cy={C[1] - 2 * rr} r={rr} className="zone" style={{ opacity: 0.35 + 0.65 * r }} />; })}
      <line x1={C[0]} y1={C[1]} x2={C[0] - 3 * k * Math.tan(Math.PI / 6)} y2={C[1] - 3 * k} className="ext" />
      <line x1={C[0]} y1={C[1]} x2={C[0] + 3 * k * Math.tan(Math.PI / 6)} y2={C[1] - 3 * k} className="ext" />
      <Dot x={C[0]} y={C[1]} cls="c-cr-f" />
      <T x={C[0] + 10} y={C[1] + 4} cls="c-cr">tip: chief ray, inner zones</T>
      <line x1={C[0] + k + 3} y1={C[1] - 2 * k} x2={C[0] + k + 22} y2={C[1] - 2 * k} className="leader" />
      <T x={C[0] + k + 25} y={C[1] - 2 * k + 3} cls="c-mr">rim of the pupil (ρ = 1)</T>
      <T x={C[0]} y={C[1] - 3 * k - 8} a="middle" cls="tiny">60°</T>
      <line x1={30} y1={150} x2={30} y2={70} className="vec-h" /><polygon points="26,72 30,62 34,72" className="c-h-f" />
      <T x={36} y={74} cls="tiny c-h">field</T><T x={36} y={84} cls="tiny c-h">direction</T>
      <g transform="translate(286,22)">
        <circle cx={0} cy={36} r={30} className="disk" />
        {zones.map((r) => <circle key={r} cx={0} cy={36} r={30 * r} className="ring" />)}
        <T x={0} y={82} a="middle" cls="tiny">pupil zones</T>
      </g>
    </Fig>
  );
}

/** the seidel chapter: barrel and pincushion distortion. */
export function DistortionFig() {
  return (
    <figure className="fig">
      <div className="row fig-pair">
        <div><DistortionGrid k={-0.12} size={140} /><div className="small muted center">barrel (W₃₁₁ &lt; 0)</div></div>
        <div><DistortionGrid k={0.12} size={140} /><div className="small muted center">pincushion (W₃₁₁ &gt; 0)</div></div>
      </div>
      <figcaption><b>Distortion</b> moves each image point radially by an amount ∝ H³ without blurring it: the image stays sharp, but straight lines that do not pass through the center bow outward or inward. <span className="fig-kind">Schematic, exaggerated.</span></figcaption>
    </figure>
  );
}

/** the seidel chapter: what each primary term does to the image. */
export function SeidelGallery() {
  return (
    <div className="fig-grid">
      <SphericalRaysFig /><ComaFig /><AstigFociFig /><FieldCurvatureFig /><DistortionFig />
    </div>
  );
}

/** the Zernike chapter: polar pupil coordinates in the Zernike convention. */
export function PolarPupilFig() {
  const c: P = [120, 84], R = 64, rho = 0.75, th = (50 * Math.PI) / 180;
  const p: P = [c[0] + R * rho * Math.cos(th), c[1] - R * rho * Math.sin(th)];
  return (
    <Fig h={168} label="Polar pupil coordinates rho and theta on the unit disk" caption={<>Zernike polynomials live on the <b>unit disk</b>: every point of the pupil is (<b className="c-r">ρ</b>, <b className="c-t">θ</b>), with ρ from 0 at the center to 1 at the rim and θ measured counterclockwise from the +x axis, so x = ρ cos θ and y = ρ sin θ. A Zernike mode is a function of ρ (the radial part) times cos mθ or sin mθ (the angular part).</>}>
      <circle cx={c[0]} cy={c[1]} r={R} className="disk" />
      <circle cx={c[0]} cy={c[1]} r={R / 2} className="ring" />
      <line x1={c[0] - R - 12} y1={c[1]} x2={c[0] + R + 14} y2={c[1]} className="axis2" />
      <line x1={c[0]} y1={c[1] + R + 10} x2={c[0]} y2={c[1] - R - 12} className="axis2" />
      <T x={c[0] + R + 16} y={c[1] + 4}>x</T><T x={c[0] + 4} y={c[1] - R - 12}>y</T>
      <line x1={p[0]} y1={p[1]} x2={p[0]} y2={c[1]} className="ext" />
      <line x1={p[0]} y1={p[1]} x2={c[0]} y2={p[1]} className="ext" />
      <line x1={c[0]} y1={c[1]} x2={p[0]} y2={p[1]} className="vec-r" />
      <path d={`M ${c[0] + 20} ${c[1]} A 20 20 0 0 0 ${c[0] + 20 * Math.cos(th)} ${c[1] - 20 * Math.sin(th)}`} className="arc" />
      <Dot x={p[0]} y={p[1]} cls="c-r-f" />
      <T x={(c[0] + p[0]) / 2 - 12} y={(c[1] + p[1]) / 2 - 4} a="end" cls="c-r">ρ</T>
      <T x={c[0] + 25} y={c[1] - 8} cls="c-t">θ</T>
      <T x={p[0] + 6} y={p[1] - 4} cls="c-r">(ρ, θ)</T>
      <T x={(c[0] + p[0]) / 2} y={c[1] + 12} a="middle" cls="tiny">ρ cos θ</T>
      <T x={c[0] - 4} y={(c[1] + p[1]) / 2 + 3} a="end" cls="tiny">ρ sin θ</T>
      <T x={c[0] + R * 0.7 + 4} y={c[1] + R * 0.7 + 8} cls="tiny">ρ = 1 (rim)</T>
      <g className="tiny-block">
        <T x={226} y={52} cls="fig-title">Z = R(ρ) × cos mθ</T>
        <T x={226} y={70} cls="tiny">radial part: how W changes</T>
        <T x={226} y={81} cls="tiny">from the center to the rim</T>
        <T x={226} y={100} cls="tiny">angular part: how often the</T>
        <T x={226} y={111} cls="tiny">pattern repeats around (m)</T>
      </g>
    </Fig>
  );
}

/** the Seidel-versus-Zernike chapter: stopping down rescales ρ, so the same wavefront gets new coefficients. */
export function PupilRescaleFig() {
  const s = 0.6, X = (r: number) => 170 + 130 * r, Y = (w: number) => 112 - 82 * w;
  const rs = Array.from({ length: 81 }, (_, i) => -1 + i / 40);
  const inner = rs.filter((r) => Math.abs(r) <= s + 1e-9);
  return (
    <Fig h={176} label="Stopping down the pupil rescales the pupil coordinate" caption={<>The physical wavefront (here W ∝ r⁴) does not change when the iris closes to 60 %. But ρ is always measured to the <i>current</i> rim: the new <b className="c-mr">ρ′ = 1</b> sits where the old ρ was 0.6. Writing the same curve in ρ′ gives W = 0.6⁴ W₀₄₀ ρ′⁴ ≈ 0.13 W₀₄₀ ρ′⁴: <b>same light, different coefficient</b>. With normalized Zernikes the terms also mix.</>}>
      <rect x={X(-s)} y={18} width={X(s) - X(-s)} height={96} className="band" />
      <line x1={X(-1)} y1={Y(0)} x2={X(1)} y2={Y(0)} className="axis" />
      <polyline points={line(rs.map((r) => [X(r), Y(r ** 4)]))} className="wf faint-line" />
      <polyline points={line(inner.map((r) => [X(r), Y(r ** 4)]))} className="curve" />
      <T x={X(0.86)} y={Y(0.62)} a="end">W(r)</T>
      <T x={X(0)} y={28} a="middle" cls="c-mr">new, smaller pupil</T>
      <g className="tick-row">
        <line x1={X(-1)} y1={132} x2={X(1)} y2={132} className="dim" />
        {[-1, 0, 1].map((r) => <g key={r}><line x1={X(r)} y1={128} x2={X(r)} y2={136} className="dim" /><T x={X(r)} y={146} a="middle" cls="tiny">{r}</T></g>)}
        <T x={X(-1) - 6} y={135} a="end" cls="tiny">old ρ</T>
        <line x1={X(-s)} y1={160} x2={X(s)} y2={160} className="opd thin" />
        {[-1, 0, 1].map((r) => <g key={r}><line x1={X(r * s)} y1={156} x2={X(r * s)} y2={164} className="opd thin" /><T x={X(r * s)} y={174} a="middle" cls="tiny c-mr">{r}</T></g>)}
        <T x={X(-s) - 6} y={163} a="end" cls="tiny c-mr">new ρ′</T>
      </g>
    </Fig>
  );
}

/** the imaging chapter: pupil → PSF → MTF. */
export function ImagingChainFig() {
  const nu = Array.from({ length: 41 }, (_, i) => i / 40);
  return (
    <Fig h={150} pad={[0, 8, 0, 0]} label="From the pupil function to the PSF and the MTF" caption={<>The <b>pupil function</b> (the aperture shape and the wavefront error W) is all the engine needs. The squared magnitude of its Fourier transform is the <b>PSF</b>, the image of a point; the image of any object is the object blurred by the PSF. The Fourier transform of the PSF is the <b>OTF</b>; its magnitude, the <b>MTF</b>, says how much contrast survives at each spatial frequency.</>}>
      <T x={45} y={16} a="middle" cls="fig-title">pupil function</T>
      <circle cx={45} cy={70} r={34} className="pupil-face" />
      {[12, 22, 30].map((r) => <circle key={r} cx={45} cy={70} r={r} className="ring" />)}
      <T x={45} y={122} a="middle" cls="tiny">aperture × e^(i2πW/λ)</T>

      <line x1={86} y1={70} x2={126} y2={70} className="flow" /><polygon points="126,66 134,70 126,74" className="flow-head" />
      <T x={110} y={60} a="middle" cls="tiny">|FT|²</T>

      <T x={170} y={16} a="middle" cls="fig-title">PSF</T>
      <circle cx={170} cy={70} r={28} className="psf-ring2" /><circle cx={170} cy={70} r={18} className="psf-ring" /><circle cx={170} cy={70} r={8} className="psf-core" />
      <T x={170} y={122} a="middle" cls="tiny">image of a point</T>

      <line x1={206} y1={70} x2={240} y2={70} className="flow" /><polygon points="240,66 248,70 240,74" className="flow-head" />
      <T x={225} y={60} a="middle" cls="tiny">|FT|</T>

      <T x={296} y={16} a="middle" cls="fig-title">MTF</T>
      <line x1={258} y1={104} x2={336} y2={104} className="axis2" /><line x1={258} y1={104} x2={258} y2={36} className="axis2" />
      <polyline points={line(nu.map((v) => [258 + 76 * v, 104 - 64 * mtfDiffractionLimited(v)]))} className="curve" />
      <T x={297} y={122} a="middle" cls="tiny">contrast vs frequency</T>
    </Fig>
  );
}

/** the imaging chapter: Rayleigh criterion with two Airy patterns. */
export function RayleighFig() {
  const sep = 3.8317;
  const vs = Array.from({ length: 201 }, (_, i) => -7 + ((sep + 14) * i) / 200);
  const X = (v: number) => 30 + ((v + 7) / (sep + 14)) * 290, Y = (I: number) => 132 - 100 * I;
  const sum = (v: number) => airy(v) + airy(v - sep);
  const dip = sum(sep / 2);
  return (
    <Fig h={168} label="Rayleigh criterion: two points separated by 0.61 lambda over NA" caption={<>Two equally bright points just resolved by the <b>Rayleigh criterion</b>: the peak of one Airy pattern falls on the first dark ring of the other, 0.61 λ/NA′ apart. Their sum (solid) dips to about <b>{Math.round(dip * 100)} %</b> between the peaks. Move them closer and the dip disappears at the Sparrow limit (0.47 λ/NA′).</>}>
      <line x1={X(-7)} y1={132} x2={X(sep + 7)} y2={132} className="axis" />
      <polyline points={line(vs.map((v) => [X(v), Y(airy(v))]))} className="pt-a" />
      <polyline points={line(vs.map((v) => [X(v), Y(airy(v - sep))]))} className="pt-b" />
      <polyline points={line(vs.map((v) => [X(v), Y(sum(v))]))} className="wf" />
      <line x1={X(sep / 2) - 14} y1={Y(dip)} x2={X(sep / 2) + 14} y2={Y(dip)} className="dim" />
      <T x={X(sep / 2)} y={Y(dip) - 5} a="middle" cls="tiny">dip</T>
      <line x1={X(0)} y1={146} x2={X(sep)} y2={146} className="dim" />
      <line x1={X(0)} y1={140} x2={X(0)} y2={152} className="dim" /><line x1={X(sep)} y1={140} x2={X(sep)} y2={152} className="dim" />
      <T x={X(sep / 2)} y={162} a="middle">0.61 λ/NA′</T>
      <T x={X(-3)} y={Y(0.5)} a="end" cls="c-xp">point 1</T>
      <T x={X(sep + 3)} y={Y(0.5)} cls="c-mr">point 2</T>
    </Fig>
  );
}

/** the trade-offs chapter: diffraction blur falls as 1/D, aberration blur rises as D³; the sum has a best aperture. */
export function ApertureTradeoffFig() {
  const ds = Array.from({ length: 81 }, (_, i) => -1 + i / 40); // log10 D, relative
  const diff = (d: number) => 10 ** -d, ab = (d: number) => 0.25 * 10 ** (3 * d), tot = (d: number) => Math.hypot(diff(d), ab(d));
  const X = (d: number) => 46 + (d + 1) * 135, Y = (b: number) => 128 - (Math.log10(b) + 1.2) * 42;
  let best = ds[0]; for (const d of ds) if (tot(d) < tot(best)) best = d;
  const clip = (d: number, f: (d: number) => number) => Y(f(d)) > 12 && Y(f(d)) < 134;
  return (
    <Fig h={160} label="Diffraction blur against aberration blur as the aperture changes" caption={<>As the iris opens (D grows), <b className="c-xp">diffraction blur</b> shrinks as 1/D while <b className="c-mr">aberration blur</b> (here spherical, ε ∝ D³) grows fast. The total blur (solid) is smallest at a <b>best aperture</b> in between. Both axes are logarithmic.</>}>
      <line x1={46} y1={134} x2={330} y2={134} className="axis2" /><line x1={46} y1={134} x2={46} y2={10} className="axis2" />
      <T x={330} y={148} a="end">aperture D (log) →</T>
      <T x={50} y={16}>blur (log)</T>
      <polyline points={line(ds.filter((d) => clip(d, diff)).map((d) => [X(d), Y(diff(d))]))} className="pt-a" />
      <polyline points={line(ds.filter((d) => clip(d, ab)).map((d) => [X(d), Y(ab(d))]))} className="pt-b" />
      <polyline points={line(ds.filter((d) => clip(d, tot)).map((d) => [X(d), Y(tot(d))]))} className="wf" />
      <line x1={X(best)} y1={Y(tot(best)) + 4} x2={X(best)} y2={134} className="ext" />
      <Dot x={X(best)} y={Y(tot(best))} />
      <T x={X(best)} y={Y(tot(best)) - 8} a="middle">best aperture</T>
      <T x={X(-0.95)} y={Y(diff(-0.95)) + 14} cls="c-xp">diffraction ∝ 1/D</T>
      <T x={X(0.42) + 8} y={Y(ab(0.42)) + 4} cls="c-mr">aberration ∝ D³</T>
    </Fig>
  );
}

/** Confusions: the pupil power l of each primary term sets its Zernike radial order. */
export function PupilPowersFig() {
  const rs = Array.from({ length: 51 }, (_, i) => i / 50);
  const X = (r: number) => 44 + 170 * r, Y = (w: number) => 140 - 120 * w;
  const rows: { l: number; cls: string; name: string; n: string }[] = [
    { l: 1, cls: 'pw1', name: 'distortion (tilt)', n: 'Zernike n = 1' },
    { l: 2, cls: 'pw2', name: 'astigmatism, field curvature', n: 'n = 2 (like defocus)' },
    { l: 3, cls: 'pw3', name: 'coma', n: 'n = 3' },
    { l: 4, cls: 'pw4', name: 'spherical', n: 'n = 4' },
  ];
  return (
    <Fig h={168} label="Pupil powers rho to the l for each primary aberration" caption={<>How fast each primary term grows from the center (ρ = 0) to the rim (ρ = 1) of the pupil. The Zernike radial order n is the highest power of <b>ρ alone</b>, so astigmatism and field curvature (ρ²) are low-order like defocus. The Seidel "third order" instead counts the powers of H <i>and</i> ρ together, minus one.</>}>
      <line x1={X(0)} y1={Y(0)} x2={X(1) + 6} y2={Y(0)} className="axis2" /><line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(1) - 6} className="axis2" />
      <T x={X(1)} y={Y(0) + 14} a="middle" cls="tiny">ρ = 1 (rim)</T><T x={X(0)} y={Y(0) + 14} a="middle" cls="tiny">0</T>
      <T x={X(0) - 4} y={Y(1) + 3} a="end" cls="tiny">1</T>
      {rows.map(({ l, cls }) => <polyline key={l} points={line(rs.map((r) => [X(r), Y(r ** l)]))} className={cls} />)}
      {rows.map(({ l, cls, name, n }, i) => (
        <g key={l} transform={`translate(232,${34 + i * 30})`}>
          <line x1={0} y1={-3} x2={14} y2={-3} className={cls} />
          <T x={18} y={0} cls="fig-title">ρ{['', '', '²', '³', '⁴'][l]}</T>
          <T x={40} y={0} cls="tiny">{name}</T>
          <T x={40} y={11} cls="tiny">{n}</T>
        </g>
      ))}
    </Fig>
  );
}

/** Figures available to glossary entries (GlossaryEntry.fig). */

/* ───────────── The families of optics: one scene (a point imaged by a lens) seen by each model ───────────── */

/** Seeded pseudo-random numbers so drawings do not change between renders. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function RayModelFig() {
  const src: P = [28, AX], L = 170, img: P = [306, AX];
  return (
    <Fig label="Ray optics: a point imaged by a lens, drawn with rays" caption={<><b>Ray optics</b>: light is drawn as lines. A ray goes straight until it meets a surface, where it bends by Snell's law. A perfect lens sends every ray from one point to one point. The wavelength never appears, so in this model nothing limits how sharp the image can be.</>}>
      <Axis />
      <Lens x={L} h={50} />
      {[-40, -20, 0, 20, 40].map((y) => <Ray key={y} pts={[src, [L, AX + y], img]} cls="mr" />)}
      <Dot x={src[0]} y={src[1]} /><Dot x={img[0]} y={img[1]} />
      <T x={src[0]} y={AX + 18} a="middle">point</T>
      <T x={img[0]} y={AX + 18} a="middle">point</T>
      <T x={L} y={AX - 58} a="middle">lens</T>
      <T x={L} y={150} a="middle" cls="tiny">n₁ sin θ₁ = n₂ sin θ₂ at each surface</T>
    </Fig>
  );
}

export function WaveModelFig() {
  const L = 170, fx = 296, half = 40;
  const ang = Math.atan2(half, fx - L);
  const arcs = [24, 44, 64, 84, 104];
  const arc = (cx: number, r: number, dir: 1 | -1) => {
    const a0 = Math.PI * (dir > 0 ? 0 : 1);
    const p0 = [cx + r * Math.cos(a0 - dir * ang), AX - r * Math.sin(a0 - dir * ang)], p1 = [cx + r * Math.cos(a0 + dir * ang), AX - r * Math.sin(a0 + dir * ang)];
    return `M${p0[0]},${p0[1]} A${r},${r} 0 0 ${dir > 0 ? 0 : 1} ${p1[0]},${p1[1]}`;
  };
  const prof = Array.from({ length: 61 }, (_, i) => { const y = -15 + i * 0.5; return [fx + 4 + 26 * airy(y * 0.9), AX + y] as P; });
  return (
    <Fig pad={[0, 28, 0, 0]} label="Wave optics: wavefronts converging to a blurred spot" caption={<><b>Wave optics</b>: light is a wave, drawn here as its crests (wavefronts). The lens turns them into spheres shrinking toward the focus, but a wave cannot shrink to a point: the focus is a spot about λ/NA wide (the Airy pattern, right). Interference and diffraction come from this model.</>}>
      <Axis />
      <Lens x={L} h={50} />
      {[[30, AX, L, AX - half], [30, AX, L, AX + half], [L, AX - half, fx, AX], [L, AX + half, fx, AX]].map(([x1, y1, x2, y2], i) => <line key={`c${i}`} x1={x1} y1={y1} x2={x2} y2={y2} className="ext" />)}
      {[30, 52, 74, 96, 118].map((r) => <path key={`l${r}`} d={arc(30, r, 1)} className="wf" />)}
      {arcs.map((r) => <path key={`r${r}`} d={arc(fx, r, -1)} className="wf" />)}
      <polyline points={prof.map((q) => q.join(',')).join(' ')} className="curve" />
      <Dot x={30} y={AX} />
      <T x={30} y={AX + 18} a="middle">point</T>
      <T x={L} y={AX - 58} a="middle">lens</T>
      <T x={fx + 10} y={AX - 22} a="start">spot ≈ λ/NA</T>
      <T x={232} y={AX + 52} a="middle" cls="tiny">crests (wavefronts)</T>
    </Fig>
  );
}

export function FourierModelFig() {
  const L = 150, F = 290, f = F - L;
  const tilts = [{ u: -0.2, c: 'cr' }, { u: 0, c: 'mr' }, { u: 0.2, c: 'cr2b' }];
  return (
    <Fig label="Fourier optics: a lens sends each direction to one point of its focal plane" caption={<><b>Fourier optics</b>: a lens sorts light by direction. Every plane wave arriving at a tilt θ (one spatial frequency of the object) lands at a single point x = f·sin θ of the focal plane. So the focal plane shows the Fourier transform of the field in front of the lens; imaging becomes filtering of spatial frequencies.</>}>
      <Axis />
      <Lens x={L} h={50} />
      <line x1={F} y1={AX - 50} x2={F} y2={AX + 50} className="plane" />
      {tilts.map(({ u, c }) => {
        const yF = AX - u * f;
        return [-26, 0, 26].map((h) => {
          const yL = AX + h, y0 = yL + u * (L - 22);
          return <Ray key={`${u}${h}`} pts={[[22, y0], [L, yL], [F, yF]]} cls={c} />;
        });
      })}
      {tilts.map(({ u, c }) => <circle key={u} cx={F} cy={AX - u * f} r={3.4} className={`dot c-${c === 'mr' ? 'mr' : c === 'cr' ? 'cr' : 'r'}-f`} />)}
      <T x={L} y={AX - 58} a="middle">lens</T>
      <T x={F} y={AX - 56} a="middle">focal plane</T>
      <T x={F + 6} y={AX + 3}>0</T>
      <T x={F + 6} y={AX - u2(f)}>+f sin θ</T>
      <T x={F + 6} y={AX + u2(f) + 6}>−f sin θ</T>
      <line x1={L} y1={AX + 62} x2={F} y2={AX + 62} className="dim" /><T x={(L + F) / 2} y={AX + 74} a="middle">f</T>
      <T x={22} y={AX + 76} cls="tiny">three tilts (spatial frequencies)</T>
    </Fig>
  );
}
const u2 = (f: number) => 0.2 * f + 3;

export function EmModelFig() {
  const y0 = 82, A = 34, k = (2 * Math.PI) / 120;
  const xs = Array.from({ length: 25 }, (_, i) => 30 + i * 11.5);
  const bx = -0.55, by = 0.32; // oblique projection of the out-of-plane direction
  return (
    <Fig pad={[0, 12, 0, 0]} label="Electromagnetic optics: electric and magnetic fields oscillating at right angles" caption={<><b>Electromagnetic optics</b>: light is two linked vector fields, the electric field <b className="c-mr">E</b> and the magnetic field <b className="c-r">B</b>, at right angles to each other and to the direction of travel, governed by Maxwell's equations. The direction of E is the <i>polarization</i>; it matters for reflections, thin films, gratings, structures about as small as λ, and tight (high-NA) focusing.</>}>
      <line x1={20} y1={y0} x2={330} y2={y0} className="axis" />
      {xs.map((x) => { const e = A * Math.sin(k * (x - 30)); return <line key={`e${x}`} x1={x} y1={y0} x2={x} y2={y0 - e} className="c-mr-s" strokeWidth={1.3} />; })}
      <polyline points={xs.map((x) => `${x},${y0 - A * Math.sin(k * (x - 30))}`).join(' ')} className="c-mr-s" strokeWidth={2} />
      {xs.map((x) => { const b = A * 0.9 * Math.sin(k * (x - 30)); return <line key={`b${x}`} x1={x} y1={y0} x2={x + b * bx} y2={y0 + b * by} className="vec-r" strokeWidth={1.1} />; })}
      <polyline points={xs.map((x) => { const b = A * 0.9 * Math.sin(k * (x - 30)); return `${x + b * bx},${y0 + b * by}`; }).join(' ')} className="vec-r" />
      <Ray pts={[[262, 140], [326, 140]]} cls="gr" />
      <T x={262} y={134} cls="c-muted">direction of travel</T>
      <T x={52} y={y0 - A - 6} cls="c-mr">E (polarization)</T>
      <T x={22} y={y0 + 34} cls="c-r">B</T>
      <T x={330} y={y0 - 44} a="end" cls="tiny">E ⊥ B ⊥ travel</T>
    </Fig>
  );
}

export function QuantumModelFig() {
  const L = 150, det = 262;
  const r = seeded(5);
  const hits: P[] = [];
  for (let i = 0; i < 70; i++) {
    // sample the Airy-like spot by rejection
    for (;;) { const y = (r() - 0.5) * 60, z = (r() - 0.5) * 60; if (r() < airy(Math.hypot(y, z) * 0.22)) { hits.push([det + 30 + z * 0.55, AX + y]); break; } }
  }
  const photon = (x: number, y: number, a: number) => {
    const pts = Array.from({ length: 13 }, (_, i) => { const t = (i - 6) * 1.6; return `${x + t * Math.cos(a) - 3 * Math.sin(i * 1.2) * Math.exp(-(t * t) / 40) * Math.sin(a)},${y + t * Math.sin(a) + 3 * Math.sin(i * 1.2) * Math.exp(-(t * t) / 40) * Math.cos(a)}`; });
    return <polyline points={pts.join(' ')} className="c-t-s" strokeWidth={1.5} />;
  };
  return (
    <Fig pad={[0, 8, 0, 0]} label="Quantum optics: an image built from individual photon detections" caption={<><b>Quantum optics</b>: light is detected in lumps, photons of energy hν, one at a time. The wave decides only the <i>probability</i> of where each photon lands; with few photons the image is grainy (shot noise, √N). Needed for photon counting, very low light, lasers and quantum light sources.</>}>
      <Axis x2={det - 4} />
      <Lens x={L} h={50} />
      <Dot x={28} y={AX} />
      <g className="photons">{photon(70, AX - 14, -0.18)}{photon(105, AX + 10, 0.12)}{photon(205, AX - 12, 0.22)}{photon(228, AX + 9, -0.2)}</g>
      <rect x={det} y={AX - 42} width={60} height={84} className="detector" />
      {hits.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.6} className="dot c-t-f" />)}
      <T x={L} y={AX - 58} a="middle">lens</T>
      <T x={det + 30} y={AX - 48} a="middle">detector: 70 photons</T>
      <T x={150} y={AX + 66} a="middle" cls="tiny">photons: packets of energy hν</T>
    </Fig>
  );
}

export function MaxwellLoopFig() {
  const n = 5, x0 = 52, dx = 56, y0 = 78;
  return (
    <Fig h={150} label="Light as a chain of electric and magnetic loops that create each other" caption={<>Why light exists: a <b className="c-mr">changing E</b> makes <b className="c-r">B</b> curl around it (Ampère–Maxwell), and a <b className="c-r">changing B</b> makes <b className="c-mr">E</b> curl around it (Faraday). Each link creates the next, so the disturbance runs away from its source on its own, at c = 1/√(μ₀ε₀) ≈ 3.00 × 10⁸ m/s: the speed of light.</>}>
      <line x1={14} y1={y0} x2={330} y2={y0} className="axis" />
      {Array.from({ length: n }, (_, i) => {
        const x = x0 + i * dx;
        return i % 2 === 0
          ? <ellipse key={i} cx={x} cy={y0} rx={14} ry={36} className="c-mr-s" strokeWidth={2.2} fill="none" />
          : <ellipse key={i} cx={x} cy={y0} rx={34} ry={13} className="vec-r" fill="none" />;
      })}
      <T x={x0} y={y0 - 44} a="middle" cls="c-mr">E</T>
      <T x={x0 + dx} y={y0 - 20} a="middle" cls="c-r">B</T>
      <T x={x0 + 2 * dx} y={y0 - 44} a="middle" cls="c-mr">E</T>
      <T x={x0 + 3 * dx} y={y0 - 20} a="middle" cls="c-r">B</T>
      <T x={x0 + 4 * dx} y={y0 - 44} a="middle" cls="c-mr">E</T>
      <Ray pts={[[290, 136], [330, 136]]} cls="gr" />
      <T x={286} y={140} a="end" cls="tiny">each loop creates the next: travels at c</T>
    </Fig>
  );
}

export function MtfCrossingFig() {
  const { A, B } = designPair();
  const nus = Array.from({ length: 121 }, (_, i) => (i / 120) * 300);
  const X = (nu: number) => 40 + (nu / 300) * 280, Y = (m: number) => 130 - m * 110;
  const pts = (f: (nu: number) => number) => nus.map((nu) => `${X(nu).toFixed(1)},${Y(f(nu)).toFixed(1)}`).join(' ');
  return (
    <Fig h={168} label="Two MTF curves that cross the 20 percent line at the same frequency" caption={<>Two systems with the same <b>limiting resolution</b> (200 lp/mm at 20% contrast) but different <b>MTF curves</b>. System A (solid) keeps high contrast for coarse and medium detail; System B (dashed) loses contrast early to a haze of scattered light but holds a long tail. One number hides that difference; the whole curve shows it.</>}>
      <line x1={40} y1={130} x2={322} y2={130} className="axis-solid" />
      <line x1={40} y1={130} x2={40} y2={16} className="axis-solid" />
      <line x1={40} y1={Y(0.2)} x2={322} y2={Y(0.2)} className="dim" strokeDasharray="4 3" />
      <polyline points={pts((nu) => mtfOf(A, nu))} className="wf" fill="none" />
      <polyline points={pts((nu) => mtfOf(B, nu))} className="wf" fill="none" strokeDasharray="5 3" />
      <circle cx={X(200)} cy={Y(0.2)} r={4} fill="#d6483c" />
      <text x={X(200) + 6} y={Y(0.2) - 6} className="lbl">same "resolution"</text>
      <text x={X(60)} y={Y(mtfOf(A, 60)) - 6} className="lbl">A</text>
      <text x={X(40)} y={Y(mtfOf(B, 40)) + 14} className="lbl">B</text>
      <text x={34} y={Y(0.2) + 4} className="lbl" textAnchor="end">20%</text>
      <text x={34} y={Y(1) + 4} className="lbl" textAnchor="end">100%</text>
      <text x={181} y={150} className="lbl" textAnchor="middle">spatial frequency (lp/mm) →</text>
      {[0, 100, 200, 300].map((v) => <text key={v} x={X(v)} y={142} className="lbl" textAnchor="middle">{v}</text>)}
    </Fig>
  );
}

/** Drawings shared with the "Easily confused" page, with a caption for use on their own. */
const PAIR_CAPTIONS: Partial<Record<keyof typeof PAIRS, string>> = {
  refraction: 'Entering glass, the ray turns toward the normal.',
  dispersion: 'Violet is turned most.',
  latticeSheet: 'Side view: the central layer stays thin much farther than in a focused beam, with fainter bands above and below.',
  scattering: 'Every particle sends light in all directions.',
  tir: 'Past the critical angle, no light gets out.',
  brewster: 'At Brewster’s angle only one polarization is reflected.',
  real: 'The rays meet, so a screen shows the image.',
  virtual: 'The rays only seem to come from the dashed arrow.',
  focalPlane: 'Parallel light meets in the focal plane.',
  imagePlane: 'Light from a near object meets farther back.',
  defocus: 'Every point is blurred by the same amount.',
  axial: 'Each color has its own focus on the axis.',
  lateral: 'Each color lands at its own height.',
  cos4: 'Brightness across the field of a perfect lens.',
  temporal: 'Many colors: only the central fringes stay sharp.',
  spatial: 'A large source: all fringes are equally weak.',
  polarizer: 'Part of the field is removed.',
  waveplate: 'The shape of the oscillation changes and no light is lost.',
  irradiance: 'Power landing on a surface.',
  radiance: 'Power leaving a surface toward the eye.',
  fwhm: 'Width at half of the peak.',
  e2: 'Width at 13.5% of the peak.',
  lsf: 'The smeared image of a thin line.',
  esf: 'The smeared image of an edge.',
};
/** Test targets, drawn to scale. */
const TARGET_FIGURES = Object.fromEntries(CARDS.map((c) => [`tt-${c.id}`, () => <figure className="fig"><div style={{ maxWidth: 230, margin: '0 auto' }}><SlidePic t={c.id} title={null} /></div><figcaption>{c.out}.</figcaption></figure>]));
const PAIR_FIGURES = Object.fromEntries(Object.entries(PAIR_CAPTIONS).map(([k, c]) => [`la-${k}`, () => <figure className="fig">{PAIRS[k as keyof typeof PAIRS]()}<figcaption>{c}</figcaption></figure>]));

export const FIGURES: Record<string, () => ReactNode> = {
  'mtf-crossing': () => <MtfCrossingFig />,
  'magnification-types': () => <MagnificationTypesFig />,
  'chief-marginal': () => <ChiefMarginalFig />,
  telecentric: () => <TelecentricFig />,
  pupils: () => <PupilsFig />,
  'na-fnum': () => <NaFnumFig />,
  field: () => <FieldFig />,
  'field-pupil': () => <FieldPupilFigure />,
  'ray-wavefront': () => <RayWavefrontFig />,
  opd: () => <OpdFig />,
  'lens-apertures': () => <LensAperturesFig />,
  vignetting: () => <VignettingFig />,
  conjugates: () => <ConjugatesFig />,
  paraxial: () => <ParaxialFig />,
  'spherical-rays': () => <SphericalRaysFig />,
  'astig-foci': () => <AstigFociFig />,
  'field-curvature': () => <FieldCurvatureFig />,
  'ray-fan': () => <RayFanFig />,
  'slope-error': () => <SlopeErrorFig />,
  'point-airy': () => <PointVsAiryFig />,
  coma: () => <ComaFig />,
  distortion: () => <DistortionFig />,
  'polar-pupil': () => <PolarPupilFig />,
  'pupil-rescale': () => <PupilRescaleFig />,
  'imaging-chain': () => <ImagingChainFig />,
  rayleigh: () => <RayleighFig />,
  'aperture-tradeoff': () => <ApertureTradeoffFig />,
  'pupil-powers': () => <PupilPowersFig />,
  'model-ray': () => <RayModelFig />,
  'model-wave': () => <WaveModelFig />,
  'model-fourier': () => <FourierModelFig />,
  'model-em': () => <EmModelFig />,
  'model-quantum': () => <QuantumModelFig />,
  'maxwell-loop': () => <MaxwellLoopFig />,
  ...MORE_FIGURES,
  ...SPACE_FIGURES,
  ...PAIR_FIGURES,
  ...TARGET_FIGURES,
};
