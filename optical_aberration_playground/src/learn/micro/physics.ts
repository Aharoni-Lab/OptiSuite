/**
 * Microscopy relations used by the microscopy chapter. Plain functions so they can be tested.
 * Lengths in µm unless named otherwise; wavelengths in nm where named `nm`.
 */

export const MEDIA = { air: 1.0, water: 1.333, glycerol: 1.47, oil: 1.518 } as const;
export type Medium = keyof typeof MEDIA;

/** Half-angle of the collected cone, radians. */
export const halfAngle = (na: number, n: number) => Math.asin(Math.min(1, na / n));

/** Fraction of an isotropic emitter's light inside the cone: the solid angle 2π(1 − cos α) over 4π. */
export const collectionFraction = (na: number, n: number) => (1 - Math.cos(halfAngle(na, n))) / 2;

/** Relative epi-fluorescence image brightness: excitation intensity ∝ NA²/M², collection ∝ NA². */
export const epiBrightness = (na: number, mag: number) => na ** 4 / mag ** 2;

/** Lateral (Rayleigh) and axial (paraxial widefield) resolution, µm. */
export const lateralRes = (lambdaNm: number, na: number) => (0.61 * lambdaNm) / 1000 / na;
export const axialRes = (lambdaNm: number, na: number, n: number) => (2 * n * lambdaNm) / 1000 / na ** 2;

/** Largest pixel at the sample that still samples the incoherent cutoff 2NA/λ (Nyquist), µm. */
export const nyquistPixel = (lambdaNm: number, na: number) => lambdaNm / 1000 / (4 * na);

/** Objective parameters derived from its markings and the tube-lens focal length (mm). */
export function objective(mag: number, na: number, n: number, tubeLensMm: number, fieldNumberMm: number) {
  const f = tubeLensMm / mag; // objective focal length, mm
  return {
    focalMm: f,
    backApertureMm: 2 * na * f, // diameter of the beam at the back focal plane (Abbe sine condition)
    fovMm: fieldNumberMm / mag,
    halfAngleDeg: (halfAngle(na, n) * 180) / Math.PI,
    collection: collectionFraction(na, n),
  };
}

/* ───── photons and lasers ───── */
const H = 6.62607015e-34, C = 299792458, EV = 1.602176634e-19;
/** Photon energy in eV for a wavelength in nm. */
export const photonEv = (nm: number) => (H * C) / (nm * 1e-9) / EV;

/** Pulsed-laser numbers: peak power and the two-photon signal gain over a CW laser of equal average power. */
export function pulseTrain(avgPowerW: number, repRateHz: number, pulseWidthS: number) {
  const duty = repRateHz * pulseWidthS;
  return { duty, peakPowerW: avgPowerW / duty, twoPhotonGain: 1 / duty };
}

/** Fraction of unscattered (ballistic) light after depth z for a scattering length ls (Beer–Lambert). */
export const ballistic = (z: number, ls: number) => Math.exp(-z / ls);

/* ───── FRET ───── */
/** Förster transfer efficiency at donor–acceptor distance r for Förster radius R0. */
export const fretEfficiency = (r: number, r0: number) => 1 / (1 + (r / r0) ** 6);

/* ───── optical sectioning: signal from a thin fluorescent layer at defocus z (µm) ───── */
export type Modality = 'widefield' | 'confocal' | 'twophoton' | 'lightsheet' | 'tirf';
/**
 * Relative signal from a thin uniform fluorescent plane at distance z from focus (z = height above the
 * coverslip for TIRF). Widefield: constant (no sectioning). Two-photon: ∫I² dA ∝ 1/w(z)² ∝ 1/(1 + (z/zR)²).
 * Confocal: approximated by the same Lorentzian (the exact thin-plane response also falls as 1/z²).
 * Light sheet: Gaussian sheet profile. TIRF: evanescent decay exp(−z/d) above the coverslip.
 */
export function layerSignal(mode: Modality, z: number, p: { zR: number; sheet: number; tirfDepth: number }): number {
  switch (mode) {
    case 'widefield': return 1;
    case 'confocal':
    case 'twophoton': return 1 / (1 + (z / p.zR) ** 2);
    case 'lightsheet': return Math.exp(-2 * (z / p.sheet) ** 2);
    case 'tirf': return z < 0 ? 0 : Math.exp(-z / p.tirfDepth);
  }
}

/* ───── super-resolution ───── */
/** STED effective resolution (FWHM) for depletion intensity I in units of the saturation intensity. */
export const stedResolution = (lambdaNm: number, na: number, iOverIs: number) => lambdaNm / (2 * na * Math.sqrt(1 + iOverIs));
/** Localization precision of a single molecule: σ_PSF/√N (shot-noise limit, no background). */
export const localizationPrecision = (sigmaPsf: number, photons: number) => sigmaPsf / Math.sqrt(photons);
/** Gaussian σ of the widefield PSF, ≈ 0.21 λ/NA. */
export const psfSigma = (lambdaNm: number, na: number) => (0.21 * lambdaNm) / na;

/* ───── detectors ───── */
export interface Detector {
  id: string; name: string; kind: 'point' | 'camera';
  qe: number;          // quantum (or photon-detection) efficiency
  readNoise: number;   // e⁻ rms per readout, referred to the input
  excess: number;      // excess-noise factor F of the gain process (1 = none)
  dark: number;        // dark signal per pixel per measurement, e⁻ (or counts)
  note: string;
}
/** Typical values, for illustration: real devices vary by model and settings. */
export const DETECTORS: Detector[] = [
  { id: 'pmt', name: 'PMT (GaAsP)', kind: 'point', qe: 0.4, readNoise: 0, excess: 1.3, dark: 0.01, note: 'One very sensitive pixel with ×10⁶ gain; the beam is scanned to build the image (confocal, two-photon).' },
  { id: 'scmos', name: 'sCMOS camera', kind: 'camera', qe: 0.8, readNoise: 1.5, excess: 1, dark: 0.05, note: 'Millions of pixels read in parallel with ~1–2 e⁻ read noise; fast and wide-field.' },
  { id: 'emccd', name: 'EMCCD camera', kind: 'camera', qe: 0.95, readNoise: 0.2, excess: Math.SQRT2, dark: 0.01, note: 'On-chip electron multiplication hides the read noise, but the random gain adds noise (F ≈ √2).' },
  { id: 'spad', name: 'SPAD array', kind: 'camera', qe: 0.35, readNoise: 0, excess: 1, dark: 0.02, note: 'Each pixel is a single-photon avalanche diode: digital counts with no read noise and ~50 ps timing, but lower fill factor and fewer pixels.' },
  { id: 'cmos', name: 'Miniscope CMOS', kind: 'camera', qe: 0.6, readNoise: 3, excess: 1, dark: 0.2, note: 'A small, light, low-power consumer-grade sensor: good enough for bright one-photon calcium imaging.' },
];

/** Signal-to-noise ratio for N photons reaching the pixel. */
export function snr(d: Detector, photons: number) {
  const s = d.qe * photons;
  return s / Math.sqrt(d.excess ** 2 * (s + d.dark) + d.readNoise ** 2);
}

/* ───── miniscope design ───── */
/** Field of view, pixel at the sample and the effective resolution (optics or pixels, whichever is worse). */
export function miniscopeDesign(o: { sensorPx: number; pixelUm: number; mag: number; na: number; lambdaNm: number }) {
  const samplePx = o.pixelUm / o.mag;
  const optical = lateralRes(o.lambdaNm, o.na);
  return { fovMm: (o.sensorPx * samplePx) / 1000, samplePx, optical, effective: Math.max(optical, 2 * samplePx), nyquistOk: samplePx <= nyquistPixel(o.lambdaNm, o.na) };
}

/* ───── random numbers for simulations ───── */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function gauss(r: () => number) { const u = Math.max(1e-12, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export function poisson(r: () => number, mean: number) {
  if (mean <= 0) return 0;
  if (mean > 40) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gauss(r)));
  const L = Math.exp(-mean); let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L);
  return k - 1;
}
/** Gamma-distributed electron-multiplication output for n input electrons (mean gain g): shape n, scale g. */
export function emGain(r: () => number, n: number, g: number) {
  let s = 0;
  for (let i = 0; i < n; i++) s += -Math.log(Math.max(1e-12, r())); // sum of n exponentials
  return s * g;
}

/* ───── GRIN lens (paraxial parabolic profile) ───── */
/** Index of a parabolic GRIN rod at radius r (mm): n(r) = n0 (1 − g² r² / 2). */
export const grinIndex = (r: number, n0: number, g: number) => n0 * (1 - (g * g * r * r) / 2);
/** Paraxial meridional ray inside the rod: height r(z) and slope r′(z) for entry height r0 and internal slope u0. */
export function grinRay(z: number, r0: number, u0: number, g: number) {
  return { r: r0 * Math.cos(g * z) + (u0 / g) * Math.sin(g * z), slope: -r0 * g * Math.sin(g * z) + u0 * Math.cos(g * z) };
}
/** Pitch: the length over which a ray completes one full sinusoid. */
export const grinPitch = (g: number) => (2 * Math.PI) / g;
/** Numerical aperture of a GRIN rod of radius a: √(n0² − n(a)²). */
export const grinNA = (n0: number, g: number, a: number) => Math.sqrt(Math.max(0, n0 * n0 - grinIndex(a, n0, g) ** 2));

/* ───── light collection: small-angle form and the brightness budget ───── */
/** Small-angle approximation of the collected fraction: Ω/4π ≈ NA²/(4n²). */
export const collectionSmallAngle = (na: number, n = 1) => (na * na) / (4 * n * n);
/** Factors of epi-fluorescence image brightness: excitation irradiance ∝ NA², collection ∝ NA², spread over M². */
export function brightnessBudget(na: number, mag: number) {
  return { excitation: na * na, collection: na * na, spread: 1 / (mag * mag), total: na ** 4 / (mag * mag) };
}

/* ───── sampling ───── */
/** Intensity of two incoherent Gaussian-approximated PSFs separated by d (all in nm). */
export function twoPointImage(x: number, d: number, sigma: number) {
  return Math.exp(-((x - d / 2) ** 2) / (2 * sigma * sigma)) + Math.exp(-((x + d / 2) ** 2) / (2 * sigma * sigma));
}
/** Pixel values: the image integrated over pixels of width p, with the grid shifted by `phase` (0..1 of a pixel). */
export function samplePixels(f: (x: number) => number, x0: number, x1: number, p: number, phase = 0) {
  const out: { c: number; v: number }[] = [];
  const start = Math.floor((x0 - phase * p) / p) * p + phase * p;
  for (let a = start; a < x1; a += p) {
    let s = 0; const m = 12;
    for (let k = 0; k < m; k++) s += f(a + ((k + 0.5) / m) * p);
    out.push({ c: a + p / 2, v: s / m });
  }
  return out;
}
/** True when the sampled profile shows a dip between two maxima (the points look like two). */
export function showsDip(vals: number[]) {
  let i = vals.indexOf(Math.max(...vals));
  // search both sides for another local max separated by a lower value
  for (let j = 0; j < vals.length; j++) {
    if (Math.abs(j - i) < 2) continue;
    const isMax = (j === 0 || vals[j] >= vals[j - 1]) && (j === vals.length - 1 || vals[j] >= vals[j + 1]);
    if (!isMax || vals[j] < 0.5 * vals[i]) continue;
    const lo = Math.min(i, j), hi = Math.max(i, j);
    const minBetween = Math.min(...vals.slice(lo + 1, hi));
    if (minBetween < 0.95 * Math.min(vals[i], vals[j])) return true;
  }
  return false;
}
/** Apparent frequency (cycles per pixel, 0..0.5) of a pattern with f cycles per pixel after sampling. */
export const aliasFrequency = (f: number) => Math.abs(f - Math.round(f));
