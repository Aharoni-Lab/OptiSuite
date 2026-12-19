/**
 * Pure math for the "crossing beams" demo: two coherent 2D Gaussian beams that cross at an angle θ.
 * Lengths are in wavelengths (λ = 1 by default); fields are complex amplitudes with time dependence
 * e^{−iωt}. Each beam is the exact solution of the 2D paraxial wave equation in its own frame, and the
 * vacuum wave equation is linear, so the total field is simply their sum.
 */

export type Pol = 'parallel' | 'perpendicular';
export type C = [number, number]; // [re, im]

export interface Setup {
  /** Full crossing angle θ between the two beam axes (radians). */
  theta: number;
  /** Waist radius w₀ (1/e² of intensity), in wavelengths; both waists sit at the crossing point. */
  w0: number;
  /** Wavelength (default 1). */
  lambda?: number;
  /** Relative phase of beam B (radians). */
  phi: number;
  /** Peak intensity of B relative to A (I₂/I₁). */
  ratioB: number;
  /** Beam B present. */
  bOn: boolean;
  /** Both polarized out of the plane ('parallel'), or B polarized in the plane ('perpendicular'). */
  pol: Pol;
}

/** Fringe spacing of two plane waves crossing at full angle θ: Λ = λ / (2 sin(θ/2)). */
export const fringeSpacing = (lambda: number, theta: number) => lambda / (2 * Math.sin(theta / 2));

/**
 * 2D paraxial Gaussian beam with its waist at s = 0: u = √(q₀/q) · exp(i k t²/(2q)) · e^{iks}, q = s − i z_R,
 * z_R = k w₀²/2. Peak intensity 1 at the waist; power ∫|u|² dt = w₀√(π/2) at every s.
 */
export function gaussian2D(s: number, t: number, w0: number, lambda = 1): C {
  const k = (2 * Math.PI) / lambda, zR = (k * w0 * w0) / 2;
  const d = s * s + zR * zR, invRe = s / d, invIm = zR / d; // 1/q
  const mag = Math.exp((-k * t * t * invIm) / 2);
  const rRe = zR * invIm, rIm = -zR * invRe; // q₀/q (real part > 0: principal square root is continuous)
  const amp = Math.sqrt(Math.hypot(rRe, rIm)) * mag;
  const ph = k * s + (k * t * t * invRe) / 2 + Math.atan2(rIm, rRe) / 2;
  return [amp * Math.cos(ph), amp * Math.sin(ph)];
}

/** Beam axes in the plane (y up): A heads down-right at −θ/2, B heads up-right at +θ/2. Both pass through the origin. */
export const alphaA = (theta: number) => -theta / 2;
export const alphaB = (theta: number) => theta / 2;

/** Complex field of a beam traveling at angle α through the origin, evaluated at (x, y). */
export function beamAt(x: number, y: number, alpha: number, w0: number, lambda = 1): C {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  return gaussian2D(x * ca + y * sa, -x * sa + y * ca, w0, lambda);
}

/** Polarization unit vectors (x, y, z). A is always along z (out of the plane). */
export function polVectors(theta: number, pol: Pol): { eA: [number, number, number]; eB: [number, number, number] } {
  const aB = alphaB(theta);
  return { eA: [0, 0, 1], eB: pol === 'parallel' ? [0, 0, 1] : [-Math.sin(aB), Math.cos(aB), 0] };
}
/** eA · eB: 1 for parallel polarizations, 0 for perpendicular ones. */
export const polOverlap = (theta: number, pol: Pol) => { const { eA, eB } = polVectors(theta, pol); return eA[0] * eB[0] + eA[1] * eB[1] + eA[2] * eB[2]; };

/** Complex scalar amplitudes of A and of B (B includes its strength and relative phase; zero when off). */
export function fieldsAt(x: number, y: number, p: Setup): { a: C; b: C } {
  const lam = p.lambda ?? 1;
  const a = beamAt(x, y, alphaA(p.theta), p.w0, lam);
  if (!p.bOn) return { a, b: [0, 0] };
  const u = beamAt(x, y, alphaB(p.theta), p.w0, lam), g = Math.sqrt(p.ratioB), c = Math.cos(p.phi), s = Math.sin(p.phi);
  return { a, b: [g * (u[0] * c - u[1] * s), g * (u[0] * s + u[1] * c)] };
}

/**
 * Time-averaged intensity (normalized so that a single beam has peak 1):
 * I = |E_A|² + |E_B|² + 2 Re(E_A E_B*) (e_A·e_B) = I₁ + I₂ + 2√(I₁I₂) cos Δφ · (e_A·e_B).
 */
export function intensityAt(x: number, y: number, p: Setup) {
  const { a, b } = fieldsAt(x, y, p);
  const IA = a[0] * a[0] + a[1] * a[1], IB = b[0] * b[0] + b[1] * b[1];
  const cross = 2 * (a[0] * b[0] + a[1] * b[1]) * polOverlap(p.theta, p.pol);
  return { I: IA + IB + cross, IA, IB, cross };
}

/** Intensity along the line x = x0 (perpendicular to the bisector of the two beams). */
export function profileAcross(p: Setup, ys: ArrayLike<number>, x0 = 0) {
  const n = ys.length, I = new Float64Array(n), IA = new Float64Array(n), IB = new Float64Array(n);
  for (let i = 0; i < n; i++) { const r = intensityAt(x0, ys[i], p); I[i] = r.I; IA[i] = r.IA; IB[i] = r.IB; }
  return { I, IA, IB };
}

export const linspace = (a: number, b: number, n: number) => Float64Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/** Trapezoidal integral of samples on a uniform or non-uniform grid. */
export function trapz(xs: ArrayLike<number>, ys: ArrayLike<number>) {
  let s = 0;
  for (let i = 1; i < xs.length; i++) s += 0.5 * (ys[i] + ys[i - 1]) * (xs[i] - xs[i - 1]);
  return s;
}

/** Running average over a window of the given width (centered box filter; edges use the available samples). */
export function runningAverage(xs: ArrayLike<number>, ys: ArrayLike<number>, width: number) {
  const n = xs.length, out = new Float64Array(n), pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + ys[i];
  let lo = 0, hi = 0;
  for (let i = 0; i < n; i++) {
    while (xs[lo] < xs[i] - width / 2) lo++;
    while (hi < n && xs[hi] <= xs[i] + width / 2) hi++;
    out[i] = (pre[hi] - pre[lo]) / Math.max(1, hi - lo);
  }
  return out;
}

/**
 * Power through the cross-section x = x0 (a line perpendicular to the bisector), with and without the
 * interference term. For these symmetric beams the Poynting flux along the bisector is I·cos(θ/2) for
 * each part and for the cross term alike, so the ratio is the same for flux and for ∫I dy.
 */
export function powerAcross(p: Setup, x0 = 0, half = 60, n = 24001) {
  const ys = linspace(-half, half, n);
  const { I, IA, IB } = profileAcross(p, ys, x0);
  const total = trapz(ys, I), parts = trapz(ys, IA) + trapz(ys, IB);
  return { total, parts, ratio: total / parts };
}

/** Power of a single beam, w₀√(π/2) in these units (peak intensity 1). */
export const beamPower = (w0: number) => w0 * Math.sqrt(Math.PI / 2);

/** Beam radius w(s) = w₀√(1 + (s/z_R)²), z_R = πw₀²/λ. */
export const beamRadius = (w0: number, s: number, lambda = 1) => w0 * Math.hypot(1, s / ((Math.PI * w0 * w0) / lambda));

/**
 * Power carried by beam A, measured on the TOTAL field |E_A e_A + E_B e_B|² across a line perpendicular to
 * A's axis at distance s along it (s < 0: before the crossing, s > 0: after), within |t| ≤ nw·w(s) of the axis.
 * Normalized to the power A carries inside the same window when it is alone, so 1 means "unchanged".
 */
export function powerInA(p: Setup, s: number, nw = 2, n = 6001) {
  const aA = alphaA(p.theta), ca = Math.cos(aA), sa = Math.sin(aA), lam = p.lambda ?? 1;
  const half = nw * beamRadius(p.w0, s, lam), ts = linspace(-half, half, n), I = new Float64Array(n), I0 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = ts[i], x = s * ca - t * sa, y = s * sa + t * ca;
    I[i] = intensityAt(x, y, p).I;
    const a = gaussian2D(s, t, p.w0, lam); I0[i] = a[0] * a[0] + a[1] * a[1];
  }
  return trapz(ts, I) / trapz(ts, I0);
}

/* ───────── per-frame grid for the animation ───────── */

export interface FieldGrid {
  nx: number; ny: number; xHalf: number; yHalf: number;
  /** A and B (unit strength, zero phase) complex amplitudes per cell, row-major from the top row. */
  aRe: Float32Array; aIm: Float32Array; bRe: Float32Array; bIm: Float32Array;
}

/** Precompute both beams on an nx×ny grid covering [−xHalf, xHalf] × [−yHalf, yHalf] (row 0 at the top). */
export function makeGrid(theta: number, w0: number, nx: number, ny: number, xHalf: number, yHalf: number, lambda = 1): FieldGrid {
  const N = nx * ny, aRe = new Float32Array(N), aIm = new Float32Array(N), bRe = new Float32Array(N), bIm = new Float32Array(N);
  for (let j = 0; j < ny; j++) {
    const y = yHalf - ((j + 0.5) * 2 * yHalf) / ny;
    for (let i = 0; i < nx; i++) {
      const x = -xHalf + ((i + 0.5) * 2 * xHalf) / nx, k = j * nx + i;
      const a = beamAt(x, y, alphaA(theta), w0, lambda), b = beamAt(x, y, alphaB(theta), w0, lambda);
      aRe[k] = a[0]; aIm[k] = a[1]; bRe[k] = b[0]; bIm[k] = b[1];
    }
  }
  return { nx, ny, xHalf, yHalf, aRe, aIm, bRe, bIm };
}

/**
 * Instantaneous real fields at phase ωt for one cell: Re[E e^{−iωt}] of A and of B
 * (B scaled by g = √(I₂/I₁) and shifted by φ).
 */
export function instant(g: FieldGrid, k: number, wt: number, gB: number, phi: number): [number, number] {
  const c = Math.cos(wt), s = Math.sin(wt), cb = Math.cos(wt - phi), sb = Math.sin(wt - phi);
  return [g.aRe[k] * c + g.aIm[k] * s, gB * (g.bRe[k] * cb + g.bIm[k] * sb)];
}

/** Largest |(total − B) − A| over the grid at one instant (parallel polarizations: scalar sum). */
export function superpositionResidual(g: FieldGrid, wt: number, gB: number, phi: number) {
  let worst = 0;
  for (let k = 0; k < g.aRe.length; k++) {
    const [eA, eB] = instant(g, k, wt, gB, phi);
    const total = eA + eB;
    worst = Math.max(worst, Math.abs(total - eB - eA));
  }
  return worst;
}

/**
 * Light-by-light scattering in vacuum (QED, Euler–Heisenberg low-energy limit), total cross section in the
 * center-of-momentum frame for unpolarized photons of energy ħω ≪ m_e c²:
 * σ = (973 / 10125π) α² r_e² (ħω / m_e c²)⁶. Returns m².
 */
export function photonPhotonCrossSection(photonEnergyEV: number) {
  const alpha = 7.2973525693e-3, re = 2.8179403262e-15, mec2 = 510998.95;
  return (973 / (10125 * Math.PI)) * alpha * alpha * re * re * (photonEnergyEV / mec2) ** 6;
}
