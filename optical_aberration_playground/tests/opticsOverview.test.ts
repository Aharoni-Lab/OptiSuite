import { describe, expect, it } from 'vitest';
import { chooseFamily, fresnelSlit } from '../src/learn/OpticsOverview';
import { Yee1D, N, SRC, SLAB0 } from '../src/learn/Maxwell';

describe('one experiment, five answers: slit diffraction', () => {
  it('a narrow slit far away matches the Fraunhofer (Fourier) limit a²/(λL)', () => {
    const [I0] = fresnelSlit(3, 1000, [0]);
    expect(I0 / (9 / 1000)).toBeCloseTo(1, 2);
  });
  it('a wide slit at short range is close to the geometric (ray) shadow', () => {
    const [center, far] = fresnelSlit(300, 1000, [0, 400]);
    expect(center).toBeGreaterThan(0.8);
    expect(center).toBeLessThan(1.25);
    expect(far).toBeLessThan(0.01);
  });
  it('conserves the power through the slit', () => {
    const xs = Array.from({ length: 4001 }, (_, i) => -4000 + 2 * i);
    const I = fresnelSlit(20, 1000, xs);
    const power = I.reduce((s, v) => s + v, 0) * 2;
    expect(power / 20).toBeGreaterThan(0.95);
    expect(power / 20).toBeLessThan(1.02);
  });
});

describe('which optics do I need?', () => {
  const pick = (detail: number, na: number, photons = 1e5, polarization = false) => chooseFamily({ detail, na, photons, polarization }).id;
  it('picks the simplest adequate model', () => {
    expect(pick(2000, 0.12)).toBe('paraxial');
    expect(pick(1e4, 0.4)).toBe('ray');
    expect(pick(4, 0.12)).toBe('fourier');
    expect(pick(2, 0.6)).toBe('wave');
    expect(pick(0.6, 0.95)).toBe('em');
    expect(pick(0.25, 0.1, 1e6, true)).toBe('em');
    expect(pick(0.6, 0.95, 30)).toBe('quantum');
  });
});

describe('light from Maxwell: 1D Yee simulation', () => {
  const pulse = (t: number) => Math.exp(-(((t - 30) / 9) ** 2));
  const peakRight = (e: Float64Array, from: number) => { let m = from; for (let i = from; i < N; i++) if (Math.abs(e[i]) > Math.abs(e[m])) m = i; return m; };

  it('travels one cell per step in vacuum (speed c) and not at all without Maxwell\'s term', () => {
    const s = new Yee1D(); s.setIndex(1);
    for (let k = 0; k < 130; k++) { s.stepB(); s.stepE(true, pulse); }
    const p1 = peakRight(s.e, SRC + 5);
    for (let k = 0; k < 50; k++) { s.stepB(); s.stepE(true, pulse); }
    expect(peakRight(s.e, SRC + 5) - p1).toBe(50);

    const off = new Yee1D();
    for (let k = 0; k < 200; k++) { off.stepB(); off.stepE(false, pulse); }
    expect(Math.abs(off.e[SRC + 40])).toBe(0);
  });

  it('reflects ((n−1)/(n+1))² of the energy at glass and slows to c/n inside', () => {
    const n = 1.5, s = new Yee1D(); s.setIndex(n);
    let inc = 0;
    for (let k = 0; k < 220; k++) { s.stepB(); s.stepE(true, pulse); if (k === 120) { for (let i = SRC + 5; i < SLAB0; i++) inc = Math.max(inc, Math.abs(s.e[i])); } }
    // reflected pulse travels left between the source and the slab
    let refl = 0;
    for (let i = SRC + 5; i < SLAB0 - 5; i++) refl = Math.max(refl, Math.abs(s.e[i]));
    expect(refl / inc).toBeCloseTo((n - 1) / (n + 1), 1);
    // inside the glass the peak advances ~1/n cell per step
    const a = peakRight(s.e, SLAB0 + 2);
    for (let k = 0; k < 30; k++) { s.stepB(); s.stepE(true, pulse); }
    const b = peakRight(s.e, SLAB0 + 2);
    expect((b - a) / 30).toBeCloseTo(1 / n, 1);
  });
});
