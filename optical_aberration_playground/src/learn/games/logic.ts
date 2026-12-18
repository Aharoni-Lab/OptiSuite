/**
 * Pure logic of the optics games: round generators, PSFs and scoring. No UI here, so it is unit tested.
 */
import { fft2d } from '../../engine/fft';
import { zernike } from '../../engine/zernike';
import { solvePupils, PB_X_RANGE, type PbScene } from '../pupilBuilder';

export type Rnd = () => number;
export type GameLevel = 0 | 1 | 2;
export const LEVEL_NAMES = ['Beginner', 'Intermediate', 'Advanced'] as const;

/** Small seeded generator (mulberry32), so a round can be replayed and tested. */
export function seeded(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const uni = (a: number, b: number, r: Rnd) => a + (b - a) * r();
export const pick = <T,>(a: readonly T[], r: Rnd): T => a[Math.floor(r() * a.length) % a.length];
export function shuffle<T>(a: readonly T[], r: Rnd): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/* ------------------------------------------------------------------ PSFs ------------------------------------------------------------------ */

export type WFn = (rho: number, theta: number) => number;

/**
 * Diffraction PSF of a circular pupil with wavefront W (waves). GN: FFT size, GR: pupil radius in samples,
 * so the Airy radius is 0.61·GN/GR samples. Returns a centered (2·half+1)² crop normalized to the
 * peak of the perfect PSF (so its center value is the Strehl ratio for a centered PSF).
 */
export function psfFromW(W: WFn, GN = 128, GR = 16, half = 20) {
  const re = new Float64Array(GN * GN), im = new Float64Array(GN * GN);
  let area = 0;
  for (let y = -GR; y <= GR; y++) for (let x = -GR; x <= GR; x++) {
    const rho = Math.hypot(x, y) / GR;
    if (rho > 1) continue;
    const ph = 2 * Math.PI * W(rho, Math.atan2(y, x));
    const i = ((y + GN) % GN) * GN + ((x + GN) % GN);
    re[i] = Math.cos(ph); im[i] = Math.sin(ph); area++;
  }
  fft2d(re, im, GN, -1);
  const w = 2 * half + 1, psf = new Float64Array(w * w), p0 = area * area;
  let peak = 0;
  for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) {
    const i = ((y + GN) % GN) * GN + ((x + GN) % GN), v = (re[i] * re[i] + im[i] * im[i]) / p0;
    psf[(y + half) * w + (x + half)] = v; peak = Math.max(peak, v);
  }
  return { psf, w, peak, airy: (0.61 * GN) / GR };
}

/** Strehl ratio |⟨exp(2πiW)⟩|² over the unit disk (polar midpoint rule, area weighted). */
export function strehlOf(W: WFn, nr = 28, nt = 56) {
  let re = 0, im = 0, sw = 0;
  for (let i = 0; i < nr; i++) {
    const rho = (i + 0.5) / nr;
    for (let j = 0; j < nt; j++) {
      const th = (2 * Math.PI * (j + 0.5)) / nt, ph = 2 * Math.PI * W(rho, th);
      re += rho * Math.cos(ph); im += rho * Math.sin(ph); sw += rho;
    }
  }
  return (re * re + im * im) / (sw * sw);
}

/** RMS of W over the unit disk (piston removed). */
export function rmsOf(W: WFn, nr = 28, nt = 56) {
  let s = 0, s2 = 0, sw = 0;
  for (let i = 0; i < nr; i++) {
    const rho = (i + 0.5) / nr;
    for (let j = 0; j < nt; j++) { const v = W(rho, (2 * Math.PI * (j + 0.5)) / nt); s += rho * v; s2 += rho * v * v; sw += rho; }
  }
  return Math.sqrt(Math.max(0, s2 / sw - (s / sw) ** 2));
}

/* ------------------------------------------------------------ Name that blur ------------------------------------------------------------ */

export const BLUR_MODES = [
  { id: 'defocus', n: 2, m: 0, name: 'Defocus', clue: 'Round and symmetric. With more defocus the center goes dark and a bright ring forms. It looks the same on both sides of focus, so one image cannot tell you which way to move.' },
  { id: 'astig', n: 2, m: 2, name: 'Astigmatism', clue: 'Two-fold symmetry: an elongated blur or a cross, which turns into a line on one side of focus and the perpendicular line on the other.' },
  { id: 'coma', n: 3, m: 1, name: 'Coma', clue: 'One-sided: a bright head with a flare (the comet tail) toward one direction. It is the only common blur with no center of symmetry.' },
  { id: 'trefoil', n: 3, m: 3, name: 'Trefoil', clue: 'Three-fold symmetry: a triangle with three lobes, typical of a mirror or lens squeezed at three points.' },
  { id: 'spherical', n: 4, m: 0, name: 'Spherical aberration', clue: 'Round like defocus, but a sharp core sits inside a broad halo: the energy is moved from the core into the rings. Unlike defocus it looks different on the two sides of focus.' },
  { id: 'tetrafoil', n: 4, m: 4, name: 'Tetrafoil', clue: 'Four-fold symmetry: a square-ish blur with four lobes, from four-point mounts or polishing.' },
] as const;
export type BlurId = typeof BLUR_MODES[number]['id'];
export interface BlurTerm { id: BlurId; n: number; m: number; c: number; phi: number }

/** Wavefront of rotated Zernike terms: c·[cos(mφ)Z(n,m) + sin(mφ)Z(n,−m)] (normalized, c = RMS in waves). */
export function blurW(terms: BlurTerm[]): WFn {
  return (rho, th) => terms.reduce((s, t) => s + (t.m === 0 ? t.c * zernike(t.n, 0, rho, th)
    : t.c * (Math.cos(t.m * t.phi) * zernike(t.n, t.m, rho, th) + Math.sin(t.m * t.phi) * zernike(t.n, -t.m, rho, th))), 0);
}

export const BLUR_POOL: Record<GameLevel, BlurId[]> = {
  0: ['defocus', 'astig', 'coma', 'trefoil', 'spherical'],
  1: ['defocus', 'astig', 'coma', 'trefoil', 'spherical', 'tetrafoil'],
  2: ['defocus', 'astig', 'coma', 'trefoil', 'spherical', 'tetrafoil'],
};

/** One round: the hidden terms and the answer options. `weights` make often-missed modes come back more often. */
export function makeBlurRound(level: GameLevel, r: Rnd, weights: Partial<Record<BlurId, number>> = {}, force?: BlurId) {
  const pool = BLUR_POOL[level];
  const draw = (exclude: BlurId[]): BlurId => {
    const c = pool.filter((p) => !exclude.includes(p));
    const w = c.map((p) => 1 + (weights[p] ?? 0));
    let u = r() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < c.length; i++) { u -= w[i]; if (u <= 0) return c[i]; }
    return c[c.length - 1];
  };
  const ids: BlurId[] = [force ?? draw([])];
  if (level === 2) ids.push(draw(ids));
  const amp = level === 0 ? [0.2, 0.3] : level === 1 ? [0.15, 0.24] : [0.15, 0.22];
  const terms: BlurTerm[] = ids.map((id) => {
    const md = BLUR_MODES.find((b) => b.id === id)!;
    return { id, n: md.n, m: md.m, c: uni(amp[0], amp[1], r) * (md.m === 0 && r() < 0.5 ? -1 : 1), phi: uni(0, 2 * Math.PI, r) };
  });
  const nOpt = level === 0 ? 4 : pool.length;
  const options = level === 0 ? shuffle([ids[0], ...shuffle(pool.filter((p) => p !== ids[0]), r).slice(0, nOpt - 1)], r) : [...pool];
  return { terms, answer: ids, options };
}

/* --------------------------------------------------------------- Find the stop --------------------------------------------------------------- */

/** A random two-lens scene whose aperture stop is clear-cut and whose pupils (as needed by the level) are on the drawing. */
export function makeStopScene(level: GameLevel, r: Rnd): PbScene {
  const [xmin, xmax] = PB_X_RANGE;
  for (let tries = 0; tries < 2000; tries++) {
    const l2x = Math.round(uni(30, 60, r));
    const sgn = () => (level === 2 && r() < 0.3 ? -1 : 1);
    const l1 = { x: 0, f: Math.round(uni(40, 90, r)) * sgn(), r: Math.round(uni(7, 18, r)) };
    const l2 = { x: l2x, f: Math.round(uni(30, 80, r)) * sgn(), r: Math.round(uni(7, 18, r)) };
    let xs = level === 0 ? uni(6, l2x - 6, r) : uni(-25, l2x + 22, r);
    xs = Math.round(xs);
    if (Math.abs(xs) < 5 || Math.abs(xs - l2x) < 5) continue;
    const s: PbScene = { xo: Math.round(uni(-85, -65, r)), ho: Math.round(uni(7, 12, r)), l1, l2, xs, a: Math.round(uni(3, 11, r)) };
    if (s.xs <= s.xo + 8) continue;
    const p = solvePupils(s);
    // the stop must win clearly: the second most limiting opening lets through at least 25% more
    const k = p.limits.map((q) => q.k).sort((a, b) => a - b);
    if (k[1] / k[0] < 1.25) continue;
    const onDrawing = (q: { x: number; inf: boolean }) => !q.inf && q.x > xmin + 6 && q.x < xmax - 6;
    if (level >= 1 && !onDrawing(p.ep)) continue;
    if (level >= 2 && !onDrawing(p.xp)) continue;
    if (level >= 1 && Math.abs(p.ep.x - p.stop.x) < 4 && r() < 0.6) continue; // prefer pupils that are not on the stop
    if (!p.imgReal) continue;
    return s;
  }
  return { xo: -80, ho: 10, l1: { x: 0, f: 60, r: 16 }, l2: { x: 45, f: 60, r: 16 }, xs: 22.5, a: 6 };
}

/** Points for a pupil-position guess: full marks within 3 mm, none beyond 30 mm. */
export function positionPoints(guess: number, truth: number) {
  const e = Math.abs(guess - truth);
  return Math.round(100 * Math.max(0, Math.min(1, (30 - e) / 27)));
}

/* ----------------------------------------------------------- Focus in few shots ----------------------------------------------------------- */

export interface FocusSetup { k: number; z0: number; w040: number; w222: number; shots: number; zMin: number; zMax: number }
/** NA 0.25 at 550 nm: W020 = k·Δz with k = NA²/(2λ) waves per µm. */
export const FOCUS_K = (0.25 * 0.25) / (2 * 0.55);

export function makeFocus(level: GameLevel, r: Rnd): FocusSetup {
  const z0 = Math.round(uni(-25, 25, r));
  const sgn = r() < 0.5 ? -1 : 1;
  if (level === 0) return { k: FOCUS_K, z0, w040: 0, w222: 0, shots: 6, zMin: -60, zMax: 60 };
  if (level === 1) return { k: FOCUS_K, z0, w040: sgn * uni(0.9, 1.3, r), w222: 0, shots: 5, zMin: -60, zMax: 60 };
  return { k: FOCUS_K, z0, w040: sgn * uni(0.6, 0.9, r), w222: uni(0.7, 1.1, r), shots: 4, zMin: -60, zMax: 60 };
}
export const focusW = (s: FocusSetup, z: number): WFn => (rho, th) => {
  const r2 = rho * rho, c = Math.cos(th);
  return s.k * (z - s.z0) * r2 + s.w040 * r2 * r2 + s.w222 * r2 * c * c;
};
export function focusCurve(s: FocusSetup, step = 1) {
  const z: number[] = [], S: number[] = [];
  for (let v = s.zMin; v <= s.zMax + 1e-9; v += step) { z.push(v); S.push(strehlOf(focusW(s, v))); }
  let bi = 0;
  S.forEach((v, i) => { if (v > S[bi]) bi = i; });
  // refine the best focus by a golden-section search around the best grid point
  let a = z[Math.max(0, bi - 1)], b = z[Math.min(z.length - 1, bi + 1)];
  const g = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 30; it++) {
    const c = b - g * (b - a), d = a + g * (b - a);
    if (strehlOf(focusW(s, c)) > strehlOf(focusW(s, d))) b = d; else a = c;
  }
  const zBest = (a + b) / 2;
  return { z, S, zBest, sBest: strehlOf(focusW(s, zBest)) };
}
/** Landmarks: paraxial focus (W020 = 0), smallest RMS (W020 = −W040 − W222/2) and marginal focus (W020 = −2W040). */
export function focusLandmarks(s: FocusSetup) {
  return { paraxial: s.z0, minRms: s.z0 - (s.w040 + s.w222 / 2) / s.k, marginal: s.z0 - (2 * s.w040) / s.k };
}
export function focusScore(sAt: number, sBest: number, shotsLeft: number) {
  return Math.round(100 * Math.min(1, sAt / sBest)) + 10 * shotsLeft;
}

/* --------------------------------------------------------------- Photon budget --------------------------------------------------------------- */

export const OBJECTIVES = [
  { id: '10x', label: '10× / 0.30 air', M: 10, NA: 0.3, n: 1 },
  { id: '20x', label: '20× / 0.75 air', M: 20, NA: 0.75, n: 1 },
  { id: '40x', label: '40× / 0.95 air', M: 40, NA: 0.95, n: 1 },
  { id: '60x', label: '60× / 1.40 oil', M: 60, NA: 1.4, n: 1.518 },
  { id: '100x', label: '100× / 1.45 oil', M: 100, NA: 1.45, n: 1.518 },
] as const;
export const CAMERAS = [
  { id: 'cmos', label: 'CMOS · 3.45 µm · QE 0.70 · read 2.5 e⁻', pixel: 3.45, qe: 0.7, read: 2.5, excess: 1 },
  { id: 'scmos', label: 'sCMOS · 6.5 µm · QE 0.82 · read 1.4 e⁻', pixel: 6.5, qe: 0.82, read: 1.4, excess: 1 },
  { id: 'ccd', label: 'CCD · 6.45 µm · QE 0.60 · read 7 e⁻', pixel: 6.45, qe: 0.6, read: 7, excess: 1 },
  { id: 'emccd', label: 'EMCCD · 13 µm · QE 0.95 · read ≈ 0, excess ×√2', pixel: 13, qe: 0.95, read: 0.1, excess: 2 },
] as const;
export type ObjectiveId = typeof OBJECTIVES[number]['id'];
export type CameraId = typeof CAMERAS[number]['id'];

export const PHOTON_LEVELS = [
  { d: 0.6, frames: 1, minLeft: 0.5, rate: 2e5, task: 'Take one picture that separates two bright spots 0.6 µm apart.' },
  { d: 0.35, frames: 10, minLeft: 0.5, rate: 1e5, task: 'Record a 10-frame time-lapse of two spots 0.35 µm apart, and keep at least half of the fluorescence for the last frame.' },
  { d: 0.25, frames: 30, minLeft: 0.6, rate: 4e4, task: 'Record a 30-frame time-lapse of two dim spots 0.25 µm apart, close to the diffraction limit, keeping 60% of the fluorescence.' },
] as const;
export const EMISSION_UM = 0.52;
/** Photons a fluorophore emits before it bleaches, and fluorophores per spot. */
const BUDGET = 1e5, PER_SPOT = 10, TRANSMISSION = 0.8, BG_PER_UM2 = 0.05;

export interface PhotonSettings { obj: ObjectiveId; cam: CameraId; tMs: number; power: number }

const erf = (x: number) => {
  // Abramowitz–Stegun 7.1.26
  const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
};
const Phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));

export function photonResult(level: GameLevel, s: PhotonSettings, priorDose = 0) {
  const L = PHOTON_LEVELS[level];
  const ob = OBJECTIVES.find((o) => o.id === s.obj)!, cam = CAMERAS.find((c) => c.id === s.cam)!;
  const t = s.tMs / 1000;
  const sinT = Math.min(0.999, ob.NA / ob.n), ce = (1 - Math.sqrt(1 - sinT * sinT)) / 2;
  const emitted = L.rate * s.power * t; // photons per spot per frame
  const detected = emitted * ce * TRANSMISSION * cam.qe; // photoelectrons per spot per frame
  const sigma = (0.21 * EMISSION_UM) / ob.NA; // Gaussian approximation of the PSF at the sample (µm)
  const p = cam.pixel / ob.M; // pixel size at the sample (µm)
  const bg = BG_PER_UM2 * L.rate * s.power * t * ce * TRANSMISSION * cam.qe * p * p;
  const frac = (x0: number, c: number) => Phi((x0 + p / 2 - c) / sigma) - Phi((x0 - p / 2 - c) / sigma);
  const fy = frac(0, 0);
  // expected electrons in the pixel centered at x (row through both spots); pixel centers at multiples of p
  const pix = (x: number) => detected * fy * (frac(x, -L.d / 2) + frac(x, L.d / 2)) + bg;
  let peakX = 0;
  for (let i = 0; i <= Math.ceil((L.d / 2 + 3 * sigma) / p); i++) if (pix(i * p) > pix(peakX)) peakX = i * p;
  const peak = pix(peakX), mid = pix(0);
  const varOf = (v: number) => cam.excess * v + cam.read * cam.read;
  const dip = peak - mid;
  const dipSNR = peakX === 0 ? 0 : dip / Math.sqrt(varOf(peak) + varOf(mid));
  const peakSNR = peak / Math.sqrt(varOf(peak));
  const resolved = peakX > 0 && dip / peak >= 0.1 && dipSNR >= 3;
  const perFrame = (BUDGET > 0 ? (L.rate / PER_SPOT) * s.power * t / BUDGET : 0);
  const left = Math.exp(-(priorDose + L.frames * perFrame));
  const survives = left >= L.minLeft;
  const nyquist = (0.61 * EMISSION_UM) / ob.NA / 2.3;
  const score = resolved && survives
    ? Math.round(500 + 300 * Math.min(1, (dipSNR - 3) / 7) + 200 * (left - L.minLeft) / (1 - L.minLeft))
    : (resolved ? 200 : 0) + (survives ? 100 : 0);
  return { ce, emitted, detected, sigma, pixelSample: p, rayleigh: (0.61 * EMISSION_UM) / ob.NA, nyquist, peak, mid, dip, dipSNR, peakSNR, resolved, perFrame, left, survives, score, bg };
}

/** A noisy camera frame of the two spots (and the noiseless one), on a field of 3.2 × 1.8 µm at the sample. */
export function photonImage(level: GameLevel, s: PhotonSettings, r: Rnd) {
  const L = PHOTON_LEVELS[level];
  const res = photonResult(level, s);
  const cam = CAMERAS.find((c) => c.id === s.cam)!;
  const p = res.pixelSample, sg = res.sigma;
  const NX = Math.max(3, 2 * Math.round(1.6 / p) + 1), NY = Math.max(3, 2 * Math.round(0.9 / p) + 1);
  const frac = (x0: number, c: number) => Phi((x0 + p / 2 - c) / sg) - Phi((x0 - p / 2 - c) / sg);
  const clean = new Float64Array(NX * NY), noisy = new Float64Array(NX * NY);
  const gauss = () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const poisson = (lam: number) => {
    if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * gauss()));
    let k = 0, prod = r();
    const lim = Math.exp(-lam);
    while (prod > lim) { k++; prod *= r(); }
    return k;
  };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x = (i - (NX - 1) / 2) * p, y = (j - (NY - 1) / 2) * p;
    const v = res.detected * frac(y, 0) * (frac(x, -L.d / 2) + frac(x, L.d / 2)) + res.bg;
    clean[j * NX + i] = v;
    // EMCCD: gain noise doubles the shot-noise variance; model it as a Poisson count with a Gamma-like spread
    const shot = cam.excess > 1 ? Math.max(0, v + Math.sqrt(2 * v) * gauss()) : poisson(v);
    noisy[j * NX + i] = shot + cam.read * gauss();
  }
  return { w: NX, h: NY, clean, noisy, pixel: p };
}
