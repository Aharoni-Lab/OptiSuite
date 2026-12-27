/** Refraction, Fresnel reflection, thin and thick lenses: the physics behind the "Lenses and images" chapter. */
const rad = Math.PI / 180;

/** Refraction angle in degrees, or null beyond the critical angle. */
export function refract(n1: number, n2: number, deg: number): number | null {
  const s = (n1 / n2) * Math.sin(deg * rad);
  return Math.abs(s) > 1 ? null : Math.asin(s) / rad;
}

/** Critical angle in degrees; null when light goes into the denser medium. */
export const criticalAngle = (n1: number, n2: number) => (n1 > n2 ? Math.asin(n2 / n1) / rad : null);
/** Brewster's angle in degrees. */
export const brewsterAngle = (n1: number, n2: number) => Math.atan(n2 / n1) / rad;

/** Fresnel power reflectances for the two polarizations (s: field perpendicular to the plane of incidence). */
export function fresnel(n1: number, n2: number, deg: number): { Rs: number; Rp: number } {
  const c1 = Math.cos(deg * rad), s2 = (n1 / n2) * Math.sin(deg * rad);
  if (Math.abs(s2) >= 1) return { Rs: 1, Rp: 1 };
  const c2 = Math.sqrt(1 - s2 * s2);
  return { Rs: ((n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2)) ** 2, Rp: ((n2 * c1 - n1 * c2) / (n2 * c1 + n1 * c2)) ** 2 };
}

/** Index against wavelength (µm) from nd and the Abbe number, with a two-term Cauchy law through the F and C lines. */
export function cauchy(nd: number, V: number, um: number) {
  const inv = (l: number) => 1 / (l * l), B = (nd - 1) / V / (inv(0.4861) - inv(0.6563));
  return nd + B * (inv(um) - inv(0.5876));
}

/** Total deviation (degrees) of a ray through a prism of apex angle A, entering at incidence i; null if it is totally reflected. */
export function prismDeviation(n: number, A: number, i: number): number | null {
  const r1 = refract(1, n, i)!, e = refract(n, 1, A - r1);
  return e === null ? null : i + e - A;
}

export interface ThinImage { si: number; m: number; real: boolean; upright: boolean }
/** Image of an object a distance s > 0 in front of a thin lens. si > 0: real image behind the lens. */
export function thinImage(f: number, s: number): ThinImage {
  const d = 1 / f - 1 / s, si = Math.abs(d) < 1e-9 ? Infinity : 1 / d, m = -si / s;
  return { si, m, real: si > 0, upright: m > 0 };
}

export interface Thick { efl: number; bfd: number; H: number; Hp: number }
/** Thick lens in air: curvatures c1, c2 (1/R), index n, thickness t. H and Hp are measured from the front and back vertices. */
export function thickLens(c1: number, c2: number, n: number, t: number): Thick {
  const p1 = (n - 1) * c1, p2 = (1 - n) * c2, P = p1 + p2 - (p1 * p2 * t) / n;
  const efl = 1 / P;
  return { efl, bfd: efl * (1 - (p1 * t) / n), H: (efl * p2 * t) / n, Hp: (-efl * p1 * t) / n };
}

/** Curvatures of a lens with shape factor q = (c1 + c2)/(c1 − c2), rescaled so the focal length stays f at thickness t. */
export function bentLens(q: number, f: number, n: number, t: number): { c1: number; c2: number } {
  const at = (k: number) => ({ c1: (k * (q + 1)) / 2, c2: (k * (q - 1)) / 2 });
  let lo = 0, hi = 8 / (f * (n - 1));
  for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2, { c1, c2 } = at(k); if (1 / thickLens(c1, c2, n, t).efl < 1 / f) lo = k; else hi = k; }
  return at((lo + hi) / 2);
}
