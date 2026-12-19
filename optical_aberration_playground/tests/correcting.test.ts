/** Pure math of the chapter on correcting aberrations: Seidel sums, stop shift, splitting, symmetry, Petzval, balancing, optimizer, tolerancing. */
import { describe, it, expect } from 'vitest';
import {
  seidel, stopShift, stopShiftE, comaFreeE, seidelToW, singletSystem, thinLens, splitThinLenses, symmetricPair, magnification, efl,
  petzvalSum, focalSurfaces, rmsEven, bestDefocus, balanceFifth, marechal, seidelRms, bestFocusW020, rayFanEven,
  dampedLeastSquares, landscapeResiduals, multiStart, meritOf, LANDSCAPE, solve,
  rng, monteCarlo, histogram, DEFAULT_TOL, nominalDoublet, nominalRef, doubletPerformance, sensitivities,
  coverslipRms, plateW040, distort, undistort, defocusOtf, wienerTransfer, aberrationBudget, bestShape, traceParax,
} from '../src/learn/correctingLogic';
import { thinLensSeidel } from '../src/learn/correction';
import { besselJ1 } from '../src/engine/fourier';
import { traceBundle, focusMetrics, type Surface } from '../src/learn/lensTypes';

const n = 1.5168, f = 100, Y = 10, fld = 0.1;

describe('paraxial Seidel sums', () => {
  it('reproduce the thin-lens formulas (Welford §7.4) for every bending', () => {
    for (const B of [-2, -1, 0, 0.7, 1, 3]) {
      const r = seidel(singletSystem({ f, n, B, Y, field: fld }));
      const t = thinLensSeidel(n, B, -1), K = 1 / f;
      expect(r.sums.SI).toBeCloseTo(((Y ** 4 * K ** 3) / 4) * t.sI, 12);
      expect(r.sums.SII).toBeCloseTo(((Y * Y * K * K * r.H) / 2) * t.sII, 12);
      expect(r.sums.SIII).toBeCloseTo(r.H * r.H * K, 12);
      expect(r.sums.SIV).toBeCloseTo((r.H * r.H * K) / n, 12);
      expect(Math.abs(r.sums.SV)).toBeLessThan(1e-12); // thin lens at the stop: no distortion
    }
  });
  it('give the thin-lens chromatic sums C_I = y²K/V and C_II = 0 at the stop', () => {
    const dn = 0.008, r = seidel(singletSystem({ f, n, B: 1, Y, field: fld, dn }));
    expect(r.sums.CI).toBeCloseTo((Y * Y * (1 / f) * dn) / (n - 1), 12);
    expect(Math.abs(r.sums.CII)).toBeLessThan(1e-14);
  });
  it('keep the Lagrange invariant and locate the paraxial image', () => {
    const r = seidel(singletSystem({ f, n, B: 0.5, Y, field: fld }));
    expect(r.imageZ).toBeCloseTo(f, 9);
    expect(efl(thinLens(0, 80, 1.6, 2))).toBeCloseTo(80, 9);
    const tr = traceParax(thinLens(0, 50, n, 0), 0, 2, 0);
    expect(tr.u2[1]).toBeCloseTo(-2 / 50, 12);
  });
  it('map to wavefront coefficients W040 = S_I/8, W131 = S_II/2, W222 = S_III/2, W220 = (S_III+S_IV)/4', () => {
    const w = seidelToW({ SI: 8, SII: 2, SIII: 2, SIV: 2, SV: 2, CI: 2, CII: 1 });
    expect(w).toMatchObject({ W040: 1, W131: 1, W222: 1, W220: 1, W311: 1, W020c: 1, W111c: 1 });
  });
});

describe('stop-shift equations', () => {
  const sys = singletSystem({ f, n, B: 1.5, Y, field: fld, dn: 0.008 });
  it('agree with a direct recomputation for any stop position', () => {
    for (const zs of [-30, -10, 5, 25]) {
      const E = stopShiftE(sys, zs);
      expect(E).toBeCloseTo((-fld * zs) / (Y * (1 - Math.max(0, zs) / f)), 12); // chief-ray height at the lens / marginal height
      const pred = stopShift(seidel(sys).sums, E), dir = seidel({ ...sys, stopZ: zs }).sums;
      for (const k of ['SI', 'SII', 'SIII', 'SIV', 'SV', 'CI', 'CII'] as const) expect(dir[k]).toBeCloseTo(pred[k], 12);
    }
  });
  it('leave spherical, Petzval and axial color unchanged; coma is linear and astigmatism quadratic in E', () => {
    const S = seidel(sys).sums;
    const a = stopShift(S, 0.1), b = stopShift(S, 0.2), c = stopShift(S, 0.3);
    expect(a.SI).toBe(S.SI); expect(a.SIV).toBe(S.SIV); expect(a.CI).toBe(S.CI);
    expect(c.SII - b.SII).toBeCloseTo(b.SII - a.SII, 14);
    expect(c.SIII - 2 * b.SIII + a.SIII).toBeCloseTo(2 * 0.01 * S.SI, 14);
  });
  it('the coma-free stop position minimizes astigmatism (natural stop position)', () => {
    const S = seidel(sys).sums, E0 = comaFreeE(S), s0 = stopShift(S, E0);
    expect(Math.abs(s0.SII)).toBeLessThan(1e-15);
    expect(s0.SIII).toBeCloseTo(S.SIII - (S.SII * S.SII) / S.SI, 14);
    for (const d of [-0.05, 0.05]) expect(stopShift(S, E0 + d).SIII).toBeGreaterThan(s0.SIII);
  });
});

describe('splitting the power', () => {
  const SI = (N: number, best: boolean) => seidel({ surfs: splitThinLenses(N, 100, n, best), stopZ: 0, objZ: -Infinity, aperture: 10, field: 0 }).sums.SI;
  it('reduces spherical aberration to about 1/5 with two best-bent lenses, and further with three', () => {
    const r2 = SI(2, true) / SI(1, true), r3 = SI(3, true) / SI(1, true);
    expect(r2).toBeLessThan(0.25); expect(r2).toBeGreaterThan(0.15);
    expect(r3).toBeLessThan(1 / 9);
    expect(r3).toBeGreaterThan(0);
  });
  it('helps much less if every element keeps the same plano-convex shape', () => {
    const r2 = SI(2, false) / SI(1, false), r4 = SI(4, false) / SI(1, false);
    expect(r2).toBeGreaterThan(0.3);
    expect(r4).toBeGreaterThan(0.3);
  });
  it('is confirmed by an exact ray trace of thick lenses', () => {
    const rms = (N: number) => {
      const s: Surface[] = []; let z = 0;
      for (let k = 0; k < N; k++) { const [c1, c2] = [thinLens(0, 100 * N, n, bestShape(n, -(2 * k + 1)))[0].c, thinLens(0, 100 * N, n, bestShape(n, -(2 * k + 1)))[1].c]; const t = 2 + 4 / N; s.push({ z, c: c1, n }, { z: z + t, c: c2, n: 1 }); z += t + 0.5; }
      return focusMetrics(traceBundle(s, 12.5, 48)).rms;
    };
    expect(rms(2) / rms(1)).toBeLessThan(0.25);
    expect(rms(3) / rms(1)).toBeLessThan(0.1);
  });
});

describe('symmetry about the stop', () => {
  it('cancels coma, distortion and lateral color at unit magnification', () => {
    for (const B of [-1, 0.5, 2]) {
      const s = symmetricPair({ f: 100, n, B, a: 10, NA: 0.05, h: 10, dn: 0.008 });
      expect(magnification(s)).toBeCloseTo(-1, 9);
      const S = seidel(s).sums, scale = Math.abs(S.SI) + Math.abs(S.SIII);
      expect(Math.abs(S.SII) / scale).toBeLessThan(1e-12);
      expect(Math.abs(S.SV) / scale).toBeLessThan(1e-12);
      expect(Math.abs(S.CII) / Math.abs(S.CI)).toBeLessThan(1e-12);
      expect(S.SI).toBeGreaterThan(0); // even aberrations add
    }
  });
  it('no longer cancels them away from 1:1 or when the halves differ', () => {
    const far = seidel(symmetricPair({ f: 100, n, B: 1, a: 10, NA: 0.05, h: 10, objZ: -1000 })).sums;
    expect(Math.abs(far.SII)).toBeGreaterThan(1e-6);
    const asym = seidel(symmetricPair({ f: 100, n, B: 1, Brear: 2, a: 10, NA: 0.05, h: 10 })).sums;
    expect(Math.abs(asym.SII)).toBeGreaterThan(1e-6);
  });
});

describe('Petzval sum and focal surfaces', () => {
  it('adds φ/n and is flattened by a negative lens', () => {
    expect(petzvalSum([{ phi: 1 / 50, n: 1.5 }])).toBeCloseTo(1 / 75, 12);
    expect(petzvalSum([{ phi: 1 / 50, n: 1.5 }, { phi: -1 / 75, n: 1.5 }])).toBeCloseTo(1 / 75 - 1 / 112.5, 12);
    expect(petzvalSum([{ phi: 1 / 50, n: 1.5 }, { phi: -1 / 50, n: 1.5 }])).toBeCloseTo(0, 14);
  });
  it('places T three times as far from P as S, and equals S_IV/H² for a thin lens', () => {
    const s = focalSurfaces(0.01, 0.02);
    expect(s.T - s.P).toBeCloseTo(3 * (s.S - s.P), 12);
    expect(s.M).toBeCloseTo((s.S + s.T) / 2, 12);
    const r = seidel(singletSystem({ f: 50, n: 1.5, B: 0, Y: 5, field: 0.1 }));
    expect(r.sums.SIV / r.H ** 2).toBeCloseTo(petzvalSum([{ phi: 1 / 50, n: 1.5 }]), 12);
  });
});

describe('balancing and RMS', () => {
  it('rms of ρ⁴ is 1/√(4·45)… and drops 4× with the best defocus (Zernike Z₄⁰)', () => {
    expect(rmsEven([0, 1])).toBeCloseTo(Math.sqrt(4 / 45), 12);
    expect(bestDefocus(1)).toBeCloseTo(-1, 12);
    expect(rmsEven([-1, 1])).toBeCloseTo(1 / Math.sqrt(180), 12);
    expect(rmsEven([0, 1]) / rmsEven([-1, 1])).toBeCloseTo(4, 9);
  });
  it('balances fifth-order spherical with the Z₆⁰ coefficients (0.6, −1.5)', () => {
    const b = balanceFifth(1);
    expect(b.a2).toBeCloseTo(0.6, 10); expect(b.a4).toBeCloseTo(-1.5, 10);
    expect(rmsEven([b.a2, b.a4, 1])).toBeCloseTo(1 / 20 / Math.sqrt(7), 10); // Z₆⁰/20, variance 1/7 per unit coefficient
  });
  it('closed-form Seidel RMS equals a numerical pupil average', () => {
    const w = { W040: 0.3, W131: 0.2, W222: 0.15, W220: 0.1, W020: -0.2, comaX: 0.05 };
    for (const H of [0, 0.6, 1]) {
      let s = 0, s2 = 0, sx = 0, sy = 0, sw = 0; const N = 300;
      for (let i = 0; i < N; i++) for (let j = 0; j < 64; j++) {
        const rho = (i + 0.5) / N, th = (2 * Math.PI * (j + 0.5)) / 64, x = rho * Math.sin(th), y = rho * Math.cos(th);
        const W = w.W020 * rho ** 2 + w.W040 * rho ** 4 + w.W131 * H * rho ** 3 * Math.cos(th) + w.W222 * H * H * y * y + w.W220 * H * H * rho * rho + w.comaX * rho ** 2 * x;
        s += rho * W; s2 += rho * W * W; sx += rho * W * x; sy += rho * W * y; sw += rho;
      }
      // remove piston and tilt (x, y are orthogonal, ⟨x²⟩ = ⟨y²⟩ = 1/4)
      const var0 = s2 / sw - (s / sw) ** 2 - 4 * (sx / sw) ** 2 - 4 * (sy / sw) ** 2;
      expect(seidelRms(w, H)).toBeCloseTo(Math.sqrt(var0), 3);
    }
  });
  it('Maréchal and best focus behave', () => {
    expect(marechal(0)).toBe(1);
    expect(marechal(0.0745)).toBeCloseTo(0.8, 2);
    expect(bestFocusW020({ W040: 1, W131: 0, W222: 0, W220: 0 }, [0])).toBeCloseTo(-1, 12);
    expect(rayFanEven([0, 1], 1)).toBe(-4);
  });
});

describe('damped least squares', () => {
  it('solves a linear system', () => {
    const x = solve([[2, 1], [1, 3]], [3, 5]);
    expect(x[0]).toBeCloseTo(0.8, 12); expect(x[1]).toBeCloseTo(1.4, 12);
  });
  it('converges on the Rosenbrock valley', () => {
    const r = (x: number[]) => [10 * (x[1] - x[0] * x[0]), 1 - x[0]];
    const p = dampedLeastSquares(r, [-1.2, 1], { lo: [-5, -5], hi: [5, 5], h: [1e-6, 1e-6], maxIter: 200 });
    const end = p[p.length - 1];
    expect(end.x[0]).toBeCloseTo(1, 4); expect(end.x[1]).toBeCloseTo(1, 4);
    for (let i = 1; i < p.length; i++) expect(p[i].merit).toBeLessThan(p[i - 1].merit);
  });
  it('improves the landscape lens and finds the two classic solutions (stop in front, stop behind)', () => {
    const o = { lo: [LANDSCAPE.B[0], LANDSCAPE.zs[0]], hi: [LANDSCAPE.B[1], LANDSCAPE.zs[1]], h: [1e-3, 1e-3] };
    const p = dampedLeastSquares((x) => landscapeResiduals(x), [0, 0], o);
    expect(p[p.length - 1].merit).toBeLessThan(0.2 * meritOf(landscapeResiduals([0, 0])));
    const minima = multiStart((x) => landscapeResiduals(x), o);
    expect(minima.length).toBeGreaterThanOrEqual(2);
    const front = minima.find((m) => m.x[1] < 0)!, back = minima.find((m) => m.x[1] > 0)!;
    expect(front.x[0]).toBeLessThan(-1); // meniscus concave toward a front stop
    expect(back.x[0]).toBeGreaterThan(1); // mirror solution
    expect(front.merit).not.toBeCloseTo(back.merit, 2); // one local, one global minimum
  });
});

describe('tolerancing', () => {
  it('rng is reproducible and normal deviates have unit variance', () => {
    const a = rng(7), b = rng(7);
    expect(a.u()).toBe(b.u());
    const g = rng(3), v = Array.from({ length: 20000 }, () => g.normal());
    const m = v.reduce((s, x) => s + x, 0) / v.length, s2 = v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length;
    expect(Math.abs(m)).toBeLessThan(0.03); expect(s2).toBeCloseTo(1, 1);
  });
  it('the nominal design is near diffraction-limited and its own reference', () => {
    const P = doubletPerformance(nominalDoublet(), nominalRef());
    expect(P.strehlComp).toBeGreaterThan(0.95);
    expect(P.strehlFixed).toBeCloseTo(P.strehlComp, 12);
    expect(P.efl).toBeGreaterThan(80); expect(P.efl).toBeLessThan(90);
  });
  it('Monte Carlo: refocusing raises the yield, tighter tolerances raise it further, counts are complete', () => {
    const mc = monteCarlo(DEFAULT_TOL, 400, 5), tight = monteCarlo(DEFAULT_TOL, 400, 5, 0.5);
    expect(mc.yieldComp).toBeGreaterThan(mc.yieldFixed);
    expect(tight.yieldComp).toBeGreaterThanOrEqual(mc.yieldComp);
    for (const v of [...mc.comp, ...mc.fixed]) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(1); }
    for (let i = 0; i < mc.comp.length; i++) expect(mc.comp[i]).toBeGreaterThanOrEqual(mc.fixed[i] - 1e-12);
    expect(histogram(mc.comp, 20).reduce((s, c) => s + c, 0)).toBe(400);
  });
  it('after refocusing, decenter dominates the budget', () => {
    const s = sensitivities(DEFAULT_TOL), dec = s.find((x) => x.label === 'decenter')!;
    for (const x of s) expect(dec.comp).toBeGreaterThanOrEqual(x.comp);
    expect(s.find((x) => x.label === 'radius R₂')!.fixed).toBeGreaterThan(s.find((x) => x.label === 'radius R₂')!.comp);
  });
});

describe('after-the-fact correction', () => {
  it('cover-glass error: exact result matches third order at low NA and grows steeply with NA', () => {
    const u = Math.tan(Math.asin(0.1));
    expect(coverslipRms(0.1, 0.01) / (plateW040(0.01, 1.523, u) / 0.00055 / Math.sqrt(180))).toBeCloseTo(1, 1);
    expect(coverslipRms(0.95, 0.01)).toBeGreaterThan(5 * coverslipRms(0.7, 0.01));
    expect(coverslipRms(0.9, 0)).toBeCloseTo(0, 12);
  });
  it('distortion remapping is invertible', () => {
    for (const k of [-0.1, 0.1]) for (const r of [0.2, 0.7, 1]) expect(distort(undistort(r, k), k)).toBeCloseTo(r, 10);
  });
  it('a defocused MTF has zeros that a Wiener filter cannot restore', () => {
    const d = 0.02, nuZero = 3.8317 / (Math.PI * d); // first zero of J₁
    expect(Math.abs(defocusOtf(nuZero, 1000, d, besselJ1))).toBeLessThan(1e-4);
    expect(wienerTransfer(defocusOtf(nuZero, 1000, d, besselJ1), 1e-3)).toBeLessThan(1e-4);
    expect(wienerTransfer(0.5, 1e-3)).toBeGreaterThan(0.99);
  });
  it('the aberration budget of a fast singlet is dominated by spherical, of a wide-field slow one by field terms', () => {
    const fast = aberrationBudget(seidel(singletSystem({ f: 50, n, B: 0.75, Y: 12.5, field: Math.tan(0.02) })), 0.00055);
    expect(fast.spherical).toBeGreaterThan(Math.max(fast.coma, fast.astigmatism));
    const wide = aberrationBudget(seidel(singletSystem({ f: 50, n, B: 0.75, Y: 1.5, field: Math.tan(0.3) })), 0.00055);
    expect(Math.max(wide.astigmatism, wide.fieldCurvature)).toBeGreaterThan(Math.max(wide.spherical, wide.coma));
  });
});
