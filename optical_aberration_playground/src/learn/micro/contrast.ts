/**
 * Label-free contrast for a transparent cell, by 2D Fourier optics: the cell delays the light's phase
 * but barely absorbs it. Brightfield sees almost nothing; darkfield removes the undiffracted light;
 * Zernike phase contrast shifts and dims it; DIC interferes two sheared copies of the field.
 * Coherent, on-axis illumination is assumed (a narrow condenser aperture).
 */
import { fft2d, fftshift } from '../../engine/fft';

export type ContrastMode = 'phase' | 'brightfield' | 'darkfield' | 'zernike' | 'dic';
export const N = 128;

/** A cell: a flat ellipse of cytoplasm, a thicker nucleus, a nucleolus and granules. Phase in units of phaseMax. */
export function cellPhase(): Float64Array {
  const p = new Float64Array(N * N);
  const grains = [[40, 50], [86, 74], [70, 40], [52, 86], [95, 58], [60, 96]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x - 66) / 44, v = (y - 64) / 30, r = u * u + v * v;
    let ph = r < 1 ? 0.45 * Math.sqrt(1 - r) : 0;
    const nr = ((x - 72) / 16) ** 2 + ((y - 62) / 13) ** 2;
    if (nr < 1) ph += 0.5 * Math.sqrt(1 - nr);
    const no = ((x - 76) / 4) ** 2 + ((y - 59) / 4) ** 2;
    if (no < 1) ph += 0.2;
    for (const [gx, gy] of grains) { const d = ((x - gx) ** 2 + (y - gy) ** 2) / 6; if (d < 1 && r < 1) ph += 0.15 * (1 - d); }
    p[y * N + x] = ph;
  }
  return p;
}

const PHASE = cellPhase();

export interface ContrastOpts { mode: ContrastMode; phaseMax: number; cutoff: number; bias?: number; shear?: number; ringAtten?: number }

/** Image intensity for one contrast method. cutoff: pupil radius in frequency samples (≈ NA). */
export function contrastImage(o: ContrastOpts): Float64Array {
  const out = new Float64Array(N * N);
  if (o.mode === 'phase') { for (let i = 0; i < out.length; i++) out[i] = PHASE[i] * o.phaseMax; return out; }
  const re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let i = 0; i < re.length; i++) { const ph = PHASE[i] * o.phaseMax, a = 1 - 0.02 * PHASE[i]; re[i] = a * Math.cos(ph); im[i] = a * Math.sin(ph); }
  fft2d(re, im, N, -1);
  fftshift(re, N); fftshift(im, N);
  const c = N / 2, ring = 1.5; // radius of the zero-order spot / phase ring, in samples
  const t = o.ringAtten ?? 0.3;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, r = Math.hypot(x - c, y - c);
    if (r > o.cutoff) { re[i] = 0; im[i] = 0; continue; }
    if (r <= ring) {
      if (o.mode === 'darkfield') { re[i] = 0; im[i] = 0; }
      else if (o.mode === 'zernike') { const a = re[i], b = im[i]; re[i] = t * b; im[i] = -t * a; } // × (−i·t): retard and dim
    }
  }
  fftshift(re, N); fftshift(im, N);
  fft2d(re, im, N, 1);
  const s = 1 / (N * N);
  if (o.mode !== 'dic') { for (let i = 0; i < out.length; i++) out[i] = (re[i] * s) ** 2 + (im[i] * s) ** 2; return out; }
  const sh = o.shear ?? 2, b = o.bias ?? Math.PI / 2, cb = Math.cos(b), sb = Math.sin(b);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = ((y + sh) % N) * N + ((x + sh) % N);
    const ar = re[i] * s, ai = im[i] * s, br = re[j] * s, bi = im[j] * s;
    const dr = ar - (br * cb - bi * sb), di = ai - (br * sb + bi * cb);
    out[i] = (dr * dr + di * di) / 4;
  }
  return out;
}

/** Contrast of the cell against the background: (max − min)/(mean of the image) inside the cell region. */
export function imageContrast(img: Float64Array) {
  let mn = Infinity, mx = -Infinity, s = 0;
  for (let i = 0; i < img.length; i++) { mn = Math.min(mn, img[i]); mx = Math.max(mx, img[i]); s += img[i]; }
  const mean = s / img.length;
  return { min: mn, max: mx, mean, rms: (mx - mn) / Math.max(1e-9, mean + (mx - mn) / 2) };
}
