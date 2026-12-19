/**
 * Pure math of the ray-fan chapter (chapter 14). No UI, so it is unit tested.
 *
 * Conventions (the same as the workspace's ray-fan panels):
 *  - Wavefront W(ρ⃗; H) from the classical (Hopkins) expansion of engine/classical.ts. Coefficients are
 *    in waves at the reference wavelength LAMBDA.
 *  - The field point lies on the +y axis (H⃗ = (0, H)), so the tangential (meridional) fan is the line
 *    x = 0 of the pupil and the sagittal fan the line y = 0.
 *  - Transverse ray aberration ε⃗ = −(λ/NA′) ∇_ρ W (paraxial relation, ε in µm), measured from the
 *    ideal (Gaussian) image point unless a function says otherwise.
 *  - Tangential fan: εy versus ρy (at ρx = 0). Sagittal fan: εx versus ρx (at ρy = 0);
 *    its εy component is available separately (fanSy) because it is what carries the 3:1 coma ratio.
 */
import { evalClassical, gradClassical, type ClassicalCoeffs } from '../engine/classical';
import { diskRule } from '../engine/quadrature';
import { psfFromW, pick, shuffle, uni, type Rnd } from './games/logic';

export type Coeffs = ClassicalCoeffs;

/** Reference wavelength (µm) and image-space NA used throughout the chapter (an f/5 system). */
export const LAMBDA = 0.55;
export const NA = 0.1;
/** µm of transverse ray error per wave of wavefront slope (per unit normalized pupil coordinate). */
export const K = LAMBDA / NA;
/** Airy (first dark ring) radius in µm. */
export const AIRY = (0.61 * LAMBDA) / NA;

/** Transverse ray error (µm) of the ray through pupil point (x, y), for field H on the +y axis. */
export function rayError(c: Coeffs, H: number, x: number, y: number): [number, number] {
  const [gx, gy] = gradClassical(c, x, y, 0, H);
  return [-K * gx, -K * gy];
}

/** Tangential fan: εy at pupil point (0, ρ). */
export const fanT = (c: Coeffs, H: number, rho: number) => rayError(c, H, 0, rho)[1];
/** Sagittal fan: εx at pupil point (ρ, 0). */
export const fanS = (c: Coeffs, H: number, rho: number) => rayError(c, H, rho, 0)[0];
/** The y component of the error along the sagittal fan (zero except for coma, distortion and lateral color). */
export const fanSy = (c: Coeffs, H: number, rho: number) => rayError(c, H, rho, 0)[1];
/** Wavefront (OPD, waves) along the tangential and sagittal sections. */
export const opdT = (c: Coeffs, H: number, rho: number) => evalClassical(c, 0, rho, 0, H);
export const opdS = (c: Coeffs, H: number, rho: number) => evalClassical(c, rho, 0, 0, H);

/** Sample a function on ρ ∈ [−1, 1]. */
export function sampleFan(f: (rho: number) => number, n = 81) {
  const x: number[] = [], y: number[] = [];
  for (let i = 0; i < n; i++) { const r = -1 + (2 * i) / (n - 1); x.push(r); y.push(f(r)); }
  return { x, y };
}

/** Exact cubic fit ε(ρ) = c0 + c1ρ + c2ρ² + c3ρ³ (exact for every primary aberration). */
export function cubicFit(f: (rho: number) => number) {
  const c0 = f(0);
  const e1 = (f(1) + f(-1)) / 2;
  const o1 = (f(1) - f(-1)) / 2, oh = (f(0.5) - f(-0.5)) / 2;
  const c3 = (o1 - 2 * oh) / 0.75;
  return { c0, c1: o1 - c3, c2: e1 - c0, c3 };
}

/* ------------------------------------------------------------------ spots, RMS and focus */

/** Ray-grid spot diagram: rings of rays (6 per unit ring index) plus the chief ray. Points in µm and the pupil point of each ray. */
export function spotPoints(c: Coeffs, H: number, rings = 8) {
  const xs: number[] = [], ys: number[] = [], px: number[] = [], py: number[] = [];
  const add = (x: number, y: number) => { const [ex, ey] = rayError(c, H, x, y); xs.push(ex); ys.push(ey); px.push(x); py.push(y); };
  add(0, 0);
  for (let i = 1; i <= rings; i++) {
    const r = i / rings, n = 6 * i;
    for (let j = 0; j < n; j++) { const t = (2 * Math.PI * j) / n + Math.PI / 2; add(r * Math.cos(t), r * Math.sin(t)); }
  }
  return { xs, ys, px, py };
}

const RULE = diskRule(8, 24); // exact for the polynomial integrands of primary aberrations

/** RMS spot radius (µm) about the centroid (exact disk quadrature), plus the centroid. */
export function rmsSpot(c: Coeffs, H: number) {
  let sx = 0, sy = 0, sxx = 0;
  for (let k = 0; k < RULE.w.length; k++) {
    const r = RULE.rho[k], t = RULE.theta[k], w = RULE.w[k];
    const [ex, ey] = rayError(c, H, r * Math.cos(t), r * Math.sin(t));
    sx += w * ex; sy += w * ey; sxx += w * (ex * ex + ey * ey);
  }
  return { rms: Math.sqrt(Math.max(0, sxx - sx * sx - sy * sy)), cx: sx, cy: sy };
}

/** RMS wavefront error (waves) over the pupil, piston removed. */
export function rmsWave(c: Coeffs, H: number) {
  let s = 0, s2 = 0;
  for (let k = 0; k < RULE.w.length; k++) {
    const r = RULE.rho[k], t = RULE.theta[k], w = RULE.w[k];
    const v = evalClassical(c, r * Math.cos(t), r * Math.sin(t), 0, H);
    s += w * v; s2 += w * v * v;
  }
  return Math.sqrt(Math.max(0, s2 - s * s));
}

/** Defocus coefficient (waves) for an observation-plane shift dz (µm), paraxial, in air: W020 = NA² dz / (2λ). */
export const w020FromDz = (dz: number) => (NA * NA * dz) / (2 * LAMBDA);
export const dzFromW020 = (w: number) => (2 * LAMBDA * w) / (NA * NA);

/**
 * The W020 that minimizes the RMS spot. ε is linear in W020, so RMS² is a quadratic in it: three evaluations
 * give the exact minimum. Returns the total W020 (the existing value plus the correction).
 */
export function bestFocusW020(c: Coeffs, H: number) {
  const base = c.W020 ?? 0;
  const f = (d: number) => rmsSpot({ ...c, W020: base + d }, H).rms ** 2;
  const a = f(-1), b = f(0), cc = f(1);
  const curv = (a + cc - 2 * b) / 2, slope = (cc - a) / 2;
  return curv > 0 ? base - slope / (2 * curv) : base;
}

/** Classic focus positions for pure spherical aberration W040, as W020 values (waves). */
export function sphericalFoci(w040: number) {
  return {
    paraxial: 0,
    minRmsWave: -w040,         // smallest RMS wavefront error (best Strehl for small aberrations)
    minRmsSpot: (-4 / 3) * w040, // smallest RMS spot
    leastCircle: -1.5 * w040,   // smallest enclosing circle ("circle of least confusion")
    marginal: -2 * w040,       // where the edge rays cross the axis
  };
}

/** Plot range: the smallest 1, 2, 2.5 or 5 × 10ⁿ that is ≥ v (the "maximum scale" of a design plot). */
export function niceScale(v: number) {
  const a = Math.max(Math.abs(v), 1e-9);
  const e = Math.pow(10, Math.floor(Math.log10(a)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= a * (1 - 1e-9)) return m * e;
  return 10 * e;
}

/* ------------------------------------------------------------------ PSF thumbnails */

/**
 * Diffraction PSF thumbnail for the same wavefront, on a grid of PSF_PX µm per pixel, rows ordered top
 * (+y) to bottom so that it can be drawn directly. Its orientation matches ε = −(λ/NA)∇W (tested).
 */
export const PSF_GN = 128, PSF_GR = 16;
export const PSF_PX = K * PSF_GR / PSF_GN; // µm per pixel; the Airy radius is 0.61·GN/GR ≈ 4.9 px
export function psfThumb(c: Coeffs, H: number, half = 26) {
  const W = (r: number, t: number) => -evalClassical(c, r * Math.cos(t), r * Math.sin(t), 0, H);
  const { psf, w, peak } = psfFromW(W, PSF_GN, PSF_GR, half);
  const out = new Float64Array(w * w);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) out[j * w + i] = psf[(w - 1 - j) * w + i];
  return { data: out, w, peak, px: PSF_PX };
}

/** Centroid (µm, +y up) of a thumbnail from psfThumb. */
export function thumbCentroid(t: { data: Float64Array; w: number; px: number }) {
  const h = (t.w - 1) / 2;
  let s = 0, sx = 0, sy = 0;
  for (let j = 0; j < t.w; j++) for (let i = 0; i < t.w; i++) { const v = t.data[j * t.w + i]; s += v; sx += v * (i - h); sy += v * (h - j); }
  return { x: (sx / s) * t.px, y: (sy / s) * t.px };
}

/* ------------------------------------------------------------------ the aberration gallery */

export type AbId = 'defocus' | 'distortion' | 'spherical' | 'coma' | 'astigmatism' | 'field-curvature' | 'mix';

export interface GalleryEntry { id: AbId; name: string; key: string; coeffs: Coeffs; H: number; tell: string; glossary: string }

export const GALLERY: GalleryEntry[] = [
  { id: 'defocus', name: 'Defocus', key: 'W020', coeffs: { W020: 0.5 }, H: 1, glossary: 'opd',
    tell: 'Straight sloped line through the origin, the same slope in T and S and at every field. Steeper = farther from focus.' },
  { id: 'distortion', name: 'Distortion (tilt)', key: 'W311', coeffs: { W311: 1 }, H: 1, glossary: 'distortion',
    tell: 'A flat line shifted off zero: every ray misses by the same amount. The image moves but is not blurred.' },
  { id: 'spherical', name: 'Spherical aberration', key: 'W040', coeffs: { W040: 0.5 }, H: 1, glossary: 'spherical-aberration',
    tell: 'S-shaped cubic, identical in T and S and at every field. Flat in the middle, steep at the edges.' },
  { id: 'coma', name: 'Coma', key: 'W131', coeffs: { W131: 0.5 }, H: 1, glossary: 'coma',
    tell: 'A U (parabola): both edges miss to the same side. Tangential 3× the sagittal εy; zero on axis, grows with field.' },
  { id: 'astigmatism', name: 'Astigmatism', key: 'W222', coeffs: { W222: 0.5 }, H: 1, glossary: 'astigmatism',
    tell: 'Straight lines with different slopes in T and S (here S is flat). Zero on axis, grows as H².' },
  { id: 'field-curvature', name: 'Field curvature', key: 'W220', coeffs: { W220: 0.5 }, H: 1, glossary: 'field-curvature',
    tell: 'Straight lines with equal slopes in T and S, like defocus, but zero on axis and growing as H².' },
  { id: 'mix', name: 'A real mix', key: 'mix', coeffs: { W040: 0.4, W131: 0.25, W222: 0.15, W020: -0.55 }, H: 1, glossary: 'seidel',
    tell: 'Add the pieces: S-curve (spherical) + U (coma) + tilt of the line (focus, astigmatism). Read each part separately.' },
];

/** Analytic primary fans (µm) for one coefficient, used to check the engine and in the text. */
export function analyticFan(key: string, w: number, H: number, rho: number): { T: number; S: number; Sy: number } {
  switch (key) {
    case 'W020': return { T: -2 * K * w * rho, S: -2 * K * w * rho, Sy: 0 };
    case 'W040': return { T: -4 * K * w * rho ** 3, S: -4 * K * w * rho ** 3, Sy: 0 };
    case 'W131': return { T: -3 * K * w * H * rho ** 2, S: 0, Sy: -K * w * H * rho ** 2 };
    case 'W222': return { T: -2 * K * w * H * H * rho, S: 0, Sy: 0 };
    case 'W220': return { T: -2 * K * w * H * H * rho, S: -2 * K * w * H * H * rho, Sy: 0 };
    case 'W311': return { T: -K * w * H ** 3, S: 0, Sy: -K * w * H ** 3 };
    case 'W111': return { T: -K * w * H, S: 0, Sy: -K * w * H };
    default: return { T: 0, S: 0, Sy: 0 };
  }
}

/* ------------------------------------------------------------------ a simple chromatic model */

export interface SpecLine { id: 'F' | 'd' | 'C'; lambda: number; color: string; name: string }
export const LINES: SpecLine[] = [
  { id: 'F', lambda: 0.4861, color: '#2f6fdb', name: 'F 486 nm' },
  { id: 'd', lambda: 0.5876, color: '#1a9e57', name: 'd 588 nm' },
  { id: 'C', lambda: 0.6563, color: '#d9362c', name: 'C 656 nm' },
];

/**
 * Relative power change of a glass lens with wavelength, from Cauchy's law n ≈ A + B/λ²:
 * t(λ) = (1/λ² − 1/λ_d²) / (1/λ_F² − 1/λ_C²). t(d) = 0 and t(F) − t(C) = 1.
 */
export function chromT(lambda: number) {
  const [F, d, C] = LINES.map((l) => l.lambda);
  return (1 / lambda ** 2 - 1 / d ** 2) / (1 / F ** 2 - 1 / C ** 2);
}

export interface DesignSpec {
  W040: number; W131: number; W222: number; W220: number; W020: number;
  axial: number;   // W020 difference F − C (waves): axial color
  lateral: number; // W111 difference F − C at full field (waves): lateral color
  sphero: number;  // W040 difference F − C (waves): spherochromatism
}

export const DESIGN_PRESETS: Record<'singlet' | 'doublet' | 'tuned', { label: string; spec: DesignSpec }> = {
  singlet: { label: 'Simple singlet', spec: { W040: 0.9, W131: 0.6, W222: 0.5, W220: 0.6, W020: -1.2, axial: 2.2, lateral: 0.6, sphero: 0 } },
  doublet: { label: 'Achromatic doublet', spec: { W040: 0.25, W131: 0.15, W222: 0.35, W220: 0.35, W020: -0.3, axial: 0.15, lateral: 0.1, sphero: 0.18 } },
  tuned: { label: 'Well-corrected lens', spec: { W040: 0.08, W131: 0.04, W222: 0.06, W220: -0.03, W020: -0.08, axial: 0.04, lateral: 0.03, sphero: 0.05 } },
};

/** Classical coefficients at one wavelength. */
export function designCoeffs(s: DesignSpec, lambda: number): Coeffs {
  const t = chromT(lambda);
  return { W040: s.W040 + s.sphero * t, W131: s.W131, W222: s.W222, W220: s.W220, W020: s.W020 + s.axial * t, W111: s.lateral * t };
}

/**
 * Tangential and sagittal fans at one field for every line, measured (as design programs do) from the
 * chief ray of the primary (d) wavelength.
 */
export function designFans(s: DesignSpec, H: number, n = 61) {
  const ref = fanT(designCoeffs(s, LINES[1].lambda), H, 0);
  return LINES.map((l) => {
    const c = designCoeffs(s, l.lambda);
    return { line: l, T: sampleFan((r) => fanT(c, H, r) - ref, n), S: sampleFan((r) => fanS(c, H, r), n) };
  });
}

/** Readouts of a design plot: axial color (µm, F − C edge error on axis), lateral color (µm, F − C chief ray at full field). */
export function colorReadouts(s: DesignSpec) {
  const cF = designCoeffs(s, LINES[0].lambda), cC = designCoeffs(s, LINES[2].lambda);
  return {
    axialEdge: fanT(cF, 0, 1) - fanT(cC, 0, 1),
    axialDz: dzFromW020(s.axial),
    lateral: fanT(cF, 1, 0) - fanT(cC, 1, 0),
  };
}

/* ------------------------------------------------------------------ quiz */

export const QUIZ_IDS = ['defocus', 'distortion', 'spherical', 'coma', 'astigmatism', 'field-curvature'] as const;
export type QuizId = typeof QUIZ_IDS[number];
const QUIZ_KEY: Record<QuizId, string> = { defocus: 'W020', distortion: 'W311', spherical: 'W040', coma: 'W131', astigmatism: 'W222', 'field-curvature': 'W220' };

export const QUIZ_WHY: Record<QuizId, string> = {
  defocus: 'Straight lines through the origin with the same slope in T and S, and the same on axis as at full field. Only a focus error does that.',
  distortion: 'Flat lines away from zero: every ray misses by the same amount, so the point is sharp but in the wrong place. It is zero on axis and only in the tangential (field) direction.',
  spherical: 'Odd cubic S-curves, the same in T and S and the same on axis as at full field: spherical aberration does not depend on the field.',
  coma: 'An even U-shaped tangential curve (both pupil edges miss to the same side), flat sagittal εx, and nothing on axis. The tangential U is 3× the sagittal εy.',
  astigmatism: 'Straight lines whose slopes differ between T and S (the sagittal one is flat here), and nothing on axis: the tangential and sagittal rays focus at different distances.',
  'field-curvature': 'Straight lines with equal slopes in T and S, like defocus, but flat on axis: the best focus moves with field height.',
};

export interface FanQuiz { id: QuizId; key: string; coeffs: Coeffs; options: QuizId[] }

/** One quiz round: a single primary aberration with random size and sign, plus four distinct options. */
export function makeFanQuiz(r: Rnd, avoid?: QuizId): FanQuiz {
  const pool = QUIZ_IDS.filter((q) => q !== avoid);
  const id = pick(pool, r);
  const key = QUIZ_KEY[id];
  const mag = uni(0.35, 0.8, r) * (r() < 0.5 ? -1 : 1) * (id === 'distortion' ? 1.6 : 1);
  const others = shuffle(QUIZ_IDS.filter((q) => q !== id), r).slice(0, 3);
  return { id, key, coeffs: { [key]: mag }, options: shuffle([id, ...others], r) };
}

/** Identify a single primary aberration from its fans alone (on axis and at full field). */
export function classifyFans(c: Coeffs): QuizId | 'none' {
  const T1 = cubicFit((r) => fanT(c, 1, r)), S1 = cubicFit((r) => fanS(c, 1, r)), T0 = cubicFit((r) => fanT(c, 0, r));
  const big = Math.max(...[T1.c0, T1.c1, T1.c2, T1.c3, S1.c1, S1.c3].map(Math.abs));
  if (big < 1e-9) return 'none';
  const tol = 1e-6 * big, z = (v: number) => Math.abs(v) < tol;
  if (!z(T1.c3)) return 'spherical';
  if (!z(T1.c2)) return 'coma';
  if (!z(T1.c0)) return 'distortion';
  if (!z(T1.c1 - S1.c1)) return 'astigmatism';
  return z(T0.c1 - T1.c1) ? 'defocus' : 'field-curvature';
}
