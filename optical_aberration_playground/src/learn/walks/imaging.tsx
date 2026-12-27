/** Guided lessons on images: from pupil to spot, from bars to the MTF, sampling, and noise. */
import { useMemo, useState } from 'react';
import { Slider } from '../../ui/controls';
import { fmt } from '../../viz/format';
import { C, Draw, lensPath, path, type Pt } from '../basics/ui';
import { T } from '../kit';
import { DEFAULT_DESIGN, designPair, fNumberOf, limitingResolution, mtfOf } from '../mtfResolutionLogic';
import { aliasFrequency, poisson, gauss, rng } from '../micro/physics';
import { along, clamp, on, useVals, Walk } from './Walk';
import { chain, pupilPhases, sliceIntensity } from './logic';

/* ---------- pupil → spot ---------- */

export function PupilToSpotWalk() {
  const [v, set] = useVals([0, 0.4, 1, 0, 0]);
  const [err, setErr] = useVals([0, 0, 0, 0, 0.5]);
  const n = 9;
  const draw = (s: number, i: number) => {
    const x = along(s, v), w = along(s, err), W = (r: number) => w * r * r, ph = pupilPhases(n, x, W), F: Pt = [330, 150 - x * 26], L = 80;
    const len = 21, c = chain(ph, len).map(([a, b]): Pt => [388 + a, 150 - b]), e = c[n], I = sliceIntensity(x, W);
    const gx = (q: number) => 300 + 62 * q, curve = (f: (q: number) => number) => path(Array.from({ length: 201 }, (_, k): Pt => { const q = -4 + k / 25; return [gx(q), 372 - 80 * f(q)]; }));
    return (
      <Draw w={600} h={394} max={760} label="Waves from every part of the lens add up at one point of the image">
        <line className="ax" x1={10} x2={350} y1={150} y2={150} /><polygon points={lensPath(L - 14, 150, 0.006, -0.006, 28, 118)} fill={C.blue} fillOpacity={0.18} stroke={C.blue} />
        {ph.map((p, j) => { const y = 150 - 104 * (-1 + (2 * (j + 0.5)) / n), t = 2 * Math.PI * p; return <g key={j}><line x1={L} y1={y} x2={F[0]} y2={F[1]} stroke={C.gold} strokeWidth={1.4} opacity={0.7} /><line x1={34} y1={y} x2={34 + 16 * Math.cos(t)} y2={y - 16 * Math.sin(t)} stroke={C.blue} strokeWidth={3} /><circle cx={34} cy={y} r={2.5} fill="currentColor" /></g>; })}
        <line x1={330} x2={330} y1={40} y2={260} stroke="currentColor" opacity={0.5} /><circle cx={F[0]} cy={F[1]} r={6} fill={C.red} />
        <text className="m" x={16} y={26}>arrival phase</text><text x={388} y={40}>arrows added up</text>
        <polyline points={path(c)} fill="none" stroke={C.blue} strokeWidth={3} />{c.slice(1).map((p, j) => <circle key={j} cx={p[0]} cy={p[1]} r={3} fill={C.blue} />)}
        {Math.hypot(e[0] - 388, e[1] - 150) > 3 && <line x1={388} y1={150} x2={e[0]} y2={e[1]} stroke={C.red} strokeWidth={4} opacity={0.75} />}
        <text x={388} y={252} style={{ fill: C.red }}>brightness here: {(100 * I).toFixed(0)}%</text>
        <line x1={50} x2={550} y1={372} y2={372} stroke="var(--muted)" />
        {on(s, 4) > 0 && <polyline points={curve((q) => sliceIntensity(q))} fill="none" stroke="var(--muted)" strokeWidth={2} strokeDasharray="5 4" />}
        <polyline points={curve((q) => sliceIntensity(q, W))} fill="none" stroke={C.purple} strokeWidth={2.5} opacity={i < 3 ? 0.4 : 1} />
        <circle cx={gx(x)} cy={372 - 80 * I} r={6} fill={C.red} /><text className="m" x={548} y={390} textAnchor="end">position in the image</text>
      </Draw>
    );
  };
  const sl = (k: number) => <Slider label="Position in the image" value={v[k]} min={-4} max={4} step={0.05} digits={2} onChange={(q) => set(k, q)} />;
  return <Walk title="How the lens opening shapes the spot" draw={draw} note="A slice through the lens, divided into nine equal parts. Position is in units of λ/(2NA)." steps={[
    { t: 'At the focus, everything arrives in step', d: 'Light from every part of the lens travels to the image. At the exact focus all paths are equally long, so all the arrows point the same way. Laid end to end they make the longest possible sum: a bright point.' },
    { t: 'A little to the side, the arrows fan out', d: 'Move the red point. Light from the top of the lens now has a shorter way than light from the bottom. Each arrow is turned a little more than its neighbor, and the chain bends.', ctl: sl(1) },
    { t: 'The chain closes: a dark ring', d: 'When the arrows make exactly one full turn, the chain returns to its start and the light cancels. This is the edge of the spot. For a round lens it lies at 0.61 λ/NA.', ask: { q: 'With a wider lens (larger NA), will the chain close sooner or later as you move away from focus?', a: ['Sooner, so the spot is smaller', 'Later, so the spot is larger'], right: 0, why: 'A wider lens makes larger path differences for the same sideways step. That is why a large NA gives a small spot.' } },
    { t: 'Do it for every position: the PSF', d: <>Repeat the sum at every place and you get the spot, the <T id="psf">point spread function</T>. Adding up arrows that turn at a steady rate has a name: the <T id="fourier-transform">Fourier transform</T>. This is all that “the PSF is the Fourier transform of the pupil” means.</>, ctl: sl(3) },
    { t: 'An aberration bends the chain at the focus', d: <>If the wavefront has errors, the arrows are not aligned even in the best position. The sum gets shorter, the peak lower, and the lost light goes to the sides. The peak compared with the perfect one is the <T id="strehl">Strehl ratio</T>.</>, ctl: <Slider label="Defocus at the edge of the lens (waves)" value={err[4]} min={0} max={1.5} step={0.01} digits={2} onChange={(q) => setErr(4, q)} /> },
  ]} />;
}

/* ---------- from bars to the MTF ---------- */

export function MtfWalk() {
  const [v, set] = useVals([20, 120, 260, 120, 200, 60]);
  const [thr, setThr] = useState(0.2);
  const { A, B } = useMemo(() => designPair(DEFAULT_DESIGN), []);
  const draw = (s: number, i: number) => {
    const nu = along(s, v), m = mtfOf(A, nu), mB = mtfOf(B, nu), X = (q: number) => 60 + q * 1.62, Y = (q: number) => 352 - 150 * q;
    const bars = (y: number, mod: number, label: string, h = 40) => <g><text x={60} y={y - 7}>{label}</text>{Array.from({ length: 243 }, (_, k) => { const mm = (k * 2) / 1000 / 5, b = 0.5 + 0.5 * mod * Math.cos(2 * Math.PI * nu * mm), g = Math.round(255 * b); return <rect key={k} x={60 + k * 2} y={y} width={2.4} height={h} fill={`rgb(${g},${g},${g})`} />; })}</g>;
    const curve = (f: (q: number) => number) => path(Array.from({ length: 121 }, (_, k): Pt => [X(k * 2.5), Y(f(k * 2.5))]));
    const rA = limitingResolution((q) => mtfOf(A, q), thr);
    return (
      <Draw w={600} h={392} max={760} label="Bars, their image, and the contrast at each fineness">
        {bars(24, 1, 'object: black and white')}
        {i < 5 ? bars(94, m, `image: contrast ${(100 * m).toFixed(0)}%`) : <>{bars(90, m, `lens A: contrast ${(100 * m).toFixed(0)}%`, 28)}{bars(142, mB, `lens B: contrast ${(100 * mB).toFixed(0)}%`, 28)}</>}
        <line x1={60} x2={560} y1={352} y2={352} stroke="var(--muted)" /><line x1={60} x2={60} y1={196} y2={352} stroke="var(--muted)" />
        {[0, 0.5, 1].map((q) => <text key={q} className="m" x={52} y={Y(q) + 4} textAnchor="end">{q * 100}%</text>)}{[0, 100, 200, 300].map((q) => <text key={q} className="m" x={X(q)} y={368} textAnchor="middle">{q}</text>)}
        <text className="m" x={310} y={386} textAnchor="middle">fineness of the bars (line pairs per mm)</text>
        {on(s, 3) > 0 && <polyline points={curve((q) => mtfOf(A, q))} fill="none" stroke={C.blue} strokeWidth={3} opacity={on(s, 3)} />}
        {i < 4 && [20, 120, 260].map((q, k) => s > k - 0.1 && <circle key={q} cx={X(q)} cy={Y(mtfOf(A, q))} r={5} fill={C.blue} />)}
        {on(s, 4) > 0 && <g opacity={on(s, 4)}><line x1={60} x2={X(300)} y1={Y(thr)} y2={Y(thr)} stroke={C.red} strokeWidth={1.6} strokeDasharray="6 4" /><line x1={X(rA)} x2={X(rA)} y1={Y(thr)} y2={352} stroke={C.red} strokeWidth={2} /><text x={Math.min(X(rA) + 6, 440)} y={Y(thr) - 9} style={{ fill: C.red }}>“resolves {rA.toFixed(0)} lp/mm”</text></g>}
        {on(s, 5) > 0 && <><polyline points={curve((q) => mtfOf(B, q))} fill="none" stroke={C.gold} strokeWidth={3} opacity={on(s, 5)} /><text x={X(78)} y={Y(mtfOf(A, 78)) - 12} style={{ fill: C.blue }}>lens A</text><text x={X(22)} y={Y(mtfOf(B, 22)) + 34} style={{ fill: C.gold }}>lens B</text></>}
        <circle cx={X(nu)} cy={Y(m)} r={7} fill="none" stroke={C.red} strokeWidth={3} />
      </Draw>
    );
  };
  const sl = (k: number) => <Slider label="Fineness (lp/mm)" value={v[k]} min={5} max={295} step={1} digits={0} onChange={(q) => set(k, q)} />;
  return <Walk title="From a few bars to the MTF curve" draw={draw} note={`Lens A is a perfect lens at f/${fmt(fNumberOf(A.cutoff), 2)} in 550 nm light. Lens B is a faster lens that sends half of its light into a halo.`} steps={[
    { t: 'Coarse bars survive', d: <>Photograph wide, soft-edged black and white bars. The image is nearly as black and white as the object. We say the <T id="contrast-modulation">contrast</T> is close to 100%.</> },
    { t: 'Finer bars turn gray', d: 'With finer bars, the blur of the lens spills light from the bright bars into the dark ones. The image keeps the same number of bars, but they are gray on gray.', ctl: sl(1) },
    { t: 'Very fine bars disappear', d: 'Beyond a certain fineness, nothing is left but an even gray. No processing can bring these bars back.' },
    { t: 'Join the dots: this is the MTF', d: <>Measure the contrast for every fineness and draw a curve. This is the <T id="mtf">modulation transfer function</T>. It says how much contrast the lens keeps for coarse, medium and fine detail.</>, ctl: sl(3) },
    { t: '“Resolution” is one point on it', d: 'Pick a contrast you still accept (red line). Where the curve crosses it, read off one number. A different choice gives a different “resolution” for the same lens.', ctl: <Slider label="Lowest contrast you accept" value={thr} min={0.05} max={0.6} step={0.01} digits={2} onChange={setThr} />, ask: { q: 'Two lenses both “resolve 200 lp/mm”. Do they make equally good pictures?', a: ['Yes', 'Not necessarily'], right: 1, why: 'They share one point of the curve. Everything to the left of it can be different.' } },
    { t: 'Same resolution, different pictures', d: 'Both curves pass through 20% at 200 lp/mm, but lens B has lost much of the contrast in medium detail, and its pictures look flat. Compare the two at 50, 100 and 200 lp/mm.', ctl: sl(5) },
  ]} />;
}

/* ---------- sampling ---------- */

export function SamplingWalk() {
  const [v, set] = useVals([0.1, 0.25, 0.5, 0.85, 0.85]);
  const draw = (s: number, i: number) => {
    const f = along(s, v), n = 20, W = 26, x0 = 40, sine = (u: number, g = f, p = 0.3) => 0.5 + 0.42 * Math.cos(2 * Math.PI * (g * (u - 0.5) + p * (1 - clamp((f - 0.45) * 20) * 0.9)));
    const k = i === 4 ? 0.14 : 0, amp = i === 4 ? 0.42 * Math.abs(Math.sin(Math.PI * 2 * k * f * 3) / (Math.PI * 2 * k * f * 3)) : 0.42;
    const val = (j: number) => 0.5 + (sine(j + 0.5) - 0.5) * (amp / 0.42), fa = aliasFrequency(f), Y = (q: number) => 130 - 90 * (q - 0.5);
    const phase = 2 * Math.PI * 0.3 * (1 - clamp((f - 0.45) * 20) * 0.9);
    return (
      <Draw w={600} h={320} max={760} label="Stripes recorded by pixels">
        <text x={x0} y={26}>brightness of the stripes, and the value in each pixel</text>
        {Array.from({ length: n }, (_, j) => <line key={j} x1={x0 + j * W} x2={x0 + j * W} y1={50} y2={196} stroke="var(--grid)" />)}
        <polyline points={path(Array.from({ length: 601 }, (_, j): Pt => { const u = (j / 600) * n; return [x0 + u * W, Y(0.5 + (sine(u) - 0.5) * (amp / 0.42))]; }))} fill="none" stroke={C.gold} strokeWidth={2} />
        {i >= 3 && on(s, 3) > 0.5 && fa < f - 0.001 && <polyline points={path(Array.from({ length: 401 }, (_, j): Pt => { const u = (j / 400) * n, sg = f - Math.round(f) < 0 ? -1 : 1; return [x0 + u * W, Y(0.5 + amp * Math.cos(2 * Math.PI * fa * (u - 0.5) + sg * phase))]; }))} fill="none" stroke={C.red} strokeWidth={3} strokeDasharray="7 4" />}
        {Array.from({ length: n }, (_, j) => <circle key={j} cx={x0 + (j + 0.5) * W} cy={Y(val(j))} r={5} fill={C.blue} />)}
        <text x={x0} y={226}>what the camera records</text>
        {Array.from({ length: n }, (_, j) => { const g = Math.round(255 * val(j)); return <rect key={j} x={x0 + j * W} y={236} width={W + 0.5} height={40} fill={`rgb(${g},${g},${g})`} />; })}
        <text x={300} y={306} textAnchor="middle" style={{ fill: f > 0.5 ? C.red : 'currentColor' }}>{fmt(1 / f, 2)} pixels per stripe pair{f > 0.501 ? `; the record shows ${fmt(1 / Math.max(fa, 0.01), 2)}` : ''}</text>
      </Draw>
    );
  };
  const sl = (k: number) => <Slider label="Stripe pairs per pixel" value={v[k]} min={0.05} max={0.95} step={0.01} digits={2} onChange={(q) => set(k, q)} />;
  return <Walk title="Why pixels can invent stripes" draw={draw} steps={[
    { t: 'Many pixels per stripe', d: 'Yellow is the brightness of the stripes on the sensor. Each pixel reports one number (blue). With ten pixels for every pair of stripes, the record follows the stripes closely.' },
    { t: 'Fewer pixels still work', d: 'With four pixels per pair the record looks coarse, but the number of stripes is right.', ctl: sl(1) },
    { t: 'The limit: two pixels per pair', d: <>One pixel for the bright stripe, one for the dark. This is the <T id="nyquist">Nyquist limit</T>. It is also fragile: if the stripes sit halfway between the pixels, both pixels report the same gray.</>, ask: { q: 'What does the camera record if the stripes are finer still?', a: ['An even gray', 'Stripes that are too wide'], right: 1, why: 'The pixels skip over stripes without noticing, and the values they do report fit a coarser pattern.' } },
    { t: 'Beyond it: false stripes', d: <>The blue points lie exactly on the red dashed curve too, and the camera cannot tell which one was there. It records wide stripes that do not exist. This is <T id="aliasing">aliasing</T>; on clothes and brick walls you know it as moiré.</>, ctl: sl(3) },
    { t: 'The cure comes before the pixel', d: 'Once recorded, false stripes look like real ones and cannot be removed. So fine detail has to be blurred before it reaches the pixels, by the lens itself or by a thin filter in front of the sensor. The false stripes fade, along with some real sharpness.', ctl: sl(4) },
  ]} />;
}

/* ---------- noise ---------- */

export function NoiseWalk() {
  const [ph, setPh] = useVals([100, 10, 1000, 5, 5]);
  const [read, setRead] = useVals([0, 0, 0, 5, 1]);
  const draw = (_: number, i: number) => {
    const N = ph[i], r = read[i], g = rng(11 + i), n = 20;
    const px = Array.from({ length: n * n }, (_, k) => { const x = (k % n) - 9.5, y = Math.floor(k / n) - 9.5, sig = Math.hypot(x, y) < 5.5 ? N : N / 2; return { v: poisson(g, sig) + r * gauss(g), inside: sig === N }; });
    const noise = Math.sqrt(N + r * r), snr = N / noise, hist = Array.from({ length: 25 }, () => 0), half = Math.max(1.1 * N, 3.2 * noise), lo = N - half, hi = N + half;
    px.filter((p) => p.inside && p.v >= lo && p.v < hi).forEach((p) => { hist[Math.floor(((p.v - lo) / (hi - lo)) * 25)]++; });
    const hm = Math.max(...hist);
    return (
      <Draw w={600} h={320} max={720} label="Pixels lit evenly, and the spread of their values">
        {px.map((p, k) => { const b = Math.round(255 * clamp(p.v / (1.7 * N))); return <rect key={k} x={24 + (k % n) * 12.5} y={30 + Math.floor(k / n) * 12.5} width={12.8} height={12.8} fill={`rgb(${b},${b},${b})`} />; })}
        <text x={24} y={20}>a bright disk on a half-bright background</text>
        <text x={330} y={20}>values of the pixels in the disk</text><line x1={330} x2={580} y1={180} y2={180} stroke="var(--muted)" />
        {hist.map((h, k) => <rect key={k} x={330 + k * 10} y={180 - (130 * h) / hm} width={9} height={(130 * h) / hm} fill={C.blue} />)}
        <line x1={455} x2={455} y1={36} y2={186} stroke={C.red} strokeWidth={2} strokeDasharray="5 4" /><text x={455} y={200} textAnchor="middle" style={{ fill: C.red }}>true value {N}</text>
        <text x={330} y={236}>typical error: ±{fmt(noise, 3)} electrons</text><text x={330} y={262} style={{ fontSize: 15 }}>signal / noise = {fmt(snr, 3)}</text>
      </Draw>
    );
  };
  return <Walk title="Where the grain in a picture comes from" draw={draw} steps={[
    { t: 'Even light is not even', d: <>The disk is lit perfectly evenly, 100 electrons per pixel on average. Still, the pixels differ. Light arrives as single photons at random moments, so each pixel catches a slightly different number. This is <T id="shot-noise">shot noise</T>, and no camera can avoid it.</> },
    { t: 'Little light: strong grain', d: 'With 10 electrons per pixel, the typical error is about 3, a third of the signal. The disk almost drowns.', ctl: <Slider label="Electrons per pixel" value={ph[1]} min={2} max={100} step={1} digits={0} onChange={(q) => setPh(1, q)} />, ask: { q: 'You collect 100 times more light. How much cleaner does the picture get?', a: ['100 times', '10 times'], right: 1, why: 'The noise grows as the square root of the signal: ten times more noise under a hundred times more signal.' } },
    { t: 'More light: the grain fades', d: 'The absolute error is larger than before, but it is small compared with the signal. Signal-to-noise equals the square root of the number of electrons.', ctl: <Slider label="Electrons per pixel" value={ph[2]} min={100} max={5000} step={50} digits={0} onChange={(q) => setPh(2, q)} /> },
    { t: 'In the dark, the camera adds its own', d: <>Reading out a pixel adds an error of a few electrons, whether or not there was light. This <T id="read-noise">read noise</T> does not matter in a bright picture. With 5 electrons of signal it is the main problem.</>, ctl: <Slider label="Read noise (electrons)" value={read[3]} min={0} max={10} step={0.5} digits={1} onChange={(q) => setRead(3, q)} /> },
    { t: 'What to do about it', d: 'Bright scenes: only more light helps, so open the iris, expose longer or use larger pixels. Dim scenes: a camera with low read noise helps as well. Here the same 5 electrons are read with an error of 1.', ctl: <Slider label="Electrons per pixel" value={ph[4]} min={2} max={100} step={1} digits={0} onChange={(q) => setPh(4, q)} /> },
  ]} />;
}
