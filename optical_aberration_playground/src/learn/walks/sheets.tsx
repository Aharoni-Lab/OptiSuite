/** Guided lessons on light sheets: light from the side, and how a lattice keeps a thin sheet thin. */
import { Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { C, path, type Pt } from '../basics/ui';
import { T } from '../kit';
import { PupilFig } from '../micro/latticeLab';
import { detection, endView, sheetPupil, sheetStats, sideView, swept, twoBeams, type Col } from '../micro/lattice';
import { gaussianSheet, rayleighRange, sheetWaist } from '../micro/lightsheet';
import { along, clamp, on, useVals, Walk } from './Walk';

/* ---------- light from the side ---------- */

/** Fluorescent dots in a 60 × 35 µm slab: x along the sheet, z depth, v the second camera direction. */
const DOTS = Array.from({ length: 46 }, (_, i) => { const f = (k: number) => { const v = Math.sin((i + 1) * k) * 43758.5453; return v - Math.floor(v); }; return { x: (f(12.9898) - 0.5) * 57, z: i % 4 ? (f(78.233) - 0.5) * 33 : (f(3.7) - 0.5) * 3, v: f(39.425) }; });
const S = 4, X0 = 270, Z0 = 190;

export function LightSheetWalk() {
  const [off, setOff] = useVals([0, 0, 6, 0, 0]);
  const [dep, setDep] = useVals([0, 0, 0, 7, 0]);
  const [wa, setWa] = useVals([3, 3, 3, 3, 1]);
  const draw = (s: number, i: number) => {
    const epi = 1 - on(s, 1), o = along(s, off), d = along(s, dep), w0 = along(s, wa), xR = rayleighRange(w0);
    const sheetZ = d + o, light = (x: number, z: number) => epi + (1 - epi) * gaussianSheet(x, z - sheetZ, w0);
    const yF = Z0 - S * d, yS = Z0 - S * sheetZ;
    const edge = (sg: number): Pt[] => Array.from({ length: 41 }, (_, k) => { const x = 92 + (k / 40) * 318; return [x, yS - sg * S * sheetWaist((x - X0) / S, w0, xR)]; });
    const use = Math.min(xR, 30) * S;
    return (
      <svg viewBox="0 0 560 292" role="img" aria-label="Light-sheet microscope: light from the side, camera objective from above" style={{ width: '100%' }}>
        <rect x={X0 - 120} y={Z0 - 70} width={240} height={140} rx={6} fill="var(--bg)" stroke="var(--border)" />
        <g opacity={epi}><rect x={X0 - 120} y={Z0 - 70} width={240} height={140} rx={6} fill={C.blue} opacity={0.2} /><polygon points={`${X0 - 38},74 ${X0 + 38},74 ${X0 + 120},${Z0 - 70} ${X0 - 120},${Z0 - 70}`} fill={C.blue} opacity={0.2} /></g>
        <g opacity={1 - epi}>
          <polygon points={path([...edge(1), ...edge(-1).reverse()])} fill={C.blue} opacity={0.3} />
          <rect x={50} y={yS - 26} width={42} height={52} rx={6} fill="var(--panel)" stroke={C.blue} strokeWidth={1.6} />
          <text x={71} y={yS + 42} textAnchor="middle" fontSize={11.5} fill={C.blue}>lights the plane</text>
        </g>
        <rect x={X0 - 38} y={24 - S * d * 0.7} width={76} height={50} rx={6} fill="var(--panel)" stroke={C.green} strokeWidth={1.6} />
        <text x={X0 + 46} y={44 - S * d * 0.7} fontSize={11.5} fill={C.green}>objective of the camera</text>
        {DOTS.map((p, k) => { const e = light(p.x, p.z); return <circle key={k} cx={X0 + S * p.x} cy={Z0 - S * p.z} r={3} fill={e > 0.06 ? C.green : 'var(--muted)'} opacity={0.25 + 0.75 * clamp(e)} />; })}
        <line x1={X0 - 130} x2={X0 + 130} y1={yF} y2={yF} stroke={C.green} strokeDasharray="6 4" />
        <text x={X0 + 118} y={yF - 5} textAnchor="end" fontSize={11.5} fill={C.green} stroke="var(--panel)" strokeWidth={3.5} paintOrder="stroke">camera is focused here</text>
        {i === 4 && <g><line x1={X0 - use} x2={X0 + use} y1={Z0 + 84} y2={Z0 + 84} stroke={C.red} strokeWidth={3} /><text x={X0} y={Z0 + 99} textAnchor="middle" fontSize={11.5} fill={C.red}>{xR < 30 ? `thin over ${(2 * xR).toFixed(0)} µm` : 'thin over the whole sample'}</text></g>}
        <clipPath id="ls-cam"><rect x={420} y={Z0 - 62} width={132} height={124} rx={4} /></clipPath>
        <rect x={420} y={Z0 - 62} width={132} height={124} rx={4} fill="#0b0f14" />
        <g clipPath="url(#ls-cam)">{DOTS.map((p, k) => { const r = 2.6 + 1.1 * Math.abs(p.z - d), e = light(p.x, p.z); return <circle key={k} cx={486 + p.x * 2.1} cy={Z0 + (p.v - 0.5) * 112} r={r} fill="#5dff9a" opacity={clamp(e) * Math.min(1, (3 / r) ** 1.3)} />; })}</g>
        <text x={486} y={Z0 - 70} textAnchor="middle" fontSize={11.5} fill="var(--muted)">camera image</text>
      </svg>
    );
  };
  return <Walk title="Light from the side" draw={draw} note="Side view of a 60 × 35 µm sample, drawn to scale; the camera image is seen from above and its blur is schematic." steps={[
    { t: 'Light from above: everything glows', d: <>In an ordinary fluorescence microscope the light passes through the whole depth of the sample. Every dot glows, but the camera is focused on one plane only. The other dots add haze, and their dye fades for nothing.</> },
    { t: 'Light from the side: one plane glows', d: 'Now a second objective sends in a flat sheet of light from the left. Only dots inside the sheet glow. The rest stay dark, so there is no haze to remove, and the camera records the whole plane at once.' },
    { t: 'Sheet and focus must agree', d: 'The sheet has to lie exactly where the camera is focused. If the two drift apart, the dots that glow are blurred and the dots in focus are dark.', ctl: <Slider label="Sheet above or below the focus" unit="µm" value={off[2]} min={-10} max={10} step={0.5} onChange={(v) => setOff(2, v)} /> },
    { t: 'Move both together: a 3D picture', d: 'Move the sheet and the focus through the sample together (or move the sample) and take one picture per plane. The stack of pictures is the volume, and each plane was lit only once.', ctl: <Slider label="Depth of the plane" unit="µm" value={dep[3]} min={-14} max={14} step={0.5} onChange={(v) => setDep(3, v)} /> },
    { t: 'The catch: a thin sheet is short', d: <>A focused beam spreads again, and the tighter the focus, the faster it spreads (its <T id="rayleigh-range">Rayleigh range</T> is short). A very thin sheet is thin only in the middle.</>, ctl: <Slider label="Half-thickness of the sheet, w₀" unit="µm" value={wa[4]} min={0.8} max={4} step={0.1} onChange={(v) => setWa(4, v)} />, ask: { q: 'You make the sheet half as thick. How long is its thin part now?', a: ['A quarter as long', 'Half as long', 'Just as long'], right: 0, why: 'The length goes as the square of the thickness, so half the thickness costs three quarters of the length. The next section shows a way around it.' } },
  ]} />;
}

/* ---------- lattice ---------- */

const HEX = { kind: 'hex', na: 0.55, ring: 0.06 } as const, BES = { ...HEX, kind: 'bessel' } as const;
const kept = new Map<string, unknown>();
const keep = <V,>(k: string, f: () => V): V => { if (!kept.has(k)) kept.set(k, f()); return kept.get(k) as V; };
const pupil = (k: string, f: () => Col[]) => keep(`p${k}`, f);

export function LatticeWalk() {
  const [na, setNa] = useVals([0.35, 0, 0, 0, 0, 0, 0]);
  const [tilt, setTilt] = useVals([0, 0.4, 0, 0, 0, 0, 0]);
  const draw = (_: number, i: number) => {
    const key = i === 0 ? `g${na[0]}` : i === 1 ? `t${tilt[1]}` : i < 4 ? 'b' : 'h', moving = i === 0 || i === 3 || i > 4;
    const P = pupil(key, () => (i === 0 ? sheetPupil({ kind: 'gaussian', na: na[0], ring: 0 }) : i === 1 ? twoBeams(tilt[1]) : sheetPupil(i < 4 ? BES : HEX)));
    const end = keep(`e${key}${moving}`, () => endView(P, 3, moving)), side = keep(`s${key}${moving}`, () => sideView(P, 15, 3, moving));
    if (kept.size > 90) kept.clear();
    if (i === 6) {
      const z = Array.from({ length: 151 }, (_, k) => -3 + k * 0.04), p0 = swept(P, 0, 0), sh = z.map((v) => swept(P, 0, v) / p0);
      return <LinePlot height={270} xLabel="z: depth (µm)" yLabel="relative" legend="tr" yRange={[0, 1.25]} series={[
        { x: z, y: sh, label: 'light sheet', color: C.blue, width: 2 },
        { x: z, y: z.map(detection), label: 'camera objective', color: C.green, dash: '5 3' },
        { x: z, y: z.map((v, k) => sh[k] * detection(v)), label: 'recorded', color: C.red, width: 2.6 },
      ]} />;
    }
    return (
      <div className="ls-views ls-walk">
        <figure><figcaption>Light in the pupil</figcaption><PupilFig P={P} ring={i > 1 ? [HEX.na - HEX.ring, HEX.na] : undefined} size={130} /></figure>
        <Heatmap data={end} nx={101} ny={101} cmap="inferno" vmin={0} vmax={1} extent={[-3, 3, -3, 3]} axes={false} colorbar={false} maxWidth={170} title="Beam seen end-on" />
        <Heatmap data={side} nx={121} ny={81} cmap="inferno" vmin={0} vmax={1} extent={[-15, 15, -3, 3]} axes={false} aspect={0.42} colorbar={false} maxWidth={460} title="Beam seen from the side (30 µm long, 6 µm high)" />
      </div>
    );
  };
  const g = sheetStats(pupil(`g${na[0]}`, () => sheetPupil({ kind: 'gaussian', na: na[0], ring: 0 })), 'gaussian');
  const b = keep('sb', () => sheetStats(sheetPupil(BES), 'bessel')), h = keep('sh', () => sheetStats(sheetPupil(HEX), 'hex'));
  return <Walk title="How a lattice keeps a sheet thin" draw={draw} note="Calculated for 488 nm light in water, brightness on a linear scale. The pupil is the back opening of the illumination objective: each point of it sends one tilted plane wave into the sample." steps={[
    { t: 'The problem', d: <>Cells need a sheet well under 1 µm thick, but an ordinary (Gaussian) sheet that thin spreads within a few micrometers. This one is {g.thickness.toFixed(2)} µm thick and stays bright over {g.length.toFixed(0)} µm. A cell is 10 to 30 µm wide.</>, ctl: <Slider label="NA of the sheet" value={na[0]} min={0.1} max={0.4} step={0.01} onChange={(v) => setNa(0, v)} /> },
    { t: 'Two tilted waves make stripes that last', d: <>Send in just two plane waves, tilted equally up and down. Where they cross they <T id="interference">interfere</T>, and the stripes run straight along the beam without spreading. Reason: both waves have the same tilt, so they keep in step all the way.</>, ctl: <Slider label="Tilt of the two waves (NA)" value={tilt[1]} min={0.15} max={0.6} step={0.01} onChange={(v) => setTilt(1, v)} /> },
    { t: 'All directions with that tilt: a Bessel beam', d: <>Points at the same distance from the center of the pupil all have the same tilt. Light the whole ring and you get a <T id="bessel-beam">Bessel beam</T>: a thin core that lasts for {b.length.toFixed(0)} µm here, surrounded by rings.</> },
    { t: 'Sweep it sideways: the rings pile up', d: <>To make a sheet, the Bessel beam is swept sideways. The rings are swept too, and they light the planes above and below: only {(100 * b.inFocus).toFixed(0)}% of the light falls within the focal depth of the camera. The core is also very bright, about {(b.peak / 10).toFixed(0)}0 times the average, which is hard on living cells.</> },
    { t: 'Keep a few spots of the ring: a lattice', d: <>Now light only six places on the ring. They still share the same tilt, so the pattern still lasts. But six waves interfere into a regular grid of bright points, an <T id="lattice-light-sheet">optical lattice</T>. It lights the whole width at once, so its brightest point is only {h.peak.toFixed(1)} times the average. Gentle light for longer replaces a short, bright flash.</> },
    { t: 'Shake it: an even sheet', d: 'Move the lattice quickly from side to side while the camera collects light. The points blur into an even sheet with a thin bright layer in the middle. This is the usual “dithered” mode. Moving it in exact steps instead gives several pictures that software combines into a sharper one (structured illumination).' },
    { t: 'What the camera keeps', d: <>The sheet still has side bands, here up to {(100 * h.side).toFixed(0)}% of the center. The camera objective is focused on the middle layer and sees little of them, so the recorded layer is {h.recorded.toFixed(2)} µm thick. The side bands still light the sample, and software (<T id="deconvolution">deconvolution</T>) can remove much of the haze that is left.</>, ask: { q: 'You make the ring in the pupil thinner. What happens to the sheet?', a: ['It gets longer, with stronger side bands', 'It gets thinner and shorter', 'Nothing changes'], right: 0, why: 'A thinner ring means more equal tilts, so the waves stay in step for longer. The price is more light in the side bands. Try it in the lab below.' } },
  ]} />;
}
