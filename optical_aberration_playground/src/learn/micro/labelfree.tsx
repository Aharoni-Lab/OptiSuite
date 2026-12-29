/**
 * Seeing transparent cells without labels (brightfield, darkfield, Zernike phase contrast, DIC), computed
 * by 2D Fourier optics; and a map of the rest of optical microscopy.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { N, contrastImage, imageContrast, type ContrastMode } from './contrast';
import { useLearn } from '../learnStore';
import { chNum } from '../chapters';
import { chapterOfSection } from '../sections';

const TEXT: Record<Exclude<ContrastMode, 'phase'>, { name: string; trick: string; look: string }> = {
  brightfield: { name: 'Brightfield', trick: 'Nothing: collect the light that passes through.', look: 'A transparent cell only shifts the phase of the light, and a camera records intensity, so the cell is nearly invisible. Biologists stain fixed cells, or close the condenser aperture (gaining contrast at the cost of resolution).' },
  darkfield: { name: 'Darkfield', trick: 'Block the undiffracted (zero-order) light so only light the sample scatters reaches the camera.', look: 'Edges and small particles glow on a black background. Great for detecting tiny scatterers, but the image is not proportional to the phase.' },
  zernike: { name: 'Phase contrast (Zernike)', trick: 'A phase ring in the objective delays the undiffracted light by a quarter wave and dims it, so it interferes with the diffracted light and turns phase into brightness.', look: 'Thicker, denser parts (nucleus) look darker, with a bright halo at edges: the classic look of live-cell culture images. Nobel Prize 1953.' },
  dic: { name: 'DIC (Nomarski)', trick: 'Prisms split the light into two copies sheared by a fraction of the resolution, then recombine them: the image shows the phase difference between neighbors, the phase gradient.', look: 'A pseudo-3D relief, as if lit from one side. Thin optical sections and no halo, but orientation-dependent and needs glass, not plastic, dishes.' },
};

export function LabelFreeLab() {
  const [mode, setMode] = useState<Exclude<ContrastMode, 'phase'>>('brightfield');
  const [phaseMax, setPhaseMax] = useState(0.5);
  const [cutoff, setCutoff] = useState(40);
  const [bias, setBias] = useState(90);
  const phase = useMemo(() => contrastImage({ mode: 'phase', phaseMax, cutoff }), [phaseMax]);
  const img = useMemo(() => contrastImage({ mode, phaseMax, cutoff, bias: (bias * Math.PI) / 180 }), [mode, phaseMax, cutoff, bias]);
  const c = imageContrast(img);
  const [lo, hi] = mode === 'brightfield' ? [Math.min(c.min, 0.5), Math.max(c.max, 1.2)] : [c.min, c.max];
  const t = TEXT[mode];
  return (
    <div className="demo micro">
      <Segmented small value={mode} onChange={setMode} options={[{ value: 'brightfield', label: 'Brightfield' }, { value: 'darkfield', label: 'Darkfield' }, { value: 'zernike', label: 'Phase contrast' }, { value: 'dic', label: 'DIC' }]} />
      <div className="cols cols-3">
        <Slider label="Cell phase delay (max)" value={phaseMax} min={0.05} max={2} step={0.01} unit="rad" onChange={setPhaseMax} />
        <Slider label="Objective NA (pupil cutoff)" value={cutoff} min={8} max={60} step={1} onChange={setCutoff} />
        {mode === 'dic' && <Slider label="DIC bias" value={bias} min={0} max={180} step={5} unit="°" onChange={setBias} />}
      </div>
      <div className="lf-row">
        <div className="lf-tile">
          <Heatmap data={phase} nx={N} ny={N} cmap="viridis" vmin={0} vmax={Math.max(1e-6, 1.3 * phaseMax)} colorbar={false} axes={false} origin="upper" maxWidth={240} />
          <span>What is there: the phase delay (a transparent cell)</span>
        </div>
        <div className="lf-tile">
          <Heatmap data={img} nx={N} ny={N} cmap="gray" vmin={lo} vmax={hi} colorbar={false} axes={false} origin="upper" maxWidth={240} />
          <span>What the camera sees: {t.name}{mode === 'brightfield' ? ' (same gray scale as a bright, absorbing image)' : ''}</span>
        </div>
        <figure className="fig lf-fourier">
          <svg viewBox="0 0 120 120" role="img" aria-label={`What the ${t.name} method does in the objective's back focal plane`}>
            <circle cx={60} cy={56} r={48} className="lf-pupil" />
            {mode !== 'darkfield' && <circle cx={60} cy={60} r={6} className={mode === 'zernike' ? 'lf-dc ring' : 'lf-dc'} />}
            {mode === 'darkfield' && <circle cx={60} cy={60} r={8} className="lf-stop" />}
            {mode === 'dic' && <><circle cx={56} cy={64} r={5} className="lf-dc" opacity={0.6} /><circle cx={64} cy={56} r={5} className="lf-dc" opacity={0.6} /></>}
            {[[30, 40], [86, 70], [44, 88], [78, 30], [26, 70], [92, 46]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.5} className="lf-diff" />)}
            <text x={60} y={116} textAnchor="middle" className="tiny">back focal plane</text>
          </svg>
          <figcaption>Center: undiffracted light. Dots: light diffracted by the cell. {mode === 'darkfield' ? 'Center blocked.' : mode === 'zernike' ? 'Center delayed λ/4 and dimmed by the phase ring.' : mode === 'dic' ? 'Two sheared copies.' : 'Untouched.'}</figcaption>
        </figure>
      </div>
      <div className="mode-card"><b>{t.name}.</b> <i>The trick:</i> {t.trick}<br />{t.look}</div>
      <p className="note">Image contrast (max − min relative to the mean): <b>{(100 * c.rms).toFixed(0)}%</b>. Simulated with coherent on-axis illumination through a circular pupil, a 128 × 128 field and a phase-ring attenuation of 0.3. Real microscopes use annular or extended illumination, which changes halos and resolution. <Kind k="numerical" /></p>
    </div>
  );
}

interface Item { name: string; text: string; link?: string }
const MAP: { group: string; items: Item[] }[] = [
  { group: 'Contrast without labels', items: [
    { name: 'Brightfield, darkfield, phase contrast, DIC', text: 'Turning absorption, scattering or phase into brightness.', link: 'labelfree' },
    { name: 'Polarization microscopy', text: 'Between crossed polarizers, ordered structures (birefringent fibers, crystals, spindles) light up.' },
    { name: 'Quantitative phase imaging, holography', text: 'Interferometry measures the phase delay itself, giving dry mass and thickness of cells without labels.' },
  ] },
  { group: 'Fluorescence imaging', items: [
    { name: 'Widefield epi-fluorescence', text: 'Whole field lit through the objective, imaged on a camera.', link: 'epi' },
    { name: 'Confocal, spinning disk', text: 'Pinholes reject out-of-focus light; spinning disks use thousands at once for speed.', link: 'confocal-pinhole' },
    { name: 'Two- and three-photon', text: 'Nonlinear excitation only at the focus, deep in scattering tissue.', link: 'photons' },
    { name: 'Light sheet, TIRF', text: 'Light only the plane (or the 200 nm layer) you image.', link: 'light-sheet' },
    { name: 'Lattice light sheet', text: 'A thin sheet made of interfering waves: gentle 3D movies of living cells.', link: 'lattice-light-sheet' },
    { name: 'Miniscopes, endoscopes', text: 'Microscopes small enough to wear or to insert, often with GRIN optics.', link: 'miniscope' },
  ] },
  { group: 'Beyond the diffraction limit', items: [
    { name: 'SIM, STED, PALM/STORM, MINFLUX, expansion', text: 'Switch molecules, pattern the light, or enlarge the sample.', link: 'superres' },
  ] },
  { group: 'Measuring molecules', items: [
    { name: 'FRET, BRET', text: 'Distances of 2–10 nm from energy transfer.', link: 'fret' },
    { name: 'FLIM', text: 'Fluorescence lifetime (ns) maps the environment and FRET independent of concentration; needs fast detectors (SPAD, hybrid PMT).' },
    { name: 'FCS, FRAP', text: 'Fluctuations or recovery after bleaching measure diffusion, binding and concentration.' },
    { name: 'Calcium and voltage imaging', text: 'Genetically encoded indicators turn neural activity into brightness changes.' },
  ] },
  { group: 'Label-free nonlinear and spectral', items: [
    { name: 'SHG / THG', text: 'Second and third harmonic generation image collagen, myelin and interfaces with no dye.' },
    { name: 'Raman, CARS, SRS', text: 'Molecular vibrations give chemical contrast (lipids, proteins, drugs).' },
    { name: 'Autofluorescence (NADH, FAD)', text: 'Intrinsic fluorophores report metabolism.' },
  ] },
  { group: 'Computation and correction', items: [
    { name: 'Deconvolution', text: 'Undo the known PSF blur computationally, especially in widefield 3D stacks.', link: 'deconvolution' },
    { name: 'Adaptive optics', text: 'Measure and cancel sample-induced aberrations with a deformable mirror (the Zernike modes of this course).', link: 'adaptive' },
    { name: 'Light-field, Fourier ptychography', text: 'Record more than one image’s worth of information and reconstruct 3D or high resolution.' },
    { name: 'OCT', text: 'Low-coherence interferometry gives depth sections in tissue such as the retina.' },
  ] },
  { group: 'Practicalities', items: [
    { name: 'Köhler illumination', text: 'Image the source into the back aperture and the field stop onto the sample: even illumination, adjustable contrast.', link: 'kohler' },
    { name: 'Photobleaching and phototoxicity', text: 'Every excitation photon can destroy a dye or harm a cell: the photon budget is finite.' },
    { name: 'Refractive-index mismatch, clearing', text: 'Imaging aqueous tissue with oil lenses adds depth-dependent spherical aberration; clearing makes tissue transparent and matched.' },
    { name: 'Sampling and noise', text: 'Nyquist pixels and the right detector keep what the optics deliver.', link: 'nyquist' },
  ] },
];

export function MicroscopyMap() {
  const [open, setOpen] = useState<string | null>(null);
  const goPage = useLearn((s) => s.go);
  const go = (id: string) => { const c = chapterOfSection(id); if (c) goPage({ kind: 'chapter', id: c, section: id }); };
  return (
    <div className="micro-map">
      {MAP.map((g) => (
        <div key={g.group} className="mm-group">
          <h4>{g.group}</h4>
          {g.items.map((it) => (
            <div key={it.name} className={`mm-item ${open === it.name ? 'open' : ''}`}>
              <button className="mm-name" aria-expanded={open === it.name} onClick={() => setOpen(open === it.name ? null : it.name)}>{it.name}{it.link ? <span className="mm-here"> · Ch. {chNum(chapterOfSection(it.link) ?? 'microscopy')}</span> : ''}</button>
              {open === it.name && <div className="mm-text">{it.text} {it.link && <button className="linklike" onClick={() => go(it.link!)}>Go to the section →</button>}</div>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
