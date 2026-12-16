/**
 * Light-sheet physics. A cylindrical lens focuses a Gaussian beam in one direction only (z, the depth
 * axis of the detection objective), so the sheet is a 1D Gaussian beam propagating along x:
 *   w(x) = w0 √(1 + (x/x_R)²),  x_R = π w0² n / λ,  I(x, z) = (w0 / w(x)) · exp(−2z² / w(x)²).
 * A thin sheet is only thin over a short length: the usable field of view (2 x_R) grows as w0².
 * A scanned Bessel beam has a thin, long core but side lobes whose time-averaged sheet has heavy tails.
 */

export const LS = { lambdaUm: 0.488, n: 1.333, detNA: 0.5, fovUm: 200 };

export const rayleighRange = (w0Um: number, lambdaUm = LS.lambdaUm, n = LS.n) => (Math.PI * w0Um * w0Um * n) / lambdaUm;
export const sheetWaist = (x: number, w0: number, xR: number) => w0 * Math.sqrt(1 + (x / xR) ** 2);
/** Sheet intensity at (x along the sheet, z across it), peak 1 at the waist. */
export function gaussianSheet(x: number, z: number, w0: number) {
  const w = sheetWaist(x, w0, rayleighRange(w0));
  return (w0 / w) * Math.exp((-2 * z * z) / (w * w));
}
/** Sheet thickness (FWHM) at position x. */
export const sheetFWHM = (x: number, w0: number) => sheetWaist(x, w0, rayleighRange(w0)) * Math.sqrt(2 * Math.LN2);
/** Depth of field of the detection objective (λn/NA²), µm. */
export const detectionDOF = (na = LS.detNA, lambdaUm = 0.52, n = LS.n) => (lambdaUm * n) / (na * na);

/** Bessel J0, accurate to ~1e-3 (series below 8, asymptotic above). */
export function besselJ0(x: number) {
  const ax = Math.abs(x);
  if (ax < 8) {
    let term = 1, sum = 1;
    for (let k = 1; k < 40; k++) { term *= -(ax * ax) / (4 * k * k); sum += term; if (Math.abs(term) < 1e-12) break; }
    return sum;
  }
  const z = 8 / ax, y = z * z, xx = ax - 0.785398164;
  const p = 1 + y * (-0.1098628627e-2 + y * (0.2734510407e-4 + y * (-0.2073370639e-5 + y * 0.2093887211e-6)));
  const q = -0.1562499995e-1 + y * (0.1430488765e-3 + y * (-0.6911147651e-5 + y * (0.7621095161e-6 - y * 0.934935152e-7)));
  return Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * p - z * Math.sin(xx) * q);
}

/** Time-averaged profile across z of a Bessel beam (first-zero radius `coreUm`) scanned along y over ±spanUm; peak 1. */
export function besselSheetProfile(zs: number[], coreUm = 0.6, spanUm = 50) {
  const kr = 2.405 / coreUm, dy = 0.02;
  const raw = zs.map((z) => { let s = 0; for (let y = -spanUm; y <= spanUm; y += dy) s += besselJ0(kr * Math.hypot(y, z)) ** 2; return s * dy; });
  const p0 = (() => { let s = 0; for (let y = -spanUm; y <= spanUm; y += dy) s += besselJ0(kr * Math.abs(y)) ** 2; return s * dy; })();
  return raw.map((v) => v / p0);
}

/** Fraction of the excitation energy within ±halfUm of the sheet center (on a profile sampled at zs). */
export function energyWithin(zs: number[], prof: number[], halfUm: number) {
  let inn = 0, all = 0;
  zs.forEach((z, i) => { all += prof[i]; if (Math.abs(z) <= halfUm) inn += prof[i]; });
  return inn / all;
}

export interface Bead { x: number; y: number; z: number; b: number }
/** Random fluorescent objects through a thick sample: x along the sheet, y across the camera, z depth (µm). */
export function beadSample(n = 320, depthUm = 30, seed = 3): Bead[] {
  let s = seed >>> 0;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return Array.from({ length: n }, () => ({ x: (r() - 0.5) * LS.fovUm, y: (r() - 0.5) * LS.fovUm * 0.5, z: (r() - 0.5) * 2 * depthUm, b: 0.6 + 0.8 * r() }));
}

/**
 * Camera image (nx × ny) of the beads: each bead is excited by `exc(x, z)` and blurred by the defocus of
 * the detection objective (focused at z = 0); total light from a bead is conserved by the blur.
 */
export function cameraImage(beads: Bead[], exc: (x: number, z: number) => number, nx = 160, ny = 80) {
  const img = new Float64Array(nx * ny), px = LS.fovUm / nx;
  const tanA = LS.detNA / Math.sqrt(LS.n * LS.n - LS.detNA * LS.detNA), s0 = 1.1; // object radius-ish, µm
  for (const bd of beads) {
    const e = exc(bd.x, bd.z) * bd.b;
    if (e < 1e-4) continue;
    const sig = Math.hypot(s0, 0.5 * tanA * bd.z) / px, amp = e / (2 * Math.PI * sig * sig);
    const cx = bd.x / px + nx / 2, cy = bd.y / px + ny / 2, R = Math.ceil(3 * sig);
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(ny - 1, Math.ceil(cy + R)); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(nx - 1, Math.ceil(cx + R)); x++)
        img[y * nx + x] += amp * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * sig * sig));
  }
  return img;
}

/**
 * Fraction of the fluorescence excited at position x (in a uniformly labeled sample ±depthUm thick)
 * that comes from within the detection depth of field: the rest is out-of-focus haze.
 */
export function inFocusFraction(exc: (x: number, z: number) => number, x: number, depthUm = 30) {
  const half = detectionDOF() / 2, dz = 0.02;
  let inn = 0, all = 0;
  for (let z = -depthUm; z <= depthUm; z += dz) { const e = exc(x, z); all += e; if (Math.abs(z) <= half) inn += e; }
  return all > 0 ? inn / all : 0;
}

/** Linear interpolation of a profile sampled at evenly spaced zs. */
export function interpProfile(zs: number[], prof: number[], z: number) {
  const dz = zs[1] - zs[0], t = (z - zs[0]) / dz;
  if (t <= 0) return prof[0];
  if (t >= zs.length - 1) return prof[zs.length - 1];
  const k = Math.floor(t);
  return prof[k] + (t - k) * (prof[k + 1] - prof[k]);
}
