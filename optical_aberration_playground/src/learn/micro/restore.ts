/**
 * Physics for chapter 9's correction sections: deconvolution (Wiener, Richardson–Lucy), adaptive optics
 * (pupil phase → PSF, Strehl, Shack–Hartmann slopes, modal sensorless correction), and Köhler
 * illumination (partially coherent 1D imaging by summing over condenser source points: Abbe's method).
 */
import { fft1d, fft2d } from '../../engine/fft';
import { zernike } from '../../engine/zernike';
import { gauss, poisson, rng } from './physics';

export const DN = 128;

/* ───── deconvolution ───── */
/** A test sample: fine filaments, beads at various spacings and a ring (values 0..1). */
export function deconScene(): Float64Array {
  const a = new Float64Array(DN * DN);
  const put = (x: number, y: number, v: number) => { const xi = Math.round(x), yi = Math.round(y); if (xi >= 0 && yi >= 0 && xi < DN && yi < DN) a[yi * DN + xi] = Math.max(a[yi * DN + xi], v); };
  for (let t = 0; t < 400; t++) { const s = t / 400; put(14 + 100 * s, 20 + 30 * s + 6 * Math.sin(6 * s), 1); put(14 + 100 * s, 26 + 30 * s + 6 * Math.sin(6 * s), 0.8); }
  for (let t = 0; t < 360; t++) { const th = (t / 360) * 2 * Math.PI; put(92 + 16 * Math.cos(th), 92 + 16 * Math.sin(th), 0.7); }
  const pairs = [3, 4, 5, 6, 8];
  pairs.forEach((d, i) => { put(16 + i * 12, 80, 1); put(16 + i * 12, 80 + d, 1); });
  for (const [x, y] of [[30, 104], [50, 112], [64, 100], [40, 66]]) put(x, y, 1);
  return a;
}

/** Optical transfer function of a Gaussian PSF of standard deviation sigma (pixels), unshifted layout. */
export function gaussianOTF(sigma: number): Float64Array {
  const o = new Float64Array(DN * DN);
  for (let v = 0; v < DN; v++) for (let u = 0; u < DN; u++) {
    const fu = (u < DN / 2 ? u : u - DN) / DN, fv = (v < DN / 2 ? v : v - DN) / DN;
    o[v * DN + u] = Math.exp(-2 * Math.PI * Math.PI * sigma * sigma * (fu * fu + fv * fv));
  }
  return o;
}

/** Multiply an image's spectrum by a real, symmetric filter. */
export function filterImage(img: Float64Array, H: Float64Array): Float64Array {
  const re = Float64Array.from(img), im = new Float64Array(img.length);
  fft2d(re, im, DN, -1);
  for (let i = 0; i < re.length; i++) { re[i] *= H[i]; im[i] *= H[i]; }
  fft2d(re, im, DN, 1);
  const s = 1 / (DN * DN);
  for (let i = 0; i < re.length; i++) re[i] *= s;
  return re;
}

/** Blur with the OTF, scale to `photons` at the brightest point, add Poisson and read noise. Returned in photon units. */
export function acquire(obj: Float64Array, otf: Float64Array, photons: number, background = 2, seed = 5): Float64Array {
  const b = filterImage(obj, otf), r = rng(seed);
  let mx = 0; for (const v of b) mx = Math.max(mx, v);
  const out = new Float64Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = poisson(r, Math.max(0, (b[i] / mx) * photons) + background) + 1.5 * gauss(r);
  return out;
}

/** Wiener filter conj(H) / (|H|² + K). K = 0 is the naive inverse filter (clamped to avoid division by zero). */
export function wiener(img: Float64Array, otf: Float64Array, K: number): Float64Array {
  const W = new Float64Array(otf.length);
  for (let i = 0; i < W.length; i++) W[i] = otf[i] / (otf[i] * otf[i] + Math.max(K, 1e-9));
  return filterImage(img, W);
}

/** Richardson–Lucy: maximum-likelihood deconvolution for Poisson noise; stays positive. */
export function richardsonLucy(img: Float64Array, otf: Float64Array, iters: number, background = 2): Float64Array {
  let est = new Float64Array(img.length);
  let mean = 0; for (const v of img) mean += Math.max(0, v - background); mean /= img.length;
  est.fill(Math.max(mean, 1e-3));
  const data = img.map((v) => Math.max(0, v));
  for (let k = 0; k < iters; k++) {
    const blurred = filterImage(est, otf);
    const ratio = new Float64Array(img.length);
    for (let i = 0; i < ratio.length; i++) ratio[i] = data[i] / Math.max(1e-6, blurred[i] + background);
    const corr = filterImage(ratio, otf); // symmetric PSF: correlation = convolution
    const next = new Float64Array(img.length);
    for (let i = 0; i < next.length; i++) next[i] = Math.max(0, est[i] * corr[i]);
    est = next;
  }
  return est;
}

/** Normalized error between an estimate and the true object, after best scaling. */
export function restorationError(est: Float64Array, truth: Float64Array) {
  let num = 0, den = 0;
  for (let i = 0; i < est.length; i++) { num += est[i] * truth[i]; den += est[i] * est[i]; }
  const a = den > 0 ? num / den : 0;
  let e = 0, t = 0;
  for (let i = 0; i < est.length; i++) { e += (a * est[i] - truth[i]) ** 2; t += truth[i] ** 2; }
  return Math.sqrt(e / t);
}

/* ───── adaptive optics ───── */
export const AO_N = 128, AO_PUPIL = 32; // FFT size, pupil radius in samples (→ PSF sampled at λ/(4NA)·…)
export interface Mode { n: number; m: number; name: string }
export const AO_MODES: Mode[] = [
  { n: 2, m: 2, name: 'Astigmatism' }, { n: 3, m: 1, name: 'Coma' }, { n: 3, m: -3, name: 'Trefoil' }, { n: 4, m: 0, name: 'Spherical' },
];
/** Aberration (waves RMS per mode) a sample introduces at a given depth (µm): spherical from index mismatch grows with depth, the rest from tissue structure. */
export function sampleAberration(depthUm: number): number[] {
  const d = depthUm / 100;
  return [0.09 * d, -0.07 * d, 0.05 * d, 0.16 * d];
}

/** Wavefront (waves) in the pupil for Zernike coefficients (waves RMS, normalized modes). */
export function wavefront(coeffs: number[]): Float64Array {
  const w = new Float64Array(AO_N * AO_N).fill(NaN);
  const c = AO_N / 2;
  for (let y = 0; y < AO_N; y++) for (let x = 0; x < AO_N; x++) {
    const dx = (x - c) / AO_PUPIL, dy = (c - y) / AO_PUPIL, rho = Math.hypot(dx, dy);
    if (rho > 1) continue;
    const th = Math.atan2(dy, dx);
    let s = 0; AO_MODES.forEach((m, i) => { if (coeffs[i]) s += coeffs[i] * zernike(m.n, m.m, rho, th, 'normalized'); });
    w[y * AO_N + x] = s;
  }
  return w;
}

/** Incoherent PSF (centered) and its Strehl ratio for a residual wavefront. */
export function aoPSF(coeffs: number[]) {
  const W = wavefront(coeffs);
  const re = new Float64Array(AO_N * AO_N), im = new Float64Array(AO_N * AO_N);
  let n = 0;
  for (let i = 0; i < W.length; i++) if (!isNaN(W[i])) { re[i] = Math.cos(2 * Math.PI * W[i]); im[i] = Math.sin(2 * Math.PI * W[i]); n++; }
  fft2d(re, im, AO_N, -1);
  const psf = new Float64Array(AO_N * AO_N), h = AO_N / 2;
  for (let y = 0; y < AO_N; y++) for (let x = 0; x < AO_N; x++) {
    const i = y * AO_N + x, j = ((y + h) % AO_N) * AO_N + ((x + h) % AO_N);
    psf[j] = (re[i] * re[i] + im[i] * im[i]) / (n * n);
  }
  return { psf, strehl: psf[h * AO_N + h], W };
}

/** Shack–Hartmann: average wavefront slope (waves per pupil radius) over each lenslet of a k×k grid. */
export function shackHartmann(coeffs: number[], k = 9) {
  const out: { x: number; y: number; sx: number; sy: number }[] = [];
  const f = (x: number, y: number) => { let s = 0; const r = Math.hypot(x, y), t = Math.atan2(y, x); AO_MODES.forEach((m, i) => { if (coeffs[i]) s += coeffs[i] * zernike(m.n, m.m, r, t, 'normalized'); }); return s; };
  const e = 1e-3;
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
    const x = -1 + (2 * (i + 0.5)) / k, y = 1 - (2 * (j + 0.5)) / k;
    if (Math.hypot(x, y) > 1 - 0.5 / k) continue;
    out.push({ x, y, sx: (f(x + e, y) - f(x - e, y)) / (2 * e), sy: (f(x, y + e) - f(x, y - e)) / (2 * e) });
  }
  return out;
}

/** Image sharpness ΣI² of the PSF (relative to a perfect one): a smoother metric than the peak for large errors. */
export function sharpness(coeffs: number[]) {
  const { psf } = aoPSF(coeffs);
  let s = 0; for (const v of psf) s += v * v;
  return s;
}

/**
 * One pass of modal sensorless AO: for each mode, scan the deformable mirror over a few trial values,
 * keep the sharpest image, then refine with a parabola through the best value and its neighbors. Only
 * images are used, never the wavefront itself.
 */
export function sensorlessPass(aberr: number[], dm: number[], range = 0.4, steps = 7) {
  const next = dm.slice();
  let measurements = 0;
  for (let i = 0; i < next.length; i++) {
    const metric = (c: number) => { const t = next.slice(); t[i] = c; measurements++; return sharpness(aberr.map((a, k) => a + t[k])); };
    const h = (2 * range) / (steps - 1), c0 = next[i];
    const tries = Array.from({ length: steps }, (_, k) => c0 - range + k * h);
    const m = tries.map(metric);
    const b = m.indexOf(Math.max(...m));
    let best = tries[b];
    if (b > 0 && b < steps - 1) { const den = m[b - 1] - 2 * m[b] + m[b + 1]; if (den < 0) best += (h * (m[b - 1] - m[b + 1])) / (2 * den); }
    next[i] = best;
  }
  return { dm: next, measurements };
}

/* ───── Köhler illumination: partially coherent imaging (Abbe's method) ───── */
export const KN = 512;
/** Test object (complex transmission) along x: bar groups of decreasing period (amplitude) and a weak phase bump. dx in µm. */
export function kohlerObject(dx: number) {
  const re = new Float64Array(KN), im = new Float64Array(KN);
  for (let i = 0; i < KN; i++) {
    const x = (i - KN / 2) * dx;
    let amp = 1, ph = 0;
    const groups: [number, number][] = [[-11, 1.2], [-7, 0.8], [-3.5, 0.55], [-0.6, 0.4]]; // [start µm, period µm]
    for (const [x0, p] of groups) if (x >= x0 && x < x0 + 3 * p) { if (((x - x0) % p) < p / 2) amp = 0.15; }
    const c = 7, w = 1.8; ph = 0.5 / (1 + Math.exp((Math.abs(x - c) - w) / 0.04)); // a transparent cell: phase plateau with sharp edges
    re[i] = amp * Math.cos(ph); im[i] = amp * Math.sin(ph);
  }
  return { re, im };
}

/**
 * Image intensity for objective NA, condenser NA = σ·NA, wavelength λ (µm) and sample spacing dx (µm),
 * by summing coherent images over source points across the condenser aperture.
 */
export function kohlerImage(naObj: number, sigma: number, lambdaUm: number, dx: number, points = 15, defocusUm = 0) {
  const obj = kohlerObject(dx);
  const out = new Float64Array(KN);
  const fc = naObj / lambdaUm; // coherent cutoff (cycles/µm)
  const df = 1 / (KN * dx);
  const sources = sigma <= 1e-3 ? [0] : Array.from({ length: points }, (_, k) => sigma * fc * (-1 + (2 * k) / (points - 1)));
  // weight a 1D slice of a circular condenser: chord length ∝ √(1 − s²)
  const weights = sources.map((s) => (sigma <= 1e-3 ? 1 : Math.sqrt(Math.max(0.02, 1 - (s / (sigma * fc)) ** 2))));
  const wsum = weights.reduce((a, b) => a + b, 0);
  sources.forEach((s, si) => {
    const re = new Float64Array(KN), im = new Float64Array(KN);
    for (let i = 0; i < KN; i++) {
      const x = (i - KN / 2) * dx, ph = 2 * Math.PI * s * x, c = Math.cos(ph), sn = Math.sin(ph);
      re[i] = obj.re[i] * c - obj.im[i] * sn; im[i] = obj.re[i] * sn + obj.im[i] * c;
    }
    fft1d(re, im, KN, -1);
    for (let k = 0; k < KN; k++) {
      const f = (k < KN / 2 ? k : k - KN) * df;
      if (Math.abs(f) > fc) { re[k] = 0; im[k] = 0; continue; }
      if (defocusUm) { const ph = -Math.PI * lambdaUm * defocusUm * f * f, c = Math.cos(ph), sn = Math.sin(ph), a = re[k]; re[k] = a * c - im[k] * sn; im[k] = a * sn + im[k] * c; }
    }
    fft1d(re, im, KN, 1);
    for (let i = 0; i < KN; i++) out[i] += (weights[si] / wsum) * ((re[i] / KN) ** 2 + (im[i] / KN) ** 2);
  });
  return { image: out, objectAmp: obj.re.map((r, i) => Math.hypot(r, obj.im[i]) ** 2), objectPhase: obj.im.map((v, i) => Math.atan2(v, obj.re[i])) };
}

/** Illumination profile across the sample: Köhler (source defocused to infinity → uniform) vs critical (filament imaged). */
export function illuminationProfile(kind: 'kohler' | 'critical', x: number, fieldHalf: number) {
  if (Math.abs(x) > fieldHalf) return 0;
  if (kind === 'kohler') return 1;
  // a coiled filament imaged onto the sample: bright coils, dark gaps, falling off at the ends
  return (0.35 + 0.65 * Math.cos(Math.PI * x * 1.6) ** 2) * Math.exp(-((x / 2.4) ** 2));
}
