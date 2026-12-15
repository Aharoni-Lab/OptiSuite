/**
 * Scalar Fourier optics: complex pupil → PSF (FFT and MFT), OTF/MTF, through-focus, axial sections.
 * Kernel: E(x⃗) = Σ P(ρ⃗) exp(+i2π (NA/λ) ρ⃗·x⃗)  (see docs/CONVENTIONS.md §2).
 * Image-plane lengths in µm, spatial frequency in cycles/µm.
 */
import { fft2d, fftshift, mft } from './fft';
import type { PupilGrid } from './wavefront';

export interface ComplexPupil { n: number; coords: Float64Array; re: Float64Array; im: Float64Array; energy: number; sumAmp: number }

export function complexPupil(g: PupilGrid, lambda: number): ComplexPupil {
  const N = g.n * g.n;
  const re = new Float64Array(N), im = new Float64Array(N);
  let energy = 0, sumAmp = 0;
  const k = (2 * Math.PI) / lambda;
  for (let i = 0; i < N; i++) {
    const a = g.amp[i];
    if (a <= 0) continue;
    const ph = k * g.opd[i];
    re[i] = a * Math.cos(ph); im[i] = a * Math.sin(ph);
    energy += a * a; sumAmp += a;
  }
  return { n: g.n, coords: g.coords, re, im, energy, sumAmp };
}

export interface PsfResult {
  m: number;          // grid size
  dx: number;         // µm per sample
  psf: Float64Array;  // unit energy: Σ psf·dx² = 1 (µm⁻²); center at (m/2, m/2)
  peakIdeal: number;  // peak value of the W = 0 PSF with the same amplitude (same normalization)
}

/** PSF by zero-padded FFT. Padding factor pad = M/N. dx = λ/(2·NA·pad). */
export function psfFFT(p: ComplexPupil, lambda: number, na: number, pad: number): PsfResult {
  const n = p.n, M = n * pad;
  const re = new Float64Array(M * M), im = new Float64Array(M * M);
  const off = (M - n) / 2;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    re[(i + off) * M + j + off] = p.re[i * n + j];
    im[(i + off) * M + j + off] = p.im[i * n + j];
  }
  // move the pupil center to index 0 so the PSF has no extra phase ramp issues
  ifftshiftComplex(re, im, M);
  fft2d(re, im, M, 1);
  const psf = new Float64Array(M * M);
  for (let i = 0; i < M * M; i++) psf[i] = re[i] * re[i] + im[i] * im[i];
  fftshift(psf, M);
  const du = 2 / n;
  const dx = lambda / (na * du * M);
  const norm = 1 / (M * M * p.energy * dx * dx);
  for (let i = 0; i < M * M; i++) psf[i] *= norm;
  const peakIdeal = p.sumAmp * p.sumAmp * norm * 1; // |Σ A|² with the same normalization
  return { m: M, dx, psf, peakIdeal };
}

function ifftshiftComplex(re: Float64Array, im: Float64Array, n: number) {
  fftshift(re, n); fftshift(im, n);
}

/**
 * PSF on an arbitrary grid (nOut×nOut, spacing dx µm, center cx, cy) by matrix Fourier transform.
 * Same normalization as psfFFT (unit energy density in µm⁻²).
 */
export function psfMFT(p: ComplexPupil, lambda: number, na: number, nOut: number, dx: number, cx = 0, cy = 0): Float64Array {
  const { re, im } = mft(p.re, p.im, p.n, p.coords, na / lambda, nOut, dx, cx, cy);
  const out = new Float64Array(nOut * nOut);
  const du = 2 / p.n;
  // continuous normalization: ∫|E|² dx² = Σ|P|² · (λ/(NA du))² (Parseval) → scale so ∫PSF = 1
  const norm = (na * du / lambda) ** 2 / p.energy;
  for (let i = 0; i < out.length; i++) out[i] = (re[i] * re[i] + im[i] * im[i]) * norm;
  return out;
}

export function idealPeak(p: ComplexPupil, lambda: number, na: number): number {
  const du = 2 / p.n;
  return p.sumAmp * p.sumAmp * (na * du / lambda) ** 2 / p.energy;
}

/** Locate the PSF maximum: coarse on the FFT grid then refined with a fine MFT. Returns peak value and position (µm). */
export function refinePeak(p: ComplexPupil, coarse: PsfResult, lambda: number, na: number) {
  const { m, dx, psf } = coarse;
  let best = 0, bi = 0;
  for (let i = 0; i < psf.length; i++) if (psf[i] > best) { best = psf[i]; bi = i; }
  let cx = ((bi % m) - m / 2) * dx, cy = (Math.floor(bi / m) - m / 2) * dx;
  let step = dx;
  let peak = best;
  for (let it = 0; it < 3; it++) {
    const nOut = 9;
    const fine = step / 4;
    const loc = psfMFT(p, lambda, na, nOut, fine, cx, cy);
    let lb = 0, li = 0;
    for (let i = 0; i < loc.length; i++) if (loc[i] > lb) { lb = loc[i]; li = i; }
    cx += ((li % nOut) - (nOut - 1) / 2) * fine;
    cy += (Math.floor(li / nOut) - (nOut - 1) / 2) * fine;
    peak = Math.max(peak, lb);
    step = fine;
  }
  return { peak, x: cx, y: cy };
}

export interface OtfResult {
  m: number;
  df: number;          // cycles/µm per sample
  mtf: Float64Array;   // |OTF|, centered, normalized to 1 at 0
  otfRe: Float64Array; otfIm: Float64Array;
  cutoff: number;
}

/** OTF = FFT of the PSF, normalized at zero frequency. Requires pad ≥ 2 for alias-free OTF. */
export function otfFromPsf(r: PsfResult, lambda: number, na: number): OtfResult {
  const M = r.m;
  const re = Float64Array.from(r.psf), im = new Float64Array(M * M);
  fftshift(re, M); // center → index 0
  fft2d(re, im, M, -1);
  fftshift(re, M); fftshift(im, M);
  const c = (M / 2) * M + M / 2;
  const z = re[c];
  const mtf = new Float64Array(M * M);
  for (let i = 0; i < M * M; i++) { re[i] /= z; im[i] /= z; mtf[i] = Math.hypot(re[i], im[i]); }
  return { m: M, df: 1 / (M * r.dx), mtf, otfRe: re, otfIm: im, cutoff: (2 * na) / lambda };
}

/** Bilinear sample of a centered M×M array at fractional index offsets (u, v) from the center. */
export function sampleCentered(a: Float64Array, M: number, u: number, v: number): number {
  const x = u + M / 2, y = v + M / 2;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= M || y0 + 1 >= M) return 0;
  const fx = x - x0, fy = y - y0;
  return a[y0 * M + x0] * (1 - fx) * (1 - fy) + a[y0 * M + x0 + 1] * fx * (1 - fy) +
    a[(y0 + 1) * M + x0] * (1 - fx) * fy + a[(y0 + 1) * M + x0 + 1] * fx * fy;
}

/** MTF cut along direction angle (rad), from 0 to cutoff, nPts samples. */
export function mtfCut(o: OtfResult, angle: number, nPts = 101, fMax = o.cutoff) {
  const f = new Float64Array(nPts), v = new Float64Array(nPts);
  for (let i = 0; i < nPts; i++) {
    const fr = (fMax * i) / (nPts - 1);
    f[i] = fr;
    v[i] = sampleCentered(o.mtf, o.m, (fr * Math.cos(angle)) / o.df, (fr * Math.sin(angle)) / o.df);
  }
  return { f, v };
}

/** Analytic diffraction-limited MTF of a uniformly illuminated circular pupil (ν = f/cutoff). */
export function mtfDiffractionLimited(nu: number): number {
  if (nu >= 1) return 0;
  if (nu <= 0) return 1;
  return (2 / Math.PI) * (Math.acos(nu) - nu * Math.sqrt(1 - nu * nu));
}

/** Airy pattern intensity normalized to unit peak, v = 2π NA r / λ. */
export function airy(v: number): number {
  if (Math.abs(v) < 1e-9) return 1;
  return (2 * besselJ1(v) / v) ** 2;
}

export function besselJ1(x: number): number {
  // Numerical Recipes rational approximation (|err| < 1e-8)
  const ax = Math.abs(x);
  if (ax < 8) {
    const y = x * x;
    const a1 = x * (72362614232.0 + y * (-7895059235.0 + y * (242396853.1 + y * (-2972611.439 + y * (15704.48260 + y * -30.16036606)))));
    const a2 = 144725228442.0 + y * (2300535178.0 + y * (18583304.74 + y * (99447.43394 + y * (376.9991397 + y))));
    return a1 / a2;
  }
  const z = 8 / ax, y = z * z, xx = ax - 2.356194491;
  const a1 = 1 + y * (0.183105e-2 + y * (-0.3516396496e-4 + y * (0.2457520174e-5 + y * -0.240337019e-6)));
  const a2 = 0.04687499995 + y * (-0.2002690873e-3 + y * (0.8449199096e-5 + y * (-0.88228987e-6 + y * 0.105787412e-6)));
  const ans = Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * a1 - z * Math.sin(xx) * a2);
  return x < 0 ? -ans : ans;
}

/**
 * Axial (x–z) section of the PSF: for each focus shift z the line E(x, y=0) is computed directly.
 * `opdAt(z)` must return the pupil OPD grid (µm) including the defocus for that z.
 */
export function axialSection(amp: Float64Array, n: number, coords: Float64Array, opdAt: (z: number) => Float64Array,
  lambda: number, na: number, zs: number[], nx: number, dx: number): Float64Array {
  const out = new Float64Array(zs.length * nx);
  const k = (2 * Math.PI) / lambda;
  const kx = new Float64Array(nx * n * 2);
  for (let xi = 0; xi < nx; xi++) {
    const x = (xi - (nx - 1) / 2) * dx;
    for (let j = 0; j < n; j++) {
      const a = 2 * Math.PI * (na / lambda) * coords[j] * x;
      kx[(xi * n + j) * 2] = Math.cos(a); kx[(xi * n + j) * 2 + 1] = Math.sin(a);
    }
  }
  let energy = 0;
  for (let i = 0; i < n * n; i++) energy += amp[i] * amp[i];
  const du = 2 / n;
  const norm = (na * du / lambda) ** 2 / energy;
  const colRe = new Float64Array(n), colIm = new Float64Array(n);
  zs.forEach((z, zi) => {
    const opd = opdAt(z);
    colRe.fill(0); colIm.fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const a = amp[i * n + j];
      if (a <= 0) continue;
      const ph = k * opd[i * n + j];
      colRe[j] += a * Math.cos(ph); colIm[j] += a * Math.sin(ph);
    }
    for (let xi = 0; xi < nx; xi++) {
      let sr = 0, si = 0;
      for (let j = 0; j < n; j++) {
        const c = kx[(xi * n + j) * 2], s = kx[(xi * n + j) * 2 + 1];
        sr += colRe[j] * c - colIm[j] * s;
        si += colRe[j] * s + colIm[j] * c;
      }
      out[zi * nx + xi] = (sr * sr + si * si) * norm;
    }
  });
  return out;
}
