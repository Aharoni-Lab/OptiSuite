/** Physics behind the guided lessons (src/learn/walks). Pure functions, checked in tests/walks.test.ts. */
import type { PupilFn } from '../maps';

export type P2 = [number, number];
const TAU = 2 * Math.PI;

/* ---------- wavefront and rays ---------- */

/** Shapes W(ρ) along one slice of the pupil, −1 ≤ ρ ≤ 1, for an amount of 1. */
export const SLICE = {
  defocus: (r: number) => r * r,
  spherical: (r: number) => r ** 4,
  coma: (r: number) => r ** 3,
} as const;
export type SliceId = keyof typeof SLICE;

/**
 * A converging wave drawn to scale in pixels: focus F, radius R, half-angle a0 of the cone, and an exaggerated
 * wavefront error w(ρ) in pixels, positive toward the focus. Returns the point on the wave and where its normal
 * crosses the image plane.
 */
export function waveRay(F: P2, R: number, a0: number, w: (rho: number) => number, rho: number) {
  const at = (q: number): P2 => { const a = q * a0, r = R - w(q); return [F[0] - r * Math.cos(a), F[1] - r * Math.sin(a)]; };
  const e = 1e-4, p = at(rho), a = at(rho - e), b = at(rho + e);
  const tx = b[0] - a[0], ty = b[1] - a[1];
  const n: P2 = [-ty, tx]; // normal to the wave, pointing toward the image
  const k = (F[0] - p[0]) / n[0];
  return { p, ideal: at0(F, R, a0, rho), hit: p[1] + k * n[1] };
}
const at0 = (F: P2, R: number, a0: number, q: number): P2 => [F[0] - R * Math.cos(q * a0), F[1] - R * Math.sin(q * a0)];

/** Peak-to-valley and area-weighted RMS of a rotationally symmetric wavefront W(ρ). */
export function pvRms(W: (rho: number) => number, n = 2000) {
  let s = 0, s2 = 0, a = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const r = (i + 0.5) / n, w = W(r); s += w * r; s2 += w * w * r; a += r; lo = Math.min(lo, w); hi = Math.max(hi, w); }
  const mean = s / a;
  return { pv: hi - lo, mean, rms: Math.sqrt(Math.max(0, s2 / a - mean * mean)) };
}
export const strehl = (rmsWaves: number) => Math.exp(-((TAU * rmsWaves) ** 2));

/* ---------- arrows that add up (phasors) ---------- */

/** Head-to-tail chain of unit arrows with the given phases (in turns); the last point is the sum. */
export function chain(phases: number[], len = 1): P2[] {
  const out: P2[] = [[0, 0]];
  for (const p of phases) { const [x, y] = out[out.length - 1]; out.push([x + len * Math.cos(TAU * p), y + len * Math.sin(TAU * p)]); }
  return out;
}
/** Intensity of N equal arrows with a constant phase step (turns), relative to all in step. */
export function nArrows(N: number, step: number) {
  const c = chain(Array.from({ length: N }, (_, j) => j * step)), e = c[N];
  return (e[0] ** 2 + e[1] ** 2) / (N * N);
}
/** Phases (turns) at focus of a slice through the pupil: position x in units of λ/(2NA), error W(ρ) in waves. */
export const pupilPhases = (N: number, x: number, W: (r: number) => number = () => 0) =>
  Array.from({ length: N }, (_, j) => { const r = -1 + (2 * (j + 0.5)) / N; return (x * r) / 2 + W(r); });
export function sliceIntensity(x: number, W: (r: number) => number = () => 0, N = 81) {
  const e = chain(pupilPhases(N, x, W))[N];
  return (e[0] ** 2 + e[1] ** 2) / (N * N);
}

/* ---------- paraxial layouts ---------- */

/** Traces a ray through thin lenses: y and slope u at x0; stops at x1. Returns the corner points. */
export function traceThin(lenses: { x: number; f: number }[], x0: number, y0: number, u0: number, x1: number): P2[] {
  const pts: P2[] = [[x0, y0]];
  let x = x0, y = y0, u = u0;
  for (const l of lenses) { if (l.x <= x0 || l.x >= x1) continue; y += u * (l.x - x); x = l.x; pts.push([x, y]); u -= y / l.f; }
  pts.push([x1, y + u * (x1 - x)]);
  return pts;
}
export const yAt = (p: P2[], x: number) => { let k = 0; while (k < p.length - 2 && p[k + 1][0] < x) k++; const [a, b] = [p[k], p[k + 1]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
/** Image distance of a thin lens for an object at distance s in front of it. */
export const imageAt = (f: number, s: number) => (f * s) / (s - f);

/** Lens with the stop a distance d behind it: the entrance pupil is the stop seen through the lens. */
export function entrancePupil(f: number, d: number) { const v = (f * d) / (f - d); return { behind: v, m: v / d }; }

/* ---------- pupil functions ---------- */

/** One term of the Seidel polynomial over the pupil, field position H, with θ measured from the field direction (up). */
export const seidelTerm = (k: number, l: number, m: number, H = 1): PupilFn => (r, t) => H ** k * r ** l * Math.sin(t) ** m;

/** Where the ray from pupil point (ρ, θ) lands for pure coma, in units of W₁₃₁/NA (θ from the field direction). */
export const comaPoint = (rho: number, th: number): P2 => [rho * rho * Math.sin(2 * th), rho * rho * (2 + Math.cos(2 * th))];

/** RMS of ρ⁴ − cρ² over the pupil; smallest at c = 1. */
export const balancedRms = (c: number) => Math.sqrt(4 / 45 - c / 6 + (c * c) / 12);

/** Average of a product over the unit disk. */
export function diskMean(f: PupilFn, nr = 60, nt = 48) {
  let s = 0, a = 0;
  for (let i = 0; i < nr; i++) { const r = (i + 0.5) / nr; for (let j = 0; j < nt; j++) { s += r * f(r, (TAU * (j + 0.5)) / nt); a += r; } }
  return s / a;
}

/* ---------- other ---------- */

/** Fraction of a uniform disk of radius b that passes a centered hole of radius a. */
export const through = (a: number, b: number) => (b <= a ? 1 : (a / b) ** 2);

/** Phase contrast: field of direct plus scattered light. phi: phase of the cell (rad), shift: ring shift (rad), dim: ring transmission (amplitude). */
export function phaseContrast(phi: number, shift: number, dim = 1) {
  const sc: P2 = [Math.cos(phi) - 1, Math.sin(phi)], d: P2 = [dim * Math.cos(shift), dim * Math.sin(shift)];
  const cell = (d[0] + sc[0]) ** 2 + (d[1] + sc[1]) ** 2, back = dim * dim;
  return { direct: d, scattered: sc, cell, back, contrast: (cell - back) / back };
}

/** Events of one event-camera pixel: each time the log signal moves by C from the stored value, one event, and the store moves by C. */
export function pixelEvents(L: number[], C: number) {
  let ref = L[0];
  const out: { k: number; on: boolean; ref: number }[] = [];
  L.forEach((v, k) => {
    while (Math.abs(v - ref) >= C - 1e-9) { const on = v > ref; ref += on ? C : -C; out.push({ k, on, ref }); }
  });
  return out;
}
/** A box from s − d to s + d in front of a thin lens (distances from the lens): where its faces are imaged, and how large. */
export function imageBox(f: number, s: number, d: number) {
  const near = imageAt(f, s - d), far = imageAt(f, s + d);
  return { near, far, mNear: near / (s - d), mFar: far / (s + d), m: f / (s - f), depth: (near - far) / (2 * d) };
}
