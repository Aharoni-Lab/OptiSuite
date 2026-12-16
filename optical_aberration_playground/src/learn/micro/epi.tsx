/**
 * The epi-fluorescence microscope: excitation and emission share the objective and are separated by
 * color. Click a part, or step along the light path; remove the emission filter to see why it is there;
 * switch to transmitted brightfield for comparison.
 */
import { useState, type KeyboardEvent } from 'react';
import { Segmented } from '../../ui/controls';

type Part = 'source' | 'collector' | 'exf' | 'dichroic' | 'objective' | 'sample' | 'emf' | 'tube' | 'camera' | 'lamp' | 'condenser';
const INFO: Record<Part, { name: string; text: string }> = {
  source: { name: 'Light source', text: 'An LED, arc lamp or laser supplies excitation light. "Epi" means "from above/on the same side": the light reaches the sample through the objective itself.' },
  collector: { name: 'Collector and field stop', text: 'Lenses image the source into the objective’s back aperture (Köhler illumination), so the field is lit evenly; a field stop sets the illuminated area.' },
  exf: { name: 'Excitation filter', text: 'Passes only the band that excites the dye (for GFP ~470/40 nm) and blocks the rest of the source spectrum.' },
  dichroic: { name: 'Dichroic mirror', text: 'At 45°: reflects the short (blue) wavelengths down into the objective and transmits the longer (green) fluorescence up to the camera. It is a color-selective beamsplitter.' },
  objective: { name: 'Objective', text: 'Works twice: as the condenser that focuses excitation onto the sample, and as the lens that collects the fluorescence. That is why brightness rises as NA⁴.' },
  sample: { name: 'Sample', text: 'Dye molecules absorb blue and emit green in all directions. Most of the excitation light passes through the sample and away; only a little is scattered or reflected back.' },
  emf: { name: 'Emission (barrier) filter', text: 'Blocks any excitation light that leaks through the dichroic. The fluorescence is often 10⁴–10⁶ times weaker than the excitation, so even 0.1% leakage would swamp it.' },
  tube: { name: 'Tube lens', text: 'Forms the image of the sample on the camera; with the objective it sets the magnification.' },
  camera: { name: 'Camera', text: 'Records the whole field at once (widefield). In a confocal or two-photon microscope a scanned spot and a point detector replace it.' },
  lamp: { name: 'Transmitted-light lamp', text: 'Brightfield, phase contrast and DIC light the sample from below; the light that passes through is collected. No dichroic or filters needed.' },
  condenser: { name: 'Condenser', text: 'Focuses transmitted light onto the sample; its aperture controls contrast and resolution in brightfield (Köhler illumination).' },
};
const PATH_EPI: Part[] = ['source', 'collector', 'exf', 'dichroic', 'objective', 'sample', 'objective', 'dichroic', 'emf', 'tube', 'camera'];
const PATH_TRANS: Part[] = ['lamp', 'condenser', 'sample', 'objective', 'tube', 'camera'];

export function EpiFluorescence() {
  const [mode, setMode] = useState<'epi' | 'trans'>('epi');
  const [part, setPart] = useState<Part>('dichroic');
  const [step, setStep] = useState(-1);
  const [noEm, setNoEm] = useState(false);
  const path = mode === 'epi' ? PATH_EPI : PATH_TRANS;
  const p = (id: Part) => ({
    className: `ms-part ${part === id ? 'on' : ''}`, tabIndex: 0, role: 'button', 'aria-label': INFO[id].name,
    onClick: () => { setPart(id); setStep(-1); },
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') setPart(id); },
  });
  const next = () => { const s = (step + 1) % path.length; setStep(s); setPart(path[s]); };
  const epi = mode === 'epi';
  const emissionPhase = epi && step >= 6;
  const cx = 150; // optical axis
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={mode} onChange={(m) => { setMode(m); setStep(-1); setPart(m === 'epi' ? 'dichroic' : 'lamp'); }} options={[{ value: 'epi', label: 'Epi-fluorescence' }, { value: 'trans', label: 'Transmitted brightfield' }]} />
        <button className="btn" onClick={next}>{step < 0 ? 'Follow the light ▸' : `Step ${step + 1}/${path.length} ▸`}</button>
        {epi && <label className="ctl check"><input type="checkbox" checked={noEm} onChange={(e) => setNoEm(e.target.checked)} /> Remove emission filter</label>}
      </div>
      <div className="micro-2col">
        <figure className="fig tall">
          <svg viewBox="0 0 300 330" role="img" aria-label="Light path of an epi-fluorescence microscope; click a part">
            {/* camera, tube lens, emission filter */}
            <g {...p('camera')}><rect x={cx - 34} y={6} width={68} height={18} /><text x={cx + 42} y={19} className="tiny">camera</text></g>
            <g {...p('tube')}><ellipse cx={cx} cy={56} rx={30} ry={5} /><text x={cx + 42} y={59} className="tiny">tube lens</text></g>
            {epi && <g {...p('emf')} opacity={noEm ? 0.25 : 1}><rect x={cx - 24} y={88} width={48} height={6} /><text x={cx + 42} y={94} className="tiny">emission filter{noEm ? ' (removed)' : ''}</text></g>}
            {/* filter cube */}
            {epi && <rect x={cx - 34} y={110} width={68} height={68} className="cube" />}
            {epi && <g {...p('dichroic')}><line x1={cx - 28} y1={172} x2={cx + 28} y2={116} strokeWidth={4} /><text x={cx - 40} y={148} textAnchor="end" className="tiny">dichroic</text></g>}
            {epi && <g {...p('exf')}><rect x={cx + 40} y={136} width={6} height={20} /><text x={cx + 52} y={170} className="tiny">ex. filter</text></g>}
            {epi && <g {...p('collector')}><ellipse cx={cx + 82} cy={146} rx={5} ry={18} /><text x={cx + 66} y={124} className="tiny">collector</text></g>}
            {epi && <g {...p('source')}><rect x={cx + 106} y={134} width={26} height={24} rx={4} /><text x={cx + 104} y={176} className="tiny">source</text></g>}
            {/* objective, sample */}
            <g {...p('objective')}><path d={`M${cx - 30},196 L${cx + 30},196 L${cx + 18},244 L${cx - 18},244 Z`} /><text x={cx + 42} y={222} className="tiny">objective</text></g>
            <g {...p('sample')}><rect x={cx - 60} y={258} width={120} height={8} /><text x={cx + 64} y={265} className="tiny">sample</text></g>
            {!epi && <g {...p('condenser')}><path d={`M${cx - 26},300 L${cx + 26},300 L${cx + 14},276 L${cx - 14},276 Z`} /><text x={cx + 32} y={292} className="tiny">condenser</text></g>}
            {!epi && <g {...p('lamp')}><circle cx={cx} cy={318} r={9} /><text x={cx + 16} y={322} className="tiny">lamp</text></g>}
            {/* light */}
            <g pointerEvents="none">
              {epi ? <>
                <path d={`M${cx + 106},146 L${cx},146 L${cx},252`} className={`epi-ex ${step >= 0 && step < 6 ? 'pulse-on' : ''}`} />
                <path d={`M${cx - 18},244 L${cx - 6},256 M${cx + 18},244 L${cx + 6},256`} className="epi-ex thin" />
                {[-12, 0, 12].map((d) => <path key={d} d={`M${cx + d * 0.3},254 L${cx + d},196 L${cx + d},${noEm ? 24 : 92}`} className={`epi-em ${emissionPhase ? 'pulse-on' : ''}`} />)}
                <path d={`M${cx - 2},254 L${cx - 2},${noEm ? 24 : 94}`} className="epi-leak" opacity={noEm ? 0.9 : 0.5} />
                <path d={`M${cx},266 L${cx},300`} className="epi-ex fade" />
                <text x={cx - 6} y={312} textAnchor="end" className="tiny">most excitation passes on, away</text>
                {[0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx={cx - 40 + k * 16} cy={262} r={2.2} className="dye" />)}
              </> : <>
                {[-10, 0, 10].map((d) => <path key={d} d={`M${cx + d * 0.5},310 L${cx + d},262 L${cx + d},196 L${cx + d * 0.6},56 L${cx},24`} className="trans-ray" />)}
              </>}
            </g>
          </svg>
          <figcaption>{epi ? <>Blue: excitation. Green: fluorescence. Purple: excitation scattered back toward the camera{noEm ? ', now reaching it.' : ', stopped by the emission filter.'}</> : <>White light passes through the sample from below; contrast comes from absorption (stains) or, with phase contrast or DIC, from phase.</>} Click a part. <span className="fig-kind">Schematic, not to scale.</span></figcaption>
        </figure>
        <div className="ms-info">
          <h4>{step >= 0 && <span className="step-n">{step + 1}.</span>} {INFO[part].name}</h4>
          <p>{INFO[part].text}</p>
          {epi && noEm && <p className="warn">Without the emission filter the camera sees the back-scattered excitation as a bright haze: with fluorescence ~10⁵× weaker than the excitation, a 1% reflection is a thousand times brighter than the signal.</p>}
        </div>
      </div>
    </div>
  );
}
