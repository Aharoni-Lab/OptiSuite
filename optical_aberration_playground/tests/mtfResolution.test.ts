import { describe, expect, it } from 'vitest';
import {
  areaUnder, bandFor, bandMeanLog, BAR_FREQS, cascade, cellModulation, DEFAULT_DESIGN, designPair, filterImage, fNumberOf,
  gaussianMtf, inverseMtfDL, limitingResolution, lineWidthUm, makeScene, modulation, modulationOf, mtf50, mtfDL,
  mtfFromPsf, mtfOf, nyquistLpmm, periodUm, pixelSinc, psfOf,
} from '../src/learn/mtfResolutionLogic';
import { mtfDiffractionLimited } from '../src/engine/fourier';

const { A, B } = designPair();
const fA = (nu: number) => mtfOf(A, nu), fB = (nu: number) => mtfOf(B, nu);

describe('MTF versus resolution: definitions', () => {
  it('modulation (Michelson contrast)', () => {
    expect(modulation(1, 0)).toBe(1);
    expect(modulation(0.6, 0.4)).toBeCloseTo(0.2, 12);
    expect(modulation(0.5, 0.5)).toBe(0);
    expect(modulation(0, 0)).toBe(0);
    const prof = Array.from({ length: 200 }, (_, i) => 0.5 * (1 + 0.3 * Math.cos((2 * Math.PI * i) / 20)));
    expect(modulationOf(prof)).toBeCloseTo(0.3, 6);
  });
  it('line pairs per mm and feature size', () => {
    expect(periodUm(100)).toBeCloseTo(10, 12);
    expect(lineWidthUm(100)).toBeCloseTo(5, 12);
    expect(nyquistLpmm(5)).toBeCloseTo(100, 12);
  });
  it('inverse of the diffraction-limited MTF', () => {
    for (const m of [0.05, 0.2, 0.5, 0.9]) expect(mtfDiffractionLimited(inverseMtfDL(m))).toBeCloseTo(m, 9);
    expect(inverseMtfDL(0.089)).toBeCloseTo(0.82, 2); // MTF at the Rayleigh frequency ≈ 9%
  });
});

describe('the constructed systems', () => {
  it('are valid MTFs: 1 at zero frequency, nonnegative, nonincreasing', () => {
    for (const f of [fA, fB]) {
      expect(f(0)).toBeCloseTo(1, 12);
      let prev = 1;
      for (let nu = 0; nu <= 800; nu += 0.5) { const v = f(nu); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(prev + 1e-12); prev = v; }
    }
  });
  it('are real MTFs of their PSFs (numerical Hankel transform of PSF = analytic MTF)', () => {
    for (const s of [A, B]) for (const nu of [20, 100, 200]) expect(mtfFromPsf((r) => psfOf(s, r), nu, 0.25, 40000)).toBeCloseTo(mtfOf(s, nu), 1.6);
  });
  it('cross the design threshold at the same frequency, and are physically sensible', () => {
    expect(fA(DEFAULT_DESIGN.nuT)).toBeCloseTo(0.2, 9);
    expect(fB(DEFAULT_DESIGN.nuT)).toBeCloseTo(0.2, 9);
    expect(limitingResolution(fA, 0.2)).toBeCloseTo(200, 3);
    expect(limitingResolution(fB, 0.2)).toBeCloseTo(200, 3);
    expect(fNumberOf(A.cutoff)).toBeGreaterThan(4);
    expect(fNumberOf(A.cutoff)).toBeLessThan(8);
    expect(B.cutoff).toBeGreaterThan(A.cutoff); // B has a sharper core …
    expect(fA(50)).toBeGreaterThan(fB(50) + 0.3); // … but much less contrast at low and mid frequencies
    expect(fB(260)).toBeGreaterThan(fA(260)); // and a longer tail beyond the crossing
    for (const g of [0.2, 0.35, 0.55]) {
      const p = designPair({ ...DEFAULT_DESIGN, glare: g });
      expect(limitingResolution((nu) => mtfOf(p.A, nu), 0.2)).toBeCloseTo(limitingResolution((nu) => mtfOf(p.B, nu), 0.2), 3);
    }
  });
  it('have different "resolutions" at other thresholds', () => {
    expect(limitingResolution(fA, 0.1)).toBeLessThan(limitingResolution(fB, 0.1));
    expect(limitingResolution(fA, 0.5)).toBeGreaterThan(5 * limitingResolution(fB, 0.5));
    expect(mtf50(fA)).toBeCloseTo(limitingResolution(fA, 0.5), 9);
    expect(mtf50(fA)).toBeCloseTo(A.cutoff * inverseMtfDL(0.5), 3);
  });
  it('the limiting-resolution function', () => {
    expect(limitingResolution((nu) => mtfDL(nu, 400), 0)).toBeCloseTo(400, 3);
    expect(limitingResolution((nu) => gaussianMtf(nu, 0.002), 0.5)).toBeCloseTo(Math.sqrt(Math.log(2) / 2) / (Math.PI * 0.002), 3);
    expect(limitingResolution(() => 1, 0.2, 100)).toBe(Infinity);
    expect(limitingResolution(() => 0.1, 0.2)).toBe(0);
  });
});

describe('cascade, bands and areas', () => {
  it('system MTF = lens MTF × pixel sinc', () => {
    const p = 0.005;
    expect(pixelSinc(0, p)).toBe(1);
    expect(pixelSinc(1 / p, p)).toBeLessThan(1e-12);
    expect(pixelSinc(nyquistLpmm(5), p)).toBeCloseTo(2 / Math.PI, 12); // sinc at Nyquist
    const sys = cascade(fA, (nu) => pixelSinc(nu, p));
    for (const nu of [0, 40, 100, 160]) expect(sys(nu)).toBeCloseTo(fA(nu) * pixelSinc(nu, p), 14);
    expect(limitingResolution(sys, 0.2)).toBeLessThan(200);
  });
  it('band means and areas', () => {
    expect(bandMeanLog(() => 0.7, 10, 100)).toBeCloseTo(0.7, 12);
    expect(areaUnder((nu) => 1 - nu / 100, 0, 100)).toBeCloseTo(50, 6);
    const [lo, hi] = bandFor('print', 3.45);
    expect(lo).toBeGreaterThan(10); expect(hi).toBeLessThan(120); expect(hi / lo).toBeCloseTo(4, 9);
    expect(bandFor('nyquist', 5)[1]).toBeCloseTo(100, 9);
    expect(bandMeanLog(fA, lo, hi)).toBeGreaterThan(bandMeanLog(fB, lo, hi));
  });
});

describe('simulated images', () => {
  it('the contrast of a rendered sinusoid equals the MTF at its frequency', () => {
    const n = 64, dx = 0.001, L = n * dx;
    const nu = 16 / (2 * L); // 125 lp/mm, 8 pixels per period // 2νL integer: the mirror extension stays a pure cosine
    const img = new Float64Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) img[y * n + x] = 0.5 * (1 + Math.cos(2 * Math.PI * nu * (x + 0.5) * dx));
    const m0 = modulationOf(img.subarray(n * 32, n * 33));
    for (const f of [fA, fB]) {
      const out = filterImage(img, n, dx, f);
      expect(modulationOf(out.subarray(n * 32, n * 33)) / m0).toBeCloseTo(f(nu), 6);
    }
  });
  it('the bar target: equal contrast near the crossing, very different at mid frequency', () => {
    const s = makeScene('bars');
    expect(s.cells.map((c) => c.nu)).toEqual(BAR_FREQS);
    const a = filterImage(s.data, s.n, s.dx, fA), b = filterImage(s.data, s.n, s.dx, fB);
    const c = (img: Float64Array, nu: number) => { const cell = s.cells.find((x) => x.nu === nu)!; return cellModulation(img, s.n, cell) / cellModulation(s.data, s.n, cell); };
    expect(cellModulation(s.data, s.n, s.cells[1])).toBeCloseTo((4 / Math.PI) * 0.9, 1); // fundamental of a square wave
    for (const nu of BAR_FREQS) expect(c(a, nu), `A ${nu}`).toBeCloseTo(fA(nu), 1);
    expect(Math.abs(c(a, 200) - c(b, 200))).toBeLessThan(0.05);
    expect(c(a, 100)).toBeGreaterThan(c(b, 100) + 0.15);
    expect(c(b, 250)).toBeGreaterThan(c(a, 250));
  });
  it('all scenes are finite and in range', () => {
    for (const id of ['bars', 'star', 'chirp', 'texture'] as const) {
      const s = makeScene(id);
      for (const v of s.data) { expect(v).toBeGreaterThanOrEqual(0.0499); expect(v).toBeLessThanOrEqual(0.9501); }
    }
  });
});
