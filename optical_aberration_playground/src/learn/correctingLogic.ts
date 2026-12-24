/**
 * Pure math for the chapter on correcting aberrations.
 *
 *  - A paraxial ray trace with surface-by-surface Seidel sums S_I…S_V and the chromatic sums C_I, C_II
 *    (Welford, Aberrations of Optical Systems, ch. 7–8), for any sequence of spherical surfaces and
 *    any stop position; the stop-shift equations; thin-lens, split-power and symmetric layouts.
 *  - Petzval sums and the curvatures of the tangential, sagittal and Petzval focal surfaces.
 *  - RMS wavefront error of balanced Seidel terms (closed form through Zernike orthogonality) and of
 *    even pupil polynomials; Maréchal's Strehl.
 *  - A damped-least-squares (Levenberg–Marquardt) optimizer with its descent path.
 *  - A Monte Carlo tolerance analysis with a focus compensator.
 *  - Cover-glass spherical aberration (exact), Wiener restoration of a defocused MTF, a distortion model.
 *
 * Units: lengths in millimeters, wavefront coefficients in millimeters unless converted to waves.
 * Angles in the paraxial trace are slopes u = dy/dz; refraction n′u′ = nu − yc(n′ − n) (Welford's form).
 */

/* ================================================================== paraxial trace and Seidel sums */

/** A spherical surface: vertex at z, curvature c = 1/R, index n of the medium after it and its
 *  dispersion dn = n_F − n_C (0 for no chromatic data). */
export interface PSurf { z: number; c: number; n: number; dn?: number }

export interface ParaxSystem {
  surfs: PSurf[];
  /** Axial position of the aperture stop. */
  stopZ: number;
  /** Object position (−Infinity for an object at infinity). */
  objZ: number;
  /** Object infinite: entrance-pupil semi-diameter. Object finite: marginal-ray slope in object space. */
  aperture: number;
  /** Object infinite: field angle as a paraxial slope ū. Object finite: object height. */
  field: number;
  /** Index and dispersion of object space. */
  n0?: number; dn0?: number;
}

/** A paraxial ray at each surface: height y, slope before (u) and after (u2) refraction. */
export interface ParaxRay { y: number[]; u: number[]; u2: number[]; z0: number; y0: number; u0: number }

/** Trace a paraxial ray that is at height y0 with slope u0 at the plane z0 (in object space). */
export function traceParax(surfs: PSurf[], z0: number, y0: number, u0: number, n0 = 1): ParaxRay {
  const y: number[] = [], u: number[] = [], u2: number[] = [];
  let zp = z0, yp = y0, up = u0, n = n0;
  for (const s of surfs) {
    const yi = yp + (s.z - zp) * up;
    const ui = (n * up - yi * s.c * (s.n - n)) / s.n;
    y.push(yi); u.push(up); u2.push(ui);
    zp = s.z; yp = yi; up = ui; n = s.n;
  }
  return { y, u, u2, z0, y0, u0 };
}

/** Height of a traced ray in the plane z (object space, between surfaces, or image space). */
export function heightAt(surfs: PSurf[], r: ParaxRay, z: number): number {
  if (!surfs.length || z <= surfs[0].z) return r.y0 + (z - r.z0) * r.u0;
  let i = 0;
  while (i < surfs.length - 1 && surfs[i + 1].z <= z) i++;
  return r.y[i] + (z - surfs[i].z) * r.u2[i];
}

/** Marginal and chief rays of a system (the chief ray crosses the axis at the stop). */
export function baseRays(sys: ParaxSystem) {
  const { surfs, objZ, stopZ, aperture, field } = sys, n0 = sys.n0 ?? 1;
  const z1 = surfs[0].z;
  const inf = !isFinite(objZ);
  const marg = inf ? traceParax(surfs, z1, aperture, 0, n0) : traceParax(surfs, objZ, 0, aperture, n0);
  // chief ray: one free parameter, chosen so that its height at the stop is zero (linear in that parameter)
  const mk = (p: number) => (inf ? traceParax(surfs, z1, p, field, n0) : traceParax(surfs, objZ, field, p, n0));
  const h0 = heightAt(surfs, mk(0), stopZ), h1 = heightAt(surfs, mk(1), stopZ);
  const p = Math.abs(h1 - h0) < 1e-300 ? 0 : -h0 / (h1 - h0);
  return { marg, chief: mk(p) };
}

export interface SeidelSums { SI: number; SII: number; SIII: number; SIV: number; SV: number; CI: number; CII: number }
export const SEIDEL_ZERO: SeidelSums = { SI: 0, SII: 0, SIII: 0, SIV: 0, SV: 0, CI: 0, CII: 0 };
const addS = (a: SeidelSums, b: SeidelSums): SeidelSums => ({ SI: a.SI + b.SI, SII: a.SII + b.SII, SIII: a.SIII + b.SIII, SIV: a.SIV + b.SIV, SV: a.SV + b.SV, CI: a.CI + b.CI, CII: a.CII + b.CII });

export interface SeidelResult {
  sums: SeidelSums;
  /** Contribution of each surface. */
  surf: SeidelSums[];
  /** Lagrange invariant H = n(u ȳ − ū y) (Welford's sign; only H² enters the sums). */
  H: number;
  /** Marginal-ray slope in image space and the paraxial image position. */
  uImage: number; imageZ: number;
  /** Refraction invariants A = n(u + yc), Ā = n(ū + ȳc) at each surface. */
  A: number[]; Abar: number[];
  marg: ParaxRay; chief: ParaxRay;
}

/**
 * Seidel sums of a system, surface by surface (Welford §7.3):
 *   S_I = −A² y Δ(u/n), S_II = −A Ā y Δ(u/n), S_III = −Ā² y Δ(u/n), S_IV = −H² c Δ(1/n),
 *   S_V = (Ā/A)(S_III + S_IV), written here in the equivalent form −Ā³ y Δ(1/n²) + Ā c Δ(1/n) ȳ(2Āy − Aȳ),
 *   which stays finite where A = 0;  C_I = A y Δ(δn/n), C_II = Ā y Δ(δn/n).
 */
export function seidel(sys: ParaxSystem): SeidelResult {
  const { surfs } = sys;
  const { marg, chief } = baseRays(sys);
  let n = sys.n0 ?? 1, dn = sys.dn0 ?? 0;
  const H = n * (marg.u[0] * chief.y[0] - chief.u[0] * marg.y[0]);
  const surf: SeidelSums[] = [], A: number[] = [], Abar: number[] = [];
  let sums = { ...SEIDEL_ZERO };
  surfs.forEach((s, i) => {
    const y = marg.y[i], u = marg.u[i], u2 = marg.u2[i], yb = chief.y[i], ub = chief.u[i];
    const n2 = s.n, dn2 = s.dn ?? 0;
    const a = n * (u + y * s.c), ab = n * (ub + yb * s.c);
    const dUn = u2 / n2 - u / n, d1n = 1 / n2 - 1 / n, d1n2 = 1 / (n2 * n2) - 1 / (n * n), dDisp = dn2 / n2 - dn / n;
    const c: SeidelSums = {
      SI: -a * a * y * dUn,
      SII: -a * ab * y * dUn,
      SIII: -ab * ab * y * dUn,
      SIV: -H * H * s.c * d1n,
      SV: -ab * ab * ab * y * d1n2 + ab * s.c * d1n * yb * (2 * ab * y - a * yb),
      CI: a * y * dDisp,
      CII: ab * y * dDisp,
    };
    surf.push(c); A.push(a); Abar.push(ab);
    sums = addS(sums, c);
    n = n2; dn = dn2;
  });
  const last = surfs.length - 1, uImage = marg.u2[last];
  const imageZ = surfs[last].z - marg.y[last] / uImage;
  return { sums, surf, H, uImage, imageZ, A, Abar, marg, chief };
}

/**
 * Stop-shift equations (Welford §8.4). E = δȳ/y, the change in chief-ray height divided by the
 * marginal-ray height, has the same value at every surface for a given stop shift.
 */
export function stopShift(S: SeidelSums, E: number): SeidelSums {
  return {
    SI: S.SI,
    SII: S.SII + E * S.SI,
    SIII: S.SIII + 2 * E * S.SII + E * E * S.SI,
    SIV: S.SIV,
    SV: S.SV + E * (3 * S.SIII + S.SIV) + 3 * E * E * S.SII + E * E * E * S.SI,
    CI: S.CI,
    CII: S.CII + E * S.CI,
  };
}

/** Stop-shift parameter between two stop positions, measured at surface i: E = (ȳ_new − ȳ_old)/y. */
export function stopShiftE(sys: ParaxSystem, newStopZ: number, i = 0): number {
  const a = seidel(sys), b = seidel({ ...sys, stopZ: newStopZ });
  return (b.chief.y[i] - a.chief.y[i]) / a.marg.y[i];
}

/** The stop position that makes coma vanish (if S_I ≠ 0): E = −S_II/S_I. Astigmatism is then S_III − S_II²/S_I. */
export const comaFreeE = (S: SeidelSums) => -S.SII / S.SI;

/** Seidel wavefront coefficients (same length unit as the sums; Wyant & Creath, table 1). */
export function seidelToW(S: SeidelSums) {
  return { W040: S.SI / 8, W131: S.SII / 2, W222: S.SIII / 2, W220: (S.SIII + S.SIV) / 4, W311: S.SV / 2, W020c: S.CI / 2, W111c: S.CII };
}

/* ---------------------------------------------------------------- building blocks */

/** Curvatures of a thin lens of power 1/f, index n and shape factor B = (c1 + c2)/(c1 − c2). */
export function bentCurvatures(f: number, n: number, B: number): [number, number] {
  const dc = 1 / f / (n - 1);
  return [((B + 1) / 2) * dc, ((B - 1) / 2) * dc];
}

/** A thin lens as two surfaces at the same z (thickness t, default 0), followed by air. */
export function thinLens(z: number, f: number, n: number, B: number, dn = 0, t = 0): PSurf[] {
  const [c1, c2] = bentCurvatures(f, n, B);
  return [{ z, c: c1, n, dn }, { z: z + t, c: c2, n: 1, dn: 0 }];
}

/** Paraxial focal length of a system (marginal ray from infinity). */
export function efl(surfs: PSurf[]): number {
  const r = traceParax(surfs, surfs[0].z, 1, 0);
  return -1 / r.u2[r.u2.length - 1];
}

/**
 * A single thin lens (f, n, bending B) with the stop at stopZ (lens at z = 0), object at infinity,
 * entrance-pupil semi-diameter Y and field slope ū. Dispersion dn gives the chromatic sums.
 */
export function singletSystem(o: { f: number; n: number; B: number; Y: number; field: number; stopZ?: number; dn?: number }): ParaxSystem {
  return { surfs: thinLens(0, o.f, o.n, o.B, o.dn ?? 0), stopZ: o.stopZ ?? 0, objZ: -Infinity, aperture: o.Y, field: o.field };
}

/** Best (minimum spherical) shape factor of a thin lens for conjugate factor C (Welford §7.4). */
export const bestShape = (n: number, C: number) => (-2 * (n * n - 1) * C) / (n + 2);

/**
 * Splitting power: N thin lenses in contact (each f·N), each bent for minimum spherical aberration
 * for the conjugates it actually works at (element k receives a beam converging as if from the
 * previous k elements: conjugate factor C = −(2k + 1)).
 */
export function splitThinLenses(N: number, f: number, n: number, bestBend = true): PSurf[] {
  const out: PSurf[] = [];
  for (let k = 0; k < N; k++) out.push(...thinLens(0, f * N, n, bestBend ? bestShape(n, -(2 * k + 1)) : 1));
  return out;
}

/**
 * A system that is the mirror image of itself about the stop at z = 0: thin lenses of focal length f,
 * index n and bending B at z = −a and (mirrored, bending −B) at z = +a. With `unitMag` the object is
 * placed where the magnification is −1 (marginal ray parallel to the axis at the stop); otherwise at objZ.
 */
export function symmetricPair(o: { f: number; n: number; B: number; a: number; NA?: number; h?: number; dn?: number; objZ?: number; Brear?: number }): ParaxSystem {
  const dn = o.dn ?? 0;
  const surfs = [...thinLens(-o.a, o.f, o.n, o.B, dn), ...thinLens(o.a, o.f, o.n, -(o.Brear ?? o.B), dn)];
  const objZ = o.objZ ?? -o.a - frontFocalDistance(surfs.slice(0, 2));
  return { surfs, stopZ: 0, objZ, aperture: o.NA ?? 0.05, field: o.h ?? 10 };
}

/** Distance in front of the first surface of a group at which an axial point is collimated by the group. */
export function frontFocalDistance(group: PSurf[]): number {
  // slope after the group of a ray from (z1 − L, 0) with unit slope is linear in L: solve for zero
  const z1 = group[0].z;
  const out = (L: number) => { const r = traceParax(group, z1 - L, 0, 1); return r.u2[r.u2.length - 1]; };
  const a = out(0), b = out(1);
  return -a / (b - a);
}

/** Transverse magnification of a finite-conjugate system: chief-ray-free estimate from the Lagrange invariant. */
export function magnification(sys: ParaxSystem): number {
  const r = seidel(sys);
  const n0 = sys.n0 ?? 1;
  return (n0 * r.marg.u[0]) / r.uImage; // m = n u / (n′ u′), image space in air
}

/* ================================================================== Petzval and focal surfaces */

/** Petzval sum Σ φ/n of thin lenses in air (1/mm). */
export const petzvalSum = (lenses: { phi: number; n: number }[]) => lenses.reduce((s, l) => s + l.phi / l.n, 0);

/**
 * Curvatures (1/mm, positive = curving toward the lens) of the Petzval, sagittal, medial and
 * tangential focal surfaces for an astigmatic curvature κ_a = S_III/H² and Petzval curvature κ_p = S_IV/H²:
 * κ_S = κ_a + κ_p, κ_T = 3κ_a + κ_p, κ_M = 2κ_a + κ_p. Focus shift at image height h: Δz = κ h²/2.
 */
export function focalSurfaces(kAst: number, kPetz: number) {
  return { P: kPetz, S: kAst + kPetz, M: 2 * kAst + kPetz, T: 3 * kAst + kPetz };
}

/* ================================================================== RMS, balancing and Strehl */

/** Maréchal approximation of the Strehl ratio from an RMS wavefront error in waves. */
export const marechal = (rmsWaves: number) => Math.exp(-((2 * Math.PI * rmsWaves) ** 2));

/**
 * Variance over the unit disk of an even polynomial Σ a_k ρ^{2k} (k = 1…), with ⟨ρ^{2k}⟩ = 1/(k+1).
 * Returns the RMS (same unit as the coefficients).
 */
export function rmsEven(a: number[]): number {
  let m1 = 0, m2 = 0;
  for (let j = 0; j < a.length; j++) {
    m1 += a[j] / (j + 2);
    for (let k = 0; k < a.length; k++) m2 += (a[j] * a[k]) / (j + k + 3);
  }
  return Math.sqrt(Math.max(0, m2 - m1 * m1));
}

/** Defocus a2 that minimizes the RMS of a2ρ² + a4ρ⁴ + a6ρ⁶. */
export function bestDefocus(a4: number, a6 = 0): number {
  // cov(ρ², ρ^{2k}) = 1/(k+2) − 1/(2(k+1))
  const cov = (j: number, k: number) => 1 / (j + k + 1) - 1 / ((j + 1) * (k + 1));
  return -(a4 * cov(1, 2) + a6 * cov(1, 3)) / cov(1, 1);
}

/** Defocus and third-order spherical that best balance a fifth-order (ρ⁶) term: the Zernike Z₆⁰ shape. */
export function balanceFifth(a6: number): { a2: number; a4: number } {
  // minimize over (a2, a4) the variance of a2ρ² + a4ρ⁴ + a6ρ⁶: 2×2 normal equations
  const cov = (j: number, k: number) => 1 / (j + k + 1) - 1 / ((j + 1) * (k + 1));
  const a11 = cov(1, 1), a12 = cov(1, 2), a22 = cov(2, 2), b1 = -a6 * cov(1, 3), b2 = -a6 * cov(2, 3);
  const det = a11 * a22 - a12 * a12;
  return { a2: (b1 * a22 - b2 * a12) / det, a4: (a11 * b2 - a12 * b1) / det };
}

/** Transverse ray error (in units of 1/(n′u′)) of W = Σ a_k ρ^{2k}: −dW/dρ. */
export const rayFanEven = (a: number[], rho: number) => -a.reduce((s, ak, j) => s + 2 * (j + 1) * ak * rho ** (2 * j + 1), 0);

export interface SeidelW { W040: number; W131: number; W222: number; W220: number; W020?: number; comaX?: number; comaY?: number }

/**
 * RMS wavefront error at normalized field H of a Seidel wavefront (tilt and distortion removed),
 * through its Zernike decomposition: ρ⁴ = R₄⁰/6 + ρ² − 1/6, ρ³cosθ = R₃¹cosθ/3 + (2/3)ρcosθ,
 * ρ²cos²θ = ρ²/2 + ρ²cos2θ/2. Extra on-axis coma (from decenter) is the vector (comaX, comaY).
 *   σ² = D²/12 + W040²/180 + |C|²/72 + W222²H⁴/24,  D = W020 + W040 + (W220 + W222/2)H².
 */
export function seidelRms(w: SeidelW, H: number): number {
  const D = (w.W020 ?? 0) + w.W040 + (w.W220 + w.W222 / 2) * H * H;
  const cy = w.W131 * H + (w.comaY ?? 0), cx = w.comaX ?? 0;
  return Math.sqrt((D * D) / 12 + (w.W040 * w.W040) / 180 + (cx * cx + cy * cy) / 72 + (w.W222 * w.W222 * H ** 4) / 24);
}

/** The focus (W020) that minimizes the mean of σ² over the given field points. */
export function bestFocusW020(w: SeidelW, fields: number[]): number {
  const m = fields.reduce((s, H) => s + w.W040 + (w.W220 + w.W222 / 2) * H * H, 0) / fields.length;
  return -m;
}

/* ================================================================== diagnose: an aberration budget */

export interface Budget { spherical: number; coma: number; astigmatism: number; fieldCurvature: number; axialColor: number; distortionPct: number; lateralColorUm: number }

/**
 * RMS contributions (waves) at full field of each Seidel term of a system, each balanced by its own
 * best reference (spherical with defocus, coma with tilt, astigmatism with defocus), plus field
 * curvature measured as the defocus at the field edge relative to the axis, axial color as the
 * defocus between the F and C lines, and the two aberrations that misplace rather than blur.
 */
export function aberrationBudget(r: SeidelResult, lambdaMm: number): Budget {
  const w = seidelToW(r.sums);
  const wl = (v: number) => Math.abs(v) / lambdaMm;
  return {
    spherical: wl(w.W040) / Math.sqrt(180),
    coma: wl(w.W131) / Math.sqrt(72),
    astigmatism: wl(w.W222) / Math.sqrt(24),
    fieldCurvature: wl(w.W220 + w.W222 / 2) / Math.sqrt(12),
    axialColor: wl(w.W020c) / Math.sqrt(12),
    distortionPct: Math.abs(r.sums.SV / (2 * r.H)) * 100,
    lateralColorUm: Math.abs(r.sums.CII / r.uImage) * 1000,
  };
}

/* ================================================================== optimization */

export type Vec = number[];

/** Numerical Jacobian (central differences) of a residual function. */
export function jacobian(r: (x: Vec) => Vec, x: Vec, h: Vec): number[][] {
  const r0 = r(x);
  return r0.map((_, i) => x.map((_, j) => {
    const xp = x.slice(), xm = x.slice();
    xp[j] += h[j]; xm[j] -= h[j];
    return (r(xp)[i] - r(xm)[i]) / (2 * h[j]);
  }));
}

/** Solve a small dense linear system (Gaussian elimination with partial pivoting). */
export function solve(M: number[][], b: Vec): Vec {
  const n = b.length, A = M.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = A[r][n];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

export const meritOf = (r: Vec) => r.reduce((s, v) => s + v * v, 0);

export interface OptStep { x: Vec; merit: number; damping: number }

/**
 * Damped least squares (Levenberg–Marquardt): (JᵀJ + λ diag(JᵀJ)) Δx = −Jᵀr. The damping λ falls
 * after a successful step and rises after a failed one. Variables are kept inside the box [lo, hi].
 */
export function dampedLeastSquares(r: (x: Vec) => Vec, x0: Vec, o: { lo: Vec; hi: Vec; h: Vec; maxIter?: number; lambda0?: number; tol?: number }): OptStep[] {
  const clamp = (x: Vec) => x.map((v, i) => Math.min(o.hi[i], Math.max(o.lo[i], v)));
  let x = clamp(x0), lam = o.lambda0 ?? 1e-2, res = r(x), m = meritOf(res);
  const path: OptStep[] = [{ x, merit: m, damping: lam }];
  for (let it = 0; it < (o.maxIter ?? 60); it++) {
    const J = jacobian(r, x, o.h);
    const k = x.length;
    const JtJ = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
    const Jtr = Array.from({ length: k }, (_, a) => J.reduce((s, row, i) => s + row[a] * res[i], 0));
    let accepted = false;
    for (let tries = 0; tries < 12; tries++) {
      const M = JtJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lam) + 1e-12 : v)));
      const dx = solve(M, Jtr.map((v) => -v));
      const xn = clamp(x.map((v, i) => v + dx[i]));
      const rn = r(xn), mn = meritOf(rn);
      if (isFinite(mn) && mn < m) {
        const gain = m - mn;
        x = xn; res = rn; m = mn; lam = Math.max(1e-7, lam / 3); accepted = true;
        path.push({ x, merit: m, damping: lam });
        if (gain < (o.tol ?? 1e-10) * Math.max(1, m)) return path;
        break;
      }
      lam *= 4;
    }
    if (!accepted) break;
  }
  return path;
}

/**
 * The toy design problem of the optimization lab: a thin landscape lens (f = 100 mm, N-BK7, f/10,
 * ±12° field), variables bending B and stop position zs (mm, negative = in front of the lens).
 * Operands (waves at 550 nm): spherical, coma, astigmatism and medial field curvature, weighted.
 */
export const LANDSCAPE = { f: 100, n: 1.5168, Y: 5, field: Math.tan((12 * Math.PI) / 180), lambda: 0.00055, B: [-8, 8] as [number, number], zs: [-40, 40] as [number, number] };
export function landscapeResiduals(x: Vec, weights = [1, 1, 1, 1]): Vec {
  const [B, zs] = x, L = LANDSCAPE;
  const r = seidel(singletSystem({ f: L.f, n: L.n, B, Y: L.Y, field: L.field, stopZ: zs }));
  const w = seidelToW(r.sums), wl = (v: number) => v / L.lambda;
  return [
    (weights[0] * wl(w.W040)) / Math.sqrt(180),
    (weights[1] * wl(w.W131)) / Math.sqrt(72),
    (weights[2] * wl(w.W222)) / Math.sqrt(24),
    (weights[3] * wl(w.W220 + w.W222 / 2)) / Math.sqrt(12),
  ];
}

/** Run DLS from a grid of starting points and return the distinct minima found (a crude global search). */
export function multiStart(r: (x: Vec) => Vec, o: { lo: Vec; hi: Vec; h: Vec }, n = 5) {
  const found: { x: Vec; merit: number; starts: number }[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x0 = [o.lo[0] + ((o.hi[0] - o.lo[0]) * (i + 0.5)) / n, o.lo[1] + ((o.hi[1] - o.lo[1]) * (j + 0.5)) / n];
    const p = dampedLeastSquares(r, x0, { ...o, maxIter: 80 });
    const end = p[p.length - 1];
    const same = found.find((f) => Math.abs(f.x[0] - end.x[0]) < 0.03 * (o.hi[0] - o.lo[0]) && Math.abs(f.x[1] - end.x[1]) < 0.03 * (o.hi[1] - o.lo[1]));
    if (same) { same.starts++; if (end.merit < same.merit) { same.x = end.x; same.merit = end.merit; } }
    else found.push({ x: end.x, merit: end.merit, starts: 1 });
  }
  return found.sort((a, b) => a.merit - b.merit);
}

/* ================================================================== tolerancing */

/** Small, fast, seedable random numbers (mulberry32) and a standard normal deviate. */
export function rng(seed: number) {
  let s = seed >>> 0;
  const u = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = () => { let a = 0; while (a === 0) a = u(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * u()); };
  return { u, normal };
}

/** Tolerances of the two-element lens of the tolerancing lab (each the ±2σ limit of a normal distribution). */
export interface Tolerances { radiusPct: number; thickness: number; gap: number; index: number; decenter: number }
export const DEFAULT_TOL: Tolerances = { radiusPct: 0.5, thickness: 0.05, gap: 0.05, index: 0.001, decenter: 0.05 };

/** Parameters of the two-element lens: radii, thicknesses, the air gap, indices and element decenters. */
export interface DoubletParams { R: [number, number, number, number]; t: [number, number]; gap: number; n: [number, number]; dec: [number, number]; decAng: [number, number] }

/**
 * Nominal design of the tolerancing lab: a strong positive N-BK7 lens (f₁ = 30 mm) and a strong
 * negative one (f₂ = −45 mm), 1 mm apart, bent so that their large spherical aberrations and comas
 * cancel; f ≈ 85 mm overall, f/8.5, ±1° field, stop at the first lens.
 */
export const TOL_DESIGN = { Y: 5, fieldDeg: 1, lambda: 0.00055, f1: 30, f2: -45, B1: -0.3, B2: 1.1 };
export function nominalDoublet(B1 = TOL_DESIGN.B1, B2 = TOL_DESIGN.B2, f1 = TOL_DESIGN.f1, f2 = TOL_DESIGN.f2): DoubletParams {
  const n = 1.5168;
  const [a1, a2] = bentCurvatures(f1, n, B1);
  const [b1, b2] = bentCurvatures(f2, n, B2);
  return { R: [1 / a1, 1 / a2, 1 / b1, 1 / b2], t: [5, 3], gap: 1, n: [n, n], dec: [0, 0], decAng: [0, 0] };
}

export function doubletSurfs(p: DoubletParams): PSurf[] {
  const z2 = p.t[0], z3 = z2 + p.gap, z4 = z3 + p.t[1];
  return [{ z: 0, c: 1 / p.R[0], n: p.n[0] }, { z: z2, c: 1 / p.R[1], n: 1 }, { z: z3, c: 1 / p.R[2], n: p.n[1] }, { z: z4, c: 1 / p.R[3], n: 1 }];
}

/**
 * Wavefront performance of a (possibly perturbed) two-element lens against the nominal image plane.
 * Decentering an element by δ makes each of its surfaces see the axial beam as off-axis, with
 * δĀ = −n c δ: on-axis coma ΔS_II = −A δĀ y Δ(u/n) (the single-surface stop-shift relation; third order, linear in δ).
 * Returns the mean Strehl over the fields 0, 0.7, 1, with and without refocusing (the compensator).
 */
export function doubletPerformance(p: DoubletParams, ref?: { imageZ: number; W020: number }) {
  const surfs = doubletSurfs(p);
  const field = Math.tan((TOL_DESIGN.fieldDeg * Math.PI) / 180);
  const r = seidel({ surfs, stopZ: 0, objZ: -Infinity, aperture: TOL_DESIGN.Y, field });
  const w = seidelToW(r.sums), L = TOL_DESIGN.lambda;
  // decenter coma, surface by surface
  let cx = 0, cy = 0, n = 1;
  surfs.forEach((s, i) => {
    const el = i < 2 ? 0 : 1, y = r.marg.y[i], dUn = r.marg.u2[i] / s.n - r.marg.u[i] / n;
    const dAbar = -n * s.c * p.dec[el];
    const dS2 = -r.A[i] * dAbar * y * dUn;
    cx += (dS2 / 2) * Math.cos(p.decAng[el]); cy += (dS2 / 2) * Math.sin(p.decAng[el]);
    n = s.n;
  });
  const base: SeidelW = { W040: w.W040 / L, W131: w.W131 / L, W222: w.W222 / L, W220: w.W220 / L, comaX: cx / L, comaY: cy / L };
  const fields = [0, 0.7, 1];
  const best = bestFocusW020(base, fields);
  // the fixed image plane sits where the nominal lens is best focused. A focus shift δz of the paraxial
  // image behind that plane is the defocus W020 = −u′² δz / 2 (Welford's sign convention)
  const W020fixed = ref ? (-r.uImage * r.uImage * (r.imageZ - ref.imageZ)) / 2 / L + ref.W020 : best;
  const strehl = (W020: number) => fields.reduce((s, H) => s + marechal(seidelRms({ ...base, W020 }, H)), 0) / fields.length;
  const rmsAt = (W020: number) => Math.sqrt(fields.reduce((s, H) => s + seidelRms({ ...base, W020 }, H) ** 2, 0) / fields.length);
  return { strehlFixed: strehl(W020fixed), strehlComp: strehl(best), rmsFixed: rmsAt(W020fixed), rmsComp: rmsAt(best), imageZ: r.imageZ, W020best: best, efl: efl(surfs), focusShift: ((best - W020fixed) * L * -2) / (r.uImage * r.uImage) };
}
/** Reference focus of the nominal design (its paraxial image and best-focus defocus). */
export function nominalRef() { const P = doubletPerformance(nominalDoublet()); return { imageZ: P.imageZ, W020: P.W020best }; }

/** Draw one perturbed build. Each tolerance is a ±2σ limit. */
export function perturb(nom: DoubletParams, tol: Tolerances, g: ReturnType<typeof rng>, scale = 1): DoubletParams {
  const N = () => (g.normal() * scale) / 2;
  return {
    R: nom.R.map((R) => R * (1 + (N() * tol.radiusPct) / 100)) as DoubletParams['R'],
    t: nom.t.map((t) => t + N() * tol.thickness) as DoubletParams['t'],
    gap: nom.gap + N() * tol.gap,
    n: nom.n.map((n) => n + N() * tol.index) as DoubletParams['n'],
    dec: [Math.abs(N() * tol.decenter), Math.abs(N() * tol.decenter)],
    decAng: [2 * Math.PI * g.u(), 2 * Math.PI * g.u()],
  };
}

/** Monte Carlo over `trials` builds; Strehl values with and without the focus compensator. */
export function monteCarlo(tol: Tolerances, trials: number, seed = 1, scale = 1) {
  const nom = nominalDoublet(), ref = nominalRef(), g = rng(seed);
  const fixed: number[] = [], comp: number[] = [];
  for (let i = 0; i < trials; i++) {
    const p = doubletPerformance(perturb(nom, tol, g, scale), ref);
    fixed.push(p.strehlFixed); comp.push(p.strehlComp);
  }
  const yieldOf = (a: number[], s = 0.8) => a.filter((v) => v >= s).length / a.length;
  return { fixed, comp, yieldFixed: yieldOf(fixed), yieldComp: yieldOf(comp), nominal: doubletPerformance(nom, ref) };
}

/** Sensitivity: mean-square wavefront error added by each tolerance alone at its limit (waves², with refocus). */
export function sensitivities(tol: Tolerances) {
  const nom = nominalDoublet(), ref = nominalRef(), v0 = doubletPerformance(nom, ref).rmsComp ** 2;
  const one = (p: DoubletParams, comp = true) => { const q = doubletPerformance(p, ref); return Math.max(0, (comp ? q.rmsComp : q.rmsFixed) ** 2 - v0); };
  const scaleR = (k: number) => { const R = nom.R.slice() as DoubletParams['R']; R[k] *= 1 + tol.radiusPct / 100; return { ...nom, R }; };
  return [
    { label: 'radius R₁', comp: one(scaleR(0)), fixed: one(scaleR(0), false) },
    { label: 'radius R₂', comp: one(scaleR(1)), fixed: one(scaleR(1), false) },
    { label: 'radius R₃', comp: one(scaleR(2)), fixed: one(scaleR(2), false) },
    { label: 'radius R₄', comp: one(scaleR(3)), fixed: one(scaleR(3), false) },
    { label: 'thickness', comp: one({ ...nom, t: [nom.t[0] + tol.thickness, nom.t[1]] }), fixed: one({ ...nom, t: [nom.t[0] + tol.thickness, nom.t[1]] }, false) },
    { label: 'air gap', comp: one({ ...nom, gap: nom.gap + tol.gap }), fixed: one({ ...nom, gap: nom.gap + tol.gap }, false) },
    { label: 'index', comp: one({ ...nom, n: [nom.n[0] + tol.index, nom.n[1]] }), fixed: one({ ...nom, n: [nom.n[0] + tol.index, nom.n[1]] }, false) },
    { label: 'decenter', comp: one({ ...nom, dec: [tol.decenter, 0] }), fixed: one({ ...nom, dec: [tol.decenter, 0] }, false) },
  ];
}

/** Histogram counts of values in [lo, hi) with `bins` bins. */
export function histogram(v: number[], bins: number, lo = 0, hi = 1): number[] {
  const h = new Array(bins).fill(0);
  for (const x of v) h[Math.min(bins - 1, Math.max(0, Math.floor(((x - lo) / (hi - lo)) * bins)))]++;
  return h;
}

/* ================================================================== correction collar */

/**
 * Exact wavefront error (waves RMS) added by a cover-glass thickness error dt (mm) of index n in a dry
 * objective of numerical aberture NA, after the best refocus: OPD(θ) = dt (n cosθ_g − cosθ) with
 * sinθ = n sinθ_g, fitted by piston + a refocus (∝ cosθ) over a pupil uniform in sinθ.
 */
export function coverslipRms(NA: number, dt: number, n = 1.523, lambdaMm = 0.00055, N = 200): number {
  // sample the pupil in ρ = sinθ / NA with area weights ρ dρ
  const rows: { w: number; f: number; c: number }[] = [];
  for (let i = 0; i < N; i++) {
    const rho = (i + 0.5) / N, s = NA * rho, ct = Math.sqrt(1 - s * s), cg = Math.sqrt(1 - (s * s) / (n * n));
    rows.push({ w: rho, f: dt * (n * cg - ct), c: ct });
  }
  // weighted least squares on the basis {1, cosθ}
  let S = 0, Sc = 0, Scc = 0, Sf = 0, Sfc = 0;
  for (const r of rows) { S += r.w; Sc += r.w * r.c; Scc += r.w * r.c * r.c; Sf += r.w * r.f; Sfc += r.w * r.f * r.c; }
  const det = S * Scc - Sc * Sc, a = (Sf * Scc - Sfc * Sc) / det, b = (S * Sfc - Sc * Sf) / det;
  let v = 0;
  for (const r of rows) v += r.w * (r.f - a - b * r.c) ** 2;
  return Math.sqrt(v / S) / lambdaMm;
}

/** Third-order spherical aberration W040 of a plane plate (thickness t, index n) in a beam of slope u: t(n²−1)u⁴/(8n³). */
export const plateW040 = (t: number, n: number, u: number) => (t * (n * n - 1) * u ** 4) / (8 * n ** 3);

/* ================================================================== digital correction */

/** Radial distortion model r_d = r (1 + k r²), and its inverse by Newton iteration. */
export const distort = (r: number, k: number) => r * (1 + k * r * r);
export function undistort(rd: number, k: number): number {
  let r = rd;
  for (let i = 0; i < 30; i++) { const f = r * (1 + k * r * r) - rd, d = 1 + 3 * k * r * r; r -= f / d; }
  return r;
}

/**
 * MTF of a defocused lens (approximation): the diffraction-limited MTF of a circular pupil times the
 * geometric transfer function of a uniform blur disk, 2J₁(πdν)/(πdν), which changes sign. ν in cycles/mm,
 * νc the cutoff, d the blur-disk diameter (mm). Signed (negative = contrast reversed).
 */
export function defocusOtf(nu: number, nuC: number, d: number, j1: (x: number) => number): number {
  const s = Math.min(1, Math.abs(nu) / nuC);
  const diff = (2 / Math.PI) * (Math.acos(s) - s * Math.sqrt(1 - s * s));
  const x = Math.PI * d * nu;
  const geo = Math.abs(x) < 1e-9 ? 1 : (2 * j1(x)) / x;
  return diff * geo;
}

/** Transfer function after a Wiener filter with noise-to-signal power ratio nsr: |H|²/(|H|² + nsr). */
export const wienerTransfer = (H: number, nsr: number) => (H * H) / (H * H + nsr);
