/**
 * Quadrature on the unit disk: Gauss–Legendre in ρ² (exact for polynomials in ρ²) combined with a
 * uniform angular rule. With nr radial and nt angular nodes it integrates x^a y^b exactly when
 * a + b < min(4 nr, nt). Used for exact projections of polynomial wavefronts onto Zernikes.
 */
import { modesUpTo, radialTable, normFactor, osaIndex, type ZernikeConvention } from './zernike';

export function gaussLegendre(n: number): { x: Float64Array; w: Float64Array } {
  const x = new Float64Array(n), w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let pp = 0;
    for (let it = 0; it < 100; it++) {
      let p1 = 1, p2 = 0;
      for (let j = 1; j <= n; j++) {
        const p3 = p2; p2 = p1;
        p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j;
      }
      pp = (n * (z * p1 - p2)) / (z * z - 1);
      const z1 = z;
      z = z1 - p1 / pp;
      if (Math.abs(z - z1) < 1e-15) break;
    }
    x[i] = -z; w[i] = 2 / ((1 - z * z) * pp * pp);
  }
  return { x, w };
}

export interface DiskRule { rho: Float64Array; theta: Float64Array; w: Float64Array }

/** Weights sum to 1 (they give the pupil *average*). */
export function diskRule(nr = 24, nt = 64): DiskRule {
  const gl = gaussLegendre(nr);
  const N = nr * nt;
  const rho = new Float64Array(N), theta = new Float64Array(N), w = new Float64Array(N);
  let k = 0;
  for (let i = 0; i < nr; i++) {
    // t = ρ² ∈ [0,1]: d(area)/π = dt dθ/(2π)
    const t = 0.5 * (gl.x[i] + 1);
    const wt = 0.5 * gl.w[i];
    for (let j = 0; j < nt; j++) {
      rho[k] = Math.sqrt(t);
      theta[k] = (2 * Math.PI * (j + 0.5)) / nt;
      w[k] = wt / nt;
      k++;
    }
  }
  return { rho, theta, w };
}

let cachedRule: DiskRule | null = null;
export function defaultDiskRule(): DiskRule {
  if (!cachedRule) cachedRule = diskRule(32, 96);
  return cachedRule;
}

/**
 * Project a function W(ρ, θ) onto Zernikes up to radial order nMax over the full circular pupil.
 * Exact for polynomials of degree < 64 (with the default rule). Returns coefficients by OSA index.
 */
export function projectZernike(
  f: (rho: number, theta: number) => number, nMax: number, conv: ZernikeConvention, rule = defaultDiskRule(),
): Float64Array {
  const modes = modesUpTo(nMax);
  const out = new Float64Array(modes.length);
  const N = rule.rho.length;
  for (let k = 0; k < N; k++) {
    const r = rule.rho[k], th = rule.theta[k];
    const v = f(r, th) * rule.w[k];
    if (v === 0) continue;
    const t = radialTable(r, nMax);
    for (const { n, m } of modes) {
      const ang = m >= 0 ? Math.cos(m * th) : Math.sin(-m * th);
      out[osaIndex(n, m)] += v * normFactor(n, m) * t[n][Math.abs(m)] * ang;
    }
  }
  // out now holds <f, Z_norm> = c_norm. Since Z_norm = N · Z_unnorm, c_unnorm = N · c_norm.
  if (conv === 'unnormalized') {
    for (const { n, m } of modes) out[osaIndex(n, m)] *= normFactor(n, m);
  }
  return out;
}

/** Pupil-average mean and RMS of f over the full disk (exact for polynomials). */
export function diskStats(f: (rho: number, theta: number) => number, rule = defaultDiskRule()) {
  let s = 0, s2 = 0;
  for (let k = 0; k < rule.rho.length; k++) {
    const v = f(rule.rho[k], rule.theta[k]);
    s += v * rule.w[k]; s2 += v * v * rule.w[k];
  }
  return { mean: s, rms: Math.sqrt(Math.max(0, s2 - s * s)) };
}
