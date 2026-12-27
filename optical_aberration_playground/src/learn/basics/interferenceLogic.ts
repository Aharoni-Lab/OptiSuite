/** Two-beam interference, coherence, thin films and coherent versus incoherent imaging. Lengths in µm. */
import { besselJ1 } from '../../engine/fourier';

const sinc = (x: number) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

/** Intensity of two waves with intensities I1, I2, phase difference phi and degree of coherence g. */
export const twoWaves = (I1: number, I2: number, phi: number, g = 1) => I1 + I2 + 2 * g * Math.sqrt(I1 * I2) * Math.cos(phi);
export const visibility = (I1: number, I2: number, g = 1) => (2 * g * Math.sqrt(I1 * I2)) / (I1 + I2);

/** Coherence length λ²/Δλ. */
export const coherenceLength = (lam: number, dlam: number) => (lam * lam) / dlam;
/** Temporal coherence |γ| of a Gaussian spectrum with full width dlam (FWHM) at path difference opd. */
export function gammaTemporal(opd: number, lam: number, dlam: number) {
  const dk = dlam / (lam * lam); // FWHM in wavenumber
  return Math.exp(-((Math.PI * dk * opd) ** 2) / (4 * Math.LN2));
}

/** Michelson detector signal (0..1) for a mirror displacement d: the light travels the arm twice. */
export const michelson = (d: number, lam: number, dlam: number) => 0.5 * (1 + gammaTemporal(2 * d, lam, dlam) * Math.cos((4 * Math.PI * d) / lam));

export interface DoubleSlit { sep: number; lam: number; dlam: number; src: number }
/**
 * Double-slit pattern against sin θ. sep: slit separation (µm); src: angular size of the source seen from
 * the slits (radians). A wide source washes out every fringe alike; a wide spectrum only the outer ones.
 */
export function doubleSlit(sinT: number, p: DoubleSlit) {
  const spatial = sinc((p.src * p.sep) / p.lam);
  return 0.5 * (1 + spatial * gammaTemporal(p.sep * sinT, p.lam, p.dlam) * Math.cos((2 * Math.PI * p.sep * sinT) / p.lam));
}

/** Power reflectance at normal incidence of one film (index nf, thickness d) on a substrate ns, in air. */
export function filmReflectance(lam: number, nf: number, d: number, ns: number) {
  const r1 = (1 - nf) / (1 + nf), r2 = (nf - ns) / (nf + ns), c = Math.cos((4 * Math.PI * nf * d) / lam);
  return (r1 * r1 + r2 * r2 + 2 * r1 * r2 * c) / (1 + r1 * r1 * r2 * r2 + 2 * r1 * r2 * c);
}

/** Rough RGB (0..1) of light with the spectrum R(λ) under white light, using three Gaussian eye responses. */
export function filmColor(R: (um: number) => number): [number, number, number] {
  const bands = [[0.61, 0.035], [0.545, 0.035], [0.45, 0.025]];
  return bands.map(([c, w]) => { let a = 0, b = 0; for (let l = 0.4; l <= 0.7; l += 0.005) { const g = Math.exp(-0.5 * ((l - c) / w) ** 2); a += g * R(l); b += g; } return a / b; }) as [number, number, number];
}

/** Airy field amplitude (not intensity), x in units of λ/NA. */
export const airyField = (x: number) => { const v = 2 * Math.PI * x; return Math.abs(v) < 1e-6 ? 1 : (2 * besselJ1(v)) / v; };
/** Image of two points a distance `sep` (λ/NA) apart: added as intensities, or as fields with phase phi. */
export function twoPoints(x: number, sep: number, mode: 'incoherent' | 'coherent', phi = 0) {
  const a = airyField(x - sep / 2), b = airyField(x + sep / 2);
  return mode === 'incoherent' ? a * a + b * b : a * a + b * b + 2 * a * b * Math.cos(phi);
}

/** Broadband spectrum helper used in tests: interferogram by summing wavelengths directly. */
export function michelsonSum(d: number, lam: number, dlam: number, n = 401) {
  const s = dlam / (2 * Math.sqrt(2 * Math.LN2)), k0 = 1 / lam, sk = s / (lam * lam);
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const u = -4 + (8 * i) / (n - 1), k = k0 + u * sk, w = Math.exp(-0.5 * u * u); a += w * (1 + Math.cos(4 * Math.PI * k * d)); b += w; }
  return a / b / 2;
}
