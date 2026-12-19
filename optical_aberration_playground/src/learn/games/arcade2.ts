/**
 * Physics of the second set of arcade games: a Gaussian beam carried along a folded path with thin lenses
 * (Buzz beam), the thin-lens equation and depth of focus (Image catcher), and the array factor of a phased
 * array with its grating lobes (Phased-array defender). No UI here, so it is unit tested.
 */
import { uni, type GameLevel, type Rnd } from './logic';
import type { V2 } from './arcade';

/* ----------------------------------------------------------- Buzz beam ----------------------------------------------------------- */

/** Wavelength in drawing pixels: the beam is drawn ~100× too wide so its waist and spread are visible. */
export const BEAM_LAMBDA = 1.26;
export interface BeamLens { at: number; f: number; label: string }
export interface BeamLevel { verts: V2[]; lenses: BeamLens[]; w0: number; margin: number; par: number; name: string; tip: string }
export interface BeamSample { x: number; y: number; s: number; w: number; tx: number; ty: number }

export const BEAM_LEVELS: BeamLevel[] = [
  {
    name: 'The relay', w0: 15, margin: 14, par: 22,
    verts: [{ x: 30, y: 330 }, { x: 250, y: 330 }, { x: 360, y: 95 }, { x: 610, y: 95 }],
    lenses: [{ at: 100, f: 140, label: 'lens f 140' }, { at: 490, f: 250, label: 'lens f 250' }],
    tip: 'A lens squeezes the beam to a narrow waist at its focus; after it the beam spreads again. The second lens makes it parallel, but wider (×f₂/f₁).',
  },
  {
    name: 'The beam expander', w0: 6, margin: 10, par: 30,
    verts: [{ x: 30, y: 70 }, { x: 250, y: 70 }, { x: 130, y: 205 }, { x: 430, y: 205 }, { x: 300, y: 345 }, { x: 610, y: 345 }],
    lenses: [{ at: 60, f: -50, label: 'f −50' }, { at: 160, f: 150, label: 'f 150' }, { at: 560, f: 170, label: 'f 170' }, { at: 900, f: 120, label: 'f 120' }],
    tip: 'A negative and a positive lens, separated by the sum of their focal lengths, make a ×3 beam expander: wider beam, smaller divergence. Then two lenses relay a focus.',
  },
  {
    name: 'The tight focus', w0: 8, margin: 7, par: 38,
    verts: [{ x: 30, y: 355 }, { x: 175, y: 355 }, { x: 70, y: 250 }, { x: 330, y: 250 }, { x: 215, y: 140 }, { x: 470, y: 140 }, { x: 360, y: 40 }, { x: 610, y: 40 }],
    lenses: [{ at: 70, f: 90, label: 'f 90' }, { at: 330, f: 170, label: 'f 170' }, { at: 640, f: 60, label: 'f 60' }, { at: 820, f: 120, label: 'f 120' }],
    tip: 'A short focal length gives a small waist w₀ = λf/(πw) that spreads fast (Rayleigh range πw₀²/λ). Keep the ring centered where the beam is wide.',
  },
];

/** Sample the folded beam every `step` px: center line, direction, and 1/e² radius from Gaussian (ABCD) propagation. */
export function beamSamples(L: BeamLevel, step = 2): BeamSample[] {
  const segs = L.verts.slice(1).map((b, i) => { const a = L.verts[i], len = Math.hypot(b.x - a.x, b.y - a.y); return { a, len, tx: (b.x - a.x) / len, ty: (b.y - a.y) / len }; });
  const total = segs.reduce((s, g) => s + g.len, 0);
  // q-parameter in drawing units: start at a waist
  let qr = 0, qi = (Math.PI * L.w0 * L.w0) / BEAM_LAMBDA; // q = qr + i·qi
  const lenses = [...L.lenses].sort((a, b) => a.at - b.at);
  let li = 0, segI = 0, segStart = 0;
  const out: BeamSample[] = [];
  for (let s = 0; s <= total + 1e-9; s += step) {
    while (li < lenses.length && lenses[li].at <= s) {
      // 1/q' = 1/q − 1/f
      const d = qr * qr + qi * qi, ir = qr / d - 1 / lenses[li].f, ii = -qi / d, d2 = ir * ir + ii * ii;
      qr = ir / d2; qi = -ii / d2; li++;
    }
    while (segI < segs.length - 1 && s > segStart + segs[segI].len) { segStart += segs[segI].len; segI++; }
    const g = segs[segI], u = Math.min(g.len, s - segStart);
    const d = qr * qr + qi * qi, imInv = -qi / d;
    out.push({ x: g.a.x + g.tx * u, y: g.a.y + g.ty * u, s, w: Math.sqrt(-BEAM_LAMBDA / (Math.PI * imInv)), tx: g.tx, ty: g.ty });
    qr += step;
  }
  return out;
}
export const beamRing = (L: BeamLevel, smp: BeamSample[]) => Math.max(...smp.map((p) => p.w)) + L.margin;
/** Nearest sample to p within [from − back, from + ahead]. */
export function nearestSample(smp: BeamSample[], p: V2, from: number, back = 15, ahead = 40) {
  let best = -1, bd = Infinity;
  for (let i = Math.max(0, from - back); i <= Math.min(smp.length - 1, from + ahead); i++) {
    const d = Math.hypot(smp[i].x - p.x, smp[i].y - p.y); if (d < bd) { bd = d; best = i; }
  }
  return { i: best, d: bd };
}
/** Does the beam touch the ring? The beam's edge must stay inside the ring: offset + w ≤ R. */
export const beamTouches = (offset: number, w: number, R: number) => offset + w > R;

/* --------------------------------------------------------- Image catcher --------------------------------------------------------- */

export const CATCH = { lensX: 230, axisY: 185, D: 80, screenMax: 400, blurTol: 4 } as const;
/** Thin lens: image distance (positive = real image behind the lens) and magnification. */
export function imageOf(f: number, so: number) {
  const si = (f * so) / (so - f);
  return { si, m: -si / so, real: si > 0 };
}
/** Blur-spot diameter (px) on a screen at distance x behind the lens for an image at si. */
export const blurSpot = (x: number, si: number) => (CATCH.D * Math.abs(x - si)) / si;
export const snapSharpness = (x: number, si: number) => Math.exp(-((blurSpot(x, si) / CATCH.blurTol) ** 2));

export const CATCH_RULES = [
  { f: [90, 90], virtual: 0, drift: 0, time: 50, name: 'Fixed lens' },
  { f: [65, 115], virtual: 0.25, drift: 0, time: 60, name: 'Zoom lens and magnifiers' },
  { f: [60, 115], virtual: 0.3, drift: 22, time: 60, name: 'Moving subjects' },
] as const;
/** A new subject: lens focal length and object distance; real images always land on the screen rail. */
export function catchSubject(level: GameLevel, r: Rnd) {
  const rule = CATCH_RULES[level], f = uni(rule.f[0], rule.f[1], r);
  const virtual = r() < rule.virtual;
  const so = virtual ? uni(0.35 * f, 0.8 * f, r) : uni(Math.max(1.4 * f, (f * CATCH.screenMax) / (CATCH.screenMax - f) + 8 + rule.drift * 2), Math.min(3.6 * f, 215), r);
  return { f, so, h: uni(22, 40, r) };
}

/* ----------------------------------------------------- Phased-array defender ----------------------------------------------------- */

/** Normalized array factor of N isotropic elements, spacing d (in wavelengths), phase step φ, at angle θ from broadside. */
export function arrayFactor(N: number, d: number, phi: number, theta: number) {
  const psi = 2 * Math.PI * d * Math.sin(theta) + phi, den = N * Math.sin(psi / 2);
  if (Math.abs(den) < 1e-9) return 1;
  const v = Math.sin((N * psi) / 2) / den;
  return v * v;
}
/** Phase step that points the main lobe at θ0. */
export const steerPhase = (d: number, theta0: number) => -2 * Math.PI * d * Math.sin(theta0);
/** Angles of the grating lobes: sin θ = sin θ0 + m/d for m ≠ 0 inside the visible range. */
export function gratingLobes(d: number, theta0: number) {
  const out: number[] = [];
  for (let m = -4; m <= 4; m++) { if (!m) continue; const s = Math.sin(theta0) + m / d; if (Math.abs(s) <= 1) out.push(Math.asin(s)); }
  return out;
}
/** Half-power beam width (rad) near broadside ≈ 0.886 λ/(N d). */
export const beamWidth = (N: number, d: number) => 0.886 / (N * d);

export const ARRAY_RULES = [
  { N: 4, d: 0.5, spawn: 2.4, speed: 22, sats: 0, time: 60, name: 'Four antennas' },
  { N: 8, d: 0.5, spawn: 1.7, speed: 28, sats: 0, time: 60, name: 'Eight antennas' },
  { N: 8, d: 1.25, spawn: 1.8, speed: 26, sats: 2, time: 75, name: 'Wide spacing: grating lobes' },
] as const;
