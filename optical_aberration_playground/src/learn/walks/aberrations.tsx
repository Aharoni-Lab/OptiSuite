/** Guided lessons on aberrations: reading W_klm, how coma forms, reading a ray fan, why Zernike modes are mixtures, orthogonality, field curvature. */
import { useState, type ReactNode } from 'react';
import { Segmented, Slider } from '../../ui/controls';
import { C, Draw, lensPath, path, type Pt } from '../basics/ui';
import { T } from '../kit';
import { MiniMap, zfun, type PupilFn } from '../maps';
import { along, at, clamp, on, useVals, Walk } from './Walk';
import { balancedRms, comaPoint, diskMean, seidelTerm } from './logic';

const Disk = ({ f, deps, children, size = 128, vmax = 1 }: { f: PupilFn; deps: unknown[]; children: ReactNode; size?: number; vmax?: number }) => (
  <figure className="wk-disk" style={{ width: size }}><MiniMap f={f} deps={deps} size={size} vmax={vmax} n={64} /><figcaption>{children}</figcaption></figure>
);
const Op = ({ children }: { children: ReactNode }) => <span className="wk-op">{children}</span>;

/* ---------- reading W_klm ---------- */

const TERMS = { '040': 'spherical aberration', '131': 'coma', '222': 'astigmatism', '220': 'field curvature', '311': 'distortion' } as const;
type Klm = keyof typeof TERMS;
export function SubscriptWalk() {
  const [H, setH] = useVals([1, 0.5, 1, 1, 1, 0.7]);
  const [klm, setKlm] = useState<Klm>('222');
  const pow = (x: string, n: number) => (n === 0 ? null : <>{x}{n > 1 && <sup>{n}</sup>}</>);
  const draw = (_: number, i: number) => {
    const [k, l, m] = (i === 5 ? klm : '131').split('').map(Number), h = H[i];
    const field = () => <svg viewBox="0 0 90 150" width={80} role="img" aria-label="Position in the field"><line x1={45} x2={45} y1={14} y2={128} stroke="var(--muted)" strokeWidth={2} /><circle cx={45} cy={128} r={4} fill="currentColor" /><text x={53} y={132} style={{ fontSize: 12, fill: 'currentColor' }}>center</text><text x={53} y={18} style={{ fontSize: 12, fill: 'currentColor' }}>edge</text><circle cx={45} cy={128 - 114 * h} r={8} fill={C.gold} stroke="currentColor" /></svg>;
    if (i === 0) return <div className="wk-row"><figure className="wk-disk">{field()}<figcaption>which point of the picture? H</figcaption></figure><Op>and</Op><Disk f={(r) => r} deps={[0]} size={112}>how far out in the pupil? ρ</Disk><Op>and</Op><Disk f={(_r, t) => Math.sin(t)} deps={[1]} size={112}>in which direction? θ</Disk></div>;
    return (
      <div>
        <div className="wk-row">
          <figure className="wk-disk" style={{ opacity: i === 1 || i > 3 ? 1 : 0.3 }}>{field()}<figcaption>{k ? <>H{k > 1 && <sup>{k}</sup>} = {(h ** k).toFixed(2)}</> : 'no H: same everywhere'}</figcaption></figure>
          <Op>×</Op>
          <div style={{ opacity: i === 2 || i > 3 ? 1 : 0.3 }}><Disk f={(r) => r ** l} deps={[l]}>{pow('ρ', l)}</Disk></div>
          <Op>×</Op>
          <div style={{ opacity: i === 3 || i > 3 ? 1 : 0.3 }}><Disk f={(_r, t) => Math.sin(t) ** m} deps={[m, i]}>{m ? <>cos{m > 1 && <sup>{m}</sup>} θ</> : 'no θ: round'}</Disk></div>
          {i > 3 && <><Op>=</Op><Disk f={seidelTerm(k, l, m, h)} deps={[k, l, m, h]} size={150}><b>{TERMS[i === 5 ? klm : '131']}</b></Disk></>}
        </div>
        <p style={{ textAlign: 'center', fontSize: 22, margin: '14px 0 0' }}>W<sub>{[k, l, m].map((n, j) => <span key={j} style={{ color: i > 3 || i === j + 1 ? [C.gold, C.green, C.red][j] : undefined, fontWeight: 600 }}>{n}</span>)}</sub> {pow('H', k)} {pow('ρ', l)} {m > 0 && <>cos{m > 1 && <sup>{m}</sup>} θ</>}</p>
      </div>
    );
  };
  return <Walk title="How to read W₁₃₁" draw={draw} note="Red is ahead of the perfect wave, blue is behind. θ is measured from the direction of the field point, here upward." steps={[
    { t: 'Three questions locate a ray', d: <>To say how wrong the wave is, you need to say where. Which point of the picture does the light come from (H, from 0 at the center to 1 at the edge)? How far from the middle of the <T id="pupil">pupil</T> does the ray pass (ρ, 0 to 1)? And in which direction (θ)?</> },
    { t: 'First digit: how it grows across the picture', d: 'The first digit is the power of H. Here it is 1: the error grows in proportion to the distance from the center of the picture, and at the center it is zero.', ctl: <Slider label="Position in the picture, H" value={H[1]} min={0} max={1} step={0.05} digits={2} onChange={(q) => setH(1, q)} /> },
    { t: 'Second digit: how it grows toward the rim', d: 'The second digit is the power of ρ. A power of 3 stays small in the middle of the pupil and climbs steeply at the rim. That is why closing the iris helps so much.' },
    { t: 'Third digit: how it changes around the pupil', d: 'The third digit is the power of cos θ. With cos θ the top half is ahead and the bottom half is behind. A zero would mean a round pattern with no preferred direction.' },
    { t: 'Multiply the three: coma', d: <>The product is the wavefront of <T id="coma">coma</T>. So the subscript is a recipe: H to the first, ρ to the third, cos θ to the first.</>, ctl: <Slider label="Position in the picture, H" value={H[4]} min={0} max={1} step={0.05} digits={2} onChange={(q) => setH(4, q)} />, ask: { q: 'Can a centered lens have coma in the middle of the picture?', a: ['Yes', 'No'], right: 1, why: 'There H = 0, so the whole product is zero.' } },
    { t: 'Now read the other four', d: 'Choose a term and predict two things from its digits before looking: does it exist in the center of the picture, and is it round?', ctl: <><Segmented small value={klm} onChange={setKlm} options={(Object.keys(TERMS) as Klm[]).map((k) => ({ value: k, label: <>W<sub>{k}</sub></> }))} /><Slider label="Position in the picture, H" value={H[5]} min={0} max={1} step={0.05} digits={2} onChange={(q) => setH(5, q)} /></> },
  ]} />;
}

/* ---------- how coma forms ---------- */

export function ComaWalk() {
  const [v, set] = useVals([0, 45, 45, 45, 45]);
  const RINGS = [[1, C.red], [0.75, C.gold], [0.5, C.green], [0.25, C.blue]] as [number, string][];
  const draw = (s: number, i: number) => {
    const c: Pt = [140, 160], R = 104, O: Pt = [440, 60], K = 72, a = (along(s, v) * Math.PI) / 180;
    const P = (r: number, t: number): Pt => [c[0] + R * r * Math.sin(t), c[1] - R * r * Math.cos(t)];
    const Q = (r: number, t: number): Pt => { const [x, y] = comaPoint(r, t); return [O[0] + K * x, O[1] + K * y]; };
    const loop = (f: (t: number) => Pt) => path(Array.from({ length: 73 }, (_, k) => f((k / 72) * 2 * Math.PI)));
    return (
      <Draw w={600} h={330} max={740} label="Rings of the pupil and the circles they make in the image">
        <circle cx={c[0]} cy={c[1]} r={R} fill={C.blue} fillOpacity={0.09} stroke="var(--muted)" /><text x={c[0]} y={296} textAnchor="middle">rings in the pupil</text>
        <text x={O[0]} y={318} textAnchor="middle">where they land in the image</text>
        {s > 3.02 && [-1, 1].map((k) => <line key={k} x1={O[0]} y1={O[1]} x2={O[0] + k * 250 * Math.sin(Math.PI / 6)} y2={O[1] + 250 * Math.cos(Math.PI / 6)} stroke="var(--muted)" strokeDasharray="5 4" opacity={on(s, 4)} />)}
        {RINGS.map(([r, col], k) => { const op = k === 0 ? 1 : k === 1 ? on(s, 2) : on(s, 3); return op > 0 && <g key={r} opacity={op}><polyline points={loop((t) => P(r, t))} fill="none" stroke={col} strokeWidth={3} /><polyline points={loop((t) => Q(r, t))} fill="none" stroke={col} strokeWidth={3} opacity={k === 0 && i === 0 ? 0 : 1} /></g>; })}
        <circle cx={O[0]} cy={O[1]} r={4} fill="currentColor" /><text x={O[0] + 9} y={O[1] - 8}>ideal point</text>
        {[1, ...(s > 1.5 ? [0.75] : [])].map((r) => <g key={r}><circle cx={P(r, a)[0]} cy={P(r, a)[1]} r={7} fill="currentColor" /><circle cx={Q(r, a)[0]} cy={Q(r, a)[1]} r={7} fill="currentColor" /></g>)}
        {s > 3.5 && <text x={O[0] + 48} y={O[1] + 46} opacity={on(s, 4)}>60° between the lines</text>}
      </Draw>
    );
  };
  const sl = (k: number) => <Slider label="Position around the ring" value={v[k]} min={0} max={360} step={5} digits={0} unit="°" onChange={(q) => set(k, q)} />;
  return <Walk title="How coma builds a comet" draw={draw} steps={[
    { t: 'Take the light through one ring', d: 'Instead of following hundreds of rays, look at the outer ring of the pupil only. The black dot marks one ray. Move it and watch where it lands.', ctl: sl(0) },
    { t: 'The ring lands on a circle', d: 'The whole ring lands on a circle, but a displaced one: it does not surround the ideal point.', ctl: sl(1), ask: { q: 'Go once around the ring in the pupil. How often does the ray go around the circle in the image?', a: ['Once', 'Twice'], right: 1, why: 'Rays from opposite sides of the ring land on the same spot, so half a turn in the pupil is a full turn in the image.' } },
    { t: 'A smaller ring makes a smaller, closer circle', d: 'Rays nearer the middle of the pupil miss by less. Their circle is smaller and lies closer to the ideal point. Both size and distance fall with the square of the ring radius.', ctl: sl(2) },
    { t: 'All rings together: a comet', d: <>Stack the circles of all the rings and the comet of <T id="coma">coma</T> appears. The bright tip is the light from the middle of the pupil; the faint wide tail comes from the rim.</> },
    { t: 'The tail always opens at 60°', d: 'Each circle has half the radius of its distance from the ideal point, so every one touches the same two lines. The angle is 60° no matter how strong the coma is. In a star image it is a sure sign of coma.' },
  ]} />;
}

/* ---------- reading a ray fan ---------- */

export function FanWalk() {
  const [a, setA] = useState([0.4, 0.4, -0.6]);
  const PRE = [[0, 0, 0], [0.8, 0, 0], [0, 0, 0.9], [0, 0.8, 0], [0.4, 0.4, -0.6]];
  const draw = (s: number, i: number) => {
    const use = PRE.map((p, k) => (k === 4 ? a : p)), c = [0, 1, 2].map((j) => along(s, use.map((p) => p[j])));
    const f = (r: number) => c[0] * r + c[1] * r * r + c[2] * r ** 3, X = (r: number) => 210 + 165 * r, Y = (e: number) => 165 - 105 * e;
    const dots = Array.from({ length: 13 }, (_, k) => -1 + k / 6);
    return (
      <Draw w={600} h={330} max={740} label="A ray fan and the landing points it describes">
        <line x1={35} x2={385} y1={165} y2={165} stroke="var(--muted)" /><line x1={210} x2={210} y1={36} y2={294} stroke="var(--muted)" />
        <text x={210} y={24} textAnchor="middle">how far the ray misses</text><text className="m" x={42} y={312}>bottom of the pupil</text><text className="m" x={380} y={312} textAnchor="end">top</text>
        {i === 4 && <polyline points={path([[X(-1), Y(-c[0])], [X(1), Y(c[0])]])} stroke={C.green} strokeDasharray="6 4" fill="none" strokeWidth={2} />}
        <polyline points={path(Array.from({ length: 81 }, (_, k): Pt => { const r = -1 + k / 40; return [X(r), clamp(Y(f(r)), 20, 316)]; }))} fill="none" stroke={C.blue} strokeWidth={3} />
        <line x1={500} x2={500} y1={36} y2={294} stroke="var(--grid)" /><text x={500} y={24} textAnchor="middle">landing points</text>
        {dots.map((r) => <g key={r}><circle cx={X(r)} cy={clamp(Y(f(r)), 20, 316)} r={4} fill={C.red} /><circle cx={500} cy={clamp(Y(f(r)), 20, 316)} r={5} fill={C.red} opacity={0.6} /></g>)}
      </Draw>
    );
  };
  return <Walk title="Reading a ray fan in five looks" draw={draw} note="Left: the fan plot. Right: the same rays, shown where they hit the image plane." steps={[
    { t: 'A flat line is a perfect lens', d: 'Each point of the curve is one ray. Left to right is where it passes the pupil; up or down is by how much it misses. Here no ray misses.' },
    { t: 'A tilted straight line: out of focus', d: 'The miss grows in proportion to the height in the pupil. The rays are fine, but the image plane is in the wrong place. Refocusing makes the line flat.' },
    { t: 'An S-shape: spherical aberration', d: 'The curve is flat in the middle and runs off at the ends, in opposite directions. Rays through the rim of the lens miss, those near the center do not.', ask: { q: 'Can refocusing remove an S-shape?', a: ['Yes, completely', 'Only partly'], right: 1, why: 'Refocusing adds a tilted straight line. That can lower the ends of the S, but it cannot straighten a curve.' } },
    { t: 'A U-shape: coma', d: 'Both ends miss in the same direction. All the landing points lie to one side of the ideal point, which is what gives coma its one-sided tail.' },
    { t: 'A real plot is the sum', d: 'Look at the middle first: the slope there (dashed) is the focus error. Then compare the ends. The part that is the same at both ends is coma. The part that is opposite is focus plus spherical aberration.', ctl: <>{['focus (slope)', 'coma (U)', 'spherical (S)'].map((n, j) => <Slider key={n} label={n} value={a[j]} min={-1} max={1} step={0.05} digits={2} onChange={(q) => setA(a.map((w, k) => (k === j ? q : w)))} />)}</> },
  ]} />;
}

/* ---------- why a Zernike mode is a mixture ---------- */

export function BalanceWalk() {
  const [v, set] = useVals([0, 0, 0.5, 1, 1]);
  const draw = (s: number, i: number) => {
    const c = along(s, v), mean = 1 / 3 - c / 2, W = (r: number) => r ** 4 - c * r * r, sh = on(s, 4) * mean;
    const X = (r: number) => 210 + 180 * r, Y = (w: number) => 200 - 150 * w, rms = balancedRms(c);
    const curve = (f: (r: number) => number) => path(Array.from({ length: 101 }, (_, k): Pt => { const r = -1 + k / 50; return [X(r), Y(f(r))]; }));
    const GX = (q: number) => 452 + 60 * q, GY = (q: number) => 280 - 620 * q;
    return (
      <Draw w={600} h={340} max={760} label="Spherical aberration balanced with defocus">
        <line x1={24} x2={396} y1={Y(0)} y2={Y(0)} stroke="var(--muted)" /><text className="m" x={210} y={330} textAnchor="middle">position across the pupil</text>
        {on(s, 1) > 0 && i < 4 && <rect x={30} width={360} y={Y(mean + rms)} height={Y(mean - rms) - Y(mean + rms)} fill={C.blue} opacity={0.18 * on(s, 1)} />}
        {c > 0.01 && i < 4 && <><polyline points={curve((r) => r ** 4)} fill="none" stroke={C.gold} strokeWidth={2} strokeDasharray="6 4" /><polyline points={curve((r) => -c * r * r)} fill="none" stroke={C.green} strokeWidth={2} strokeDasharray="6 4" /><text x={30} y={32} style={{ fill: C.gold }}>ρ⁴ (spherical)</text><text x={210} y={300} textAnchor="middle" style={{ fill: C.green }}>added focus</text></>}
        <polyline points={curve((r) => W(r) - sh)} fill="none" stroke={C.red} strokeWidth={3.5} />
        {on(s, 1) > 0 && <g opacity={on(s, 1)}><line x1={440} x2={580} y1={280} y2={280} stroke="var(--muted)" /><text x={510} y={74} textAnchor="middle">RMS error</text>
          {on(s, 2) > 0 && <polyline points={path(Array.from({ length: 41 }, (_, k): Pt => [GX(k / 20), GY(balancedRms(k / 20))]))} fill="none" stroke={C.blue} strokeWidth={2} opacity={on(s, 2)} />}
          <circle cx={GX(c)} cy={GY(rms)} r={7} fill={C.red} /><text x={510} y={304} textAnchor="middle">added focus: {c.toFixed(2)}</text><text x={510} y={326} textAnchor="middle" style={{ fill: C.red }}>RMS = {rms.toFixed(3)}</text></g>}
      </Draw>
    );
  };
  return <Walk title="Why the formula is 6ρ⁴ − 6ρ² + 1 and not just ρ⁴" draw={draw} steps={[
    { t: 'Start with spherical aberration', d: 'This is W = ρ⁴: flat in the middle of the pupil and rising steeply at the rim. It looks like the simplest possible shape for this aberration.' },
    { t: 'Measure its size by the RMS', d: 'The blue band shows the typical distance from the mean, the RMS. For ρ⁴ it is 0.298 times the edge value.' },
    { t: 'Refocus a little', d: 'Anyone using the lens would now turn the focus knob to get the sharpest image. That adds a ρ² curve (green) of the opposite sign. Look for the setting with the smallest RMS.', ctl: <Slider label="Added focus" value={v[2]} min={0} max={2} step={0.01} digits={2} onChange={(q) => set(2, q)} />, ask: { q: 'How much smaller can the RMS get?', a: ['About 10% smaller', 'About half', 'Four times smaller'], right: 2, why: 'At an added focus of 1.00 the RMS falls from 0.298 to 0.075.' } },
    { t: 'The best balance: ρ⁴ − ρ²', d: 'This is what is left after the best refocus: a ring-shaped error that no focus setting can reduce further. It is the true cost of the spherical aberration.' },
    { t: 'That is the Zernike mode', d: <>Shift the curve so that its mean is zero, and scale it to reach 1 at the rim. You get 6ρ⁴ − 6ρ² + 1. Every higher <T id="zernike">Zernike</T> mode is made this way: a main shape with the lower ones already balanced out. The coma mode 3ρ³ − 2ρ is coma with the best tilt removed.</> },
  ]} />;
}

/* ---------- orthogonality and coefficients ---------- */

const N = (n: number, m: number) => zfun(n, m, 'normalized');
export function OverlapWalk() {
  const [amt, setAmt] = useState(0.5);
  const mystery: PupilFn = (r, t) => 0.6 * N(2, 2)(r, t) + amt * N(3, 1)(r, t);
  const draw = (_: number, i: number) => {
    const S: [PupilFn, ReactNode, PupilFn, ReactNode][] = [
      [N(3, 1), 'coma', N(3, 1), 'coma'], [N(3, 1), 'coma', N(1, 1), 'tilt'],
      [(r) => 3 * r ** 4, <>ρ<sup>4</sup></>, (r) => 3 * r * r, <>ρ<sup>2</sup></>], [mystery, 'unknown wavefront', N(3, 1), 'coma'], [mystery, 'unknown wavefront', N(2, 2), 'astigmatism'],
    ];
    const [f, fl, g, gl] = S[i], p: PupilFn = (r, t) => f(r, t) * g(r, t), avg = diskMean(p);
    return (
      <div>
        <div className="wk-row"><Disk f={f} deps={[i, amt]} size={112} vmax={2.4}>{fl}</Disk><Op>×</Op><Disk f={g} deps={[i, 'g']} size={112} vmax={2.4}>{gl}</Disk><Op>=</Op><Disk f={p} deps={[i, amt, 'p']} size={112} vmax={3}>product</Disk></div>
        <p style={{ textAlign: 'center', fontSize: 17, margin: '14px 0 0' }}>average of the product over the disk: <b style={{ color: Math.abs(avg) < 0.005 ? C.green : C.red }}>{Math.abs(avg) < 0.005 ? '0' : avg.toFixed(2)}</b></p>
      </div>
    );
  };
  return <Walk title="Do two shapes overlap?" draw={draw} note="Red is positive, blue is negative, gray is zero. The Zernike modes are normalized, so the average of a mode times itself is 1." steps={[
    { t: 'Multiply a shape by itself', d: 'Multiply two wavefronts point by point, then average over the pupil. A shape times itself is positive everywhere (minus times minus is plus), so the average is large. This is what “the same” looks like.' },
    { t: 'Multiply two different modes', d: 'Coma and tilt look alike: both have a high side and a low side. Yet the red and blue areas of their product cancel exactly.', ask: { q: 'What does an average of zero tell you?', a: ['One of the shapes is zero', 'Neither contains any of the other'], right: 1, why: <>Such shapes are called <b>orthogonal</b>, like two directions at a right angle. All Zernike modes are orthogonal to each other.</> } },
    { t: 'Simple powers are not separate', d: <>Try ρ<sup>4</sup> and ρ<sup>2</sup>, without balancing. The product is positive everywhere and the average is not zero: the two shapes overlap. If you fit both to a measurement, changing one changes the best value of the other.</> },
    { t: 'So multiplying measures how much is inside', d: 'Here is a wavefront with an unknown recipe. Multiply it by the coma mode and average. All other modes average away, and what is left is the amount of coma in it.', ctl: <Slider label="Coma hidden in the wavefront" value={amt} min={-1} max={1} step={0.05} digits={2} onChange={setAmt} /> },
    { t: 'Repeat for every mode', d: <>Do the same with astigmatism. Changing the hidden coma does not alter this result at all: each <T id="zernike">coefficient</T> stands on its own. That is why the RMS of the whole wavefront is simply the root of the sum of the squared coefficients.</>, ctl: <Slider label="Coma hidden in the wavefront" value={amt} min={-1} max={1} step={0.05} digits={2} onChange={setAmt} /> },
  ]} />;
}

/* ---------- field curvature and the flattener ---------- */

export function FieldCurvatureWalk() {
  const [k, setK] = useVals([0, 0, 0, 1, 1]);
  const draw = (s: number, i: number) => {
    const neg = along(s, k) * on(s, 3), bend = at(s, 2), Y0 = 160, L = 90, F = 450, n = 1.5, R = (F - L) * n;
    // sag of the image surface exaggerated 3× so that it can be seen
    const sag = (h: number) => (3 * (1 - neg) * h * h) / (2 * R), hs = [-105, -55, 0, 55, 105], sensor = s > 0.5;
    return (
      <Draw w={600} h={330} max={740} label="A positive lens images a flat scene onto a curved surface">
        <line className="ax" x1={10} x2={590} y1={Y0} y2={Y0} /><polygon points={lensPath(L - 14, Y0, 0.006, -0.006, 28, 84)} fill={C.blue} fillOpacity={0.18} stroke={C.blue} />
        {neg > 0.01 && <g opacity={Math.min(1, neg * 2)}><polygon points={lensPath(404, Y0, -0.0035 * neg, 0.0035 * neg, 8, 124)} fill={C.purple} fillOpacity={0.2} stroke={C.purple} /><text x={404} y={306} textAnchor="middle" style={{ fill: C.purple }}>negative lens</text></g>}
        {hs.map((h, j) => { const x = F - sag(h), y = Y0 - h, a = 9; return <g key={h}>{[-40, 40].map((q) => { const y0 = Y0 - q, m = (y - y0) / (x - L); return <polyline key={q} points={path([[L, y0], [500, y0 + m * (500 - L)]])} fill="none" stroke={[C.green, C.gold, C.red, C.gold, C.green][j]} strokeWidth={1.4} opacity={0.75} />; })}<circle cx={x} cy={y} r={sensor ? 3 : 5} fill="currentColor" />{sensor && <line x1={F + 1} x2={F + 1} y1={Y0 - h - ((1 - bend) * a * sag(h)) / 26} y2={Y0 - h + ((1 - bend) * a * sag(h)) / 26} stroke={C.red} strokeWidth={8} />}</g>; })}
        <polyline points={path(Array.from({ length: 41 }, (_, j): Pt => { const h = -120 + 6 * j; return [F - sag(h), Y0 - h]; }))} fill="none" stroke={C.red} strokeWidth={2} strokeDasharray="6 4" />
        {sensor && <polyline points={path(Array.from({ length: 33 }, (_, j): Pt => { const h = -128 + 8 * j; return [F - bend * sag(h), Y0 - h]; }))} fill="none" stroke="currentColor" strokeWidth={3} opacity={on(s, 1)} />}{sensor && <text x={F + 12} y={26}>{i === 2 ? 'curved sensor' : 'flat sensor'}</text>}
        {i !== 1 && <text x={400} y={24} textAnchor="end" style={{ fill: C.red }}>best focus</text>}
        <text x={24} y={318}>{neg > 0.01 ? `sum of power/index: ${(100 * (1 - neg)).toFixed(0)}% of the single lens` : ''}</text>
      </Draw>
    );
  };
  return <Walk title="Why the corners go soft, and how to flatten the field" draw={draw} note="The curvature of the image surface is three times exaggerated and the thin lenses are schematic." steps={[
    { t: 'A lens focuses onto a bowl', d: <>For a flat scene, a single positive lens forms its sharpest image on a curved surface that bends toward the lens. This is the <T id="petzval-sum">Petzval surface</T>. Its radius is about 1.5 focal lengths for ordinary glass.</> },
    { t: 'The sensor is flat', d: 'Focus the middle, and the corners meet too early. On the sensor they are blurred (red bars). Focus the corners and the middle goes soft instead.', ask: { q: 'Would bending the lens into another shape flatten the field?', a: ['Yes', 'No'], right: 1, why: 'The curvature depends only on the power and the refractive index of each lens. Shape, spacing and stop position do not enter.' } },
    { t: 'Way out 1: curve the sensor', d: 'Your eye does this: the retina is curved. Some space telescopes and research cameras do it too. Ordinary chips are flat, so designers usually need another way.' },
    { t: 'Way out 2: add a negative lens', d: 'A negative lens curves the field the other way. Placed close to the image, where each beam is already narrow, it hardly changes the focal length. It is called a field flattener.', ctl: <Slider label="Strength of the negative lens" value={k[3]} min={0} max={1.4} step={0.02} digits={2} onChange={(q) => setK(3, q)} /> },
    { t: 'The rule behind it', d: <>Add up power divided by index over all the lenses. This is the <T id="petzval-sum">Petzval sum</T>. When it is near zero, the field is flat. That is why good camera lenses contain negative elements even though the lens as a whole must be positive.</> },
  ]} />;
}
