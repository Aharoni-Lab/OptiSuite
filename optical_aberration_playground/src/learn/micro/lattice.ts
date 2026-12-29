/**
 * Long, thin light sheets from a pattern in the back pupil of the illumination objective.
 *
 * A point of the pupil at (ky, kz), in units of NA, is a plane wave tilted by that much. Along the direction
 * of travel x its phase runs as kx = √(n² − ky² − kz²), so waves with the same tilt (a ring) keep the same
 * pattern for all x, and a ring of finite width NA_out − NA_in keeps it over a length set by that width.
 *   Gaussian sheet: a line at ky = 0.   Bessel: the full ring.   Lattice: a few spots of the ring.
 * Moving the pattern quickly along y averages out the interference between different ky, so the time-averaged
 * sheet is the sum over ky of |E(x, z)|². Scalar model, 488 nm in water. Every pupil here is even in ky and
 * kz, so only the positive halves are stored, with their multiplicity.
 */
import { LS } from './lightsheet';

export type SheetKind = 'gaussian' | 'bessel' | 'hex' | 'square';
/** One value of ky: `m` = 2 if −ky is there too; `s` holds [kz ≥ 0, amplitude including the mirror image]. */
export interface Col { ky: number; m: number; s: [number, number][] }
export interface SheetSpec { kind: SheetKind; na: number; ring: number }

const K = (2 * Math.PI) / LS.lambdaUm, N0 = LS.n;
/** Spacing of ky for the Bessel ring: the pattern repeats only every λ/DKY = 24 µm. */
const DKY = 0.02, DKZ = 0.005;
/** Height of each lattice spot in the pupil (Gaussian σ, NA units): sets how tall the lattice is in z. */
const SPOT = 0.15;

const samples = (top: number, amp: (kz: number) => number): [number, number][] =>
  Array.from({ length: Math.ceil(top / DKZ) }, (_, i) => (i + 0.5) * DKZ).map((kz): [number, number] => [kz, 2 * amp(kz)]).filter(([, a]) => a > 1e-4);

/** `na`: outer NA of the ring, or the 1/e half-height of the line for a Gaussian sheet. `ring`: ring width in NA. */
export function sheetPupil({ kind, na, ring }: SheetSpec): Col[] {
  if (kind === 'gaussian') return [{ ky: 0, m: 1, s: samples(Math.min(3 * na, 1.2), (kz) => Math.exp(-((kz / na) ** 2))) }];
  const inner = na - ring, r = na - ring / 2;
  const inRing = (ky: number, kz: number) => { const q = Math.hypot(ky, kz); return q <= na && q >= inner; };
  if (kind === 'bessel') {
    return Array.from({ length: Math.floor(na / DKY) + 1 }, (_, i) => i * DKY)
      .map((ky) => ({ ky, m: ky ? 2 : 1, s: samples(na, (kz) => (inRing(ky, kz) ? 1 : 0)) })).filter((c) => c.s.length > 0);
  }
  const spot = (ky: number, m: number, c: number): Col => ({ ky, m, s: samples(na, (kz) => (inRing(ky, kz) ? Math.exp(-((kz - c) ** 2) / (2 * SPOT * SPOT)) + Math.exp(-((kz + c) ** 2) / (2 * SPOT * SPOT)) : 0) / (c ? 1 : 2)) });
  return kind === 'square' ? [spot(0, 1, r), spot(r, 2, 0)] : [spot(0, 1, r), spot(r * Math.cos(Math.PI / 6), 2, r / 2)];
}
/** Two crossing plane waves: stripes that never change along x. */
export const twoBeams = (na: number): Col[] => [{ ky: 0, m: 1, s: [[na, 2]] }];

/** Field of one column at (x along the sheet, z across it), µm. */
function field(c: Col, x: number, z: number): [number, number] {
  let re = 0, im = 0;
  for (const [kz, a] of c.s) {
    const p = K * (Math.sqrt(N0 * N0 - kz * kz - c.ky * c.ky) - N0) * x, v = a * Math.cos(K * kz * z);
    re += v * Math.cos(p); im += v * Math.sin(p);
  }
  return [re, im];
}
/** Time average while the pattern is swept along y. */
export const swept = (P: Col[], x: number, z: number) => P.reduce((t, c) => { const [a, b] = field(c, x, z); return t + c.m * (a * a + b * b); }, 0);
/** One instant, with the pattern at rest. */
export function frozen(P: Col[], x: number, y: number, z: number) {
  let re = 0, im = 0;
  for (const c of P) { const [a, b] = field(c, x, z), w = c.m * Math.cos(K * c.ky * y); re += w * a; im += w * b; }
  return re * re + im * im;
}

const fill = (nx: number, ny: number, f: (i: number, j: number) => number) => { const d = new Float64Array(nx * ny); let mx = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) mx = Math.max(mx, (d[j * nx + i] = f(i, j))); return d.map((v) => v / mx); };
/** Grid coordinate: n points from −h to h. */
const g = (i: number, n: number, h: number) => -h + (2 * h * i) / (n - 1);
/** Side view (x to the right, z up), peak 1. Even in x and z, so only a quarter is computed. */
export function sideView(P: Col[], halfX: number, halfZ: number, moving = true, nx = 121, nz = 81) {
  const q = new Map<number, number>();
  return fill(nx, nz, (i, j) => {
    const a = Math.min(i, nx - 1 - i), b = Math.min(j, nz - 1 - j), k = b * nx + a;
    let v = q.get(k);
    if (v === undefined) { v = moving ? swept(P, g(a, nx, halfX), g(b, nz, halfZ)) : frozen(P, g(a, nx, halfX), 0, g(b, nz, halfZ)); q.set(k, v); }
    return v;
  });
}
/** What you would see looking along the beam (y to the right, z up) at x = 0, peak 1. */
export function endView(P: Col[], half: number, moving: boolean, n = 101) {
  const F = P.map((c) => Array.from({ length: n }, (_, j) => field(c, 0, g(j, n, half))[0]));
  const cy = P.map((c) => Array.from({ length: n }, (_, i) => c.m * Math.cos(K * c.ky * g(i, n, half))));
  return fill(n, n, (i, j) => (moving ? P.reduce((t, c, k) => t + c.m * F[k][j] ** 2, 0) : P.reduce((t, _, k) => t + cy[k][i] * F[k][j], 0) ** 2));
}

/** Where a function that starts above half its value at 0 first falls below half. */
function halfWidth(f: (u: number) => number, du: number, max: number) {
  const h = f(0) / 2;
  let a = 0, u = du;
  while (u < max && f(u) > h) { a = u; u += du; }
  if (u >= max) return max;
  for (let k = 0; k < 12; k++) { const m = (a + u) / 2; if (f(m) > h) a = m; else u = m; }
  return u;
}

/** Detection objective of a lattice light-sheet microscope: NA 1.1 dipping into water, green emission. */
export const DET = { na: 1.1, lambdaUm: 0.52 };
/** Axial response of that objective for a point: sinc²(z(n − √(n² − NA²))/λ). */
export function detection(z: number) { const u = (Math.PI * z * (N0 - Math.sqrt(N0 * N0 - DET.na ** 2))) / DET.lambdaUm; return Math.abs(u) < 1e-6 ? 1 : (Math.sin(u) / u) ** 2; }
export const DET_FWHM = 2 * halfWidth(detection, 0.02, 5);

/** Length (FWHM along x) of a Gaussian sheet with the given FWHM thickness: 2√3 x_R, with w0 = FWHM/√(2 ln 2). */
export const gaussianLength = (fwhm: number) => (2 * Math.sqrt(3) * Math.PI * N0 * fwhm * fwhm) / (2 * Math.LN2 * LS.lambdaUm);

export interface SheetStats { thickness: number; length: number; side: number; inFocus: number; recorded: number; peak: number }
/** `peak`: brightest spot at one instant over the time average, for a field `fieldUm` wide in y. */
export function sheetStats(P: Col[], kind: SheetKind, fieldUm = 50): SheetStats {
  const p0 = swept(P, 0, 0), prof = (z: number) => swept(P, 0, z) / p0;
  const dz = 0.03, half = halfWidth(prof, dz, 10);
  let all = 0, inn = 0, side = 0, prev = 1, rising = false;
  for (let z = 0; z <= 15; z += dz) {
    const v = prof(z), w = z ? 1 : 0.5;
    all += w * v; if (z <= DET_FWHM / 2) inn += w * v;
    if (v > prev + 1e-9) rising = true;
    if (rising) side = Math.max(side, v);
    prev = v;
  }
  const E = P.map((c) => field(c, 0, 0)[0]);
  const coherent = P.reduce((t, c, i) => t + c.m * E[i], 0) ** 2 / p0;
  return {
    thickness: 2 * half, length: 2 * halfWidth((x) => swept(P, x, 0) / p0, 0.5, 300), side, inFocus: inn / all,
    recorded: 2 * halfWidth((z) => prof(z) * detection(z), 0.02, 5),
    peak: kind === 'gaussian' ? 1 : kind === 'bessel' ? (coherent * fieldUm * DKY) / LS.lambdaUm : coherent,
  };
}
