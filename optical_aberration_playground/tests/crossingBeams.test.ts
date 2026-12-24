import { describe, expect, it } from 'vitest';
import {
  beamPower, fringeSpacing, gaussian2D, intensityAt, linspace, makeGrid, instant, photonPhotonCrossSection,
  powerAcross, powerInA, profileAcross, runningAverage, superpositionResidual, trapz, type Setup,
} from '../src/learn/crossingBeamsLogic';
import { Yee1D, N } from '../src/learn/Maxwell';

const deg = (d: number) => (d * Math.PI) / 180;
const setup = (o: Partial<Setup> = {}): Setup => ({ theta: deg(40), w0: 3, phi: 0, ratioB: 1, bOn: true, pol: 'parallel', ...o });

describe('crossing beams: superposition', () => {
  it('total − B equals A everywhere on the grid, including after the overlap', () => {
    const g = makeGrid(deg(40), 3, 200, 120, 16, 9.6);
    for (const wt of [0, 0.7, 2.1]) expect(superpositionResidual(g, wt, Math.sqrt(0.6), 1.3)).toBeLessThan(1e-12);
    // and the beam A part does not depend on B at all
    const k = 120 * 0 + 199; // top-right cell, beyond the crossing
    expect(instant(g, k, 0.4, 1, 0)[0]).toBe(instant(g, k, 0.4, 0, 2)[0]);
  });
  it('the discretized Maxwell equations are linear: two sources together = sum of each alone', () => {
    const s1 = (t: number) => Math.exp(-((((t % 300) - 30) / 9) ** 2));
    const s2 = (t: number) => 0.4 * Math.sin((2 * Math.PI * t) / 37);
    const run = (src: (t: number) => number) => { const y = new Yee1D(); y.setIndex(1.7); for (let i = 0; i < 400; i++) { y.stepB(); y.stepE(true, src); } return y.e; };
    const a = run(s1), b = run(s2), ab = run((t) => s1(t) + s2(t));
    let worst = 0;
    for (let i = 0; i < N; i++) worst = Math.max(worst, Math.abs(ab[i] - a[i] - b[i]));
    expect(worst).toBeLessThan(1e-12);
  });
  it('a single Gaussian beam carries the same power at every distance', () => {
    for (const s of [-50, 0, 17, 80]) {
      const ts = linspace(-80, 80, 16001);
      const P = trapz(ts, ts.map((t) => { const u = gaussian2D(s, t, 3); return u[0] ** 2 + u[1] ** 2; }));
      expect(P / beamPower(3)).toBeCloseTo(1, 8);
    }
  });
});

describe('crossing beams: fringes and energy', () => {
  it('fringe spacing matches λ / (2 sin(θ/2)) measured on the intensity', () => {
    for (const d of [30, 50, 80]) {
      const p = setup({ theta: deg(d), w0: 60 }); // wide beams: nearly plane waves near the center
      const ys = linspace(-6, 6, 12001);
      const { I } = profileAcross(p, ys);
      const peaks: number[] = [];
      for (let i = 1; i < I.length - 1; i++) if (I[i] > I[i - 1] && I[i] >= I[i + 1]) peaks.push(ys[i]);
      const period = (peaks[peaks.length - 1] - peaks[0]) / (peaks.length - 1);
      expect(period / fringeSpacing(1, deg(d))).toBeCloseTo(1, 3);
    }
  });
  it('averaged over one fringe, the intensity is I₁ + I₂', () => {
    const p = setup({ theta: deg(50), w0: 60, ratioB: 0.4, phi: 0.9 });
    const L = fringeSpacing(1, p.theta);
    const ys = linspace(-5, 5, 20001);
    const { I, IA, IB } = profileAcross(p, ys);
    const avg = runningAverage(ys, I, L);
    for (const i of [6000, 10000, 14000]) expect(avg[i] / (IA[i] + IB[i])).toBeCloseTo(1, 3);
    const max = Math.max(...I), min = Math.min(...I.slice(8000, 12000));
    expect(max).toBeCloseTo(1 + 0.4 + 2 * Math.sqrt(0.4), 2); // I₁ + I₂ + 2√(I₁I₂)
    expect(min).toBeCloseTo(1 + 0.4 - 2 * Math.sqrt(0.4), 2);
  });
  it('the total power through a cross-section is I₁ + I₂ integrated, for any relative phase', () => {
    for (const d of [30, 45, 80]) for (const phi of [0, 1, Math.PI]) {
      const r = powerAcross(setup({ theta: deg(d), phi }));
      expect(Math.abs(r.ratio - 1)).toBeLessThan(1e-5);
    }
  });
  it('beam A carries the same power before and after the crossing, measured on the total field', () => {
    for (const d of [30, 60]) for (const phi of [0, 2]) {
      const p = setup({ theta: deg(d), phi });
      expect(Math.abs(powerInA(p, -60) - 1)).toBeLessThan(1e-4);
      expect(Math.abs(powerInA(p, 60) - 1)).toBeLessThan(1e-4);
    }
  });
  it('perpendicular polarizations form no fringes: I = I₁ + I₂ everywhere', () => {
    const p = setup({ pol: 'perpendicular', phi: 0.3 });
    for (const [x, y] of [[0, 0], [0, 0.4], [0.2, -0.7], [1, 1]]) {
      const r = intensityAt(x, y, p);
      expect(Math.abs(r.cross)).toBe(0);
      expect(r.I).toBeCloseTo(r.IA + r.IB, 12);
    }
  });
});

describe('light-by-light scattering in vacuum', () => {
  it('is about 1e-67 m² for green photons and scales as ω⁶', () => {
    const s = photonPhotonCrossSection(2.33);
    expect(s).toBeGreaterThan(5e-68);
    expect(s).toBeLessThan(2e-67);
    expect(photonPhotonCrossSection(4.66) / s).toBeCloseTo(64, 6);
  });
});
