/**
 * First-order relations behind the meridional/sagittal and magnification lessons (the apertures chapter):
 * thin-lens conjugates, lateral, longitudinal and angular magnification, radial versus tangential
 * magnification under distortion, and an afocal (Keplerian) telescope.
 *
 * Sign convention (Cartesian): light travels toward +z; the lens is at z = 0; the object is at
 * z = −s (s > 0 for a real object) and the image at z′ = s′ (s′ > 0 real, s′ < 0 virtual, on the
 * object side). Lateral magnification m = h′/h = −s′/s for a thin lens in air.
 * No DOM here, so everything is unit tested (tests/planes.test.ts).
 */

/** Image distance s′ for an object at distance s in front of a thin lens of focal length f (in air). */
export function imageDistance(s: number, f: number): number {
  if (Math.abs(s - f) < 1e-12) return Infinity;
  return (s * f) / (s - f);
}

export interface Magnifications {
  /** Image distance s′ (same units as f). */
  sp: number;
  /** Lateral (transverse) magnification m = h′/h. */
  lateral: number;
  /** Longitudinal (axial) magnification dz′/dz = m² · n′/n; positive: object and image move the same way. */
  longitudinal: number;
  /** Angular magnification u′/u for rays from the axial object point to the axial image point = (n/n′)/m. */
  angular: number;
}

/** The three first-order magnifications of a thin lens, with object and image media n and n′. */
export function magnifications(s: number, f: number, n = 1, np = 1): Magnifications {
  const sp = imageDistance(s, f), m = -sp / s;
  return { sp, lateral: m, longitudinal: m * m * (np / n), angular: n / (np * m) };
}

/**
 * Exact image displacement when the object moves by dz toward the lens (thin lens in air):
 * the finite-step version of the longitudinal magnification.
 */
export function imageShift(s: number, f: number, dz: number): number {
  return imageDistance(s - dz, f) - imageDistance(s, f);
}

/**
 * Radial and tangential magnification with primary distortion h′ = m h (1 + D r²), r = h/h_max:
 * tangential (around the axis) m_t = h′/h = m (1 + D r²), radial (along the radius) m_r = dh′/dh = m (1 + 3D r²).
 * Returned relative to the paraxial magnification m.
 */
export function distortionMagnifications(D: number, r: number): { tangential: number; radial: number } {
  return { tangential: 1 + D * r * r, radial: 1 + 3 * D * r * r };
}

/** Distorted image position of a field point (x, y) (normalized to the full field), relative to the paraxial image. */
export function distortPoint(x: number, y: number, D: number): [number, number] {
  const k = 1 + D * (x * x + y * y);
  return [x * k, y * k];
}

/**
 * Keplerian (afocal) telescope or beam expander, objective f1 then eyepiece f2 separated by f1 + f2:
 * angular magnification θ′/θ = −f1/f2 and beam-diameter ratio D′/D = f2/f1 (their product is −1).
 */
export function telescope(f1: number, f2: number): { angular: number; beam: number; length: number } {
  return { angular: -f1 / f2, beam: f2 / f1, length: f1 + f2 };
}

/** Magnifying power of a simple magnifier (image at infinity, conventional 250 mm near point). */
export const magnifyingPower = (fMm: number, nearPointMm = 250) => nearPointMm / fMm;
