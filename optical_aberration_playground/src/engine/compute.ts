/**
 * One-shot computation of everything the synchronized workspace displays for a configuration.
 * Pure function: config in, typed arrays out (transferable from the worker).
 */
import type { OpticalConfig } from './config';
import { buildModel, samplePupil, wavefrontStats, defocusOPD } from './wavefront';
import { complexPupil, psfFFT, psfMFT, refinePeak, otfFromPsf, mtfDiffractionLimited, axialSection, sampleCentered } from './fourier';
import { fwhm, encircledEnergy, radiusAtFraction, lineProfile, marechal, centroid } from './metrics';
import { projectZernike } from './quadrature';
import { sampleZernikes, fitBasis, gather } from './basis';
import { resolutionMeasures, type SystemSolution } from './paraxial';
import { binKernel } from './imaging';

export const ZFIT_NMAX = 8;

export interface Bundle {
  lambda: number; na: number; nImage: number; sys: SystemSolution;
  pupilN: number; amp: Float64Array; opd: Float64Array;
  stats: { rms: number; pv: number; rmsNoTilt: number; pvNoTilt: number; rmsWaves: number };
  zfit: { coeffs: Float64Array; nMax: number; residual: number; method: 'exact-quadrature' | 'least-squares' };
  psf: { n: number; dx: number; data: Float64Array; ideal: Float64Array; peakIdeal: number };
  profiles: { s: Float64Array; x: Float64Array; y: Float64Array; xIdeal: Float64Array };
  mtf: { n: number; df: number; map: Float64Array; f: Float64Array; T: Float64Array; S: Float64Array; ideal: Float64Array; dlAnalytic: Float64Array; cutoff: number; angleT: number };
  ee: { r: Float64Array; ee: Float64Array; eeIdeal: Float64Array };
  spot: { pts: Float32Array; rms: number; cx: number; cy: number };
  focus: { zs: Float64Array; sliceN: number; sliceDx: number; slices: Float64Array; xz: Float64Array; xzN: number; xzZ: Float64Array; xzDx: number; peakVsZ: Float64Array };
  detector: { n: number; pitch: number; data: Float64Array } | null;
  metrics: Record<string, number>;
  warnings: string[];
  timeMs: number;
  /** JSON of the configuration this bundle was computed for (lets consumers pair results with inputs). */
  cfgKey: string;
}

function wavelengthsOf(cfg: OpticalConfig) {
  if (!cfg.polychromatic) return [{ lambda: cfg.wavelength, weight: 1 }];
  const tot = cfg.wavelengths.reduce((a, b) => a + b.weight, 0) || 1;
  return cfg.wavelengths.map((w) => ({ lambda: w.lambda, weight: w.weight / tot }));
}

export function computeBundle(cfg: OpticalConfig, opts: { throughFocus?: boolean } = {}): Bundle {
  const t0 = performance.now();
  const warnings: string[] = [];
  const base = buildModel(cfg);
  const { na, nImage, system: sys } = base;
  warnings.push(...sys.warnings);
  const lambda0 = cfg.wavelength;
  const N = cfg.sampling.pupilN, pad = cfg.sampling.pad;
  const grid = samplePupil(base, N);
  const st = wavefrontStats(grid, false), stNT = wavefrontStats(grid, true);
  const res = resolutionMeasures(lambda0, na, nImage);

  // ---- Zernike decomposition of the wavefront over the (reference) circular pupil
  const circularUniform = cfg.pupil.shape === 'circular' && cfg.pupil.illumination === 'uniform';
  let zfit: Bundle['zfit'];
  if (circularUniform) {
    const coeffs = projectZernike((r, t) => base.W(r * Math.cos(t), r * Math.sin(t)), ZFIT_NMAX, 'normalized');
    zfit = { coeffs, nMax: ZFIT_NMAX, residual: 0, method: 'exact-quadrature' };
  } else {
    const g64 = samplePupil(base, 64);
    const wgt = g64.amp.map((a) => a * a);
    const b = sampleZernikes(64, g64.coords, wgt, ZFIT_NMAX);
    const fit = fitBasis(b, gather(b, g64.opd));
    zfit = { coeffs: fit.coeffs, nMax: ZFIT_NMAX, residual: fit.residualRms, method: 'least-squares' };
  }

  // ---- PSF / OTF per wavelength
  const fovHalf = cfg.sampling.psfFovAiry * res.airyRadius;
  const psfN = cfg.sampling.psfN;
  const dxz = (2 * fovHalf) / psfN;
  const zoom = new Float64Array(psfN * psfN), zoomIdeal = new Float64Array(psfN * psfN);
  const nCut = 121;
  const fMaxPlot = (2 * na) / Math.min(...wavelengthsOf(cfg).map((w) => w.lambda));
  const angleT = cfg.field.hx || cfg.field.hy ? Math.atan2(cfg.field.hy, cfg.field.hx) : Math.PI / 2;
  const otfT = { re: new Float64Array(nCut), im: new Float64Array(nCut) };
  const otfS = { re: new Float64Array(nCut), im: new Float64Array(nCut) };
  const otfI = new Float64Array(nCut);
  const fAxis = new Float64Array(nCut);
  for (let i = 0; i < nCut; i++) fAxis[i] = (fMaxPlot * i) / (nCut - 1);
  const eeR = 8 * res.airyRadius;
  const eeAcc = new Float64Array(120), eeIdealAcc = new Float64Array(120);
  let eeRadii = new Float64Array(120);
  let peakPoly = 0, peakIdealPoly = 0, peakX = 0, peakY = 0;
  let mtfMap: Float64Array | null = null, mtfMapN = 0, mtfDf = 0;

  const wls = wavelengthsOf(cfg);
  for (const { lambda, weight } of wls) {
    const model = lambda === cfg.wavelength ? base : buildModel(cfg, { lambda });
    const g = lambda === cfg.wavelength ? grid : samplePupil(model, N);
    const cp = complexPupil(g, lambda);
    const idealGrid = { ...g, opd: g.opd.map((v) => (isNaN(v) ? NaN : 0)) };
    const cpI = complexPupil(idealGrid, lambda);
    const big = psfFFT(cp, lambda, na, pad);
    const bigI = psfFFT(cpI, lambda, na, pad);
    const pk = refinePeak(cp, big, lambda, na);
    peakPoly += weight * pk.peak;
    peakIdealPoly += weight * big.peakIdeal;
    if (wls.length === 1) { peakX = pk.x; peakY = pk.y; }
    const z = psfMFT(cp, lambda, na, psfN, dxz);
    const zI = psfMFT(cpI, lambda, na, psfN, dxz);
    for (let i = 0; i < z.length; i++) { zoom[i] += weight * z[i]; zoomIdeal[i] += weight * zI[i]; }
    // OTF
    const otf = otfFromPsf(big, lambda, na);
    const otfIdeal = otfFromPsf(bigI, lambda, na);
    for (let i = 0; i < nCut; i++) {
      const f = fAxis[i];
      const uT = (f * Math.cos(angleT)) / otf.df, vT = (f * Math.sin(angleT)) / otf.df;
      const uS = (f * Math.cos(angleT + Math.PI / 2)) / otf.df, vS = (f * Math.sin(angleT + Math.PI / 2)) / otf.df;
      otfT.re[i] += weight * sampleCentered(otf.otfRe, otf.m, uT, vT);
      otfT.im[i] += weight * sampleCentered(otf.otfIm, otf.m, uT, vT);
      otfS.re[i] += weight * sampleCentered(otf.otfRe, otf.m, uS, vS);
      otfS.im[i] += weight * sampleCentered(otf.otfIm, otf.m, uS, vS);
      otfI[i] += weight * sampleCentered(otfIdeal.mtf, otfIdeal.m, uT, vT);
    }
    if (lambda === wls[0].lambda) {
      // 2D MTF map cropped to ± cutoff
      const half = Math.ceil(otf.cutoff / otf.df) + 2;
      mtfMapN = 2 * half + 1; mtfDf = otf.df;
      mtfMap = new Float64Array(mtfMapN * mtfMapN);
      for (let i = 0; i < mtfMapN; i++) for (let j = 0; j < mtfMapN; j++) {
        mtfMap[i * mtfMapN + j] = otf.mtf[(i - half + otf.m / 2) * otf.m + (j - half + otf.m / 2)];
      }
    }
    // Encircled energy about the centroid
    const c = centroid(big.psf, big.m, big.dx);
    const e = encircledEnergy(big.psf, big.m, big.dx, c.x, c.y, eeR);
    const eI = encircledEnergy(bigI.psf, bigI.m, bigI.dx, 0, 0, eeR);
    eeRadii = e.r;
    for (let i = 0; i < 120; i++) { eeAcc[i] += weight * e.ee[i]; eeIdealAcc[i] += weight * eI.ee[i]; }
  }
  if (wls.length > 1) {
    let b = 0, bi = 0;
    for (let i = 0; i < zoom.length; i++) if (zoom[i] > b) { b = zoom[i]; bi = i; }
    peakX = ((bi % psfN) - (psfN - 1) / 2) * dxz; peakY = (Math.floor(bi / psfN) - (psfN - 1) / 2) * dxz;
    peakPoly = b;
  }
  const strehl = peakPoly / peakIdealPoly;
  const T = new Float64Array(nCut), S = new Float64Array(nCut), dl = new Float64Array(nCut);
  for (let i = 0; i < nCut; i++) {
    T[i] = Math.hypot(otfT.re[i], otfT.im[i]);
    S[i] = Math.hypot(otfS.re[i], otfS.im[i]);
    dl[i] = mtfDiffractionLimited(fAxis[i] / ((2 * na) / lambda0));
  }

  // ---- Profiles through the peak of the zoomed PSF
  const nProf = 161, ds = (2 * fovHalf) / (nProf - 1);
  const zoomCenterShift = 0; // MFT grid is centered on 0
  const px = lineProfile(zoom, psfN, dxz, peakX + zoomCenterShift, peakY, 0, nProf, ds);
  const py = lineProfile(zoom, psfN, dxz, peakX, peakY, Math.PI / 2, nProf, ds);
  const pI = lineProfile(zoomIdeal, psfN, dxz, 0, 0, 0, nProf, ds);
  const fwhmX = fwhm(px.v, ds), fwhmY = fwhm(py.v, ds);

  // ---- Geometric spot diagram from the wavefront gradient
  const pts: number[] = [];
  const ns = 41;
  let sx = 0, sy = 0, cnt = 0;
  for (let i = 0; i < ns; i++) for (let j = 0; j < ns; j++) {
    const x = -1 + (2 * (j + 0.5)) / ns, y = -1 + (2 * (i + 0.5)) / ns;
    if (base.A(x, y) <= 0) continue;
    const [gx, gy] = base.grad(x, y);
    const ex = -gx / na, ey = -gy / na;
    pts.push(ex, ey); sx += ex; sy += ey; cnt++;
  }
  const scx = cnt ? sx / cnt : 0, scy = cnt ? sy / cnt : 0;
  let sr = 0;
  for (let k = 0; k < pts.length; k += 2) sr += (pts[k] - scx) ** 2 + (pts[k + 1] - scy) ** 2;
  const spotRms = cnt ? Math.sqrt(sr / cnt) : 0;

  // ---- Through focus
  const dof = res.dofRayleigh;
  const zs = new Float64Array(9);
  for (let i = 0; i < 9; i++) zs[i] = cfg.focusShift + ((i - 4) / 4) * 2 * dof;
  const sliceN = 56, sliceDx = (2 * 4 * res.airyRadius) / sliceN;
  const slices = new Float64Array(9 * sliceN * sliceN);
  const xzN = 72, xzNx = 96;
  const xzZ = new Float64Array(xzN);
  for (let i = 0; i < xzN; i++) xzZ[i] = cfg.focusShift + (-1 + (2 * i) / (xzN - 1)) * 3 * dof;
  const xzDx = (2 * 5 * res.airyRadius) / xzNx;
  let xz = new Float64Array(0);
  const peakVsZ = new Float64Array(xzN);
  if (opts.throughFocus !== false) {
    const paraxial = cfg.model === 'scalar-paraxial';
    const opdAt = (z: number) => {
      const o = new Float64Array(N * N);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const k = i * N + j;
        if (!(grid.amp[k] > 0)) continue;
        const r2 = grid.coords[i] ** 2 + grid.coords[j] ** 2;
        o[k] = grid.opd[k] + defocusOPD(z - cfg.focusShift, r2, na, nImage, paraxial);
      }
      return o;
    };
    // Use a coarser pupil for slices to keep this interactive
    zs.forEach((z, zi) => {
      const g = { ...grid, opd: opdAt(z) };
      const cp = complexPupil(g, lambda0);
      const sl = psfMFT(cp, lambda0, na, sliceN, sliceDx, peakX, peakY);
      slices.set(sl, zi * sliceN * sliceN);
    });
    xz = axialSection(grid.amp, N, grid.coords, opdAt, lambda0, na, Array.from(xzZ), xzNx, xzDx) as Float64Array<ArrayBuffer>;
    for (let i = 0; i < xzN; i++) {
      let m = 0;
      for (let j = 0; j < xzNx; j++) m = Math.max(m, xz[i * xzNx + j]);
      peakVsZ[i] = m;
    }
  }

  // ---- Detector sampling
  let detector: Bundle['detector'] = null;
  if (cfg.detector.enabled) {
    const p = cfg.detector.pixelPitch;
    const ov = 5;
    const nPix = Math.max(5, Math.min(41, Math.ceil((2 * fovHalf) / p) | 1));
    const cpD = complexPupil(grid, lambda0);
    const fine = psfMFT(cpD, lambda0, na, nPix * ov, p / ov);
    const { k } = binKernel(fine, nPix * ov, ov);
    detector = { n: nPix, pitch: p, data: k };
  }

  const ee50 = radiusAtFraction({ r: eeRadii, ee: eeAcc }, 0.5);
  const ee80 = radiusAtFraction({ r: eeRadii, ee: eeAcc }, 0.8);
  const fSel = cfg.display.mtfFreq * ((2 * na) / lambda0);
  const interp = (arr: Float64Array, f: number) => {
    const t = (f / fMaxPlot) * (nCut - 1);
    const i0 = Math.floor(t);
    if (i0 >= nCut - 1) return arr[nCut - 1];
    return arr[i0] + (t - i0) * (arr[i0 + 1] - arr[i0]);
  };
  const rmsW = stNT.rms / lambda0;
  const metrics: Record<string, number> = {
    strehl, marechal: marechal(st.rms / lambda0), marechalNoTilt: marechal(rmsW),
    rmsUm: st.rms, pvUm: st.pv, rmsNoTiltUm: stNT.rms, pvNoTiltUm: stNT.pv,
    rmsWaves: st.rms / lambda0, pvWaves: st.pv / lambda0, rmsNoTiltWaves: rmsW,
    fwhmX, fwhmY, fwhmAiry: res.fwhmAiry, airyRadius: res.airyRadius, sparrow: res.sparrow, abbe: res.abbe,
    ee50, ee80, cutoff: res.cutoff, dof, peakX, peakY,
    spotRms, spotCx: scx, spotCy: scy, na, fNumber: sys.fNumber, workingFNumber: sys.workingFNumber,
    mtfFreq: fSel, mtfT: interp(T, fSel), mtfS: interp(S, fSel), mtfDL: mtfDiffractionLimited(cfg.display.mtfFreq),
    imageHeightUm: sys.imageHeight * 1000 * Math.hypot(cfg.field.hx, cfg.field.hy),
  };
  if (cfg.sampling.pad < 2) warnings.push('Padding < 2 aliases the OTF (PSF undersampled).');
  if (st.pv / lambda0 > (N / 8)) warnings.push('Wavefront slope may be under-sampled: increase pupil sampling.');
  // under-sampling check: max phase step between neighboring samples
  let maxStep = 0;
  for (let i = 0; i < N; i++) for (let j = 1; j < N; j++) {
    const a = grid.opd[i * N + j], b = grid.opd[i * N + j - 1];
    if (!isNaN(a) && !isNaN(b)) maxStep = Math.max(maxStep, Math.abs(a - b) / lambda0);
  }
  metrics.maxPhaseStepWaves = maxStep;
  if (maxStep > 0.5) warnings.push(`Pupil phase aliasing: ${maxStep.toFixed(2)} waves between neighboring samples (needs < 0.5). Increase pupil sampling or reduce aberration.`);
  if (Math.hypot(peakX, peakY) > fovHalf * 0.8) warnings.push('PSF peak near the edge of the zoom window: increase the PSF field of view.');
  return {
    lambda: lambda0, na, nImage, sys, pupilN: N, amp: grid.amp, opd: grid.opd,
    stats: { rms: st.rms, pv: st.pv, rmsNoTilt: stNT.rms, pvNoTilt: stNT.pv, rmsWaves: st.rms / lambda0 },
    zfit,
    psf: { n: psfN, dx: dxz, data: zoom, ideal: zoomIdeal, peakIdeal: peakIdealPoly },
    profiles: { s: px.s, x: px.v, y: py.v, xIdeal: pI.v },
    mtf: { n: mtfMapN, df: mtfDf, map: mtfMap ?? new Float64Array(0), f: fAxis, T, S, ideal: otfI, dlAnalytic: dl, cutoff: (2 * na) / lambda0, angleT },
    ee: { r: eeRadii, ee: eeAcc, eeIdeal: eeIdealAcc },
    spot: { pts: Float32Array.from(pts), rms: spotRms, cx: scx, cy: scy },
    focus: { zs, sliceN, sliceDx, slices, xz, xzN, xzZ, xzDx, peakVsZ },
    detector, metrics, warnings, timeMs: performance.now() - t0, cfgKey: JSON.stringify(cfg),
  };
}

/** Typed arrays in a bundle, for transfer from the worker. */
export function transferables(b: Bundle): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  const walk = (o: any) => {
    if (!o || typeof o !== 'object') return;
    if (ArrayBuffer.isView(o)) { out.push(o.buffer as ArrayBuffer); return; }
    for (const k of Object.keys(o)) walk(o[k]);
  };
  walk(b);
  return [...new Set(out)];
}
