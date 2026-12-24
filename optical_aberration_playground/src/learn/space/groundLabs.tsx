/**
 * Ground telescopes, the opening of the space-telescope chapter: a telescope as a light bucket
 * (animated photons), lenses versus mirrors (animated light pulses), and a live twinkling star seen
 * through moving turbulence, with adaptive optics and the view from space for comparison.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Segmented, Slider, useAnimation } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { fmt } from '../../viz/format';
import { T } from '../kit';
import { circlePupil, dmCorrect, perfectPeak, phaseScreen, psf } from './telescopeLogic';

const BLUE = '#2f6fdb', RED = '#d9532c', GOLD = '#e0a526', GREEN = '#1a9e77';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (v: number) => { const e = Math.floor(Math.log10(v)); return `${fmt(v / 10 ** e, 2)} × 10${[...String(e)].map((c) => SUP[+c]).join('')}`; };
const hash = (k: number) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Simple play/pause clock in seconds. */
function useClock(initial = true) {
  const [play, setPlay] = useState(initial);
  const [t, setT] = useState(0);
  useAnimation(play, 1, (dt) => setT((v) => v + Math.min(dt, 0.1)));
  const button = <button className="btn" onClick={() => setPlay(!play)}>{play ? '❚❚ pause' : '▶ play'}</button>;
  return { t, button };
}

/* ------------------------------------------------------------------ light bucket */

const SCOPES: { name: string; d: number }[] = [
  { name: 'your eye', d: 0.007 },
  { name: 'Galileo’s telescope', d: 0.02 },
  { name: 'backyard telescope', d: 0.2 },
  { name: 'Hubble', d: 2.4 },
  { name: 'Keck', d: 10 },
  { name: 'ELT (being built)', d: 39 },
];

export function LightBucketLab() {
  const [d, setD] = useState(2.4);
  const { t, button } = useClock();
  const W = 520, H = 250, mY = 214, cx = W / 2, fY = 96;
  const lo = Math.log10(0.007), hi = Math.log10(39);
  const half = 6 + ((Math.log10(d) - lo) / (hi - lo)) * 200;
  const sag = (x: number) => ((x - cx) ** 2) / (4 * 420);
  const gain = (d / 0.007) ** 2;
  const mags = 5 * Math.log10(d / 0.007);
  const sharp = (1.22 * 550e-9 / d) * 206265;
  // photons: one every 1/90 s, random x, fall at 150 px/s; those that hit the mirror go to the focus
  const rate = 90, v = 150, life = 2.2;
  const k0 = Math.max(0, Math.floor((t - life) * rate)), k1 = Math.floor(t * rate);
  const dots: { x: number; y: number; hit: boolean; o: number }[] = [];
  for (let k = k0; k <= k1; k++) {
    const age = t - k / rate, x = 12 + hash(k) * (W - 24), hit = Math.abs(x - cx) < half;
    const yHit = mY - sag(x), y = 18 + age * v;
    if (y < yHit) dots.push({ x, y, hit, o: 1 });
    else if (hit) {
      const s = (y - yHit) / Math.hypot(x - cx, yHit - fY);
      if (s < 1) dots.push({ x: x + (cx - x) * s, y: yHit + (fY - yHit) * s, hit, o: 1 });
    } else if (y < H) dots.push({ x, y, hit, o: Math.max(0, 1 - (y - yHit) / 30) });
  }
  const glow = 3 + Math.min(16, Math.log10(1 + gain) * 2.2);
  const mirror = Array.from({ length: 41 }, (_, i) => { const x = cx - half + (i / 40) * 2 * half; return `${x.toFixed(1)},${(mY - sag(x)).toFixed(1)}`; }).join(' ');
  return (
    <div className="demo">
      <div className="row tight wrap">
        {SCOPES.map((s) => <button key={s.name} className={`chip ${Math.abs(d - s.d) / s.d < 0.02 ? 'on' : ''}`} onClick={() => setD(s.d)}>{s.name}, {s.d < 0.1 ? `${fmt(s.d * 1000, 2)} mm` : `${s.d} m`}</button>)}
      </div>
      <div className="row tight">
        <div style={{ flex: '1 1 260px' }}><Slider label="Mirror (or lens) diameter D" value={d} min={0.007} max={39} step={0.001} digits={3} unit="m" log onChange={setD} /></div>
        {button}
      </div>
      <figure className="fig fig-wide sp-anim">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Photons from a star rain down; the mirror catches those that land on it and sends them to one point">
          <text x={10} y={12} className="tiny">starlight arrives as a steady rain of photons, the same number per square meter everywhere</text>
          {dots.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={1.8} style={{ fill: p.hit ? GOLD : 'var(--muted)', fillOpacity: p.hit ? 0.95 : 0.45 * p.o }} />)}
          <polyline points={mirror} stroke={BLUE} strokeWidth={4} />
          <text x={cx} y={H - 6} textAnchor="middle" className="tiny">mirror, D = {d < 0.1 ? `${fmt(d * 1000, 3)} mm` : `${fmt(d, 3)} m`} (width drawn on a log scale)</text>
          <circle cx={cx} cy={fY} r={glow} style={{ fill: GOLD, fillOpacity: 0.25 }} />
          <circle cx={cx} cy={fY} r={glow * 0.45} style={{ fill: GOLD, fillOpacity: 0.8 }} />
          <text x={cx + glow + 6} y={fY + 3} className="tiny">focus: every caught photon lands here: the image of the star</text>
        </svg>
      </figure>
      <table className="calc-table">
        <tbody>
          <tr><td>Light collected, compared with your eye (area ∝ D²)</td><td><b>{gain < 1e4 ? fmt(gain, 3) : sup(gain)}</b> ×</td></tr>
          <tr><td>So you can see stars this many magnitudes fainter</td><td><b>{fmt(mags, 2)}</b></td></tr>
          <tr><td>Finest detail allowed by diffraction, 1.22 λ/D at 550 nm</td><td><b>{fmt(sharp, 2)}″</b></td></tr>
        </tbody>
      </table>
      <p className="note">A telescope has two jobs. <b>Collect light:</b> a mirror twice as wide catches four times the photons, so fainter things become visible. <b>Show detail:</b> a wider mirror also makes a smaller diffraction spot, λ/D (<T id="angular-resolution">angular resolution</T>). {d > 0.15 ? <>From the ground the second job hits a wall: the air blurs every star to about 1″ (<T id="seeing">seeing</T>), so above about 15 cm a bigger mirror sees fainter, but not sharper, without adaptive optics.</> : <>For a mirror this small, diffraction ({fmt(sharp, 2)}″) is still coarser than the blur of the air, so it really is the limit.</>}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ refractor versus reflector */

type Path = [number, number][];
function along(path: Path, s: number): [number, number] {
  let rest = s;
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1], [x1, y1] = path[i], L = Math.hypot(x1 - x0, y1 - y0);
    if (rest <= L) return [x0 + ((x1 - x0) * rest) / L, y0 + ((y1 - y0) * rest) / L];
    rest -= L;
  }
  return path[path.length - 1];
}
const plen = (path: Path) => path.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0);
const poly = (path: Path) => path.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export function RefractorReflectorLab() {
  const [kind, setKind] = useState<'refractor' | 'reflector'>('refractor');
  const { t, button } = useClock();
  const W = 520, H = 220, c = 110, hs = [-70, -40, 40, 70];
  const rays: { path: Path; color: string }[] = [];
  if (kind === 'refractor') {
    const lx = 110;
    for (const h of hs) {
      rays.push({ path: [[10, c + h], [lx, c + h], [380, c]], color: BLUE });
      rays.push({ path: [[10, c + h + 2], [lx, c + h + 2], [430, c]], color: RED });
    }
  } else {
    const mx = 470, f = 230, fx = mx - f, sx = 330; // concave primary at mx, convex secondary at sx sends the light back through a hole
    for (const h of hs) {
      const x = mx - (h * h) / (4 * f), ySec = c + h * ((sx - fx) / (x - fx));
      rays.push({ path: [[10, c + h], [x, c + h], [sx, ySec], [505, c]], color: BLUE });
      rays.push({ path: [[10, c + h + 2], [x, c + h + 2], [sx, ySec + 1], [505, c]], color: RED });
    }
  }
  const pulses = rays.flatMap((r, i) => { const L = plen(r.path); return [0, 0.5].map((o) => ({ p: along(r.path, (((t * 0.45 + o + (i % 2) * 0.02) % 1) * L)), color: r.color })); });
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={kind} onChange={setKind} options={[{ value: 'refractor', label: 'Refractor: a lens' }, { value: 'reflector', label: 'Reflector: mirrors' }]} />
        {button}
      </div>
      <figure className="fig fig-wide sp-anim">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={kind === 'refractor' ? 'Light through a lens: blue and red focus at different points' : 'Light reflected by a concave mirror and a small secondary: all colors meet at one focus'}>
          <line x1={0} x2={W} y1={c} y2={c} className="axis" />
          {rays.map((r, i) => <polyline key={i} points={poly(r.path)} stroke={r.color} strokeOpacity={0.45} strokeWidth={1} />)}
          {pulses.map((q, i) => <circle key={i} cx={q.p[0]} cy={q.p[1]} r={2.6} style={{ fill: q.color }} />)}
          {kind === 'refractor' ? (
            <>
              <path d={`M110,${c - 84} Q128,${c} 110,${c + 84} Q92,${c} 110,${c - 84} Z`} className="lens" />
              <text x={110} y={c - 92} textAnchor="middle" className="tiny">objective lens: light goes through the glass</text>
              <circle cx={380} cy={c} r={3} style={{ fill: BLUE }} /><circle cx={430} cy={c} r={3} style={{ fill: RED }} />
              <text x={380} y={c + 22} textAnchor="middle" className="tiny" style={{ fill: BLUE }}>blue focus</text>
              <text x={432} y={c - 14} textAnchor="middle" className="tiny" style={{ fill: RED }}>red focus</text>
              <text x={405} y={c + 42} textAnchor="middle" className="tiny">colors focus apart: chromatic aberration (exaggerated)</text>
              <text x={10} y={H - 8} className="tiny">a lens can only be held at its rim, so a large one sags under its own weight</text>
            </>
          ) : (
            <>
              <path d={Array.from({ length: 21 }, (_, i) => { const y = -84 + (i / 20) * 168; return `${i ? 'L' : 'M'}${(470 - (y * y) / 920 + (Math.abs(y) < 9 ? 0 : 0)).toFixed(1)},${(c + y).toFixed(1)}`; }).join(' ')} stroke="currentColor" strokeWidth={4} />
              <rect x={460} y={c - 7} width={14} height={14} style={{ fill: 'var(--bg)' }} />
              <line x1={330} x2={330} y1={c - 22} y2={c + 22} stroke="currentColor" strokeWidth={4} />
              <circle cx={505} cy={c} r={4} style={{ fill: GREEN }} />
              <text x={470} y={c - 92} textAnchor="middle" className="tiny">concave primary mirror</text>
              <text x={330} y={c - 30} textAnchor="middle" className="tiny">small secondary</text>
              <text x={512} y={c + 104} textAnchor="end" className="tiny" style={{ fill: GREEN }}>one focus for all colors, behind the primary</text>
              <text x={10} y={H - 8} className="tiny">only the front surface matters; the mirror is held from behind, and can be made of segments</text>
            </>
          )}
        </svg>
      </figure>
      <p className="note">{kind === 'refractor'
        ? <>Galileo’s and the first telescopes were refractors. A lens bends blue light more than red, so the colors focus at different distances, and the light has to cross the whole thickness of the glass, which must be flawless inside. The largest refractor ever used, at Yerkes Observatory, has a 1.02 m lens (1897); a larger lens would sag.</>
        : <>A curved mirror reflects all colors the same way, so there is no chromatic aberration, and only its front surface has to be accurate. It can be held from behind, made thin and light, or built from segments, which is why every large telescope since the early 1900s is a reflector. The small secondary mirror folds the light back through a hole in the primary, a <i>Cassegrain</i> layout, the same family as Hubble.</>}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ twinkling: moving turbulence */

type Sky = 'ground' | 'ao' | 'space';

export function TwinkleLab() {
  const [sky, setSky] = useState<Sky>('ground');
  const [dr0, setDr0] = useState(6);
  const [play, setPlay] = useState(true);
  const [t, setT] = useState(0);
  const acc = useRef(0);
  useAnimation(play && sky !== 'space', 1, (dt) => { acc.current += dt; if (acc.current > 0.06) { const a = Math.min(acc.current, 0.2); acc.current = 0; setT((v) => v + a); } });
  const N = 64, D = 24, BIG = 256;
  const p = useMemo(() => circlePupil(N, D), []);
  const screen = useMemo(() => {
    // scale so that the pupil-averaged variance (piston removed), averaged over many pupil positions, is 1 rad²
    const sc = phaseScreen(circlePupil(BIG, D), 1, 11, 11 / 3), R = D / 2;
    let tot = 0, nPos = 0;
    for (let oy = 0; oy < BIG; oy += 32) for (let ox = 0; ox < BIG; ox += 32) {
      let s1 = 0, s2 = 0, w = 0;
      for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
        if ((i - R + 0.5) ** 2 + (j - R + 0.5) ** 2 > R * R) continue;
        const v = sc[((oy + j) % BIG) * BIG + ((ox + i) % BIG)]; s1 += v; s2 += v * v; w++;
      }
      tot += s2 / w - (s1 / w) ** 2; nPos++;
    }
    const k = 1 / Math.sqrt(tot / nPos);
    return sc.map((v) => v * k);
  }, []);
  const peak = useMemo(() => perfectPeak(p), [p]);
  const sigma = Math.sqrt(1.03) * dr0 ** (5 / 6); // rms phase over the pupil, radians (Noll)

  const frame = useMemo(() => {
    const ph = new Float64Array(N * N);
    if (sky !== 'space') {
      const ox = Math.floor(t * 30), oy = Math.floor(t * 11);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const si = (((i + ox) % BIG) + BIG) % BIG, sj = (((j + oy) % BIG) + BIG) % BIG;
        ph[j * N + i] = screen[sj * BIG + si] * sigma;
      }
    }
    const fin = sky === 'ao' ? dmCorrect(p, ph, 6, D) : ph;
    let m = 0, w = 0;
    for (let k = 0; k < fin.length; k++) if (p.amp[k]) { m += fin[k]; w++; }
    for (let k = 0; k < fin.length; k++) fin[k] -= m / w; // piston does not change the image
    return { ph: fin, img: psf(p, fin) };
  }, [t, sky, sigma, screen, p]);

  const sum = useRef<Float64Array>(new Float64Array(N * N));
  const [count, setCount] = useState(0);
  useEffect(() => { sum.current = new Float64Array(N * N); setCount(0); }, [sky, dr0]);
  useEffect(() => { const s = sum.current; for (let k = 0; k < s.length; k++) s[k] += frame.img[k]; setCount((c) => c + 1); }, [frame]);
  const long = useMemo(() => { const n = Math.max(1, count); return sum.current.map((v) => v / n); }, [count]);

  const maxOf = (a: Float64Array) => { let m = 0; for (let k = 0; k < a.length; k++) if (a[k] > m) m = a[k]; return m; };
  const sShort = maxOf(frame.img) / peak, sLong = sky === 'space' ? sShort : maxOf(long) / peak;
  const lim = 2 * Math.max(sigma, 1);
  const crop = (img: Float64Array, half = 26) => { const m = 2 * half, out = new Float64Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) out[y * m + x] = img[(N / 2 - half + y) * N + (N / 2 - half + x)]; return out; };
  const phaseShown = crop(frame.ph.map((v, k) => (p.amp[k] ? v : NaN)), D / 2 + 1);
  return (
    <div className="demo">
      <div className="row tight wrap">
        <Segmented value={sky} onChange={setSky} options={[{ value: 'ground', label: 'Ground telescope' }, { value: 'ao', label: 'Ground + adaptive optics' }, { value: 'space', label: 'Space telescope' }]} />
        <button className="btn" onClick={() => setPlay(!play)} disabled={sky === 'space'}>{play ? '❚❚ pause' : '▶ play'}</button>
      </div>
      <Slider label={<>Turbulence: mirror size D compared with the size of a steady air patch r₀</>} value={dr0} min={1} max={12} step={0.5} digits={1} unit="D/r₀" onChange={setDr0} />
      <div className="sp-tri">
        <figure><Heatmap data={phaseShown} nx={D + 2} ny={D + 2} cmap="coolwarm" vmin={-lim} vmax={lim} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={190} /><figcaption>wavefront across the mirror{sky === 'space' ? ': flat' : sky === 'ao' ? ' after the deformable mirror: small ripples left' : ': wrinkles blowing past with the wind'}</figcaption></figure>
        <figure><Heatmap data={crop(frame.img).map(Math.sqrt)} nx={52} ny={52} cmap="inferno" vmin={0} vmax={Math.sqrt(maxOf(frame.img))} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={190} /><figcaption>snapshot (1/100 s): {sky === 'ground' ? 'the star breaks into dancing speckles' : sky === 'ao' ? 'a sharp core with a faint halo' : 'a perfect Airy pattern'}; peak {fmt(100 * sShort, 2)}% of perfect</figcaption></figure>
        <figure><Heatmap data={crop(sky === 'space' ? frame.img : long).map(Math.sqrt)} nx={52} ny={52} cmap="inferno" vmin={0} vmax={Math.sqrt(maxOf(sky === 'space' ? frame.img : long))} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={190} /><figcaption>long exposure ({sky === 'space' ? 'the same' : `${count} snapshots added`}): {sky === 'ground' ? 'a smooth blob, the seeing disk' : sky === 'ao' ? 'mostly sharp again' : 'still perfect'}; peak {fmt(100 * sLong, 2)}% of perfect</figcaption></figure>
      </div>
      <p className="note">{sky === 'ground'
        ? <>Air cells of different temperature drift across the telescope. Each instant the wrinkled wavefront splits the star into speckles that jump around; your eye sees the same thing as twinkling. A long exposure averages them into a blob about λ/r₀ wide instead of λ/D: here {fmt(dr0, 2)} times wider than the telescope could do. A bigger mirror only makes D/r₀ larger.</>
        : sky === 'ao'
          ? <><T id="adaptive-optics">Adaptive optics</T> measures the wavefront hundreds of times a second, often on a bright star or on an artificial star made by a laser in the upper atmosphere, and reshapes a <T id="deformable-mirror">deformable mirror</T> to cancel it. Here the mirror has only 6 actuators across (real ones have tens), so the effect is easy to see: it removes the large wrinkles and leaves the finer ones, so a sharp core returns with a halo around it. It works best in the infrared, where the same air causes fewer waves of error.</>
          : <>Above the air the wavefront arrives flat, so the image is the diffraction pattern of the mirror itself, every time and everywhere on the sky. What can still spoil it is the telescope’s own <T id="aberration">aberrations</T>, which is the rest of this chapter.</>}
        {' '}Images on a square-root brightness scale, each scaled to its own peak. Simulated: Kolmogorov turbulence frozen and carried by wind, a clear circular mirror.</p>
    </div>
  );
}
