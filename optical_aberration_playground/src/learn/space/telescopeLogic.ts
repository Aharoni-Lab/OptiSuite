/**
 * Physics for the space-telescope chapter: telescope pupils (JWST-like segmented hexagons, a Hubble-like
 * obscured circle with a four-vane spider, a clear circle), PSFs by FFT, Strehl and the Maréchal
 * approximation, JWST-like segment commissioning states, field-dependent PSF ellipticity from Seidel
 * terms (the Roman weak-lensing problem), and an ideal coronagraph with a deformable-mirror correction.
 *
 * Geometry is simplified and labeled as such in the lessons: segment gaps, strut widths and the exact
 * strut angles are approximate. No DOM here, so everything is unit tested (tests/space.test.ts).
 */
import { fft2d, fftshift } from '../../engine/fft';

/* ------------------------------------------------------------------ random numbers */

/** Small deterministic generator (mulberry32) so a "new mirror" is reproducible in tests. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gauss(r: () => number) {
  const u = Math.max(1e-12, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* ------------------------------------------------------------------ pupils */

export interface Pupil {
  n: number;
  /** Amplitude (0 or 1) per sample, row-major, y down. */
  amp: Float64Array;
  /** Segment index per sample (−1 outside any segment). */
  seg: Int16Array;
  /** Segment centers in samples, relative to the grid center (x right, y up). */
  centers: [number, number][];
  /** Segment circumradius in samples (hexagons) or pupil radius (circles). */
  a: number;
}

/** Inside a flat-topped regular hexagon (vertices left and right) of circumradius a centered at 0. */
export function inHex(x: number, y: number, a: number): boolean {
  const ax = Math.abs(x), ay = Math.abs(y), h = (a * Math.sqrt(3)) / 2;
  return ay <= h && ax <= a - ay / Math.sqrt(3);
}

function strut(x: number, y: number, angDeg: number, halfW: number) {
  const t = (angDeg * Math.PI) / 180, ux = Math.cos(t), uy = Math.sin(t);
  const along = x * ux + y * uy, perp = Math.abs(-x * uy + y * ux);
  return along > 0 && perp <= halfW;
}

/**
 * JWST-like primary: 18 flat-topped hexagonal segments (two rings around an empty center) and three
 * secondary-mirror struts (one vertical, two along hexagon-edge directions). Diameter `d` samples, vertex to vertex.
 */
export function jwstPupil(n: number, d: number, gap = 0.6, struts = true): Pupil {
  const a = d / 8, centers: [number, number][] = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
    const s = -q - r;
    if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) > 2 || (q === 0 && r === 0)) continue;
    centers.push([1.5 * a * q, Math.sqrt(3) * a * (r + q / 2)]);
  }
  const amp = new Float64Array(n * n), seg = new Int16Array(n * n).fill(-1), c = n / 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i - c + 0.5, y = c - j - 0.5;
    if (struts && (strut(x, y, 90, 0.7) || strut(x, y, 240, 0.7) || strut(x, y, 300, 0.7))) continue;
    for (let k = 0; k < centers.length; k++) {
      if (inHex(x - centers[k][0], y - centers[k][1], a - gap)) { amp[j * n + i] = 1; seg[j * n + i] = k; break; }
    }
  }
  return { n, amp, seg, centers, a };
}

/** Circular pupil of diameter d samples, optional central obscuration (fraction of d) and a four-vane spider. */
export function circlePupil(n: number, d: number, obsc = 0, spider = false): Pupil {
  const amp = new Float64Array(n * n), seg = new Int16Array(n * n).fill(-1), c = n / 2, R = d / 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i - c + 0.5, y = c - j - 0.5, r = Math.hypot(x, y);
    if (r > R || r < obsc * R) continue;
    if (spider && (Math.abs(x) < 0.6 || Math.abs(y) < 0.6)) continue;
    amp[j * n + i] = 1; seg[j * n + i] = 0;
  }
  return { n, amp, seg, centers: [[0, 0]], a: R };
}

/* ------------------------------------------------------------------ PSF */

/** Intensity PSF |FT(amp·e^{iφ})|², centered; φ in radians per sample (optional). */
export function psf(p: Pupil, phase?: Float64Array): Float64Array {
  const { n, amp } = p, re = new Float64Array(n * n), im = new Float64Array(n * n);
  for (let k = 0; k < n * n; k++) {
    if (!amp[k]) continue;
    const f = phase ? phase[k] : 0;
    re[k] = amp[k] * Math.cos(f); im[k] = amp[k] * Math.sin(f);
  }
  fft2d(re, im, n, -1);
  const out = new Float64Array(n * n);
  for (let k = 0; k < n * n; k++) out[k] = re[k] * re[k] + im[k] * im[k];
  fftshift(out, n);
  return out;
}

/** Peak of the unaberrated PSF: (Σ amp)². */
export const perfectPeak = (p: Pupil) => { let s = 0; for (let k = 0; k < p.amp.length; k++) s += p.amp[k]; return s * s; };

/** Area-weighted rms of the phase (radians) after removing its mean (piston). */
export function rmsPhase(p: Pupil, phase: Float64Array): number {
  let s = 0, s2 = 0, w = 0;
  for (let k = 0; k < phase.length; k++) if (p.amp[k]) { s += phase[k]; s2 += phase[k] * phase[k]; w++; }
  const m = s / w;
  return Math.sqrt(Math.max(0, s2 / w - m * m));
}

/** Maréchal approximation of the Strehl ratio for rms phase σ (radians). */
export const marechal = (sigmaRad: number) => Math.exp(-sigmaRad * sigmaRad);

/** Largest rms wavefront error (same units as λ) that keeps the Strehl ratio above S (Maréchal). */
export const maxRmsForStrehl = (lambda: number, S = 0.8) => (lambda / (2 * Math.PI)) * Math.sqrt(-Math.log(S));

/** Diffraction FWHM ≈ 1.03 λ/D of a circular aperture, in arcseconds (λ and D in meters). */
export const diffractionArcsec = (lambdaM: number, dM: number) => (1.03 * lambdaM / dM) * 206264.8;

/* ------------------------------------------------------------------ segments (JWST commissioning) */

/** Per-segment rigid-body state, in nm of wavefront: piston, tip and tilt at the segment edge, defocus (edge minus center). */
export interface SegState { piston: number; tipX: number; tiltY: number; focus: number }

export type Stage = 'deployed' | 'aligned' | 'stacked' | 'coarse' | 'fine';
export const STAGES: { id: Stage; label: string; story: string }[] = [
  { id: 'deployed', label: '1 · after unfolding', story: 'Each segment was launched folded and pushed onto its mounts by motors. Tilted by fractions of a millimeter, each one makes its own blurred image of the star: 18 separate spots scattered around the field.' },
  { id: 'aligned', label: '2 · segment alignment', story: 'Engineers moved one segment at a time to work out which spot belongs to which segment, then tilted them into a pattern that mirrors the layout of the primary, and corrected each segment’s curvature so every spot is sharp.' },
  { id: 'stacked', label: '3 · image stacking', story: 'All 18 spots were tilted onto the same point. The light now lands in one place, but the segments are still at different heights (pistons of micrometers), so their light adds incoherently: the image is only as sharp as one 1.3 m segment.' },
  { id: 'coarse', label: '4 · coarse phasing', story: 'A dispersed Hartmann sensor in NIRCam measured the height steps between neighboring segments, and the actuators brought them to within a fraction of a micrometer. A sharp core appears.' },
  { id: 'fine', label: '5 · fine phasing', story: 'Defocused images through NIRCam’s weak lenses were fed to phase retrieval, which computes the wavefront from intensity images; the segments were moved by nanometers. Now the 18 segments act as one 6.5 m mirror.' },
];

/** Segment states for a commissioning stage, deterministic for a given seed. */
export function stageSegments(stage: Stage, nSeg: number, seed = 7): SegState[] {
  const r = rng(seed), out: SegState[] = [];
  for (let k = 0; k < nSeg; k++) {
    const g = [gauss(r), gauss(r), gauss(r), gauss(r), gauss(r), gauss(r)];
    switch (stage) {
      case 'deployed': out.push({ piston: 3000 * g[0], tipX: 4400 * (2 * r() - 1), tiltY: 4400 * (2 * r() - 1), focus: 450 + 150 * g[3] }); break;
      case 'aligned': out.push({ piston: 3000 * g[0], tipX: 0, tiltY: 0, focus: 20 * g[3] }); break;
      case 'stacked': out.push({ piston: 3000 * g[0], tipX: 8 * g[1], tiltY: 8 * g[2], focus: 15 * g[3] }); break;
      case 'coarse': out.push({ piston: 180 * g[0], tipX: 8 * g[1], tiltY: 8 * g[2], focus: 15 * g[3] }); break;
      default: out.push({ piston: 25 * g[0], tipX: 6 * g[1], tiltY: 6 * g[2], focus: 8 * g[3] });
    }
  }
  return out;
}

/** In stage "aligned" each spot is moved to a scaled copy of its segment position. */
export function alignedOffsets(p: Pupil, spread: number): [number, number][] {
  return p.centers.map(([x, y]) => [x * spread, y * spread]);
}

/**
 * Pupil phase (radians) for per-segment states at wavelength λ (nm). `shift` adds an extra tilt per segment
 * that moves its spot by (dx, dy) PSF samples (used for the "aligned" stage pattern).
 */
export function segmentPhase(p: Pupil, s: SegState[], lambdaNm: number, shift?: [number, number][]): Float64Array {
  const { n, seg, centers, a } = p, out = new Float64Array(n * n), c = n / 2, k2 = (2 * Math.PI) / lambdaNm;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = seg[j * n + i]; if (q < 0) continue;
    const x = i - c + 0.5 - centers[q][0], y = c - j - 0.5 - centers[q][1], st = s[q];
    let ph = k2 * (st.piston + (st.tipX * x) / a + (st.tiltY * y) / a + (st.focus * (x * x + y * y)) / (a * a));
    if (shift) ph += (2 * Math.PI * (shift[q][0] * (i - c) - shift[q][1] * (j - c))) / n;
    out[j * n + i] = ph;
  }
  return out;
}

/* ------------------------------------------------------------------ field-dependent PSF (Roman) */

export interface FieldAberr {
  /** Astigmatism W222 (waves at the field edge). */
  astig: number;
  /** Coma W131 (waves at the field edge). */
  coma: number;
  /** Defocus W020 (waves), e.g. from a thermal change. */
  focus: number;
}

/**
 * PSF second moments from geometric ray errors ε = −∇W over the pupil, plus an isotropic diffraction core
 * of variance `core`. Returns ellipticity components (e1, e2), |e|, orientation and size.
 */
export function psfEllipticity(hx: number, hy: number, f: FieldAberr, core = 0.15) {
  const H2 = hx * hx + hy * hy, phi = Math.atan2(hy, hx), H = Math.sqrt(H2);
  const cp = Math.cos(phi), sp = Math.sin(phi);
  let sxx = 0, syy = 0, sxy = 0, sx = 0, sy = 0, w = 0;
  const m = 24;
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
    const px = i / m, py = j / m; if (px * px + py * py > 1) continue;
    // coordinates along (u) and across (v) the field direction
    const u = px * cp + py * sp, v = -px * sp + py * cp, r2 = px * px + py * py;
    // W = focus r² + astig H² u² + coma H r² u
    const dWu = 2 * f.focus * u + 2 * f.astig * H2 * u + f.coma * H * (2 * u * u + r2);
    const dWv = 2 * f.focus * v + f.coma * H * 2 * u * v;
    const ex = -(dWu * cp - dWv * sp), ey = -(dWu * sp + dWv * cp);
    sx += ex; sy += ey; sxx += ex * ex; syy += ey * ey; sxy += ex * ey; w++;
  }
  const mx = sx / w, my = sy / w;
  const qxx = sxx / w - mx * mx + core, qyy = syy / w - my * my + core, qxy = sxy / w - mx * my;
  const T = qxx + qyy, e1 = (qxx - qyy) / T, e2 = (2 * qxy) / T;
  return { e1, e2, e: Math.hypot(e1, e2), angle: 0.5 * Math.atan2(e2, e1), size: Math.sqrt(T / 2) };
}

/* ------------------------------------------------------------------ coronagraph */

/** Random phase screen (radians) with a power-law spectrum ∝ f^−β, scaled to rms σ over the pupil. */
export function phaseScreen(p: Pupil, sigmaRad: number, seed = 3, beta = 2.5): Float64Array {
  const { n } = p, r = rng(seed), re = new Float64Array(n * n), im = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const fx = i < n / 2 ? i : i - n, fy = j < n / 2 ? j : j - n, f = Math.hypot(fx, fy);
    if (f === 0) continue;
    const a = Math.pow(f, -beta / 2);
    re[j * n + i] = a * gauss(r); im[j * n + i] = a * gauss(r);
  }
  fft2d(re, im, n, 1);
  const s = rmsPhase(p, re);
  const out = new Float64Array(n * n);
  for (let k = 0; k < n * n; k++) out[k] = (re[k] / s) * sigmaRad;
  return out;
}

/** Remove the spatial frequencies a deformable mirror with `act` actuators across the pupil can reach (|f| < act/2 cycles per pupil). */
export function dmCorrect(p: Pupil, phase: Float64Array, act: number, pupilD: number): Float64Array {
  const { n } = p, re = Float64Array.from(phase), im = new Float64Array(n * n);
  fft2d(re, im, n, -1);
  const fc = (act / 2) * (n / pupilD); // cutoff in FFT samples
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const fx = i < n / 2 ? i : i - n, fy = j < n / 2 ? j : j - n;
    if (Math.max(Math.abs(fx), Math.abs(fy)) < fc) { re[j * n + i] = 0; im[j * n + i] = 0; }
  }
  fft2d(re, im, n, 1);
  for (let k = 0; k < n * n; k++) re[k] /= n * n;
  return re;
}

/**
 * Ideal (perfect) coronagraph: removes the part of the pupil field that a perfect wavefront would have,
 * E′ = A(e^{iφ} − ⟨e^{iφ}⟩). Returns the residual image normalized to the peak of the unocculted star.
 */
export function coronagraphImage(p: Pupil, phase: Float64Array): Float64Array {
  const { n, amp } = p;
  let mr = 0, mi = 0, w = 0;
  for (let k = 0; k < n * n; k++) if (amp[k]) { mr += Math.cos(phase[k]); mi += Math.sin(phase[k]); w++; }
  mr /= w; mi /= w;
  const re = new Float64Array(n * n), im = new Float64Array(n * n);
  for (let k = 0; k < n * n; k++) if (amp[k]) { re[k] = Math.cos(phase[k]) - mr; im[k] = Math.sin(phase[k]) - mi; }
  fft2d(re, im, n, -1);
  const out = new Float64Array(n * n), peak = w * w;
  for (let k = 0; k < n * n; k++) out[k] = (re[k] * re[k] + im[k] * im[k]) / peak;
  fftshift(out, n);
  return out;
}

/** Mean of an image in an annulus between r0 and r1 samples from the center. */
export function annulusMean(img: Float64Array, n: number, r0: number, r1: number): number {
  let s = 0, w = 0; const c = n / 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = Math.hypot(i - c, j - c);
    if (r >= r0 && r <= r1) { s += img[j * n + i]; w++; }
  }
  return s / w;
}
