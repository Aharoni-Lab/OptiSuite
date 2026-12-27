/**
 * The core equations of a microscope, evaluated live, and the brightness budget that explains
 * "collection ∝ NA²" and "epi-fluorescence brightness ∝ NA⁴/M²".
 */
import { useMemo, useState } from 'react';
import { Kind, Slider, Tex } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { MEDIA, brightnessBudget, collectionFraction, collectionSmallAngle, halfAngle } from './physics';

export function EquationSheet() {
  const [na, setNa] = useState(1.4);
  const [n, setN] = useState<number>(MEDIA.oil);
  const [lambda, setLambda] = useState(520);
  const naOk = Math.min(na, 0.995 * n);
  const um = lambda / 1000;
  const alpha = halfAngle(naOk, n) * 180 / Math.PI;
  const rows: { q: string; tex: string; v: string; note: string }[] = [
    { q: 'Numerical aperture', tex: 'NA = n\\sin\\alpha', v: `${naOk.toFixed(2)} (α = ${alpha.toFixed(1)}°)`, note: 'n: index between lens and sample; α: half-angle of the cone the objective accepts.' },
    { q: 'Lateral resolution (Rayleigh)', tex: 'd_{xy} = \\dfrac{0.61\\,\\lambda}{NA}', v: `${(0.61 * um / naOk * 1000).toFixed(0)} nm`, note: 'Distance from the center of the Airy disk to its first dark ring: two points this far apart are just resolved.' },
    { q: 'Lateral resolution (Abbe)', tex: 'd = \\dfrac{\\lambda}{2\\,NA}', v: `${(um / (2 * naOk) * 1000).toFixed(0)} nm`, note: 'The finest grating period the objective can pass (the cutoff frequency 2NA/λ).' },
    { q: 'Lateral FWHM of the PSF', tex: '\\mathrm{FWHM}_{xy} \\approx \\dfrac{0.51\\,\\lambda}{NA}', v: `${(0.51 * um / naOk * 1000).toFixed(0)} nm`, note: 'Width of a single bead’s image at half its peak: what you measure.' },
    { q: 'Axial resolution', tex: 'd_z \\approx \\dfrac{2\\,n\\,\\lambda}{NA^2}', v: `${(2 * n * um / naOk ** 2 * 1000).toFixed(0)} nm`, note: 'Distance from focus to the first axial minimum (widefield). Falls as 1/NA²: much faster than the lateral one.' },
    { q: 'Axial FWHM (high-NA form)', tex: '\\mathrm{FWHM}_z \\approx \\dfrac{0.88\\,\\lambda}{n-\\sqrt{n^2-NA^2}}', v: `${(0.88 * um / (n - Math.sqrt(n * n - naOk * naOk)) * 1000).toFixed(0)} nm`, note: 'Holds at high NA too; for small NA it reduces to ≈ 1.77nλ/NA².' },
    { q: 'Light collected', tex: '\\eta = \\dfrac{1-\\cos\\alpha}{2} \\approx \\dfrac{NA^2}{4n^2}', v: `${(100 * collectionFraction(naOk, n)).toFixed(1)}% (≈ ${(100 * collectionSmallAngle(naOk, n)).toFixed(1)}%)`, note: 'Fraction of an isotropic emitter’s photons inside the cone. The NA² form holds at small angles.' },
    { q: 'Epi-fluorescence brightness', tex: 'B \\propto \\dfrac{NA^4}{M^2}', v: '', note: 'Excitation ∝ NA², collection ∝ NA², image spread over M². See the budget below.' },
    { q: 'Nyquist pixel at the sample', tex: '\\Delta x \\le \\dfrac{\\lambda}{4\\,NA}', v: `${(um / (4 * naOk) * 1000).toFixed(0)} nm`, note: 'Two samples per period of the finest frequency the objective passes.' },
  ];
  return (
    <div className="demo micro">
      <div className="cols cols-3">
        <Slider label="NA" value={naOk} min={0.1} max={1.49} step={0.01} onChange={setNa} />
        <Slider label="Medium index n" value={n} min={1} max={1.52} step={0.001} onChange={setN} />
        <Slider label="Wavelength λ" value={lambda} min={400} max={700} step={5} unit="nm" onChange={setLambda} />
      </div>
      {na > 0.995 * n && <p className="warn">NA cannot exceed n: the cone would need sin α &gt; 1. Clamped to {naOk.toFixed(2)}.</p>}
      <table className="calc-table eq-table">
        <tbody>
          {rows.map((r) => <tr key={r.q}><td><b>{r.q}</b><div className="eq-note">{r.note}</div></td><td className="eq-cell"><Tex>{r.tex}</Tex></td><td className="num">{r.v}</td></tr>)}
        </tbody>
      </table>
      <p className="note">Prefactors depend on the criterion (Rayleigh, Sparrow, FWHM) and assume scalar, aberration-free optics; confocal pinholes improve both lateral and axial values by up to ~√2. <Kind k="approx" /></p>
    </div>
  );
}

/** Why NA² (collection) and NA⁴/M² (epi brightness): three stacked factors with pictures. */
export function BrightnessBudget() {
  const [na, setNa] = useState(0.75);
  const [mag, setMag] = useState(20);
  const ref = brightnessBudget(0.3, 10), b = brightnessBudget(na, mag);
  const nas = useMemo(() => Array.from({ length: 140 }, (_, i) => 0.01 + i * 0.01).filter((v) => v < 1.0), []);
  const factor = (x: number) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toFixed(2));
  const a = Math.asin(Math.min(0.99, na)); // drawn in air-like units
  const cone = (cx: number, cy: number, len: number, up: boolean, cls: string) => {
    const h = up ? -len : len, w = Math.min(50, len * Math.tan(a)); // fixed height, width capped to its column
    return <polygon points={`${cx},${cy} ${cx - w},${cy + h} ${cx + w},${cy + h}`} className={cls} />;
  };
  const sq = 4 + 60 * (mag / 100); // side ∝ M, area ∝ M²
  return (
    <div className="demo micro">
      <div className="cols cols-2">
        <Slider label="NA" value={na} min={0.1} max={0.98} step={0.01} onChange={setNa} />
        <Slider label="Magnification M" value={mag} min={4} max={100} step={1} unit="×" onChange={setMag} />
      </div>
      <figure className="fig">
        <svg viewBox="-8 0 348 150" role="img" aria-label="Three factors of fluorescence brightness: excitation cone, collection cone, and image magnification">
          <g transform="translate(0 0)">
            <text x={56} y={12} textAnchor="middle" className="fig-title">① excitation</text>
            {cone(56, 104, 64, true, 'bb-ex')}
            <circle cx={56} cy={104} r={4} className="emitter" />
            <text x={56} y={124} textAnchor="middle" className="tiny">light converges from a cone:</text>
            <text x={56} y={135} textAnchor="middle" className="tiny">irradiance ∝ NA² → ×{factor(b.excitation / ref.excitation)}</text>
          </g>
          <g>
            <text x={170} y={12} textAnchor="middle" className="fig-title">② collection</text>
            {cone(170, 104, 64, true, 'bb-col')}
            {Array.from({ length: 28 }, (_, k) => { const t = (k / 28) * 2 * Math.PI; return <line key={k} x1={170} y1={104} x2={170 + 26 * Math.sin(t)} y2={104 - 26 * Math.cos(t)} className={Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) <= a ? 'bb-ph in' : 'bb-ph'} />; })}
            <circle cx={170} cy={104} r={4} className="emitter" />
            <text x={170} y={124} textAnchor="middle" className="tiny">fraction caught ≈ NA²/4</text>
            <text x={170} y={135} textAnchor="middle" className="tiny">→ ×{factor(b.collection / ref.collection)}</text>
          </g>
          <g>
            <text x={284} y={12} textAnchor="middle" className="fig-title">③ magnification</text>
            <rect x={284 - sq / 2} y={70 - sq / 2} width={sq} height={sq} className="bb-img" />
            <rect x={282} y={68} width={4} height={4} className="bb-obj" />
            <text x={284} y={124} textAnchor="middle" className="tiny">same light spread over M²</text>
            <text x={284} y={135} textAnchor="middle" className="tiny">→ ×{factor(b.spread / ref.spread)}</text>
          </g>
        </svg>
        <figcaption>Image brightness per camera pixel, relative to a 10×/0.30 objective: <b>×{factor(b.total / ref.total)}</b> = {factor(b.excitation / ref.excitation)} × {factor(b.collection / ref.collection)} × {factor(b.spread / ref.spread)}. <span className="fig-kind">Schematic.</span></figcaption>
      </figure>
      <div className="micro-2col">
        <LinePlot height={180} xLabel="NA (in air, n = 1)" yLabel="photons collected (%)" series={[
          { x: nas, y: nas.map((v) => 100 * collectionFraction(v, 1)), label: 'exact (1 − cos α)/2', color: '#22a35a', width: 2.2 },
          { x: nas, y: nas.map((v) => 100 * collectionSmallAngle(v, 1)), label: 'small-angle NA²/4', color: '#d9532c', dash: '4 3' },
        ]} vlines={[{ x: na, color: 'var(--muted)' }]} legend="tl" />
        <div className="grin-why">
          <p><b>Why NA².</b> A cone of small half-angle α cuts a cap of area ≈ πα² out of the sphere around the emitter (radius 1), and the whole sphere is 4π. So the fraction is α²/4, and α ≈ sin α = NA (in air). The exact cap is 2π(1 − cos α), which grows faster at large angles: the curves part above NA ≈ 0.5.</p>
          <p><b>Why NA⁴ in epi-fluorescence.</b> The objective is also the condenser. With Köhler illumination it sends light into the field from a cone of the same NA; by the brightness (étendue) theorem, the irradiance it can deliver is ∝ NA². The dye then emits in proportion, and the collection adds another NA². In transmitted light only one factor applies: brightness ∝ NA²/M².</p>
        </div>
      </div>
      <p className="note">The budget assumes a source that fills the objective’s étendue (LED or lamp in Köhler illumination). With a laser focused to a spot, the excitation factor instead depends on spot size. <Kind k="approx" /></p>
    </div>
  );
}
