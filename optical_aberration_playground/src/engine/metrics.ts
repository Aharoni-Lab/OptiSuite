/**
 * Image-quality metrics computed from sampled PSFs.
 */

/** Full width at half maximum of a 1D profile (linear interpolation of the half-max crossings around the maximum). */
export function fwhm(profile: ArrayLike<number>, dx: number): number {
  let mi = 0;
  for (let i = 1; i < profile.length; i++) if (profile[i] > profile[mi]) mi = i;
  const half = profile[mi] / 2;
  if (half <= 0) return NaN;
  let l = mi;
  while (l > 0 && profile[l] > half) l--;
  let r = mi;
  while (r < profile.length - 1 && profile[r] > half) r++;
  if (profile[l] > half || profile[r] > half) return NaN; // did not drop below half within the window
  const xl = l + (half - profile[l]) / (profile[l + 1] - profile[l]);
  const xr = r - 1 + (profile[r - 1] - half) / (profile[r - 1] - profile[r]);
  return (xr - xl) * dx;
}

/** Energy-weighted centroid (µm, relative to the array center). */
export function centroid(psf: Float64Array, m: number, dx: number) {
  let s = 0, sx = 0, sy = 0;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    const v = psf[i * m + j];
    s += v; sx += v * (j - m / 2); sy += v * (i - m / 2);
  }
  return { x: (sx / s) * dx, y: (sy / s) * dx };
}

/** Encircled energy vs radius about (cx, cy) µm. Returns radii (µm) and cumulative fraction. */
export function encircledEnergy(psf: Float64Array, m: number, dx: number, cx: number, cy: number, rMax: number, nBins = 120) {
  const dr = rMax / nBins;
  const hist = new Float64Array(nBins + 1);
  let total = 0;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    const v = psf[i * m + j];
    total += v;
    const r = Math.hypot((j - m / 2) * dx - cx, (i - m / 2) * dx - cy);
    const b = Math.min(nBins, Math.floor(r / dr));
    hist[b] += v;
  }
  const r = new Float64Array(nBins), ee = new Float64Array(nBins);
  let c = 0;
  for (let b = 0; b < nBins; b++) { c += hist[b]; r[b] = (b + 1) * dr; ee[b] = c / total; }
  return { r, ee };
}

export function radiusAtFraction(ee: { r: Float64Array; ee: Float64Array }, frac: number): number {
  for (let i = 0; i < ee.ee.length; i++) {
    if (ee.ee[i] >= frac) {
      if (i === 0) return ee.r[0] * (frac / ee.ee[0]);
      const t = (frac - ee.ee[i - 1]) / (ee.ee[i] - ee.ee[i - 1]);
      return ee.r[i - 1] + t * (ee.r[i] - ee.r[i - 1]);
    }
  }
  return NaN;
}

/** Bilinear line profile through (cx, cy) µm along angle, nPts samples spaced ds µm, on a centered grid. */
export function lineProfile(a: Float64Array, m: number, dx: number, cx: number, cy: number, angle: number, nPts: number, ds: number) {
  const out = new Float64Array(nPts), s = new Float64Array(nPts);
  for (let k = 0; k < nPts; k++) {
    const t = (k - (nPts - 1) / 2) * ds;
    s[k] = t;
    const x = (cx + t * Math.cos(angle)) / dx + m / 2;
    const y = (cy + t * Math.sin(angle)) / dx + m / 2;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    if (x0 < 0 || y0 < 0 || x0 + 1 >= m || y0 + 1 >= m) continue;
    const fx = x - x0, fy = y - y0;
    out[k] = a[y0 * m + x0] * (1 - fx) * (1 - fy) + a[y0 * m + x0 + 1] * fx * (1 - fy) +
      a[(y0 + 1) * m + x0] * (1 - fx) * fy + a[(y0 + 1) * m + x0 + 1] * fx * fy;
  }
  return { s, v: out };
}

/** Maréchal approximation of the Strehl ratio from the RMS wavefront error in waves. */
export function marechal(rmsWaves: number): number {
  return Math.exp(-((2 * Math.PI * rmsWaves) ** 2));
}
