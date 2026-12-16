/**
 * Confocal pinhole physics. Scalar paraxial PSFs from a circular pupil with defocus; excitation and
 * emission at the same wavelength (Stokes shift ignored). For a pinhole of diameter p (in Airy units,
 * referred to the sample) the effective PSF is
 *   h_conf(r, z) = h_ill(r, z) · (h_det(·, z) ⊗ disk_p)(r),
 * and the signal from a thin uniform fluorescent layer at defocus z is the sum of h_conf over that plane,
 * which equals the energy of (h_ill ⊗ h_det) inside the pinhole: computed once per plane and reused for
 * every pinhole.
 */
import { fft2d } from '../../engine/fft';

export const CN = 128;
/** pupil radius in frequency samples */
const CR = 16;
/** Airy first-zero radius in pixels (0.61 λ/NA) */
export const AIRY_PX = (0.61 * CN) / CR;
/** one Airy unit (Airy disk diameter, 1.22 λ/NA) in pixels */
export const AU_PX = 2 * AIRY_PX;

/** Default optics for the numbers shown: water objective, green light. */
export const CONF_OPTICS = { na: 1.0, n: 1.333, lambdaUm: 0.52 };
/** pixel size in µm for given optics: 0.61λ/NA spans AIRY_PX pixels */
export const pixelUm = (o = CONF_OPTICS) => (0.61 * o.lambdaUm) / o.na / AIRY_PX;
/** Paraxial defocus coefficient (waves at the pupil edge) for an axial distance z (µm). */
export const defocusWaves = (zUm: number, o = CONF_OPTICS) => (zUm * o.na * o.na) / (2 * o.n * o.lambdaUm);

interface Plane { I: Float64Array; Hre: Float64Array; Him: Float64Array; C: Float64Array; dist: Float64Array }
const cache = new Map<number, Plane>();

/** Wrapped coordinate of index i on an n-grid (0 at index 0). */
const wrap = (i: number) => (i < CN / 2 ? i : i - CN);

function plane(w20: number): Plane {
  const key = Math.round(w20 * 1000) / 1000;
  const hit = cache.get(key);
  if (hit) return hit;
  const re = new Float64Array(CN * CN), im = new Float64Array(CN * CN);
  for (let y = -CR; y <= CR; y++) for (let x = -CR; x <= CR; x++) {
    const r2 = (x * x + y * y) / (CR * CR);
    if (r2 > 1) continue;
    const ph = 2 * Math.PI * key * r2, i = ((y + CN) % CN) * CN + ((x + CN) % CN);
    re[i] = Math.cos(ph); im[i] = Math.sin(ph);
  }
  fft2d(re, im, CN, -1);
  const I = new Float64Array(CN * CN);
  let s = 0;
  for (let i = 0; i < I.length; i++) { I[i] = re[i] * re[i] + im[i] * im[i]; s += I[i]; }
  for (let i = 0; i < I.length; i++) I[i] /= s;
  const Hre = Float64Array.from(I), Him = new Float64Array(CN * CN);
  fft2d(Hre, Him, CN, -1);
  // C = h ⊗ h (same PSF for excitation and detection), then its energy inside each radius
  const cr = new Float64Array(CN * CN), ci = new Float64Array(CN * CN);
  for (let i = 0; i < cr.length; i++) { cr[i] = Hre[i] * Hre[i] - Him[i] * Him[i]; ci[i] = 2 * Hre[i] * Him[i]; }
  fft2d(cr, ci, CN, 1);
  const C = new Float64Array(CN * CN), dist = new Float64Array(CN * CN);
  for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) { const k = y * CN + x; C[k] = cr[k] / (CN * CN); dist[k] = Math.hypot(wrap(x), wrap(y)); }
  const p = { I, Hre, Him, C, dist };
  cache.set(key, p);
  return p;
}

/**
 * Signal from a thin uniform fluorescent layer at defocus w20 (waves), for a pinhole of diameter
 * `pinholeAU` Airy units. Widefield (pinhole → ∞) gives 1 at every depth.
 */
export function layerSignal(w20: number, pinholeAU: number) {
  const { C, dist } = plane(w20);
  const rad = (pinholeAU * AU_PX) / 2;
  if (rad >= CN) return 1;
  // energy of h_ill ⊗ h_det inside the pinhole; soft pixel edge so the result varies smoothly with size
  let s = 0;
  for (let k = 0; k < C.length; k++) { const w = rad + 0.5 - dist[k]; if (w > 0) s += C[k] * Math.min(1, w); }
  if (rad < 0.5) s = C[0] * Math.PI * rad * rad;
  return Math.min(1, s);
}

/** Effective (confocal) PSF in one plane, unshifted layout. pinholeAU = Infinity gives widefield detection. */
function effectivePlane(w20: number, pinholeAU: number): Float64Array {
  const P = plane(w20);
  if (!isFinite(pinholeAU)) return P.I;
  const rad = (pinholeAU * AU_PX) / 2;
  const dr = new Float64Array(CN * CN), di = new Float64Array(CN * CN);
  // pinhole disk, softened over one pixel so small pinholes vary smoothly
  for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) dr[y * CN + x] = Math.max(0, Math.min(1, rad + 0.5 - Math.hypot(wrap(x), wrap(y))));
  if (rad < 0.5) dr[0] = Math.max(dr[0], Math.PI * rad * rad); // sub-pixel pinhole: area-weighted
  fft2d(dr, di, CN, -1);
  const r = new Float64Array(CN * CN), i = new Float64Array(CN * CN);
  for (let k = 0; k < r.length; k++) { r[k] = P.Hre[k] * dr[k] - P.Him[k] * di[k]; i[k] = P.Hre[k] * di[k] + P.Him[k] * dr[k]; }
  fft2d(r, i, CN, 1);
  const out = new Float64Array(CN * CN);
  for (let k = 0; k < out.length; k++) out[k] = P.I[k] * Math.max(0, r[k] / (CN * CN));
  return out;
}

/** Profile along x through the center of a plane, x from −half..half pixels (centered). */
function line(plane_: Float64Array, half: number) {
  const out = new Float64Array(2 * half + 1);
  for (let x = -half; x <= half; x++) out[x + half] = plane_[(x + CN) % CN];
  return out;
}

/** Full width at half maximum of a centered profile, in samples. */
export function fwhm(p: ArrayLike<number>) {
  const c = (p.length - 1) / 2, h = p[c] / 2;
  let k = c;
  while (k < p.length - 1 && p[k + 1] > h) k++;
  if (k >= p.length - 1) return NaN;
  const t = (p[k] - h) / (p[k] - p[k + 1]);
  return 2 * (k - c + t);
}

/** Lateral FWHM of the in-focus effective PSF, in pixels. */
export const lateralFWHM = (pinholeAU: number) => fwhm(line(effectivePlane(0, pinholeAU), 24));

/** Fraction of the in-focus emitted light that reaches the detector (1 for an open pinhole). */
export const inFocusSignal = (pinholeAU: number) => layerSignal(0, pinholeAU) / layerSignal(0, 1e3);

/** x–z section of the effective PSF: rows are depths zs (µm), columns x from −half..half pixels; each normalized to the in-focus peak. */
export function xzSection(pinholeAU: number, zs: number[], half = 40) {
  const w = 2 * half + 1, out = new Float64Array(zs.length * w);
  let peak = 0;
  zs.forEach((z, r) => { const l = line(effectivePlane(defocusWaves(z), pinholeAU), half); l.forEach((v, c) => { out[r * w + c] = v; peak = Math.max(peak, v); }); });
  for (let k = 0; k < out.length; k++) out[k] /= peak;
  return { data: out, nx: w, ny: zs.length };
}

/** Thickness of the optical section (FWHM of the thin-layer response), µm; NaN when wider than ±zMax. */
export function sectionFWHM(pinholeAU: number, zMax = 4, steps = 80) {
  const s0 = layerSignal(0, pinholeAU);
  for (let k = 1; k <= steps; k++) {
    const z = (k / steps) * zMax, s = layerSignal(defocusWaves(z), pinholeAU);
    if (s < s0 / 2) {
      const zp = ((k - 1) / steps) * zMax, sp = layerSignal(defocusWaves(zp), pinholeAU);
      return 2 * (zp + ((sp - s0 / 2) / (sp - s)) * (z - zp));
    }
  }
  return NaN;
}
