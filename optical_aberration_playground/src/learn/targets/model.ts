/**
 * Test targets under one simulated microscope. Every target is drawn at its true size, blurred with a PSF computed
 * from the pupil, sampled by the camera, and then read from that image alone, as real software would do it.
 * Lengths are in µm at the sample, x to the right and y down, with 0 at the center of the field.
 * Incoherent imaging, one wavelength, no noise.
 */
import { fft2d } from '../../engine/fft';

export type TargetId = 'usaf' | 'star' | 'ronchi' | 'grid' | 'circles' | 'edge' | 'beads' | 'ruler' | 'richardson';
export type FaultId = 'none' | 'defocus' | 'astig' | 'coma' | 'corners' | 'distortion' | 'pixels';
/** amt: waves at the pupil rim (defocus, astig, coma), waves at the corner (corners), fraction at the edge (distortion), camera pixels in units of DX (pixels). */
export interface Scope { na: number; fault: FaultId; amt: number }

export const LAMBDA = 0.55, DX = 0.3, W = 240, HALF = (W * DX) / 2;
const N = 256, M = 512, FX = DX / 2, SPAN = N * DX;
/** The Richardson slide is made for strong objectives, so it is shown on a microscope with 5 times the NA and a field 5 times smaller. */
export const RICH = 5;
export const cutoff = (na: number) => (2000 * na) / LAMBDA; // lp/mm

/* ---------- the targets ---------- */

export interface Element { g: number; e: number; b: number; x: number; y: number; f: number }
export const usafFreq = (g: number, e: number) => 2 ** (g + (e - 1) / 6); // lp/mm
/** Groups 8 and 9 in the standard layout: bar width b = 1/(2f), bars 5b long; x, y is the corner of the horizontal bars, the vertical ones start 7b further right. */
export const USAF: Element[] = (() => {
  const B = 500 / usafFreq(8, 1), x0 = -16.5 * B, y0 = -12 * B, out: Element[] = [];
  const put = (g: number, e: number, x: number, y: number, left: boolean) => { const f = usafFreq(g, e), b = 500 / f; out.push({ g, e, b, f, x: left ? x + 4.6 * b : x, y }); return 7 * b; };
  put(8, 1, x0 + 16.4 * B, y0, true);
  let y = y0; for (let e = 2; e <= 6; e++) y += put(8, e, x0, y, true);
  y = y0 + 7 * B; for (let e = 1; e <= 6; e++) y += put(9, e, x0 + 24.7 * B, y, false);
  return out;
})();
export const STAR = { cycles: 36, R: 33 };
export const PITCH = 7, NODES = [-4, -3, -2, -1, 0, 1, 2, 3, 4], RINGS = { period: 4, R: 34 }, TILT = (5 * Math.PI) / 180;
export const BEADS = [-28, -14, 0, 14, 28];
/** Gratings of the simplified Richardson slide: bar width in nm and center in simulation µm. */
export const GRATINGS = [500, 300, 200, 150, 125, 100].map((nm, i) => ({ nm, x: 6 + 12 * (i % 3), y: i < 3 ? -22 : -9 }));
const RSTAR = { x: -19, y: -15, R: 14, cycles: 18 };

const frac = (v: number) => v - Math.floor(v);
const starAt = (x: number, y: number, R: number, cycles: number) => { const r = Math.hypot(x, y); return r > R ? 1 : r < cycles / (2 * Math.PI * 2.4) ? 0.5 : Math.sin(cycles * Math.atan2(y, x)) > 0 ? 1 : 0; };

/** Transmission (0 dark … 1 clear) of a target at a point of the slide. `f` is the frequency of the Ronchi ruling, lp/mm. */
function slide(t: TargetId, f: number): (x: number, y: number) => number {
  switch (t) {
    case 'usaf': return (x, y) => {
      for (const q of USAF) {
        const u = (x - q.x) / q.b, v = (y - q.y) / q.b;
        if (v < 0 || v > 5 || u < 0 || u > 12) continue;
        if (u <= 5) return Math.floor(v) % 2 === 0 ? 0 : 1;
        if (u >= 7) return Math.floor(u - 7) % 2 === 0 ? 0 : 1;
      }
      return 1;
    };
    case 'star': return (x, y) => starAt(x, y, STAR.R, STAR.cycles);
    case 'ronchi': return (x) => (frac((x * f) / 1000 + 0.25) < 0.5 ? 0 : 1);
    case 'grid': return (x, y) => { const a = Math.round(x / PITCH), b = Math.round(y / PITCH); return Math.abs(a) > 4 || Math.abs(b) > 4 ? 1 : Math.hypot(x - a * PITCH, y - b * PITCH) < PITCH / 4 ? 0 : 1; };
    case 'circles': return (x, y) => { const r = Math.hypot(x, y); return r < RINGS.R && frac(r / RINGS.period) < 0.5 ? 0 : 1; };
    case 'edge': return (x, y) => (x * Math.cos(TILT) + y * Math.sin(TILT) > 0 ? 1 : 0);
    case 'beads': return (x, y) => { const a = Math.round(x / 14), b = Math.round(y / 14); return Math.abs(a) < 3 && Math.abs(b) < 3 && Math.hypot(x - a * 14, y - b * 14) < 0.25 ? 1 : 0; };
    case 'ruler': return (x, y) => {
      if (Math.abs(x) > 30.5) return 1;
      if (Math.abs(y - 8) < 0.4) return 0;
      const k = Math.round(x / 2), major = k % 5 === 0;
      return Math.abs(x - 2 * k) < 0.4 && y < 8 && y > (major ? -8 : 3) ? 0 : 1;
    };
    default: return (x, y) => {
      for (const g of GRATINGS) if (Math.abs(x - g.x) < 5 && Math.abs(y - g.y) < 5) return frac(((x - g.x) * 100) / g.nm + 0.25) < 0.5 ? 0 : 1; // bar = nm/200 in simulation µm
      const s = starAt(x - RSTAR.x, y - RSTAR.y, RSTAR.R, RSTAR.cycles);
      if (s !== 1) return s;
      for (let i = 0; i < 6; i++) { const X = -29 + 11.5 * i, d = [2.4, 1.8, 1.2, 0.8, 0.55, 0.35][i]; if (Math.hypot(x - X, y - 9) < d) return 0; if (Math.max(Math.abs(x - X), Math.abs(y - 18)) < d) return 0; }
      const k = Math.round(x / 2.5);
      return y < 32 && y > (k % 4 === 0 ? 25 : 28.5) && Math.abs(x - 2.5 * k) < 0.45 && Math.abs(k) < 13 ? 0 : 1;
    };
  }
}

/* ---------- distortion: r' = r / (1 − k r²/HALF²), which has an exact inverse ---------- */

const kOf = (s: Scope) => (s.fault === 'distortion' ? s.amt / (1 + s.amt) : 0);
export const forward = (s: Scope, x: number, y: number): [number, number] => { const m = 1 / (1 - (kOf(s) * (x * x + y * y)) / HALF ** 2); return [x * m, y * m]; };
const backward = (k: number, x: number, y: number) => 2 / (1 + Math.sqrt(Math.max(0, 1 + (4 * k * (x * x + y * y)) / HALF ** 2)));

/* ---------- image formation ---------- */

function memo<V>(size: number) {
  const m = new Map<string, V>();
  return (k: string, f: () => V): V => { const hit = m.get(k); if (hit !== undefined) return hit; const v = f(); if (m.size >= size) m.delete(m.keys().next().value!); m.set(k, v); return v; };
}
type Cx = [Float64Array, Float64Array];
const specs = memo<Cx>(24), otfs = memo<Cx>(24), photos = memo<Photo>(48), slides = memo<Float32Array>(12);
const wrap = (i: number, n: number) => (i < n / 2 ? i : i - n);
const sinc = (v: number) => (Math.abs(v) < 1e-9 ? 1 : Math.sin(Math.PI * v) / (Math.PI * v));

/** Spectrum of the target as the camera plane sees it, drawn on a 2 times finer grid and cut to the band any of these lenses can pass. */
function spectrum(t: TargetId, k: number, f: number): Cx {
  return specs(`${t}|${k.toFixed(4)}|${f}`, () => {
    const fn = slide(t, f), re = new Float64Array(M * M), im = new Float64Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      let s = 0;
      for (const v of [-0.25, 0.25]) for (const u of [-0.25, 0.25]) { const x = (i - M / 2 + 0.5 + u) * FX, y = (j - M / 2 + 0.5 + v) * FX, q = k ? backward(k, x, y) : 1; s += fn(x * q, y * q); }
      re[j * M + i] = s / 4;
    }
    fft2d(re, im, M, -1);
    const a = new Float64Array(N * N), b = new Float64Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = wrap(i, N), v = wrap(j, N), p = (Math.PI * (u + v)) / M, c = Math.cos(p), d = Math.sin(p); // the two grids are offset by half a fine pixel
      const q = ((v + M) % M) * M + ((u + M) % M), g = 1 / (M * M * sinc((u * FX) / SPAN) * sinc((v * FX) / SPAN));
      a[j * N + i] = g * (re[q] * c - im[q] * d); b[j * N + i] = g * (re[q] * d + im[q] * c);
    }
    return [a, b];
  });
}

/** Wavefront error in waves at pupil point p, q. */
function wave(s: Scope, p: number, q: number, corner: number) {
  const r2 = p * p + q * q;
  switch (s.fault) {
    case 'defocus': return s.amt * r2;
    case 'astig': return s.amt * p * p;
    case 'coma': return s.amt * (3 * r2 - 2) * p;
    case 'corners': return s.amt * corner * r2;
    default: return 0;
  }
}
function otf(s: Scope, corner = 0): Cx {
  const plain = s.fault === 'none' || s.fault === 'pixels' || s.fault === 'distortion' || (s.fault === 'corners' && !corner);
  return otfs(plain ? `${s.na}` : `${s.na}|${s.fault}|${s.amt}|${corner}`, () => {
    const re = new Float64Array(N * N), im = new Float64Array(N * N), R = (s.na / LAMBDA) * SPAN;
    for (let v = -Math.ceil(R); v <= R + 1; v++) for (let u = -Math.ceil(R); u <= R + 1; u++) {
      const a = Math.max(0, Math.min(1, R - Math.hypot(u, v) + 0.5)); if (!a) continue;
      const w = 2 * Math.PI * wave(s, u / R, v / R, corner), i = ((v + N) % N) * N + ((u + N) % N);
      re[i] = a * Math.cos(w); im[i] = a * Math.sin(w);
    }
    fft2d(re, im, N, 1);
    let sum = 0;
    for (let i = 0; i < N * N; i++) { re[i] = re[i] ** 2 + im[i] ** 2; im[i] = 0; sum += re[i]; }
    for (let i = 0; i < N * N; i++) re[i] /= sum;
    fft2d(re, im, N, -1);
    return [re, im];
  });
}
function blur(o: Cx, h: Cx): Float64Array {
  const re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) { re[i] = o[0][i] * h[0][i] - o[1][i] * h[1][i]; im[i] = o[0][i] * h[1][i] + o[1][i] * h[0][i]; }
  fft2d(re, im, N, 1);
  return re;
}

/** A photo: w × w samples of size px (µm at the sample). */
export interface Photo { data: Float64Array; w: number; px: number }
const LEVELS = 4;
export function photograph(t: TargetId, s: Scope, f = 200): Photo {
  return photos(`${t}|${s.na}|${s.fault}|${s.amt}|${t === 'ronchi' ? f : 0}`, () => {
    const o = spectrum(t, kOf(s), t === 'ronchi' ? f : 0), off = (N - W) / 2;
    const layers = s.fault === 'corners' ? Array.from({ length: LEVELS + 1 }, (_, i) => blur(o, otf(s, i / LEVELS))) : [blur(o, otf(s))];
    const img = new Float64Array(W * W);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const q = (j + off) * N + i + off;
      if (layers.length === 1) { img[j * W + i] = layers[0][q]; continue; }
      const x = (i + 0.5) * DX - HALF, y = (j + 0.5) * DX - HALF, c = ((x * x + y * y) / (2 * HALF ** 2)) * LEVELS, a = Math.min(LEVELS - 1, Math.floor(c)); // focus error grows as the square of the field height
      img[j * W + i] = layers[a][q] * (1 - c + a) + layers[a + 1][q] * (c - a);
    }
    const p = s.fault === 'pixels' ? Math.max(1, Math.round(s.amt)) : 1;
    if (p === 1) return { data: img, w: W, px: DX };
    const w = Math.floor(W / p), out = new Float64Array(w * w);
    for (let j = 0; j < w * p; j++) for (let i = 0; i < w * p; i++) out[Math.floor(j / p) * w + Math.floor(i / p)] += img[j * W + i] / (p * p);
    return { data: out, w, px: DX * p };
  });
}
/** The slide itself, for the picture on the left. */
export const drawing = (t: TargetId, f = 200): Float32Array => slides(`${t}${t === 'ronchi' ? f : 0}`, () => {
  const fn = slide(t, f), out = new Float32Array(4 * W * W), w = 2 * W;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { let s = 0; for (const v of [0.25, 0.75]) for (const u of [0.25, 0.75]) s += fn(((i + u) * DX) / 2 - HALF, ((j + v) * DX) / 2 - HALF); out[j * w + i] = s / 4; }
  return out;
});

const cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
/** Brightness of the photo at a point, between the pixels (cubic, so that reading does not add blur of its own). */
export function at(p: Photo, x: number, y: number) {
  const n = p.w, d = p.data, a = Math.max(0, Math.min(n - 1, (x + HALF) / p.px - 0.5)), b = Math.max(0, Math.min(n - 1, (y + HALF) / p.px - 0.5)), i = Math.floor(a), j = Math.floor(b), k = (v: number) => Math.max(0, Math.min(n - 1, v));
  const row = (q: number) => { const r = k(q) * n; return cubic(d[r + k(i - 1)], d[r + i], d[r + k(i + 1)], d[r + k(i + 2)], a - i); };
  return cubic(row(j - 1), row(j), row(j + 1), row(j + 2), b - j);
}

/** True MTF at the center of the field, camera pixels included, for lines that repeat along x or along y (f in lp/mm). */
export function trueMtf(s: Scope, f: number, dir: 'x' | 'y'): number {
  const h = otf(s), k = (f / 1000) * SPAN, i = Math.floor(k), t = k - i, g = (n: number) => { const q = dir === 'x' ? n : n * N; return n >= N / 2 ? 0 : Math.hypot(h[0][q], h[1][q]); };
  return (g(i) * (1 - t) + g(i + 1) * t) * (s.fault === 'pixels' ? Math.abs(sinc((f / 1000) * DX * Math.round(s.amt))) : 1);
}

/* ---------- reading the photos ---------- */

const contrast = (hi: number, lo: number) => (hi + lo > 1e-9 ? Math.max(0, (hi - lo) / (hi + lo)) : 0);
export const SEEN = 0.2;

export interface Bar extends Element { cx: number; cy: number }
/** Contrast of every USAF element, for lines that repeat along x (upright bars) and along y (lying bars). */
export function readUsaf(p: Photo, s: Scope) {
  const bars: Bar[] = USAF.map((q) => {
    const one = (x0: number, y0: number, alongX: boolean) => {
      const prof = (u: number) => { let m = 0; for (const v of [1.5, 2, 2.5, 3, 3.5]) { const [x, y] = alongX ? forward(s, x0 + u * q.b, y0 + v * q.b) : forward(s, x0 + v * q.b, y0 + u * q.b); m += at(p, x, y) / 5; } return m; };
      const ext = (a: number, hi: boolean) => { let e = hi ? -Infinity : Infinity; for (let k = 0; k <= 10; k++) { const v = prof(a + k / 10); e = hi ? Math.max(e, v) : Math.min(e, v); } return e; };
      return contrast(Math.min(ext(1, true), ext(3, true)), Math.max(ext(0, false), ext(2, false), ext(4, false)));
    };
    return { ...q, cx: one(q.x + 7 * q.b, q.y, true), cy: one(q.x, q.y, false) };
  });
  // the finest element still seen; after two lost ones in a row, anything finer is a false pattern
  const last = (k: 'cx' | 'cy') => { let r: Bar | null = null, lost = 0; for (const b of bars) { if (b[k] >= SEEN) { r = b; lost = 0; } else if (r && ++lost === 2) break; } return r; };
  return { bars, x: last('cx'), y: last('cy') };
}

/** MTF from the star: the first harmonic along short arcs, for lines that repeat along x (top and bottom of the star) and along y (left and right). */
export function readStar(p: Photo) {
  const f: number[] = [], x: number[] = [], y: number[] = [];
  for (let k = 0; k <= 40; k++) {
    const nu = 200 + k * 20, r = (1000 * STAR.cycles) / (2 * Math.PI * nu);
    const arc = (mid: number) => {
      let c = 0, d = 0, m = 0; const n = 150; // 5 whole cycles
      for (let i = 0; i < n; i++) { const a = mid + (((i + 0.5) / n - 0.5) * 2 * Math.PI * 5) / STAR.cycles, v = at(p, r * Math.cos(a), r * Math.sin(a)); c += v * Math.cos(STAR.cycles * a); d += v * Math.sin(STAR.cycles * a); m += v; }
      return (2 * Math.hypot(c, d)) / m / (4 / Math.PI);
    };
    f.push(nu); x.push((arc(Math.PI / 2) + arc(-Math.PI / 2)) / 2); y.push((arc(0) + arc(Math.PI)) / 2);
  }
  return { f, x, y };
}
/** First frequency at which a falling curve crosses a level; null if it never does. */
export function crossing(f: number[], m: number[], level: number): number | null {
  if (m[0] < level) return null;
  for (let i = 1; i < f.length; i++) if (m[i] < level) return f[i - 1] + ((f[i] - f[i - 1]) * (m[i - 1] - level)) / (m[i - 1] - m[i]);
  return null;
}

/** Contrast of the ruling in 3 × 3 parts of the field, row by row from the top left. */
export function readRonchi(p: Photo, f: number): number[] {
  const T = 1000 / f, out: number[] = [];
  for (const cy of [-24, 0, 24]) for (const cx of [-24, 0, 24]) {
    let s = 0, n = 0;
    for (let y = cy - 8; y <= cy + 8; y += 2) { let hi = -Infinity, lo = Infinity; for (let i = 0; i <= 60; i++) { const v = at(p, cx + (i / 60 - 0.5) * 2 * T, y); hi = Math.max(hi, v); lo = Math.min(lo, v); } s += contrast(hi, lo); n++; }
    out.push(s / n);
  }
  return out;
}

export interface Node { x: number; y: number; u: number; v: number }
/** Dot centers found in the photo, then one fit for scale and distortion. The camera only counts pixels: the pitch turns them into µm. */
export function readGrid(p: Photo, s: Scope) {
  const nodes: Node[] = [];
  for (const b of NODES) for (const a of NODES) {
    let [cx, cy] = forward(s, a * PITCH, b * PITCH);
    for (let pass = 0; pass < 3; pass++) {
      let w = 0, X = 0, Y = 0;
      for (let j = -15; j <= 15; j++) for (let i = -15; i <= 15; i++) { const dx = (i / 15) * PITCH * 0.5, dy = (j / 15) * PITCH * 0.5; if (Math.hypot(dx, dy) > PITCH * 0.5) continue; const v = 1 - at(p, cx + dx, cy + dy); w += v; X += v * dx; Y += v * dy; }
      cx += X / w; cy += Y / w;
    }
    nodes.push({ x: a * PITCH, y: b * PITCH, u: cx, v: cy });
  }
  const c = nodes[40], pts = nodes.filter((q) => q !== c).map((q) => { const r = Math.hypot(q.x, q.y), m = Math.hypot(q.u - c.u, q.v - c.v); return { r, m, t: (r / HALF) ** 2, z: r / m }; });
  const n = pts.length, st = pts.reduce((a, q) => a + q.t, 0), sz = pts.reduce((a, q) => a + q.z, 0), stt = pts.reduce((a, q) => a + q.t ** 2, 0), stz = pts.reduce((a, q) => a + q.t * q.z, 0);
  const slope = (n * stz - st * sz) / (n * stt - st * st), z0 = (sz - slope * st) / n, k = -slope / z0;
  return { nodes: nodes.map((q) => ({ ...q, u: q.u - c.u, v: q.v - c.v })), points: pts.map((q) => ({ r: q.r, d: (q.m * z0) / q.r - 1 })), edge: 1 / (1 - k) - 1, pixel: z0 * p.px };
}

/** Contrast of the rings along 36 directions (degrees, 0 to the right, clockwise). */
export function readCircles(p: Photo): number[] {
  return Array.from({ length: 36 }, (_, k) => {
    const a = (k * Math.PI) / 18, T = RINGS.period; let s = 0, n = 0;
    for (let r = 2 * T; r < 7 * T; r += T) { let hi = -Infinity, lo = Infinity; for (let i = 0; i <= 24; i++) { const v = at(p, (r + (i / 24) * T) * Math.cos(a), (r + (i / 24) * T) * Math.sin(a)); hi = Math.max(hi, v); lo = Math.min(lo, v); } s += contrast(hi, lo); n++; }
    return s / n;
  });
}

/** Slanted edge: distance of every pixel to the edge → edge profile → slope → Fourier transform. One direction only (across the edge). */
export function readEdge(p: Photo) {
  const L = 20, bin = p.px / 4, n = 2 * Math.round(L / bin), sum = new Float64Array(n), cnt = new Float64Array(n);
  for (let j = 0; j < p.w; j++) for (let i = 0; i < p.w; i++) {
    const x = (i + 0.5) * p.px - HALF, y = (j + 0.5) * p.px - HALF; if (Math.abs(y) > 20) continue; // the middle of the field
    const b = Math.floor((x * Math.cos(TILT) + y * Math.sin(TILT)) / bin + n / 2); if (b >= 0 && b < n) { sum[b] += p.data[j * p.w + i]; cnt[b]++; }
  }
  const e = Array.from(sum, (v, i) => (cnt[i] ? v / cnt[i] : NaN));
  for (let i = 1; i < n; i++) if (Number.isNaN(e[i])) e[i] = e[i - 1];
  const x = e.map((_, i) => (i - n / 2 + 0.5) * bin), l = e.map((_, i) => (i === 0 || i === n - 1 ? 0 : ((e[i + 1] - e[i - 1]) / (2 * bin)) * (Math.abs(x[i]) < L / 2 ? 1 : 0.5 - 0.5 * Math.cos((2 * Math.PI * x[i]) / L))));
  const f = Array.from({ length: 56 }, (_, i) => i * 20), area = l.reduce((a, v) => a + v, 0);
  const m = f.map((q) => { const k = q / 1000; let c = 0, d = 0; for (let i = 0; i < n; i++) { c += l[i] * Math.cos(2 * Math.PI * k * x[i]); d += l[i] * Math.sin(2 * Math.PI * k * x[i]); } return Math.hypot(c, d) / area / Math.max(0.2, sinc(2 * bin * k) * sinc(bin * k)); });
  return { x, e, l, f, m };
}

/** Width of a bead image at half its peak, across x and y, at the center and in the corner. */
export function readBeads(p: Photo, s: Scope) {
  const one = (X: number, Y: number) => {
    let [cx, cy] = forward(s, X, Y), best = -1;
    const x0 = cx, y0 = cy;
    for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) { const v = at(p, x0 + i * 0.15, y0 + j * 0.15); if (v > best) { best = v; cx = x0 + i * 0.15; cy = y0 + j * 0.15; } }
    const half = (dx: number, dy: number) => { let a = 0; while (a < 7 && at(p, cx + a * dx, cy + a * dy) > best / 2) a += 0.02; return a; };
    return { x: half(1, 0) + half(-1, 0), y: half(0, 1) + half(0, -1), cx, cy, peak: best };
  };
  return { center: one(0, 0), corner: one(28, 28) };
}

/** Ruler: positions of the long marks along a line that only they cross, then the best straight fit. */
export function readRuler(p: Photo, s: Scope) {
  const marks = [-30, -20, -10, 0, 10, 20, 30].map((x) => {
    const [cx, cy] = forward(s, x, -3); let w = 0, X = 0;
    for (let i = -60; i <= 60; i++) { const d = i * 0.05; let v = 0; for (const y of [-1.5, 0, 1.5]) v += (1 - at(p, cx + d, cy + y)) / 3; w += v; X += v * d; }
    return { x, u: (cx + X / w) / p.px };
  });
  const sxx = marks.reduce((a, q) => a + q.x ** 2, 0), mu = marks.reduce((a, q) => a + q.u, 0) / marks.length, slope = marks.reduce((a, q) => a + q.x * (q.u - mu), 0) / sxx;
  return { marks, pixel: 1 / slope, middle: 20 / (marks[4].u - marks[2].u), outer: 20 / ((marks[6].u - marks[5].u) + (marks[1].u - marks[0].u)) };
}

/** Contrast of each grating of the Richardson slide. */
export function readRichardson(p: Photo, s: Scope) {
  return GRATINGS.map((g) => {
    const T = g.nm / 100; let c = 0, n = 0;
    for (let y = -3; y <= 3; y += 1) { let hi = -Infinity, lo = Infinity; for (let i = 0; i <= 60; i++) { const [a, b] = forward(s, g.x + (i / 60 - 0.5) * Math.max(T, 1) * 1.5, g.y + y), v = at(p, a, b); hi = Math.max(hi, v); lo = Math.min(lo, v); } c += contrast(hi, lo); n++; }
    return { ...g, c: c / n };
  });
}
