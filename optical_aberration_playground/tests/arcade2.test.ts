import { describe, it, expect } from 'vitest';
import {
  BEAM_LEVELS, BEAM_LAMBDA, beamSamples, beamRing, nearestSample, beamTouches,
  imageOf, blurSpot, snapSharpness, catchSubject, CATCH, CATCH_RULES,
  arrayFactor, steerPhase, gratingLobes, beamWidth, ARRAY_RULES,
} from '../src/learn/games/arcade2';
import { seeded } from '../src/learn/games/logic';

describe('arcade games, second set', () => {
  it('Buzz beam: Gaussian beam through thin lenses', () => {
    // a collimated beam focused by a lens: waist ≈ λf/(πw) about f behind it
    const L = { name: '', tip: '', w0: 15, margin: 10, par: 10, verts: [{ x: 0, y: 0 }, { x: 600, y: 0 }], lenses: [{ at: 100, f: 140, label: '' }] };
    const s = beamSamples(L, 1), min = s.reduce((a, b) => (b.w < a.w ? b : a));
    const zR = (Math.PI * 15 * 15) / BEAM_LAMBDA, wf = 15 * Math.sqrt(1 + (100 / zR) ** 2);
    expect(min.w).toBeCloseTo((BEAM_LAMBDA * 140) / (Math.PI * wf), 0);
    expect(Math.abs(min.s - 240)).toBeLessThan(15);
    for (const lv of BEAM_LEVELS) {
      const smp = beamSamples(lv), R = beamRing(lv, smp);
      // a centered ring never touches; the widest place leaves exactly the margin
      expect(smp.every((p) => !beamTouches(0, p.w, R))).toBe(true);
      expect(Math.min(...smp.map((p) => R - p.w))).toBeCloseTo(lv.margin, 6);
      // the folded path is continuous and stays on the canvas
      for (let i = 1; i < smp.length; i++) expect(Math.hypot(smp[i].x - smp[i - 1].x, smp[i].y - smp[i - 1].y)).toBeLessThan(2.01);
      expect(smp.every((p) => p.x >= 0 && p.x <= 640 && p.y >= 0 && p.y <= 400)).toBe(true);
      // the beam waist after the strongest lens is narrow
      expect(Math.min(...smp.map((p) => p.w))).toBeLessThan(5);
    }
    const smp = beamSamples(BEAM_LEVELS[0]);
    expect(nearestSample(smp, { x: smp[30].x, y: smp[30].y + 3 }, 25).i).toBe(30);
  });

  it('Image catcher: thin-lens equation and depth of focus', () => {
    const im = imageOf(100, 300);
    expect(1 / 300 + 1 / im.si).toBeCloseTo(1 / 100, 12);
    expect(im.m).toBeCloseTo(-0.5, 12);
    expect(imageOf(100, 50).real).toBe(false);
    expect(imageOf(100, 50).m).toBeCloseTo(2, 12); // a magnifier: upright and enlarged
    expect(blurSpot(210, 200)).toBeCloseTo(4, 12);
    expect(snapSharpness(200, 200)).toBe(1);
    // a far image has a deeper focus: the same 10 px error blurs less
    expect(blurSpot(410, 400)).toBeLessThan(blurSpot(110, 100));
    const r = seeded(5);
    for (const lv of [0, 1, 2] as const) for (let k = 0; k < 200; k++) {
      const s = catchSubject(lv, r), rule = CATCH_RULES[lv], i = imageOf(s.f, s.so);
      if (s.so >= s.f) {
        expect(i.si).toBeLessThanOrEqual(CATCH.screenMax);
        // a moving subject still images on the rail for at least 2 s
        expect(imageOf(s.f, s.so - 2 * rule.drift).si).toBeLessThanOrEqual(CATCH.screenMax);
        expect(s.so).toBeLessThanOrEqual(215);
      } else expect(lv).toBeGreaterThan(0);
    }
  });

  it('Phased-array defender: steering and grating lobes', () => {
    for (const th of [-0.6, 0, 0.3, 0.9]) {
      expect(arrayFactor(8, 0.5, steerPhase(0.5, th), th)).toBeCloseTo(1, 9);
      expect(arrayFactor(8, 0.5, steerPhase(0.5, th), th + 0.4)).toBeLessThan(0.15);
    }
    expect(arrayFactor(8, 0.5, 0, beamWidth(8, 0.5) / 2)).toBeCloseTo(0.5, 1);
    // half-wavelength spacing: no grating lobes; wider spacing: lobes of full strength
    expect(gratingLobes(0.5, 0.5)).toHaveLength(0);
    const lobes = gratingLobes(1.25, 0.2);
    expect(lobes.length).toBeGreaterThan(0);
    for (const g of lobes) expect(arrayFactor(8, 1.25, steerPhase(1.25, 0.2), g)).toBeCloseTo(1, 9);
    expect(ARRAY_RULES[2].d).toBeGreaterThan(1);
  });
});
