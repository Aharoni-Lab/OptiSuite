/** Chapter 14 (ray-intercept curves): fan values, focus, chromatic model, PSF orientation and the quiz. */
import { describe, it, expect } from 'vitest';
import {
  AIRY, GALLERY, K, LINES, QUIZ_IDS, analyticFan, bestFocusW020, chromT, classifyFans, colorReadouts, cubicFit, designCoeffs, designFans,
  dzFromW020, fanS, fanSy, fanT, makeFanQuiz, niceScale, opdT, psfThumb, rmsSpot, rmsWave, sphericalFoci, spotPoints, thumbCentroid,
  w020FromDz, DESIGN_PRESETS,
} from '../src/learn/rayFansLogic';
import { seeded } from '../src/learn/games/logic';

const KEYS = ['W020', 'W040', 'W131', 'W222', 'W220', 'W311', 'W111'];
const RHOS = [-1, -0.7, -0.3, 0, 0.2, 0.55, 1];

describe('fans from the Seidel wavefront', () => {
  it('match the analytic derivative of every term (T, S and the S fan y component)', () => {
    for (const key of KEYS) for (const H of [0, 0.4, 1]) for (const r of RHOS) {
      const c = { [key]: 0.7 }, a = analyticFan(key, 0.7, H, r);
      expect(fanT(c, H, r), `${key} T H=${H} ρ=${r}`).toBeCloseTo(a.T, 10);
      expect(fanS(c, H, r), `${key} S`).toBeCloseTo(a.S, 10);
      expect(fanSy(c, H, r), `${key} Sy`).toBeCloseTo(a.Sy, 10);
    }
  });
  it('are minus (λ/NA) times the slope of the OPD fan', () => {
    const c = { W040: 0.3, W131: -0.4, W222: 0.2, W020: 0.1 }, h = 1e-5;
    for (const r of [-0.8, -0.2, 0.4, 0.9]) expect(fanT(c, 0.8, r)).toBeCloseTo((-K * (opdT(c, 0.8, r + h) - opdT(c, 0.8, r - h))) / (2 * h), 6);
  });
  it('coma: tangential is 3× the sagittal y error, sagittal x error is zero', () => {
    const c = { W131: 0.5 };
    for (const r of [0.3, 0.8, 1]) {
      expect(fanT(c, 1, r) / fanSy(c, 1, r)).toBeCloseTo(3, 10);
      expect(fanS(c, 1, r)).toBeCloseTo(0, 12);
      expect(fanT(c, 1, r)).toBeCloseTo(fanT(c, 1, -r), 12); // even: U shape
    }
  });
  it('defocus is a straight line with equal T and S slopes; spherical is an odd cubic', () => {
    const d = cubicFit((r) => fanT({ W020: 0.4 }, 1, r));
    expect(d.c0).toBeCloseTo(0, 12); expect(d.c2).toBeCloseTo(0, 12); expect(d.c3).toBeCloseTo(0, 12);
    expect(d.c1).toBeCloseTo(-2 * K * 0.4, 10);
    expect(cubicFit((r) => fanS({ W020: 0.4 }, 1, r)).c1).toBeCloseTo(d.c1, 10);
    const s = cubicFit((r) => fanT({ W040: 0.4 }, 0, r));
    expect(s.c3).toBeCloseTo(-4 * K * 0.4, 10); expect(s.c1).toBeCloseTo(0, 10);
  });
  it('distortion shifts without blur', () => {
    expect(rmsSpot({ W311: 1 }, 1).rms).toBeLessThan(1e-5);
    expect(rmsSpot({ W311: 1 }, 1).cy).toBeCloseTo(-K, 9);
  });
});

describe('focus', () => {
  it('defocus conversion is consistent and the depth of focus ±λ/(2NA²) is a quarter wave', () => {
    expect(dzFromW020(w020FromDz(37))).toBeCloseTo(37, 10);
    expect(w020FromDz(0.55 / (2 * 0.01))).toBeCloseTo(0.25, 10);
  });
  it('rms spot of pure defocus is K·|W020|·√2 (ε = 2Kwρ, ⟨ρ²⟩ = 1/2)', () => {
    expect(rmsSpot({ W020: 0.5 }, 0).rms).toBeCloseTo(2 * K * 0.5 * Math.SQRT1_2, 2);
  });
  it('best RMS-spot focus for spherical aberration is W020 = −4/3 W040, and it beats the other foci', () => {
    for (const w of [0.3, 1, -0.6]) {
      expect(bestFocusW020({ W040: w }, 0)).toBeCloseTo((-4 / 3) * w, 3);
      const f = sphericalFoci(w), at = (b: number) => rmsSpot({ W040: w, W020: b }, 0).rms;
      for (const other of [f.paraxial, f.minRmsWave, f.leastCircle, f.marginal]) expect(at(f.minRmsSpot)).toBeLessThan(at(other) + 1e-9);
    }
    // the smallest RMS wavefront is at W020 = −W040
    const rw = (b: number) => rmsWave({ W040: 1, W020: b }, 0);
    expect(rw(-1)).toBeLessThan(rw(-0.95)); expect(rw(-1)).toBeLessThan(rw(-1.05));
  });
  it('marginal focus brings the edge rays to zero', () => {
    expect(fanT({ W040: 0.7, W020: sphericalFoci(0.7).marginal }, 0, 1)).toBeCloseTo(0, 10);
  });
});

describe('chromatic model', () => {
  it('t(d) = 0, t(F) − t(C) = 1, blue has more power', () => {
    expect(chromT(LINES[1].lambda)).toBeCloseTo(0, 12);
    expect(chromT(LINES[0].lambda) - chromT(LINES[2].lambda)).toBeCloseTo(1, 12);
    expect(chromT(LINES[0].lambda)).toBeGreaterThan(0);
  });
  it('axial color changes the center slope; lateral color shifts ρ = 0 in proportion to the field', () => {
    const s = { ...DESIGN_PRESETS.singlet.spec };
    const slope = (l: number, H: number) => cubicFit((r) => fanT(designCoeffs(s, LINES[l].lambda), H, r)).c1;
    expect(slope(0, 0) - slope(2, 0)).toBeCloseTo(-2 * K * s.axial, 9);
    const fans0 = designFans(s, 0), fans1 = designFans(s, 1), fansH = designFans(s, 0.5);
    const mid = (f: ReturnType<typeof designFans>, l: number) => f[l].T.y[(f[l].T.y.length - 1) / 2];
    expect(mid(fans0, 0)).toBeCloseTo(0, 12);
    expect(mid(fans1, 1)).toBeCloseTo(0, 12); // referenced to the primary chief ray
    expect(mid(fans1, 0) - mid(fans1, 2)).toBeCloseTo(-K * s.lateral, 9);
    expect(mid(fansH, 0) - mid(fansH, 2)).toBeCloseTo(-0.5 * K * s.lateral, 9);
    const r = colorReadouts(s);
    expect(r.lateral).toBeCloseTo(-K * s.lateral, 9);
    expect(r.axialEdge).toBeCloseTo(-2 * K * s.axial, 9);
  });
  it('without color terms all wavelengths coincide', () => {
    const s = { ...DESIGN_PRESETS.doublet.spec, axial: 0, lateral: 0, sphero: 0 };
    const f = designFans(s, 1);
    for (let i = 0; i < f[0].T.y.length; i++) { expect(f[0].T.y[i]).toBeCloseTo(f[2].T.y[i], 12); expect(f[0].S.y[i]).toBeCloseTo(f[1].S.y[i], 12); }
  });
});

describe('spots, PSFs and scales', () => {
  it('spot diagram has the chief ray plus 6i rays per ring', () => {
    const p = spotPoints({ W040: 0.5 }, 0, 5);
    expect(p.xs.length).toBe(1 + 6 * (1 + 2 + 3 + 4 + 5));
    expect(Math.max(...p.ys.map(Math.abs))).toBeCloseTo(4 * K * 0.5, 9);
  });
  it('PSF thumbnail is oriented like the rays: its centroid equals the ray centroid', () => {
    for (const c of [{ W311: 0.6 }, { W131: 0.5 }, { W111: -0.7 }] as Record<string, number>[]) {
      const t = psfThumb(c, 1), g = thumbCentroid(t), s = rmsSpot(c, 1);
      expect(g.y, JSON.stringify(c)).toBeCloseTo(s.cy, 0);
      expect(Math.sign(g.y)).toBe(Math.sign(s.cy));
      expect(Math.abs(g.x)).toBeLessThan(0.05);
    }
    const perfect = psfThumb({}, 0);
    expect(perfect.peak).toBeCloseTo(1, 2);
  });
  it('niceScale rounds up to 1, 2, 2.5, 5 × 10ⁿ', () => {
    expect(niceScale(37)).toBe(50); expect(niceScale(0.9)).toBe(1); expect(niceScale(2.2)).toBe(2.5); expect(niceScale(20)).toBe(20);
    expect(AIRY).toBeCloseTo(3.355, 3);
  });
  it('gallery entries are distinct and named', () => {
    expect(new Set(GALLERY.map((g) => g.id)).size).toBe(GALLERY.length);
    for (const g of GALLERY.filter((x) => x.id !== 'mix')) expect(classifyFans(g.coeffs)).toBe(g.id);
  });
});

describe('quiz', () => {
  it('every round is valid and the fans identify the answer uniquely', () => {
    const r = seeded(14);
    const seen = new Set<string>();
    let prev: (typeof QUIZ_IDS)[number] | undefined;
    for (let i = 0; i < 300; i++) {
      const q = makeFanQuiz(r, prev);
      expect(q.id).not.toBe(prev);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.id);
      expect(Object.values(q.coeffs)[0]).not.toBe(0);
      expect(classifyFans(q.coeffs)).toBe(q.id);
      seen.add(q.id); prev = q.id;
    }
    expect(seen.size).toBe(QUIZ_IDS.length);
    expect(classifyFans({})).toBe('none');
  });
});
