/**
 * the microscopy chapter, part 2: reading an objective. Click each part of its engraving; every number the
 * microscope depends on (focal length, back aperture, field of view, resolution, brightness, the camera
 * pixel needed for Nyquist sampling) follows from it and the tube lens.
 */
import { useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { MEDIA, type Medium, axialRes, epiBrightness, lateralRes, nyquistPixel, objective } from './physics';

interface Obj { id: string; corr: string; mag: number; na: number; medium: Medium; cover: string; wd: number; use: string }
/** Typical objectives (working distances are typical, not of a specific product). */
const OBJECTIVES: Obj[] = [
  { id: '10x', corr: 'Plan Fluor', mag: 10, na: 0.3, medium: 'air', cover: '–', wd: 16, use: 'finding the sample, large fields' },
  { id: '20x', corr: 'Plan Apo', mag: 20, na: 0.75, medium: 'air', cover: '0.17', wd: 1.0, use: 'tissue slices, live cells' },
  { id: '25xw', corr: 'Water dipping', mag: 25, na: 1.05, medium: 'water', cover: '–', wd: 2.0, use: 'two-photon imaging in the living brain' },
  { id: '40xw', corr: 'Plan Apo', mag: 40, na: 1.15, medium: 'water', cover: '0.17', wd: 0.6, use: 'live cells in aqueous media, deep into cells' },
  { id: '60xo', corr: 'Plan Apo', mag: 60, na: 1.42, medium: 'oil', cover: '0.17', wd: 0.15, use: 'fixed cells, maximum resolution and brightness' },
  { id: '100xo', corr: 'Apo TIRF', mag: 100, na: 1.49, medium: 'oil', cover: '0.17', wd: 0.12, use: 'TIRF and single-molecule imaging' },
];

type Part = 'corr' | 'mag' | 'na' | 'medium' | 'inf' | 'cover' | 'wd';
const PART_TEXT: Record<Part, (o: Obj) => string> = {
  corr: (o) => `${o.corr}: how well the lens is corrected. "Plan" = flat field (sharp to the edge, no field curvature); "Fluor"/"Apo" = color correction for 2 or 3–4 wavelengths (achromat < fluorite < apochromat). "TIRF" objectives have NA > 1.45 so light can exceed the critical angle.`,
  mag: (o) => `${o.mag}× magnification, valid only with the tube lens it was designed for. It is not a measure of resolution: NA is.`,
  na: (o) => `NA ${o.na}: the most important number. It sets resolution (∝ 1/NA), light collection and brightness (∝ NA⁴ in epi-fluorescence).`,
  medium: (o) => `${o.medium === 'air' ? 'Dry: air between lens and coverslip, so NA < 1.' : `${o.medium[0].toUpperCase()}${o.medium.slice(1)} immersion (n = ${MEDIA[o.medium].toFixed(2)}): filling the gap lets steeper rays reach the lens, so NA can exceed 1.`}`,
  inf: () => '∞: infinity-corrected. Light from the focal plane leaves the objective as parallel beams; a separate tube lens forms the image. Filters and dichroics go in that parallel "infinity space" without shifting the focus.',
  cover: (o) => (o.cover === '–' ? '–: no coverslip assumed (dipping lens, or the lens works with or without one).' : `${o.cover} mm: designed for a #1.5 coverslip. A wrong thickness adds spherical aberration, worst at high NA; some lenses have a correction collar.`),
  wd: (o) => `WD ${o.wd} mm: working distance, the free space between the lens and the coverslip/sample. High NA generally costs working distance.`,
};

export function ObjectiveCalculator() {
  const [id, setId] = useState('60xo');
  const [part, setPart] = useState<Part>('na');
  const [tube, setTube] = useState(200);
  const [fn, setFn] = useState(25);
  const [pix, setPix] = useState(6.5);
  const [lambda, setLambda] = useState(520);
  const o = OBJECTIVES.find((x) => x.id === id)!;
  const n = MEDIA[o.medium];
  const d = objective(o.mag, o.na, n, tube, fn);
  const lat = lateralRes(lambda, o.na), ax = axialRes(lambda, o.na, n), nyq = nyquistPixel(lambda, o.na), samplePx = pix / o.mag;
  const bright = epiBrightness(o.na, o.mag) / epiBrightness(0.3, 10);
  const sampling = samplePx > nyq * 1.05 ? 'undersampled: the camera, not the optics, limits resolution' : samplePx < nyq * 0.5 ? 'heavily oversampled: fine detail is captured but light is spread over many pixels' : 'about right (Nyquist)';
  const chips: [Part, string][] = [['corr', o.corr], ['mag', `${o.mag}×`], ['na', `/${o.na}`], ['medium', o.medium === 'air' ? '' : o.medium === 'oil' ? 'Oil' : o.medium === 'water' ? 'W' : 'Gly'], ['inf', '∞'], ['cover', `/${o.cover}`], ['wd', `WD ${o.wd}`]];
  // infinity-space drawing
  const fo = 34, ft = Math.min(170, 34 * (tube / d.focalMm) / 8);
  const beam = Math.max(6, Math.min(30, d.backApertureMm * 3.2));
  const xo = 50, xt = xo + 150;
  return (
    <div className="demo micro">
      <div className="chips">{OBJECTIVES.map((x) => <button key={x.id} className={`chip ${x.id === id ? 'on' : ''}`} onClick={() => setId(x.id)}>{x.mag}×/{x.na} {x.medium === 'air' ? 'dry' : x.medium}</button>)}</div>
      <div className="engraving" role="group" aria-label="Objective engraving: click a part">
        {chips.filter(([, t]) => t).map(([p, t]) => <button key={p} className={`eng ${part === p ? 'on' : ''}`} onClick={() => setPart(p)}>{t}</button>)}
      </div>
      <p className="eng-text">{PART_TEXT[part](o)} <span className="muted">Typical use: {o.use}.</span></p>
      <figure className="fig">
        <svg viewBox="0 0 346 130" role="img" aria-label="Infinity-corrected microscope: objective, parallel beam, tube lens, camera">
          <line x1={10} y1={60} x2={334} y2={60} className="axis" />
          <line x1={xo - fo} y1={40} x2={xo - fo} y2={80} className="plane" /><text x={xo - fo} y={92} textAnchor="middle" className="tiny">sample</text>
          <ellipse cx={xo} cy={60} rx={6} ry={34} className="lens" /><text x={xo} y={18} textAnchor="middle" className="tiny">objective</text>
          <text x={xo} y={110} textAnchor="middle" className="tiny">f = {d.focalMm.toFixed(1)} mm</text>
          {[-1, 1].map((sg) => <line key={sg} x1={xo - fo} y1={60} x2={xo} y2={60 + sg * beam} className="beam-l" />)}
          <rect x={xo} y={60 - beam} width={xt - xo} height={2 * beam} className="beam" />
          <text x={(xo + xt) / 2} y={60 - beam - 4} textAnchor="middle" className="tiny">infinity space: beam Ø {d.backApertureMm.toFixed(1)} mm</text>
          <rect x={(xo + xt) / 2 - 3} y={60 - beam - 0} width={6} height={2 * beam} className="filter-box" />
          <ellipse cx={xt} cy={60} rx={5} ry={34} className="lens" /><text x={xt} y={18} textAnchor="middle" className="tiny">tube lens</text>
          <text x={xt} y={110} textAnchor="middle" className="tiny">{tube} mm</text>
          {[-1, 1].map((sg) => <line key={sg} x1={xt} y1={60 + sg * beam} x2={xt + ft * 0.75} y2={60} className="beam-l" />)}
          <line x1={xt + ft * 0.75} y1={40} x2={xt + ft * 0.75} y2={80} className="sensor-line" />
          <text x={xt + ft * 0.75} y={92} textAnchor="middle" className="tiny">camera</text>
        </svg>
        <figcaption>Magnification = tube-lens focal length ÷ objective focal length = {tube} / {d.focalMm.toFixed(2)} = {o.mag}×. The beam in infinity space is as wide as the objective's back aperture, 2·NA·f. <span className="fig-kind">Schematic, not to scale.</span></figcaption>
      </figure>
      <div className="cols cols-2">
        <div className="ctl"><span className="lbl">Tube lens</span><Segmented small value={String(tube)} onChange={(v) => setTube(+v)} options={[{ value: '200', label: '200 mm' }, { value: '180', label: '180 mm' }, { value: '165', label: '165 mm' }]} /></div>
        <Slider label="Field number (eyepiece/camera port)" value={fn} min={18} max={26.5} step={0.5} unit="mm" onChange={setFn} />
        <Slider label="Camera pixel" value={pix} min={2} max={16} step={0.1} unit="µm" onChange={setPix} />
        <Slider label="Emission wavelength" value={lambda} min={400} max={700} step={5} unit="nm" onChange={setLambda} />
      </div>
      <table className="calc-table">
        <tbody>
          <tr><td>Half-angle of the cone</td><td className="num">{d.halfAngleDeg.toFixed(1)}°</td><td>light collected {(100 * d.collection).toFixed(1)}%</td></tr>
          <tr><td>Back aperture Ø</td><td className="num">{d.backApertureMm.toFixed(2)} mm</td><td>fill it with the laser beam to use the full NA</td></tr>
          <tr><td>Field of view Ø</td><td className="num">{(1000 * d.fovMm).toFixed(0)} µm</td><td>field number ÷ magnification</td></tr>
          <tr><td>Resolution (lateral · axial)</td><td className="num">{lat.toFixed(2)} · {ax.toFixed(2)} µm</td><td>0.61λ/NA · 2nλ/NA²</td></tr>
          <tr><td>Brightness vs 10×/0.30</td><td className="num">×{bright.toFixed(bright < 10 ? 1 : 0)}</td><td>epi-fluorescence ∝ NA⁴/M²</td></tr>
          <tr><td>Pixel at the sample</td><td className="num">{(1000 * samplePx).toFixed(0)} nm</td><td>Nyquist needs ≤ λ/(4NA) = {(1000 * nyq).toFixed(0)} nm: <b>{sampling}</b></td></tr>
        </tbody>
      </table>
      <p className="note">Tube-lens focal lengths differ by manufacturer (200 mm Nikon and Leica, 180 mm Olympus/Evident, 165 mm Zeiss), so a "60×" lens only gives 60× with its own tube lens. <Kind k="exact" /> for the relations; objective values are typical. <Kind k="illustrative" /></p>
    </div>
  );
}
