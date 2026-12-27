/**
 * How aberrations and image quality are measured: star test, knife edge, Shack–Hartmann sensor, interferometer
 * and the slanted edge. Wavefronts are sums of unnormalized Zernike terms, in waves.
 */
import { fft2d } from '../../engine/fft';
import { zernike } from '../../engine/zernike';

export type AbId = 'defocus' | 'spherical' | 'coma' | 'astig' | 'trefoil';
export const ABS: { id: AbId; name: string; n: number; m: number }[] = [
  { id: 'defocus', name: 'defocus', n: 2, m: 0 }, { id: 'spherical', name: 'spherical', n: 4, m: 0 }, { id: 'coma', name: 'coma', n: 3, m: 1 },
  { id: 'astig', name: 'astigmatism', n: 2, m: 2 }, { id: 'trefoil', name: 'trefoil', n: 3, m: 3 },
];
export type Mix = Partial<Record<AbId, number>>;

/** Wavefront (waves) at pupil point x, y. */
export function W(mix: Mix, x: number, y: number) {
  const r = Math.hypot(x, y), t = Math.atan2(y, x);
  let s = 0;
  for (const a of ABS) { const c = mix[a.id]; if (c) s += c * zernike(a.n, a.m, r, t, 'unnormalized'); }
  return s;
}
export function slope(mix: Mix, x: number, y: number): [number, number] {
  const h = 1e-3;
  return [(W(mix, x + h, y) - W(mix, x - h, y)) / (2 * h), (W(mix, x, y + h) - W(mix, x, y - h)) / (2 * h)];
}

/** Star image: centered crop of |FFT(pupil)|², normalized to the perfect peak. extraDefocus is ρ² in waves. */
export function starImage(mix: Mix, extraDefocus = 0, { N = 128, R = 18, half = 26 } = {}) {
  const re = new Float64Array(N * N), im = new Float64Array(N * N);
  let area = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const px = x / R, py = y / R, r2 = px * px + py * py;
    if (r2 > 1) continue;
    const p = 2 * Math.PI * (W(mix, px, py) + extraDefocus * r2), i = ((y + N) % N) * N + ((x + N) % N);
    re[i] = Math.cos(p); im[i] = Math.sin(p); area++;
  }
  fft2d(re, im, N, -1);
  const w = 2 * half + 1, out = new Float64Array(w * w);
  for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) { const i = ((y + N) % N) * N + ((x + N) % N); out[(y + half) * w + x + half] = (re[i] ** 2 + im[i] ** 2) / (area * area); }
  return { data: out, w };
}

/** Transverse ray error along y at the focus, in waves per pupil radius. */
export const rayError = (mix: Mix, defocus: number, x: number, y: number) => -(slope(mix, x, y)[1] + 2 * defocus * y);
/** Knife-edge (Foucault) shadow at a pupil point: the knife comes from below and blocks rays that arrive below its edge. */
export const knife = (mix: Mix, defocus: number, edge: number, x: number, y: number, soft = 0.12) => 1 / (1 + Math.exp((edge - rayError(mix, defocus, x, y)) / soft));

/** Two-beam interferogram (0..1); `pass` = 2 for a mirror tested in reflection; tilt in fringes across the radius. */
export const fringes = (mix: Mix, tilt: number, pass: number, x: number, y: number) => 0.5 * (1 + Math.cos(2 * Math.PI * (pass * W(mix, x, y) + tilt * x)));

export interface Lenslet { x: number; y: number; sx: number; sy: number }
/** Spot displacement (mean slope, waves per pupil radius) behind each lenslet of an n × n array that lies inside the pupil. */
export function shackHartmann(mix: Mix, n: number, noise = 0, seed = 1): Lenslet[] {
  const out: Lenslet[] = [], p = 2 / n;
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const g = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -1 + p * (i + 0.5), y = -1 + p * (j + 0.5);
    if (Math.hypot(x, y) > 1 - p * 0.35) continue;
    let a = 0, b = 0, k = 0;
    for (const u of [-0.3, 0, 0.3]) for (const v of [-0.3, 0, 0.3]) { const q = slope(mix, x + u * p, y + v * p); a += q[0]; b += q[1]; k++; }
    out.push({ x, y, sx: a / k + noise * g(), sy: b / k + noise * g() });
  }
  return out;
}

/** Least-squares fit of the measured slopes to the slopes of the known terms. */
export function reconstruct(l: Lenslet[]): Record<AbId, number> {
  const K = ABS.length, A = Array.from({ length: K }, () => new Float64Array(K + 1));
  for (const q of l) {
    const d = ABS.map((a) => slope({ [a.id]: 1 }, q.x, q.y));
    for (let i = 0; i < K; i++) { for (let j = 0; j < K; j++) A[i][j] += d[i][0] * d[j][0] + d[i][1] * d[j][1]; A[i][K] += d[i][0] * q.sx + d[i][1] * q.sy; }
  }
  for (let i = 0; i < K; i++) A[i][i] += 1e-9;
  for (let i = 0; i < K; i++) for (let r = 0; r < K; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= K; c++) A[r][c] -= f * A[i][c]; }
  return Object.fromEntries(ABS.map((a, i) => [a.id, A[i][K] / A[i][i]])) as Record<AbId, number>;
}

/** Edge (ESF), line (LSF) and MTF of a Gaussian blur of standard deviation s pixels, sampled at x (pixels) and f (cycles/pixel). */
const erf = (x: number) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
export const esf = (x: number, s: number) => 0.5 * (1 + erf(x / (s * Math.SQRT2)));
export const lsf = (x: number, s: number) => Math.exp((-x * x) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
export const mtfOf = (f: number, s: number) => Math.exp(-2 * (Math.PI * s * f) ** 2);
