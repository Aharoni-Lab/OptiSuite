/**
 * Pure physics behind the diffraction chapter (diffraction, Huygens’ principle and gratings): the grating equation
 * and which orders exist, dispersion and resolving power, the N-slit far field and missing orders,
 * a Huygens–Fresnel wavelet sum for the near field behind slits, the Fresnel diffraction of a slit,
 * scalar efficiencies of blazed, sinusoidal and binary gratings, coherent versus incoherent
 * illumination of a grating, and a DMD treated as a two-dimensional blazed grating.
 *
 * Units: lengths in micrometers (µm) unless a name says otherwise, angles in degrees at the API
 * and radians inside. No DOM here, so everything is unit tested (tests/diffraction.test.ts).
 *
 * Sign convention for gratings: every angle is measured from the grating normal and its sign is the
 * sign of the beam's direction component along the grating surface (the tangential wave vector).
 * Then d (sin θm − sin θi) = mλ for both transmission and reflection gratings, order 0 is the
 * undeviated (transmission) or mirror-reflected (reflection) beam, and Littrow (the order going back
 * along the incident beam, reflection only) is θm = −θi. The common reflection-grating form
 * mλ = d (sin α + sin β) is the same equation with α = −θi, β = θm.
 */

import { fft2d } from '../engine/fft';

export const DEG = Math.PI / 180;

/** sin(x)/x with the limit 1 at x = 0. */
export const sinc = (x: number) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(x) / x);

/** Groove period d (µm) of a grating with the given density in lines per millimeter. */
export const periodUm = (linesPerMm: number) => 1000 / linesPerMm;

/* ------------------------------------------------------------------ the grating equation */

export interface GratingOrder {
  m: number;
  /** sin θm = sin θi + mλ/d (may exceed 1 in magnitude: then the order is evanescent). */
  s: number;
  /** Angle of the order in degrees, or null when |s| > 1 (evanescent: it does not leave the grating). */
  theta: number | null;
}

/** All orders −mMax…mMax for period d (µm), wavelength λ (µm) and incidence angle θi (degrees). */
export function gratingOrders(d: number, lambda: number, thetaIDeg: number, mMax = 3): GratingOrder[] {
  const si = Math.sin(thetaIDeg * DEG), out: GratingOrder[] = [];
  for (let m = -mMax; m <= mMax; m++) {
    const s = si + (m * lambda) / d;
    out.push({ m, s, theta: Math.abs(s) <= 1 ? Math.asin(s) / DEG : null });
  }
  return out;
}

/** Angular dispersion dθm/dλ = m / (d cos θm), in radians per µm of wavelength. */
export const angularDispersion = (m: number, d: number, thetaMDeg: number) => m / (d * Math.cos(thetaMDeg * DEG));

/** The same dispersion in degrees per nanometer. */
export const dispersionDegPerNm = (m: number, d: number, thetaMDeg: number) => (angularDispersion(m, d, thetaMDeg) / DEG) * 1e-3;

/** Chromatic resolving power R = λ/δλ = |m| N for N coherently illuminated grooves. */
export const resolvingPower = (m: number, N: number) => Math.abs(m) * N;

/** Smallest resolvable wavelength difference δλ = λ/R (same unit as λ). */
export const smallestResolvable = (lambda: number, m: number, N: number) => lambda / resolvingPower(m, N);

/** Free spectral range λ/|m|: the band in order m that does not overlap order m+1 (same unit as λ). */
export const freeSpectralRange = (lambda: number, m: number) => lambda / Math.abs(m);

/**
 * Littrow incidence angle (degrees) for order m: the diffracted beam returns along the incident one,
 * θm = −θi, so sin θi = −mλ/(2d). Null when no such angle exists.
 */
export function littrowIncidence(m: number, lambda: number, d: number): number | null {
  const s = (-m * lambda) / (2 * d);
  return Math.abs(s) <= 1 ? Math.asin(s) / DEG : null;
}

/* ------------------------------------------------------------------ one, two and N slits (Fraunhofer) */

/** Single-slit envelope sinc²(π a u / λ), with u = sin θ − sin θi (normalized to 1 at u = 0). */
export const slitEnvelope = (u: number, a: number, lambda: number) => sinc((Math.PI * a * u) / lambda) ** 2;

/** Array factor [sin(Nγ) / (N sin γ)]², γ = π d u / λ (normalized to 1 at the principal maxima). */
export function arrayFactor(u: number, d: number, N: number, lambda: number): number {
  if (N <= 1) return 1;
  const g = (Math.PI * d * u) / lambda, sg = Math.sin(g);
  if (Math.abs(sg) < 1e-10) return 1;
  const r = Math.sin(N * g) / (N * sg);
  return r * r;
}

/** Far-field intensity of N slits of width a and spacing d, normalized to 1 straight ahead (u = 0). */
export const nSlitIntensity = (u: number, a: number, d: number, N: number, lambda: number) => slitEnvelope(u, a, lambda) * arrayFactor(u, d, N, lambda);

/** Orders 1…mMax (both signs) that fall exactly on a zero of the single-slit envelope: m·a/d a nonzero integer. */
export function missingOrders(a: number, d: number, mMax: number): number[] {
  const out: number[] = [];
  for (let m = -mMax; m <= mMax; m++) {
    if (m === 0) continue;
    const q = (m * a) / d;
    if (Math.abs(q - Math.round(q)) < 1e-9 && Math.round(q) !== 0) out.push(m);
  }
  return out;
}

/** Angular half-width of a principal maximum (from the peak to the first zero) in sin θ: λ/(N d). */
export const peakHalfWidth = (lambda: number, d: number, N: number) => lambda / (N * d);

/* ------------------------------------------------------------------ Huygens–Fresnel near field */

export interface SlitFieldOpts {
  a: number; d: number; N: number; lambda: number;
  /** Half-height of the window (µm) across the slits, and its extent along the axis before and after the screen. */
  xHalf: number; zBefore: number; zAfter: number;
  nx: number; nz: number;
}

/** Centers of the N slits (µm), symmetric about 0. */
export const slitCenters = (d: number, N: number) => Array.from({ length: N }, (_, j) => (j - (N - 1) / 2) * d);

/**
 * Complex scalar field (time factor e^{−iωt}) on an nz × nx grid, z along the axis (screen at z = 0),
 * x across. In front of the screen it is the incident plane wave; behind it, the coherent sum of
 * Huygens wavelets from points spaced ≤ λ/2 across each slit, each a 2D (cylindrical) wavelet
 * e^{ikr}/√r with the Fresnel–Kirchhoff obliquity (1 + cos χ)/2 and the normalization that makes a
 * very wide opening reproduce the incident wave. Row-major: index = iz * nx + ix.
 */
export function slitField(o: SlitFieldOpts): { re: Float32Array; im: Float32Array; z: Float64Array; x: Float64Array } {
  const { a, d, N, lambda, xHalf, zBefore, zAfter, nx, nz } = o;
  const k = (2 * Math.PI) / lambda;
  const re = new Float32Array(nx * nz), im = new Float32Array(nx * nz);
  const z = new Float64Array(nz), x = new Float64Array(nx);
  for (let i = 0; i < nz; i++) z[i] = -zBefore + ((i + 0.5) * (zBefore + zAfter)) / nz;
  for (let j = 0; j < nx; j++) x[j] = -xHalf + ((j + 0.5) * 2 * xHalf) / nx;
  const ns = Math.max(1, Math.ceil((2 * a) / lambda) + 1);
  const src: number[] = [];
  for (const c of slitCenters(d, N)) for (let q = 0; q < ns; q++) src.push(c - a / 2 + ((q + 0.5) * a) / ns);
  const w = a / ns;
  // 2D Green's function in the far zone: e^{ikr} / √(iλ r); 1/√i = e^{−iπ/4}
  const norm = w / Math.sqrt(lambda), c4 = Math.cos(-Math.PI / 4), s4 = Math.sin(-Math.PI / 4);
  const rMin = lambda / 2;
  for (let i = 0; i < nz; i++) {
    const zi = z[i];
    if (zi < 0) {
      const cr = Math.cos(k * zi), ci = Math.sin(k * zi);
      for (let j = 0; j < nx; j++) { re[i * nx + j] = cr; im[i * nx + j] = ci; }
      continue;
    }
    // the source set is symmetric about x = 0, so the field is too: compute half the row and mirror it
    for (let j = 0; j < Math.ceil(nx / 2); j++) {
      let sr = 0, si = 0;
      const xj = x[j];
      for (let q = 0; q < src.length; q++) {
        const dx = xj - src[q];
        const r = Math.max(rMin, Math.sqrt(dx * dx + zi * zi));
        const amp = ((1 + zi / r) / 2) / Math.sqrt(r);
        const ph = k * r;
        sr += amp * Math.cos(ph); si += amp * Math.sin(ph);
      }
      const vr = norm * (sr * c4 - si * s4), vi = norm * (sr * s4 + si * c4);
      re[i * nx + j] = vr; im[i * nx + j] = vi;
      re[i * nx + (nx - 1 - j)] = vr; im[i * nx + (nx - 1 - j)] = vi;
    }
  }
  return { re, im, z, x };
}

/* ------------------------------------------------------------------ Huygens construction geometry */

/**
 * Wavefront a distance r beyond a slit of half-width h (slit at x = 0, y ∈ [−h, h], light toward +x):
 * the envelope of wavelets of radius r from every point of the opening — a flat part of the same
 * width plus quarter circles of radius r about the two edges. Returns points from bottom to top.
 */
export function slitEnvelope2D(h: number, r: number, nArc = 24): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= nArc; i++) { const t = -Math.PI / 2 + (i / nArc) * (Math.PI / 2); pts.push([r * Math.cos(t), -h + r * Math.sin(t)]); }
  for (let i = 0; i <= nArc; i++) { const t = (i / nArc) * (Math.PI / 2); pts.push([r * Math.cos(t), h + r * Math.sin(t)]); }
  return pts;
}

/** Refraction angle (degrees) from Snell's law n1 sin θ1 = n2 sin θ2, or null for total internal reflection. */
export function snell(theta1Deg: number, n1: number, n2: number): number | null {
  const s = (n1 / n2) * Math.sin(theta1Deg * DEG);
  return Math.abs(s) <= 1 ? Math.asin(s) / DEG : null;
}

/* ------------------------------------------------------------------ Fresnel number and the Fresnel slit */

/** Fresnel number N_F = a² / (λ L) for an aperture of half-width a at distance L (same length unit). */
export const fresnelNumber = (a: number, L: number, lambda: number) => (a * a) / (lambda * L);

export type Regime = 'geometric shadow (near field)' | 'Fresnel (near field)' | 'Fraunhofer (far field)';
export function regime(NF: number): Regime {
  if (NF > 10) return 'geometric shadow (near field)';
  if (NF > 0.3) return 'Fresnel (near field)';
  return 'Fraunhofer (far field)';
}

/**
 * Intensity behind a slit of half-width a at Fresnel number N_F, as a function of v = x/a
 * (paraxial Fresnel integral, incident intensity 1). U(v) = e^{−iπ/4} ∫ e^{iπt²} dt from
 * t₁ = −√N_F (1 + v) to t₂ = √N_F (1 − v).
 */
export function fresnelSlit(NF: number, v: ArrayLike<number>): Float64Array {
  const sq = Math.sqrt(NF);
  const out = new Float64Array(v.length);
  for (let i = 0; i < v.length; i++) {
    const [ar, ai] = fresnelE(-sq * (1 + v[i])), [br, bi] = fresnelE(sq * (1 - v[i]));
    const r = br - ar, im = bi - ai;
    out[i] = r * r + im * im; // |e^{−iπ/4}|² = 1
  }
  return out;
}

/** Table of F(t) = ∫₀ᵗ e^{iπs²} ds on [−FT, FT] (cumulative trapezoid, step 0.0005). */
const FT = 8, FDT = 0.0005;
let fTable: { re: Float64Array; im: Float64Array } | null = null;
function fresnelTable() {
  if (fTable) return fTable;
  const n = Math.round((2 * FT) / FDT) + 1, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const t0 = -FT + (i - 1) * FDT, t1 = t0 + FDT;
    re[i] = re[i - 1] + (FDT / 2) * (Math.cos(Math.PI * t0 * t0) + Math.cos(Math.PI * t1 * t1));
    im[i] = im[i - 1] + (FDT / 2) * (Math.sin(Math.PI * t0 * t0) + Math.sin(Math.PI * t1 * t1));
  }
  const m = (n - 1) / 2, r0 = re[m], i0 = im[m];
  for (let i = 0; i < n; i++) { re[i] -= r0; im[i] -= i0; }
  fTable = { re, im };
  return fTable;
}

/**
 * The complex Fresnel integral F(t) = ∫₀ᵗ e^{iπs²} ds = [C(√2 t) + i S(√2 t)]/√2. Tabulated for
 * |t| ≤ 8; beyond, the asymptotic form F(t) = sign(t)(1 + i)/(2√2) + e^{iπt²}/(2πi t) (error < 2·10⁻⁴).
 */
export function fresnelE(t: number): [number, number] {
  if (Math.abs(t) > FT) {
    const sg = Math.sign(t), ph = Math.PI * t * t, k = 1 / (2 * Math.PI * t);
    // e^{iφ}/(i·2πt) = (sin φ − i cos φ)·k
    const h = sg / (2 * Math.SQRT2); // F(±∞) = ±(1 + i)/(2√2)
    return [h + Math.sin(ph) * k, h - Math.cos(ph) * k];
  }
  const T = fresnelTable(), f = (t + FT) / FDT, i = Math.max(0, Math.min(T.re.length - 2, Math.floor(f))), u = f - i;
  return [T.re[i] + u * (T.re[i + 1] - T.re[i]), T.im[i] + u * (T.im[i + 1] - T.im[i])];
}

/* ------------------------------------------------------------------ groove shape: blazed and other gratings */

/**
 * Blaze parameter α of a sawtooth (blazed) reflection grating: the continuous "order number" of the
 * direction into which each facet reflects like a mirror. With facets tilted by θB (toward positive
 * orders) the facet's mirror direction is θi + 2θB, so α = d [sin(θi + 2θB) − sin θi] / λ.
 * In Littrow (θi = −θB) this is α = 2 d sin θB / λ.
 */
export const blazeAlpha = (d: number, lambda: number, thetaIDeg: number, blazeDeg: number) =>
  (d * (Math.sin((thetaIDeg + 2 * blazeDeg) * DEG) - Math.sin(thetaIDeg * DEG))) / lambda;

/** Scalar efficiency of order m of a perfect sawtooth phase grating with blaze parameter α: sinc²[π(m − α)]. Σ over all m = 1. */
export const sawtoothEfficiency = (m: number, alpha: number) => sinc(Math.PI * (m - alpha)) ** 2;

/**
 * Single-facet envelope as a function of direction: with u = d (sin θ − sin θi)/λ the continuous order
 * coordinate, E = sinc²[π(u − α)]. It peaks (E = 1) at the facet's mirror direction and equals the
 * order efficiency at u = m.
 */
export const blazeEnvelope = (u: number, alpha: number) => sinc(Math.PI * (u - alpha)) ** 2;

/** Blaze wavelength in Littrow for order m: λB = 2 d sin θB / m. */
export const blazeWavelengthLittrow = (d: number, blazeDeg: number, m = 1) => (2 * d * Math.sin(blazeDeg * DEG)) / m;

/** Bessel function of the first kind J_n(x), integer n, by Bessel's integral (Simpson, accurate to ~1e-10 for |x| < 20). */
export function besselJ(n: number, x: number): number {
  const M = 400, h = Math.PI / M;
  let s = 0;
  for (let i = 0; i <= M; i++) {
    const t = i * h, f = Math.cos(n * t - x * Math.sin(t));
    s += f * (i === 0 || i === M ? 1 : i % 2 ? 4 : 2);
  }
  return (s * h) / 3 / Math.PI;
}

export type Profile = 'sawtooth' | 'sine-phase' | 'binary-phase' | 'binary-amplitude' | 'sine-amplitude';

/**
 * Scalar (thin-grating) efficiency of order m, i.e. |c_m|², where c_m are the Fourier coefficients of
 * the complex transmittance (or reflectance) over one period.
 *  - sawtooth: phase ramp 0…2πα (depth α in waves): sinc²[π(m − α)]
 *  - sine-phase: phase A sin(2πx/d) with A = depth in radians: J_m(A)²
 *  - binary-phase: 50% duty, phase step φ = depth in radians: η0 = cos²(φ/2), odd m: (2/πm)² sin²(φ/2), even m ≠ 0: 0
 *  - binary-amplitude: 50% open bars: η0 = 1/4, η_m = sin²(πm/2)/(πm)²
 *  - sine-amplitude: t = ½ + ½ cos: η0 = 1/4, η±1 = 1/16
 */
export function profileEfficiency(kind: Profile, m: number, depth: number): number {
  switch (kind) {
    case 'sawtooth': return sawtoothEfficiency(m, depth);
    case 'sine-phase': return besselJ(Math.abs(m), depth) ** 2;
    case 'binary-phase':
      if (m === 0) return Math.cos(depth / 2) ** 2;
      return m % 2 ? (2 / (Math.PI * m)) ** 2 * Math.sin(depth / 2) ** 2 : 0;
    case 'binary-amplitude':
      if (m === 0) return 0.25;
      return Math.sin((Math.PI * m) / 2) ** 2 / (Math.PI * m) ** 2;
    case 'sine-amplitude': return m === 0 ? 0.25 : Math.abs(m) === 1 ? 1 / 16 : 0;
  }
}

/** Numerical |c_m|² of a sampled transmittance t(x), x ∈ [0, 1) (one period): used to check the closed forms. */
export function fourierEfficiency(t: (x: number) => [number, number], m: number, samples = 4096): number {
  let sr = 0, si = 0;
  for (let i = 0; i < samples; i++) {
    const x = (i + 0.5) / samples, [tr, ti] = t(x), c = Math.cos(-2 * Math.PI * m * x), s = Math.sin(-2 * Math.PI * m * x);
    sr += tr * c - ti * s; si += tr * s + ti * c;
  }
  sr /= samples; si /= samples;
  return sr * sr + si * si;
}

/* ------------------------------------------------------------------ coherent versus incoherent illumination */

export interface FarFieldOpts {
  /** Groove period and slit (open) width, µm; number of illuminated grooves. */
  d: number; a: number; N: number;
  /** Center wavelength (µm), full spectral width (µm, flat-top), full angular size of the source (degrees, flat-top). */
  lambda0: number; bandwidth: number; sourceDeg: number;
  thetaIDeg: number;
  /** sin θ window and number of samples. */
  sMin: number; sMax: number; ns: number;
}

/** sRGB-ish color (0…1 per channel) of a wavelength in nm, black outside about 380–780 nm. */
export function wavelengthRGB(nm: number): [number, number, number] {
  let r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm <= 780) { r = 1; }
  if (nm < 380 || nm > 780) return [0, 0, 0];
  const f = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (780 - nm)) / 80 : 1;
  return [r * f, g * f, b * f];
}

/** CSS color string for a wavelength (nm); `l` scales the lightness for use on dark or light backgrounds. */
export function wavelengthCss(nm: number, l = 1): string {
  const [r, g, b] = wavelengthRGB(Math.max(380, Math.min(780, nm)));
  const c = (v: number) => Math.round(255 * Math.min(1, v * l));
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

/**
 * Far-field intensity of a grating (N slits of width a, period d) lit by a source of angular size
 * `sourceDeg` and flat spectrum of width `bandwidth`: the incoherent sum over source points and
 * wavelengths of the coherent pattern. Different source points and different wavelengths do not
 * interfere with each other, so their intensities add.
 *  - spectral: average of the coherent patterns over wavelengths (orders m ≠ 0 smear into spectra);
 *  - spatial: a tilt δ of the incident wave shifts the whole pattern by cos θi δ in sin θ, so the
 *    result is the convolution with a box of that width (exact for a flat-top source in sin θi).
 * Normalized so that a monochromatic point source gives 1 at order 0: broadening lowers the peaks
 * while keeping the energy. Also returns an RGB rendering of the pattern (per sample, not normalized).
 */
export function gratingFarField(o: FarFieldOpts): { s: Float64Array; I: Float64Array; rgb: Float32Array } {
  const { d, a, N, lambda0, bandwidth, sourceDeg, thetaIDeg, sMin, sMax, ns } = o;
  const s = new Float64Array(ns), I = new Float64Array(ns), rgb = new Float32Array(ns * 3);
  const ds = (sMax - sMin) / (ns - 1);
  for (let i = 0; i < ns; i++) s[i] = sMin + i * ds;
  const si = Math.sin(thetaIDeg * DEG);
  const mReach = Math.max(1, Math.max(Math.abs(sMax - si), Math.abs(sMin - si)) * d / lambda0);
  const nl = bandwidth <= 0 ? 1 : Math.max(2, Math.min(400, Math.ceil((3 * mReach * bandwidth * N) / lambda0)));
  for (let l = 0; l < nl; l++) {
    const lam = nl === 1 ? lambda0 : lambda0 - bandwidth / 2 + (l * bandwidth) / (nl - 1);
    const [cr, cg, cb] = wavelengthRGB(lam * 1000);
    for (let i = 0; i < ns; i++) {
      const v = nSlitIntensity(s[i] - si, a, d, N, lam) / nl;
      I[i] += v; rgb[3 * i] += v * cr; rgb[3 * i + 1] += v * cg; rgb[3 * i + 2] += v * cb;
    }
  }
  const w = Math.cos(thetaIDeg * DEG) * sourceDeg * DEG;
  if (w > ds) {
    boxSmooth(I, ds, w);
    const ch = new Float64Array(ns);
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < ns; i++) ch[i] = rgb[3 * i + c];
      boxSmooth(ch, ds, w);
      for (let i = 0; i < ns; i++) rgb[3 * i + c] = ch[i];
    }
  }
  return { s, I, rgb };
}

/** In-place moving average of uniformly sampled data over a window of width w (exact for piecewise-linear data). */
function boxSmooth(y: Float64Array, ds: number, w: number) {
  const n = y.length, C = new Float64Array(n);
  for (let i = 1; i < n; i++) C[i] = C[i - 1] + (ds * (y[i] + y[i - 1])) / 2;
  const at = (x: number) => {
    // cumulative integral at position x (in samples), clamped at the ends (zero signal beyond the window)
    if (x <= 0) return 0;
    if (x >= n - 1) return C[n - 1];
    const i = Math.floor(x), u = x - i;
    return C[i] + u * (C[i + 1] - C[i]);
  };
  const h = w / 2 / ds, out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = (at(i + h) - at(i - h)) / w;
  y.set(out);
}

/** Spatial coherence width λ/Δθ (µm) at the grating for a source of full angular size Δθ (degrees). */
export const coherenceWidth = (lambda: number, sourceDeg: number) => (sourceDeg > 0 ? lambda / (sourceDeg * DEG) : Infinity);

/** Coherence length λ²/Δλ (same unit as λ). */
export const coherenceLength = (lambda: number, bandwidth: number) => (bandwidth > 0 ? (lambda * lambda) / bandwidth : Infinity);

/**
 * Effective resolving power in order m with N illuminated grooves when the source subtends Δθ:
 * the angular spread blurs each line by cos θi Δθ in sin θ, equivalent to δλ = d cos θi Δθ / |m|,
 * so R = min(|m| N, |m| λ / (d cos θi Δθ)) = |m| · min(N, N_c), N_c = coherently lit grooves.
 */
export function effectiveResolvingPower(m: number, N: number, lambda: number, d: number, sourceDeg: number, thetaIDeg = 0): number {
  const Nc = sourceDeg > 0 ? lambda / (d * Math.cos(thetaIDeg * DEG) * sourceDeg * DEG) : Infinity;
  return Math.abs(m) * Math.min(N, Nc);
}

/* ------------------------------------------------------------------ the DMD as a two-dimensional blazed grating */

export interface DmdOpts {
  /** Mirror pitch (µm), tilt (degrees), wavelength (µm). */
  pitch: number; tiltDeg: number; lambda: number;
  /** Incidence angle (degrees from the device normal), in the diagonal plane, arriving from the ON side. */
  incDeg: number;
  state: 'on' | 'off';
}

export interface DmdOrder { mx: number; my: number; sx: number; sy: number; eta: number }

const unitDiag = 1 / Math.SQRT2;

/**
 * Geometry of a DMD: mirrors tilt about the array diagonal, so the tilt plane is the other diagonal
 * u = (1, 1)/√2. The incident beam travels in the −u direction at `incDeg` from the normal; the ON
 * mirror normal leans toward +u by the tilt angle, the OFF normal toward −u. Returns tangential
 * direction cosines (sx, sy) of the incident wave, of the mirror (specular) reflection, and the blaze
 * parameters α = (s_spec − s_in) p/λ along x and y.
 */
export function dmdGeometry(o: DmdOpts) {
  const ti = o.incDeg * DEG, b = (o.state === 'on' ? 1 : -1) * o.tiltDeg * DEG;
  const kin = [-Math.sin(ti) * unitDiag, -Math.sin(ti) * unitDiag, -Math.cos(ti)];
  const n = [Math.sin(b) * unitDiag, Math.sin(b) * unitDiag, Math.cos(b)];
  const dot = kin[0] * n[0] + kin[1] * n[1] + kin[2] * n[2];
  const kout = kin.map((v, i) => v - 2 * dot * n[i]);
  const sIn: [number, number] = [kin[0], kin[1]], sSpec: [number, number] = [kout[0], kout[1]];
  const alpha: [number, number] = [((sSpec[0] - sIn[0]) * o.pitch) / o.lambda, ((sSpec[1] - sIn[1]) * o.pitch) / o.lambda];
  // angle of the mirror reflection from the device normal, signed along u
  const specDeg = Math.asin(Math.max(-1, Math.min(1, (sSpec[0] + sSpec[1]) * unitDiag))) / DEG;
  return { sIn, sSpec, alpha, specDeg, kout };
}

/**
 * All propagating orders (mx, my) of the DMD with their scalar efficiencies
 * η = sinc²[π(mx − αx)] · sinc²[π(my − αy)] (tilted flat mirrors, 100% fill factor; the sum over all
 * integer orders is 1, so the propagating sum is ≤ 1).
 */
export function dmdOrders(o: DmdOpts): { orders: DmdOrder[]; best: DmdOrder; alpha: [number, number]; sSpec: [number, number]; sIn: [number, number] } {
  const g = dmdGeometry(o), step = o.lambda / o.pitch, M = Math.ceil(2 / step) + 1;
  const orders: DmdOrder[] = [];
  for (let mx = -M; mx <= M; mx++) for (let my = -M; my <= M; my++) {
    const sx = g.sIn[0] + mx * step, sy = g.sIn[1] + my * step;
    if (sx * sx + sy * sy >= 1) continue;
    orders.push({ mx, my, sx, sy, eta: sawtoothEfficiency(mx, g.alpha[0]) * sawtoothEfficiency(my, g.alpha[1]) });
  }
  const best = orders.reduce((p, q) => (q.eta > p.eta ? q : p), orders[0]);
  return { orders, best, alpha: g.alpha, sSpec: g.sSpec, sIn: g.sIn };
}

/**
 * Wavelengths (µm) in [lo, hi] at which the DMD is exactly blazed: α along x (equal to α along y for
 * incidence in the diagonal plane) is an integer m, i.e. λ = (s_spec − s_in)_x p / m.
 */
export function dmdBlazeWavelengths(o: Omit<DmdOpts, 'lambda'>, lo: number, hi: number): { m: number; lambda: number }[] {
  const g = dmdGeometry({ ...o, lambda: 1 });
  const D = Math.abs(g.sSpec[0] - g.sIn[0]) * o.pitch, out: { m: number; lambda: number }[] = [];
  if (D === 0) return out;
  for (let m = 1; m < 200; m++) { const l = D / m; if (l < lo) break; if (l <= hi) out.push({ m, lambda: l }); }
  return out;
}

/* ------------------------------------------------------------------ a DMD pattern in a 4f system: what each order carries */

/** Binary patterns shown on the DMD in the spatial-filtering lab (1 = mirror ON, 0 = OFF). */
export type DmdPattern = 'lines' | 'grid' | 'letter';
export const DMD_N = 128;
export const DMD_PERIOD = 16;

/**
 * An N×N binary amplitude pattern, row-major (index y·N + x). "lines": vertical bars, 50% duty;
 * "grid": square dots on a square lattice (25% of the mirrors ON); "letter": a letter F next to a
 * group of fine bars (period 6), a non-periodic object with a continuous spectrum.
 */
export function dmdPattern(kind: DmdPattern, N = DMD_N, period = DMD_PERIOD): Float64Array {
  const t = new Float64Array(N * N), half = period / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let on = false;
    if (kind === 'lines') on = x % period < half;
    else if (kind === 'grid') on = x % period < half && y % period < half;
    else {
      const s = N / 128, X = x / s, Y = y / s;
      const F = (X >= 22 && X < 34 && Y >= 28 && Y < 100) || (X >= 22 && X < 72 && Y >= 28 && Y < 40) || (X >= 22 && X < 62 && Y >= 58 && Y < 68);
      const bars = X >= 84 && X < 108 && Y >= 28 && Y < 100 && Math.floor((X - 84) / 3) % 2 === 0;
      on = F || bars;
    }
    t[y * N + x] = on ? 1 : 0;
  }
  return t;
}

export interface FourierResult {
  /** |spectrum|², zero frequency at (N/2, N/2), as a fraction of the power falling on the whole DMD (sums to the ON fraction). */
  spectrum: Float64Array;
  /** Image intensity after the filter; 1 = an ON mirror imaged with nothing blocked. */
  image: Float64Array;
  /** Fraction of the incident power that passes the filter. */
  passed: number;
}

/**
 * Coherent 4f imaging of a binary DMD pattern: the first lens forms the Fourier transform (the
 * pattern's diffraction orders) in its back focal plane, the mask keeps (1) or blocks (0) each point
 * there, and the second lens transforms back to the image. `mask` uses the same centered
 * coordinates as `spectrum`; null keeps everything.
 */
export function fourierFilter(t: Float64Array, mask: Uint8Array | null, N = DMD_N): FourierResult {
  const re = Float64Array.from(t), im = new Float64Array(N * N), h = N / 2, N4 = N ** 4;
  fft2d(re, im, N, -1);
  const spectrum = new Float64Array(N * N);
  let passed = 0;
  for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
    const j = ((v + h) % N) * N + ((u + h) % N), i = v * N + u;
    const p = (re[j] ** 2 + im[j] ** 2) / N4;
    spectrum[i] = p;
    if (mask && !mask[i]) { re[j] = 0; im[j] = 0; } else passed += p;
  }
  fft2d(re, im, N, 1);
  const image = new Float64Array(N * N), N2 = N * N;
  for (let i = 0; i < N2; i++) image[i] = (re[i] / N2) ** 2 + (im[i] / N2) ** 2;
  return { spectrum, image, passed };
}

/** Filters offered in the lab. "pm1" keeps only the first orders; for the letter, low- and high-pass use a round iris. */
export type FourierFilter = 'all' | 'block0' | 'only0' | 'pm1' | '0pm1' | 'lowpass' | 'highpass';

/** Pixel position (centered coordinates) of pattern order (ox, oy) of a periodic pattern. */
export const orderPixel = (ox: number, oy: number, N = DMD_N, period = DMD_PERIOD): [number, number] => [N / 2 + (ox * N) / period, N / 2 + (oy * N) / period];

/**
 * The mask for a preset filter plus any orders blocked by hand (list of [ox, oy]). For periodic
 * patterns the orders are spots spaced N/period apart and each stop is a disk of radius 0.45 of that
 * spacing; `iris` is the radius (pixels) of the low/high-pass iris and of the zero-order stop for the letter.
 */
export function filterMask(f: FourierFilter, kind: DmdPattern, blocked: [number, number][] = [], iris = 8, N = DMD_N, period = DMD_PERIOD): Uint8Array {
  const m = new Uint8Array(N * N), h = N / 2, f0 = N / period, rb = 0.45 * f0;
  const blockedSet = new Set(blocked.map(([a, b]) => `${a},${b}`));
  for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
    const du = u - h, dv = v - h, r = Math.hypot(du, dv);
    const ox = Math.round(du / f0), oy = Math.round(dv / f0);
    const near = Math.hypot(du - ox * f0, dv - oy * f0) <= rb;
    const ord = Math.abs(ox) + Math.abs(oy);
    let keep = true;
    if (kind === 'letter') {
      if (f === 'block0') keep = r > 2.5;
      else if (f === 'only0') keep = r <= 2.5;
      else if (f === 'lowpass') keep = r <= iris;
      else if (f === 'highpass') keep = r > iris;
    } else {
      if (f === 'block0') keep = !(near && ord === 0);
      else if (f === 'only0') keep = near && ord === 0;
      else if (f === 'pm1') keep = near && ord === 1;
      else if (f === '0pm1') keep = near && ord <= 1;
      else if (f === 'lowpass') keep = r <= iris;
      else if (f === 'highpass') keep = r > iris;
      if (keep && near && blockedSet.has(`${ox},${oy}`)) keep = false;
    }
    m[v * N + u] = keep ? 1 : 0;
  }
  return m;
}

/** Power in pattern order (ox, oy) of a periodic pattern, as a fraction of the power on the DMD. */
export function orderPower(spectrum: Float64Array, ox: number, oy: number, N = DMD_N, period = DMD_PERIOD): number {
  const [cu, cv] = orderPixel(ox, oy, N, period), rb = 0.45 * (N / period);
  let s = 0;
  for (let v = Math.ceil(cv - rb); v <= cv + rb; v++) for (let u = Math.ceil(cu - rb); u <= cu + rb; u++) {
    if (u < 0 || v < 0 || u >= N || v >= N || Math.hypot(u - cu, v - cv) > rb) continue;
    s += spectrum[v * N + u];
  }
  return s;
}
