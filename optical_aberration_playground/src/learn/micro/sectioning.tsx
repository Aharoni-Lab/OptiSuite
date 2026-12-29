/**
 * the microscopy chapter, part 3: types of microscopes as answers to one problem — light from out-of-focus planes.
 * The same thick sample of beads is imaged by each modality: which depths are excited, which are
 * detected, the resulting image, and the signal from a thin layer versus defocus.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { layerSignal, rng, type Modality } from './physics';

const P = { zR: 1.2, sheet: 2.5, tirfDepth: 0.15 };
const THICK = 40; // µm

const INFO: Record<Modality, { name: string; how: string; good: string; cost: string }> = {
  widefield: { name: 'Widefield (epi-fluorescence)', how: 'The whole field is lit at once and imaged onto a camera.', good: 'fast, simple, gentle per pixel, best photon efficiency', cost: 'no optical sectioning: out-of-focus light adds a blurry background' },
  confocal: { name: 'Confocal (point scanning)', how: 'A focused spot scans the sample; a pinhole in an image plane passes light from the focus and blocks light from other depths.', good: 'optical sections, 3D stacks', cost: 'slower (one point at a time), and the whole cone is excited: out-of-focus dye bleaches even though its light is rejected' },
  twophoton: { name: 'Two-photon (multiphoton)', how: 'A pulsed infrared laser excites only where two photons arrive together: at the focus, where intensity is highest (signal ∝ I²). No pinhole needed.', good: 'sectioning by excitation, deep in scattering tissue, no out-of-focus bleaching', cost: 'expensive femtosecond laser, slower scanning, heating at high power' },
  lightsheet: { name: 'Light-sheet (SPIM)', how: 'A thin sheet of light enters from the side and lights only the focal plane, which a perpendicular objective images onto a camera.', good: 'sectioning with camera speed and very low photodamage: ideal for live embryos and cleared tissue', cost: 'needs side access to the sample; sheet thickness and stripe artifacts' },
  tirf: { name: 'TIRF (total internal reflection)', how: 'A beam hits the coverslip beyond the critical angle and reflects; only an evanescent field reaching ~100–200 nm into the sample excites fluorescence.', good: 'superb contrast for membranes and single molecules at the coverslip', cost: 'only the first ~200 nm: nothing deeper is visible' },
};

interface Bead { x: number; z: number; y: number }

export function SectioningLab() {
  const [mode, setMode] = useState<Modality>('widefield');
  const [focus, setFocus] = useState(18);
  const beads = useMemo<Bead[]>(() => { const r = rng(21); return Array.from({ length: 110 }, (_, i) => ({ x: 4 + r() * 66, z: i < 8 ? 0.05 * r() : r() * (THICK - 1), y: r() })); }, []);
  const sx = 4.4, sz = 4; // px per µm in the side view
  const X = (x: number) => 14 + x * sx, Zp = (z: number) => 196 - z * sz;
  const dz = (z: number) => (mode === 'tirf' ? z : z - focus);
  const excitation = (z: number) => (mode === 'widefield' || mode === 'confocal' ? 1 : layerSignal(mode, dz(z), P));
  const detected = (z: number) => layerSignal(mode, dz(z), P);
  const rows = Array.from({ length: 40 }, (_, i) => i + 0.5);
  const zsAll = useMemo(() => Array.from({ length: 241 }, (_, i) => -15 + i * 0.125), []);
  const zsTirf = useMemo(() => Array.from({ length: 201 }, (_, i) => i * 0.005), []);
  const zs = mode === 'tirf' ? zsTirf : zsAll;
  const info = INFO[mode];
  const inPlane = beads.filter((b) => detected(b.z) > 0.5).length;
  return (
    <div className="demo micro">
      <Segmented small value={mode} onChange={setMode} options={[{ value: 'widefield', label: 'Widefield' }, { value: 'confocal', label: 'Confocal' }, { value: 'twophoton', label: 'Two-photon' }, { value: 'lightsheet', label: 'Light sheet' }, { value: 'tirf', label: 'TIRF' }]} />
      {mode !== 'tirf' && <Slider label="Focal plane depth" value={focus} min={1} max={THICK - 1} step={0.5} unit="µm" onChange={setFocus} />}
      <div className="micro-2col">
        <figure className="fig">
          <svg viewBox="0 0 354 232" role="img" aria-label={`Side view of a thick sample: which depths ${info.name} excites and detects`}>
            {rows.map((z) => <rect key={z} x={14} y={Zp(z) - sz / 2} width={70 * sx} height={sz + 0.3} className="exc-row" opacity={0.55 * excitation(z)} />)}
            <rect x={14} y={Zp(THICK)} width={70 * sx} height={THICK * sz} className="sample-box" />
            <line x1={4} y1={196} x2={336} y2={196} className="coverslip" />
            <text x={336} y={192} textAnchor="end" className="tiny">coverslip</text>
            {mode !== 'tirf' && <><line x1={14} y1={Zp(focus)} x2={322} y2={Zp(focus)} className="focal-line" /><text x={326} y={Zp(focus) + 3} className="tiny">focus</text></>}
            {mode === 'confocal' && <polygon points={`${X(35) - 70},214 ${X(35)},${Zp(focus)} ${X(35) + 70},214`} className="exc-cone" />}
            {mode === 'twophoton' && <><polygon points={`${X(35) - 70},214 ${X(35)},${Zp(focus)} ${X(35) + 70},214`} className="ir-cone" /><ellipse cx={X(35)} cy={Zp(focus)} rx={5} ry={9} className="tp-spot" /></>}
            {mode === 'lightsheet' && <><polygon points={`0,${Zp(focus) - 14} 14,${Zp(focus) - 5} 14,${Zp(focus) + 5} 0,${Zp(focus) + 14}`} className="sheet-in" /><text x={2} y={Zp(focus) - 18} className="tiny">sheet</text></>}
            {mode === 'tirf' && <><line x1={60} y1={228} x2={150} y2={197} className="tirf-beam" /><line x1={150} y1={197} x2={240} y2={228} className="tirf-beam" /><text x={244} y={226} className="tiny">totally reflected</text></>}
            {beads.map((b, i) => {
              const e = excitation(b.z), d = detected(b.z);
              return <circle key={i} cx={X(b.x)} cy={Zp(b.z)} r={2.6} className={d > 0.25 ? 'bead on' : e > 0.25 ? 'bead lit' : 'bead off'} opacity={d > 0.25 ? 0.4 + 0.6 * d : 1} />;
            })}
            <path d="M120,232 Q170,206 220,232" className="obj-front" />
            <text x={170} y={230} textAnchor="middle" className="tiny">objective</text>
            <line x1={300} y1={Zp(THICK) + 2} x2={300} y2={Zp(THICK - 10) + 2} className="scalebar" /><text x={304} y={Zp(THICK - 5) + 5} className="tiny">10 µm</text>
          </svg>
          <figcaption>Side view. Shading: where the light excites the dye (summed over the scan). <span className="k-on">●</span> detected · <span className="k-lit">○</span> excited but its light rejected · <span className="k-off">●</span> dark. {mode === 'confocal' ? 'The confocal excites the whole depth; the pinhole only throws the out-of-focus light away, so that dye still bleaches.' : ''} <span className="fig-kind">Schematic; depth to scale.</span></figcaption>
        </figure>
        <figure className="fig sq">
          <svg viewBox="0 0 200 200" role="img" aria-label="The resulting image seen from above" className="img-view">
            <rect x={0} y={0} width={200} height={200} className="img-bg" />
            {beads.map((b, i) => {
              const w = detected(b.z), def = Math.abs(dz(b.z));
              const blur = mode === 'widefield' ? 2.2 + 1.5 * def : 2.2 + 0.5 * def;
              const amp = Math.min(1, w * (2.2 / blur) ** 2 * 2.4);
              if (amp < 0.01) return null;
              return <circle key={i} cx={6 + b.x * 2.7} cy={10 + b.y * 180} r={blur} className="img-bead" opacity={amp} />;
            })}
          </svg>
          <figcaption>The image, seen from above. {mode === 'widefield' ? `All ${beads.length} beads contribute, the out-of-focus ones as a haze that lowers contrast.` : `${inPlane} beads in the section; out-of-focus beads are gone: an optical section.`} <span className="fig-kind">Schematic.</span></figcaption>
        </figure>
      </div>
      <LinePlot height={170} xLabel={mode === 'tirf' ? 'height above the coverslip (µm)' : 'distance from focus (µm)'} yLabel="signal from a thin layer" series={[
        { x: zs, y: zs.map((z) => layerSignal('widefield', z, P)), label: 'widefield', dash: '4 3', color: 'var(--muted)' },
        { x: zs, y: zs.map((z) => layerSignal(mode, z, P)), label: info.name.split(' (')[0], color: '#22a35a', width: 2.4 },
      ]} yRange={[0, 1.15]} legend="tr" />
      <div className="mode-card">
        <b>{info.name}.</b> {info.how}<br /><span className="good">✓ {info.good}</span><br /><span className="bad">✗ {info.cost}</span>
      </div>
      <p className="note">A thin uniform layer gives the same total signal at any defocus in widefield, because defocus only spreads its light. Sectioning methods make that signal fall with distance. Curves: two-photon 1/(1+(z/z_R)²) exact for a Gaussian beam; confocal drawn with the same shape (its thin-layer response also falls as 1/z²); light sheet Gaussian 2.5 µm; TIRF penetration 150 nm. <Kind k="approx" /></p>
    </div>
  );
}

export function ModalityTable() {
  const rows: [string, string, string, string, string][] = [
    ['Widefield', 'none', '~10–50 µm', 'camera: very fast', 'low'],
    ['Spinning-disk confocal', 'yes (many pinholes)', '~50 µm', 'camera: fast', 'moderate'],
    ['Point-scanning confocal', 'yes (pinhole)', '~100 µm', 'scanning: slower', 'high (whole cone excited)'],
    ['Two-photon', 'yes (excitation)', '~500–1000 µm', 'scanning', 'confined to the focus'],
    ['Three-photon', 'yes (excitation)', '> 1 mm', 'scanning, slow', 'confined; heating limits'],
    ['Light sheet', 'yes (illumination)', 'mm in cleared or clear samples', 'camera: very fast', 'very low'],
    ['Lattice light sheet', 'yes (sheet well under 1 µm)', 'single cells, thin clear samples', 'camera: very fast', 'very low'],
    ['TIRF', '~150 nm layer', '~0.2 µm only', 'camera: fast', 'very low'],
  ];
  return (
    <table className="calc-table modality-table">
      <thead><tr><th>Method</th><th>Sectioning</th><th>Useful depth in tissue</th><th>Speed</th><th>Photodamage</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}
