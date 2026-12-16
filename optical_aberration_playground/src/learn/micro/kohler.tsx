/**
 * Köhler illumination. Two interleaved sets of conjugate planes: the lamp filament is imaged onto the
 * condenser aperture diaphragm (and the objective's back focal plane), while the field diaphragm is
 * imaged onto the sample. So every point of the filament lights the whole field evenly, the field
 * diaphragm sets how much is lit, and the aperture diaphragm sets the illumination angles. Compared with
 * critical illumination, which images the filament straight onto the sample.
 */
import { useId, useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { KN, illuminationProfile, kohlerImage } from './restore';

type Kind_ = 'kohler' | 'critical';
// optical layout (paraxial thin lenses, x in drawing units)
const XF = 20, XC = 70, XFD = 90, XAD = 200, XCOND = 240, FCOND = 40;
const XS = XCOND + 1 / (1 / FCOND - 1 / (XCOND - XFD)); // field diaphragm imaged here = sample plane
const XOBJ = XS + 26;
const FIL = [-6, 0, 6];
const FIL_COLORS = ['#d9532c', '#c99a00', '#2f6fdb'];

interface Seg { x1: number; y1: number; x2: number; y2: number }
/** Trace a ray from (XF, y0) aimed at height h on the collector; returns segments up to where it is blocked. */
function trace(y0: number, h: number, fColl: number, fieldHalf: number, apHalf: number): Seg[] {
  const segs: Seg[] = [];
  let x = XF, y = y0, u = (h - y0) / (XC - XF);
  const go = (x2: number) => { const y2 = y + u * (x2 - x); segs.push({ x1: x, y1: y, x2, y2 }); x = x2; y = y2; };
  go(XC); u -= y / fColl;
  go(XFD); if (Math.abs(y) > fieldHalf) return segs;
  go(XAD); if (Math.abs(y) > apHalf) return segs;
  go(XCOND); if (Math.abs(y) > 22) return segs; u -= y / FCOND;
  go(XS); go(XOBJ);
  return segs;
}

export function KohlerDiagram() {
  const [kind, setKind] = useState<Kind_>('kohler');
  const [field, setField] = useState(9);
  const [aperture, setAperture] = useState(14);
  const clip = `kc${useId().replace(/:/g, '')}`;
  const fColl = kind === 'kohler' ? 1 / (1 / (XC - XF) + 1 / (XAD - XC)) : 1 / (1 / (XC - XF) + 1 / (XFD - XC));
  const rays = useMemo(() => FIL.map((y0) => [-16, -8, 0, 8, 16].map((h) => trace(y0, h, fColl, field, kind === 'kohler' ? aperture : 99))), [fColl, field, aperture, kind]);
  const cy = 70, sy = 2.2; // axis, vertical exaggeration
  const Y = (y: number) => cy - y * sy;
  const mField = -(XS - XCOND) / (XCOND - XFD); // magnification field diaphragm → sample
  const fieldOnSample = Math.abs(field * mField);
  const xs = useMemo(() => Array.from({ length: 241 }, (_, i) => -6 + (12 * i) / 240), []);
  const lens = (x: number, h: number, label: string) => <g><ellipse cx={x} cy={cy} rx={3.5} ry={h * sy} className="lens" /><text x={x} y={cy + h * sy + 11} textAnchor="middle" className="tiny">{label}</text></g>;
  const diaphragm = (x: number, half: number, label: string, cls: string) => <g className={cls}><line x1={x} y1={Y(22)} x2={x} y2={Y(half)} /><line x1={x} y1={Y(-half)} x2={x} y2={Y(-22)} /><text x={x} y={Y(22) - 4} textAnchor="middle" className="tiny">{label}</text></g>;
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={kind} onChange={setKind} options={[{ value: 'kohler', label: 'Köhler illumination' }, { value: 'critical', label: 'Critical illumination' }]} />
      </div>
      <div className="cols cols-2">
        <Slider label="Field diaphragm opening" value={field} min={2} max={20} step={0.5} onChange={setField} />
        {kind === 'kohler' && <Slider label="Condenser aperture diaphragm opening" value={aperture} min={2} max={22} step={0.5} onChange={setAperture} />}
      </div>
      <figure className="fig kohler-fig">
        <svg viewBox="0 0 340 150" role="img" aria-label="Ray diagram of a transmitted-light microscope illumination path">
          <line x1={6} y1={cy} x2={336} y2={cy} className="axis" />
          {/* filament */}
          <g className="filament-src">{FIL.map((y, i) => <circle key={i} cx={XF} cy={Y(y)} r={2.4} fill={FIL_COLORS[i]} />)}<text x={XF} y={Y(22) - 4} textAnchor="middle" className="tiny">filament</text></g>
          <defs><clipPath id={clip}><rect x={0} y={Y(24)} width={340} height={48 * sy} /></clipPath></defs>
          {rays.map((fam, i) => fam.map((segs, j) => <g key={`${i}-${j}`} clipPath={`url(#${clip})`}>{segs.map((s, k) => <line key={k} x1={s.x1} y1={Y(s.y1)} x2={s.x2} y2={Y(s.y2)} stroke={FIL_COLORS[i]} className="k-ray" />)}</g>))}
          {lens(XC, 20, 'collector')}
          {diaphragm(XFD, field, 'field diaphragm', 'k-field')}
          {kind === 'kohler' && diaphragm(XAD, aperture, 'aperture diaphragm', 'k-ap')}
          {lens(XCOND, 22, 'condenser')}
          <line x1={XS} y1={Y(20)} x2={XS} y2={Y(-20)} className="k-sample" /><text x={XS} y={Y(-20) + 11} textAnchor="middle" className="tiny">sample</text>
          <rect x={XS - 2} y={Y(fieldOnSample)} width={4} height={2 * fieldOnSample * sy} className="k-lit" />
          {lens(XOBJ, 16, 'objective')}
        </svg>
        <figcaption>{kind === 'kohler'
          ? <>Each filament point (one color each) sends parallel light through the sample, and every color covers the whole lit field: the field is evenly lit even though the filament is not. The filament is imaged onto the aperture diaphragm; the field diaphragm is imaged onto the sample.</>
          : <>The filament is imaged straight onto the sample: each color lands in its own spot, so the coils of the filament show up as bright and dark bands in the image.</>} <span className="fig-kind">Paraxial rays; heights ×{sy}.</span></figcaption>
      </figure>
      <LinePlot height={150} xLabel="position across the sample (field units)" yLabel="illumination" series={[
        { x: xs, y: xs.map((x) => illuminationProfile(kind, x, fieldOnSample / 3)), label: kind === 'kohler' ? 'Köhler: uniform' : 'critical: image of the filament', color: '#c99a00', width: 2.2, area: true },
      ]} yRange={[0, 1.15]} legend="tr" />
      <table className="calc-table">
        <thead><tr><th>Conjugate set</th><th>Planes in focus with each other</th><th>Control</th></tr></thead>
        <tbody>
          <tr><td>Illumination (aperture)</td><td>filament · condenser aperture diaphragm · objective back focal plane · eyepoint</td><td>aperture diaphragm: angles of light, contrast vs resolution</td></tr>
          <tr><td>Image-forming (field)</td><td>field diaphragm · sample · intermediate image · camera</td><td>field diaphragm: how much area is lit (limit glare and photodamage)</td></tr>
        </tbody>
      </table>
    </div>
  );
}

export function CondenserAperture() {
  const [sigma, setSigma] = useState(0.7);
  const [na, setNa] = useState(0.5);
  const [z, setZ] = useState(0);
  const lambda = 0.55, dx = 0.05;
  const r = useMemo(() => kohlerImage(na, sigma, lambda, dx, 15, z), [na, sigma, z]);
  const xs = useMemo(() => Array.from({ length: KN }, (_, i) => (i - KN / 2) * dx), []);
  const sel = xs.map((x, i) => [x, i] as const).filter(([x]) => x > -12 && x < 10);
  const finest = lambda / (na * (1 + sigma));
  /** Bars count as resolved when the image shows three separate dips, each with ≥ 5% contrast; returns the mean dip contrast or 0. */
  const barMod = (x0: number, p: number) => {
    const idx = xs.map((x, i) => [x, i] as const).filter(([x]) => x >= x0 - p / 2 && x <= x0 + 3 * p).map(([, i]) => i);
    const v = idx.map((i) => r.image[i]);
    const dips: { c: number; x: number }[] = [];
    for (let k = 1; k < v.length - 1; k++) {
      if (!(v[k] <= v[k - 1] && v[k] < v[k + 1])) continue;
      const left = Math.max(...v.slice(0, k)), right = Math.max(...v.slice(k + 1));
      const c = (Math.min(left, right) - v[k]) / (Math.min(left, right) + v[k]);
      if (c > 0.05) dips.push({ c, x: xs[idx[k]] });
    }
    if (dips.length !== 3) return 0;
    // the dips must sit at the bar spacing, not at a ringing period of the optics
    for (let k = 1; k < 3; k++) if (Math.abs(dips[k].x - dips[k - 1].x - p) > 0.2 * p) return 0;
    return dips.reduce((a, b) => a + b.c, 0) / 3;
  };
  const groups: [number, number, number][] = ([[-11, 1.2], [-7, 0.8], [-3.5, 0.55], [-0.6, 0.4]] as const).map(([x0, p]) => [x0, p, barMod(x0, p)]);
  const ph = sel.filter(([x]) => x >= 4.5 && x <= 9.5).map(([, i]) => r.image[i]);
  const phaseC = (Math.max(...ph) - Math.min(...ph)) / (Math.max(...ph) + Math.min(...ph));
  return (
    <div className="demo micro">
      <div className="cols cols-3">
        <Slider label="Condenser aperture σ = NA_condenser / NA_objective" value={sigma} min={0.02} max={1} step={0.01} onChange={setSigma} />
        <Slider label="Objective NA" value={na} min={0.2} max={0.95} step={0.01} onChange={setNa} />
        <Slider label="Focus offset (try 1–2 µm to see the cell)" value={z} min={0} max={3} step={0.1} unit="µm" onChange={setZ} />
      </div>
      <LinePlot height={200} xLabel="position (µm)" yLabel="intensity" series={[
        { x: sel.map(([x]) => x), y: sel.map(([, i]) => r.objectAmp[i]), label: 'object transmission', color: 'var(--muted)', dash: '3 3' },
        { x: sel.map(([x]) => x), y: sel.map(([, i]) => r.objectPhase[i] + 1), label: 'cell phase (+1, rad)', color: '#7b5cc4', dash: '2 2' },
        { x: sel.map(([x]) => x), y: sel.map(([, i]) => r.image[i]), label: 'image', color: '#c99a00', width: 2.2 },
      ]} yRange={[0, 1.8]} legend="tl" />
      <div className="nyq-verdict">
        {groups.map(([, p, m]) => <span key={p} className={m > 0 ? 'ok' : 'bad'}>{p} µm bars: {m > 0 ? `resolved (dip contrast ${(100 * m).toFixed(0)}%)` : 'not resolved'}</span>)}
        <span>Transparent cell contrast: {(100 * phaseC).toFixed(0)}%</span>
      </div>
      <p className="note">Finest period passed: λ / (NA<sub>obj</sub> + NA<sub>cond</sub>) = {finest.toFixed(2)} µm. Opening the aperture diaphragm (larger σ) resolves finer bars, up to λ/(2NA) when σ = 1. A transparent cell in exact focus is nearly invisible at any setting; microscopists defocus slightly, and that phase-to-brightness conversion is strong only with a narrow condenser: closing the aperture diaphragm raises the cell's contrast (and depth of field) at the cost of resolution. The usual compromise is σ ≈ 0.7–0.8, with phase contrast or DIC when real contrast is needed. Computed by summing coherent images over source points across the condenser (Abbe's method), λ = 550 nm. <Kind k="numerical" /></p>
    </div>
  );
}
