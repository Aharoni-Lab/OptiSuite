/** Gaussian beams, focusing a truncated beam, étendue and radiometry. */
import { besselJ1 } from '../../engine/fourier';

/** Rayleigh range (same length unit as w0 and lam). */
export const rayleighRange = (w0: number, lam: number, M2 = 1) => (Math.PI * w0 * w0) / (lam * M2);
export const beamRadius = (w0: number, z: number, lam: number, M2 = 1) => w0 * Math.hypot(1, z / rayleighRange(w0, lam, M2));
/** Radius of curvature of the wavefront (Infinity at the waist). */
export const wavefrontRadius = (w0: number, z: number, lam: number, M2 = 1) => (Math.abs(z) < 1e-12 ? Infinity : z * (1 + (rayleighRange(w0, lam, M2) / z) ** 2));
/** Far-field half-angle at 1/e², radians. */
export const divergence = (w0: number, lam: number, M2 = 1) => (M2 * lam) / (Math.PI * w0);
/** Full width at half maximum of a Gaussian beam with 1/e² radius w. */
export const fwhm = (w: number) => w * Math.sqrt(2 * Math.LN2);
/** Fraction of the power inside radius r. */
export const powerInside = (r: number, w: number) => 1 - Math.exp(-2 * (r / w) ** 2);
/** Focused waist of a collimated beam of 1/e² radius w at a lens of focal length f. */
export const focusedWaist = (w: number, f: number, lam: number, M2 = 1) => (M2 * lam * f) / (Math.PI * w);

function j0(x: number) { // J0 by its integral: accurate enough for plotting and widths
  let s = 0; const n = 64;
  for (let i = 0; i < n; i++) s += Math.cos(x * Math.sin((Math.PI * (i + 0.5)) / n));
  return s / n;
}
/**
 * Focal-plane intensity of a Gaussian beam cut by a round aperture. fill = w / aperture radius; r in λ/NA.
 * Per unit of beam power before the aperture, so spots with different fill can be compared directly.
 */
export function truncatedSpot(r: number, fill: number) {
  let a = 0; const n = 120, v = 2 * Math.PI * r;
  for (let i = 0; i < n; i++) { const p = (i + 0.5) / n; a += Math.exp(-((p / fill) ** 2)) * j0(v * p) * p; }
  a *= 2 / n;
  return (2 / (fill * fill)) * a * a;
}
/** Half-maximum full width of the truncated spot, in λ/NA. */
export function spotFwhm(fill: number) {
  const half = truncatedSpot(0, fill) / 2;
  let lo = 0, hi = 3;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (truncatedSpot(m, fill) > half) lo = m; else hi = m; }
  return lo + hi;
}
/** Share of the beam that passes the aperture. */
export const transmitted = (fill: number) => 1 - Math.exp(-2 / (fill * fill));

/** Étendue of a flat round source: area × π sin²(half-angle) (mm² sr) in air. */
export const etendue = (diam: number, halfDeg: number, n = 1) => ((Math.PI * diam * diam) / 4) * Math.PI * (n * Math.sin((halfDeg * Math.PI) / 180)) ** 2;
/** Best coupling from a source into an acceptor: the étendue ratio, at most 1. */
export const coupling = (gSource: number, gAccept: number) => Math.min(1, gAccept / gSource);
/** Irradiance (W/m²) from a small source of radiant intensity I (W/sr) at distance r (m). */
export const irradiance = (I: number, r: number) => I / (r * r);
export const airyIntensity = (r: number) => { const v = 2 * Math.PI * r; return Math.abs(v) < 1e-6 ? 1 : ((2 * besselJ1(v)) / v) ** 2; };
