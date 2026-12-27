/** Guided lessons on the beam: stop, pupils, marginal and chief ray; meridional and sagittal planes; field and focus depth. */
import { useState } from 'react';
import { Slider } from '../../ui/controls';
import { fmt } from '../../viz/format';
import { C, Draw, lensPath, path, RayLine, Thing, type Pt } from '../basics/ui';
import { T } from '../kit';
import { along, at, clamp, on, useVals, Walk } from './Walk';
import { entrancePupil, imageAt, traceThin, yAt } from './logic';

const Glass = ({ x, y, h, c = 0.0075, t = 26 }: { x: number; y: number; h: number; c?: number; t?: number }) => <polygon points={lensPath(x - t / 2, y, c, -c, t, h)} fill={C.blue} fillOpacity={0.18} stroke={C.blue} />;

/* ---------- stop, pupils, marginal and chief ray ---------- */

export const AP = { f: 130, s: 290, d: 50, lens: 320 };
export function ApertureWalk() {
  const [v, set] = useVals([34, 34, 34, 34, 34, 34, 34]);
  const [h, setH] = useState(45);
  const O = AP.lens - AP.s, S = AP.lens + AP.d, I = AP.lens + imageAt(AP.f, AP.s), Y0 = 165;
  const ep = entrancePupil(AP.f, AP.d), E = AP.lens + ep.behind, L = [{ x: AP.lens, f: AP.f }];
  const draw = (s: number, i: number) => {
    const r = along(s, v), re = r * ep.m, Y = (p: Pt[]): Pt[] => p.map(([x, y]) => [x, Y0 - y]);
    const ray = (y0: number, aim: number, end = I) => traceThin(L, O, y0, (aim - y0) / (E - O), end);
    const cone = [-1, -0.5, 0.5, 1].map((q) => ray(0, q * re)), wide = [-1.75, -1.4, 1.4, 1.75].map((q) => ray(0, q * 34 * ep.m, S - 2));
    const off = clamp(s - 4), hy = i === 5 ? h : 45, hi = (-hy * (I - AP.lens)) / AP.s;
    const u = Math.atan(yAt(cone[3], AP.lens) / (I - AP.lens));
    const bar = (x: number, q: number, col: string, dash?: boolean) => <g>{[-1, 1].map((k) => <line key={k} x1={x} x2={x} y1={Y0 + k * q} y2={Y0 + k * (dash ? q + 42 : 112)} stroke={col} strokeWidth={dash ? 4 : 6} strokeDasharray={dash ? '7 4' : undefined} />)}</g>;
    return (
      <Draw w={600} h={340} max={760} label="A lens with an iris, its pupils and the two rays that describe the beam">
        <line className="ax" x1={10} x2={594} y1={Y0} y2={Y0} />
        <Glass x={AP.lens} y={Y0} h={104} />
        {s < 1.95 && wide.map((p, k) => <polyline key={k} points={path(Y(i === 0 ? ray(0, [-1.75, -1.4, 1.4, 1.75][k] * 34 * ep.m) : p))} fill="none" stroke={C.gold} strokeWidth={1.6} opacity={1 - at(s, 2)} />)}
        {s < 5 && cone.map((p, k) => { const m = k === 3; return <polyline key={k} points={path(Y(p))} fill="none" stroke={m && s > 3.5 ? C.red : C.gold} strokeWidth={m && s > 3.5 ? 3 : 1.6} opacity={(1 - off) * (s > 3.5 && !m ? 0.45 : 1)} />; })}
        {on(s, 1) > 0 && <g opacity={on(s, 1)}>{bar(S, r, 'currentColor')}<text x={S} y={Y0 + 130} textAnchor="middle">stop</text></g>}
        {on(s, 2) > 0 && <g opacity={on(s, 2) * (s > 4.5 ? 0.75 : 1)}>{bar(E, re, C.purple, true)}<text x={E + 10} y={Y0 - 102} style={{ fill: C.purple }}>entrance pupil</text>
          {at(s, 2) > 0 && <g opacity={at(s, 2)}>{[-1, 1].map((q) => { const a: Pt = [O, 0], yl = (re * q * (AP.lens - O)) / (E - O); return <polyline key={q} points={path(Y([a, [AP.lens, yl], [E, q * re]]))} fill="none" stroke={C.purple} strokeWidth={2} strokeDasharray="5 4" />; })}</g>}</g>}
        {at(s, 3) > 0 && <text x={S} y={Y0 + 150} textAnchor="middle" opacity={at(s, 3)} style={{ fill: C.green }}>also the exit pupil</text>}
        {s > 3.5 && s < 4.95 && <g opacity={at(s, 4)}><path d={`M ${I - 62} ${Y0} A 62 62 0 0 1 ${I - 62 * Math.cos(u)} ${Y0 - 62 * Math.sin(u)}`} fill="none" stroke={C.red} strokeWidth={2} /><text x={492} y={118} textAnchor="middle" style={{ fill: C.red }}>marginal ray</text><text x={474} y={330} textAnchor="middle">NA = sin θ = {Math.sin(u).toFixed(3)}, f-number ≈ {fmt(1 / (2 * Math.sin(u)), 3)}</text></g>}
        {off > 0 && <g opacity={off}>
          {[-1, 1].map((q) => <polyline key={q} points={path(Y(ray(hy, q * re)))} fill="none" stroke={C.gold} strokeWidth={1.5} />)}
          <RayLine pts={Y(ray(hy, 0))} color={C.blue} width={3} /><Thing x={O} y0={Y0} y1={Y0 - hy} color={C.blue} /><Thing x={I} y0={Y0} y1={Y0 - hi} color={C.blue} />
          <text x={130} y={Y0 - 62} style={{ fill: C.blue }}>chief ray</text>
        </g>}
        {on(s, 6) > 0 && <g opacity={on(s, 6)}><rect x={I + 4} y={Y0 - 45} width={9} height={90} fill="currentColor" /><text x={I + 8} y={Y0 + 66} textAnchor="middle">sensor</text><line x1={O - 12} x2={O - 12} y1={Y0 - (45 * AP.s) / (I - AP.lens)} y2={Y0 + (45 * AP.s) / (I - AP.lens)} stroke={C.green} strokeWidth={4} /><text x={16} y={Y0 + 76} style={{ fill: C.green }}>field of view</text></g>}
        <circle cx={O} cy={Y0} r={s < 4.5 ? 5 : 0} fill={C.gold} />
      </Draw>
    );
  };
  return <Walk title="Stop, pupils, marginal ray, chief ray" draw={draw} note="Traced with paraxial optics. Heights are drawn larger than lengths." steps={[
    { t: 'A point sends light everywhere', d: 'One point of the object sends light in all directions. The lens catches a cone of it and brings that cone together in one image point.' },
    { t: 'One opening limits the cone', d: <>Put an iris behind the lens. Now the iris decides how much light gets through, not the lens rim. The opening that limits the cone is the <T id="aperture-stop">aperture stop</T>.</>, ctl: <Slider label="Opening of the iris" value={v[1]} min={12} max={52} step={1} digits={0} onChange={(q) => set(1, q)} />, ask: { q: 'If you put in a wider lens but leave the iris alone, does the image get brighter?', a: ['Yes, a bigger lens collects more', 'No, the iris still sets the cone'], right: 1, why: 'The extra light that enters the wider lens is stopped by the iris.' } },
    { t: 'From the front, the iris looks different', d: <>Look into the lens from the object side. You see the iris through the glass, so you see an image of it: larger, and in a different place. That image is the <T id="entrance-pupil">entrance pupil</T>. Every ray aimed at its edge will just graze the edge of the real iris.</> },
    { t: 'From the back, it may not', d: <>Now look from the image side. The iris as seen from there is the <T id="exit-pupil">exit pupil</T>. Here there is no glass behind the iris, so you see the iris itself. In most real lenses there is glass on both sides, and both pupils differ from the stop.</> },
    { t: 'The marginal ray measures the cone', d: <>Follow one ray: from the center of the object to the edge of the stop. This is the <T id="marginal-ray">marginal ray</T>. Its angle at the image gives the <T id="na">NA</T> and the f-number: how much light, and how fine a focus.</>, ctl: <Slider label="Opening of the iris" value={v[4]} min={12} max={52} step={1} digits={0} onChange={(q) => set(4, q)} /> },
    { t: 'The chief ray measures the image', d: <>Now take a point away from the axis. The ray from it through the center of the stop is the <T id="chief-ray">chief ray</T>. It is the middle of that point’s beam, so it shows where the point lands: how large the image is.</>, ctl: <Slider label="Height of the object point" value={h} min={10} max={55} step={1} digits={0} onChange={setH} /> },
    { t: 'The sensor limits the field', d: <>The sensor is only so large. The highest object point whose chief ray still hits it marks the edge of the <T id="field-of-view">field of view</T>. So two openings limit two different things: the aperture stop limits the <b>cone</b>, and the <b>field stop</b> (here the sensor) limits the <b>picture</b>.</> },
  ]} />;
}

/* ---------- meridional and sagittal planes ---------- */

export function PlanesWalk() {
  const [ang, setAng] = useState(90);
  const [z, setZ] = useVals([0, 0, 0, 250, 330, 286]);
  const draw = (s: number, i: number) => {
    if (i < 3) {
      const a = ((i === 0 ? 90 : ang) * Math.PI) / 180, k = on(s, 1), c: Pt = [300, 172], R = 100, d = 140 * k;
      const slice = (t: number, L: number, col: string, op: number) => <line x1={c[0] - L * Math.cos(t)} y1={c[1] + L * Math.sin(t)} x2={c[0] + L * Math.cos(t)} y2={c[1] - L * Math.sin(t)} stroke={col} strokeWidth={5} opacity={op} strokeLinecap="round" />;
      return (
        <Draw w={600} h={350} max={700} label="Looking along the axis into a round lens">
          <circle cx={c[0]} cy={c[1]} r={R} fill={C.blue} fillOpacity={0.16} stroke={C.blue} strokeWidth={2} />
          {i === 0 && [0, 30, 60, 90, 120, 150].map((t) => <g key={t}>{slice((t * Math.PI) / 180, R, 'currentColor', 0.3)}</g>)}
          {slice(a, i === 0 ? 0 : 160, C.red, on(s, 1))}
          {slice(a + Math.PI / 2, R, C.green, on(s, 2))}
          <circle cx={c[0]} cy={c[1]} r={4} fill="currentColor" /><text x={c[0] + 8} y={c[1] - 8}>axis</text>
          <circle cx={c[0] + d * Math.cos(a)} cy={c[1] - d * Math.sin(a)} r={8} fill={C.gold} stroke="currentColor" />
          {i > 0 && <text x={24} y={40} style={{ fill: C.red }}>meridional (tangential) slice</text>}{i > 1 && <text x={24} y={62} style={{ fill: C.green }}>sagittal slice</text>}
          <text x={400} y={330}>yellow: object point</text>
        </Draw>
      );
    }
    const X = along(s, z), a = 50, L = 60, zT = 250, zS = 330, hv = a * (1 - (X - L) / (zT - L)), hh = a * (1 - (X - L) / (zS - L));
    const fan = (y0: number, zf: number, col: string, label: string) => <g>
      <line className="ax" x1={14} x2={410} y1={y0} y2={y0} /><Glass x={L} y={y0} h={62} t={20} c={0.008} />
      {[-1, -0.5, 0.5, 1].map((q) => <polyline key={q} points={path([[L, y0 - q * a], [400, y0 - q * a * (1 - (400 - L) / (zf - L))]])} fill="none" stroke={col} strokeWidth={1.8} />)}
      <line x1={X} x2={X} y1={y0 - 58} y2={y0 + 58} stroke="currentColor" strokeWidth={3} /><text x={90} y={y0 - 62} style={{ fill: col }}>{label}</text></g>;
    return (
      <Draw w={600} h={350} max={760} label="The two fans focus at different distances">
        {fan(96, zT, C.red, 'tangential fan (seen from the side)')}
        {fan(258, zS, C.green, 'sagittal fan (seen from above)')}
        <rect x={432} y={96} width={156} height={156} fill="none" stroke="var(--border)" /><text x={510} y={86} textAnchor="middle">light on the screen</text>
        <ellipse cx={510} cy={174} rx={Math.max(1.8, Math.abs(hh) * 1.35)} ry={Math.max(1.8, Math.abs(hv) * 1.35)} fill={C.gold} opacity={0.85} />
        <text x={510} y={276} textAnchor="middle">{Math.abs(hv) < 1.5 ? 'T focus: a level line' : Math.abs(hh) < 1.5 ? 'S focus: an upright line' : Math.abs(Math.abs(hv) - Math.abs(hh)) < 1.5 ? 'smallest round spot' : ' '}</text>
      </Draw>
    );
  };
  const sl = (k: number) => <Slider label="Position of the screen" value={z[k]} min={70} max={395} step={1} digits={0} onChange={(q) => setZ(k, q)} />;
  return <Walk title="Two slices, two focal points" draw={draw} steps={[
    { t: 'On the axis, all slices are equal', d: 'Look straight into a round lens at a point on its axis. Slice the beam in any direction and you always see the same thing. No direction is special.' },
    { t: 'Move the point, and one slice stands out', d: <>Once the point is off the axis, one direction is special: the one from the axis to the point. The slice through both is the <T id="tangential-sagittal">meridional plane</T>, also called the tangential plane.</>, ctl: <Slider label="Direction of the object point" value={ang} min={0} max={180} step={5} digits={0} unit="°" onChange={setAng} /> },
    { t: 'The other slice is perpendicular', d: 'The sagittal plane stands at 90° to it and contains the middle ray of the beam. Turn the point around the axis: both slices turn with it. They belong to the point, not to the lens.', ctl: <Slider label="Direction of the object point" value={ang} min={0} max={180} step={5} digits={0} unit="°" onChange={setAng} /> },
    { t: 'The tangential fan focuses first', d: <>For a beam that arrives at an angle, a lens usually has different strengths in the two slices. This is <T id="astigmatism">astigmatism</T>. At the first focus the red rays have met, but the green ones have not.</>, ctl: sl(3), ask: { q: 'The red rays move up and down and have just met. Which way does the remaining light spread?', a: ['Up and down', 'Sideways'], right: 1, why: 'The vertical spread is gone. Only the sideways spread of the green fan is left, so you see a level line.' } },
    { t: 'The sagittal fan focuses later', d: 'Farther on, the green rays meet while the red ones have already crossed and spread again. The line now stands upright.', ctl: sl(4) },
    { t: 'In between: a round blur', d: 'Halfway between the two lines, both spreads are equal and the spot is round. That is the best compromise focus, and it is never a sharp point.', ctl: sl(5) },
  ]} />;
}

/* ---------- depth of focus and depth of field ---------- */

export function DepthWalk() {
  const [sens, setSens] = useVals([0, 22, 0, 0, 0]);
  const [obj, setObj] = useVals([0, 0, 0, -45, 0]);
  const [ap, setAp] = useVals([1, 1, 1, 1, 0.45]);
  const f = 95, L = 330, O = 60, Y0 = 150, I0 = L + imageAt(f, L - O);
  const draw = (s: number) => {
    const a = 74 * along(s, ap), dx = along(s, sens), dO = along(s, obj), ox = O + dO, im = L + imageAt(f, L - ox), X = I0 + dx;
    const blur = Math.abs((a * (X - im)) / (im - L)), c = 9;
    const tolI = (c * (I0 - L)) / a, near = (() => { const v = I0 + tolI - L; return L - (f * v) / (v - f); })(), far = (() => { const v = I0 - tolI - L; return v > f ? L - (f * v) / (v - f) : -400; })();
    return (
      <Draw w={600} h={320} max={760} label="Depth of focus at the sensor and depth of field at the object">
        <line className="ax" x1={8} x2={592} y1={Y0} y2={Y0} />
        {on(s, 2) > 0 && <g opacity={on(s, 2)}><rect x={I0 - tolI} width={2 * tolI} y={Y0 - 92} height={184} fill={C.green} opacity={0.2} /><text x={I0} y={266} textAnchor="middle" style={{ fill: C.green }}>depth of focus</text></g>}
        {on(s, 3) > 0 && <g opacity={on(s, 3)}><rect x={Math.max(4, far)} width={near - Math.max(4, far)} y={Y0 - 92} height={184} fill={C.purple} opacity={0.17} /><text x={Math.max(66, (Math.max(4, far) + near) / 2)} y={266} textAnchor="middle" style={{ fill: C.purple }}>depth of field</text></g>}
        <Glass x={L} y={Y0} h={92} />
        {[-1, 1].map((q) => <line key={q} x1={L} x2={L} y1={Y0 + q * a} y2={Y0 + q * 104} stroke="currentColor" strokeWidth={5} />)}
        {[-1, 1].map((q) => <polyline key={q} points={path([[ox, Y0], [L, Y0 - q * a], [592, Y0 - q * a * (1 - (592 - L) / (im - L))]])} fill="none" stroke={C.gold} strokeWidth={2} />)}
        <circle cx={ox} cy={Y0} r={6} fill={C.gold} />
        <line x1={X} x2={X} y1={Y0 - 80} y2={Y0 + 80} stroke="currentColor" strokeWidth={4} /><text x={X} y={Y0 - 98} textAnchor="middle">sensor</text>
        <line x1={X} x2={X} y1={Y0 - Math.max(blur, 1.5)} y2={Y0 + Math.max(blur, 1.5)} stroke={C.red} strokeWidth={8} />
        <circle cx={562} cy={52} r={26} fill="none" stroke="var(--border)" /><circle cx={562} cy={52} r={Math.min(25, Math.max(1.6, blur))} fill={C.red} /><circle cx={562} cy={52} r={c} fill="none" stroke="currentColor" strokeDasharray="3 3" />
        <text x={300} y={306} textAnchor="middle">{blur <= c + 0.05 ? 'blur is within the allowed circle: looks sharp' : 'blur is larger than the allowed circle: looks soft'}</text>
      </Draw>
    );
  };
  return <Walk title="Depth of focus and depth of field" draw={draw} note="The circle at the top right shows the blur on the sensor (red) and the largest blur that still looks sharp (dashed), called the circle of confusion." steps={[
    { t: 'In focus', d: 'All light from the object point meets on the sensor. The point is recorded as a point.' },
    { t: 'Move the sensor and the point blurs', d: 'The cone of light meets a little before or behind the sensor. On the sensor it is now a disk.', ctl: <Slider label="Sensor position" value={sens[1]} min={-35} max={35} step={1} digits={0} onChange={(q) => setSens(1, q)} /> },
    { t: 'A small blur is allowed: depth of focus', d: <>A disk no larger than the dashed circle still looks like a point. So the sensor may sit anywhere in the green zone. This tolerance, <b>on the sensor side</b>, is the <T id="depth-of-focus">depth of focus</T>.</> },
    { t: 'The same allowance at the object: depth of field', d: <>Leave the sensor alone and move the object instead. Its image moves too, and the same circle sets the limit. The purple zone, <b>on the object side</b>, is the <T id="depth-of-field">depth of field</T>.</>, ctl: <Slider label="Object position" value={obj[3]} min={-55} max={70} step={1} digits={0} onChange={(q) => setObj(3, q)} /> },
    { t: 'Close the iris and both zones grow', d: 'A smaller opening makes a thinner cone, so the blur grows more slowly on both sides of focus. The price is less light and, in the end, more blur from diffraction.', ctl: <Slider label="Opening of the iris" value={ap[4]} min={0.25} max={1} step={0.01} digits={2} onChange={(q) => setAp(4, q)} /> },
  ]} />;
}
