/**
 * Pure physics of the arcade games (real-time 2D games): a 2D ray tracer with Snell refraction, total
 * internal reflection and mirrors (Snell shooter), Zernike-mode drift and correction (Seidel detective),
 * and glass dispersion for a two-glass doublet (Achromat runner). No UI here, so it is unit tested.
 */
import { fft2d } from '../../engine/fft';
import { zernike } from '../../engine/zernike';
import { uni, pick, type GameLevel, type Rnd } from './logic';

/* ---------------------------------------------------------------- 2D rays ---------------------------------------------------------------- */

export interface V2 { x: number; y: number }
export interface Medium { pts: V2[]; n: number; name: string }
export interface Seg { a: V2; b: V2 }
export interface RayScene { w: number; h: number; media: Medium[]; mirrors: Seg[]; walls: Seg[] }
export interface RayPath { pts: V2[]; tir: V2[]; end: 'edge' | 'wall' | 'bounces' }

const dot = (a: V2, b: V2) => a.x * b.x + a.y * b.y;
const norm = (a: V2): V2 => { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l }; };

export function insidePoly(p: V2, pts: V2[]) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Ray–segment intersection distance t (ray p + t·d), or Infinity. */
function hitSeg(p: V2, d: V2, a: V2, b: V2) {
  const ex = b.x - a.x, ey = b.y - a.y, den = d.x * ey - d.y * ex;
  if (Math.abs(den) < 1e-12) return Infinity;
  const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den, u = ((a.x - p.x) * d.y - (a.y - p.y) * d.x) / den;
  return t > 1e-6 && u >= 0 && u <= 1 ? t : Infinity;
}

/** Refract unit direction d at a surface with unit normal nrm (either side) from index n1 to n2; null on total internal reflection. */
export function refract(d: V2, nrm: V2, n1: number, n2: number): V2 | null {
  let n = nrm, c = -dot(n, d);
  if (c < 0) { n = { x: -n.x, y: -n.y }; c = -c; }
  const eta = n1 / n2, k = 1 - eta * eta * (1 - c * c);
  if (k < 0) return null;
  const f = eta * c - Math.sqrt(k);
  return norm({ x: eta * d.x + f * n.x, y: eta * d.y + f * n.y });
}
export const reflect = (d: V2, n: V2): V2 => { const k = 2 * dot(d, n); return { x: d.x - k * n.x, y: d.y - k * n.y }; };

/** Trace a ray through non-overlapping media (index n inside, air outside), mirrors and opaque walls. */
export function traceRay(scene: RayScene, start: V2, dir: V2, maxBounces = 40): RayPath {
  let p = start, d = norm(dir);
  let cur = scene.media.findIndex((m) => insidePoly(p, m.pts));
  const pts = [p], tir: V2[] = [];
  for (let k = 0; k < maxBounces; k++) {
    let best = Infinity, kind: 'edge' | 'medium' | 'mirror' | 'wall' = 'edge', mi = -1, a: V2 = p, b: V2 = p;
    scene.media.forEach((m, i) => m.pts.forEach((q, j) => {
      const r = m.pts[(j + 1) % m.pts.length], t = hitSeg(p, d, q, r);
      if (t < best) { best = t; kind = 'medium'; mi = i; a = q; b = r; }
    }));
    for (const s of scene.mirrors) { const t = hitSeg(p, d, s.a, s.b); if (t < best) { best = t; kind = 'mirror'; a = s.a; b = s.b; } }
    for (const s of scene.walls) { const t = hitSeg(p, d, s.a, s.b); if (t < best) { best = t; kind = 'wall'; a = s.a; b = s.b; } }
    // the frame
    const tx = d.x > 0 ? (scene.w - p.x) / d.x : d.x < 0 ? -p.x / d.x : Infinity;
    const ty = d.y > 0 ? (scene.h - p.y) / d.y : d.y < 0 ? -p.y / d.y : Infinity;
    const tf = Math.min(tx, ty);
    if (tf <= best) { pts.push({ x: p.x + tf * d.x, y: p.y + tf * d.y }); return { pts, tir, end: 'edge' }; }
    const q = { x: p.x + best * d.x, y: p.y + best * d.y };
    pts.push(q);
    if (kind === 'wall') return { pts, tir, end: 'wall' };
    const nrm = norm({ x: -(b.y - a.y), y: b.x - a.x });
    if (kind === 'mirror') { d = norm(reflect(d, nrm)); p = q; continue; }
    const entering = cur !== mi;
    const n1 = cur >= 0 ? scene.media[cur].n : 1, n2 = entering ? scene.media[mi].n : 1;
    const t = refract(d, nrm, n1, n2);
    if (t) { d = t; cur = entering ? mi : -1; } else { d = norm(reflect(d, nrm)); tir.push(q); }
    p = q;
  }
  return { pts, tir, end: 'bounces' };
}

/** Does the polyline pass within r of c? Returns the distance along the path, or -1. */
export function pathHits(pts: V2[], c: V2, r: number) {
  let s = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], ab = { x: b.x - a.x, y: b.y - a.y }, L = Math.hypot(ab.x, ab.y);
    const u = Math.max(0, Math.min(1, ((c.x - a.x) * ab.x + (c.y - a.y) * ab.y) / (L * L || 1)));
    if (Math.hypot(a.x + u * ab.x - c.x, a.y + u * ab.y - c.y) <= r) return s + u * L;
    s += L;
  }
  return -1;
}

const rect = (x: number, y: number, w: number, h: number): V2[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const lensPoly = (cx: number, cy: number, half: number, R: number, steps = 14): V2[] => {
  // biconvex lens with vertical axis of symmetry along y: two circular arcs of radius R, aperture ±half in x
  const sag = R - Math.sqrt(R * R - half * half), out: V2[] = [];
  for (let i = 0; i <= steps; i++) { const x = -half + (2 * half * i) / steps; out.push({ x: cx + x, y: cy - (Math.sqrt(R * R - x * x) - (R - sag)) }); }
  for (let i = steps; i >= 0; i--) { const x = -half + (2 * half * i) / steps; out.push({ x: cx + x, y: cy + (Math.sqrt(R * R - x * x) - (R - sag)) }); }
  return out;
};

export const SHOOTER_W = 640, SHOOTER_H = 420;
export interface ShooterLevel { scene: RayScene; turret: V2; zones: { x0: number; x1: number; y0: number; y1: number }[]; speed: number; preview: 'first' | 'none'; time: number; targets: number; tip: string }

/** The three Snell shooter arenas. Targets swim inside the zones. */
export function shooterLevel(level: GameLevel): ShooterLevel {
  const W = SHOOTER_W, H = SHOOTER_H;
  if (level === 0) return {
    scene: { w: W, h: H, media: [{ name: 'water', n: 1.33, pts: rect(0, 150, W, H - 150) }], mirrors: [], walls: [] },
    turret: { x: W / 2, y: 22 }, zones: [{ x0: 30, x1: W - 30, y0: 200, y1: H - 25 }, { x0: 30, x1: W - 30, y0: 60, y1: 120 }],
    speed: 40, preview: 'first', time: 45, targets: 4,
    tip: 'Light bends toward the normal when it enters water (n = 1.33), so a fish is not where a straight line from the laser points.',
  };
  if (level === 1) return {
    scene: { w: W, h: H, media: [
      { name: 'glass block', n: 1.5, pts: rect(60, 150, 150, 70) },
      { name: 'prism', n: 1.6, pts: [{ x: 300, y: 110 }, { x: 380, y: 250 }, { x: 220, y: 250 }] },
      { name: 'lens', n: 1.5, pts: lensPoly(510, 190, 75, 120) },
    ], mirrors: [], walls: [{ a: { x: 0, y: 280 }, b: { x: 40, y: 280 } }, { a: { x: 230, y: 285 }, b: { x: 290, y: 285 } }, { a: { x: 600, y: 280 }, b: { x: W, y: 280 } }] },
    turret: { x: W / 2, y: H - 20 }, zones: [{ x0: 30, x1: W - 30, y0: 25, y1: 95 }],
    speed: 55, preview: 'first', time: 45, targets: 3,
    tip: 'A prism bends light toward its thick base; a convex lens bends rays toward its axis. Steep rays can be trapped inside by total internal reflection.',
  };
  const wall = (x0: number, y0: number, x1: number, y1: number): Seg => ({ a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
  return {
    scene: { w: W, h: H, media: [
      { name: 'right-angle prism', n: 1.52, pts: [{ x: 70, y: 210 }, { x: 170, y: 310 }, { x: 170, y: 210 }] },
      { name: 'light pipe', n: 1.5, pts: rect(70, 120, 40, 80) },
    ], mirrors: [wall(540, 412, 580, 372)], walls: [
      wall(0, 105, 60, 105), wall(120, 105, 520, 105), wall(580, 105, W, 105),
      wall(60, 105, 60, 200), wall(120, 105, 120, 200), wall(520, 105, 520, 360), wall(580, 105, 580, 360),
    ] },
    turret: { x: W / 2, y: H - 20 }, zones: [{ x0: 20, x1: W - 20, y0: 20, y1: 90 }],
    speed: 35, preview: 'none', time: 60, targets: 4,
    tip: 'No straight shot clears the wall. Total internal reflection in the right-angle prism turns light by 90° and the glass rod guides it up; or use the mirror as a periscope.',
  };
}

/* ------------------------------------------------------- Seidel detective ------------------------------------------------------- */

export const SEIDEL_TERMS = [
  { id: 'defocus', label: 'Defocus', n: 2, m: 0, seidel: 'W₀₂₀' },
  { id: 'astig0', label: 'Astigmatism 0°', n: 2, m: 2, seidel: 'W₂₂₂' },
  { id: 'astig45', label: 'Astigmatism 45°', n: 2, m: -2, seidel: 'W₂₂₂' },
  { id: 'comaX', label: 'Coma x', n: 3, m: 1, seidel: 'W₁₃₁' },
  { id: 'comaY', label: 'Coma y', n: 3, m: -1, seidel: 'W₁₃₁' },
  { id: 'sph', label: 'Spherical', n: 4, m: 0, seidel: 'W₀₄₀' },
] as const;
export type SeidelId = typeof SEIDEL_TERMS[number]['id'];
export const SEIDEL_ACTIVE: Record<GameLevel, SeidelId[]> = {
  0: ['defocus', 'astig0', 'astig45'],
  1: ['defocus', 'astig0', 'astig45', 'comaX', 'comaY'],
  2: ['defocus', 'astig0', 'astig45', 'comaX', 'comaY', 'sph'],
};
export const SEIDEL_RULES = [
  { gap: [6, 9], jump: [0.12, 0.2], drift: 0.012, noise: 0.004, hints: 'bars' },
  { gap: [4.5, 7], jump: [0.12, 0.22], drift: 0.02, noise: 0.006, hints: 'wave' },
  { gap: [3.5, 5.5], jump: [0.14, 0.24], drift: 0.03, noise: 0.008, hints: 'none' },
] as const;
export const SEIDEL_TIME = 75;

/** Strehl ratio of orthonormal Zernike coefficients (waves RMS), Maréchal approximation. */
export const seidelStrehl = (c: number[]) => Math.exp(-((2 * Math.PI) ** 2) * c.reduce((s, v) => s + v * v, 0));

/** A new culprit: which term jumps, by how much, and which way it keeps drifting. */
export function seidelCase(level: GameLevel, r: Rnd, last?: SeidelId) {
  const pool = SEIDEL_ACTIVE[level].filter((t) => t !== last);
  const id = pick(pool, r), rule = SEIDEL_RULES[level], sign = r() < 0.5 ? -1 : 1;
  return { id, jump: sign * uni(rule.jump[0], rule.jump[1], r), drift: sign * rule.drift, next: uni(rule.gap[0], rule.gap[1], r) };
}

/** Fast PSF renderer for a fixed set of Zernike modes: precomputed pupil samples, one FFT per frame. */
export function makePsfRenderer(GN = 128, GR = 11, half = 32) {
  const idx: number[] = [], basis = SEIDEL_TERMS.map(() => [] as number[]);
  for (let y = -GR; y <= GR; y++) for (let x = -GR; x <= GR; x++) {
    const rho = Math.hypot(x, y) / GR; if (rho > 1) continue;
    idx.push(((-y + GN) % GN) * GN + ((x + GN) % GN));
    const th = Math.atan2(y, x);
    SEIDEL_TERMS.forEach((t, k) => basis[k].push(zernike(t.n, t.m, rho, th)));
  }
  const re = new Float64Array(GN * GN), im = new Float64Array(GN * GN), w = 2 * half + 1, out = new Float64Array(w * w), p0 = idx.length ** 2;
  return {
    w,
    render(c: number[]) {
      re.fill(0); im.fill(0);
      for (let i = 0; i < idx.length; i++) {
        let ph = 0; for (let k = 0; k < c.length; k++) ph += c[k] * basis[k][i];
        ph *= 2 * Math.PI; re[idx[i]] = Math.cos(ph); im[idx[i]] = Math.sin(ph);
      }
      fft2d(re, im, GN, -1);
      for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) {
        const i = ((y + GN) % GN) * GN + ((x + GN) % GN);
        out[(y + half) * w + (x + half)] = (re[i] * re[i] + im[i] * im[i]) / p0;
      }
      return out;
    },
  };
}

/* ------------------------------------------------------------ Achromat ------------------------------------------------------------ */

/** Sellmeier coefficients (λ in µm) of four Schott glasses. */
export const GLASSES = {
  'N-BK7': { kind: 'crown', B: [1.03961212, 0.231792344, 1.01046945], C: [0.00600069867, 0.0200179144, 103.560653] },
  'N-FK51A': { kind: 'crown', B: [0.971247817, 0.216901417, 0.904651666], C: [0.00472301995, 0.0153575612, 168.68133] },
  'F2': { kind: 'flint', B: [1.34533359, 0.209073176, 0.937357162], C: [0.00997743871, 0.0470450767, 111.886764] },
  'N-SF11': { kind: 'flint', B: [1.73759695, 0.313747346, 1.89878101], C: [0.013188707, 0.0623068142, 155.23629] },
} as const;
export type GlassId = keyof typeof GLASSES;
export const glassN = (g: GlassId, lam: number) => {
  const s = GLASSES[g], l2 = lam * lam;
  return Math.sqrt(1 + s.B.reduce((a, b, i) => a + (b * l2) / (l2 - s.C[i]), 0));
};
export const LINES = { g: 0.4358, F: 0.4861, d: 0.5876, C: 0.6563 } as const;
export const glassV = (g: GlassId) => (glassN(g, LINES.d) - 1) / (glassN(g, LINES.F) - glassN(g, LINES.C));

/** Focal length (mm) at λ of a thin doublet: total d-line power 1/fd, flint share s = φ_flint/φ_total. */
export function doubletFocus(crown: GlassId, flint: GlassId, fd: number, s: number, lam: number) {
  const P = 1 / fd, p2 = s * P, p1 = P - p2;
  return 1 / (p1 * (glassN(crown, lam) - 1) / (glassN(crown, LINES.d) - 1) + p2 * (glassN(flint, lam) - 1) / (glassN(flint, LINES.d) - 1));
}
/** Flint share that makes the F and C foci coincide: s = −V_flint/(V_crown − V_flint). */
export const achromatShare = (crown: GlassId, flint: GlassId) => -glassV(flint) / (glassV(crown) - glassV(flint));

export const ACHRO_COLORS = [
  { lam: LINES.g, name: 'violet (g, 436 nm)', css: '#8a4dff' },
  { lam: LINES.F, name: 'blue (F, 486 nm)', css: '#2f8cff' },
  { lam: LINES.d, name: 'yellow-green (d, 588 nm)', css: '#c8d400' },
  { lam: LINES.C, name: 'red (C, 656 nm)', css: '#ff3b30' },
] as const;
export const ACHRO_RULES = [
  { colors: [1, 2, 3], glasses: [['N-BK7', 'F2']], tol: 0.3, speed: 0.09, swap: 0, time: 60 },
  { colors: [1, 2, 3], glasses: [['N-BK7', 'F2'], ['N-BK7', 'N-SF11'], ['N-FK51A', 'F2']], tol: 0.18, speed: 0.13, swap: 15, time: 75 },
  { colors: [0, 1, 2, 3], glasses: [['N-BK7', 'F2'], ['N-BK7', 'N-SF11'], ['N-FK51A', 'N-SF11'], ['N-FK51A', 'F2']], tol: 0.1, speed: 0.16, swap: 15, time: 90 },
] as const;
export const ACHRO_F = [70, 130] as const;
export const ACHRO_S = [-2.2, 0.6] as const;

/** Where the sensor wants to be at time t (mm): a smooth, never-repeating path inside the focal range. */
export const sensorPath = (t: number, speed: number, seed: number) =>
  100 + 14 * Math.sin(speed * t * 2.1 + seed) + 5 * Math.sin(speed * t * 5.3 + 2 * seed) * Math.min(1, t / 8);

/** Blur of each color on the sensor (mm of focus error) and a 0–1 sharpness for scoring. */
export function achromatSharpness(foci: number[], sensor: number, tol: number) {
  const err = foci.map((f) => f - sensor), worst = Math.max(...err.map(Math.abs));
  return { err, worst, sharp: Math.exp(-((worst / tol) ** 2)) };
}
