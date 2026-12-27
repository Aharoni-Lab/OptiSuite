/** Guided lessons on waves: wavefront error, PV and RMS, adding arrows, gratings, the blaze and the DMD. */
import { useState } from 'react';
import { Slider, Segmented } from '../../ui/controls';
import { fmt } from '../../viz/format';
import { C, Draw, RayLine, path, type Pt } from '../basics/ui';
import { wavelengthColor } from '../glossaryViz2';
import { dmdOrders, gratingOrders, sawtoothEfficiency } from '../diffractionLogic';
import { T } from '../kit';
import { along, at, clamp, mix, on, useVals, Walk } from './Walk';
import { chain, nArrows, pvRms, SLICE, strehl, waveRay, type P2, type SliceId } from './logic';

const line = (n: number, f: (t: number) => Pt) => path(Array.from({ length: n + 1 }, (_, i) => f(i / n)));

/* ---------- wavefront error → ray error ---------- */

export function WavefrontErrorWalk() {
  const [shape, setShape] = useState<SliceId>('coma');
  const [amt, setAmt] = useState(1);
  const F: P2 = [500, 135], R = 390, a0 = 0.27, big = 13;
  const RHO = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
  const draw = (s: number, i: number) => {
    const last = i === 5, id: SliceId = last ? shape : 'coma', A = last ? amt : 1;
    const k = clamp(s - 1), w = (r: number) => k * A * big * SLICE[id](r);
    const wave = line(80, (t) => waveRay(F, R, a0, w, -1 + 2 * t).p);
    const px = (r: number) => 250 + r * 170, py = (v: number) => 338 - v * 3;
    return (
      <Draw w={600} h={404} max={760} label="A converging wave, its error, and where the rays land">
        <line className="ax" x1={20} x2={590} y1={F[1]} y2={F[1]} />
        <line x1={F[0]} x2={F[0]} y1={28} y2={242} stroke="currentColor" opacity={0.5} />
        <text className="m" x={F[0] + 8} y={40}>image plane</text>
        {s > 1.02 && <polyline points={line(60, (t) => waveRay(F, R, a0, () => 0, -1 + 2 * t).p)} fill="none" stroke={C.blue} strokeWidth={2} strokeDasharray="6 4" opacity={on(s, 2)} />}
        {RHO.map((r) => { const q = waveRay(F, R, a0, w, r), show = 0.85 * (1 - 0.75 * at(s, 3)), y = mix(F[1], q.hit, 1); return <g key={r}>
          <polyline points={path([q.p, [F[0], y]])} fill="none" stroke={C.gold} strokeWidth={1.6} opacity={s < 2 ? show * (1 - 0.7 * at(s, 2)) : show * on(s, 4) + 0.15} />
          {on(s, 3) > 0 && <line x1={q.ideal[0]} y1={q.ideal[1]} x2={q.p[0]} y2={q.p[1]} stroke={C.green} strokeWidth={7} opacity={at(s, 3) + (s > 4.5 ? 0.35 : 0)} />}
          {on(s, 4) > 0 && <circle cx={F[0]} cy={y} r={3.6} fill={C.red} opacity={on(s, 4)} />}
        </g>; })}
        {at(s, 1) > 0 && [-0.75, 0.75].map((r) => { const q = waveRay(F, R, a0, () => 0, r).p, a = Math.atan2(F[1] - q[1], F[0] - q[0]), m = 11; const c = (u: number, v: number): Pt => [q[0] + u * Math.cos(a) - v * Math.sin(a), q[1] + u * Math.sin(a) + v * Math.cos(a)]; return <polyline key={r} points={path([c(m, 0), c(m, m), c(0, m)])} fill="none" stroke={C.red} strokeWidth={2} opacity={at(s, 1)} />; })}
        <polyline points={wave} fill="none" stroke={s > 1.5 ? C.red : C.blue} strokeWidth={3} />
        <text x={34} y={24} style={{ fill: s > 1.5 ? C.red : C.blue }}>{s > 1.5 ? 'real wave' : 'perfect wave'}</text>
        {s > 1.5 && <text x={34} y={256} style={{ fill: C.blue }}>dashed: reference sphere</text>}
        {on(s, 5) > 0 && <g opacity={on(s, 5)}>
          <line x1={72} x2={428} y1={338} y2={338} stroke="var(--muted)" /><line x1={250} x2={250} y1={290} y2={386} stroke="var(--grid)" />
          <polyline points={line(80, (t) => { const r = -1 + 2 * t; return [px(r), py(A * big * SLICE[id](r))]; })} fill="none" stroke={C.green} strokeWidth={3} />
          <text x={76} y={300} style={{ fill: C.green }}>W across the pupil</text>
          <text className="m" x={90} y={398} textAnchor="middle">bottom edge</text><text className="m" x={420} y={398} textAnchor="middle">top edge</text>
        </g>}
      </Draw>
    );
  };
  return <Walk title="How a wavefront error turns into a blurred spot" draw={draw} note="The error is drawn thousands of times too large: a real one is a fraction of a micrometer. The rays are true normals to the red curve." steps={[
    { t: 'A perfect wave', d: 'A perfect lens sends out a wave shaped like part of a sphere. The center of that sphere is the image point, so the wave closes in on one point.' },
    { t: 'Rays cross the wave at right angles', d: 'A ray only shows which way a piece of the wave is moving, and that is always straight ahead, at 90° to the wave. All of these rays meet at the same point.' },
    { t: 'A real wave has the wrong shape', d: <>A real lens delays some parts of the wave and lets others run ahead. The dashed curve is the sphere we wanted. It is called the <b>reference sphere</b>.</> },
    { t: 'The gap between them is W', d: <>The green bars measure the gap at each place in the pupil. That gap is the <T id="wavefront-error">wavefront error</T> W, also called the optical path difference (OPD).</>, ask: { q: 'Which part of W makes a ray miss the image point?', a: ['How large the gap is there', 'How steeply the gap changes there'], right: 1, why: 'If the whole wave were ahead by the same amount, it would still be a sphere with the same center. Only a change of W from one place to the next tilts the wave.' } },
    { t: 'The slope of W tilts the ray', d: 'Where the red wave is tilted against the dashed one, its ray leaves at a different angle and lands away from the ideal point. The red dots are the landing points: the blurred spot.' },
    { t: 'W is drawn as a curve across the pupil', d: 'Designers plot W from one edge of the pupil to the other. Flat parts of the curve give rays that land correctly. Steep parts give the largest misses.', ctl: <><Segmented small value={shape} onChange={setShape} options={[{ value: 'coma', label: 'coma' }, { value: 'spherical', label: 'spherical' }, { value: 'defocus', label: 'defocus' }]} /><Slider label="Amount of error" value={amt} min={-1} max={1} step={0.05} digits={2} onChange={setAmt} /></> },
  ]} />;
}

/* ---------- peak-to-valley and RMS ---------- */

const BUMP = (w: number) => (r: number) => Math.exp(-((r / w) ** 2));
export function RmsWalk() {
  const [width, setWidth] = useState(0.12);
  const draw = (s: number, i: number) => {
    const bump = BUMP(i === 4 ? width : 0.12), k = clamp(s - 3);
    const W = (r: number) => mix(r * r, bump(Math.abs(r)), k);
    const v = pvRms(W), x = (r: number) => 300 + 230 * r, y = (w: number) => 250 - 190 * w;
    return (
      <Draw w={600} h={330} max={740} label="Peak-to-valley and RMS of a wavefront">
        <line x1={60} x2={540} y1={250} y2={250} stroke="var(--muted)" /><text className="m" x={300} y={274} textAnchor="middle">position across the pupil</text>
        {on(s, 2) > 0 && <g opacity={on(s, 2)}>
          <rect x={70} width={460} y={y(v.mean + v.rms)} height={y(v.mean - v.rms) - y(v.mean + v.rms)} fill={C.blue} opacity={0.16 * on(s, 3)} />
          <line x1={70} x2={530} y1={y(v.mean)} y2={y(v.mean)} stroke={C.blue} strokeWidth={2} strokeDasharray="6 4" /><text x={64} y={y(v.mean) + 4} textAnchor="end" style={{ fill: C.blue }}>mean</text>
        </g>}
        {at(s, 2) > 0 && Array.from({ length: 23 }, (_, j) => -1 + (j + 0.5) / 11.5).map((r) => <line key={r} x1={x(r)} x2={x(r)} y1={y(v.mean)} y2={y(W(r))} stroke={C.blue} strokeWidth={3} opacity={0.6 * at(s, 2)} />)}
        <polyline points={line(160, (t) => { const r = -1 + 2 * t; return [x(r), y(W(r))]; })} fill="none" stroke={C.red} strokeWidth={3} />
        {on(s, 1) > 0 && <g opacity={on(s, 1)}><line x1={556} x2={556} y1={y(0)} y2={y(1)} stroke={C.green} strokeWidth={2} />{[0, 1].map((w) => <g key={w}><line x1={548} x2={564} y1={y(w)} y2={y(w)} stroke={C.green} strokeWidth={2} /><line x1={70} x2={548} y1={y(w)} y2={y(w)} stroke={C.green} strokeDasharray="2 5" /></g>)}<text x={572} y={160} style={{ fill: C.green }}>PV</text></g>}
        {on(s, 3) > 0 && <text x={300} y={308} textAnchor="middle" opacity={on(s, 3)} style={{ fontSize: 14 }}>PV = 0.25 wave, RMS = {fmt(0.25 * v.rms, 2)} wave → Strehl ratio {strehl(0.25 * v.rms).toFixed(2)}</text>}
      </Draw>
    );
  };
  return <Walk title="Two ways to put a number on a wavefront" draw={draw} steps={[
    { t: 'W is a whole curve', d: 'This is the wavefront error across the pupil of a slightly defocused lens. On a data sheet, someone has to turn it into one number.' },
    { t: 'Peak-to-valley: highest minus lowest', d: <>The <T id="peak-to-valley">peak-to-valley</T> (PV) looks at two points only, the highest and the lowest. Everything between them is ignored.</> },
    { t: 'RMS: how far from the mean, on average', d: <>Take the distance of every point from the mean, square it, average over the pupil area, and take the square root. That is the <T id="rms-wavefront-error">RMS</T>. Every point counts.</> },
    { t: 'The two numbers for this wave', d: 'The blue band is one RMS above and below the mean. For defocus the PV is about 3.5 times the RMS, but that ratio holds only for this shape.', ask: { q: 'Now flatten the whole wavefront except for one narrow bump of the same height. What happens to the image?', a: ['It stays as blurred: the PV is the same', 'It gets better: most of the wave is now fine'], right: 1, why: 'Nearly all the light now passes through a flat part of the wave. The PV cannot see that; the RMS can.' } },
    { t: 'Same PV, very different image', d: <>The PV has not moved, but the RMS has dropped, and with it the damage. The <T id="strehl">Strehl ratio</T> (peak brightness compared with a perfect lens) follows the RMS. Make the bump wider and watch both.</>, ctl: <Slider label="Width of the bump" value={width} min={0.05} max={0.8} step={0.01} digits={2} onChange={setWidth} /> },
  ]} />;
}

/* ---------- arrows ---------- */

function Arrows({ phases, x, y, len, color = C.blue, sum = true, apart = 0 }: { phases: number[]; x: number; y: number; len: number; color?: string; sum?: boolean; /** moves the last arrow aside, so that two opposite arrows can both be seen */ apart?: number }) {
  const c = chain(phases, len).map(([a, b]): Pt => [x + a, y - b]), e = c[c.length - 1];
  const head = (a: Pt, b: Pt, k: number, col: string) => { const t = Math.atan2(b[1] - a[1], b[0] - a[0]); return <polygon points={path([b, [b[0] - k * Math.cos(t - 0.42), b[1] - k * Math.sin(t - 0.42)], [b[0] - k * Math.cos(t + 0.42), b[1] - k * Math.sin(t + 0.42)]])} fill={col} />; };
  return <g>
    {c.slice(1).map((p, i) => <g key={i} transform={apart && i === c.length - 2 ? `translate(0 ${apart})` : undefined}><line x1={c[i][0]} y1={c[i][1]} x2={p[0]} y2={p[1]} stroke={color} strokeWidth={2.4} />{len > 11 && head(c[i], p, Math.min(9, len * 0.4), color)}</g>)}
    {sum && Math.hypot(e[0] - x, e[1] - y) > 4 && <g><line x1={x} y1={y} x2={e[0]} y2={e[1]} stroke={C.red} strokeWidth={4} opacity={0.75} />{head([x, y], e, 12, C.red)}</g>}
    <circle cx={x} cy={y} r={3.5} fill="currentColor" />
  </g>;
}

export function ArrowsWalk() {
  const [v, set] = useVals([0, 0.15, 0.5, 1, 1.17, 1.05]);
  const [N, setN] = useState(12);
  const draw = (s: number, i: number) => {
    const p = along(s, v), n = i < 4 ? 2 : i === 4 ? 6 : N, lam = 60;
    const sin = clamp(n > 2 ? 0.2 * p : (p * lam) / 90, 0, 0.9), th = Math.asin(sin);
    const gap = n > 2 ? 200 / (n - 1) : 90, y0 = 150, ys = Array.from({ length: n }, (_, j) => y0 + ((n - 1) / 2 - j) * gap);
    const len = n === 2 ? 74 : 200 / n, I = nArrows(n, p), gx = (u: number) => 50 + (u + 0.25) * 200;
    const extra = gap * Math.sin(th);
    return (
      <Draw w={600} h={400} max={760} label="Light from equally spaced slits, added as arrows">
        <line x1={110} x2={110} y1={26} y2={274} stroke="currentColor" strokeWidth={6} opacity={0.75} />
        {ys.map((y) => <rect key={y} x={105} width={10} y={y - (n > 6 ? 3 : 6)} height={n > 6 ? 6 : 12} fill="var(--panel)" />)}
        {[24, 48, 72, 96].map((x) => <line key={x} x1={x - 4} x2={x - 4} y1={40} y2={260} stroke={C.blue} opacity={0.35} strokeWidth={2} />)}
        {ys.map((y) => <polyline key={y} points={path([[112, y], [112 + 150 * Math.cos(th), y - 150 * Math.sin(th)]])} fill="none" stroke={C.gold} strokeWidth={n > 6 ? 1.2 : 2} />)}
        {n === 2 && p > 0.02 && <g><polyline points={path([[112, ys[0]], [112 + extra * Math.cos(th), ys[0] - extra * Math.sin(th)]])} fill="none" stroke={C.red} strokeWidth={5} /><polyline points={path([[112, ys[1]], [112 + extra * Math.cos(th), ys[0] - extra * Math.sin(th)]])} fill="none" stroke="var(--muted)" strokeDasharray="4 4" /><text x={122 + extra * Math.cos(th)} y={ys[0] + 14} style={{ fill: C.red }}>extra path</text></g>}
        <text className="m" x={110} y={294} textAnchor="middle">{n} slits</text>
        <Arrows apart={n === 2 ? 14 * clamp(1 - Math.abs(p - 0.5) / 0.06) : 0} phases={Array.from({ length: n }, (_, j) => j * p)} x={330} y={n > 2 && p % 1 > 0.02 ? 195 : 165} len={len} />
        <text x={330} y={40}>extra path per slit: {fmt(p, 3)} wave{p === 1 ? '' : 's'}</text>
        <text x={330} y={60} style={{ fill: C.red }}>sum of the arrows → brightness {(I * 100).toFixed(0)}%</text>
        <g><line x1={50} x2={550} y1={380} y2={380} stroke="var(--muted)" />
          <polyline points={line(400, (t) => { const u = -0.25 + 2.5 * t; return [gx(u), 380 - 66 * nArrows(n, u)]; })} fill="none" stroke={C.purple} strokeWidth={2} opacity={i === 0 ? 0.35 : 1} />
          <circle cx={gx(p)} cy={380 - 66 * I} r={6} fill={C.red} />
          {[0, 1, 2].map((m) => <text key={m} className="m" x={gx(m)} y={396} textAnchor="middle">order {m}</text>)}</g>
      </Draw>
    );
  };
  const sl = (k: number, max: number) => <Slider label="Extra path per slit (waves)" value={v[k]} min={0} max={max} step={0.01} digits={2} onChange={(q) => set(k, q)} />;
  return <Walk title="Why slits make bright and dark directions" draw={draw} note="Each arrow stands for the light from one slit. Its length is the strength of the wave and its direction is the phase: one full turn is one wavelength of path. The angles of the rays are not to scale. Brightness is the length of the sum, squared." steps={[
    { t: 'Straight ahead: everything in step', d: 'A flat wave reaches two slits. Look straight ahead: the light from both slits travels equally far and arrives in step. Draw each contribution as an arrow. The two arrows point the same way, so they add to the longest possible sum.' },
    { t: 'To the side, one path is longer', d: 'Look a little upward. The light from the lower slit has a bit farther to go (red). It arrives later, so its arrow is turned. The sum is shorter and the light dimmer.', ctl: sl(1, 0.5) },
    { t: 'Half a wave behind: darkness', d: 'When the extra path is half a wavelength, a crest from one slit meets a trough from the other. The arrows point in opposite directions and the sum is zero. Light plus light gives dark.' },
    { t: 'A whole wave behind: bright again', d: <>One full wavelength behind means one full turn of the arrow, so it points forward again. This bright direction is <b>order 1</b>. Two wavelengths give order 2, and so on. These are the <T id="diffraction-order">diffraction orders</T>.</>, ask: { q: 'Use six slits with the same spacing instead of two. What happens to the bright directions?', a: ['They move closer together', 'They stay, but get narrower'], right: 1, why: 'The spacing sets the extra path, so the directions stay. But six arrows curl into a closed ring after a much smaller turn, so the light dies away much sooner.' } },
    { t: 'Six slits: dark after a small step', d: 'Just beside order 1, each arrow is turned only a little more than the one before. Six of them already curl into a closed ring, and the sum vanishes. Two arrows would still be nearly in line here.', ctl: sl(4, 2) },
    { t: 'Many slits: sharp, separate beams', d: 'The more slits, the smaller the step that closes the ring, and the sharper each order. A real grating has thousands of lines, so its orders are extremely fine.', ctl: <><Slider label="Number of slits" value={N} min={2} max={30} step={1} digits={0} onChange={setN} />{sl(5, 2)}</> },
  ]} />;
}

/* ---------- grating equation ---------- */

export function GratingWalk() {
  const [v, set] = useVals([600, 600, 600, 600, 300, 300]);
  const [ang, setAng] = useState(0);
  const [grooves, setGrooves] = useState(2);
  const draw = (s: number, i: number) => {
    const lines = i === 5 ? 600 : along(s, v), d = 1000 / lines, thI = i === 3 ? ang : 0;
    const G: Pt = [170, 170], L = 330, cols = i < 2 ? [532] : [700, 620, 532, 480, 420];
    const end = (th: number, r = L): Pt => [G[0] + r * Math.cos(th), G[1] - r * Math.sin(th)];
    if (i === 5) {
      // two sodium lines in first order, drawn as order shapes of width λ/N
      const lam = [0.589, 0.5896], N = 10 ** grooves, x = (l: number) => 300 + (l - 0.5893) * 1000 * 150;
      const shape = (l: number) => { const g = (l0: number) => { const u = Math.PI * N * (l - l0) / l0; return Math.abs(u) < 1e-9 ? 1 : (Math.sin(u) / u) ** 2; }; return g(lam[0]) + g(lam[1]); };
      const xs = Array.from({ length: 501 }, (_, k) => 0.5879 + (0.0028 * k) / 500), top = Math.max(...xs.map(shape));
      return <Draw w={600} h={350} max={740} label="Two close wavelengths seen by gratings with more and more lines">
        <line x1={60} x2={540} y1={270} y2={270} stroke="var(--muted)" />
        {lam.map((l) => <line key={l} x1={x(l)} x2={x(l)} y1={60} y2={270} stroke={C.gold} strokeDasharray="4 4" />)}
        <polyline points={path(xs.map((l): Pt => [x(l), 270 - (190 * shape(l)) / top]))} fill="none" stroke={C.purple} strokeWidth={3} />
        <text x={x(lam[0]) - 6} y={50} textAnchor="end">589.0 nm</text><text x={x(lam[1]) + 6} y={50}>589.6 nm</text>
        <text x={300} y={302} textAnchor="middle">{Math.round(N).toLocaleString('en-US')} lines lit, order 1: smallest visible difference {fmt(589.3 / N, 2)} nm</text>
        <text x={300} y={328} textAnchor="middle" style={{ fill: 589.3 / N < 0.6 ? C.green : C.red }}>{589.3 / N < 0.6 ? 'the two lines are separated' : 'the two lines blur into one'}</text>
      </Draw>;
    }
    return (
      <Draw w={600} h={350} max={740} label="A grating sending light into orders">
        <polyline points={path([[G[0] - 150 * Math.cos(thI), G[1] + 150 * Math.sin(thI)], G])} stroke={i < 2 ? wavelengthColor(532) : 'currentColor'} strokeWidth={5} fill="none" opacity={0.8} />
        <text className="m" x={18} y={i === 3 && ang > 8 ? 330 : 150}>{i < 2 ? 'green light' : 'white light'}</text>
        <line x1={G[0]} x2={G[0]} y1={60} y2={280} stroke={C.gray} strokeWidth={5} strokeDasharray={`${clamp(1800 / lines, 2, 8)} ${clamp(1800 / lines, 2, 8)}`} />
        <text className="m" x={G[0]} y={302} textAnchor="middle">{Math.round(lines)} lines/mm</text>
        {cols.map((nm) => gratingOrders(d, nm / 1000, thI, i === 2 || i === 3 ? 2 : 3).map((o) => {
          if (o.theta === null || (i === 0 && o.m !== 0 && o.m !== 1)) return null;
          const t = (o.theta * Math.PI) / 180, op = i === 0 && o.m === 1 ? 0.9 : 0.9, r = Math.min(L * (Math.abs(o.m) === 2 ? 0.93 : Math.abs(o.m) === 3 ? 0.86 : 1), 150 / Math.max(0.01, Math.abs(Math.sin(t))));
          return <polyline key={`${nm}${o.m}`} points={path([G, end(t, r)])} fill="none" stroke={o.m === 0 && cols.length > 1 ? 'currentColor' : wavelengthColor(nm)} strokeWidth={o.m === 0 ? 3 : 2.4} opacity={op} />;
        }))}
        {gratingOrders(d, 0.532, thI, 2).map((o) => { if (o.theta === null || (i === 0 && o.m !== 0 && o.m !== 1)) return null; const t = (o.theta * Math.PI) / 180, p = end(t, Math.min(L + 14, 158 / Math.max(0.01, Math.abs(Math.sin(t))))); return p[1] > 12 && p[1] < 340 && <text key={o.m} x={Math.min(p[0], 556)} y={p[1] + 4}>m = {o.m < 0 ? `−${-o.m}` : o.m}</text>; })}
      </Draw>
    );
  };
  return <Walk title="The grating equation, one idea at a time" draw={draw} steps={[
    { t: 'One rule sets the direction', d: <>Neighboring grooves are a distance d apart. In the direction θ, light from one groove travels d·sin θ farther than light from the next. When that extra path is exactly one wavelength, all the grooves are in step: this is order 1.<br /><b>d·sin θ = mλ</b>, with m = 1.</> },
    { t: 'Finer lines bend the light more', d: 'If the grooves are closer together, the light has to turn further to collect one wavelength of extra path. Orders that would need sin θ above 1 do not exist: they drop out one after another.', ctl: <Slider label="Lines per millimeter" value={v[1]} min={150} max={1700} step={10} digits={0} onChange={(q) => set(1, q)} /> },
    { t: 'Each color has its own angle', d: 'Red has a longer wavelength than blue, so it has to turn further. White light opens into a spectrum in every order except order 0, where the extra path is zero for every color.', ask: { q: 'In a rainbow made by a prism, blue is bent most. And here?', a: ['Blue is bent most here too', 'Red is bent most'], right: 1, why: 'A grating bends in proportion to the wavelength. A prism bends according to the refractive index, which is higher for blue.' } },
    { t: 'Tilting the incoming beam shifts everything', d: 'If the light arrives at an angle, that angle is simply the new starting point: sin θ(out) = sin θ(in) + mλ/d. Order 0 goes straight on, and the other orders move with it.', ctl: <Slider label="Angle of the incoming beam" value={ang} min={-40} max={40} step={1} digits={0} unit="°" onChange={setAng} /> },
    { t: 'High orders overlap', d: <>In order 2 the blue at 420 nm lands where 840 nm would land in order 1. In order 3 it lands on the orange-red (630 nm) of order 2. The range of colors that is safe from this is the <b>free spectral range</b>, λ/m, and it shrinks in high orders. Spectrometers block the unwanted order with a filter.</> },
    { t: 'More lines separate closer colors', d: <>How close can two wavelengths be? Each order gets sharper with every line that is lit, so the <T id="resolving-power">resolving power</T> is the order times the number of lines: R = mN. The two yellow lines of sodium need about 1000.</>, ctl: <Slider label="Lines lit (power of ten)" value={grooves} min={2} max={4} step={0.05} digits={2} onChange={setGrooves} /> },
  ]} />;
}

/* ---------- blaze ---------- */

export function BlazeWalk() {
  const [v, set] = useVals([0, 0, 0.5, 1, 1]);
  const [lam, setLam] = useState(550);
  const draw = (s: number, i: number) => {
    const a0 = along(s, v), a = i === 4 ? (a0 * 550) / lam : a0, x = (u: number) => 300 + 95 * u, env = clamp(s, 0, 1);
    const pitch = 76, ang = (a0 * 24) / pitch;
    return (
      <Draw w={600} h={370} max={740} label="Groove shape and how much light each order receives">
        {Array.from({ length: 6 }, (_, k) => { const X = 72 + k * pitch, h = 24 * a0; return <g key={k}><polygon points={path([[X, 96], [X + pitch, 96 - h], [X + pitch, 96], [X + pitch, 112], [X, 112]])} fill={C.gray} opacity={0.45} /><line x1={X} y1={96} x2={X + pitch} y2={96 - h} stroke="currentColor" strokeWidth={3} /></g>; })}
        <RayLine pts={[[300, 10], [300, 82]]} color={C.gold} width={2.6} />
        <RayLine pts={[[300, 82], [300 + 90 * Math.sin(2 * ang), 82 - 72 * Math.cos(2 * ang)]]} color={C.red} width={2.6} />
        <text className="m" x={64} y={134}>grooves in profile (slope exaggerated)</text>
        <line x1={30} x2={570} y1={330} y2={330} stroke="var(--muted)" />
        {env > 0 && <polyline points={line(240, (t) => { const u = -2.8 + 5.6 * t; return [x(u), 330 - 165 * sawtoothEfficiency(u, a)]; })} fill="none" stroke={C.red} strokeWidth={2} strokeDasharray="6 4" opacity={env} />}
        {[-2, -1, 0, 1, 2].map((m) => { const e = sawtoothEfficiency(m, a); return <g key={m}><line x1={x(m)} x2={x(m)} y1={330} y2={330 - 165 * mix(0.5, e, env)} stroke={wavelengthColor(i === 4 ? lam : 550)} strokeWidth={16} opacity={env > 0 ? 1 : 0.5} /><text className="m" x={x(m)} y={349} textAnchor="middle">order {m < 0 ? `−${-m}` : m}</text>{env > 0.5 && e >= 0.01 && <text x={x(m) + 12} y={Math.min(322, 326 - 165 * e)}>{(100 * e).toFixed(0)}%</text>}</g>; })}
      </Draw>
    );
  };
  return <Walk title="How a sawtooth puts the light where you want it" draw={draw} steps={[
    { t: 'The spacing fixes the directions', d: 'A grating can send light into several orders. Their positions depend only on the groove spacing and the wavelength. Nothing in the next steps will move them.' },
    { t: 'Each groove is a small mirror', d: 'The dashed curve is what a single groove does alone: it reflects light in its mirror direction, spread out by diffraction. An order gets only as much light as this curve allows. Flat grooves send all of it into order 0, which is useless for separating colors.' },
    { t: 'Tilt the facets and the curve slides', d: 'Tilting every groove turns its mirror direction. The dashed curve slides across the orders, and the light moves from order 0 toward order 1.', ctl: <Slider label="Tilt of the facets (order it aims at)" value={v[2]} min={0} max={2} step={0.02} digits={2} onChange={(q) => set(2, q)} /> },
    { t: 'Blazed: the mirror aims at an order', d: <>When the mirror direction and order 1 coincide, order 1 gets everything, because all the other orders lie on zeros of the dashed curve. This is a <T id="blazed-grating">blazed grating</T>.</>, ask: { q: 'The tilt is now fixed. What happens if you use another color?', a: ['Nothing changes', 'The order moves away from the mirror direction and gets less light'], right: 1, why: 'The mirror direction does not depend on color, but the direction of the order does.' } },
    { t: 'It works best at one wavelength', d: 'The wavelength for which the two directions agree is the blaze wavelength, here 550 nm. Away from it, light leaks into the neighboring orders.', ctl: <Slider label="Wavelength" value={lam} min={380} max={750} step={5} digits={0} unit="nm" onChange={setLam} /> },
  ]} />;
}

/* ---------- DMD ---------- */

export function DmdWalk() {
  const [v, set] = useVals([0, 0, 4.6, 12, 12]);
  const [nm, setNm] = useState(532);
  const [per, setPer] = useState(4);
  const draw = (s: number, i: number) => {
    const tilt = along(s, v), lam = (i === 3 ? nm : 544) / 1000;
    const o = dmdOrders({ lambda: lam, pitch: 7.56, tiltDeg: tilt, incDeg: 24, state: 'on' });
    const step = (lam / 7.56) * 560, X = (m: number) => 335 + m * step, Y = (m: number) => 285 - m * step;
    const col = wavelengthColor(lam * 1000), best = o.best.eta;
    return (
      <Draw w={600} h={362} max={740} label="Mirrors of a DMD and the directions the light takes">
        {Array.from({ length: 25 }, (_, k) => { const c = k % 5, r = Math.floor(k / 5), onn = i < 4 || c % per < per / 2, x = 24 + c * 42, y = 62 + r * 42, t = tilt / 12; return <g key={k}><rect x={x} y={y} width={38} height={38} fill={onn ? col : C.gray} opacity={onn ? 0.3 : 0.22} /><polygon points={path([[x, y + 38], [x + 38, y + 38], [x + 38, y]])} fill={onn ? col : '#000'} opacity={onn ? 0.35 * t : 0.15} /><line x1={x} y1={y} x2={x + 38} y2={y + 38} stroke="currentColor" opacity={0.3 + 0.4 * t} strokeDasharray="3 3" /></g>; })}
        <text x={24} y={44}>mirrors, tilted {fmt(tilt, 2)}°</text><text className="m" x={24} y={296}>each turns about its diagonal</text>
        <text x={300} y={24}>where the light goes</text>
        {o.orders.filter((q) => X(q.mx) > 290 && X(q.mx) < 592 && Y(q.my) > 34 && Y(q.my) < 330).map((q) => <g key={`${q.mx},${q.my}`}>
          <circle cx={X(q.mx)} cy={Y(q.my)} r={2.4} fill="var(--muted)" opacity={on(s, 1)} /><circle cx={X(q.mx)} cy={Y(q.my)} r={(i === 4 ? 6 : 18) * Math.sqrt(q.eta)} fill={col} />
          {i === 4 && q.eta > 0.2 && [-1, 1].map((n) => <circle key={n} cx={X(q.mx) + (n * step) / per} cy={Y(q.my)} r={3} fill={C.red} />)}</g>)}
        {on(s, 2) > 0 && i < 4 && <g opacity={on(s, 2)} stroke={C.red} strokeWidth={2.5}><line x1={X(o.alpha[0]) - 11} x2={X(o.alpha[0]) + 11} y1={Y(o.alpha[1])} y2={Y(o.alpha[1])} /><line x1={X(o.alpha[0])} x2={X(o.alpha[0])} y1={Y(o.alpha[1]) - 11} y2={Y(o.alpha[1]) + 11} /></g>}
        {i > 0 && <text x={592} y={356} textAnchor="end" style={{ fill: i === 3 && best < 0.5 ? C.red : 'currentColor' }}>{(lam * 1000).toFixed(0)} nm: the brightest order holds {(best * 100).toFixed(0)}% of the light</text>}
      </Draw>
    );
  };
  return <Walk title="Why a mirror chip behaves like a grating" draw={draw} note="Mirror pitch 7.56 µm, light arriving at 24°. Ideal mirrors in scalar theory; a real chip loses more." steps={[
    { t: 'A grid of small mirrors', d: <>A <T id="dmd">DMD</T> is a chip covered with tiny mirrors in a regular grid. With all of them flat, the chip acts like one plain mirror: a single reflected beam.</> },
    { t: 'The grid allows only certain directions', d: 'A regular grid is a grating in two directions. Laser light can leave only toward the gray dots, one order apart. Their spacing is the wavelength divided by the mirror pitch. With flat mirrors, all the light is in order (0, 0).' },
    { t: 'Tilt the mirrors: the light hops', d: 'The red cross is the direction in which a single tilted mirror reflects. It glides along the diagonal, but the light cannot follow smoothly. It hops from one allowed dot to the next.', ctl: <Slider label="Mirror tilt" value={v[2]} min={0} max={12} step={0.1} digits={1} unit="°" onChange={(q) => set(2, q)} /> },
    { t: 'The color decides whether it fits', d: 'The tilt of a real chip is fixed at 12°, so the cross stays put. The dots spread with the wavelength. If a dot lands on the cross, one beam takes almost everything. If the cross falls between dots, four beams share the light.', ctl: <Slider label="Laser wavelength" value={nm} min={400} max={700} step={1} digits={0} unit="nm" onChange={setNm} />, ask: { q: 'Try 532 nm and 633 nm. Which laser suits this chip?', a: ['532 nm (green)', '633 nm (red)'], right: 0, why: 'Green lands almost on the cross. Red falls between the dots, and its best order holds only about a quarter.' } },
    { t: 'The picture on the chip is a second grating', d: 'Show stripes and a second, coarser grid appears: small orders (red) around the strong spot, spaced by the wavelength divided by the stripe period. These carry the picture. The strong spot in the middle carries only the average brightness.', ctl: <Segmented small value={String(per)} onChange={(p) => setPer(Number(p))} options={[{ value: '2', label: 'stripes 1 mirror wide' }, { value: '4', label: '2 mirrors wide' }]} /> },
  ]} />;
}
