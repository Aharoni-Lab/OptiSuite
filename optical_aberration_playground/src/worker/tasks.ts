/**
 * Heavier engine jobs run in the worker (also callable directly, e.g. from tests).
 */
import type { OpticalConfig } from '../engine/config';
import { buildModel, samplePupil } from '../engine/wavefront';
import { complexPupil, psfMFT } from '../engine/fourier';
import { computeBundle } from '../engine/compute';
import { convolve, convolveFieldDependent, binKernel, type Img } from '../engine/imaging';
import { sampleZernikes, gramMatrix, gramSchmidt, scatter } from '../engine/basis';
import { resolutionMeasures } from '../engine/paraxial';

export interface ImageSimArgs {
  cfg: OpticalConfig;
  w: number; h: number;
  channels: Float32Array[];       // 1 (gray) or 3 (RGB)
  channelLambdas: number[];       // wavelength for each channel (µm)
  pitch: number;                  // µm per pixel in the image plane
  detector: boolean;              // integrate the PSF over the pixel area
  fieldDependent: boolean;
  grid: number;                   // G for field-dependent mode
  fieldScale: number;             // |H| at the image corners
}

function kernelFor(cfg: OpticalConfig, lambda: number, pitch: number, detector: boolean, field?: { hx: number; hy: number }, ideal = false) {
  const model = buildModel(cfg, { lambda, field: field ?? cfg.field });
  const N = Math.min(128, cfg.sampling.pupilN);
  const g = samplePupil(ideal ? { W: () => 0, A: model.A } : model, N);
  const cp = complexPupil(g, lambda);
  const res = resolutionMeasures(lambda, model.na);
  // support: diffraction core plus the geometric spread estimated from the wavefront slope
  let maxSlope = 0;
  if (!ideal) for (let i = 0; i < 25; i++) for (let j = 0; j < 25; j++) {
    const x = -1 + (2 * (j + 0.5)) / 25, y = -1 + (2 * (i + 0.5)) / 25;
    if (model.A(x, y) <= 0) continue;
    const [gx, gy] = model.grad(x, y);
    maxSlope = Math.max(maxSlope, Math.hypot(gx, gy) / model.na);
  }
  const halfUm = Math.max(8 * res.airyRadius, 1.3 * maxSlope + 3 * res.airyRadius);
  let K = Math.min(129, 2 * Math.ceil(halfUm / pitch) + 1);
  K = Math.max(K, 7);
  if (detector) {
    const ov = 3;
    const fine = psfMFT(cp, lambda, model.na, K * ov, pitch / ov);
    return { k: binKernel(fine, K * ov, ov).k, K };
  }
  const k = psfMFT(cp, lambda, model.na, K, pitch);
  let s = 0;
  for (let i = 0; i < k.length; i++) s += k[i];
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return { k, K };
}

export function imageSim(a: ImageSimArgs, progress?: (p: number) => void) {
  const ideal: Float32Array[] = [], aberr: Float32Array[] = [];
  const kernels: { K: number; k: Float64Array }[] = [];
  const C = a.channels.length;
  a.channels.forEach((ch, ci) => {
    const lam = a.channelLambdas[ci];
    const img: Img = { w: a.w, h: a.h, data: ch };
    const kI = kernelFor(a.cfg, lam, a.pitch, a.detector, undefined, true);
    ideal.push(convolve(img, kI.k, kI.K).data);
    if (a.fieldDependent) {
      const G = a.grid;
      const Kmax = { v: 0 };
      const cache = new Map<string, { k: Float64Array; K: number }>();
      const kAt = (gx: number, gy: number) => {
        const key = `${gx},${gy}`;
        if (!cache.has(key)) {
          const hx = ((gx / (G - 1)) * 2 - 1) * a.fieldScale / Math.SQRT2;
          const hy = -((gy / (G - 1)) * 2 - 1) * a.fieldScale / Math.SQRT2;
          cache.set(key, kernelFor(a.cfg, lam, a.pitch, a.detector, { hx, hy }));
        }
        return cache.get(key)!;
      };
      // common kernel size so every node uses the same padding
      for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) Kmax.v = Math.max(Kmax.v, kAt(gx, gy).K);
      const K = Kmax.v;
      const embed = (src: { k: Float64Array; K: number }) => {
        if (src.K === K) return src.k;
        const out = new Float64Array(K * K), o = (K - src.K) / 2;
        for (let y = 0; y < src.K; y++) for (let x = 0; x < src.K; x++) out[(y + o) * K + x + o] = src.k[y * src.K + x];
        return out;
      };
      const r = convolveFieldDependent(img, G, K, (gx, gy) => embed(kAt(gx, gy)), (p) => progress?.((ci + p) / C));
      aberr.push(r.data);
      const c = kAt(Math.floor(G / 2), Math.floor(G / 2));
      kernels.push({ K: c.K, k: c.k });
    } else {
      const kA = kernelFor(a.cfg, lam, a.pitch, a.detector);
      aberr.push(convolve(img, kA.k, kA.K).data);
      kernels.push({ K: kA.K, k: kA.k });
      progress?.((ci + 1) / C);
    }
  });
  return { ideal, aberr, kernels };
}

export interface SweepArgs { cfg: OpticalConfig; values: number[]; freqPerMm: number }

/** Sweep the entrance-pupil diameter with a fixed lens prescription (physical aberration mode). */
export function apertureSweep(a: SweepArgs, progress?: (p: number) => void) {
  const out = { D: [] as number[], na: [] as number[], strehl: [] as number[], fwhm: [] as number[], airy: [] as number[], ee80: [] as number[], mtf: [] as number[], mtfDL: [] as number[], spotRms: [] as number[], rmsWaves: [] as number[] };
  a.values.forEach((D, i) => {
    const cfg: OpticalConfig = structuredClone(a.cfg);
    cfg.apertureMode = 'physical';
    cfg.system.apertureKind = 'EPD';
    cfg.system.apertureValue = D;
    cfg.sampling = { ...cfg.sampling, pupilN: 64, pad: 4, psfN: 96, psfFovAiry: 10 };
    cfg.display = { ...cfg.display, mtfFreq: 0 };
    const b = computeBundle(cfg, { throughFocus: false });
    const f = a.freqPerMm / 1000; // cycles/µm
    const cut = b.mtf.cutoff;
    const nu = f / cut;
    // interpolate the mean of T and S at f
    const idx = (f / b.mtf.f[b.mtf.f.length - 1]) * (b.mtf.f.length - 1);
    const i0 = Math.floor(idx);
    const lerp = (arr: Float64Array) => (i0 >= arr.length - 1 ? 0 : arr[i0] + (idx - i0) * (arr[i0 + 1] - arr[i0]));
    out.D.push(D); out.na.push(b.na); out.strehl.push(b.metrics.strehl);
    out.fwhm.push(Math.sqrt(b.metrics.fwhmX * b.metrics.fwhmY)); out.airy.push(b.metrics.airyRadius);
    out.ee80.push(b.metrics.ee80); out.mtf.push(nu >= 1 ? 0 : 0.5 * (lerp(b.mtf.T) + lerp(b.mtf.S)));
    out.mtfDL.push(nu >= 1 ? 0 : (2 / Math.PI) * (Math.acos(nu) - nu * Math.sqrt(1 - nu * nu)));
    out.spotRms.push(b.metrics.spotRms); out.rmsWaves.push(b.metrics.rmsNoTiltWaves);
    progress?.((i + 1) / a.values.length);
  });
  return out;
}

export interface PupilAnalysisArgs { cfg: OpticalConfig; nMax: number; n: number }

/** Gram matrix of standard Zernikes over the configured pupil and a Gram–Schmidt orthonormal basis. */
export function pupilAnalysis(a: PupilAnalysisArgs) {
  const model = buildModel(a.cfg);
  const g = samplePupil({ W: () => 0, A: model.A }, a.n);
  const wgt = g.amp.map((v) => v * v);
  const b = sampleZernikes(a.n, g.coords, wgt, a.nMax);
  const G = gramMatrix(b);
  const { Q, dependent } = gramSchmidt(b);
  const modes = Q.slice(0, Math.min(Q.length, 21)).map((q) => scatter(b, q, a.n));
  return { G, K: b.modes.length, modes, dependent, amp: g.amp };
}

export interface FieldGridArgs { cfg: OpticalConfig; G: number; n: number; halfAiry: number }

/** Small PSFs on a G×G grid of field points inside the unit field circle (PSF centered on the paraxial image point). */
export function fieldPsfGrid(a: FieldGridArgs) {
  const out: { hx: number; hy: number; psf: Float64Array; strehl: number }[] = [];
  const base = buildModel(a.cfg);
  const res = resolutionMeasures(a.cfg.wavelength, base.na);
  const dx = (2 * a.halfAiry * res.airyRadius) / a.n;
  for (let gy = 0; gy < a.G; gy++) for (let gx = 0; gx < a.G; gx++) {
    const hx = a.G === 1 ? 0 : -1 + (2 * gx) / (a.G - 1), hy = a.G === 1 ? 0 : -1 + (2 * gy) / (a.G - 1);
    if (Math.hypot(hx, hy) > 1.0001) continue;
    const m = buildModel(a.cfg, { field: { hx, hy } });
    const g = samplePupil(m, 64);
    const cp = complexPupil(g, a.cfg.wavelength);
    const psf = psfMFT(cp, a.cfg.wavelength, m.na, a.n, dx);
    let pk = 0;
    for (const v of psf) pk = Math.max(pk, v);
    const ideal = (cp.sumAmp * cp.sumAmp * (m.na * (2 / 64) / a.cfg.wavelength) ** 2) / cp.energy;
    out.push({ hx, hy, psf, strehl: pk / ideal });
  }
  return { cells: out, dx, n: a.n };
}

export const WORKER_FUNCTIONS = { imageSim, apertureSweep, pupilAnalysis, fieldPsfGrid };
