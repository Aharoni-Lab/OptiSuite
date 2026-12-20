/** Meridional/sagittal and magnification lessons: thin-lens conjugates and the magnifications. */
import { describe, it, expect } from 'vitest';
import * as P from '../src/learn/planesLogic';

describe('magnifications of a thin lens', () => {
  it('1:1 imaging at s = 2f: m = −1, longitudinal 1, angular −1', () => {
    const r = P.magnifications(100, 50);
    expect(r.sp).toBeCloseTo(100, 12);
    expect(r.lateral).toBeCloseTo(-1, 12);
    expect(r.longitudinal).toBeCloseTo(1, 12);
    expect(r.angular).toBeCloseTo(-1, 12);
  });
  it('longitudinal magnification is the square of the lateral one, and the angular one its inverse', () => {
    for (const s of [52.5, 80, 300, 1000]) {
      const r = P.magnifications(s, 50);
      expect(r.longitudinal).toBeCloseTo(r.lateral ** 2, 9);
      expect(r.lateral * r.angular).toBeCloseTo(1, 12);
    }
  });
  it('a small axial step of the object moves the image by m² times as much, in the same direction', () => {
    const s = 52.5, f = 50, r = P.magnifications(s, f), dz = 1e-5;
    const shift = P.imageShift(s, f, dz);
    expect(Math.abs(shift / dz / r.longitudinal - 1)).toBeLessThan(1e-4);
    expect(shift).toBeGreaterThan(0);
  });
  it('a 40× objective stretches the axial scale 1600×', () => {
    const f = 5, s = f * (1 + 1 / 40); // m = −40
    const r = P.magnifications(s, f);
    expect(r.lateral).toBeCloseTo(-40, 9);
    expect(r.longitudinal).toBeCloseTo(1600, 6);
  });
  it('a magnifier (object inside f) gives an upright virtual image', () => {
    const r = P.magnifications(30, 50);
    expect(r.sp).toBeLessThan(0);
    expect(r.lateral).toBeCloseTo(2.5, 12);
  });
  it('immersion: longitudinal magnification scales with n′/n', () => {
    expect(P.magnifications(100, 50, 1, 1.5).longitudinal).toBeCloseTo(1.5, 12);
  });
});

describe('radial and tangential magnification under distortion', () => {
  it('without distortion they are equal', () => {
    expect(P.distortionMagnifications(0, 0.8)).toEqual({ tangential: 1, radial: 1 });
  });
  it('the radial one changes three times as fast as the tangential one', () => {
    const r = P.distortionMagnifications(-0.1, 1);
    expect(r.tangential).toBeCloseTo(0.9, 12);
    expect(r.radial).toBeCloseTo(0.7, 12);
  });
  it('the radial magnification is the derivative of the distorted image height', () => {
    const D = 0.12, h = 0.7, dh = 1e-6;
    const d = (P.distortPoint(h + dh, 0, D)[0] - P.distortPoint(h, 0, D)[0]) / dh;
    expect(d).toBeCloseTo(P.distortionMagnifications(D, h).radial, 5);
  });
});

describe('afocal telescope and magnifier', () => {
  it('angular magnification and beam ratio are reciprocal', () => {
    const t = P.telescope(200, 25);
    expect(t.angular).toBeCloseTo(-8, 12);
    expect(t.beam * t.angular).toBeCloseTo(-1, 12);
    expect(t.length).toBe(225);
  });
  it('a 25 mm loupe is 10×', () => {
    expect(P.magnifyingPower(25)).toBe(10);
  });
});
