/** Math behind the animated glossary figures: function orthogonality on the disk and conic sag. */
import { describe, expect, it } from 'vitest';
import { conicSag, gratingOrders, polarProducts } from '../src/learn/glossaryViz2';
import { zernike } from '../src/engine/zernike';

const Z = (n: number, m: number) => (r: number, t: number) => zernike(n, m, r, t, 'normalized');

describe('orthogonality figure', () => {
  it('normalized Zernikes are orthonormal under the polar quadrature', () => {
    const pairs: [number, number][][] = [[[2, 2], [2, -2]], [[2, 0], [4, 0]], [[1, 1], [3, 1]], [[2, 0], [2, 2]]];
    for (const [[a, b], [c, d]] of pairs) {
      const q = polarProducts(Z(a, b), Z(c, d));
      expect(Math.abs(q.cum[q.cum.length - 1])).toBeLessThan(1e-3);
      expect(q.aa).toBeCloseTo(1, 2);
      expect(q.bb).toBeCloseTo(1, 2);
    }
  });
  it('the raw Seidel shapes ρ² and ρ⁴ are not orthogonal: ⟨ρ², ρ⁴⟩ = 1/4', () => {
    const q = polarProducts((r) => r * r, (r) => r ** 4);
    expect(q.cum[q.cum.length - 1]).toBeCloseTo(0.25, 3);
  });
  it('the running sum is monotone in angle for a shape with itself', () => {
    const q = polarProducts(Z(3, 1), Z(3, 1));
    for (let i = 1; i < q.cum.length; i++) expect(q.cum[i]).toBeGreaterThanOrEqual(q.cum[i - 1] - 1e-12);
  });
});

describe('conic sag', () => {
  it('k = 0 is a sphere and k = −1 a parabola', () => {
    const R = 50, c = 1 / R, r = 20;
    expect(conicSag(r, c, 0)).toBeCloseTo(R - Math.sqrt(R * R - r * r), 10);
    expect(conicSag(r, c, -1)).toBeCloseTo((c * r * r) / 2, 10);
  });
  it('returns NaN beyond the edge of a closed surface', () => {
    expect(conicSag(60, 1 / 50, 0)).toBeNaN();
  });
});

describe('grating orders figure', () => {
  it('follows sin θ = mλ/d and drops orders beyond 90°', () => {
    const o = gratingOrders(600, 500); // d = 1666.7 nm → |m| ≤ 3
    expect(o.map((x) => x.m)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
    expect(Math.sin(o.find((x) => x.m === 1)!.theta)).toBeCloseTo(0.3, 10);
    expect(gratingOrders(2400, 532).map((x) => x.m)).toEqual([0]);
  });
});
