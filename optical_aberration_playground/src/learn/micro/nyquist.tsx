/**
 * Nyquist sampling in a microscope: how small must a camera pixel be (at the sample) so it does not
 * throw away the resolution the objective delivers? Two tabs: two nearby points seen through pixels,
 * and aliasing of a fine grating.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { aliasFrequency, lateralRes, nyquistPixel, psfSigma, samplePixels, showsDip, twoPointImage } from './physics';

function stepSeries(px: { c: number; v: number }[], p: number) {
  const x: number[] = [], y: number[] = [];
  for (const q of px) { x.push(q.c - p / 2, q.c + p / 2); y.push(q.v, q.v); }
  return { x, y };
}

function TwoPoints() {
  const [na, setNa] = useState(1.2);
  const [pix, setPix] = useState(100);
  const [sepF, setSepF] = useState(1.1); // separation in units of the Rayleigh distance
  const [phase, setPhase] = useState(0.5);
  const lambda = 520;
  const rayleigh = lateralRes(lambda, na) * 1000, d = sepF * rayleigh, sigma = psfSigma(lambda, na);
  const nyq = nyquistPixel(lambda, na) * 1000;
  const f = (x: number) => twoPointImage(x, d, sigma);
  const span = Math.max(900, 1.6 * d + 4 * sigma);
  const xs = useMemo(() => Array.from({ length: 401 }, (_, i) => -span + (2 * span * i) / 400), [span]);
  const px = samplePixels(f, -span, span, pix, phase);
  const optics = sepF >= 0.98, seen = showsDip(px.map((q) => q.v));
  const peak = Math.max(...xs.map(f));
  return (
    <div>
      <div className="cols cols-2">
        <Slider label="Objective NA" value={na} min={0.3} max={1.45} step={0.01} onChange={setNa} />
        <Slider label="Pixel size at the sample" value={pix} min={20} max={600} step={5} unit="nm" onChange={setPix} />
        <Slider label="Separation (× Rayleigh distance)" value={sepF} min={0.6} max={3} step={0.02} onChange={setSepF} />
        <Slider label="Pixel grid shift" value={phase} min={0} max={1} step={0.02} unit="px" onChange={setPhase} />
      </div>
      <LinePlot height={200} xLabel="position at the sample (nm)" yLabel="intensity" series={[
        { x: xs, y: xs.map((x) => f(x) / peak), label: 'optical image', color: '#22a35a', width: 2 },
        { ...(() => { const s = stepSeries(px, pix); return { x: s.x, y: s.y.map((v) => v / peak) }; })(), label: 'pixel values', color: '#2f6fdb', area: true },
      ]} vlines={[{ x: -d / 2, color: 'var(--muted)', dash: '2 3' }, { x: d / 2, color: 'var(--muted)', dash: '2 3' }]} yRange={[0, 1.15]} legend="tr" />
      <div className="nyq-verdict">
        <span className={optics ? 'ok' : 'bad'}>Optics: {optics ? 'two peaks are there' : 'closer than the Rayleigh limit: blurred into one'}</span>
        <span className={seen ? 'ok' : 'bad'}>Pixels: {seen ? 'two peaks survive' : 'look like one'}</span>
        <span>Pixel {pix} nm vs Nyquist ≤ {nyq.toFixed(0)} nm ({(rayleigh / pix).toFixed(1)} pixels per Rayleigh distance)</span>
      </div>
      <p className="note">Shift the pixel grid: with coarse pixels the result depends on luck, a sign of undersampling. Points are drawn with a Gaussian approximation of the Airy PSF. <Kind k="numerical" /></p>
    </div>
  );
}

function Aliasing() {
  const [ppc, setPpc] = useState(3); // pixels per period of the pattern
  const f = 1 / ppc; // cycles per pixel
  const fa = aliasFrequency(f);
  const npx = 24;
  const xs = useMemo(() => Array.from({ length: 600 }, (_, i) => (i / 599) * npx), []);
  const samples = Array.from({ length: npx }, (_, k) => k + 0.5);
  const g = (x: number) => 0.5 + 0.5 * Math.cos(2 * Math.PI * f * x);
  const m = Math.round(f); // samples sit at x = k + ½, so cos(2πfx) = cos(2π(f − m)x + πm) there
  const alias = (x: number) => 0.5 + 0.5 * Math.cos(2 * Math.PI * (f - m) * x + Math.PI * m);
  const ok = ppc >= 2;
  return (
    <div>
      <Slider label="Pattern period, in pixels" value={ppc} min={0.6} max={8} step={0.02} onChange={setPpc} />
      <LinePlot height={200} xLabel="position (pixels)" yLabel="intensity" series={[
        { x: xs, y: xs.map(g), label: 'true pattern', color: '#22a35a' },
        { x: samples, y: samples.map(g), label: 'pixel samples', color: '#2f6fdb', scatter: true, width: 3.5 },
        ...(ok ? [] : [{ x: xs, y: xs.map(alias), label: `what the pixels suggest: period ${(1 / Math.max(fa, 1e-6)).toFixed(1)} px`, color: '#d9532c', dash: '5 3' }]),
      ]} yRange={[-0.05, 1.3]} legend="tr" />
      <p className="note">{ok
        ? `Period ${ppc.toFixed(2)} px: at least two samples per period, so the pattern is recorded faithfully (Nyquist).`
        : `Period ${ppc.toFixed(2)} px: fewer than two samples per period. The samples fit a false, coarser pattern (aliasing) that is indistinguishable from a real one: detail is not just lost, it is replaced by something wrong.`}{' '}The finest period an objective passes is λ/(2NA), so pixels at the sample must be ≤ λ/(4NA). In practice 2.3–3 pixels per resolution element are used. <Kind k="exact" /></p>
    </div>
  );
}

export function NyquistLab() {
  const [tab, setTab] = useState<'points' | 'alias'>('points');
  return (
    <div className="demo micro">
      <Segmented small value={tab} onChange={setTab} options={[{ value: 'points', label: 'Two points through pixels' }, { value: 'alias', label: 'Aliasing' }]} />
      {tab === 'points' ? <TwoPoints /> : <Aliasing />}
    </div>
  );
}
