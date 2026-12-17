/**
 * Build the total wavefront W(x, y) (µm OPD) and pupil amplitude from a configuration, and sample
 * them on a grid. Grid convention: N samples across [-1, 1], row index i ↔ y_i (increasing upward).
 */
import { evalClassical, gradClassical } from './classical';
import { zernikeSum } from './zernike';
import { makePupil } from './pupil';
import type { OpticalConfig } from './config';
import { solveSystem, type SystemSolution } from './paraxial';

export interface WavefrontModel {
  W: (x: number, y: number) => number;          // µm
  A: (x: number, y: number) => number;          // amplitude
  grad: (x: number, y: number) => [number, number]; // ∇_ρ W, µm per unit ρ
  na: number; nImage: number; lambda: number;
  scale: number;                                 // aperture scale used to evaluate physical-mode aberrations
  system: SystemSolution;
}

/** Exact scalar defocus OPD for a focus shift dz (µm) at NA′, index n′: dz (n′ − sqrt(n′² − NA′²ρ²)). */
export function defocusOPD(dz: number, rho2: number, na: number, nImage: number, paraxial = false) {
  if (paraxial) return (dz * na * na * rho2) / (2 * nImage);
  const arg = nImage * nImage - na * na * rho2;
  return dz * (nImage - Math.sqrt(Math.max(0, arg)));
}

export function buildModel(cfg: OpticalConfig, overrides: Partial<{ focusShift: number; lambda: number; field: { hx: number; hy: number }; na: number }> = {}): WavefrontModel {
  const sys = solveSystem(cfg.system);
  const na = overrides.na ?? sys.naImage;
  const nImage = cfg.system.nImage;
  const lambda = overrides.lambda ?? cfg.wavelength;
  const field = overrides.field ?? cfg.field;
  const dz = overrides.focusShift ?? cfg.focusShift;
  const scale = cfg.apertureMode === 'physical' ? sys.epDiameter / cfg.referenceEPD : 1;
  const fieldAngle = Math.atan2(field.hy, field.hx);
  const pupil = makePupil(cfg.pupil, cfg.pupil.shape === 'vignetted' && (field.hx || field.hy) ? fieldAngle - Math.PI / 2 : 0);
  const coeffs = cfg.classical;
  const zc = cfg.zernike;
  const hasZ = Object.values(zc).some((v) => v !== 0);
  const conv = cfg.zernikeConvention;
  const paraxial = cfg.model === 'scalar-paraxial';
  const W = (x: number, y: number) => {
    const xs = x * scale, ys = y * scale;
    let w = evalClassical(coeffs, xs, ys, field.hx, field.hy);
    if (hasZ) w += zernikeSum(zc, Math.hypot(xs, ys), Math.atan2(ys, xs), conv);
    if (dz) w += defocusOPD(dz, x * x + y * y, na, nImage, paraxial);
    w += pupil.opd(x, y);
    return w;
  };
  const A = (x: number, y: number) => {
    const a = pupil.amplitude(x, y);
    if (a === 0 || cfg.apodization === 'none') return a;
    const s2 = (na * na * (x * x + y * y)) / (nImage * nImage);
    return a * Math.pow(Math.max(1e-6, 1 - s2), -0.25);
  };
  const grad = (x: number, y: number): [number, number] => {
    // analytic for classical terms, numerical for the rest
    const [gx, gy] = gradClassical(coeffs, x * scale, y * scale, field.hx, field.hy);
    let ox = gx * scale, oy = gy * scale;
    if (hasZ || dz) {
      const h = 1e-5;
      const rest = (px: number, py: number) => {
        let w = 0;
        const xs = px * scale, ys = py * scale;
        if (hasZ) w += zernikeSum(zc, Math.hypot(xs, ys), Math.atan2(ys, xs), conv);
        if (dz) w += defocusOPD(dz, px * px + py * py, na, nImage, paraxial);
        return w;
      };
      ox += (rest(x + h, y) - rest(x - h, y)) / (2 * h);
      oy += (rest(x, y + h) - rest(x, y - h)) / (2 * h);
    }
    return [ox, oy];
  };
  return { W, A, grad, na, nImage, lambda, scale, system: sys };
}

export interface PupilGrid {
  n: number;
  coords: Float64Array;   // 1D sample coordinates
  amp: Float64Array;      // n×n amplitude
  opd: Float64Array;      // n×n OPD µm (NaN outside the pupil)
}

export function samplePupil(model: Pick<WavefrontModel, 'W' | 'A'>, n: number): PupilGrid {
  const coords = new Float64Array(n);
  for (let i = 0; i < n; i++) coords[i] = -1 + ((i + 0.5) * 2) / n;
  const amp = new Float64Array(n * n), opd = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    const y = coords[i];
    for (let j = 0; j < n; j++) {
      const x = coords[j];
      const a = model.A(x, y);
      amp[i * n + j] = a;
      opd[i * n + j] = a > 0 ? model.W(x, y) : NaN;
    }
  }
  return { n, coords, amp, opd };
}

/** Amplitude-weighted (intensity) RMS and PV of the OPD over the pupil; optionally remove piston and tilt by least squares. */
export function wavefrontStats(g: PupilGrid, removeTilt = false) {
  const { n, coords, amp, opd } = g;
  let sw = 0, s1 = 0;
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxw = 0, syw = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = amp[i * n + j];
    if (a <= 0) continue;
    const w = a * a, v = opd[i * n + j], x = coords[j], y = coords[i];
    sw += w; s1 += w * v;
    sx += w * x; sy += w * y; sxx += w * x * x; syy += w * y * y; sxy += w * x * y;
    sxw += w * x * v; syw += w * y * v;
  }
  if (sw === 0) return { rms: 0, pv: 0, mean: 0, tiltX: 0, tiltY: 0 };
  let a0 = s1 / sw, ax = 0, ay = 0;
  if (removeTilt) {
    // solve 3×3 normal equations for v ≈ a0 + ax x + ay y
    const M = [[sw, sx, sy], [sx, sxx, sxy], [sy, sxy, syy]];
    const b = [s1, sxw, syw];
    const sol = solve3(M, b);
    [a0, ax, ay] = sol;
  }
  let s2 = 0, mn = Infinity, mx = -Infinity;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = amp[i * n + j];
    if (a <= 0) continue;
    const r = opd[i * n + j] - a0 - ax * coords[j] - ay * coords[i];
    s2 += a * a * r * r;
    if (r < mn) mn = r; if (r > mx) mx = r;
  }
  return { rms: Math.sqrt(s2 / sw), pv: mx - mn, mean: a0, tiltX: ax, tiltY: ay };
}

function solve3(M: number[][], b: number[]): number[] {
  const A = M.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-14) continue;
    for (let r = 0; r < 3; r++) if (r !== c) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k];
    }
  }
  return [0, 1, 2].map((i) => (Math.abs(A[i][i]) < 1e-14 ? 0 : A[i][3] / A[i][i]));
}
