/**
 * Diffraction spikes: which straight edge in the pupil makes which spike.
 *
 * One rule covers every telescope: a straight strut or mirror edge spreads light perpendicular to itself,
 * to both sides of the star. Parallel edges share one spike line, so
 *     number of spikes = 2 × (number of different edge directions).
 *
 * Angles are in degrees, counterclockwise from +x (y up). Strut widths and exact angles are approximate.
 * No DOM here; tested in tests/spikes.test.ts.
 */
import { inHex, psf, type Pupil } from './telescopeLogic';

export interface SpikeLine {
  /** Direction of the spike line, 0 ≤ axis < 180. */
  axis: number;
  /** Outward directions of the struts that feed this line. */
  struts: number[];
  /** Direction (0–180) of the hexagon edges that feed this line, if any. */
  hexEdge?: number;
}

export interface SpikeScope {
  id: 'hubble' | 'webb' | 'roman';
  struts: number[];
  hex: boolean;
  /** Radius of the central obscuration as a fraction of the pupil radius. */
  obsc: number;
}

export const SCOPES: SpikeScope[] = [
  { id: 'hubble', struts: [90, 0, 270, 180], hex: false, obsc: 0.33 },
  { id: 'webb', struts: [90, 240, 300], hex: true, obsc: 0 },
  { id: 'roman', struts: [82, 98, 202, 218, 322, 338], hex: false, obsc: 0.31 },
];

const mod = (v: number, m: number) => ((v % m) + m) % m;
/** Smallest angle between two undirected lines, in degrees. */
export const lineAngle = (a: number, b: number) => { const d = mod(a - b, 180); return Math.min(d, 180 - d); };

/** Group struts and hexagon edges by the spike line they make (perpendicular to themselves). */
export function spikeLines(struts: number[], hex = false): SpikeLine[] {
  const out: SpikeLine[] = [];
  const at = (edgeDir: number) => {
    const axis = mod(edgeDir + 90, 180);
    let l = out.find((o) => lineAngle(o.axis, axis) < 0.5);
    if (!l) { l = { axis, struts: [] }; out.push(l); }
    return l;
  };
  for (const s of struts) at(s).struts.push(s);
  if (hex) for (const e of [0, 60, 120]) at(e).hexEdge = e;
  return out;
}

/** n struts evenly spaced around the circle, the first one at angle `rot`. */
export const evenStruts = (n: number, rot = 90) => Array.from({ length: n }, (_, k) => mod(rot + (k * 360) / n, 360));

/** Centers of the 18 segments for a hexagon of circumradius a (y up). */
export function hexCenters(a: number): [number, number][] {
  const out: [number, number][] = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
    if (Math.abs(q + r) > 2 || (q === 0 && r === 0)) continue;
    out.push([1.5 * a * q, Math.sqrt(3) * a * (r + q / 2)]);
  }
  return out;
}

/**
 * Pupil with soft (area-averaged) edges, so that slanted struts do not turn into staircases, which would
 * add false horizontal and vertical spikes. `d` is the diameter in samples, `w` the strut width in samples.
 */
export function strutPupil(n: number, d: number, struts: number[], opt: { obsc?: number; hex?: boolean; w?: number } = {}): Pupil {
  const { obsc = 0, hex = false, w = 2 } = opt, S = 5, R = d / 2, a = d / 8, c = n / 2;
  const amp = new Float64Array(n * n), seg = new Int16Array(n * n).fill(-1), centers = hex ? hexCenters(a) : [[0, 0] as [number, number]];
  const dirs = struts.map((t) => [Math.cos((t * Math.PI) / 180), Math.sin((t * Math.PI) / 180)]);
  const open = (x: number, y: number) => {
    const r = Math.hypot(x, y);
    if (r > R * 1.02 || r < obsc * R) return false;
    for (const [ux, uy] of dirs) if (x * ux + y * uy > 0 && Math.abs(y * ux - x * uy) < w / 2) return false;
    return hex ? centers.some(([hx, hy]) => inHex(x - hx, y - hy, a - 0.6)) : r <= R;
  };
  const lo = Math.floor(c - R - 2), hi = Math.ceil(c + R + 2);
  for (let j = lo; j < hi; j++) for (let i = lo; i < hi; i++) {
    let s = 0;
    for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) if (open(i - c + (u + 0.5) / S, c - j - (v + 0.5) / S)) s++;
    amp[j * n + i] = s / (S * S);
    if (s) seg[j * n + i] = 0;
  }
  return { n, amp, seg, centers, a: hex ? a : R };
}

/**
 * Star image through a filter `band` wide (fraction of the center wavelength), normalized to a peak of 1.
 * The pattern scales with wavelength, so the rings average out and the spikes, which are radial, remain.
 */
export function broadbandStar(p: Pupil, band = 0.35, waves = 9): Float64Array {
  const { n } = p, mono = psf(p), c = n / 2, out = new Float64Array(n * n);
  for (let k = 0; k < waves; k++) {
    const s = 1 + band * (k / (waves - 1) - 0.5);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = c + (i - c) / s, y = c + (j - c) / s, x0 = Math.floor(x), y0 = Math.floor(y);
      if (x0 < 0 || y0 < 0 || x0 >= n - 1 || y0 >= n - 1) continue;
      const fx = x - x0, fy = y - y0, q = y0 * n + x0;
      out[j * n + i] += ((mono[q] * (1 - fx) + mono[q + 1] * fx) * (1 - fy) + (mono[q + n] * (1 - fx) + mono[q + n + 1] * fx) * fy) / (s * s);
    }
  }
  const peak = out[c * n + c];
  for (let k = 0; k < out.length; k++) out[k] /= peak;
  return out;
}

/** Mean brightness along a ray from the star at `deg`, between radii r0 and r1 (samples). */
export function rayMean(img: Float64Array, n: number, deg: number, r0: number, r1: number) {
  const c = n / 2, t = (deg * Math.PI) / 180;
  let s = 0, m = 0;
  for (let r = r0; r <= r1; r += 0.5) { s += img[Math.round(c - r * Math.sin(t)) * n + Math.round(c + r * Math.cos(t))]; m++; }
  return s / m;
}
