/**
 * Two-photon excitation with a mode-locked laser: what pulse width, repetition rate, average power,
 * dispersion and pixel dwell time do to the signal, the image and the sample.
 *
 * Excitation probability per pulse per molecule (Xu & Webb; Denk et al. 1990), for a diffraction-limited
 * focus and a Gaussian pulse of FWHM τ at the sample:
 *   p = δ P̄² / (τ f²) · (π NA² / (h c λ))²
 * (the dimensionless pulse-shape factor ≈ 0.66 is left out, as in the original estimate). A molecule can
 * be excited at most once per pulse, so the excited fraction per pulse is 1 − e^(−p) (saturation), and
 * if the pulse period is not much longer than the fluorescence lifetime, molecules still excited from the
 * previous pulse cannot be excited again.
 */

const H = 6.62607015e-34, C = 2.99792458e8;
export const GM = 1e-58; // Göppert-Mayer: 1e-50 cm⁴ s = 1e-58 m⁴ s

export interface TPParams {
  powerMw: number;      // average power at the sample surface
  repMHz: number;       // repetition rate
  tauFs: number;        // pulse FWHM at the laser
  gddFs2: number;       // group-delay dispersion of the microscope (objective, scan lens, ...)
  precomp: boolean;     // prism/chirped-mirror pre-compensation of the GDD
  dwellUs: number;      // pixel dwell time
  depthUm: number;      // imaging depth in tissue
}

export const TP = {
  lambdaNm: 920,        // GCaMP excitation
  na: 0.8,              // water-dipping objective (effective NA, underfilled)
  deltaGM: 50,          // two-photon action cross-section (GCaMP-like, illustrative)
  lifetimeNs: 2.6,      // fluorescence lifetime
  lsUm: 180,            // scattering length at 920 nm in cortex
  molecules: 200,       // fluorophores in the focal volume (bright cell)
  quantumYield: 0.6,
  collection: 0.03,     // collected and detected fraction of emitted photons
  background: 0.4,      // detected background photons per pixel per µs (dark + out of focus)
};

/** Gaussian pulse broadening by group-delay dispersion: τ_out = τ √(1 + (4 ln2 · GDD / τ²)²). */
export function broadenedFs(tauFs: number, gddFs2: number) {
  const k = (4 * Math.LN2 * gddFs2) / (tauFs * tauFs);
  return tauFs * Math.sqrt(1 + k * k);
}

/** Transform-limited bandwidth (FWHM, nm) of a Gaussian pulse: Δν τ = 0.441. */
export function bandwidthNm(tauFs: number, lambdaNm = TP.lambdaNm) {
  const dnu = 0.441 / (tauFs * 1e-15);
  return (dnu * (lambdaNm * 1e-9) ** 2 / C) * 1e9;
}

/** Excitation probability per pulse per molecule (unsaturated), from focal average power. */
export function pPerPulse(focalPowerW: number, repHz: number, tauS: number, na = TP.na, lambdaNm = TP.lambdaNm, deltaGM = TP.deltaGM) {
  const k = (Math.PI * na * na) / (H * C * lambdaNm * 1e-9);
  return ((focalPowerW * focalPowerW * deltaGM * GM) / (tauS * repHz * repHz)) * k * k;
}

/**
 * Steady state over the pulse train: q = 1 − e^(−p) of the ground-state molecules is excited by each pulse;
 * a fraction d = e^(−T/τ_fl) is still excited when the next pulse arrives. Returns the fraction excited right
 * after a pulse and the photons emitted per molecule per pulse.
 */
export function steadyState(p: number, periodNs: number, lifetimeNs = TP.lifetimeNs) {
  const q = 1 - Math.exp(-p), d = Math.exp(-periodNs / lifetimeNs);
  const excited = q / (1 - d + d * q);
  return { q, d, excited, emittedPerPulse: excited * (1 - d) };
}

export function simulate(s: TPParams) {
  const repHz = s.repMHz * 1e6, periodNs = 1000 / s.repMHz;
  const tauSample = s.precomp ? s.tauFs : broadenedFs(s.tauFs, s.gddFs2);
  const focalW = (s.powerMw / 1000) * Math.exp(-s.depthUm / TP.lsUm);
  const pulseEnergyJ = focalW / repHz;
  const peakW = pulseEnergyJ / (1.064 * tauSample * 1e-15); // Gaussian: P_pk = 0.94 E/τ
  const w0 = (0.41 * TP.lambdaNm * 1e-9) / TP.na; // 1/e² radius of the focus
  const peakIntensity = peakW / (Math.PI * w0 * w0 / 2); // W/m² at the center
  const p = pPerPulse(focalW, repHz, tauSample * 1e-15);
  const ss = steadyState(p, periodNs);
  const pulsesPerPixel = repHz * s.dwellUs * 1e-6;
  const signal = TP.molecules * TP.quantumYield * TP.collection * pulsesPerPixel * ss.emittedPerPulse; // detected photons/pixel
  const bg = TP.background * s.dwellUs;
  // relative to the reference: 80 MHz, 100 fs, 10 mW at the focus
  const ref = { P: 0.01, f: 80e6, tau: 100e-15 };
  const heating = focalW / ref.P; // linear absorption by water: ∝ average power
  const damage = Math.pow(focalW / ref.P, 2.5) / Math.pow((repHz * tauSample * 1e-15) / (ref.f * ref.tau), 1.5); // Hopt & Neher 2001: ∝ P̄^2.5/(fτ)^1.5
  return {
    periodNs, tauSample, focalW, pulseEnergyJ, peakW, peakIntensity, p, ...ss, pulsesPerPixel, signal, bg,
    snr: signal / Math.sqrt(signal + bg), heating, damage, bandwidth: bandwidthNm(s.tauFs),
    unsatSignal: TP.molecules * TP.quantumYield * TP.collection * pulsesPerPixel * p, // what P² scaling alone would give
  };
}

/** A field of GCaMP-like neurons: bright cytosol ring, dark nucleus, neuropil haze. Values 0…1. */
export function neuronField(n = 64, seed = 7) {
  let st = seed;
  const r = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cells = Array.from({ length: 9 }, () => ({ x: 6 + r() * (n - 12), y: 6 + r() * (n - 12), rad: 4 + r() * 2.5, b: 0.6 + r() * 0.4 }));
  const out = new Float64Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0.12 + 0.05 * Math.sin(x * 0.7 + y * 0.3) * Math.sin(y * 0.5 - x * 0.2);
    for (const c of cells) {
      const d = Math.hypot(x - c.x, y - c.y) / c.rad;
      if (d < 1.15) v = Math.max(v, c.b * (d < 0.55 ? 0.25 : Math.exp(-(((d - 0.85) / 0.22) ** 2))));
    }
    out[y * n + x] = v;
  }
  return out;
}

/** Poisson sample (Knuth for small means, normal approximation above 40). */
export function poissonSample(mean: number, r: () => number) {
  if (mean <= 0) return 0;
  if (mean > 40) { const u = Math.max(1e-12, r()), v = r(); return Math.max(0, Math.round(mean + Math.sqrt(mean) * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v))); }
  const L = Math.exp(-mean); let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L);
  return k - 1;
}
