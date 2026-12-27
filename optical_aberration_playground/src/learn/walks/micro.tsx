/** Guided lessons on microscopes: Köhler illumination, the confocal pinhole, laser pulses, phase contrast. */
import { useState } from 'react';
import { Slider } from '../../ui/controls';
import { fmt } from '../../viz/format';
import { C, Draw, lensPath, path, type Pt } from '../basics/ui';
import { T } from '../kit';
import { pulseTrain } from '../micro/physics';
import { along, on, useVals, Walk } from './Walk';
import { imageAt, phaseContrast, through, traceThin, yAt } from './logic';

const Lens = ({ x, h, y = 120, name, dx = 0, col = C.blue }: { x: number; h: number; y?: number; name?: string; dx?: number; col?: string }) => <g><polygon points={lensPath(x - 9, y, 0.0075, -0.0075, 18, h)} fill={col} fillOpacity={0.18} stroke={col} />{name && <text className="m" x={x + dx} y={y + h + 18} textAnchor="middle">{name}</text>}</g>;

/* ---------- Köhler ---------- */

/** Lamp, collector, field diaphragm, aperture diaphragm (front focal plane of the condenser), condenser, sample. */
const fc = 70, colX = 110, fdX = 135, adX = 285, cdX = adX + fc;
export const KOEHLER = { lamp: 40, collector: { x: colX, f: 50 }, field: fdX, aperture: adX, condenser: { x: cdX, f: fc }, sample: cdX + imageAt(fc, cdX - fdX) };
export function KohlerWalk() {
  const K = KOEHLER, Y0 = 120, lenses = [K.collector, K.condenser];
  const [fd, setFd] = useVals([26, 26, 26, 12, 26]);
  const [ad, setAd] = useVals([34, 34, 34, 34, 12]);
  const Yp = (p: Pt[]): Pt[] => p.map(([x, y]) => [x, Y0 - y]);
  /** ray from lamp height y0 that crosses the field diaphragm at height q */
  const ray = (y0: number, q: number, end: number) => { const hit = (u: number) => yAt(traceThin(lenses, K.lamp, y0, u, 200), K.field), a = hit(0), b = hit(1); return traceThin(lenses, K.lamp, y0, (q - a) / (b - a), end); };
  const draw = (s: number, i: number) => {
    const f = along(s, fd), a = along(s, ad), end = 560;
    const crit = (y0: number, u: number) => traceThin([K.condenser], K.field, y0, u, end);
    const src: [number, string][] = i === 1 ? [[0, C.red]] : [[9, C.green], [0, C.red], [-9, C.blue]];
    const spot = (f * (K.sample - cdX)) / (cdX - fdX);
    return (
      <Draw w={600} h={368} max={760} label="Illumination path of a microscope">
        <line className="ax" x1={14} x2={590} y1={Y0} y2={Y0} />
        {i === 0 ? <>
          {[8, 0, -8].map((y0, k) => [-0.13, 0.13].map((u) => <polyline key={`${k}${u}`} points={path(Yp(crit(y0, u)))} fill="none" stroke={[C.green, C.red, C.blue][k]} strokeWidth={1.7} />))}
          <polyline points={path([[fdX, 104], [fdX - 5, 110], [fdX + 5, 116], [fdX - 5, 122], [fdX + 5, 128], [fdX, 136]])} fill="none" stroke={C.gold} strokeWidth={4} /><text x={fdX} y={86} textAnchor="middle">lamp filament</text>
        </> : <>
          <polyline points={path([[40, 104], [35, 110], [45, 116], [35, 122], [45, 128], [40, 136]])} fill="none" stroke={C.gold} strokeWidth={4} /><text x={14} y={88}>lamp</text>
          {src.flatMap(([y0, col]) => (i === 1 ? [-1, -0.5, 0, 0.5, 1] : [-1, 1]).map((q) => { const p = ray(y0, q * f, end), h = Math.abs(yAt(p, adX)), cut = h > a + 0.01; return <polyline key={`${y0}${q}`} points={path(Yp(cut ? ray(y0, q * f, adX) : p))} fill="none" stroke={col} strokeWidth={1.7} opacity={0.9} />; }))}
          <Lens x={colX} h={42} name="collector" dx={-26} />
        </>}
        <Lens x={cdX} h={52} name="condenser" col={C.purple} />
        {i > 0 && [[fdX, f, 'field'], [adX, a, 'aperture']].map(([x, q, n]) => { const hot = (i === 3 && n === 'field') || (i === 4 && n === 'aperture'); return <g key={n as string} opacity={i > 2 || (n === 'aperture' && i === 1) ? 1 : 0.55}>{[-1, 1].map((k) => <line key={k} x1={x as number} x2={x as number} y1={Y0 + k * (q as number)} y2={Y0 + k * 62} stroke={hot ? C.red : 'currentColor'} strokeWidth={5} />)}<text x={x as number} y={44} textAnchor="middle" style={{ fill: hot ? C.red : 'currentColor' }}>{n} diaphragm</text></g>; })}
        <line x1={K.sample} x2={K.sample} y1={Y0 - 58} y2={Y0 + 58} stroke="currentColor" strokeWidth={3} /><text x={K.sample} y={44} textAnchor="middle">sample</text>
        <text x={40} y={238}>what you see at the sample</text>
        <defs><clipPath id="wk-koe"><circle cx={110} cy={302} r={52} /></clipPath></defs>
        <circle cx={110} cy={302} r={52} fill="#111" />
        <g clipPath="url(#wk-koe)">{i === 0 ? Array.from({ length: 7 }, (_, k) => <rect key={k} x={74} width={72} y={262 + k * 12} height={6} fill="#ffe9a8" opacity={0.9} />) : <circle cx={110} cy={302} r={i === 3 ? spot * 4.4 : 60} fill="#ffe9a8" opacity={i === 4 ? 0.35 + 0.6 * Math.min(1, a / 34) ** 2 : 0.95} />}</g>
        <foreignObject x={190} y={250} width={400} height={112}><div style={{ fontSize: 13.5, lineHeight: 1.45 }}>{[
          'The filament is imaged onto the sample, so its bright and dark coils lie on top of the picture.',
          'One lamp point: its light converges at the aperture diaphragm, and crosses the sample as a parallel beam.',
          'Three lamp points: each one covers the whole field, from its own angle. Bright and dark coils average out.',
          `Closing the field diaphragm shrinks the lit area, with a sharp edge. The brightness inside does not change.`,
          `Closing the aperture diaphragm removes the steep beams. The field stays the same size, but gets darker: more contrast, less fine detail.`,
        ][i]}</div></foreignObject>
      </Draw>
    );
  };
  return <Walk title="Köhler illumination, one lens at a time" draw={draw} note="Paraxial ray trace. The two diaphragms do separate jobs because each sits where the other one’s light is completely blurred." steps={[
    { t: 'The obvious way has a flaw', d: 'Focus the lamp onto the sample and you get plenty of light. But you also get a picture of the lamp, filament and all, on top of your sample.' },
    { t: 'Köhler’s trick: focus the lamp somewhere else', d: <>In 1893 August Köhler added a lens that focuses the lamp onto a plane <b>before</b> the condenser. From there, the condenser turns each lamp point into a parallel beam. At the sample the lamp is as blurred as it can be.</> },
    { t: 'Every lamp point lights the whole field', d: 'Follow three points of the lamp. Each covers the entire field, only from a different angle. The sum is even light, however uneven the lamp is.', ask: { q: 'One half of the lamp is burned out. What do you see at the sample?', a: ['Half of the field is dark', 'The whole field is dimmer'], right: 1, why: 'Every remaining lamp point still lights the whole field. Only some directions are missing.' } },
    { t: 'The field diaphragm sets where light falls', d: 'This iris is imaged sharply onto the sample. Close it until its edge is just outside the picture: light that falls elsewhere would only add haze and damage the sample.', ctl: <Slider label="Field diaphragm" value={fd[3]} min={4} max={26} step={1} digits={0} onChange={(q) => setFd(3, q)} /> },
    { t: 'The aperture diaphragm sets the angles', d: <>This iris sits where the lamp is in focus, so it chooses <b>from which directions</b> the sample is lit. It trades contrast against resolution. It is not a brightness control: for that, turn down the lamp.</>, ctl: <Slider label="Aperture diaphragm" value={ad[4]} min={5} max={34} step={1} digits={0} onChange={(q) => setAd(4, q)} /> },
  ]} />;
}

/* ---------- confocal pinhole ---------- */

export function PinholeWalk() {
  const [z, setZ] = useVals([0, 0, 22, 22, 22]);
  const [ph, setPh] = useVals([60, 6, 6, 6, 6]);
  const f = 75, L = 220, S0 = 80, P = L + imageAt(f, L - S0), Y0 = 130, a = 62;
  const draw = (s: number, i: number) => {
    const dz = along(s, z), r = along(s, ph), xs = S0 + dz, im = L + imageAt(f, L - xs), b = Math.abs(a * (1 - (P - L) / (im - L))), pass = through(r, b);
    const beam = (ox: number, col: string, op: number) => { const v = L + imageAt(f, L - ox), at = (q: number, x: number) => Y0 - q * a * (1 - (x - L) / (v - L)); return [-1, -0.5, 0.5, 1].map((q) => { const y = at(q, P), ok = Math.abs(y - Y0) <= r + 0.5 || s < 0.5; return <polyline key={q} points={path([[ox, Y0], [L, Y0 - q * a], [P, y], ...(ok ? [[540, at(q, 540)] as Pt] : [])])} fill="none" stroke={col} strokeWidth={1.8} opacity={op} />; }); };
    return (
      <Draw w={600} h={330} max={760} label="Light from the focus and from another depth at the pinhole">
        <rect x={30} y={62} width={120} height={136} fill={C.blue} opacity={0.08} /><text x={34} y={54}>thick sample</text><line className="ax" x1={14} x2={590} y1={Y0} y2={Y0} />
        <line x1={S0} x2={S0} y1={62} y2={198} stroke={C.green} strokeDasharray="4 4" /><Lens x={L} h={74} y={Y0} name="objective" />
        {beam(S0, C.green, i === 2 || i === 3 ? 0.35 : 1)}{(on(s, 2) > 0 || i === 0) && beam(i === 0 ? S0 + 22 : xs, C.red, i === 0 ? 0.75 : on(s, 2))}
        <circle cx={S0} cy={Y0} r={6} fill={C.green} />{(i === 0 || on(s, 2) > 0) && <circle cx={i === 0 ? S0 + 22 : xs} cy={Y0} r={6} fill={C.red} />}
        {on(s, 1) > 0 && <g opacity={on(s, 1)}>{[-1, 1].map((k) => <line key={k} x1={P} x2={P} y1={Y0 + k * r} y2={Y0 + k * 86} stroke="currentColor" strokeWidth={6} />)}<text x={P} y={34} textAnchor="middle">pinhole</text></g>}
        <rect x={540} y={Y0 - 60} width={14} height={120} fill={C.gray} /><text x={546} y={34} textAnchor="middle">detector</text>
        {[['light from the focus', 1, C.green], [i === 0 ? 'light from another depth' : `light from ${Math.abs(dz) < 1 ? 'the same' : 'another'} depth`, i === 0 ? 1 : pass, C.red]].map(([t, v, c], k) => (k === 0 || i === 0 || i > 1) && <g key={k}><text x={40} y={256 + k * 32}>{t} that arrives</text><rect x={275} y={244 + k * 32} width={250} height={15} fill="var(--grid)" /><rect x={275} y={244 + k * 32} width={250 * (v as number)} height={15} fill={c as string} /><text x={533} y={256 + k * 32}>{(100 * (v as number)).toFixed(0)}%</text></g>)}
      </Draw>
    );
  };
  return <Walk title="How a small hole removes the haze" draw={draw} note="Geometric model: it leaves out diffraction, which is why a real pinhole should not be made smaller than about one Airy disk." steps={[
    { t: 'An ordinary microscope sees all depths at once', d: 'The green point is in focus. The red one lies at another depth. Its light also reaches the camera, only blurred. In a thick sample, this haze can hide everything.' },
    { t: 'Put a pinhole where the sharp image forms', d: 'Light from the focus comes together exactly in the hole and passes through completely.' },
    { t: 'Light from other depths misses the hole', d: 'Light from the red point comes together at another place. At the pinhole it is spread out, and nearly all of it hits the metal. That is the whole idea of a confocal microscope.', ctl: <Slider label="Depth of the red point" value={z[2]} min={-30} max={40} step={1} digits={0} onChange={(q) => setZ(2, q)} /> },
    { t: 'How large should the hole be?', d: 'Open it and the haze returns. Close it too far and you also lose light from the focus, because diffraction makes that spot about one Airy disk wide. One Airy disk is the usual choice.', ctl: <Slider label="Pinhole radius" value={ph[3]} min={2} max={60} step={1} digits={0} onChange={(q) => setPh(3, q)} /> },
    { t: 'The price: one point at a time', d: 'The hole lets only one point of the sample through, so the spot has to be scanned across the sample to build up a picture. Scanning in depth too gives a clean stack of slices.' },
  ]} />;
}

/* ---------- pulses ---------- */

export function PulseWalk() {
  const [mW, setMw] = useState(30);
  const [fs, setFs] = useState(100);
  const RATE = 80e6;
  const draw = (_: number, i: number) => {
    const t = i > 2 ? fs : 100, p = i > 2 ? mW : 30, tr = pulseTrain(p / 1000, RATE, t * 1e-15), e = (p / 1000 / RATE) * 1e9;
    const base = 190, x0 = 60, x1 = 560;
    return (
      <Draw w={600} h={300} max={740} label="A pulsed laser on three time scales">
        <line x1={x0} x2={x1} y1={base} y2={base} stroke="var(--muted)" /><text className="m" x={x0} y={24}>power</text>
        {i === 0 && <><rect x={x0} y={base - 26} width={500} height={26} fill={C.red} opacity={0.75} /><text x={310} y={base - 36} textAnchor="middle">30 mW, steady</text></>}
        {(i === 1 || i === 4) && Array.from({ length: 5 }, (_, k) => <g key={k}><line x1={110 + k * 100} x2={110 + k * 100} y1={base} y2={40} stroke={C.red} strokeWidth={2} />{k < 4 && <text className="m" x={160 + k * 100} y={base + 18} textAnchor="middle">12.5 ns</text>}</g>)}
        {(i === 2 || i === 3) && (() => { const w = i === 3 ? 0.42 * t : 42, h = i === 3 ? Math.min(150, (150 * tr.peakPowerW) / 7500) : 75; return <><polyline points={path(Array.from({ length: 161 }, (_, k): Pt => { const x = x0 + (k / 160) * 500; return [x, base - h * Math.exp(-4 * Math.log(2) * ((x - 310) / w) ** 2)]; }))} fill={C.red} fillOpacity={0.3} stroke={C.red} strokeWidth={3} /><text x={330 + w / 2} y={base - h * 0.6}>{fmt(tr.peakPowerW / 1000, 2)} kW</text></>; })()}
        <text x={310} y={base + 40} textAnchor="middle" style={{ fontSize: 14 }}>{['your power meter: one second', 'zoom in 20 million times: 80 million pulses per second', 'zoom in on one pulse: 100 fs long', `one pulse: ${fs} fs long`, ''][i]}</text>
        {i === 2 && <text x={310} y={base + 66} textAnchor="middle">energy of one pulse: 30 mW ÷ 80 MHz = {fmt(e, 2)} nJ</text>}
        {i === 3 && <text x={310} y={base + 66} textAnchor="middle">same average power means same energy per pulse: {fmt(e, 2)} nJ</text>}
        {i === 4 && <><text x={310} y={base + 38} textAnchor="middle">two-photon signal compared with a steady laser of the same average power</text><text x={310} y={base + 68} textAnchor="middle" style={{ fontSize: 20, fill: C.red }}>about {Math.round(tr.twoPhotonGain / 1000).toLocaleString('en-US')},000 times more</text></>}
      </Draw>
    );
  };
  return <Walk title="30 milliwatts and 4 kilowatts at the same time" draw={draw} note="Peak power is estimated as pulse energy divided by pulse length; the exact factor depends on the pulse shape (0.94 for a Gaussian)." steps={[
    { t: 'The power meter says 30 mW', d: 'This is typical for a two-photon microscope, and not much more than a strong laser pointer. The sample is warmed by this average power.' },
    { t: 'Zoom in: the light comes in pulses', d: 'The laser is dark almost all the time. Every 12.5 ns (80 million times per second) it sends one very short flash.' },
    { t: 'Zoom in again: one flash', d: 'All the energy of 12.5 ns is packed into about 100 femtoseconds, 125,000 times shorter. During the flash the power is therefore 125,000 times higher: nearly 4 kW.' },
    { t: 'Shorter pulse, higher peak', d: 'Change the length: the area under the curve (the energy) stays the same, so a shorter pulse has to be taller. Change the average power and the whole pulse grows.', ctl: <><Slider label="Pulse length" value={fs} min={50} max={500} step={10} digits={0} unit="fs" onChange={setFs} /><Slider label="Average power" value={mW} min={5} max={60} step={1} digits={0} unit="mW" onChange={setMw} /></>, ask: { q: 'Two-photon absorption needs two photons at the same instant. What does it depend on most?', a: ['The average power', 'How concentrated the light is in time'], right: 1, why: 'The signal grows with the square of the momentary power, so packing the light into flashes pays off enormously.' } },
    { t: 'What the packing buys', d: <>With the settings you chose, pulses give this much more <T id="two-photon">two-photon</T> signal than steady light that heats the sample just as much. Without pulses, two-photon microscopy would not be practical.</>, ctl: <Slider label="Pulse length" value={fs} min={50} max={500} step={10} digits={0} unit="fs" onChange={setFs} /> },
  ]} />;
}

/* ---------- phase contrast ---------- */

export function PhaseContrastWalk() {
  const [phi, setPhi] = useState(0.5);
  const [shift, setShift] = useVals([0, 0, 0, 90, 90]);
  const [dim, setDim] = useVals([1, 1, 1, 1, 0.5]);
  const draw = (s: number) => {
    const sh = (along(s, shift) * Math.PI) / 180, d = along(s, dim), p = phaseContrast(phi, sh, d), O: Pt = [225, 222], R = 88;
    const pt = (x: number, y: number): Pt => [O[0] + R * x, O[1] - R * y], D = pt(...p.direct), E = pt(p.direct[0] + p.scattered[0], p.direct[1] + p.scattered[1]);
    const arrow = (a: Pt, b: Pt, col: string, w = 4) => { const t = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l > 5 && <g><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={col} strokeWidth={w} /><polygon points={path([b, [b[0] - 11 * Math.cos(t - 0.45), b[1] - 11 * Math.sin(t - 0.45)], [b[0] - 11 * Math.cos(t + 0.45), b[1] - 11 * Math.sin(t + 0.45)]])} fill={col} /></g>; };
    const g = (I: number) => { const q = Math.round(255 * Math.min(1, (0.5 * I) / (d * d) )); return `rgb(${q},${q},${q})`; };
    return (
      <Draw w={600} h={340} max={740} label="Light through a transparent cell, drawn as arrows">
        <circle cx={O[0]} cy={O[1]} r={R * d} fill="none" stroke="var(--muted)" strokeDasharray="4 4" /><circle cx={O[0]} cy={O[1]} r={3} fill="currentColor" />
        {s < 1.5 && arrow(O, pt(1, 0), C.blue)}
        {on(s, 1) > 0 && <g opacity={on(s, 1)}>{arrow(O, D, C.blue)}{on(s, 2) > 0 && arrow(D, E, C.green)}{arrow(O, E, C.red, 5)}</g>}
        <text x={24} y={32} style={{ fill: C.blue }}>{s < 1.5 ? 'light beside the cell' : 'direct light'}</text>{s > 0.5 && <text x={24} y={52} style={{ fill: C.red }}>light through the cell</text>}{s > 1.5 && <text x={24} y={72} style={{ fill: C.green }}>light scattered by the cell</text>}
        <text x={350} y={56}>what the camera sees</text><rect x={350} y={70} width={210} height={170} fill={g(p.back)} /><ellipse cx={455} cy={155} rx={64} ry={48} fill={g(s < 0.5 ? p.back : p.cell)} />
        <text x={455} y={270} textAnchor="middle">brightness of the cell: {(100 * (s < 0.5 ? 1 : p.cell / p.back)).toFixed(0)}%</text><text x={455} y={292} textAnchor="middle">of the background</text>
      </Draw>
    );
  };
  const sl = <Slider label="Delay by the cell (radians)" value={phi} min={0} max={1.2} step={0.02} digits={2} onChange={setPhi} />;
  return <Walk title="Making a transparent cell visible" draw={draw} note="Length of an arrow: strength of the light. Direction: phase, how far the wave is ahead or behind. The camera records only the length, squared." steps={[
    { t: 'Light beside the cell', d: 'Draw the light wave as an arrow. Its length is the strength, its direction is the phase. This is the light that passes next to the cell.' },
    { t: 'The cell only delays the light', d: 'A living cell absorbs almost nothing. It slows the light a little, which turns the arrow but does not shorten it. The camera sees the same brightness: the cell is invisible.', ctl: sl },
    { t: 'Split the light into two parts', d: 'The red arrow is the direct light (blue) plus a small piece scattered by the cell (green). For a thin cell the green arrow stands almost at a right angle to the blue one. Adding it turns the arrow but barely changes the length.', ctl: sl, ask: { q: 'How could you make the small green arrow change the length?', a: ['Make the lamp brighter', 'Turn the blue arrow until the two lie in line'], right: 1, why: 'Arrows in line add or subtract fully. That was the idea of Frits Zernike, who received the Nobel Prize for it in 1953.' } },
    { t: 'Turn the direct light by a quarter wave', d: <>In the objective, the direct light and the scattered light pass through different places. A thin ring there shifts only the direct light by 90°. Now the two arrows lie in line, and the delay becomes a difference in brightness. This is <T id="phase-contrast">phase contrast</T>.</>, ctl: <Slider label="Shift of the direct light" value={shift[3]} min={0} max={90} step={5} digits={0} unit="°" onChange={(q) => setShift(3, q)} /> },
    { t: 'Dim the direct light as well', d: 'The direct light is much stronger than the scattered light. The same ring therefore also darkens it. The difference then counts for more, and the cell stands out clearly.', ctl: <><Slider label="Strength of the direct light" value={dim[4]} min={0.3} max={1} step={0.02} digits={2} onChange={(q) => setDim(4, q)} />{sl}</> },
  ]} />;
}
