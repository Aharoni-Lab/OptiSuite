/**
 * Numerical bases over sampled (possibly non-circular, weighted) pupils: Gram matrices,
 * least-squares Zernike fits and Gram–Schmidt orthonormalization (e.g. annular Zernikes).
 */
import { modesUpTo, radialTable, normFactor, type ZernikeConvention, type ZernikeMode } from './zernike';

export interface SampledBasis {
  modes: ZernikeMode[];
  idx: Int32Array;       // flat indices of pupil samples with weight > 0
  w: Float64Array;       // weights (normalized to sum 1)
  cols: Float64Array[];  // basis values at those samples
}

/** Sample Zernikes (normalized over the full unit disk) at the weighted pupil samples. */
export function sampleZernikes(n: number, coords: Float64Array, weight: Float64Array, nMax: number, conv: ZernikeConvention = 'normalized'): SampledBasis {
  const modes = modesUpTo(nMax);
  const idxList: number[] = [];
  for (let i = 0; i < n * n; i++) if (weight[i] > 0) idxList.push(i);
  const idx = Int32Array.from(idxList);
  const w = new Float64Array(idx.length);
  let sw = 0;
  for (let k = 0; k < idx.length; k++) { w[k] = weight[idx[k]]; sw += w[k]; }
  for (let k = 0; k < idx.length; k++) w[k] /= sw;
  const cols = modes.map(() => new Float64Array(idx.length));
  for (let k = 0; k < idx.length; k++) {
    const i = Math.floor(idx[k] / n), j = idx[k] % n;
    const x = coords[j], y = coords[i];
    const r = Math.hypot(x, y), th = Math.atan2(y, x);
    const t = radialTable(r, nMax);
    modes.forEach(({ n: nn, m }, c) => {
      const ang = m >= 0 ? Math.cos(m * th) : Math.sin(-m * th);
      cols[c][k] = (conv === 'normalized' ? normFactor(nn, m) : 1) * t[nn][Math.abs(m)] * ang;
    });
  }
  return { modes, idx, w, cols };
}

export function gramMatrix(b: SampledBasis): Float64Array {
  const K = b.cols.length;
  const G = new Float64Array(K * K);
  for (let p = 0; p < K; p++) for (let q = p; q < K; q++) {
    let s = 0;
    const a = b.cols[p], c = b.cols[q];
    for (let k = 0; k < a.length; k++) s += b.w[k] * a[k] * c[k];
    G[p * K + q] = s; G[q * K + p] = s;
  }
  return G;
}

/**
 * Weighted modified Gram–Schmidt. Returns orthonormal columns Q (over the weighted pupil, mean-square = 1),
 * and the upper-triangular R with cols = Q R. Columns that are numerically dependent are flagged.
 */
export function gramSchmidt(b: SampledBasis) {
  const K = b.cols.length, L = b.w.length;
  const Q = b.cols.map((c) => Float64Array.from(c));
  const R = new Float64Array(K * K);
  const dependent: boolean[] = new Array(K).fill(false);
  for (let p = 0; p < K; p++) {
    for (let q = 0; q < p; q++) {
      if (dependent[q]) continue;
      let s = 0;
      for (let k = 0; k < L; k++) s += b.w[k] * Q[q][k] * Q[p][k];
      R[q * K + p] = s;
      for (let k = 0; k < L; k++) Q[p][k] -= s * Q[q][k];
    }
    let nrm = 0;
    for (let k = 0; k < L; k++) nrm += b.w[k] * Q[p][k] * Q[p][k];
    nrm = Math.sqrt(nrm);
    R[p * K + p] = nrm;
    let orig = 0;
    for (let k = 0; k < L; k++) orig += b.w[k] * b.cols[p][k] ** 2;
    if (nrm < 1e-8 * Math.sqrt(orig + 1e-30)) { dependent[p] = true; Q[p].fill(0); continue; }
    for (let k = 0; k < L; k++) Q[p][k] /= nrm;
  }
  return { Q, R, dependent };
}

/** Weighted least-squares fit of data (at the basis samples) to the basis columns. */
export function fitBasis(b: SampledBasis, data: Float64Array) {
  const { Q, R, dependent } = gramSchmidt(b);
  const K = b.cols.length, L = b.w.length;
  const qc = new Float64Array(K);
  for (let p = 0; p < K; p++) {
    if (dependent[p]) continue;
    let s = 0;
    for (let k = 0; k < L; k++) s += b.w[k] * Q[p][k] * data[k];
    qc[p] = s;
  }
  // back-substitute R c = qc
  const c = new Float64Array(K);
  for (let p = K - 1; p >= 0; p--) {
    if (dependent[p]) { c[p] = 0; continue; }
    let s = qc[p];
    for (let q = p + 1; q < K; q++) s -= R[p * K + q] * c[q];
    c[p] = s / R[p * K + p];
  }
  // residual RMS
  let res = 0;
  for (let k = 0; k < L; k++) {
    let v = data[k];
    for (let p = 0; p < K; p++) v -= c[p] * b.cols[p][k];
    res += b.w[k] * v * v;
  }
  return { coeffs: c, orthoCoeffs: qc, residualRms: Math.sqrt(res), dependent };
}

/** Gather values of a full n×n grid at the basis sample indices. */
export function gather(b: SampledBasis, grid: Float64Array): Float64Array {
  const out = new Float64Array(b.idx.length);
  for (let k = 0; k < b.idx.length; k++) out[k] = grid[b.idx[k]];
  return out;
}

/** Scatter basis-sample values back into a full grid (NaN elsewhere). */
export function scatter(b: SampledBasis, vals: Float64Array, n: number): Float64Array {
  const out = new Float64Array(n * n).fill(NaN);
  for (let k = 0; k < b.idx.length; k++) out[b.idx[k]] = vals[k];
  return out;
}
