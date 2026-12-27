/** Guided lessons on the three magnifications and on the pixel of an event camera. */
import { useState } from 'react';
import { Slider } from '../../ui/controls';
import { fmt } from '../../viz/format';
import { C, Draw, lensPath, path, type Pt } from '../basics/ui';
import { T } from '../kit';
import { along, on, useVals, Walk } from './Walk';
import { imageBox, pixelEvents } from './logic';

/* ---------- magnification ---------- */

export const MAG = { f: 70, lens: 230, h: 24, d: 8 };
export function MagnificationWalk() {
  const { f, lens, h, d } = MAG, Y0 = 122;
  const [sv, setS] = useVals([140, 105, 105, 105, 105]);
  const draw = (s: number, i: number) => {
    const so = along(s, sv), b = imageBox(f, so, d), ox = lens - so, im = lens + (f * so) / (so - f), hi = h * b.m;
    const A = 40, uo = A / so, ui = A / (im - lens), arc = (x: number, r: number, a: number, dir: number) => path(Array.from({ length: 13 }, (_, k): Pt => { const q = ((k / 12) * 2 - 1) * Math.atan(a); return [x + dir * r * Math.cos(q), Y0 + r * Math.sin(q)]; }));
    const bar = (x: number, y0: number, y1: number, col: string, op: number) => <line x1={x} x2={x} y1={y0} y2={y1} stroke={col} strokeWidth={4} opacity={op} />;
    const flat = (x0: number, x1: number, y: number, col: string, op: number) => <line x1={x0} x2={x1} y1={y} y2={y} stroke={col} strokeWidth={4} opacity={op} />;
    const only = (k: number) => (i === 4 || i === 0 ? (i === 4 ? 1 : 0) : i === k ? 1 : 0.3) * on(s, k);
    const angle = i === 3 ? 1 : i === 4 ? 0.35 : 0;
    return (
      <Draw w={600} h={300} max={760} label="A small box in front of a lens and its image">
        <line className="ax" x1={8} x2={592} y1={Y0} y2={Y0} />
        <polygon points={lensPath(lens - 11, Y0, 0.0075, -0.0075, 22, 84)} fill={C.blue} fillOpacity={0.18} stroke={C.blue} />
        {angle > 0 && <g opacity={angle}>{[-1, 1].map((q) => <polyline key={q} points={path([[ox, Y0], [lens, Y0 - q * A], [im, Y0]])} fill="none" stroke={C.gold} strokeWidth={1.8} />)}
          <polyline points={arc(ox, 34, uo, 1)} fill="none" stroke={C.purple} strokeWidth={4} /><polyline points={arc(im, 60, ui, -1)} fill="none" stroke={C.purple} strokeWidth={4} /></g>}
        <rect x={ox - d} y={Y0 - h} width={2 * d} height={h} fill={C.gray} opacity={0.4} stroke="currentColor" />
        <polygon points={path([[lens + b.far, Y0], [lens + b.near, Y0], [lens + b.near, Y0 + h * b.mNear], [lens + b.far, Y0 + h * b.mFar]])} fill={C.gray} opacity={0.4} stroke="currentColor" />
        {bar(ox - d - 8, Y0 - h, Y0, C.blue, only(1))}{bar(im, Y0, Y0 + hi, C.blue, only(1))}
        {flat(ox - d, ox + d, Y0 - h - 9, C.red, only(2))}{flat(lens + b.far, lens + b.near, Y0 - 12, C.red, only(2))}
        <text className="m" x={ox} y={Y0 + 24} textAnchor="middle">object</text><text className="m" x={im} y={Y0 - 26} textAnchor="middle">image</text>
        <text x={16} y={236} style={{ fill: C.blue }} opacity={only(1)}>across the axis: {fmt(b.m, 2)}× {b.m >= 1 ? 'as tall' : 'the height'}</text>
        <text x={16} y={258} style={{ fill: C.red }} opacity={only(2)}>along the axis: {fmt(b.depth, 2)}× as deep</text>
        <text x={16} y={280} style={{ fill: C.purple }} opacity={only(3)}>angle of the cone: {fmt(1 / b.m, 2)}× as wide</text>
      </Draw>
    );
  };
  const slider = <Slider label="Distance of the box from the lens (in focal lengths)" value={sv[4] / f} min={1.45} max={3} step={0.01} digits={2} onChange={(q) => setS(4, q * f)} />;
  return <Walk title="One box, three magnifications" draw={draw} note="A thin lens, drawn to scale. The box has a real depth, so its near face is imaged a little larger than its far face." steps={[
    { t: 'Put a small box in front of a lens', d: 'The box stands two focal lengths away. The lens makes an image behind it, upside down and, at this distance, the same size.' },
    { t: 'Compare the heights', d: <>Bring the box closer. Its image is now twice as tall (blue). This is the <b>lateral</b> magnification m, the “40×” written on a microscope objective.</> },
    { t: 'Compare the depths', d: <>Look at the red lines. The image is twice as tall but about four times as deep: 2 × 2. This is the <b>longitudinal</b> magnification, m². The image of a solid object is stretched.</>, ask: { q: 'A 40× objective magnifies a cell 40 times across. How much along the axis?', a: ['40 times', '1600 times'], right: 1, why: '40 × 40 = 1600. That is why moving a sample by 1 µm shifts the image by more than a millimeter.' } },
    { t: 'Compare the angles', d: <>The cone of light that leaves the box is wide. The cone that arrives at the image is half as wide. This is the <b>angular</b> magnification, 1/m: a larger image is always made by a narrower cone.</> },
    { t: 'Now move the box', d: 'Go through 2.0, where the image has the size of the object, and on to 3. Watch how the depth changes much faster than the height, and the angle goes the other way.', ctl: slider },
  ]} />;
}

/* ---------- event camera pixel ---------- */

const N = 400, ramp = (x: number) => { const q = Math.min(1, Math.max(0, x)); return q * q * (3 - 2 * q); };
/** Log of the relative brightness over time: rises 2.2 times, stays, falls back. */
export const EVENT_SIGNAL = Array.from({ length: N + 1 }, (_, k) => Math.log(2.2) * (ramp((k / N - 0.14) / 0.26) - ramp((k / N - 0.6) / 0.28)));
export function EventWalk() {
  const [c, setC] = useState(0.25);
  const draw = (s: number, i: number) => {
    const Cn = i >= 4 ? c : 0.25, lg = on(s, 1), X = (k: number) => 96 + (k / N) * 470, ev = pixelEvents(EVENT_SIGNAL, Cn);
    const rows = [{ I0: 100, col: C.gold, name: 'in the sun' }, { I0: 10, col: C.blue, name: 'in the shade' }];
    const y = (v: number) => { const lin = 196 - v * 0.75, log = 196 - 47 * (Math.log(v) - Math.log(8)); return lin + (log - lin) * lg; };
    const show = on(s, 2), hide = i === 5 ? 0.12 : 1;
    // steps of the stored value: from event to event
    const stored = [{ k: 0, ref: 0 }, ...ev, { k: N, ref: ev.length ? ev[ev.length - 1].ref : 0 }], first = ev[0]?.k ?? N;
    return (
      <Draw w={600} h={300} max={760} label="Brightness at two pixels over time and the events they send">
        <line x1={96} x2={566} y1={200} y2={200} stroke="var(--muted)" /><text className="m" x={566} y={218} textAnchor="end">time</text>
        <text className="m" x={96} y={18}>{i === 0 ? 'brightness' : 'logarithm of the brightness'}</text>
        {rows.map((r, j) => <g key={r.name}>
          {show > 0 && i < 5 && <g opacity={show}>{(i === 2 ? [{ k: 0, k1: first, ref: 0 }] : stored.slice(0, -1).map((q, n) => ({ k: q.k, k1: stored[n + 1].k, ref: q.ref }))).map((q, n) => {
            const hi = y(r.I0 * Math.exp(q.ref + Cn)), lo = y(r.I0 * Math.exp(q.ref - Cn)), mid = y(r.I0 * Math.exp(q.ref));
            return <g key={n}><rect x={X(q.k)} width={Math.max(0, X(q.k1) - X(q.k))} y={hi} height={lo - hi} fill={r.col} opacity={0.16} /><line x1={X(q.k)} x2={X(q.k1)} y1={mid} y2={mid} stroke={r.col} strokeDasharray="4 3" /></g>;
          })}</g>}
          <polyline points={path(EVENT_SIGNAL.map((v, k): Pt => [X(k), y(r.I0 * Math.exp(v))]))} fill="none" stroke={r.col} strokeWidth={3} opacity={hide} />
          <text x={88} y={y(r.I0) + 4} textAnchor="end" style={{ fill: r.col }} opacity={hide}>{r.name}</text>
          {i === 2 && ev.length > 0 && <circle cx={X(first)} cy={y(r.I0 * Math.exp(EVENT_SIGNAL[first]))} r={6} fill={C.red} />}
          {on(s, 3) > 0 && <g opacity={on(s, 3)}><line x1={96} x2={566} y1={244 + j * 34} y2={244 + j * 34} stroke="var(--grid)" /><text x={88} y={248 + j * 34} textAnchor="end" style={{ fill: r.col }}>{r.name}</text>
            {ev.map((e, n) => <line key={n} x1={X(e.k)} x2={X(e.k)} y1={244 + j * 34} y2={244 + j * 34 + (e.on ? -13 : 13)} stroke={e.on ? C.green : C.red} strokeWidth={4} />)}</g>}
        </g>)}
      </Draw>
    );
  };
  const ev = pixelEvents(EVENT_SIGNAL, c);
  return <Walk title="One pixel of an event camera, step by step" draw={draw} note="Green ticks up: ON events (brighter). Red ticks down: OFF events (darker). Noise is left out here; the lab below includes it." steps={[
    { t: 'Two pixels watch a light pass', d: 'One pixel sees a sunny part of the scene, the other a shaded part. A light passes and both spots become 2.2 times brighter for a moment. In plain brightness, the change in the shade is hard to see.' },
    { t: 'Take the logarithm', d: 'Each pixel converts its brightness to a logarithm. Now “2.2 times brighter” is a step of the same height for both. The pixel reacts to ratios, as our eyes roughly do.' },
    { t: 'Remember a value and wait', d: <>The pixel stores its present value (dashed line) and waits. Nothing is sent while the signal stays inside the band. The half-width of the band is the <b>contrast threshold</b> C. The red dot marks where the signal leaves it.</> },
    { t: 'Send an event, store the new value', d: <>At that moment the pixel sends one <b>event</b>: where it is, the time, and whether it got brighter (green, up) or darker (red, down). Then it stores the new value and waits again.</>, ask: { q: 'How do the events from the sun and from the shade compare?', a: ['More events in the sun', 'They are the same'], right: 1, why: 'The relative change was the same, so the events are the same. This is why event cameras cope with very bright and very dark parts at once.' } },
    { t: 'Choose the threshold', d: <>A small threshold catches faint changes but sends more events (and, in a real pixel, more noise). With this setting each pixel sends <b>{ev.length}</b> {ev.length === 1 ? 'event' : 'events'}.</>, ctl: <Slider label="Contrast threshold C" value={c} min={0.1} max={0.6} step={0.01} digits={2} onChange={setC} /> },
    { t: 'What leaves the camera', d: <>Only the ticks. No picture, no frames. While nothing changes, nothing is sent, which saves data and power. It also means that an <T id="event-camera">event camera</T> held still in front of a still scene sees nothing.</> },
  ]} />;
}
