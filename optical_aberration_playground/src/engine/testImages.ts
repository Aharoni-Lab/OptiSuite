/**
 * Procedurally generated test objects (intensity 0..1). All are synthetic and labeled as such in the UI.
 */
import type { Img } from './imaging';

export type TestImageId = 'usaf1951' | 'usaf' | 'siemens' | 'points' | 'grid' | 'beads' | 'neurons' | 'edge';

export const TEST_IMAGES: { id: TestImageId; label: string }[] = [
  { id: 'usaf1951', label: 'USAF 1951 resolution target (nested groups)' },
  { id: 'usaf', label: 'Progressive bar target (USAF-style elements)' },
  { id: 'siemens', label: 'Siemens star (36 cycles)' },
  { id: 'points', label: 'Point-source array' },
  { id: 'grid', label: 'Grid pattern' },
  { id: 'beads', label: 'Fluorescent beads (synthetic)' },
  { id: 'neurons', label: 'Neuronal fluorescence (synthetic)' },
  { id: 'edge', label: 'Slanted edge' },
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Supersampled rasterization of an indicator function f(x, y) (pixel units). */
function raster(w: number, h: number, f: (x: number, y: number) => number, ss = 4): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let a = 0; a < ss; a++) for (let b = 0; b < ss; b++) s += f(x + (b + 0.5) / ss, y + (a + 0.5) / ss);
    out[y * w + x] = s / (ss * ss);
  }
  return out;
}

function splat(out: Float32Array, w: number, h: number, cx: number, cy: number, sigma: number, amp: number) {
  const r = Math.ceil(3 * sigma) + 1;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
      const d2 = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
      out[y * w + x] += amp * Math.exp(-d2 / (2 * sigma * sigma));
    }
  }
}

/** Anti-aliased rectangles: exact area coverage of each pixel. Adds `amp × coverage` to `data`. */
function fillRects(data: Float32Array, w: number, h: number, rects: [number, number, number, number][], amp: number) {
  for (const [rx, ry, rw, rh] of rects) {
    for (let y = Math.max(0, Math.floor(ry)); y < Math.min(h, Math.ceil(ry + rh)); y++) {
      const cy = Math.min(y + 1, ry + rh) - Math.max(y, ry);
      for (let x = Math.max(0, Math.floor(rx)); x < Math.min(w, Math.ceil(rx + rw)); x++) {
        const cx = Math.min(x + 1, rx + rw) - Math.max(x, rx);
        data[y * w + x] += amp * cx * cy;
      }
    }
  }
}

/** 5 × 7 bitmaps of the element numbers 1–6 (rows top to bottom, bit 4 = leftmost column). */
const DIGITS: Record<number, number[]> = {
  1: [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  2: [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111],
  3: [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  4: [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  5: [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  6: [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
};

/**
 * Rectangles of a USAF 1951 target in its standard layout. One group pair (g, g + 1) at element-1 bar
 * width B: group g element 1 top right, its elements 2–6 down the left column, group g + 1 elements
 * 1–6 down the right column, and the next pair nested in the middle at B/4. Within a group the bar
 * width shrinks by 2^(−1/6) per element (frequency 2^(g + (e − 1)/6)). Each element is three
 * horizontal and three vertical bars, 5b long with spaces b. The pair spans 33B × 24B.
 */
function usaf1951Rects(x0: number, y0: number, B: number, out: [number, number, number, number][]) {
  if (B * Math.pow(2, -5 / 6) / 2 < 0.3) return; // finer than a third of a pixel: stop nesting
  const element = (x: number, y: number, b: number, e: number, labelLeft: boolean) => {
    const lx = labelLeft ? x : x + 12 * b + b;
    const ex = labelLeft ? x + 4.6 * b : x;
    for (let k = 0; k < 3; k++) out.push([ex, y + 2 * k * b, 5 * b, b]); // horizontal bars
    for (let k = 0; k < 3; k++) out.push([ex + 7 * b + 2 * k * b, y, b, 5 * b]); // vertical bars
    const fp = (5 * b) / 7; // label font pixel
    if (fp < 0.6) return; // unreadable: skip the number as a real target's would blur
    DIGITS[e].forEach((row, r) => { for (let c = 0; c < 5; c++) if (row & (1 << (4 - c))) out.push([lx + c * fp, y + r * fp, fp, fp]); });
  };
  const bw = (g: number, e: number) => B * Math.pow(2, -g - (e - 1) / 6);
  // group g: element 1 at the top right, label on its left
  element(x0 + 33 * B - 16.6 * B, y0, B, 1, true);
  // group g: elements 2–6 down the left column
  let y = y0;
  for (let e = 2; e <= 6; e++) { const b = bw(0, e); element(x0, y, b, e, true); y += 7 * b; }
  // group g + 1: elements 1–6 down the right column, labels on the right
  y = y0 + 7 * B;
  for (let e = 1; e <= 6; e++) { const b = bw(1, e); element(x0 + 33 * B - 8.3 * B, y, b, e, false); y += 7 * b; }
  // next pair, a quarter of the size, in the middle
  usaf1951Rects(x0 + 15.6 * B, y0 + 8 * B, B / 4, out);
}

export function makeTestImage(id: TestImageId, size = 512): Img {
  const w = size, h = size;
  let data: Float32Array;
  switch (id) {
    case 'siemens': {
      const cx = w / 2, cy = h / 2, R = w * 0.46, spokes = 36;
      data = raster(w, h, (x, y) => {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > R * R) return 0.5;
        const a = Math.atan2(dy, dx);
        return Math.sin(spokes * a) > 0 ? 1 : 0.0;
      }, 4);
      break;
    }
    case 'usaf1951': {
      // dark chrome bars on a bright field, as in a transmitted-light image of the target
      data = new Float32Array(w * h).fill(1);
      const B = (0.92 * w) / 33;
      const rects: [number, number, number, number][] = [];
      usaf1951Rects((w - 33 * B) / 2, (h - 24 * B) / 2, B, rects);
      fillRects(data, w, h, rects, -0.96);
      for (let i = 0; i < data.length; i++) data[i] = Math.max(0.04, data[i]);
      break;
    }
    case 'points': {
      data = new Float32Array(w * h);
      const step = w / 8;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) data[Math.floor(step * (i + 0.5)) * w + Math.floor(step * (j + 0.5))] = 1;
      break;
    }
    case 'grid': {
      const p = w / 16;
      data = raster(w, h, (x, y) => ((x % p) < 1.5 || (y % p) < 1.5 ? 1 : 0.05), 3);
      break;
    }
    case 'edge': {
      const t = Math.tan((5 * Math.PI) / 180);
      data = raster(w, h, (x, y) => (x - w / 2 > (y - h / 2) * t ? 0.9 : 0.1), 6);
      break;
    }
    case 'beads': {
      data = new Float32Array(w * h).fill(0.02);
      const r = rng(7);
      for (let i = 0; i < 120; i++) {
        const cx = r() * w, cy = r() * h;
        splat(data, w, h, cx, cy, 0.6, 0.6 + 0.4 * r());
        if (r() < 0.15) splat(data, w, h, cx + 2 + 3 * r(), cy + 2 * r(), 0.6, 0.8); // close pairs
      }
      break;
    }
    case 'neurons': {
      data = new Float32Array(w * h).fill(0.03);
      const r = rng(11);
      const branch = (x: number, y: number, ang: number, len: number, width: number, depth: number) => {
        for (let s = 0; s < len; s++) {
          ang += (r() - 0.5) * 0.25;
          x += Math.cos(ang); y += Math.sin(ang);
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const wd = width * (1 - (0.6 * s) / len);
          splat(data, w, h, x, y, Math.max(0.5, wd), 0.18);
          if (r() < 0.03) { // spine
            const sa = ang + (r() < 0.5 ? 1 : -1) * Math.PI / 2;
            splat(data, w, h, x + 3 * Math.cos(sa), y + 3 * Math.sin(sa), 0.7, 0.5);
          }
          if (depth < 3 && r() < 0.012) branch(x, y, ang + (r() - 0.5) * 1.6, len * 0.6, wd * 0.8, depth + 1);
        }
      };
      for (let c = 0; c < 4; c++) {
        const cx = w * (0.2 + 0.6 * r()), cy = h * (0.2 + 0.6 * r());
        splat(data, w, h, cx, cy, 6 + 3 * r(), 0.9);
        const nd = 4 + Math.floor(3 * r());
        for (let d = 0; d < nd; d++) branch(cx, cy, r() * 2 * Math.PI, 120 + 100 * r(), 2.2, 0);
      }
      break;
    }
    case 'usaf':
    default: {
      // Elements: three bars horizontal + three bars vertical; bar width shrinks by 2^(-1/6) per element.
      data = new Float32Array(w * h).fill(0.06);
      const rects: [number, number, number, number][] = [];
      let bw = w / 40; // starting bar width (px)
      let x0 = w * 0.04, y0 = h * 0.04, colW = 0;
      for (let e = 0; e < 30; e++) {
        const L = 5 * bw;
        const blockH = L + bw;
        if (y0 + blockH > h * 0.96) { y0 = h * 0.04; x0 += colW + bw * 2 + 6; colW = 0; }
        if (x0 + 11 * bw > w * 0.98) break;
        for (let b = 0; b < 3; b++) rects.push([x0 + b * 2 * bw, y0, bw, L]); // vertical bars
        for (let b = 0; b < 3; b++) rects.push([x0 + 6 * bw, y0 + b * 2 * bw, L, bw]); // horizontal bars
        colW = Math.max(colW, 11 * bw);
        y0 += blockH + Math.max(3, bw * 1.5);
        bw *= Math.pow(2, -1 / 6);
        if (bw < 0.35) break;
      }
      fillRects(data, w, h, rects, 0.94);
      for (let i = 0; i < data.length; i++) data[i] = Math.min(1, data[i]);
      break;
    }
  }
  let mx = 0;
  for (let i = 0; i < data.length; i++) mx = Math.max(mx, data[i]);
  if (mx > 0) for (let i = 0; i < data.length; i++) data[i] /= mx;
  return { w, h, data };
}
