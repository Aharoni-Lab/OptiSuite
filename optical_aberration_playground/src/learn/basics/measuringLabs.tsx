/** Demos of the "Measuring aberrations" chapter. Physics in measuringLogic.ts. */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { fmt } from '../../viz/format';
import { diskGrid } from '../maps';
import { ABS, W, esf, fringes, knife, lsf, mtfOf, rayError, reconstruct, shackHartmann, starImage, type AbId, type Mix } from './measuringLogic';
import { C, Draw, Facts, Verdict, path } from './ui';

const names = Object.fromEntries(ABS.map((a) => [a.id, a.name])) as Record<AbId, string>;
const cart = (f: (x: number, y: number) => number) => (r: number, t: number) => f(r * Math.cos(t), r * Math.sin(t));

function AbPicker({ mix, setMix, ids = ['spherical', 'coma', 'astig'], max = 0.8 }: { mix: Mix; setMix: (m: Mix) => void; ids?: AbId[]; max?: number }) {
  return <div className="cols cols-3">{ids.map((id) => <Slider key={id} label={names[id][0].toUpperCase() + names[id].slice(1)} value={mix[id] ?? 0} min={-max} max={max} step={0.02} digits={2} unit="λ" onChange={(v) => setMix({ ...mix, [id]: v })} />)}</div>;
}

const Star = ({ mix, dz, title }: { mix: Mix; dz: number; title: string }) => {
  const im = useMemo(() => starImage(mix, dz), [mix, dz]);
  const data = useMemo(() => { const m = Math.max(...im.data); return im.data.map((v) => Math.sqrt(v / m)); }, [im]);
  return <figure className="bx-fig"><Heatmap data={data} nx={im.w} ny={im.w} cmap="inferno" vmin={0} vmax={1} axes={false} colorbar={false} maxWidth={200} smooth /><figcaption>{title}</figcaption></figure>;
};
const ONE: { id: AbId | 'none'; label: string; tell: string }[] = [
  { id: 'none', label: 'perfect', tell: 'The two defocused disks are identical, with even rings: the lens is good.' },
  { id: 'spherical', label: 'spherical', tell: 'One side shows a bright outer ring, the other a bright center. Opposite sides that differ mean spherical aberration.' },
  { id: 'coma', label: 'coma', tell: 'The rings are off center, the same way on both sides, and the focus has a one-sided tail.' },
  { id: 'astig', label: 'astigmatism', tell: 'The disk is stretched one way on one side of focus and at 90° to that on the other. In focus it is a cross.' },
  { id: 'trefoil', label: 'trefoil (pinched mirror)', tell: 'A triangle that points the same way on both sides of focus: the mirror cell is squeezing the glass at three points.' },
];
/** Star test: the same star inside focus, in focus and outside focus. */
export function StarTestLab() {
  const [k, setK] = useState<(typeof ONE)[number]['id']>('spherical'), [a, setA] = useState(0.3), [dz, setDz] = useState(2);
  const mix = useMemo<Mix>(() => (k === 'none' ? {} : { [k]: a }), [k, a]);
  return (
    <div className="demo">
      <div className="bx-ctl"><span>What is wrong with the lens?</span><Segmented value={k} onChange={setK} options={ONE.map((o) => ({ value: o.id, label: o.label }))} /></div>
      <div className="bx-three"><Star mix={mix} dz={-dz} title="inside focus" /><Star mix={mix} dz={0} title="in focus" /><Star mix={mix} dz={dz} title="outside focus" /></div>
      <div className="cols cols-2"><Slider label="How much" value={a} min={0} max={0.6} step={0.02} digits={2} unit="λ" onChange={setA} /><Slider label="Defocus on each side" value={dz} min={0.5} max={3} step={0.1} digits={1} unit="λ" onChange={setDz} /></div>
      <Verdict>{ONE.find((o) => o.id === k)!.tell}</Verdict>
      <p className="note">Computed star images. Each is scaled to its own peak and shown with a square-root brightness scale.</p>
    </div>
  );
}

/** Foucault test: a knife crosses the focus while the camera looks back at the lit mirror. */
export function KnifeEdgeLab() {
  const [mix, setMix] = useState<Mix>({ spherical: 0.5 }), [kx, setKx] = useState(0), [dz, setDz] = useState(0);
  const data = useMemo(() => diskGrid(cart((x, y) => knife(mix, dz, kx, x, y)), 90), [mix, dz, kx]);
  const rays = [-1, -0.75, -0.5, -0.25, 0.25, 0.5, 0.75, 1].map((x) => ({ x, e: rayError(mix, dz, 0, x) }));
  return (
    <div className="demo">
      <div className="bx-two">
        <Draw w={340} h={220} label="Rays from a mirror passing a knife edge at the focus">
          <path d="M40,20 Q22,110 40,200" fill="none" stroke={C.blue} strokeWidth={5} />
          {rays.map((r) => { const y0 = 110 - r.x * 88, yk = 110 - r.e * 9, cut = r.e < kx; return <polyline key={r.x} points={path(cut ? [[34, y0], [240, yk]] : [[34, y0], [240, yk], [330, yk + (yk - y0) * (90 / 206)]])} fill="none" stroke={cut ? C.gray : C.red} strokeWidth={1.6} opacity={cut ? 0.6 : 1} />; })}
          <polygon points={path([[236, 218], [244, 218], [241, 110 - kx * 9], [239, 110 - kx * 9]])} fill="currentColor" /><text x={250} y={214}>knife</text><text x={52} y={214}>mirror</text><text x={332} y={16} textAnchor="end">camera looks back →</text>
        </Draw>
        <figure className="bx-fig"><Heatmap data={data} nx={90} ny={90} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} maxWidth={220} smooth /><figcaption>the mirror as the camera sees it</figcaption></figure>
      </div>
      <div className="cols cols-2"><Slider label="Raise the knife" value={kx} min={-4} max={4} step={0.05} digits={2} onChange={setKx} /><Slider label="Move the knife along the axis (defocus)" value={dz} min={-2} max={2} step={0.05} digits={2} unit="λ" onChange={setDz} /></div>
      <AbPicker mix={mix} setMix={setMix} />
      <Verdict>{Object.values(mix).every((v) => Math.abs(v ?? 0) < 0.03) ? (Math.abs(dz) < 0.05 ? 'Perfect mirror at focus: the whole mirror darkens at once as the knife cuts in.' : 'Perfect mirror, knife away from focus: a straight shadow crosses it.') : 'The shading looks like a landscape lit from one side: it shows the slope of the wavefront, not its height.'}</Verdict>
    </div>
  );
}

/** Shack–Hartmann sensor: spots move by the local slope, and the slopes give back the wavefront. */
export function ShackHartmannLab() {
  const [mix, setMix] = useState<Mix>({ spherical: 0.3, astig: 0.2 }), [n, setN] = useState(9), [noise, setNoise] = useState(0.1);
  const pts = useMemo(() => shackHartmann(mix, n, noise, 7), [mix, n, noise]), got = useMemo(() => reconstruct(pts), [pts]);
  const map = useMemo(() => diskGrid(cart((x, y) => W(mix, x, y)), 72), [mix]), p = 200 / n, gain = p * 0.16, lim = p * 0.48;
  return (
    <div className="demo">
      <div className="bx-three">
        <figure className="bx-fig"><Heatmap data={map} nx={72} ny={72} symmetric axes={false} colorbar={false} maxWidth={210} smooth /><figcaption>wavefront arriving</figcaption></figure>
        <figure className="bx-fig"><Draw w={220} h={220} max={230} label="Spots behind the lenslet array">
          {pts.map((q, i) => { const cx = 110 + q.x * 100, cy = 110 - q.y * 100, dx = Math.max(-lim, Math.min(lim, q.sx * gain)), dy = Math.max(-lim, Math.min(lim, q.sy * gain)); return <g key={i}><rect x={cx - p / 2} y={cy - p / 2} width={p} height={p} fill="none" stroke="var(--border)" /><circle cx={cx} cy={cy} r={1.2} fill={C.gray} /><line x1={cx} y1={cy} x2={cx + dx} y2={cy - dy} stroke={C.gray} /><circle cx={cx + dx} cy={cy - dy} r={Math.max(1.6, p * 0.1)} fill={C.red} /></g>; })}
        </Draw><figcaption>spots on the camera, one per lenslet</figcaption></figure>
        <Draw w={240} h={190} label="True and recovered coefficients">
          {ABS.map((a, i) => { const y = 24 + i * 32, k = 70, t = mix[a.id] ?? 0, g = Math.max(-1, Math.min(1, got[a.id])); return <g key={a.id}><text x={0} y={y + 4}>{a.name}</text><line x1={160} x2={160} y1={y - 12} y2={y + 12} stroke="var(--border)" /><rect x={160 + Math.min(0, t * k)} y={y - 9} width={Math.abs(t * k)} height={8} fill={C.blue} /><rect x={160 + Math.min(0, g * k)} y={y + 1} width={Math.abs(g * k)} height={8} fill={C.red} /></g>; })}
          <text x={0} y={186} style={{ fill: C.blue }}>■ true</text><text x={70} y={186} style={{ fill: C.red }}>■ recovered from the spots</text>
        </Draw>
      </div>
      <AbPicker mix={mix} setMix={setMix} max={0.6} />
      <div className="cols cols-2"><Slider label="Lenslets across the pupil" value={n} min={3} max={16} step={1} digits={0} onChange={setN} /><Slider label="Error in finding each spot" value={noise} min={0} max={1.5} step={0.05} digits={2} onChange={setNoise} /></div>
      <Verdict>{n < 5 ? 'Too few lenslets: fine detail in the wavefront averages out inside each one.' : noise > 0.8 ? 'Noisy spots still give fair answers for the large terms, because every lenslet contributes to the fit.' : 'Each spot shows the slope of its patch of the wavefront. Fitting all the slopes at once gives the aberrations.'}</Verdict>
    </div>
  );
}

/** Interferogram: contour lines of the wavefront, with adjustable tilt and single or double pass. */
export function InterferogramLab() {
  const [mix, setMix] = useState<Mix>({ spherical: 0, coma: 0, astig: 0.3 }), [tilt, setTilt] = useState(4), [pass, setPass] = useState<'1' | '2'>('2');
  const data = useMemo(() => diskGrid(cart((x, y) => fringes(mix, tilt, +pass, x, y)), 150), [mix, tilt, pass]);
  const map = useMemo(() => diskGrid(cart((x, y) => W(mix, x, y)), 72), [mix]);
  const flat = Object.values(mix).every((v) => Math.abs(v ?? 0) < 0.03);
  return (
    <div className="demo">
      <div className="bx-two">
        <figure className="bx-fig"><Heatmap data={data} nx={150} ny={150} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} maxWidth={250} smooth /><figcaption>interferogram</figcaption></figure>
        <figure className="bx-fig"><Heatmap data={map} nx={72} ny={72} symmetric axes={false} colorbar maxWidth={260} smooth /><figcaption>wavefront error (λ)</figcaption></figure>
      </div>
      <AbPicker mix={mix} setMix={setMix} ids={['defocus', 'spherical', 'coma', 'astig']} max={1.5} />
      <div className="cols cols-2"><Slider label="Tilt between the beams" value={tilt} min={0} max={10} step={0.5} digits={1} unit="fringes per radius" onChange={setTilt} /><div className="bx-ctl"><span>Light passes the error</span><Segmented small value={pass} onChange={setPass} options={[{ value: '1', label: 'once (a lens)' }, { value: '2', label: 'twice (a mirror in reflection)' }]} /></div></div>
      <Verdict>{flat ? (tilt < 0.5 ? 'No error and no tilt: one uniform shade, called a null.' : 'No error: straight, evenly spaced fringes. The tilt was added on purpose.') : pass === '2' ? 'Bent fringes show the error. In double pass each fringe of bending means only half a wave of wavefront error.' : 'Bent fringes show the error: one fringe spacing of bending is one wave.'}</Verdict>
    </div>
  );
}

/** Slanted edge: edge → line → MTF. */
export function SlantedEdgeLab() {
  const [s, setS] = useState(1), [noise, setNoise] = useState(0);
  const x = useMemo(() => Array.from({ length: 161 }, (_, i) => -8 + i * 0.1), []);
  const jit = useMemo(() => x.map((_, i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return 2 * (v - Math.floor(v)) - 1; }), [x]);
  const e = x.map((v, i) => esf(v, s) + noise * 0.01 * jit[i]), l = x.map((v, i) => (i === 0 || i === 160 ? 0 : (e[i + 1] - e[i - 1]) / 0.2)), f = Array.from({ length: 51 }, (_, i) => i * 0.02);
  const m = f.map((q) => { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { a += l[i] * Math.cos(2 * Math.PI * q * x[i]) * 0.1; b += l[i] * Math.sin(2 * Math.PI * q * x[i]) * 0.1; } return Math.hypot(a, b); });
  const f50 = Math.sqrt(Math.LN2 / 2) / (Math.PI * s), N = 40;
  const img = useMemo(() => { const o = new Float64Array(N * N); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) o[r * N + c] = esf((c - N / 2) * Math.cos(0.09) + (r - N / 2) * Math.sin(0.09), Math.hypot(s, 0.3)); return o; }, [s]);
  return (
    <div className="demo">
      <div className="bx-four">
        <figure className="bx-fig"><Heatmap data={img} nx={N} ny={N} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} maxWidth={170} /><figcaption>1. photo of a slanted edge</figcaption></figure>
        <div><LinePlot height={160} xLabel="pixels" yLabel="ESF" legend="none" yRange={[-0.1, 1.1]} series={[{ x, y: e, color: C.blue }]} /><div className="small muted">2. edge spread: brightness across the edge</div></div>
        <div><LinePlot height={160} xLabel="pixels" yLabel="LSF" legend="none" series={[{ x, y: l, color: C.red, width: 1 }, { x, y: x.map((v) => lsf(v, s)), color: C.gray, dash: '4 3' }]} /><div className="small muted">3. line spread: its slope</div></div>
        <div><LinePlot height={160} xLabel="cycles per pixel" yLabel="MTF" legend="none" yRange={[0, 1.1]} series={[{ x: f, y: m, color: C.green }, { x: f, y: f.map((q) => mtfOf(q, s)), color: C.gray, dash: '4 3' }]} vlines={[{ x: 0.5, label: 'Nyquist', color: C.gold }]} /><div className="small muted">4. MTF: its Fourier transform</div></div>
      </div>
      <div className="cols cols-2"><Slider label="Blur of the camera (σ)" value={s} min={0.4} max={3} step={0.05} digits={2} unit="pixels" onChange={setS} /><Slider label="Noise in the photo" value={noise} min={0} max={5} step={0.5} digits={1} unit="%" onChange={setNoise} /></div>
      <Facts items={[['MTF50', `${fmt(f50, 3)} cycles per pixel`], ['10–90% edge width', `${fmt(2.563 * s, 3)} pixels`]]} />
      <Verdict>{noise > 1.5 ? 'Taking the slope amplifies noise, so real measurements average many rows of the edge.' : 'A blurrier edge is wider, its slope is lower and broader, and its MTF falls sooner. All three describe the same blur.'}</Verdict>
    </div>
  );
}
