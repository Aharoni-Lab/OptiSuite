/**
 * Complex FFTs (radix-2, in place) and a matrix Fourier transform (MFT) for arbitrary sampling.
 * Arrays are split real/imaginary Float64Arrays, row-major, index = y * n + x.
 */

const twiddleCache = new Map<number, { cos: Float64Array; sin: Float64Array; rev: Uint32Array }>();

function plan(n: number) {
  let p = twiddleCache.get(n);
  if (p) return p;
  if ((n & (n - 1)) !== 0) throw new Error(`FFT size must be a power of two, got ${n}`);
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const rev = new Uint32Array(n);
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  p = { cos, sin, rev };
  twiddleCache.set(n, p);
  return p;
}

/** In-place 1D FFT of length n on (re, im) starting at `offset` with `stride`. sign = -1 forward, +1 inverse (unscaled). */
export function fft1d(re: Float64Array, im: Float64Array, n: number, sign: -1 | 1, offset = 0, stride = 1) {
  const { cos, sin, rev } = plan(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      const a = offset + i * stride, b = offset + j * stride;
      let t = re[a]; re[a] = re[b]; re[b] = t;
      t = im[a]; im[a] = im[b]; im[b] = t;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const wr = cos[k * step];
        const wi = sign * sin[k * step];
        const a = offset + (start + k) * stride;
        const b = offset + (start + k + half) * stride;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

/** In-place 2D FFT on an n×n array. Unscaled in both directions. */
export function fft2d(re: Float64Array, im: Float64Array, n: number, sign: -1 | 1) {
  for (let y = 0; y < n; y++) fft1d(re, im, n, sign, y * n, 1);
  for (let x = 0; x < n; x++) fft1d(re, im, n, sign, x, n);
}

/** Swap quadrants so that the zero frequency moves to (n/2, n/2). Works for even n. */
export function fftshift(a: Float64Array, n: number) {
  const h = n / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const j = (y + h) * n + ((x + h) % n);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
  }
}

export function nextPow2(v: number) {
  let n = 1;
  while (n < v) n <<= 1;
  return n;
}

/**
 * Matrix Fourier transform of a complex pupil sampled on an N×N grid with pupil-coordinate
 * spacing `du` (normalized pupil units, i.e. the pupil spans u ∈ [-1, 1]) to an output grid of
 * `nOut × nOut` samples with spacing `dx` and centre (cx, cy) in units where the kernel is
 *   E(x, y) = Σ P(u, v) exp(+i 2π k (u x + v y)),   k = NA/λ  (so x is in length units)
 * Returns intensity |E|² (unnormalized) or the complex field.
 */
export function mft(
  pRe: Float64Array, pIm: Float64Array, n: number, u: Float64Array,
  k: number, nOut: number, dx: number, cx = 0, cy = 0,
): { re: Float64Array; im: Float64Array } {
  // E = A_y · P · A_x^T  with A[x_i][u_j] = exp(+i2πk u_j x_i)
  const xs = new Float64Array(nOut), ys = new Float64Array(nOut);
  for (let i = 0; i < nOut; i++) {
    xs[i] = cx + (i - (nOut - 1) / 2) * dx;
    ys[i] = cy + (i - (nOut - 1) / 2) * dx;
  }
  const axR = new Float64Array(nOut * n), axI = new Float64Array(nOut * n);
  const ayR = new Float64Array(nOut * n), ayI = new Float64Array(nOut * n);
  for (let i = 0; i < nOut; i++) {
    for (let j = 0; j < n; j++) {
      const ax = 2 * Math.PI * k * u[j] * xs[i];
      axR[i * n + j] = Math.cos(ax); axI[i * n + j] = Math.sin(ax);
      const ay = 2 * Math.PI * k * u[j] * ys[i];
      ayR[i * n + j] = Math.cos(ay); ayI[i * n + j] = Math.sin(ay);
    }
  }
  // T = P · A_x^T : (n rows v) × (nOut cols x)
  const tR = new Float64Array(n * nOut), tI = new Float64Array(n * nOut);
  for (let r = 0; r < n; r++) {
    const rowOff = r * n;
    // skip empty rows quickly
    let any = false;
    for (let j = 0; j < n; j++) if (pRe[rowOff + j] !== 0 || pIm[rowOff + j] !== 0) { any = true; break; }
    if (!any) continue;
    for (let i = 0; i < nOut; i++) {
      let sr = 0, si = 0;
      const aOff = i * n;
      for (let j = 0; j < n; j++) {
        const pr = pRe[rowOff + j], pi = pIm[rowOff + j];
        if (pr === 0 && pi === 0) continue;
        const ar = axR[aOff + j], ai = axI[aOff + j];
        sr += pr * ar - pi * ai;
        si += pr * ai + pi * ar;
      }
      tR[r * nOut + i] = sr; tI[r * nOut + i] = si;
    }
  }
  // E = A_y · T : (nOut y) × (nOut x)
  const eR = new Float64Array(nOut * nOut), eI = new Float64Array(nOut * nOut);
  for (let yi = 0; yi < nOut; yi++) {
    const aOff = yi * n;
    for (let r = 0; r < n; r++) {
      const ar = ayR[aOff + r], ai = ayI[aOff + r];
      const tOff = r * nOut;
      for (let xi = 0; xi < nOut; xi++) {
        const tr = tR[tOff + xi], ti = tI[tOff + xi];
        eR[yi * nOut + xi] += ar * tr - ai * ti;
        eI[yi * nOut + xi] += ar * ti + ai * tr;
      }
    }
  }
  return { re: eR, im: eI };
}
