/**
 * Incoherent image formation: convolution of an object intensity with the PSF (isoplanatic), and a
 * piecewise field-dependent mode (bilinear interpolation of PSF-weighted object patches;
 * Nagy & O'Leary 1998). Images are Float32Array, row-major, row 0 = top.
 */
import { fft2d, nextPow2 } from './fft';

export interface Img { w: number; h: number; data: Float32Array }

/** Convolve img with a centered kernel (k×k, sums to 1). Edges use mirror padding. */
export function convolve(img: Img, kernel: Float64Array, k: number): Img {
  const { w, h } = img;
  const P = nextPow2(Math.max(w, h) + k);
  const re = new Float64Array(P * P), im = new Float64Array(P * P);
  const ox = Math.floor((P - w) / 2), oy = Math.floor((P - h) / 2);
  // symmetric (mirror) padding: avoids dark or bright frames at the image border
  const refl = (v: number, n: number) => {
    const p2 = 2 * n;
    v = ((v % p2) + p2) % p2;
    return v < n ? v : p2 - 1 - v;
  };
  for (let y = 0; y < P; y++) {
    const sy = refl(y - oy, h);
    for (let x = 0; x < P; x++) re[y * P + x] = img.data[sy * w + refl(x - ox, w)];
  }
  const kr = new Float64Array(P * P), ki = new Float64Array(P * P);
  const c = Math.floor(k / 2);
  for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
    const yy = (y - c + P) % P, xx = (x - c + P) % P;
    kr[yy * P + xx] += kernel[y * k + x];
  }
  fft2d(re, im, P, -1);
  fft2d(kr, ki, P, -1);
  for (let i = 0; i < P * P; i++) {
    const a = re[i] * kr[i] - im[i] * ki[i];
    const b = re[i] * ki[i] + im[i] * kr[i];
    re[i] = a; im[i] = b;
  }
  fft2d(re, im, P, 1);
  const out = new Float32Array(w * h);
  const s = 1 / (P * P);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = re[(y + oy) * P + x + ox] * s;
  return { w, h, data: out };
}

/**
 * Field-dependent imaging. psfAt(gx, gy) returns the kernel for grid node (gx, gy) of a G×G grid
 * spanning the image (nodes at the corners and equally spaced). Output = Σ_g PSF_g ∗ (w_g · I).
 */
export function convolveFieldDependent(img: Img, G: number, k: number, psfAt: (gx: number, gy: number) => Float64Array, onProgress?: (f: number) => void): Img {
  const { w, h } = img;
  const out = new Float32Array(w * h);
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    const part = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const ty = (y / (h - 1)) * (G - 1);
      const wy = Math.max(0, 1 - Math.abs(ty - gy));
      if (wy === 0) continue;
      for (let x = 0; x < w; x++) {
        const tx = (x / (w - 1)) * (G - 1);
        const wx = Math.max(0, 1 - Math.abs(tx - gx));
        part[y * w + x] = img.data[y * w + x] * wx * wy;
      }
    }
    const kern = psfAt(gx, gy);
    const conv = convolveZeroPad({ w, h, data: part }, kern, k);
    for (let i = 0; i < w * h; i++) out[i] += conv.data[i];
    onProgress?.((gy * G + gx + 1) / (G * G));
  }
  return { w, h, data: out };
}

function convolveZeroPad(img: Img, kernel: Float64Array, k: number): Img {
  // zero padding is correct here because the weighted parts sum to the full image
  const { w, h } = img;
  const P = nextPow2(Math.max(w, h) + k);
  const re = new Float64Array(P * P), im = new Float64Array(P * P);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) re[y * P + x] = img.data[y * w + x];
  const kr = new Float64Array(P * P), ki = new Float64Array(P * P);
  const c = Math.floor(k / 2);
  for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) kr[((y - c + P) % P) * P + ((x - c + P) % P)] += kernel[y * k + x];
  fft2d(re, im, P, -1); fft2d(kr, ki, P, -1);
  for (let i = 0; i < P * P; i++) {
    const a = re[i] * kr[i] - im[i] * ki[i];
    im[i] = re[i] * ki[i] + im[i] * kr[i]; re[i] = a;
  }
  fft2d(re, im, P, 1);
  const out = new Float32Array(w * h);
  const s = 1 / (P * P);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = re[y * P + x] * s;
  return { w, h, data: out };
}

/** Integrate a finely sampled PSF over square detector pixels: bins b×b samples. */
export function binKernel(psf: Float64Array, m: number, b: number): { k: Float64Array; n: number } {
  const n = Math.floor(m / b);
  const k = new Float64Array(n * n);
  let s = 0;
  for (let y = 0; y < n * b; y++) for (let x = 0; x < n * b; x++) k[Math.floor(y / b) * n + Math.floor(x / b)] += psf[y * m + x];
  for (let i = 0; i < k.length; i++) s += k[i];
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return { k, n };
}

/** Radially averaged power spectrum (normalized) for spatial-frequency content display. */
export function radialSpectrum(img: Img, nBins = 64) {
  const P = nextPow2(Math.max(img.w, img.h));
  const re = new Float64Array(P * P), im = new Float64Array(P * P);
  let mean = 0;
  for (let i = 0; i < img.w * img.h; i++) mean += img.data[i];
  mean /= img.w * img.h;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    // Hann window to limit edge leakage
    const wv = Math.sin((Math.PI * x) / (img.w - 1)) ** 2 * Math.sin((Math.PI * y) / (img.h - 1)) ** 2;
    re[y * P + x] = (img.data[y * img.w + x] - mean) * wv;
  }
  fft2d(re, im, P, -1);
  const bins = new Float64Array(nBins), cnt = new Float64Array(nBins);
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
    const fx = x < P / 2 ? x : x - P, fy = y < P / 2 ? y : y - P;
    const r = Math.hypot(fx, fy) / (P / 2); // 0..~1.41, 1 = Nyquist
    const b = Math.floor(r * nBins);
    if (b >= nBins) continue;
    bins[b] += re[y * P + x] ** 2 + im[y * P + x] ** 2; cnt[b]++;
  }
  const f = new Float64Array(nBins), p = new Float64Array(nBins);
  for (let b = 0; b < nBins; b++) { f[b] = (b + 0.5) / nBins * 0.5; p[b] = cnt[b] ? bins[b] / cnt[b] : 0; }
  return { f, p }; // f in cycles / pixel
}

/** Michelson contrast of a 1D profile. */
export function michelson(v: ArrayLike<number>) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < v.length; i++) { mn = Math.min(mn, v[i]); mx = Math.max(mx, v[i]); }
  return mx + mn > 0 ? (mx - mn) / (mx + mn) : 0;
}
