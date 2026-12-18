/**
 * Image sensors: pixel size versus optical resolution (pixels per spot), the sampling theorem and
 * aliasing, noise and SNR, dynamic range and bit depth.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Kind, Segmented, Slider, Toggle } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { mtfDiffractionLimited } from '../engine/fourier';
import { fmt } from '../viz/format';

/* ------------------------------------------------------------------ pure helpers (tested) */

/** Pixel-aperture MTF |sinc(p ν)| for a square pixel of pitch p (100% fill factor). */
export const pixelMtf = (p: number, nu: number) => (nu === 0 ? 1 : Math.abs(Math.sin(Math.PI * p * nu) / (Math.PI * p * nu)));
/** Apparent frequency after sampling at fs (folded into [0, fs/2]). */
export const aliasOf = (nu: number, fs: number) => { const r = ((nu % fs) + fs) % fs; return Math.min(r, fs - r); };
/** SNR of a pixel: signal QE·N over √(shot + dark + read²). */
export const pixelSnr = (photons: number, qe: number, readE: number, darkE = 0) => { const s = qe * photons; return s / Math.sqrt(s + darkE + readE * readE); };
/** Dynamic range: full well over the read-noise floor, as a ratio, stops and dB. */
export const dynamicRange = (fullWell: number, readE: number) => { const r = fullWell / readE; return { ratio: r, stops: Math.log2(r), dB: 20 * Math.log10(r) }; };

/* ------------------------------------------------------------------ typical sensors */

export const SENSORS = [
  { name: 'Smartphone (small pixel)', pixel: 0.8, qe: 0.75, fw: 4500, read: 1.5 },
  { name: 'Machine-vision CMOS', pixel: 3.45, qe: 0.7, fw: 10500, read: 2.5 },
  { name: 'Full-frame camera CMOS', pixel: 5.9, qe: 0.6, fw: 50000, read: 3 },
  { name: 'Scientific CMOS (sCMOS)', pixel: 6.5, qe: 0.82, fw: 30000, read: 1.5 },
  { name: 'Back-illuminated sCMOS', pixel: 11, qe: 0.95, fw: 80000, read: 1.6 },
  { name: 'EMCCD (with EM gain)', pixel: 13, qe: 0.95, fw: 180000, read: 0.1 },
  { name: 'Photon-number-resolving qCMOS', pixel: 4.6, qe: 0.85, fw: 7000, read: 0.3 },
];

export function SensorTable() {
  return (
    <div className="table-scroll">
      <table className="calc-table">
        <thead><tr><th>Sensor</th><th>Pixel</th><th>Peak QE</th><th>Full well</th><th>Read noise</th><th>Dynamic range</th><th>Full well per µm²</th></tr></thead>
        <tbody>{SENSORS.map((s) => { const d = dynamicRange(s.fw, s.read); return (
          <tr key={s.name}><td>{s.name}</td><td>{s.pixel} µm</td><td>{Math.round(s.qe * 100)}%</td><td>{s.fw.toLocaleString('en-US')} e⁻</td><td>{s.read} e⁻</td><td>{fmt(d.stops, 3)} stops ({fmt(d.dB, 3)} dB)</td><td>{fmt(s.fw / (s.pixel * s.pixel), 3)} e⁻</td></tr>); })}</tbody>
      </table>
      <p className="note">Representative values for each class (individual models differ). The EMCCD's sub-electron read noise is effective noise after electron multiplication, which also adds an excess-noise factor of √2 to the shot noise. <Kind k="measured" /></p>
    </div>
  );
}

/* ------------------------------------------------------------------ pixels per spot */

function useTargetCanvas(ref: RefObject<HTMLCanvasElement | null>, sigmaFrac: number, pixFrac: number, deps: unknown[]) {
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const N = 220; cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    // Siemens star: 36 spokes; field = 1 unit; optical blur σ and pixel pitch as fractions of the field
    const star = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x - N / 2 + 0.5, dy = y - N / 2 + 0.5;
      star[y * N + x] = Math.hypot(dx, dy) > N * 0.48 ? 0.5 : Math.cos(18 * Math.atan2(dy, dx)) > 0 ? 1 : 0;
    }
    const s = sigmaFrac * N, K = Math.ceil(3 * s), ker = Array.from({ length: 2 * K + 1 }, (_, i) => Math.exp(-((i - K) ** 2) / (2 * s * s)));
    const kSum = ker.reduce((a, b) => a + b, 0);
    const tmp = new Float32Array(N * N), opt = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0; for (let k = -K; k <= K; k++) a += ker[k + K] * star[y * N + Math.min(N - 1, Math.max(0, x + k))]; tmp[y * N + x] = a / kSum; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0; for (let k = -K; k <= K; k++) a += ker[k + K] * tmp[Math.min(N - 1, Math.max(0, y + k)) * N + x]; opt[y * N + x] = a / kSum; }
    // pixel integration: average over square pixels of pitch P (in canvas pixels)
    const P = Math.max(1, pixFrac * N), img = ctx.createImageData(N, N);
    const nP = Math.ceil(N / P);
    for (let j = 0; j < nP; j++) for (let i = 0; i < nP; i++) {
      const x0 = Math.floor(i * P), x1 = Math.min(N, Math.floor((i + 1) * P)), y0 = Math.floor(j * P), y1 = Math.min(N, Math.floor((j + 1) * P));
      let a = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { a += opt[y * N + x]; n++; }
      const v = n ? Math.round(255 * a / n) : 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const q = (y * N + x) * 4; img.data[q] = img.data[q + 1] = img.data[q + 2] = v; img.data[q + 3] = 255; }
    }
    ctx.putImageData(img, 0, 0);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

export function SamplingLab() {
  const [sys, setSys] = useState<'micro' | 'camera'>('micro');
  const [na, setNa] = useState(0.75);
  const [M, setM] = useState(40);
  const [N, setN] = useState(4);
  const [pix, setPix] = useState(6.5);
  const lam = sys === 'micro' ? 0.52 : 0.55;
  const Nw = sys === 'micro' ? M / (2 * na) : N;
  const cutoff = 1 / (lam * Nw); // cycles/µm at the sensor
  const airyR = 1.22 * lam * Nw; // µm at the sensor
  const nyqPix = 1 / (2 * cutoff);
  const ppr = airyR / pix;
  const nyqFreq = 1 / (2 * pix);
  const nus = useMemo(() => Array.from({ length: 200 }, (_, i) => (i / 199) * Math.max(cutoff, 1 / pix) * 1.05), [cutoff, pix]);
  const ref = useRef<HTMLCanvasElement>(null);
  // the star spans 40 Airy radii; Gaussian σ ≈ 0.42·λNw ≈ 0.34·Airy radius
  const field = 40 * airyR;
  useTargetCanvas(ref, (0.34 * airyR) / field, pix / field, [airyR, pix]);
  const status = pix <= nyqPix * 1.02 ? { t: `sampled at or above Nyquist (${fmt(nyqPix / pix, 3)}× finer than needed)`, c: 'good' } : { t: `undersampled by ${fmt(pix / nyqPix, 3)}×: detail between ${fmt(nyqFreq * 1000, 3)} and ${fmt(cutoff * 1000, 3)} cycles/mm aliases`, c: 'bad' };
  return (
    <div className="demo">
      <div className="row tight"><Segmented value={sys} onChange={setSys} options={[{ value: 'micro', label: 'microscope objective + camera' }, { value: 'camera', label: 'camera lens + sensor' }]} /></div>
      <div className="cols cols-3">
        {sys === 'micro' ? <>
          <Slider label="Objective NA" value={na} min={0.1} max={1.45} step={0.01} onChange={setNa} />
          <Slider label="Magnification" value={M} min={4} max={100} log unit="×" onChange={setM} />
        </> : <Slider label="f-number" value={N} min={1.4} max={22} log onChange={setN} />}
        <Slider label="Camera pixel size" value={pix} min={0.8} max={16} log unit="µm" onChange={setPix} />
      </div>
      <div className="cols cols-12">
        <div className="sl-canvas"><canvas ref={ref} aria-label="A Siemens star imaged through the optics and recorded by the pixels" /><div className="small muted">Siemens star 40 Airy radii across, blurred by the optics, then averaged over each pixel.</div></div>
        <div>
          <LinePlot height={200} xLabel="spatial frequency at the sensor (cycles/mm)" yLabel="contrast (MTF)" yRange={[0, 1.02]} series={[
            { x: nus.map((v) => v * 1000), y: nus.map((v) => mtfDiffractionLimited(v / cutoff)), label: 'optics (diffraction limit)', color: '#2f6fdb' },
            { x: nus.map((v) => v * 1000), y: nus.map((v) => pixelMtf(pix, v)), label: 'pixel aperture', color: 'var(--muted)', dash: '4 3' },
            { x: nus.map((v) => v * 1000), y: nus.map((v) => mtfDiffractionLimited(v / cutoff) * pixelMtf(pix, v)), label: 'system', color: '#d9532c', width: 2 },
          ]} vlines={[{ x: nyqFreq * 1000, label: 'Nyquist 1/(2p)', color: '#2e9e5b' }, { x: cutoff * 1000, label: 'optical cut-off', color: '#2f6fdb', dash: '3 3' }]} legend="tr" />
        </div>
      </div>
      <table className="calc-table">
        <tbody>
          <tr><td>Image-side working f-number</td><td>f/{fmt(Nw, 3)}</td></tr>
          <tr><td>Airy radius at the sensor 1.22λN<sub>w</sub></td><td>{fmt(airyR, 3)} µm = <b>{fmt(ppr, 3)} pixels</b></td></tr>
          <tr><td>Nyquist pixel λN<sub>w</sub>/2 (2 pixels per finest period)</td><td>{fmt(nyqPix, 3)} µm</td></tr>
          {sys === 'micro' && <tr><td>Pixel at the sample</td><td>{fmt((pix / M) * 1000, 3)} nm (Nyquist: {fmt((nyqPix / M) * 1000, 3)} nm)</td></tr>}
          <tr><td>Verdict</td><td className={status.c}>{status.t}</td></tr>
          <tr><td>Light per pixel compared with Nyquist pixels</td><td>{fmt((pix / nyqPix) ** 2, 3)}×</td></tr>
        </tbody>
      </table>
      <p className="note">Rule of thumb: about 2.3 pixels across the Airy radius (≈ 2 pixels per FWHM) captures everything the optics can pass. Larger pixels lose fine detail and create false patterns (the center of the star turns into wrong-way spokes); smaller pixels add no detail, but each collects less light and the same chip covers a smaller field. <Kind k="numerical" /> (Gaussian approximation of the Airy PSF for the star, exact MTFs)</p>
    </div>
  );
}

/* ------------------------------------------------------------------ the sampling theorem */

function ZonePlate({ pitch, integrate }: { pitch: number; integrate: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const N = 200; cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    // zone plate cos(k r²): the local frequency k r/π (cycles per canvas pixel) rises linearly with radius
    // and reaches 0.5 (Nyquist of the canvas itself) at the corners
    const k = Math.PI / (N * Math.SQRT2);
    const f = (x: number, y: number) => 0.5 + 0.5 * Math.cos(k * (x * x + y * y));
    const img = ctx.createImageData(N, N), P = pitch, sub = integrate ? 4 : 1;
    for (let j = 0; j < N / P; j++) for (let i = 0; i < N / P; i++) {
      let a = 0;
      for (let v = 0; v < sub; v++) for (let u = 0; u < sub; u++) {
        const x = (i + (integrate ? (u + 0.5) / sub : 0.5)) * P - N / 2, y = (j + (integrate ? (v + 0.5) / sub : 0.5)) * P - N / 2;
        a += f(x, y);
      }
      const val = Math.round((255 * a) / (sub * sub));
      for (let y = Math.floor(j * P); y < Math.min(N, Math.floor((j + 1) * P)); y++) for (let x = Math.floor(i * P); x < Math.min(N, Math.floor((i + 1) * P)); x++) { const q = (y * N + x) * 4; img.data[q] = img.data[q + 1] = img.data[q + 2] = val; img.data[q + 3] = 255; }
    }
    ctx.putImageData(img, 0, 0);
  }, [pitch, integrate]);
  return <canvas ref={ref} className="zp-canvas" aria-label="Zone plate sampled by pixels: rings that are too fine produce false rings (moiré)" />;
}

export function AliasingDemo() {
  const [ratio, setRatio] = useState(0.35); // signal frequency ÷ sampling frequency
  const [pitch, setPitch] = useState(2);
  const [integrate, setIntegrate] = useState(false);
  const xs = useMemo(() => Array.from({ length: 401 }, (_, i) => i / 40), []);
  const samples = Array.from({ length: 11 }, (_, i) => i);
  const alias = aliasOf(ratio, 1);
  const sgn = ((ratio % 1) + 1) % 1 > 0.5 ? -1 : 1;
  const fold = useMemo(() => Array.from({ length: 201 }, (_, i) => (i / 200) * 2), []);
  return (
    <div className="demo">
      <Slider label="Pattern frequency ÷ sampling frequency (1/pixel pitch)" value={ratio} min={0.02} max={1.6} step={0.005} digits={3} onChange={setRatio} />
      <div className="cols cols-2">
        <LinePlot height={190} xLabel="position (pixels)" yLabel="signal" yRange={[-1.25, 1.6]} series={[
          { x: xs, y: xs.map((x) => Math.cos(2 * Math.PI * ratio * x)), label: 'true pattern', color: '#2f6fdb' },
          { x: xs, y: xs.map((x) => Math.cos(2 * Math.PI * alias * x * sgn)), label: 'what the samples say', color: '#d9532c', dash: alias < ratio - 1e-6 ? '5 3' : undefined },
          { x: samples, y: samples.map((x) => Math.cos(2 * Math.PI * ratio * x)), scatter: true, label: 'pixel samples', color: 'var(--fg)' },
        ]} legend="tr" />
        <LinePlot height={190} xLabel="true frequency (× sampling frequency)" yLabel="recorded frequency" yRange={[0, 0.6]} series={[
          { x: fold, y: fold.map((v) => aliasOf(v, 1)), label: 'folding', color: 'var(--muted)' },
          { x: [ratio], y: [alias], scatter: true, label: 'now', color: '#d9532c' },
        ]} vlines={[{ x: 0.5, label: 'Nyquist', color: '#2e9e5b' }]} legend="none" />
      </div>
      <div className={`inline-stats ${ratio > 0.5 ? 'bad' : ''}`}>
        <span>{fmt(1 / ratio, 3)} pixels per period</span>
        <span>{ratio <= 0.5 ? 'below Nyquist: the samples determine the pattern uniquely' : `above Nyquist: recorded as ${fmt(alias, 3)} (a false, coarser pattern)`}</span>
      </div>
      <div className="cols cols-12">
        <div><ZonePlate pitch={pitch} integrate={integrate} /></div>
        <div>
          <Slider label="Pixel pitch for the zone plate" value={pitch} min={1} max={6} step={0.5} unit="px" onChange={setPitch} />
          <Toggle label="Average over the pixel area (like a real pixel), not a point sample" value={integrate} onChange={setIntegrate} />
          <p className="small">The rings get finer toward the corners. Where they are finer than two pixels per period, the sampled image shows new, wrong rings (moiré) centered elsewhere. Averaging over the pixel area weakens them (the pixel acts as a weak low-pass filter) but does not remove them: only filtering the image before sampling, or smaller pixels, can.</p>
        </div>
      </div>
      <p className="note">Sampling theorem (Nyquist–Shannon): a pattern can be recovered from its samples if it contains no frequency above half the sampling frequency, that is, at least two samples per period of its finest detail. Anything finer does not disappear: it folds back and masquerades as a coarser pattern. <Kind k="exact" /></p>
    </div>
  );
}

/* ------------------------------------------------------------------ noise */

function NoisyPatch({ mean, qe, read, dark, seed }: { mean: number; qe: number; read: number; dark: number; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const N = 64; cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const img = ctx.createImageData(N, N);
    let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const g = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
    const pois = (l: number) => { if (l > 30) return Math.max(0, Math.round(l + Math.sqrt(l) * g())); let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= rnd(); } while (p > L); return k - 1; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      // a few "cells": bright blobs on a dim background
      const blob = [[18, 20, 9], [44, 26, 7], [30, 46, 10]].reduce((a, [cx, cy, r]) => a + Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r)), 0);
      const e = qe * mean * (0.15 + blob);
      const v = pois(e + dark) - dark + read * g();
      const out = Math.max(0, Math.min(1, v / (qe * mean * 1.2 + 1e-9)));
      const q = (y * N + x) * 4; img.data[q] = img.data[q + 2] = Math.round(40 * out); img.data[q + 1] = Math.round(255 * out); img.data[q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [mean, qe, read, dark, seed]);
  return <canvas ref={ref} className="noise-canvas" aria-label="Simulated noisy fluorescence image" />;
}

export function NoiseLab() {
  const [irr, setIrr] = useState(2); // photons per µm² during the exposure
  const [pix, setPix] = useState(6.5);
  const [qe, setQe] = useState(0.8);
  const [read, setRead] = useState(1.5);
  const [dark, setDark] = useState(0);
  const [bin, setBin] = useState<'1' | '2'>('1');
  const [seed, setSeed] = useState(7);
  const b = Number(bin);
  const photons = irr * pix * pix * b * b; // per (binned) pixel
  const readEff = read * b; // digital (CMOS) binning: read noise adds in quadrature over b² pixels
  const snr = pixelSnr(photons, qe, readEff, dark * b * b);
  const ns = useMemo(() => Array.from({ length: 160 }, (_, i) => 0.1 * Math.pow(1e6, i / 159)), []);
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Light at the sensor" value={irr} min={0.01} max={1000} log unit="photons/µm²" onChange={setIrr} />
        <Slider label="Pixel size" value={pix} min={0.8} max={16} log unit="µm" onChange={setPix} />
        <Slider label="Quantum efficiency" value={qe} min={0.2} max={0.98} step={0.01} onChange={setQe} />
        <Slider label="Read noise" value={read} min={0.1} max={20} log unit="e⁻ rms" onChange={setRead} />
        <Slider label="Dark signal (dark current × time)" value={dark} min={0} max={100} step={0.5} unit="e⁻" onChange={setDark} />
        <div className="row tight"><span className="small muted">Binning</span><Segmented small value={bin} onChange={setBin} options={[{ value: '1', label: '1×1' }, { value: '2', label: '2×2' }]} /><button className="btn" onClick={() => setSeed((s) => (s * 48271) % 2147483647)}>new noise</button></div>
      </div>
      <div className="cols cols-12">
        <div className="noise-pair">
          <NoisyPatch mean={photons} qe={qe} read={readEff} dark={dark * b * b} seed={seed} />
          <div className="small muted">{fmt(photons, 3)} photons per pixel at the brightest point → SNR {fmt(snr, 3)}</div>
        </div>
        <LinePlot height={210} logX logY xLabel="photons per pixel" yLabel="SNR" yRange={[0.05, 1000]} series={[
          { x: ns, y: ns.map((n) => pixelSnr(n, qe, readEff, dark * b * b)), label: 'this sensor', color: '#d9532c', width: 2 },
          { x: ns, y: ns.map((n) => Math.sqrt(qe * n)), label: 'shot-noise limit √(QE·N)', color: '#2f6fdb', dash: '4 3' },
          { x: ns, y: ns.map((n) => (qe * n) / readEff), label: 'read-noise limit QE·N/σ_r', color: 'var(--muted)', dash: '2 3' },
          { x: [photons], y: [snr], scatter: true, label: 'now', color: '#2e9e5b' },
        ]} legend="tl" />
      </div>
      <p className="note">Three noise sources add in quadrature: photon shot noise √(QE·N), which comes with the light itself; dark noise from thermally generated electrons; and read noise from the electronics, a fixed floor per readout. In dim light the read noise dominates (SNR ∝ N); above (σ<sub>r</sub>²/QE) photons the shot noise dominates (SNR ∝ √N) and no camera can do better. A larger pixel collects light from a larger area (∝ p²) and gets a higher SNR per pixel, at the cost of sampling. <Kind k="exact" /> (Poisson statistics; image simulated)</p>
    </div>
  );
}

/* ------------------------------------------------------------------ dynamic range */

export function DynamicRangeLab() {
  const [fw, setFw] = useState(30000);
  const [read, setRead] = useState(1.5);
  const [bits, setBits] = useState(12);
  const [gain, setGain] = useState(1); // analog gain (ISO multiplier)
  const levels = 2 ** bits;
  const ePerDn = fw / gain / levels; // gain such that the ADC saturates at FW/gain
  const satE = Math.min(fw, levels * ePerDn);
  const quantNoise = ePerDn / Math.sqrt(12);
  const floor = Math.sqrt(read * read + quantNoise * quantNoise);
  const dr = dynamicRange(satE, floor);
  const sensorDr = dynamicRange(fw, read);
  const es = useMemo(() => Array.from({ length: 200 }, (_, i) => 0.3 * Math.pow(fw * 2 / 0.3, i / 199)), [fw]);
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Full-well capacity" value={fw} min={1000} max={200000} log unit="e⁻" onChange={setFw} />
        <Slider label="Read noise" value={read} min={0.2} max={20} log unit="e⁻" onChange={setRead} />
        <Slider label="ADC bit depth" value={bits} min={8} max={16} step={1} unit="bit" onChange={setBits} />
        <Slider label="Analog gain (ISO multiplier)" value={gain} min={1} max={32} log unit="×" onChange={setGain} />
      </div>
      <div className="dr-bar" aria-label="Dynamic range in stops">
        <div className="dr-track">
          {Array.from({ length: 21 }, (_, i) => <span key={i} className="dr-tick" style={{ left: `${(i / 20) * 100}%` }}>{i}</span>)}
          <div className="dr-fill sensor" style={{ left: `${Math.max(0, Math.log2(read)) / 20 * 100}%`, width: `${(sensorDr.stops / 20) * 100}%` }}>sensor {fmt(sensorDr.stops, 3)} stops</div>
          <div className="dr-fill used" style={{ left: `${Math.max(0, Math.log2(floor)) / 20 * 100}%`, width: `${(dr.stops / 20) * 100}%` }}>recorded {fmt(dr.stops, 3)} stops</div>
        </div>
        <div className="small muted">log₂(electrons): each tick is one stop (×2). The bar runs from the noise floor to saturation.</div>
      </div>
      <LinePlot height={190} logX xLabel="signal (electrons)" yLabel="output (DN)" yRange={[0, levels * 1.05]} series={[
        { x: es, y: es.map((e) => Math.min(levels - 1, Math.floor(Math.min(e, fw) / ePerDn))), label: 'transfer curve', color: '#2f6fdb', width: 2 },
      ]} vlines={[{ x: floor, label: 'noise floor', color: '#d9532c', dash: '3 3' }, { x: satE, label: 'saturation', color: 'var(--fg)', dash: '3 3' }]} legend="none" />
      <div className="inline-stats">
        <span>{fmt(ePerDn, 3)} e⁻ per DN (conversion gain)</span>
        <span>sensor dynamic range FW/σ<sub>r</sub> = {fmt(sensorDr.ratio, 3)} : 1 = {fmt(sensorDr.stops, 3)} stops = {fmt(sensorDr.dB, 3)} dB</span>
        <span>recorded: <b>{fmt(dr.stops, 3)} stops</b> {gain > 1 ? '(gain clips the bright end)' : ePerDn > 2 * read ? '(ADC steps coarser than the read noise: quantization limits it)' : ''}</span>
      </div>
      <p className="note">Dynamic range is the ratio between the largest signal a pixel can hold (full well) and the smallest it can distinguish from noise (the read-noise floor). To keep it, the ADC needs about log₂(DR) bits with a step no coarser than the read noise. Raising the gain (ISO) makes the ADC saturate before the well is full: the bright end is lost, the dark end gains little once the read noise is below one DN. <Kind k="exact" /></p>
    </div>
  );
}
