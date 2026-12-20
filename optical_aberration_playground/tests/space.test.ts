/** Space-telescope chapter: pupils, PSFs, Strehl, segment phasing, PSF ellipticity, coronagraph. */
import { describe, it, expect } from 'vitest';
import * as S from '../src/learn/space/telescopeLogic';

const N = 128;

describe('telescope pupils', () => {
  it('the JWST-like pupil has 18 segments of equal area', () => {
    const p = S.jwstPupil(N, 64, 0.6, false);
    expect(p.centers.length).toBe(18);
    const area = new Array(18).fill(0);
    for (let k = 0; k < p.seg.length; k++) if (p.seg[k] >= 0) area[p.seg[k]]++;
    const mean = area.reduce((a, b) => a + b) / 18;
    for (const a of area) expect(Math.abs(a / mean - 1)).toBeLessThan(0.08);
  });
  it('hexagon test: center inside, vertices on the left and right, flat top', () => {
    expect(S.inHex(0, 0, 10)).toBe(true);
    expect(S.inHex(9.9, 0, 10)).toBe(true);
    expect(S.inHex(0, 9.9, 10)).toBe(false);
    expect(S.inHex(0, 8.6, 10)).toBe(true);
  });
});

describe('PSF and Strehl', () => {
  it('a perfect pupil peaks at (Σ amp)² in the center', () => {
    const p = S.circlePupil(N, 48);
    const img = S.psf(p);
    expect(img[(N / 2) * N + N / 2] / S.perfectPeak(p)).toBeCloseTo(1, 9);
  });
  it('the Maréchal approximation matches the computed Strehl for small random errors', () => {
    const p = S.circlePupil(N, 48), sigma = 0.3;
    const ph = S.phaseScreen(p, sigma, 11);
    expect(S.rmsPhase(p, ph)).toBeCloseTo(sigma, 6);
    const strehl = Math.max(...S.psf(p, ph)) / S.perfectPeak(p);
    expect(Math.abs(strehl - S.marechal(sigma))).toBeLessThan(0.04);
  });
  it('diffraction-limited at 2 µm means at most about 150 nm rms (Strehl 0.8)', () => {
    expect(S.maxRmsForStrehl(2000)).toBeCloseTo(150.4, 0);
    expect(S.marechal((2 * Math.PI * S.maxRmsForStrehl(2000)) / 2000)).toBeCloseTo(0.8, 9);
  });
  it('a 2.4 m telescope at 500 nm resolves about 0.04–0.05 arcsec', () => {
    const a = S.diffractionArcsec(500e-9, 2.4);
    expect(a).toBeGreaterThan(0.04);
    expect(a).toBeLessThan(0.05);
  });
});

describe('segment commissioning', () => {
  const p = S.jwstPupil(N, 64, 0.6, false);
  const strehlAt = (stage: S.Stage) => {
    const segs = S.stageSegments(stage, 18);
    const shift = stage === 'aligned' ? S.alignedOffsets(p, 0.5) : undefined;
    return Math.max(...S.psf(p, S.segmentPhase(p, segs, 2000, shift))) / S.perfectPeak(p);
  };
  it('the image gets sharper at each stage, and ends near the diffraction limit', () => {
    const st = (['deployed', 'stacked', 'coarse', 'fine'] as S.Stage[]).map(strehlAt);
    expect(st[1]).toBeGreaterThan(st[0]);
    expect(st[2]).toBeGreaterThan(st[1]);
    expect(st[3]).toBeGreaterThan(st[2]);
    expect(st[3]).toBeGreaterThan(0.8);
    // stacked but unphased: roughly one segment's worth of coherence (about 1/18 of the peak)
    expect(st[1]).toBeLessThan(0.25);
  });
  it('a pure piston error on one segment, half a wave, lowers the peak as predicted', () => {
    const segs = S.stageSegments('fine', 18).map(() => ({ piston: 0, tipX: 0, tiltY: 0, focus: 0 }));
    segs[3].piston = 1000; // λ/2 at 2000 nm
    const peak = Math.max(...S.psf(p, S.segmentPhase(p, segs, 2000))) / S.perfectPeak(p);
    // field = (17 − 1)/18 of the perfect field → intensity (16/18)²
    expect(Math.abs(peak - (16 / 18) ** 2)).toBeLessThan(0.01);
  });
});

describe('field-dependent PSF ellipticity', () => {
  it('a perfect telescope gives round PSFs everywhere', () => {
    expect(S.psfEllipticity(0.8, 0.3, { astig: 0, coma: 0, focus: 0 }).e).toBeLessThan(1e-9);
  });
  it('astigmatism at the medial focus is round; defocus makes it elliptical, and the sign of focus turns it 90°', () => {
    const f = { astig: 0.3, coma: 0 };
    // medial focus: W020 = −W222 H²/2
    expect(S.psfEllipticity(1, 0, { ...f, focus: -0.15 }).e).toBeLessThan(1e-6);
    const a = S.psfEllipticity(1, 0, { ...f, focus: 0 }), b = S.psfEllipticity(1, 0, { ...f, focus: -0.3 });
    expect(a.e).toBeGreaterThan(0.1);
    expect(Math.sign(a.e1)).toBe(-Math.sign(b.e1));
  });
  it('the ellipticity pattern follows the field direction', () => {
    const f = { astig: 0.3, coma: 0, focus: 0 };
    const x = S.psfEllipticity(1, 0, f), y = S.psfEllipticity(0, 1, f);
    expect(x.e1).toBeCloseTo(-y.e1, 9);
  });
});

describe('coronagraph', () => {
  const p = S.circlePupil(N, 48);
  it('a perfect wavefront leaves no light at all', () => {
    const img = S.coronagraphImage(p, new Float64Array(N * N));
    expect(Math.max(...img)).toBeLessThan(1e-20);
  });
  it('speckle contrast scales with the square of the wavefront error', () => {
    const base = S.phaseScreen(p, 1, 5);
    const c = (s: number) => S.annulusMean(S.coronagraphImage(p, base.map((v) => v * s)), N, 8, 20);
    expect(c(0.02) / c(0.01)).toBeCloseTo(4, 0);
  });
  it('a deformable mirror digs a dark hole inside its control radius', () => {
    const ph = S.phaseScreen(p, 0.05, 5);
    const corr = S.dmCorrect(p, ph, 16, 48);
    const before = S.annulusMean(S.coronagraphImage(p, ph), N, 6, 18);
    const after = S.annulusMean(S.coronagraphImage(p, corr), N, 6, 18);
    expect(after).toBeLessThan(before / 20);
  });
});
