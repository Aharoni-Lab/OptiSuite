/**
 * Pure math for the lens-types chapter: the aspheric sag equation, an exact meridional (2D) ray
 * trace through rotationally symmetric conic/aspheric surfaces, best-focus and RMS-spot metrics,
 * a numerical search for the best conic constant, Gaussian-beam footprints behind cylindrical
 * lenses, and a few closed-form lens formulas. Lengths in millimeters unless stated otherwise.
 */

/** Refractive index of N-BK7 at the helium d line (587.6 nm). */
export const N_BK7 = 1.5168;

/* ------------------------------------------------------------------ surfaces */

/** A refracting surface of revolution. Vertex at axial position z, vertex curvature c = 1/R,
 *  conic constant k, even aspheric terms a4 r⁴ + a6 r⁶; n is the index of the medium after it. */
export interface Surface { z: number; c: number; k?: number; a4?: number; a6?: number; n: number }

/** Sag z(r) = c r² / (1 + √(1 − (1+k) c² r²)) + a4 r⁴ + a6 r⁶. NaN where the conic does not exist. */
export function sag(r: number, c: number, k = 0, a4 = 0, a6 = 0): number {
  const r2 = r * r, q = 1 - (1 + k) * c * c * r2;
  if (q < 0) return NaN;
  return (c * r2) / (1 + Math.sqrt(q)) + a4 * r2 * r2 + a6 * r2 * r2 * r2;
}

/** Slope dz/dr of the sag: c r / √(1 − (1+k) c² r²) + 4 a4 r³ + 6 a6 r⁵. */
export function sagSlope(r: number, c: number, k = 0, a4 = 0, a6 = 0): number {
  const q = 1 - (1 + k) * c * c * r * r;
  if (q <= 0) return NaN;
  return (c * r) / Math.sqrt(q) + 4 * a4 * r ** 3 + 6 * a6 * r ** 5;
}

/** Name of the conic for a conic constant k. */
export function conicName(k: number): string {
  if (Math.abs(k) < 1e-9) return 'sphere';
  if (Math.abs(k + 1) < 1e-9) return 'paraboloid';
  if (k < -1) return 'hyperboloid';
  if (k < 0) return 'prolate ellipsoid';
  return 'oblate ellipsoid';
}

/* ------------------------------------------------------------------ ray trace */

/** A ray in the meridional plane: position (z, y) and unit direction (dz, dy). */
export interface Ray { z: number; y: number; dz: number; dy: number }

/** Vector Snell's law. d is the unit direction, (nz, ny) a unit normal (either side). Null on TIR. */
export function refract2(dz: number, dy: number, nz: number, ny: number, n1: number, n2: number): [number, number] | null {
  let c = -(nz * dz + ny * dy);
  if (c < 0) { nz = -nz; ny = -ny; c = -c; }
  const eta = n1 / n2, s = 1 - eta * eta * (1 - c * c);
  if (s < 0) return null;
  const f = eta * c - Math.sqrt(s);
  const oz = eta * dz + f * nz, oy = eta * dy + f * ny, L = Math.hypot(oz, oy);
  return [oz / L, oy / L];
}

/** Intersect a ray with a surface (Newton iteration on the sag). Returns the ray parameter or NaN. */
export function intersect(ray: Ray, s: Surface): number {
  const { c, k = 0, a4 = 0, a6 = 0 } = s;
  let t = (s.z - ray.z) / ray.dz;
  if (c === 0 && a4 === 0 && a6 === 0) return t;
  for (let i = 0; i < 40; i++) {
    const y = ray.y + t * ray.dy;
    const g = ray.z + t * ray.dz - s.z - sag(y, c, k, a4, a6);
    const dg = ray.dz - sagSlope(y, c, k, a4, a6) * ray.dy;
    if (!isFinite(g) || !isFinite(dg) || dg === 0) return NaN;
    const step = g / dg;
    t -= step;
    if (Math.abs(step) < 1e-13) return t;
  }
  return t;
}

export interface TraceResult { pts: [number, number][]; ray: Ray | null }

/** Exact trace of a meridional ray through a sequence of surfaces, starting in a medium of index n0. */
export function traceSystem(surfs: Surface[], ray0: Ray, n0 = 1): TraceResult {
  const pts: [number, number][] = [[ray0.z, ray0.y]];
  let r = { ...ray0 }, n = n0;
  for (const s of surfs) {
    const t = intersect(r, s);
    if (!isFinite(t) || t < -1e-9) return { pts, ray: null };
    const z = r.z + t * r.dz, y = r.y + t * r.dy;
    const m = sagSlope(y, s.c, s.k, s.a4, s.a6);
    if (!isFinite(m)) return { pts, ray: null };
    const L = Math.hypot(1, m);
    const d = refract2(r.dz, r.dy, 1 / L, -m / L, n, s.n);
    pts.push([z, y]);
    if (!d) return { pts, ray: null };
    r = { z, y, dz: d[0], dy: d[1] }; n = s.n;
  }
  return { pts, ray: r };
}

/** A traced ray with its pupil height and its weight in the pupil average. */
export interface BundleRay { h: number; w: number; trace: TraceResult }

/**
 * A fan of rays from a collimated beam of semi-diameter `semi`, entering at field angle `angleDeg`.
 * On axis the fan is one-sided (h ≥ 0) and weighted by h, so averages are over the full circular
 * pupil (each meridional ray stands for a ring). Off axis it is a uniformly weighted meridional fan.
 */
export function traceBundle(surfs: Surface[], semi: number, nRays = 32, angleDeg = 0, zStart = -10): BundleRay[] {
  const a = (angleDeg * Math.PI) / 180, dz = Math.cos(a), dy = Math.sin(a);
  const out: BundleRay[] = [];
  const onAxis = angleDeg === 0;
  for (let i = 0; i < nRays; i++) {
    const h = onAxis ? (semi * (i + 0.5)) / nRays : semi * (-1 + (2 * (i + 0.5)) / nRays);
    // aim each ray so it crosses the first vertex plane at height h
    const y0 = h - (surfs[0].z - zStart) * Math.tan(a);
    out.push({ h, w: onAxis ? h : 1, trace: traceSystem(surfs, { z: zStart, y: y0, dz, dy }) });
  }
  return out;
}

/** Final rays as lines y(Z) = y0 + u Z, with their weights; rays lost (TIR, missed surface) dropped. */
function lines(b: BundleRay[]) {
  return b.filter((r) => r.trace.ray && Math.abs(r.trace.ray.dz) > 1e-9).map((r) => {
    const R = r.trace.ray!, u = R.dy / R.dz;
    return { y0: R.y - u * R.z, u, w: r.w };
  });
}

export interface FocusMetrics { z: number; rms: number; spread: number; paraxial: number; marginal: number; lost: number }

/**
 * Best focus and RMS spot radius. about = 'axis' minimizes the RMS distance from the axis (on-axis
 * beams); 'centroid' minimizes the RMS spread about the centroid (off-axis fans). Also returns the
 * axial crossings of the innermost (≈ paraxial) and outermost (marginal) rays and their spread.
 */
export function focusMetrics(b: BundleRay[], about: 'axis' | 'centroid' = 'axis'): FocusMetrics {
  const L = lines(b), lost = b.length - L.length;
  if (L.length < 2) return { z: NaN, rms: Infinity, spread: Infinity, paraxial: NaN, marginal: NaN, lost };
  const W = L.reduce((s, l) => s + l.w, 0);
  let Z: number;
  if (about === 'axis') {
    Z = -L.reduce((s, l) => s + l.w * l.y0 * l.u, 0) / L.reduce((s, l) => s + l.w * l.u * l.u, 0);
  } else {
    const my = L.reduce((s, l) => s + l.w * l.y0, 0) / W, mu = L.reduce((s, l) => s + l.w * l.u, 0) / W;
    Z = -L.reduce((s, l) => s + l.w * (l.y0 - my) * (l.u - mu), 0) / L.reduce((s, l) => s + l.w * (l.u - mu) ** 2, 0);
  }
  const rms = rmsAt(b, Z, about);
  const cross = L.filter((l) => Math.abs(l.u) > 1e-12).map((l) => -l.y0 / l.u);
  // innermost and outermost by pupil height among surviving rays
  const kept = b.filter((r) => r.trace.ray && Math.abs(r.trace.ray.dz) > 1e-9);
  const byH = kept.map((r, i) => ({ h: Math.abs(r.h), l: L[i] })).sort((p, q) => p.h - q.h);
  const zc = (l: { y0: number; u: number }) => (Math.abs(l.u) > 1e-12 ? -l.y0 / l.u : NaN);
  return { z: Z, rms, spread: cross.length ? Math.max(...cross) - Math.min(...cross) : NaN, paraxial: zc(byH[0].l), marginal: zc(byH[byH.length - 1].l), lost };
}

/** RMS spot radius (or RMS spread about the centroid) in the plane z = Z. */
export function rmsAt(b: BundleRay[], Z: number, about: 'axis' | 'centroid' = 'axis'): number {
  const L = lines(b);
  if (!L.length) return Infinity;
  const W = L.reduce((s, l) => s + l.w, 0);
  const ys = L.map((l) => l.y0 + l.u * Z);
  const m = about === 'axis' ? 0 : L.reduce((s, l, i) => s + l.w * ys[i], 0) / W;
  return Math.sqrt(L.reduce((s, l, i) => s + l.w * (ys[i] - m) ** 2, 0) / W);
}

/* ------------------------------------------------------------------ singlets */

export interface SingletOpts {
  f?: number; n?: number; t?: number; k?: number; a4?: number; a6?: number;
  /** false: curved (aspheric) side toward the collimated beam; true: flat side first. */
  flatFirst?: boolean;
}

/** Plano-convex singlet of paraxial focal length f whose curved surface is a conic (plus a4, a6). */
export function planoConvex({ f = 50, n = N_BK7, t = 6, k = 0, a4 = 0, a6 = 0, flatFirst = false }: SingletOpts = {}): Surface[] {
  const R = (n - 1) * f;
  return flatFirst
    ? [{ z: 0, c: 0, n }, { z: t, c: -1 / R, k, a4, a6, n: 1 }]
    : [{ z: 0, c: 1 / R, k, a4, a6, n }, { z: t, c: 0, n: 1 }];
}

/** RMS spot radius at best focus of a plano-convex asphere, collimated beam of semi-diameter `semi`. */
export const singletRms = (o: SingletOpts, semi: number, nRays = 32) => focusMetrics(traceBundle(planoConvex(o), semi, nRays)).rms;

/** Numerical search for the conic constant that minimizes the on-axis RMS spot: coarse scan, then golden section. */
export function findBestK(o: SingletOpts, semi: number, lo = -6, hi = 2): { k: number; rms: number } {
  const F = (k: number) => { const v = singletRms({ ...o, k }, semi); return isFinite(v) ? v : Infinity; };
  const N = 120;
  let bi = 0, bv = Infinity;
  for (let i = 0; i <= N; i++) { const v = F(lo + ((hi - lo) * i) / N); if (v < bv) { bv = v; bi = i; } }
  let a = lo + ((hi - lo) * Math.max(0, bi - 1)) / N, b = lo + ((hi - lo) * Math.min(N, bi + 1)) / N;
  const g = (Math.sqrt(5) - 1) / 2;
  let x1 = b - g * (b - a), x2 = a + g * (b - a), f1 = F(x1), f2 = F(x2);
  for (let i = 0; i < 60; i++) {
    if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = b - g * (b - a); f1 = F(x1); }
    else { a = x1; x1 = x2; f1 = f2; x2 = a + g * (b - a); f2 = F(x2); }
  }
  const k = (a + b) / 2;
  return { k, rms: F(k) };
}

/** Two identical spherical plano-convex lenses (each 2f), curved sides toward the beam, a small gap apart. */
export function splitPair(f = 50, n = N_BK7, t = 5, gap = 1): Surface[] {
  const R = (n - 1) * 2 * f;
  return [
    { z: 0, c: 1 / R, n }, { z: t, c: 0, n: 1 },
    { z: t + gap, c: 1 / R, n }, { z: 2 * t + gap, c: 0, n: 1 },
  ];
}

/* ------------------------------------------------------------------ closed-form results */

/** Shape factor (Coddington) q = (R₂ + R₁)/(R₂ − R₁) = (c₁ + c₂)/(c₁ − c₂): +1 plano-convex with the curved side
 *  toward the light, 0 equiconvex, −1 flat side first; |q| > 1 meniscus. Radii may be ±Infinity. */
export const shapeFactor = (R1: number, R2: number) => { const c1 = 1 / R1, c2 = 1 / R2; return (c1 + c2) / (c1 - c2); };
/** Thin-lens shape factor of least spherical aberration for an object at infinity: q = 2(n² − 1)/(n + 2). */
export const bestShapeFactor = (n: number) => (2 * (n * n - 1)) / (n + 2);
/** Lensmaker's equation for a thin lens. */
export const thinLensPower = (n: number, R1: number, R2: number) => (n - 1) * (1 / R1 - 1 / R2);
/** Ball lens of diameter D: effective focal length nD / (4(n − 1)) from the center, back focal length EFL − D/2. */
export const ballLens = (D: number, n: number) => { const efl = (n * D) / (4 * (n - 1)); return { efl, bfl: efl - D / 2 }; };
/** Conic constant of the surface that focuses collimated light from air to a point inside glass of index n (ellipsoid). */
export const ellipsoidK = (n: number) => -1 / (n * n);
/** Conic constant of the exit surface that focuses collimated light inside glass to a point in air (hyperboloid). */
export const hyperboloidK = (n: number) => -n * n;
/** Focal length of a diffractive lens (metalens, zone plate) at λ, designed for f0 at λ0: f ∝ 1/λ. */
export const diffractiveFocal = (f0: number, lam0: number, lam: number) => (f0 * lam0) / lam;
/** Power of a sphero-cylindrical (toric) lens in the meridian θ: P = S + C sin²(θ − axis). Angles in degrees. */
export const toricPower = (S: number, C: number, axisDeg: number, thetaDeg: number) => S + C * Math.sin(((thetaDeg - axisDeg) * Math.PI) / 180) ** 2;
/** Fresnel-lens profile: the sag with whole steps of height `step` removed; `collapse` 0 (full lens) … 1 (Fresnel). */
export const fresnelProfile = (r: number, R: number, step: number, collapse = 1) => { const s = sag(r, 1 / R); return s - collapse * step * Math.floor(s / step); };
/** Axicon of apex half-angle deviation β: Bessel core radius (first zero) 2.405/(k sin β) and line-focus length D/(2 tan β). */
export const axicon = (n: number, alphaDeg: number, D: number, lam: number) => {
  const a = (alphaDeg * Math.PI) / 180, beta = Math.asin(n * Math.sin(a)) - a; // ray deviation by a thin prism of wedge angle α
  return { beta, core: 2.405 / ((2 * Math.PI / lam) * Math.sin(beta)), zmax: D / 2 / Math.tan(beta) };
};

/* ------------------------------------------------------------------ cylindrical lenses */

/** 1/e² radius of a collimated Gaussian beam (waist w0 at the lens) a distance z behind a thin lens of focal length f. */
export function gaussianWidth(z: number, w0: number, f: number, lam: number): number {
  const zR = (Math.PI * w0 * w0) / lam, a = isFinite(f) ? 1 - z / f : 1;
  return w0 * Math.sqrt(a * a + (z / zR) ** 2);
}

/** Beam footprint (1/e² semi-axes) behind a cylindrical lens with power in x (fx) and optionally a second, crossed one in y (fy). */
export function cylFootprint(z: number, o: { w0: number; fx: number; fy?: number; lam: number }) {
  return { wx: gaussianWidth(z, o.w0, o.fx, o.lam), wy: gaussianWidth(z, o.w0, o.fy ?? Infinity, o.lam) };
}
