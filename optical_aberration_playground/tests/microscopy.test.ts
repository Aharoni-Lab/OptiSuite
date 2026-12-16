import { describe, expect, it } from 'vitest';
import * as M from '../src/learn/micro/physics';

describe('microscopy relations', () => {
  it('collection efficiency is the solid-angle fraction of the cone', () => {
    expect(M.collectionFraction(1.0, 1.0)).toBeCloseTo(0.5, 6); // a full hemisphere
    expect(M.collectionFraction(1.4, M.MEDIA.oil)).toBeCloseTo((1 - Math.cos(Math.asin(1.4 / 1.518))) / 2, 9);
    expect(M.collectionFraction(1.4, M.MEDIA.oil)).toBeGreaterThan(0.3);
    expect(M.collectionFraction(0.3, 1)).toBeLessThan(0.025);
  });
  it('brightness ∝ NA⁴/M²; resolution and Nyquist pixel', () => {
    expect(M.epiBrightness(1.4, 60) / M.epiBrightness(0.7, 60)).toBeCloseTo(16, 9);
    expect(M.lateralRes(500, 1.0)).toBeCloseTo(0.305, 9);
    expect(M.nyquistPixel(500, 1.25)).toBeCloseTo(0.1, 9);
  });
  it('derives objective parameters from its markings', () => {
    const o = M.objective(60, 1.42, M.MEDIA.oil, 200, 25);
    expect(o.focalMm).toBeCloseTo(3.333, 3);
    expect(o.backApertureMm).toBeCloseTo(2 * 1.42 * 200 / 60, 9);
    expect(o.fovMm).toBeCloseTo(25 / 60, 9);
  });
  it('photon energies and pulsed lasers', () => {
    expect(M.photonEv(488)).toBeCloseTo(2.541, 2);
    expect(2 * M.photonEv(920)).toBeCloseTo(2.695, 2);
    const p = M.pulseTrain(0.05, 80e6, 100e-15);
    expect(p.twoPhotonGain).toBeCloseTo(125000, 6);
    expect(p.peakPowerW).toBeCloseTo(6250, 6);
  });
  it('FRET is 50% at R0 and falls as the sixth power', () => {
    expect(M.fretEfficiency(5, 5)).toBeCloseTo(0.5, 9);
    expect(M.fretEfficiency(10, 5)).toBeCloseTo(1 / 65, 9);
  });
  it('sectioning: only widefield has no axial decay', () => {
    const p = { zR: 1, sheet: 2, tirfDepth: 0.1 };
    expect(M.layerSignal('widefield', 20, p)).toBe(1);
    for (const m of ['confocal', 'twophoton', 'lightsheet', 'tirf'] as const) expect(M.layerSignal(m, 20, p)).toBeLessThan(0.01);
    expect(M.layerSignal('twophoton', 1, p)).toBeCloseTo(0.5, 9);
  });
  it('super-resolution scalings', () => {
    expect(M.stedResolution(600, 1.4, 0)).toBeCloseTo(600 / 2.8, 9);
    expect(M.stedResolution(600, 1.4, 99)).toBeCloseTo(600 / 28, 9);
    expect(M.localizationPrecision(100, 10000)).toBeCloseTo(1, 9);
  });
  it('detector SNR approaches the shot-noise limit √(QE·N) at high light', () => {
    for (const d of M.DETECTORS) {
      const N = 1e6;
      expect(M.snr(d, N) / Math.sqrt(d.qe * N)).toBeCloseTo(1 / d.excess, 2);
    }
    const scmos = M.DETECTORS.find((d) => d.id === 'scmos')!, emccd = M.DETECTORS.find((d) => d.id === 'emccd')!;
    expect(M.snr(emccd, 2)).toBeGreaterThan(M.snr(scmos, 2)); // EMCCD wins in the dark
    expect(M.snr(scmos, 1000)).toBeGreaterThan(M.snr(emccd, 1000)); // sCMOS wins in the light
  });
  it('miniscope design: field of view and pixel limit', () => {
    const d = M.miniscopeDesign({ sensorPx: 600, pixelUm: 6, mag: 6, na: 0.5, lambdaNm: 520 });
    expect(d.fovMm).toBeCloseTo(0.6, 9);
    expect(d.samplePx).toBeCloseTo(1, 9);
    expect(d.effective).toBeCloseTo(2, 9);
  });
  it('random helpers have the right means', () => {
    const r = M.rng(3);
    let s = 0, e = 0;
    for (let i = 0; i < 20000; i++) { s += M.poisson(r, 3); e += M.emGain(r, 2, 10); }
    expect(s / 20000).toBeCloseTo(3, 1);
    expect(e / 20000 / 20).toBeCloseTo(1, 1);
  });
});
