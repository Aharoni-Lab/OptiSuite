/**
 * Confocal pinhole lab: what the pinhole passes (geometric sketch), the effective x–z PSF compared with
 * widefield, the thin-layer (sectioning) response, and the resolution / sectioning / signal trade-off.
 */
import { useMemo, useState } from 'react';
import { Kind, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { CONF_OPTICS, defocusWaves, inFocusSignal, lateralFWHM, layerSignal, pixelUm, sectionFWHM, xzSection } from './confocal';

const ZS = Array.from({ length: 33 }, (_, i) => -4 + i * 0.25);
const HALF = 40;
const SWEEP = Array.from({ length: 40 }, (_, i) => 0.1 + i * 0.075);
let sweepCache: { lat: number[]; sig: number[]; sec: number[] } | null = null;
function sweep() {
  if (sweepCache) return sweepCache;
  const wf = lateralFWHM(Infinity);
  sweepCache = { lat: SWEEP.map((p) => lateralFWHM(p) / wf), sig: SWEEP.map(inFocusSignal), sec: SWEEP.map((p) => sectionFWHM(p)) };
  return sweepCache;
}
let wideCache: ReturnType<typeof xzSection> | null = null;

/** Geometric sketch of the detection path: light from the focal plane converges on the pinhole; light from deeper does not. */
function PinholeSketch({ au }: { au: number }) {
  const ax = 70, lx = 120, ph = 300, det = 335;
  const open = Math.min(24, 3.2 * au);
  const fz = 30, oz = 12; // in-focus and deeper source x positions
  // thin lens images: in-focus → pinhole, deeper source focuses short of it
  const oImg = 252;
  const H = 26;
  const spread = (H * (ph - oImg)) / (oImg - lx);
  const passFrac = Math.min(1, open / spread);
  return (
    <figure className="fig confocal-fig">
      <svg viewBox="0 0 360 120" role="img" aria-label="Sketch of a confocal pinhole passing in-focus light and blocking out-of-focus light">
        <line x1={4} y1={ax} x2={356} y2={ax} className="axis" />
        <rect x={6} y={ax - 34} width={36} height={68} className="cf-sample" /><text x={24} y={ax + 46} textAnchor="middle" className="tiny">sample</text>
        <line x1={fz} y1={ax - 34} x2={fz} y2={ax + 34} className="cf-plane" />
        {/* in-focus rays */}
        {[-H, H].map((h) => <g key={h}><line x1={fz} y1={ax} x2={lx} y2={ax + h} className="cf-in" /><line x1={lx} y1={ax + h} x2={ph} y2={ax} className="cf-in" /></g>)}
        <line x1={ph} y1={ax} x2={det} y2={ax - 12} className="cf-in" /><line x1={ph} y1={ax} x2={det} y2={ax + 12} className="cf-in" />
        {/* out-of-focus rays: converge before the pinhole, spread at it */}
        {[-H, H].map((h) => <g key={'o' + h}><line x1={oz} y1={ax} x2={lx} y2={ax + h} className="cf-out" /><line x1={lx} y1={ax + h} x2={ph} y2={ax - Math.sign(h) * spread} className="cf-out" /></g>)}
        {passFrac > 0.02 && [-1, 1].map((s) => <line key={s} x1={ph} y1={ax - s * spread * passFrac} x2={det} y2={ax - s * (spread * passFrac + 10 * passFrac)} className="cf-out" />)}
        <circle cx={fz} cy={ax} r={2.6} className="cf-in-dot" /><circle cx={oz} cy={ax} r={2.6} className="cf-out-dot" />
        <ellipse cx={lx} cy={ax} rx={4} ry={H + 4} className="lens" /><text x={lx} y={ax + H + 16} textAnchor="middle" className="tiny">objective + tube lens</text>
        <line x1={ph} y1={8} x2={ph} y2={ax - open} className="cf-pinhole" /><line x1={ph} y1={ax + open} x2={ph} y2={112} className="cf-pinhole" />
        <text x={ph} y={6} textAnchor="middle" className="tiny">pinhole</text>
        <rect x={det} y={ax - 22} width={8} height={44} className="cf-det" /><text x={det + 4} y={ax + 34} textAnchor="middle" className="tiny">PMT</text>
      </svg>
      <figcaption><span className="k-on">●</span> in-focus point: its light converges onto the pinhole and passes. <span className="cf-out-key">●</span> deeper point: its light focuses short of the pinhole and is spread out there; only {(100 * passFrac).toFixed(0)}% gets through. <span className="fig-kind">Geometric sketch, not to scale.</span></figcaption>
    </figure>
  );
}

export function ConfocalPinhole() {
  const [au, setAu] = useState(1);
  const px = pixelUm();
  const xz = useMemo(() => xzSection(au, ZS, HALF), [au]);
  const wide = (wideCache ??= xzSection(Infinity, ZS, HALF));
  const sw = useMemo(sweep, []);
  const lat = lateralFWHM(au) * px * 1000, latWf = lateralFWHM(Infinity) * px * 1000;
  const sig = inFocusSignal(au), sec = sectionFWHM(au);
  const zl = Array.from({ length: 81 }, (_, i) => -4 + i * 0.1);
  const ext: [number, number, number, number] = [-HALF * px, HALF * px, ZS[0], ZS[ZS.length - 1]];
  const mag = 40, pinUm = au * 1.22 * CONF_OPTICS.lambdaUm / CONF_OPTICS.na * mag;
  return (
    <div className="demo micro">
      <Slider label="Pinhole diameter (Airy units, AU)" value={au} min={0.1} max={3} step={0.05} unit="AU" onChange={setAu} />
      <div className="row tight">
        {[0.25, 0.5, 1, 2, 3].map((v) => <button key={v} className={`btn${Math.abs(au - v) < 1e-6 ? ' primary' : ''}`} onClick={() => setAu(v)}>{v} AU</button>)}
      </div>
      <PinholeSketch au={au} />
      <div className="lf-row">
        <div className="lf-tile"><Heatmap data={wide.data} nx={wide.nx} ny={wide.ny} cmap="inferno" log logDecades={3} extent={ext} aspect={1.3} maxWidth={230} xLabel="x (µm)" yLabel="z (µm)" title="Widefield PSF" colorbar={false} /></div>
        <div className="lf-tile"><Heatmap data={xz.data} nx={xz.nx} ny={xz.ny} cmap="inferno" log logDecades={3} extent={ext} aspect={1.3} maxWidth={230} xLabel="x (µm)" yLabel="z (µm)" title={`Confocal PSF, ${au.toFixed(2)} AU`} colorbar={false} /></div>
        <div className="lf-tile">
          <LinePlot height={230} xLabel="layer position z (µm)" yLabel="signal" legend="tr" title="Thin fluorescent layer" series={[
            { x: zl, y: zl.map(() => 1), label: 'widefield', color: 'var(--muted)', dash: '4 3', width: 2 },
            { x: zl, y: zl.map((z) => layerSignal(defocusWaves(z), au)), label: 'confocal', color: '#f0b400', width: 2.2, area: true },
          ]} yRange={[0, 1.1]} />
        </div>
      </div>
      <p className="note small">Log color scale (3 decades), each map normalized to its own peak. A widefield microscope collects a defocused layer's light just as well as an in-focus one: the flat line. The pinhole makes the signal fall away from focus; that is optical sectioning.</p>
      <div className="cols cols-2">
        <LinePlot height={180} xLabel="pinhole diameter (AU)" yLabel="relative" legend="br" series={[
          { x: SWEEP, y: sw.sig, label: 'in-focus signal', color: '#f0b400', width: 2.2 },
          { x: SWEEP, y: sw.lat, label: 'lateral FWHM ÷ widefield', color: '#2f6fdb', width: 2.2 },
        ]} vlines={[{ x: au, label: '', color: 'var(--fg)', dash: '3 3' }]} yRange={[0, 1.1]} />
        <LinePlot height={180} xLabel="pinhole diameter (AU)" yLabel="µm" legend="tl" series={[
          { x: SWEEP.filter((_, i) => isFinite(sw.sec[i])), y: sw.sec.filter((v) => isFinite(v)), label: 'optical section (FWHM)', color: '#d9532c', width: 2.2 },
        ]} vlines={[{ x: au, label: '', color: 'var(--fg)', dash: '3 3' }]} yRange={[0, 4]} />
      </div>
      <div className="nyq-verdict">
        <span>Lateral FWHM: {lat.toFixed(0)} nm (widefield {latWf.toFixed(0)} nm)</span>
        <span>Optical section: {isFinite(sec) ? `${sec.toFixed(2)} µm` : '> 8 µm'}</span>
        <span className={sig > 0.5 ? 'ok' : 'bad'}>Signal kept: {(100 * sig).toFixed(0)}%</span>
        <span>Physical pinhole for a 40×/1.0 objective: {pinUm.toFixed(0)} µm</span>
      </div>
      <p className="note">About 1 AU is the usual setting: nearly all the sectioning, most of the light. Closing further sharpens the lateral resolution by up to √2 (0.73× here), but the signal collapses, so in practice it is done only with bright samples or with detector arrays that keep the light (Airyscan, image scanning microscopy). Opening beyond 1 AU keeps a little more light but the section thickens quickly. Scalar paraxial model, water objective NA {CONF_OPTICS.na}, λ = {CONF_OPTICS.lambdaUm * 1000} nm for excitation and emission. <Kind k="numerical" /></p>
    </div>
  );
}
