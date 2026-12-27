/** Jones calculus for the polarization chapter. Vectors are [Ex, Ey] with complex entries [re, im]. */
export type Cx = [number, number];
export type Jones = [Cx, Cx];
const rad = Math.PI / 180;
const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const add = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];

/** Linear polarization at an angle (degrees from x). */
export const linear = (deg: number): Jones => [[Math.cos(deg * rad), 0], [Math.sin(deg * rad), 0]];
/** General state: amplitudes ax, ay and the phase of Ey ahead of Ex in degrees. */
export const state = (ax: number, ay: number, phase: number): Jones => [[ax, 0], [ay * Math.cos(phase * rad), ay * Math.sin(phase * rad)]];
export const power = (j: Jones) => j[0][0] ** 2 + j[0][1] ** 2 + j[1][0] ** 2 + j[1][1] ** 2;

function rotate(j: Jones, deg: number): Jones {
  const c = Math.cos(deg * rad), s = Math.sin(deg * rad);
  return [add([c * j[0][0], c * j[0][1]], [s * j[1][0], s * j[1][1]]), add([-s * j[0][0], -s * j[0][1]], [c * j[1][0], c * j[1][1]])];
}
/** Ideal linear polarizer with its axis at `deg`. */
export const polarizer = (j: Jones, deg: number): Jones => { const r = rotate(j, deg); return rotate([r[0], [0, 0]], -deg); };
/** Wave plate: fast axis at `deg`, retardance in waves (0.5 = half-wave, 0.25 = quarter-wave). */
export const waveplate = (j: Jones, deg: number, waves: number): Jones => {
  const r = rotate(j, deg), p = 2 * Math.PI * waves;
  return rotate([r[0], mul(r[1], [Math.cos(p), Math.sin(p)])], -deg);
};

/** Stokes parameters S0..S3. */
export function stokes(j: Jones): [number, number, number, number] {
  const [x, y] = j, X = x[0] ** 2 + x[1] ** 2, Y = y[0] ** 2 + y[1] ** 2;
  const re = x[0] * y[0] + x[1] * y[1], im = x[0] * y[1] - x[1] * y[0];
  return [X + Y, X - Y, 2 * re, 2 * im];
}
/** Orientation (0..180°) and signed ellipticity (−45..45°; 0 linear, ±45 circular). */
export function ellipse(j: Jones) {
  const [s0, s1, s2, s3] = stokes(j);
  const circ = Math.hypot(s1, s2) < 1e-6 * s0;
  return { psi: circ ? 0 : ((Math.atan2(s2, s1) / rad / 2) + 180) % 180, chi: s0 < 1e-12 ? 0 : (Math.asin(Math.max(-1, Math.min(1, s3 / s0))) / rad) / 2 };
}
export function describe(j: Jones): string {
  if (power(j) < 1e-6) return 'no light';
  const { psi, chi } = ellipse(j), a = Math.abs(chi);
  if (a < 1) return `linear at ${Math.round(psi) % 180}°`;
  if (a > 44) return 'circular';
  return `elliptical, long axis at ${Math.round(psi) % 180}°`;
}
/** Field vector at time phase wt: the real part of j·exp(−i wt). */
export const fieldAt = (j: Jones, wt: number): [number, number] => [j[0][0] * Math.cos(wt) + j[0][1] * Math.sin(wt), j[1][0] * Math.cos(wt) + j[1][1] * Math.sin(wt)];
/** Unpolarized light through polarizers at the given angles: fraction of the power transmitted. */
export const malusChain = (deg: number[]) => deg.reduce((I, a, i) => (i === 0 ? 0.5 : I * Math.cos((a - deg[i - 1]) * rad) ** 2), 1);
