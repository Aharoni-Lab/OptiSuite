/** Pure math of the lens-types chapter: sag, exact conic ray trace, best-k search, closed-form results, cylindrical footprints. */
import { describe, it, expect } from 'vitest';
import {
  N_BK7, sag, sagSlope, conicName, refract2, traceSystem, traceBundle, focusMetrics, rmsAt, planoConvex, singletRms, findBestK, splitPair,
  shapeFactor, bestShapeFactor, thinLensPower, ballLens, ellipsoidK, hyperboloidK, diffractiveFocal, toricPower, fresnelProfile, axicon,
  gaussianWidth, cylFootprint,
} from '../src/learn/lensTypes';

describe('sag equation', () => {
  it('is a circle for k = 0 and a parabola for k = −1', () => {
    const R = 25, c = 1 / R;
    for (const r of [0, 3, 10, 20]) {
      expect(sag(r, c)).toBeCloseTo(R - Math.sqrt(R * R - r * r), 12);
      expect(sag(r, c, -1)).toBeCloseTo((r * r) / (2 * R), 12);
    }
    expect(sag(30, c)).toBeNaN(); // beyond the hemisphere
    expect(sag(5, c, 0, 1e-4, 1e-7)).toBeCloseTo(R - Math.sqrt(R * R - 25) + 1e-4 * 625 + 1e-7 * 15625, 12);
  });
  it('has a slope equal to the numerical derivative', () => {
    for (const [k, a4, a6] of [[0, 0, 0], [-0.6, 2e-5, 0], [-3, -1e-5, 1e-8], [0.5, 0, 0]]) {
      for (const r of [1, 5, 9]) {
        const h = 1e-6, d = (sag(r + h, 0.04, k, a4, a6) - sag(r - h, 0.04, k, a4, a6)) / (2 * h);
        expect(sagSlope(r, 0.04, k, a4, a6)).toBeCloseTo(d, 6);
      }
    }
  });
  it('names the conics', () => {
    expect(conicName(0)).toBe('sphere'); expect(conicName(-1)).toBe('paraboloid'); expect(conicName(-2)).toBe('hyperboloid');
    expect(conicName(-0.5)).toBe('prolate ellipsoid'); expect(conicName(0.5)).toBe('oblate ellipsoid');
  });
});

describe('exact ray trace', () => {
  it('obeys Snell’s law and total internal reflection', () => {
    const a = (30 * Math.PI) / 180, out = refract2(Math.cos(a), Math.sin(a), 1, 0, 1, 1.5)!;
    expect(Math.asin(out[1])).toBeCloseTo(Math.asin(Math.sin(a) / 1.5), 12);
    expect(refract2(Math.cos(1.2), Math.sin(1.2), 1, 0, 1.5, 1)).toBeNull();
  });
  it('passes the axial ray undeviated and a flat plate keeps collimated light collimated', () => {
    const r = traceSystem(planoConvex(), { z: -10, y: 0, dz: 1, dy: 0 }).ray!;
    expect(r.dy).toBeCloseTo(0, 14);
    const p = traceSystem([{ z: 0, c: 0, n: 1.5 }, { z: 5, c: 0, n: 1 }], { z: -10, y: 3, dz: 1, dy: 0 }).ray!;
    expect(p.dy).toBeCloseTo(0, 14); expect(p.y).toBeCloseTo(3, 14);
  });
  it('finds the paraxial focus of a plano-convex lens at f − t/n behind the flat side', () => {
    const f = 50, t = 6, m = focusMetrics(traceBundle(planoConvex({ f, t }), 0.2));
    expect(m.paraxial).toBeCloseTo(t + (f - t / N_BK7), 2);
  });
  it('a sphere focuses edge rays short (undercorrected spherical aberration), growing as h²', () => {
    const m10 = focusMetrics(traceBundle(planoConvex(), 10)), m5 = focusMetrics(traceBundle(planoConvex(), 5));
    expect(m10.marginal).toBeLessThan(m10.paraxial);
    const la10 = m10.paraxial - m10.marginal, la5 = m5.paraxial - m5.marginal;
    expect(la10 / la5).toBeGreaterThan(3.6); expect(la10 / la5).toBeLessThan(4.4);
  });
  it('curved side toward the collimated beam is about 4× better than flat side first', () => {
    const r = singletRms({ flatFirst: true }, 10) / singletRms({}, 10);
    expect(r).toBeGreaterThan(3.5); expect(r).toBeLessThan(5);
  });
  it('splitting the power over two spheres reduces the spot about 3×', () => {
    const one = singletRms({}, 10), two = focusMetrics(traceBundle(splitPair(), 10)).rms;
    expect(one / two).toBeGreaterThan(2.5);
  });
  it('rmsAt at the best focus equals the reported minimum', () => {
    const b = traceBundle(planoConvex(), 10), m = focusMetrics(b);
    expect(rmsAt(b, m.z)).toBeCloseTo(m.rms, 12);
    expect(rmsAt(b, m.z + 0.2)).toBeGreaterThan(m.rms);
  });
});

describe('perfect conic surfaces', () => {
  it('an ellipsoid with k = −1/n² focuses collimated light inside glass perfectly, at nR/(n − 1)', () => {
    for (const n of [1.5, N_BK7, 1.8]) {
      const R = 20, m = focusMetrics(traceBundle([{ z: 0, c: 1 / R, k: ellipsoidK(n), n }], 0.6 * R));
      expect(m.rms).toBeLessThan(1e-9);
      expect(m.z).toBeCloseTo((n * R) / (n - 1), 8);
      // the sphere of the same vertex radius does not
      expect(focusMetrics(traceBundle([{ z: 0, c: 1 / R, n }], 0.6 * R)).rms).toBeGreaterThan(0.05);
    }
  });
  it('a hyperboloid exit surface (k = −n²) after a flat entrance is perfect, and the best-k search finds it', () => {
    const k = hyperboloidK(N_BK7);
    expect(singletRms({ flatFirst: true, k }, 12.5)).toBeLessThan(1e-9);
    const best = findBestK({ flatFirst: true }, 12.5);
    expect(best.k).toBeCloseTo(k, 4);
    expect(best.rms).toBeLessThan(1e-6);
  });
  it('with the curved side first, the best conic is a prolate ellipsoid that beats the sphere by > 100×', () => {
    const best = findBestK({}, 10);
    expect(best.k).toBeGreaterThan(-1); expect(best.k).toBeLessThan(-0.4);
    expect(singletRms({}, 10) / best.rms).toBeGreaterThan(100);
    // diffraction-limited at f/2.5: below the Airy radius 1.22 λ N = 1.7 µm
    expect(best.rms).toBeLessThan(1.22 * 0.00055 * 2.5);
  });
  it('a lens perfect on axis still has off-axis aberration (coma)', () => {
    const lens = planoConvex({ flatFirst: true, k: hyperboloidK(N_BK7) });
    const on = focusMetrics(traceBundle(lens, 10)).rms, off = focusMetrics(traceBundle(lens, 10, 32, 3), 'centroid').rms;
    expect(on).toBeLessThan(1e-9); expect(off).toBeGreaterThan(0.01);
  });
});

describe('closed-form lens results', () => {
  it('shape factor, best form and lensmaker', () => {
    expect(shapeFactor(25, Infinity)).toBe(1);
    expect(shapeFactor(Infinity, -25)).toBe(-1);
    expect(shapeFactor(25, 50)).toBe(3); // positive meniscus
    expect(shapeFactor(50, -50)).toBe(0);
    expect(bestShapeFactor(1.5)).toBeCloseTo(0.714, 3);
    expect(1 / thinLensPower(1.5, 50, -50)).toBeCloseTo(50, 12);
  });
  it('ball lens, diffractive dispersion, toric power, Fresnel profile, axicon', () => {
    const b = ballLens(2, 1.5);
    expect(b.efl).toBeCloseTo(1.5, 12); expect(b.bfl).toBeCloseTo(0.5, 12);
    expect(diffractiveFocal(10, 0.55, 0.65)).toBeLessThan(10);
    expect(toricPower(-2, -1, 90, 90)).toBeCloseTo(-2, 12);
    expect(toricPower(-2, -1, 90, 0)).toBeCloseTo(-3, 12);
    for (const r of [0, 4, 8, 11]) {
      expect(fresnelProfile(r, 25, 0.5, 0)).toBeCloseTo(sag(r, 1 / 25), 12);
      const p = fresnelProfile(r, 25, 0.5, 1); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThan(0.5);
    }
    const a = axicon(1.5, 1, 25, 0.00055);
    expect(a.beta).toBeCloseTo(0.5 * Math.PI / 180, 4);
  });
});

describe('cylindrical lens footprint', () => {
  const o = { w0: 2, fx: 100, lam: 0.000633 };
  it('stays round in y and collapses to a line at the focus in x', () => {
    const at0 = cylFootprint(0, o), atF = cylFootprint(100, o), at2F = cylFootprint(200, o);
    expect(at0.wx).toBeCloseTo(2, 12); expect(at0.wy).toBeCloseTo(2, 12);
    expect(atF.wx).toBeLessThan(0.02); expect(atF.wx).toBeCloseTo(o.lam * 100 / (Math.PI * 2), 6);
    expect(atF.wy).toBeCloseTo(2, 3);
    expect(at2F.wx).toBeCloseTo(2, 2); // the ellipse reopens to the original width
  });
  it('crossed cylinders of different power give two line foci and a round beam in between', () => {
    const c = { ...o, fy: 150 };
    expect(cylFootprint(100, c).wx).toBeLessThan(0.02);
    expect(cylFootprint(150, c).wy).toBeLessThan(0.03);
    const z = 120; const fp = cylFootprint(z, c);
    expect(fp.wx).toBeCloseTo(fp.wy, 2); // circle of least confusion at 2 fx fy/(fx + fy)
    expect(gaussianWidth(0, 1, 50, 0.0005)).toBe(1);
  });
});
