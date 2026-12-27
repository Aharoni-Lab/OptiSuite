/**
 * MTF versus resolution: pure math for the imaging chapter section "MTF versus resolution".
 *
 * Two physically meaningful systems are built from real point spread functions:
 *  - System A: a diffraction-limited lens (Airy PSF). Its MTF is the circular-pupil autocorrelation.
 *  - System B: a sharper diffraction-limited lens whose PSF also has a broad Gaussian halo carrying a
 *    fraction g of the light (veiling glare / scattered light): PSF = (1 − g)·Airy + g·Gaussian.
 *    Its MTF is (1 − g)·MTF_DL + g·exp(−2π²σ²ν²): a fast drop at low frequency, then a long tail.
 * The two cutoffs are solved so that both MTFs cross a chosen threshold at the same frequency.
 *
 * Units: spatial frequency ν in cycles per mm (lp/mm), lengths in mm unless named otherwise.
 */
import { airy, mtfDiffractionLimited } from '../engine/fourier';
import { fft2d } from '../engine/fft';

/* ------------------------------------------------------------------ basic definitions */

/** Michelson contrast (modulation) M = (Imax − Imin)/(Imax + Imin). */
export const modulation = (imax: number, imin: number) => (imax + imin > 0 ? (imax - imin) / (imax + imin) : 0);
/** Michelson contrast of a sampled profile. */
export function modulationOf(v: ArrayLike<number>) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < v.length; i++) { if (v[i] < mn) mn = v[i]; if (v[i] > mx) mx = v[i]; }
  return modulation(mx, mn);
}
/** Period of one line pair (one dark + one bright line), µm, for ν in lp/mm. */
export const periodUm = (nu: number) => 1000 / nu;
/** Width of one line (half a line pair), µm: 1/(2ν). */
export const lineWidthUm = (nu: number) => 1000 / (2 * nu);
/** Sensor Nyquist frequency 1/(2p), lp/mm, for a pixel pitch p in µm. */
export const nyquistLpmm = (pitchUm: number) => 1000 / (2 * pitchUm);

/* ------------------------------------------------------------------ MTF building blocks */

/** Diffraction-limited MTF of a circular pupil with incoherent cutoff νc = 1/(λN) = 2NA/λ. */
export const mtfDL = (nu: number, cutoff: number) => mtfDiffractionLimited(Math.abs(nu) / cutoff);
/** MTF of a Gaussian PSF of standard deviation σ (mm). */
export const gaussianMtf = (nu: number, sigma: number) => Math.exp(-2 * Math.PI * Math.PI * sigma * sigma * nu * nu);
/** Pixel-aperture MTF |sinc(pν)| of a square pixel of pitch p (mm, 100% fill factor). */
export const pixelSinc = (nu: number, pitchMm: number) => { const x = Math.PI * pitchMm * nu; return Math.abs(x) < 1e-12 ? 1 : Math.abs(Math.sin(x) / x); };
/** Cascade: the system MTF is the product of the MTFs of the stages (lens × sensor × …). */
export const cascade = (...stages: ((nu: number) => number)[]) => (nu: number) => stages.reduce((p, f) => p * f(nu), 1);

/** Inverse of the diffraction-limited MTF: the normalized frequency x ∈ [0, 1] where MTF_DL(x) = m. */
export function inverseMtfDL(m: number) {
  if (m >= 1) return 0;
  if (m <= 0) return 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (mtfDiffractionLimited(mid) > m) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------ the two systems */

export interface OpticalSystem {
  label: string;
  /** incoherent cutoff of the lens core, lp/mm */
  cutoff: number;
  /** fraction of the light in the halo (0 = none) */
  glare: number;
  /** standard deviation of the Gaussian halo, mm */
  haloSigma: number;
}

export const LAMBDA_MM = 550e-6;
/** Working f-number of a lens with incoherent cutoff νc at 550 nm: N = 1/(λ νc). */
export const fNumberOf = (cutoff: number) => 1 / (LAMBDA_MM * cutoff);

/** MTF of a system (exact for its PSF; the OTF is real and nonnegative, so OTF = MTF). */
export const mtfOf = (s: OpticalSystem, nu: number) => (1 - s.glare) * mtfDL(nu, s.cutoff) + s.glare * gaussianMtf(nu, s.haloSigma);

/** Rotationally symmetric PSF of a system, per mm², normalized to unit energy (r in mm). */
export function psfOf(s: OpticalSystem, r: number) {
  const nc = s.cutoff;
  const core = ((Math.PI * nc * nc) / 4) * airy(Math.PI * nc * r); // ∫ = 1, since NA/λ = νc/2
  const halo = s.haloSigma > 0 ? Math.exp(-(r * r) / (2 * s.haloSigma * s.haloSigma)) / (2 * Math.PI * s.haloSigma * s.haloSigma) : 0;
  return (1 - s.glare) * core + s.glare * halo;
}

export interface PairDesign { nuT: number; t: number; glare: number; haloSigma: number }
export const DEFAULT_DESIGN: PairDesign = { nuT: 200, t: 0.2, glare: 0.5, haloSigma: 0.02 };

/**
 * Two systems that cross the threshold t at the same frequency νT.
 * A: plain diffraction-limited lens, νcA = νT / x(t).
 * B: (1 − g)·DL + g·halo, νcB solved from (1 − g)·MTF_DL(νT/νcB) + g·H(νT) = t.
 */
export function designPair(d: PairDesign = DEFAULT_DESIGN): { A: OpticalSystem; B: OpticalSystem } {
  const cutA = d.nuT / inverseMtfDL(d.t);
  const target = (d.t - d.glare * gaussianMtf(d.nuT, d.haloSigma)) / (1 - d.glare);
  if (!(target > 0 && target < 1)) throw new Error('designPair: the halo fraction is too large for this threshold');
  const cutB = d.nuT / inverseMtfDL(target);
  return {
    A: { label: 'System A', cutoff: cutA, glare: 0, haloSigma: 0 },
    B: { label: 'System B', cutoff: cutB, glare: d.glare, haloSigma: d.haloSigma },
  };
}

/* ------------------------------------------------------------------ single-number metrics */

/**
 * Limiting resolution at threshold t: νt = min{ν ≥ 0 : MTF(ν) ≤ t}. Coarse scan, then bisection.
 * Returns Infinity if the MTF stays above t up to nuMax.
 */
export function limitingResolution(mtf: (nu: number) => number, t: number, nuMax = 3000, step = 0.5) {
  if (mtf(0) <= t) return 0;
  let prev = 0;
  for (let nu = step; nu <= nuMax; nu += step) {
    if (mtf(nu) <= t) {
      let lo = prev, hi = nu;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (mtf(mid) <= t) hi = mid; else lo = mid; }
      return hi;
    }
    prev = nu;
  }
  return Infinity;
}
/** MTF50: the frequency where the contrast falls to 50%. */
export const mtf50 = (mtf: (nu: number) => number) => limitingResolution(mtf, 0.5);

/** Mean MTF over a band, averaged in ln ν (the weighting of the subjective quality factor, SQF). */
export function bandMeanLog(mtf: (nu: number) => number, lo: number, hi: number, n = 200) {
  const a = Math.log(Math.max(lo, 1e-6)), b = Math.log(Math.max(hi, lo * 1.0001));
  let s = 0;
  for (let i = 0; i < n; i++) s += mtf(Math.exp(a + ((i + 0.5) / n) * (b - a)));
  return s / n;
}
/** Area under the MTF between lo and hi (lp/mm), trapezoidal. */
export function areaUnder(mtf: (nu: number) => number, lo: number, hi: number, n = 400) {
  const h = (hi - lo) / n;
  let s = 0.5 * (mtf(lo) + mtf(hi));
  for (let i = 1; i < n; i++) s += mtf(lo + i * h);
  return s * h;
}

/* ------------------------------------------------------------------ PSF → MTF check (Hankel transform) */

/** Bessel J0 (Numerical Recipes rational approximation, |err| < 1e-8). */
export function besselJ0(x: number) {
  const ax = Math.abs(x);
  if (ax < 8) {
    const y = x * x;
    const a1 = 57568490574.0 + y * (-13362590354.0 + y * (651619640.7 + y * (-11214424.18 + y * (77392.33017 + y * -184.9052456))));
    const a2 = 57568490411.0 + y * (1029532985.0 + y * (9494680.718 + y * (59272.64853 + y * (267.8532712 + y))));
    return a1 / a2;
  }
  const z = 8 / ax, y = z * z, xx = ax - 0.785398164;
  const a1 = 1 + y * (-0.1098628627e-2 + y * (0.2734510407e-4 + y * (-0.2073370639e-5 + y * 0.2093887211e-6)));
  const a2 = -0.1562499995e-1 + y * (0.1430488765e-3 + y * (-0.6911147651e-5 + y * (0.7621095161e-6 - y * 0.934935152e-7)));
  return Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * a1 - z * Math.sin(xx) * a2);
}

/** MTF from a rotationally symmetric PSF: 2π ∫ PSF(r) J0(2πνr) r dr, numerically, normalized by ν = 0. */
export function mtfFromPsf(psf: (r: number) => number, nu: number, rMax: number, n = 20000) {
  const h = rMax / n;
  let s = 0, s0 = 0;
  for (let i = 0; i < n; i++) {
    const r = (i + 0.5) * h, w = psf(r) * r;
    s += w * besselJ0(2 * Math.PI * nu * r); s0 += w;
  }
  return s / s0;
}

/* ------------------------------------------------------------------ images */

/**
 * Filter an n×n image (n a power of 2, pixel size dx mm) by a rotationally symmetric real MTF, i.e.
 * convolve it with the corresponding PSF. Mirror extension to 2n×2n avoids wrap-around at the edges.
 */
export function filterImage(img: ArrayLike<number>, n: number, dx: number, mtf: (nu: number) => number): Float64Array {
  const P = 2 * n;
  const re = new Float64Array(P * P), im = new Float64Array(P * P);
  for (let y = 0; y < P; y++) {
    const sy = y < n ? y : P - 1 - y;
    for (let x = 0; x < P; x++) re[y * P + x] = img[sy * n + (x < n ? x : P - 1 - x)];
  }
  fft2d(re, im, P, -1);
  const df = 1 / (P * dx);
  const H = new Float64Array(P);
  for (let k = 0; k < P; k++) H[k] = (k < P / 2 ? k : k - P) * df;
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const g = mtf(Math.hypot(H[x], H[y]));
    re[y * P + x] *= g; im[y * P + x] *= g;
  }
  fft2d(re, im, P, 1);
  const out = new Float64Array(n * n), s = 1 / (P * P);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = re[y * P + x] * s;
  return out;
}

export type SceneId = 'bars' | 'star' | 'chirp' | 'texture';
export interface BarCell { nu: number; x0: number; x1: number; y0: number; y1: number }
export interface Scene { data: Float64Array; n: number; dx: number; cells: BarCell[] }

export const SCENE_N = 256;
export const SCENE_DX = 0.001; // 1 µm pixels: the image field is 256 µm, the grid Nyquist 500 lp/mm
export const BAR_FREQS = [50, 100, 150, 200, 250];
export const STAR_CYCLES = 48;
export const CHIRP_MAX = 300;
const LO = 0.05, HI = 0.95;

/** Deterministic pseudo-random numbers (mulberry32). */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Test scenes on a 256 × 256 grid of 1 µm pixels (intensities in [0.05, 0.95]). */
export function makeScene(id: SceneId, n = SCENE_N, dx = SCENE_DX): Scene {
  const a = new Float64Array(n * n).fill(LO);
  const cells: BarCell[] = [];
  const um = dx * 1000; // µm per pixel
  if (id === 'bars') {
    // 3 × 2 cells: bar groups at 50…250 lp/mm and a bright square on black (shows veiling glare)
    const cw = Math.floor(n / 3), ch = Math.floor(n / 2);
    BAR_FREQS.forEach((nu, k) => {
      const cx = (k % 3) * cw, cy = Math.floor(k / 3) * ch;
      const per = periodUm(nu) / um; // pixels per period
      const np = Math.max(3, Math.floor((cw * 0.8) / per));
      const w = Math.round(np * per), x0 = cx + Math.round((cw - w) / 2), y0 = cy + Math.round(ch * 0.22), y1 = cy + Math.round(ch * 0.85);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x0 + w; x++) {
        const ph = ((x - x0 + 0.5) / per) % 1;
        a[y * n + x] = ph < 0.5 ? HI : LO;
      }
      cells.push({ nu, x0, x1: x0 + w, y0, y1 });
    });
    const cx = 2 * cw, cy = ch, s = Math.round(cw * 0.42);
    for (let y = cy + Math.round((ch - s) / 2); y < cy + Math.round((ch + s) / 2); y++) for (let x = cx + Math.round((cw - s) / 2); x < cx + Math.round((cw + s) / 2); x++) a[y * n + x] = HI;
  } else if (id === 'star') {
    // sinusoidal Siemens star: local frequency STAR_CYCLES/(2πr)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dxp = x - n / 2 + 0.5, dyp = y - n / 2 + 0.5, r = Math.hypot(dxp, dyp);
      a[y * n + x] = r > n * 0.48 ? LO : 0.5 + 0.45 * Math.cos(STAR_CYCLES * Math.atan2(dyp, dxp));
    }
  } else if (id === 'chirp') {
    // top 62%: linear chirp, frequency rising from 0 to CHIRP_MAX lp/mm left to right; bottom: gray steps
    const L = n * dx, k = CHIRP_MAX / L;
    const yC = Math.round(n * 0.62);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const xm = (x + 0.5) * dx;
      a[y * n + x] = y < yC ? 0.5 + 0.45 * Math.cos(Math.PI * k * xm * xm) : y < yC + 6 ? LO : LO + (HI - LO) * Math.floor((x / n) * 6) / 5;
    }
  } else {
    // natural-like texture: random phases with a 1/f amplitude spectrum (like natural scenes)
    const P = n, re = new Float64Array(P * P), im = new Float64Array(P * P), rand = rng(7);
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
      const fx = x < P / 2 ? x : x - P, fy = y < P / 2 ? y : y - P, f = Math.hypot(fx, fy);
      if (f === 0) continue;
      const amp = 1 / f, ph = 2 * Math.PI * rand();
      re[y * P + x] = amp * Math.cos(ph); im[y * P + x] = amp * Math.sin(ph);
    }
    fft2d(re, im, P, 1);
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < P * P; i++) { mn = Math.min(mn, re[i]); mx = Math.max(mx, re[i]); }
    for (let i = 0; i < P * P; i++) a[i] = LO + ((HI - LO) * (re[i] - mn)) / (mx - mn);
  }
  return { data: a, n, dx, cells };
}

/**
 * Modulation of the fundamental of a bar cell: column means over the central rows, then the amplitude of
 * the component at the bar frequency over the local mean, on an integer number of periods at the center.
 * Image ÷ object of this number is the measured contrast transfer at that frequency.
 */
export function cellModulation(img: ArrayLike<number>, n: number, c: BarCell, dx = SCENE_DX) {
  const ya = c.y0 + Math.floor((c.y1 - c.y0) * 0.3), yb = c.y0 + Math.ceil((c.y1 - c.y0) * 0.7);
  const per = 1 / (c.nu * dx); // pixels per period
  const k = Math.max(1, Math.floor((c.x1 - c.x0) / per) - 1);
  const len = Math.round(k * per), xs = Math.round((c.x0 + c.x1 - len) / 2);
  let m = 0, re = 0, im = 0;
  for (let x = xs; x < xs + len; x++) {
    let s = 0; for (let y = ya; y < yb; y++) s += img[y * n + x];
    s /= yb - ya;
    const ph = (2 * Math.PI * (x - c.x0 + 0.5)) / per;
    m += s; re += s * Math.cos(ph); im += s * Math.sin(ph);
  }
  return m > 0 ? (2 * Math.hypot(re, im)) / m : 0;
}

/* ------------------------------------------------------------------ applications */

export type BandId = 'print' | 'machine' | 'nyquist';
/**
 * Frequency bands that matter (lp/mm at the sensor).
 *  print:   a 6.2 mm-wide image enlarged to a 250 mm print viewed from 350 mm; the eye's most
 *           important band for perceived sharpness is about 3–12 cycles/degree (SQF band).
 *  machine: edge location by a vision algorithm uses features a few pixels wide: Nyquist/4 to Nyquist/2.
 *  nyquist: the finest detail the sensor can record: 0.8 Nyquist to Nyquist.
 */
export function bandFor(id: BandId, pitchUm: number): [number, number] {
  const nq = nyquistLpmm(pitchUm);
  if (id === 'machine') return [nq / 4, nq / 2];
  if (id === 'nyquist') return [0.8 * nq, nq];
  const view = 350, printW = 250, sensorW = 6.2;
  const mmPerDeg = (view * Math.PI) / 180, enlarge = printW / sensorW;
  return [(3 / mmPerDeg) * enlarge, (12 / mmPerDeg) * enlarge];
}
