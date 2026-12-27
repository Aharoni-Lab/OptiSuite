/**
 * Infinity-corrected objectives: the objective sends each sample point to a parallel beam, a tube
 * lens forms the image. Magnification = f_tube / f_objective; filters in the "infinity space" do not
 * shift the focus; a long infinity space vignettes the edge of the field.
 */
import { useState } from 'react';
import { Kind, Segmented, Select, Slider, Toggle } from '../../ui/controls';
import { fmt } from '../../viz/format';

export const TUBE_LENSES = [
  { id: 'nikon', name: 'Nikon', f: 200 }, { id: 'leica', name: 'Leica', f: 200 }, { id: 'thorlabs', name: 'Thorlabs', f: 200 },
  { id: 'olympus', name: 'Olympus / Evident', f: 180 }, { id: 'zeiss', name: 'Zeiss', f: 165 },
];

/** Fraction of a circular beam (radius b, center offset d) that passes a circular aperture of radius R. */
export function circleOverlap(R: number, b: number, d: number) {
  if (d >= R + b) return 0;
  if (d <= Math.abs(R - b)) return R >= b ? 1 : (R * R) / (b * b);
  const a1 = R * R * Math.acos((d * d + R * R - b * b) / (2 * d * R));
  const a2 = b * b * Math.acos((d * d + b * b - R * R) / (2 * d * b));
  const a3 = 0.5 * Math.sqrt((-d + R + b) * (d + R - b) * (d - R + b) * (d + R + b));
  return (a1 + a2 - a3) / (Math.PI * b * b);
}

export function InfinityLab() {
  const [sys, setSys] = useState<'infinity' | 'finite'>('infinity');
  const [M, setM] = useState(20);
  const [design, setDesign] = useState('nikon');
  const [used, setUsed] = useState('nikon');
  const [L, setL] = useState(120);
  const [filter, setFilter] = useState(false);
  const fD = TUBE_LENSES.find((t) => t.id === design)!.f, fU = TUBE_LENSES.find((t) => t.id === used)!.f;
  const na = M <= 4 ? 0.13 : M <= 10 ? 0.3 : M <= 20 ? 0.5 : M <= 40 ? 0.75 : 1.4;
  const fObj = fD / M, Meff = M * (fU / fD);
  const beamR = na * fObj; // back-aperture radius
  const fieldR = 11; // field number 22 at the intermediate image
  const theta = fieldR / fU; // chief-ray angle in infinity space at the edge of the field
  const tubeR = 15; // tube-lens clear radius (mm)
  const vign = circleOverlap(tubeR, beamR, L * theta);
  // finite system: a 2 mm glass plate in the converging beam shifts the image by t(1 − 1/n)
  const shift = filter ? 2 * (1 - 1 / 1.52) : 0;
  // drawing (mm → px, schematic in the objective region)
  const W = 480, H = 190, Y = 92, xS = 12, xO = 40, k = 0.85;
  const xT = xO + 16 + L * k, xC = sys === 'infinity' ? xT + fU * k * 0.62 : xO + 160 * k * 1.6;
  const hB = Math.min(30, beamR * 3), off = Math.min(46, L * theta * 3);
  return (
    <div className="demo">
      <div className="row tight"><Segmented value={sys} onChange={setSys} options={[{ value: 'infinity', label: 'infinity-corrected' }, { value: 'finite', label: 'finite (160 mm tube length)' }]} /></div>
      <div className="cols cols-3">
        <Select label="Objective magnification (engraved)" value={M} onChange={(v) => setM(Number(v))} options={[4, 10, 20, 40, 60].map((m) => ({ value: m, label: `${m}×` }))} />
        {sys === 'infinity' && <Select label="Objective made for the tube lens of" value={design} onChange={setDesign} options={TUBE_LENSES.map((t) => ({ value: t.id, label: `${t.name} (${t.f} mm)` }))} />}
        {sys === 'infinity' && <Select label="Tube lens actually used" value={used} onChange={setUsed} options={TUBE_LENSES.map((t) => ({ value: t.id, label: `${t.name} (${t.f} mm)` }))} />}
        {sys === 'infinity' && <Slider label="Objective-to-tube-lens distance" value={L} min={40} max={300} unit="mm" onChange={setL} />}
        <Toggle label="Insert a 2 mm filter or prism after the objective" value={filter} onChange={setFilter} />
      </div>
      <figure className="fig inf-fig">
        <svg viewBox={`-8 0 ${W + 8} ${H}`} role="img" aria-label="Light path of an infinity-corrected or a finite microscope">
          <line x1={4} y1={Y} x2={W - 4} y2={Y} className="axis" />
          <line x1={xS} y1={Y - 30} x2={xS} y2={Y + 30} className="coverslip" /><text x={xS} y={Y + 44} textAnchor="middle" className="tiny">sample</text>
          <rect x={xO - 6} y={Y - 34} width={22} height={68} rx={4} className="inf-obj" /><text x={xO + 5} y={Y - 40} textAnchor="middle" className="tiny">objective</text>
          {sys === 'infinity' ? <>
            {/* on-axis bundle: parallel */}
            <polygon points={`${xS},${Y} ${xO},${Y - hB} ${xT},${Y - hB} ${xC},${Y} ${xT},${Y + hB} ${xO},${Y + hB}`} className="inf-beam" />
            {/* edge-of-field bundle: tilted, parallel */}
            <polygon points={`${xS},${Y + 18} ${xO},${Y - hB + 4} ${xT},${Y - hB - off} ${xC},${Y - 34} ${xT},${Y + hB - off} ${xO},${Y + hB + 4}`} className={`inf-beam2 ${vign < 0.99 ? 'clip' : ''}`} />
            <ellipse cx={xT} cy={Y} rx={5} ry={tubeR * 3} className="lens" /><text x={xT} y={Y + tubeR * 3 + 12} textAnchor="middle" className="tiny">tube lens f = {fU}</text>
            {filter && <rect x={(xO + xT) / 2 - 4} y={Y - 40} width={8} height={80} className="filter-box" />}
            <text x={(xO + 16 + xT) / 2} y={Y - 50} textAnchor="middle" className="tiny">infinity space: parallel beams</text>
            <line x1={xC} y1={Y - 44} x2={xC} y2={Y + 44} className="sensor-line" /><text x={xC} y={Y + 58} textAnchor="middle" className="tiny">camera</text>
          </> : <>
            <polygon points={`${xS},${Y} ${xO},${Y - hB} ${xC + shift * 8},${Y} ${xO},${Y + hB}`} className="inf-beam" />
            {filter && <rect x={(xO + xC) / 2 - 4} y={Y - 30} width={8} height={60} className="filter-box" />}
            <line x1={xC} y1={Y - 44} x2={xC} y2={Y + 44} className="sensor-line" /><text x={xC} y={Y + 58} textAnchor="middle" className="tiny">intermediate image 160 mm away{filter ? ` (moved ${fmt(shift, 2)} mm)` : ''}</text>
          </>}
        </svg>
        <figcaption>{sys === 'infinity' ? 'Each point of the sample leaves the objective as a parallel beam; the tube lens focuses those beams onto the camera. The space between them can hold filters, beamsplitters and DIC prisms without moving the focus, and its length can change.' : 'An older finite objective forms the image itself, 160 mm away. Anything put in the converging beam shifts the focus and adds spherical aberration, so extra optics need correcting lenses.'} <span className="fig-kind">Schematic; heights exaggerated.</span></figcaption>
      </figure>
      <table className="calc-table">
        <tbody>
          {sys === 'infinity' ? <>
            <tr><td>Objective focal length f<sub>obj</sub> = f<sub>tube, design</sub>/M</td><td>{fmt(fObj, 3)} mm</td></tr>
            <tr><td>Actual magnification M = f<sub>tube, used</sub>/f<sub>obj</sub></td><td><b>{fmt(Meff, 3)}×</b> {fU !== fD ? `(not ${M}×: the tube lens does not match)` : ''}</td></tr>
            <tr><td>Beam diameter at the back aperture 2·NA·f<sub>obj</sub> (NA {na})</td><td>{fmt(2 * beamR, 3)} mm</td></tr>
            <tr><td>Light kept at the edge of a 22 mm field</td><td className={vign < 0.95 ? 'bad' : 'good'}>{fmt(vign * 100, 3)}% {vign < 0.95 ? '(vignetting: shorten the infinity space or use a larger tube lens)' : ''}</td></tr>
            <tr><td>Focus shift from the filter</td><td>none (parallel beam)</td></tr>
          </> : <>
            <tr><td>Magnification</td><td>{M}× at the 160 mm image (mechanical tube length)</td></tr>
            <tr><td>Focus shift from the filter</td><td className={filter ? 'bad' : ''}>{filter ? `${fmt(shift, 3)} mm, plus spherical aberration` : '—'}</td></tr>
          </>}
        </tbody>
      </table>
      <p className="note">Modern microscopes are infinity-corrected: the engraved magnification assumes the manufacturer's tube lens (Nikon, Leica, Thorlabs 200 mm; Olympus/Evident 180 mm; Zeiss 165 mm). On another brand's tube lens the magnification is scaled by the ratio of the tube-lens focal lengths, and some brands also correct lateral color in the tube lens, so mixed systems can show color fringes. <Kind k="exact" /> for the magnification (paraxial); vignetting uses a 30 mm tube-lens clear aperture.</p>
    </div>
  );
}
