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

describe('GRIN lens, sampling, brightness', () => {
  it('a quarter-pitch GRIN rod focuses a collimated beam; a half pitch inverts an image', () => {
    const g = 0.5, P = M.grinPitch(g);
    expect(M.grinRay(P / 4, 0.3, 0, g).r).toBeCloseTo(0, 9);
    expect(M.grinRay(P / 2, 0.3, 0, g).r).toBeCloseTo(-0.3, 9);
    expect(M.grinRay(P, 0.3, 0.02, g).r).toBeCloseTo(0.3, 9);
    expect(M.grinIndex(0, 1.6, g)).toBe(1.6);
    expect(M.grinNA(1.6, g, 0.5)).toBeGreaterThan(0.3);
  });
  it('collection ≈ NA²/4n² at small NA; brightness = NA⁴/M²', () => {
    expect(M.collectionSmallAngle(0.1) / M.collectionFraction(0.1, 1)).toBeCloseTo(1, 2);
    expect(M.collectionSmallAngle(1.3, 1.518) / M.collectionFraction(1.3, 1.518)).toBeLessThan(0.9);
    const b = M.brightnessBudget(1.4, 60);
    expect(b.total).toBeCloseTo(M.epiBrightness(1.4, 60), 12);
    expect(b.excitation * b.collection * b.spread).toBeCloseTo(b.total, 12);
  });
  it('pixels finer than Nyquist keep two resolved points resolved; coarse pixels lose them', () => {
    const sigma = M.psfSigma(520, 1.4), d = 300;
    const f = (x: number) => M.twoPointImage(x, d, sigma);
    expect(M.showsDip(M.samplePixels(f, -800, 800, 90, 0.3).map((p) => p.v))).toBe(true);
    expect(M.showsDip(M.samplePixels(f, -800, 800, 300, 0).map((p) => p.v))).toBe(false);
    expect(M.aliasFrequency(0.8)).toBeCloseTo(0.2, 9);
    expect(M.aliasFrequency(0.3)).toBeCloseTo(0.3, 9);
  });
});

describe('label-free contrast of a phase object', async () => {
  const C = await import('../src/learn/micro/contrast');
  it('brightfield barely shows a weak phase object; phase contrast, darkfield and DIC do', () => {
    const o = { phaseMax: 0.4, cutoff: 40 };
    const bf = C.imageContrast(C.contrastImage({ ...o, mode: 'brightfield' })).rms;
    const zc = C.imageContrast(C.contrastImage({ ...o, mode: 'zernike' })).rms;
    const dic = C.imageContrast(C.contrastImage({ ...o, mode: 'dic' })).rms;
    expect(zc).toBeGreaterThan(3 * bf);
    expect(dic).toBeGreaterThan(3 * bf);
    const df = C.contrastImage({ ...o, mode: 'darkfield' });
    expect(df[0]).toBeLessThan(1e-3); // empty background is dark
    expect(Math.max(...df)).toBeGreaterThan(1e-3);
  });
});

describe('deconvolution, adaptive optics, Köhler illumination', async () => {
  const R = await import('../src/learn/micro/restore');
  it('Richardson–Lucy and a regularized Wiener filter beat the raw image; the naive inverse amplifies noise', () => {
    const truth = R.deconScene(), otf = R.gaussianOTF(2.2);
    const img = R.acquire(truth, otf, 200);
    const raw = R.restorationError(img, truth);
    const rl = R.restorationError(R.richardsonLucy(img, otf, 30), truth);
    const wi = R.restorationError(R.wiener(img, otf, 0.02), truth);
    const naive = R.restorationError(R.wiener(img, otf, 0), truth);
    expect(rl).toBeLessThan(raw);
    expect(wi).toBeLessThan(raw);
    expect(naive).toBeGreaterThan(raw);
  });
  it('a perfect pupil has Strehl 1; the sample aberration lowers it; correction restores it', () => {
    expect(R.aoPSF([0, 0, 0, 0]).strehl).toBeCloseTo(1, 6);
    const ab = R.sampleAberration(200);
    const s0 = R.aoPSF(ab).strehl;
    expect(s0).toBeLessThan(0.5);
    expect(R.aoPSF(ab.map((a) => a - a)).strehl).toBeCloseTo(1, 6);
    let dm = [0, 0, 0, 0];
    for (let k = 0; k < 3; k++) dm = R.sensorlessPass(ab, dm).dm;
    expect(R.aoPSF(ab.map((a, i) => a + dm[i])).strehl).toBeGreaterThan(0.9);
    // Maréchal: S ≈ exp(−(2πσ)²) for small RMS σ (orthonormal modes → σ² = Σc²)
    const small = [0.03, 0, 0, 0.03], sig = Math.hypot(...small);
    expect(R.aoPSF(small).strehl).toBeCloseTo(Math.exp(-((2 * Math.PI * sig) ** 2)), 1);
  });
  it('Shack–Hartmann spots do not move for a flat wavefront', () => {
    for (const s of R.shackHartmann([0, 0, 0, 0])) { expect(s.sx).toBeCloseTo(0, 9); expect(s.sy).toBeCloseTo(0, 9); }
    expect(R.shackHartmann([0.2, 0, 0, 0]).some((s) => Math.abs(s.sx) > 0.1)).toBe(true);
  });
  it('a wider condenser aperture resolves finer bars but lowers phase contrast', () => {
    const dx = 0.05, mod = (img: Float64Array, a: number, b: number) => {
      const s = img.slice(Math.round(a / dx + R.KN / 2), Math.round(b / dx + R.KN / 2));
      return (Math.max(...s) - Math.min(...s)) / (Math.max(...s) + Math.min(...s));
    };
    const narrow = R.kohlerImage(0.5, 0.05, 0.55, dx, 15, 1.5).image, wide = R.kohlerImage(0.5, 0.9, 0.55, dx, 15, 1.5).image;
    const narrowFocus = R.kohlerImage(0.5, 0.05, 0.55, dx).image, wideFocus = R.kohlerImage(0.5, 0.9, 0.55, dx).image;
    // 0.8 µm bars: coherent cutoff period λ/NA = 1.1 µm (not resolved), incoherent-like limit λ/(NA(1+σ)) ≈ 0.58 µm
    expect(mod(wideFocus, -6.6, -5)).toBeGreaterThan(mod(narrowFocus, -6.6, -5) + 0.1);
    expect(mod(narrow, 4.5, 9.5)).toBeGreaterThan(2 * mod(wide, 4.5, 9.5)); // slightly defocused transparent cell
    expect(R.illuminationProfile('kohler', 0.3, 3)).toBe(1);
  });
});

describe('confocal pinhole and light sheet', () => {
  it('a small pinhole narrows the lateral PSF by up to about √2 but loses most of the light', async () => {
    const C = await import('../src/learn/micro/confocal');
    const wf = C.lateralFWHM(Infinity);
    expect(C.lateralFWHM(0.1) / wf).toBeGreaterThan(0.68);
    expect(C.lateralFWHM(0.1) / wf).toBeLessThan(0.78);
    expect(C.lateralFWHM(1) / wf).toBeGreaterThan(0.9);
    expect(C.inFocusSignal(0.25)).toBeLessThan(0.15);
    expect(C.inFocusSignal(1)).toBeGreaterThan(0.5);
    expect(C.inFocusSignal(3)).toBeGreaterThan(C.inFocusSignal(1));
  });
  it('the pinhole gives optical sectioning; widefield does not', async () => {
    const C = await import('../src/learn/micro/confocal');
    expect(C.layerSignal(C.defocusWaves(2), 1e3)).toBeCloseTo(1, 3);
    expect(C.layerSignal(C.defocusWaves(2), 1)).toBeLessThan(0.2 * C.layerSignal(0, 1));
    expect(C.sectionFWHM(1)).toBeLessThan(C.sectionFWHM(2.5));
    expect(C.sectionFWHM(0.25)).toBeGreaterThan(0.5);
  });
  it('light-sheet field of view grows as the square of the waist', async () => {
    const L = await import('../src/learn/micro/lightsheet');
    expect(L.rayleighRange(2) / L.rayleighRange(1)).toBeCloseTo(4, 6);
    expect(L.sheetFWHM(L.rayleighRange(3), 3) / L.sheetFWHM(0, 3)).toBeCloseTo(Math.SQRT2, 6);
    expect(L.besselJ0(2.4048)).toBeCloseTo(0, 3);
    expect(L.besselJ0(10)).toBeCloseTo(-0.2459, 3);
  });
  it('a thin sheet puts most light in focus at its waist; epi does not; Bessel side lobes spread it', async () => {
    const L = await import('../src/learn/micro/lightsheet');
    const thin = (x: number, z: number) => L.gaussianSheet(x, z, 1);
    expect(L.inFocusFraction(thin, 0)).toBeGreaterThan(0.8);
    expect(L.inFocusFraction(thin, 90)).toBeLessThan(0.3);
    expect(L.inFocusFraction(() => 1, 0)).toBeLessThan(0.06);
    const zs = Array.from({ length: 401 }, (_, i) => -20 + i * 0.1);
    expect(L.energyWithin(zs, L.besselSheetProfile(zs), 1)).toBeLessThan(0.3);
  });
});

describe('lattice light sheets', () => {
  const load = () => import('../src/learn/micro/lattice');
  it('a Gaussian sheet from the pupil has the textbook length for its thickness', async () => {
    const L = await load();
    for (const na of [0.1, 0.2, 0.3]) { const s = L.sheetStats(L.sheetPupil({ kind: 'gaussian', na, ring: 0 }), 'gaussian'); expect(s.length / L.gaussianLength(s.thickness)).toBeCloseTo(1, 1); expect(s.side).toBe(0); }
    const x = L.sheetStats(L.sheetPupil({ kind: 'gaussian', na: 0.4, ring: 0 }), 'gaussian'); expect(Number.isFinite(x.inFocus)).toBe(true);
  });
  it('two equally tilted waves give stripes that do not change along the beam', async () => {
    const L = await load(), P = L.twoBeams(0.4), half = 0.488 / (4 * 0.4);
    expect(L.frozen(P, 500, 0, 0)).toBeCloseTo(L.frozen(P, 0, 0, 0), 9); expect(L.frozen(P, 80, 0, half)).toBeCloseTo(0, 9);
  });
  it('a hexagonal lattice is several times longer than a Gaussian sheet of the same thickness, a square one is not', async () => {
    const L = await load();
    for (const [na, ring] of [[0.5, 0.05], [0.6, 0.06], [0.4, 0.05]]) {
      const hex = L.sheetStats(L.sheetPupil({ kind: 'hex', na, ring }), 'hex'), sq = L.sheetStats(L.sheetPupil({ kind: 'square', na, ring }), 'square');
      expect(hex.length / L.gaussianLength(hex.thickness)).toBeGreaterThan(3);
      expect(Math.abs(sq.length / L.gaussianLength(sq.thickness) - 1)).toBeLessThan(0.1); // Chang et al. 2020
      expect(hex.side).toBeGreaterThan(3 * sq.side); expect(sq.inFocus).toBeGreaterThan(hex.inFocus);
    }
  });
  it('a thinner ring lengthens the sheet, as λ over the spread of kx; a lattice is far gentler than one swept beam', async () => {
    const L = await load();
    const len = (ring: number) => L.sheetStats(L.sheetPupil({ kind: 'hex', na: 0.55, ring }), 'hex').length;
    expect(len(0.03)).toBeGreaterThan(1.7 * len(0.06));
    const kx = (q: number) => Math.sqrt(1.333 ** 2 - q * q); expect(len(0.06) / (0.488 / (kx(0.49) - kx(0.55)))).toBeGreaterThan(0.8);
    const peak = (kind: 'hex' | 'bessel') => L.sheetStats(L.sheetPupil({ kind, na: 0.55, ring: 0.06 }), kind).peak;
    expect(peak('bessel')).toBeGreaterThan(20 * peak('hex'));
  });
  it('sweeping a frozen lattice over one period gives the shaken sheet', async () => {
    const L = await load(), P = L.sheetPupil({ kind: 'hex', na: 0.55, ring: 0.06 });
    const period = 0.488 / (0.52 * Math.cos(Math.PI / 6)), n = 64;
    for (const z of [0, 0.3, 0.55]) { let s = 0; for (let i = 0; i < n; i++) s += L.frozen(P, 4, (2 * period * i) / n, z) / n; expect(s / L.swept(P, 4, z)).toBeCloseTo(1, 6); }
  });
});
