/**
 * the microscopy chapter, part 8: the head-mounted miniature microscope. A clickable cross-section that follows blue
 * excitation from the LED into the brain and green fluorescence back to the CMOS sensor, and a design
 * calculator: field of view, pixel size at the sample, optical resolution and Nyquist sampling.
 */
import { useState, type KeyboardEvent } from 'react';
import { Kind, Slider } from '../../ui/controls';
import { miniscopeDesign, nyquistPixel } from './physics';

type Part = 'led' | 'exf' | 'dichroic' | 'grin' | 'emf' | 'tube' | 'sensor' | 'brain';
const PARTS: Record<Part, { name: string; text: string }> = {
  led: { name: 'Excitation LED', text: 'A blue LED (~470 nm) supplies the excitation: small, cheap, stable, a few mW at most at the sample. No laser needed for one-photon imaging.' },
  exf: { name: 'Excitation filter', text: 'A bandpass filter trims the LED to a narrow blue band so none of its light overlaps the green emission band.' },
  dichroic: { name: 'Dichroic mirror', text: 'Reflects blue toward the brain and transmits the returning green light toward the sensor: the same job as in a benchtop filter cube, at the scale of a few millimeters.' },
  grin: { name: 'GRIN objective', text: 'A gradient-index rod: its refractive index falls from the axis outward, so it focuses like a lens while being a flat-ended cylinder ~1–2 mm wide. Implanted relay GRIN lenses reach deep structures; the price is a modest NA (~0.4–0.5) and aberrations toward the field edge.' },
  emf: { name: 'Emission filter', text: 'Passes the green fluorescence (~525 nm) and blocks any scattered blue: the excitation is ~10⁴–10⁶ times brighter than the signal.' },
  tube: { name: 'Achromatic tube lens', text: 'Forms the image on the sensor; with the objective it sets the magnification (typically a few ×) and so the field of view.' },
  sensor: { name: 'CMOS image sensor', text: 'A small consumer-grade CMOS (roughly 0.3–5 megapixels, ~2–6 µm pixels), read out through a thin coaxial cable that also carries power and control. Light and low-power, but noisier than an sCMOS.' },
  brain: { name: 'Tissue', text: 'Neurons expressing a genetically encoded calcium indicator (for example GCaMP) flash green when they fire. One-photon excitation lights the whole depth, so out-of-focus and scattered light form a background that is removed in analysis.' },
};

export function MiniscopeAnatomy() {
  const [part, setPart] = useState<Part>('grin');
  const [light, setLight] = useState(true);
  const p = (id: Part) => ({ className: `ms-part ${part === id ? 'on' : ''}`, onClick: () => setPart(id), tabIndex: 0, role: 'button', 'aria-label': PARTS[id].name, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') setPart(id); } });
  return (
    <div className="demo micro">
      <div className="row tight"><label className="ctl check"><input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} /> Show light paths</label></div>
      <div className="micro-2col">
        <figure className="fig tall">
          <svg viewBox="0 0 260 300" role="img" aria-label="Cross-section of a head-mounted miniscope; click a part">
            {/* housing */}
            <rect x={70} y={8} width={110} height={232} rx={8} className="ms-housing" />
            {/* sensor */}
            <g {...p('sensor')}><rect x={90} y={16} width={70} height={14} /><text x={186} y={27} className="tiny">CMOS sensor</text></g>
            {/* tube lens */}
            <g {...p('tube')}><ellipse cx={125} cy={70} rx={30} ry={6} /><text x={186} y={73} className="tiny">tube lens</text></g>
            {/* emission filter */}
            <g {...p('emf')}><rect x={98} y={102} width={54} height={6} /><text x={186} y={108} className="tiny">emission filter</text></g>
            {/* dichroic */}
            <g {...p('dichroic')}><line x1={100} y1={160} x2={150} y2={120} strokeWidth={4} /><text x={186} y={142} className="tiny">dichroic</text></g>
            {/* LED + excitation filter on the side */}
            <g {...p('led')}><rect x={12} y={128} width={24} height={22} rx={3} /><text x={4} y={122} className="tiny">LED</text></g>
            <g {...p('exf')}><rect x={46} y={129} width={6} height={20} /><text x={30} y={166} className="tiny">ex. filter</text></g>
            {/* GRIN */}
            <g {...p('grin')}><rect x={113} y={172} width={24} height={98} rx={2} /><text x={186} y={222} className="tiny">GRIN lens</text></g>
            {/* brain */}
            <g {...p('brain')}><path d="M0,250 Q130,236 260,250 L260,300 L0,300 Z" /><text x={6} y={294} className="tiny">brain</text></g>
            {[[100, 280], [128, 286], [150, 278], [118, 266]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.4} className="ms-neuron" />)}
            {light && <g className="ms-light" pointerEvents="none">
              <path d="M36,139 L125,139" className="blue-ray" />
              <path d="M125,139 L125,282" className="blue-ray" />
              {[-6, 0, 6].map((d) => <path key={d} d={`M${128 + d * 0.4},262 L${125 + d},166 L${125 + d},30`} className="green-ray" />)}
            </g>}
          </svg>
          <figcaption>Click a part. {light ? <>Blue: excitation, reflected down by the dichroic. Green: fluorescence, passing straight up to the sensor.</> : null} Total mass of such devices is typically a few grams. <span className="fig-kind">Schematic, not to scale.</span></figcaption>
        </figure>
        <div className="ms-info">
          <h4>{PARTS[part].name}</h4>
          <p>{PARTS[part].text}</p>
        </div>
      </div>
    </div>
  );
}

export function MiniscopeDesigner() {
  const [px, setPx] = useState(600);
  const [pitch, setPitch] = useState(6);
  const [mag, setMag] = useState(5);
  const [na, setNa] = useState(0.45);
  const lambda = 525;
  const d = miniscopeDesign({ sensorPx: px, pixelUm: pitch, mag, na, lambdaNm: lambda });
  const nyq = nyquistPixel(lambda, na);
  const cellUm = 10; // soma diameter
  const fov = d.fovMm * 1000; // µm
  const W = 200, s = W / fov; // px per µm in the FOV drawing
  const pixLimited = 2 * d.samplePx > d.optical;
  return (
    <div className="demo micro">
      <div className="cols cols-2">
        <Slider label="Sensor pixels across" value={px} min={300} max={2000} step={20} onChange={setPx} />
        <Slider label="Sensor pixel pitch" value={pitch} min={1.5} max={8} step={0.1} unit="µm" onChange={setPitch} />
        <Slider label="Magnification" value={mag} min={1} max={12} step={0.1} unit="×" onChange={setMag} />
        <Slider label="Objective NA" value={na} min={0.1} max={0.6} step={0.01} onChange={setNa} />
      </div>
      <div className="micro-2col">
        <figure className="fig sq">
          <svg viewBox="0 0 220 220" role="img" aria-label="Field of view with cells and pixel grid to scale">
            <rect x={10} y={10} width={W} height={W} className="img-bg" />
            {Array.from({ length: Math.min(220, Math.round(0.35 * (fov / 40) ** 2)) }, (_, i) => {
              const r = Math.sin(i * 12.9898) * 43758.5453, rx = r - Math.floor(r), r2 = Math.sin(i * 78.233) * 12345.678, ry = r2 - Math.floor(r2);
              return <circle key={i} cx={10 + rx * W} cy={10 + ry * W} r={Math.max(0.6, (cellUm / 2) * s)} className="ms-cell" />;
            })}
            {/* zoom box showing pixels on one cell */}
            <rect x={150} y={150} width={60} height={60} className="zoom-box" />
            {(() => {
              const z = 60 / (4 * cellUm); // px per µm in zoom: 40 µm wide
              const n = Math.ceil(40 / d.samplePx);
              return <g>
                <circle cx={180} cy={180} r={(cellUm / 2) * z} className="ms-cell" />
                {n < 80 && Array.from({ length: n + 1 }, (_, i) => <g key={i}><line x1={150 + i * d.samplePx * z} y1={150} x2={150 + i * d.samplePx * z} y2={210} className="pix-grid" /><line x1={150} y1={150 + i * d.samplePx * z} x2={210} y2={150 + i * d.samplePx * z} className="pix-grid" /></g>)}
              </g>;
            })()}
            <text x={180} y={146} textAnchor="middle" className="tiny">40 µm zoom</text>
          </svg>
          <figcaption>Field of view {fov.toFixed(0)} µm across, cells (~{cellUm} µm) drawn to scale; the zoom shows the sensor's pixels at the sample. <span className="fig-kind">Schematic cell positions.</span></figcaption>
        </figure>
        <table className="calc-table">
          <tbody>
            <tr><td>Field of view</td><td className="num">{fov.toFixed(0)} µm</td><td>pixels × pitch ÷ magnification</td></tr>
            <tr><td>Pixel at the sample</td><td className="num">{d.samplePx.toFixed(2)} µm</td><td>Nyquist needs ≤ {nyq.toFixed(2)} µm</td></tr>
            <tr><td>Optical resolution</td><td className="num">{d.optical.toFixed(2)} µm</td><td>0.61λ/NA at {lambda} nm</td></tr>
            <tr><td>Effective resolution</td><td className="num">{d.effective.toFixed(2)} µm</td><td><b>{pixLimited ? 'limited by the pixels' : 'limited by the optics'}</b></td></tr>
            <tr><td>Pixels across one cell</td><td className="num">{(cellUm / d.samplePx).toFixed(1)}</td><td>{cellUm / d.samplePx < 3 ? 'too few to separate neighbors' : 'enough to resolve single cells'}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="note">The basic trade-off: for a given sensor, lower magnification gives a wider field but bigger pixels at the sample. Neuron-scale imaging (cells ~10 µm) needs a few µm or better, so a typical miniscope has ~0.5–1 mm fields, magnification of a few ×, NA ~0.4–0.5, and sensors with a few hundred to a thousand pixels across. Head-mounted two-photon and three-photon miniscopes exist; they replace the LED with a fiber-delivered pulsed laser and add a tiny scanner, in exchange for optical sectioning and depth. <Kind k="exact" /> for the relations; parameter ranges are typical. <Kind k="illustrative" /></p>
    </div>
  );
}
