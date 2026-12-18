/**
 * Optical path length (OPL = ∫ n ds) and how wavefront error is summarized (PV and RMS OPD).
 *  - OplLab: a wave crossing a glass slab drawn to scale (homogeneous medium), and rays and
 *    wavefronts traced through graded-index media (inhomogeneous medium).
 *  - RmsOpdLab: one wavefront, its histogram over the pupil, PV, RMS and the Strehl ratio.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider, Toggle, useAnimation } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { MiniMap } from './maps';
import { zernike } from '../engine/zernike';
import { fmt } from '../viz/format';

const C_UM_PER_FS = 0.299792458; // speed of light in µm per femtosecond

export const MATERIALS = [
  { name: 'air', n: 1.0003 }, { name: 'water', n: 1.333 }, { name: 'BK7 glass', n: 1.517 },
  { name: 'sapphire', n: 1.77 }, { name: 'diamond', n: 2.42 },
];

/** Extra optical path of a slab compared with the same thickness of vacuum, in waves. */
export const slabDelayWaves = (n: number, thicknessUm: number, lambdaUm: number) => ((n - 1) * thicknessUm) / lambdaUm;

/* ------------------------------------------------------------------ homogeneous slab */

function SlabView() {
  const [n, setN] = useState(1.517);
  const [L, setL] = useState(3);
  const [play, setPlay] = useState(true);
  const [t, setT] = useState(0);
  useAnimation(play, 1, (dt) => setT((v) => (v + dt * 0.6) % 1000));
  const lam = 0.55; // µm
  const W = 480, H = 200, pxPerUm = 24 / lam, x0 = 14, x1 = 120, x2 = x1 + L * pxPerUm, xEnd = W - 10;
  const yTop = 58, yBot = 148, A = 16;
  // optical path from x0 (in µm) along each lane
  const oplBot = (x: number) => { const um = (x - x0) / pxPerUm; const a = (x1 - x0) / pxPerUm; if (x <= x1) return um; if (x <= x2) return a + n * (um - a); return a + n * L + (um - a - L); };
  const oplTop = (x: number) => (x - x0) / pxPerUm;
  const wave = (opl: (x: number) => number, y0: number) => {
    const pts: string[] = [];
    for (let x = x0; x <= xEnd; x += 1.5) pts.push(`${x.toFixed(1)},${(y0 - A * Math.cos(2 * Math.PI * (opl(x) / lam - t))).toFixed(1)}`);
    return pts.join(' ');
  };
  const delay = slabDelayWaves(n, L, lam);
  const tDelayFs = ((n - 1) * L) / C_UM_PER_FS;
  const xOut = Math.min(xEnd - 8, x2 + 40);
  return (
    <>
      <div className="row tight wrap">
        {MATERIALS.map((m) => <button key={m.name} className={`chip ${Math.abs(n - m.n) < 0.002 ? 'on' : ''}`} onClick={() => setN(m.n)}>{m.name} {m.n}</button>)}
      </div>
      <div className="cols cols-2">
        <Slider label="Refractive index n" value={n} min={1} max={2.5} step={0.001} digits={3} onChange={setN} />
        <Slider label="Slab thickness L" value={L} min={0.5} max={5} step={0.05} unit="µm" onChange={setL} />
      </div>
      <figure className="fig opl-fig">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="A light wave crossing a glass slab, compared with a wave in air">
          <rect x={x1} y={yBot - 36} width={x2 - x1} height={72} className="opl-glass" />
          <text x={(x1 + x2) / 2} y={yBot + 50} textAnchor="middle" className="tiny">glass, n = {n.toFixed(3)}: wavelength λ/n = {fmt((lam / n) * 1000, 3)} nm</text>
          <text x={x0} y={yTop - 26} className="tiny">air only (reference)</text>
          <text x={x0} y={yBot - 40} className="tiny">through the slab</text>
          <polyline points={wave(oplTop, yTop)} className="opl-wave ref" />
          <polyline points={wave(oplBot, yBot)} className="opl-wave" />
          <line x1={xOut} y1={yTop - 30} x2={xOut} y2={yBot + 30} className="opl-probe" />
          <text x={xOut + 3} y={(yTop + yBot) / 2 + 3} className="tiny">behind by {fmt(delay, 3)} λ</text>
          <line x1={x1} y1={yBot + 38} x2={x2} y2={yBot + 38} className="dim" />
          <text x={x1} y={yBot + 34} className="tiny">L = {fmt(L)} µm</text>
        </svg>
        <figcaption>Drawn to scale for λ = 550 nm. Inside the glass the wave travels at c/n, so its crests crowd together (wavelength λ/n). The same thickness then holds n·L/λ wavelengths instead of L/λ: when the wave leaves, it is behind the air-only wave by (n − 1)L. That lag, measured in length, is the <b>extra optical path</b>. <Kind k="exact" /></figcaption>
      </figure>
      <div className="row tight">
        <button className="btn" onClick={() => setPlay(!play)}>{play ? '❚❚ pause' : '▶ play'}</button>
      </div>
      <table className="calc-table">
        <tbody>
          <tr><td>Geometric length L</td><td>{fmt(L)} µm</td></tr>
          <tr><td>Optical path length n·L</td><td><b>{fmt(n * L)} µm</b></td></tr>
          <tr><td>Extra path compared with vacuum (n − 1)L</td><td>{fmt((n - 1) * L * 1000)} nm = {fmt(delay)} waves = {fmt(360 * delay, 3)}° of phase</td></tr>
          <tr><td>Time delay (n − 1)L/c</td><td>{fmt(tDelayFs)} fs</td></tr>
          <tr><td>The same glass as a 1 mm window</td><td>{fmt((n - 1) * 1000, 3)} µm = {fmt(slabDelayWaves(n, 1000, lam), 4)} waves of extra path</td></tr>
        </tbody>
      </table>
    </>
  );
}

/* ------------------------------------------------------------------ graded index */

export type Profile = 'uniform' | 'linear' | 'parabolic';
export interface GrinSpec { profile: Profile; n0: number; g: number }
/**
 * Index as a function of height y (mm): linear n0 + g·y, or the GRIN-lens profile n0·sech(g·y), which is
 * n0(1 − g²y²/2) near the axis and, unlike the pure parabola, focuses meridional rays without aberration.
 */
export function grinIndex(s: GrinSpec, y: number): { n: number; dn: number } {
  if (s.profile === 'linear') return { n: s.n0 + s.g * y, dn: s.g };
  if (s.profile === 'parabolic') { const c = Math.cosh(s.g * y); return { n: s.n0 / c, dn: (-s.n0 * s.g * Math.tanh(s.g * y)) / c }; }
  return { n: s.n0, dn: 0 };
}

/**
 * Trace a ray through a medium whose index depends on y only, from z = 0 to zMax. The exact ray
 * equation in this case is y'' = (1 + y'²)(∂n/∂y)/n; the optical path ∫ n ds is accumulated alongside.
 */
export function traceGrin(s: GrinSpec, y0: number, slope0: number, zMax: number, steps = 600) {
  const h = zMax / steps;
  let y = y0, p = slope0, opl = 0;
  const pts: { z: number; y: number; opl: number }[] = [{ z: 0, y, opl: 0 }];
  const acc = (yy: number, pp: number) => { const { n, dn } = grinIndex(s, yy); return ((1 + pp * pp) * dn) / n; };
  const dsN = (yy: number, pp: number) => grinIndex(s, yy).n * Math.sqrt(1 + pp * pp);
  for (let i = 1; i <= steps; i++) {
    // RK4 on (y, p), Simpson on the optical path
    const k1y = p, k1p = acc(y, p);
    const k2y = p + (h / 2) * k1p, k2p = acc(y + (h / 2) * k1y, p + (h / 2) * k1p);
    const k3y = p + (h / 2) * k2p, k3p = acc(y + (h / 2) * k2y, p + (h / 2) * k2p);
    const k4y = p + h * k3p, k4p = acc(y + h * k3y, p + h * k3p);
    const yn = y + (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    const pn = p + (h / 6) * (k1p + 2 * k2p + 2 * k3p + k4p);
    const ym = y + (h / 2) * k2y, pm = p + (h / 2) * k2p;
    opl += (h / 6) * (dsN(y, p) + 4 * dsN(ym, pm) + dsN(yn, pn));
    y = yn; p = pn;
    pts.push({ z: i * h, y, opl });
  }
  return pts;
}

function GrinView() {
  const [profile, setProfile] = useState<Profile>('parabolic');
  const [gPar, setGPar] = useState(0.314);
  const [gLin, setGLin] = useState(0.02);
  const n0 = 1.6, Z = 12, Hmm = 1; // medium 12 mm long, ±1 mm tall
  const spec: GrinSpec = { profile, n0, g: profile === 'linear' ? gLin : profile === 'parabolic' ? gPar : 0 };
  const W = 480, Hpx = 210, X = (z: number) => 30 + (z / Z) * 430, Y = (y: number) => 105 - (y / Hmm) * 80;
  const point = profile !== 'linear';
  const starts = point
    ? Array.from({ length: 9 }, (_, i) => ({ y0: 0, s0: -0.24 + (0.48 * i) / 8 }))
    : Array.from({ length: 9 }, (_, i) => ({ y0: -0.8 + (1.6 * i) / 8, s0: 0 }));
  const rays = useMemo(() => starts.map((r) => traceGrin(spec, r.y0, r.s0, Z)), [profile, gPar, gLin]); // eslint-disable-line react-hooks/exhaustive-deps
  // wavefronts: points of equal optical path along the rays
  const levels = Array.from({ length: 11 }, (_, i) => (i + 1) * 1.6);
  const fronts = levels.map((L) => rays.map((pts) => {
    const k = pts.findIndex((q) => q.opl >= L);
    if (k <= 0) return null;
    const a = pts[k - 1], b = pts[k], f = (L - a.opl) / (b.opl - a.opl);
    return [a.z + f * (b.z - a.z), a.y + f * (b.y - a.y)] as [number, number];
  }));
  const shades = Array.from({ length: 24 }, (_, i) => { const y = Hmm - ((i + 0.5) / 24) * 2 * Hmm; return { y, n: grinIndex(spec, y).n }; });
  const nMin = Math.min(...shades.map((s) => s.n)), nMax = Math.max(...shades.map((s) => s.n));
  // refocus of the parabolic profile: half pitch π/g
  const zFocus = profile === 'parabolic' ? Math.PI / gPar : NaN;
  const oplAt = (z: number) => rays.map((pts) => { const k = Math.min(pts.length - 1, Math.round((z / Z) * (pts.length - 1))); return pts[k].opl; });
  const focusOpl = isFinite(zFocus) && zFocus <= Z ? oplAt(zFocus) : null;
  const spreadNm = focusOpl ? (Math.max(...focusOpl) - Math.min(...focusOpl)) * 1e6 : NaN;
  return (
    <>
      <div className="row tight">
        <Segmented small value={profile} onChange={setProfile} options={[{ value: 'uniform', label: 'uniform (homogeneous)' }, { value: 'linear', label: 'linear gradient (mirage)' }, { value: 'parabolic', label: 'parabolic (GRIN lens)' }]} />
      </div>
      {profile === 'linear' && <Slider label="Index gradient dn/dy" value={gLin} min={-0.04} max={0.04} step={0.001} unit="/mm" digits={3} onChange={setGLin} />}
      {profile === 'parabolic' && <Slider label="Gradient constant g (n = n₀ sech gr ≈ n₀(1 − g²r²/2))" value={gPar} min={0.2} max={0.6} step={0.002} unit="/mm" digits={3} onChange={setGPar} />}
      <figure className="fig opl-fig">
        <svg viewBox={`0 0 ${W} ${Hpx}`} role="img" aria-label="Rays and wavefronts in a graded-index medium">
          {shades.map((s, i) => <rect key={i} x={X(0)} y={Y(s.y + Hmm / 24)} width={X(Z) - X(0)} height={(80 * 2) / 24 + 0.5} className="opl-shade" style={{ opacity: nMax - nMin < 1e-6 ? 0.35 : 0.1 + 0.6 * ((s.n - nMin) / (nMax - nMin)) }} />)}
          <line x1={X(0)} y1={Y(0)} x2={X(Z)} y2={Y(0)} className="axis" />
          {fronts.map((f, i) => <polyline key={i} points={f.filter(Boolean).map((p) => `${X(p![0]).toFixed(1)},${Y(p![1]).toFixed(1)}`).join(' ')} className="opl-front" />)}
          {rays.map((pts, i) => <polyline key={i} points={pts.filter((_, k) => k % 6 === 0).map((q) => `${X(q.z).toFixed(1)},${Y(Math.max(-1.2, Math.min(1.2, q.y))).toFixed(1)}`).join(' ')} className="opl-ray" />)}
          {point && <circle cx={X(0)} cy={Y(0)} r={3} className="dot" />}
          {isFinite(zFocus) && zFocus <= Z && <><line x1={X(zFocus)} y1={Y(1)} x2={X(zFocus)} y2={Y(-1)} className="opl-probe" /><text x={X(zFocus)} y={Y(-1) + 14} textAnchor="middle" className="tiny">refocus, half pitch π/g = {fmt(zFocus)} mm</text></>}
          <text x={X(Z) + 4} y={Y(0.9)} className="tiny">n = {grinIndex(spec, 0.9).n.toFixed(3)}</text>
          <text x={X(Z) + 4} y={Y(0) + 3} className="tiny">{grinIndex(spec, 0).n.toFixed(3)}</text>
          <text x={X(Z) + 4} y={Y(-0.9)} className="tiny">{grinIndex(spec, -0.9).n.toFixed(3)}</text>
          <text x={X(0)} y={14} className="tiny">darker = higher index · colored lines: rays · gray lines: wavefronts (equal optical path)</text>
        </svg>
        <figcaption>{profile === 'uniform' && 'Homogeneous medium: rays are straight and the wavefronts are circles around the source. Equal optical path is the same as equal distance, scaled by n.'}
          {profile === 'linear' && 'The wave moves more slowly where the index is higher, so that side of each wavefront falls behind and the wavefront turns: rays bend toward the higher index. A hot road (low index near the ground) bends light up into a mirage the same way.'}
          {profile === 'parabolic' && 'The index is highest on the axis. Rays that go farther out travel a longer geometric path but through lower index, so their optical paths stay equal and they meet again: a flat-faced lens. Miniscopes and endoscopes use these GRIN rods.'} <Kind k="numerical" /></figcaption>
      </figure>
      {focusOpl && <p className="note">Optical path from the source to the refocus point along the nine rays: {fmt(focusOpl[4], 6)} mm on axis; all nine agree to within <b>{fmt(spreadNm, 2)} nm</b> (the grid step of the calculation), although the outer rays travel a longer geometric path. Equal optical path from object to image point is what makes an image (Fermat's principle). <Kind k="numerical" /></p>}
    </>
  );
}

export function OplLab() {
  const [mode, setMode] = useState<'slab' | 'grin'>('slab');
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'slab', label: 'homogeneous: a glass slab' }, { value: 'grin', label: 'inhomogeneous: graded index' }]} />
      </div>
      {mode === 'slab' ? <SlabView /> : <GrinView />}
    </div>
  );
}

/* ------------------------------------------------------------------ PV and RMS */

export type Shape = 'defocus' | 'astig' | 'coma' | 'spherical' | 'trefoil' | 'ripple' | 'bump';
export const SHAPES: { value: Shape; label: string; f: (r: number, t: number) => number }[] = [
  { value: 'defocus', label: 'defocus ρ²', f: (r) => r * r },
  { value: 'astig', label: 'astigmatism ρ²cos²θ', f: (r, t) => r * r * Math.cos(t) ** 2 },
  { value: 'coma', label: 'coma ρ³cos θ', f: (r, t) => r ** 3 * Math.cos(t) },
  { value: 'spherical', label: 'spherical ρ⁴', f: (r) => r ** 4 },
  { value: 'trefoil', label: 'trefoil ρ³cos 3θ', f: (r, t) => r ** 3 * Math.cos(3 * t) },
  { value: 'ripple', label: 'polishing ripple', f: (r) => 0.5 * Math.cos(2 * Math.PI * 5 * r) },
  { value: 'bump', label: 'one small bump', f: (r, t) => { const x = r * Math.cos(t) - 0.45, y = r * Math.sin(t) - 0.2; return Math.exp(-(x * x + y * y) / 0.006); } },
];

/** Samples of W over a square grid inside the unit disk. */
function diskSamples(n: number) {
  const out: { x: number; y: number; r: number; t: number }[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -1 + (2 * (i + 0.5)) / n, y = -1 + (2 * (j + 0.5)) / n, r = Math.hypot(x, y);
    if (r <= 1) out.push({ x, y, r, t: Math.atan2(y, x) });
  }
  return out;
}

/** Least-squares fit of the given basis functions (small dense normal equations). */
function lsq(samples: { x: number; y: number }[], w: number[], basis: ((x: number, y: number) => number)[]) {
  const k = basis.length, M = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  samples.forEach((s, i) => { const b = basis.map((f) => f(s.x, s.y)); for (let a = 0; a < k; a++) { for (let c = 0; c < k; c++) M[a][c] += b[a] * b[c]; M[a][k] += b[a] * w[i]; } });
  for (let c = 0; c < k; c++) {
    let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < k; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let q = c; q <= k; q++) M[r][q] -= f * M[c][q]; }
  }
  return M.map((row, i) => row[k] / row[i]);
}

/** PV and RMS of a wavefront after removing the chosen reference terms. */
export function wavefrontStats(f: (r: number, t: number) => number, remove: 'piston' | 'tilt' | 'focus', n = 64) {
  const s = diskSamples(n);
  const w = s.map((p) => f(p.r, p.t));
  const basis: ((x: number, y: number) => number)[] = [() => 1];
  if (remove !== 'piston') basis.push((x) => x, (_x, y) => y);
  if (remove === 'focus') basis.push((x, y) => 2 * (x * x + y * y) - 1);
  const c = lsq(s, w, basis);
  const res = w.map((v, i) => v - basis.reduce((a, b, k) => a + c[k] * b(s[i].x, s[i].y), 0));
  const mean = res.reduce((a, b) => a + b, 0) / res.length;
  const rms = Math.sqrt(res.reduce((a, b) => a + (b - mean) ** 2, 0) / res.length);
  const pv = Math.max(...res) - Math.min(...res);
  return { res, rms, pv, coef: c, basis, samples: s };
}

export function RmsOpdLab() {
  const [shape, setShape] = useState<Shape>('spherical');
  const [amp, setAmp] = useState(0.5);
  const [remove, setRemove] = useState<'piston' | 'tilt' | 'focus'>('piston');
  const [absolute, setAbsolute] = useState(true);
  const base = SHAPES.find((s) => s.value === shape)!.f;
  const st = useMemo(() => wavefrontStats((r, t) => amp * base(r, t), remove), [shape, amp, remove]); // eslint-disable-line react-hooks/exhaustive-deps
  const resid = (r: number, t: number) => {
    const x = r * Math.cos(t), y = r * Math.sin(t);
    return amp * base(r, t) - st.basis.reduce((a, b, k) => a + st.coef[k] * b(x, y), 0);
  };
  const lo = Math.min(...st.res), hi = Math.max(...st.res);
  const nb = 40, bins = new Array(nb).fill(0), wB = (hi - lo) / nb || 1;
  st.res.forEach((v) => { bins[Math.min(nb - 1, Math.floor((v - lo) / wB))]++; });
  const hx: number[] = [], hy: number[] = [];
  bins.forEach((b, i) => { hx.push(lo + i * wB, lo + (i + 1) * wB); hy.push((b / st.res.length) * 100, (b / st.res.length) * 100); });
  const mean = st.res.reduce((a, b) => a + b, 0) / st.res.length;
  const strehl = Math.exp(-((2 * Math.PI * st.rms) ** 2));
  const unit = absolute ? 'λ' : 'nm';
  const u = (v: number) => (absolute ? fmt(v, 3) : fmt(v * 550, 3));
  return (
    <div className="demo">
      <div className="row tight wrap">
        <Segmented small value={shape} onChange={setShape} options={SHAPES.map((s) => ({ value: s.value, label: s.label }))} />
      </div>
      <div className="cols cols-2">
        <Slider label="Amount (coefficient of the shape)" value={amp} min={0.02} max={1.5} step={0.01} unit="λ" onChange={setAmp} />
        <div>
          <Segmented small value={remove} onChange={setRemove} options={[{ value: 'piston', label: 'remove piston' }, { value: 'tilt', label: '+ tilt' }, { value: 'focus', label: '+ focus' }]} />
          <Toggle label="Show in waves (off: nm at 550 nm)" value={absolute} onChange={setAbsolute} />
        </div>
      </div>
      <div className="row">
        <div style={{ flex: '0 0 auto' }}><MiniMap f={resid} n={72} size={170} deps={[shape, amp, remove]} title="W over the pupil" colorbar unit="λ" /></div>
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <LinePlot height={190} xLabel={`W (λ)`} yLabel="% of the pupil area" series={[{ x: hx, y: hy, area: true, label: 'histogram of W' }]}
            vlines={[{ x: mean, label: 'mean', color: 'var(--fg)' }, { x: mean - st.rms, label: '−σ', color: '#2e9e5b', dash: '4 3' }, { x: mean + st.rms, label: '+σ', color: '#2e9e5b', dash: '4 3' }, { x: lo, label: 'valley', color: '#d9532c', dash: '2 2' }, { x: hi, label: 'peak', color: '#d9532c', dash: '2 2' }]} legend="none" />
        </div>
      </div>
      <div className="inline-stats">
        <span>PV = {u(st.pv)} {unit}</span><span>RMS σ = <b>{u(st.rms)} {unit}</b></span><span>PV/RMS = {fmt(st.pv / st.rms, 3)}</span>
        <span>Strehl ≈ e^(−(2πσ)²) = {fmt(strehl, 3)}</span><span>{st.rms <= 1 / 14 ? '✓ diffraction-limited (σ ≤ λ/14)' : '✗ not diffraction-limited (σ > λ/14)'}</span>
      </div>
      <p className="note">PV (peak-to-valley) is the distance between the highest and the lowest point of W: two points out of the whole pupil. RMS is the standard deviation of W over the pupil area: every point counts, weighted by its area. The histogram shows why they differ. A smooth shape has PV ≈ 3.5–6 × RMS; one small bump has a large PV but almost no RMS, and barely changes the image. Removing tilt and focus is equivalent to choosing the best reference sphere (moving the image point). <Kind k="numerical" /></p>
    </div>
  );
}

/** PV/RMS for normalized Zernike modes, computed on the same grid (for the reference table). */
export function pvOverRms(n: number, m: number) {
  const s = wavefrontStats((r, t) => zernike(n, m, r, t), 'piston', 96);
  return s.pv / s.rms;
}
