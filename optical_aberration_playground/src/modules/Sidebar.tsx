/**
 * Configuration controls shared by the workspace and several modules.
 */
import { rayStyle } from './RayDiagram';
import { useStore } from '../state/store';
import type { OpticalConfig } from '../engine/config';
import { Slider, Select, Section, Toggle, Segmented, Info, Tex } from '../ui/controls';
import { solveSystem, type ApertureSpecKind } from '../engine/paraxial';
import { classicalTerms, SEIDEL_KEYS } from '../engine/classical';
import { fmt } from '../viz/format';
import { FieldPicker } from './FieldPicker';

type Upd = (fn: (c: OpticalConfig) => void) => void;

export function useUpd(): [OpticalConfig, Upd] {
  const cfg = useStore((s) => s.configs[s.active]);
  const update = useStore((s) => s.update);
  return [cfg, update];
}

export const TERM_COLORS: Record<string, string> = {
  W040: '#2f6fdb', W131: '#d9532c', W222: '#1a9e77', W220: '#9a5bd6', W311: '#c79a00',
  W000: '#888', W111: '#5a6b7b', W020: '#d6417f',
};

/** Coefficient slider that works in waves or µm (stored as µm). */
export function CoeffSlider({ k, label, cfg, update, range = 1, info }: { k: string; label: React.ReactNode; cfg: OpticalConfig; update: Upd; range?: number; info?: React.ReactNode }) {
  const lam = cfg.wavelength;
  const waves = cfg.display.units === 'waves';
  const s = waves ? 1 / lam : 1;
  const v = (cfg.classical[k] ?? 0) * s;
  const r = waves ? range : range * lam;
  return (
    <div data-tour={`coeff-${k}`}>
      <Slider label={label} value={v} min={-r} max={r} step={r / 200} unit={waves ? 'λ' : 'µm'} color={TERM_COLORS[k]} info={info}
        onChange={(nv) => update((c) => { c.classical[k] = nv / s; })} />
    </div>
  );
}

export function SystemControls({ compact }: { compact?: boolean }) {
  const [cfg, update] = useUpd();
  const sys = cfg.system;
  const sol = solveSystem(sys);
  const apOptions: { value: ApertureSpecKind; label: string }[] = [
    { value: 'fnum', label: 'f-number (hold f/#)' }, { value: 'EPD', label: 'entrance pupil Ø (hold D)' }, { value: 'NAimg', label: 'image-side NA (hold NA′)' },
    ...(sys.conjugate === 'finite' ? [{ value: 'NAobj' as ApertureSpecKind, label: 'object-side NA (hold NA)' }] : []),
  ];
  const apRange = { fnum: [0.5, 32, 'f/#'], EPD: [0.5, 100, 'mm'], NAimg: [0.01, 0.95 * sys.nImage, ''], NAobj: [0.005, 0.95 * sys.nObject, ''] }[sys.apertureKind] as [number, number, string];
  return (
    <>
      <Slider label="Wavelength λ" value={cfg.wavelength * 1000} min={350} max={1100} step={1} unit="nm" color={rayStyle(cfg.wavelength).color} onChange={(v) => update((c) => { c.wavelength = v / 1000; })}
        info="Changing λ with fixed physical OPD (µm) changes the aberration in waves and scales diffraction ∝ λ." />
      <Segmented value={sys.conjugate} onChange={(v) => update((c) => { c.system.conjugate = v; if (v === 'infinity' && c.system.apertureKind === 'NAobj') c.system.apertureKind = 'fnum'; })}
        options={[{ value: 'infinity', label: 'Object at ∞' }, { value: 'finite', label: 'Finite conjugate' }]} />
      <Slider label="Focal length f′" value={sys.focalLength} min={2} max={500} log unit="mm" onChange={(v) => update((c) => { c.system.focalLength = v; })} />
      {sys.conjugate === 'finite' && (
        <Slider label="Object distance s" value={sys.objectDistance} min={sys.focalLength * 1.02} max={sys.focalLength * 40} log unit="mm" onChange={(v) => update((c) => { c.system.objectDistance = v; })} />
      )}
      <Select label="Aperture held constant" value={sys.apertureKind} options={apOptions} onChange={(v) => update((c) => {
        const cur = solveSystem(c.system);
        c.system.apertureKind = v;
        c.system.apertureValue = v === 'fnum' ? cur.fNumber : v === 'EPD' ? cur.epDiameter : v === 'NAimg' ? cur.naImage : Math.max(0.005, cur.naObject);
      })} info="Choose which aperture quantity you control. The others are computed from it (dependent quantities never vary independently)." />
      <div data-tour="aperture"><Slider label={{ fnum: 'f-number N', EPD: 'Entrance pupil Ø', NAimg: 'Image-side NA′', NAobj: 'Object-side NA' }[sys.apertureKind]} value={sys.apertureValue} min={apRange[0]} max={apRange[1]} log={sys.apertureKind !== 'NAimg' && sys.apertureKind !== 'NAobj'} step={0.001} unit={apRange[2]}
        onChange={(v) => update((c) => { c.system.apertureValue = v; })} /></div>
      {!compact && (
        <>
          <Select label="Principal surface" value={sys.principal} options={[{ value: 'aplanatic', label: 'aplanatic (sine condition)' }, { value: 'thinPlane', label: 'flat thin lens' }]}
            onChange={(v) => update((c) => { c.system.principal = v; })} info="Aplanatic: NA′ = n′·D/(2f′) exactly. Flat principal plane: NA′ = n′ sin(atan(D/2f′)). They agree only for small apertures." />
          <Slider label="Image-space index n′" value={sys.nImage} min={1} max={1.6} step={0.001} onChange={(v) => update((c) => { c.system.nImage = v; })} />
        </>
      )}
      <div className="derived">
        <span>f/# {fmt(sol.fNumber)}</span><span>D<sub>EP</sub> {fmt(sol.epDiameter)} mm</span><span>NA′ {fmt(sol.naImage)}</span>
        {sys.conjugate === 'finite' && <><span>m {fmt(sol.magnification)}</span><span>NA {fmt(sol.naObject)}</span><span>N<sub>w</sub> {fmt(sol.workingFNumber)}</span></>}
      </div>
      {sol.warnings.map((w, i) => <div key={i} className="warn small">⚠ {w}</div>)}
    </>
  );
}

export function SeidelControls({ advanced = false, range = 1 }: { advanced?: boolean; range?: number }) {
  const [cfg, update] = useUpd();
  const terms = classicalTerms(advanced ? 8 : 4);
  const primary = terms.filter((t) => t.seidel);
  const first = terms.filter((t) => ['W000', 'W111', 'W020'].includes(t.key));
  const higher = terms.filter((t) => t.degree > 4 && t.l > 0);
  return (
    <>
      <div className="subhead">Primary Seidel (wavefront degree 4, third-order rays)</div>
      {primary.map((t) => <CoeffSlider key={t.key} k={t.key} cfg={cfg} update={update} range={range} label={<span><Tex>{`W_{${t.key.slice(1)}}`}</Tex> {t.name}</span>} />)}
      <div className="subhead">First-order terms (not Seidel aberrations)</div>
      {first.map((t) => <CoeffSlider key={t.key} k={t.key} cfg={cfg} update={update} range={range} label={<span><Tex>{`W_{${t.key.slice(1)}}`}</Tex> {t.name}</span>} />)}
      {advanced && (
        <>
          <div className="subhead">Higher order: degree 6 (fifth-order rays) and 8 (seventh-order rays)</div>
          {higher.map((t) => <CoeffSlider key={t.key} k={t.key} cfg={cfg} update={update} range={range} label={<span title={t.name}><Tex>{`W_{${t.key.slice(1)}}`}</Tex> <span className="small">{t.short}</span></span>} />)}
        </>
      )}
    </>
  );
}

export function PupilControls() {
  const [cfg, update] = useUpd();
  const p = cfg.pupil;
  return (
    <>
      <Select label="Pupil shape" value={p.shape} onChange={(v) => update((c) => { c.pupil.shape = v; })}
        options={[{ value: 'circular', label: 'circular' }, { value: 'annular', label: 'annular (central obscuration)' }, { value: 'rectangular', label: 'rectangular' }, { value: 'elliptical', label: 'elliptical' }, { value: 'vignetted', label: 'vignetted' }, { value: 'segmented', label: 'segmented (hexagons)' }, { value: 'custom', label: 'custom mask (upload in Pupils)' }]} />
      {p.shape === 'annular' && <Slider label="Obscuration ε" value={p.obscuration} min={0} max={0.9} step={0.01} onChange={(v) => update((c) => { c.pupil.obscuration = v; })} />}
      {(p.shape === 'rectangular' || p.shape === 'elliptical') && (
        <>
          <Slider label="Half-width x" value={p.rectX} min={0.05} max={1} step={0.01} onChange={(v) => update((c) => { c.pupil.rectX = v; })} />
          <Slider label="Half-width y" value={p.rectY} min={0.05} max={1} step={0.01} onChange={(v) => update((c) => { c.pupil.rectY = v; })} />
        </>
      )}
      {p.shape === 'vignetted' && (
        <>
          <Slider label="Clip radius" value={p.vigRadius} min={0.2} max={1.5} step={0.01} onChange={(v) => update((c) => { c.pupil.vigRadius = v; })} />
          <Slider label="Clip offset" value={p.vigOffset} min={0} max={1.5} step={0.01} onChange={(v) => update((c) => { c.pupil.vigOffset = v; })} />
          <Slider label="Clip direction" value={p.vigAngleDeg} min={0} max={360} step={1} unit="°" onChange={(v) => update((c) => { c.pupil.vigAngleDeg = v; })} />
        </>
      )}
      {p.shape === 'segmented' && (
        <>
          <Slider label="Rings" value={p.segRings} min={1} max={3} step={1} onChange={(v) => update((c) => { c.pupil.segRings = Math.round(v); })} />
          <Slider label="Gap" value={p.segGap} min={0} max={0.1} step={0.002} onChange={(v) => update((c) => { c.pupil.segGap = v; })} />
          <Toggle label="central segment missing" value={p.segCentralMissing} onChange={(v) => update((c) => { c.pupil.segCentralMissing = v; })} />
          <Slider label="Segment piston RMS" value={p.segPistonRms} min={0} max={0.3} step={0.005} unit="µm" onChange={(v) => update((c) => { c.pupil.segPistonRms = v; })} />
        </>
      )}
      <Segmented value={p.illumination} onChange={(v) => update((c) => { c.pupil.illumination = v; })} options={[{ value: 'uniform', label: 'uniform illumination' }, { value: 'gaussian', label: 'Gaussian illumination' }]} />
      {p.illumination === 'gaussian' && <Slider label="Gaussian 1/e radius w" value={p.gaussianW} min={0.2} max={3} step={0.01} onChange={(v) => update((c) => { c.pupil.gaussianW = v; })} info="Amplitude A = exp(−ρ²/w²) inside the aperture." />}
      <Toggle label="aplanatic apodization (high NA)" value={cfg.apodization === 'aplanatic'} onChange={(v) => update((c) => { c.apodization = v ? 'aplanatic' : 'none'; })} info="Scalar Debye amplitude factor (1 − (NA′ρ/n′)²)^(−1/4) of a system obeying the sine condition. Polarization is still ignored." />
    </>
  );
}

export function SamplingControls() {
  const [cfg, update] = useUpd();
  return (
    <>
      <Select label="Pupil samples N" value={cfg.sampling.pupilN} options={[64, 128, 256].map((v) => ({ value: v, label: `${v} × ${v}` }))} onChange={(v) => update((c) => { c.sampling.pupilN = v; })} info="Samples across the pupil diameter. Phase must change by < 0.5 wave between samples." />
      <Select label="Zero padding Q" value={cfg.sampling.pad} options={[2, 4, 8].map((v) => ({ value: v, label: `${v}×  (Δx = λ/(${2 * v}NA′))` }))} onChange={(v) => update((c) => { c.sampling.pad = v; })} info="FFT grid = Q·N. Q ≥ 2 is required for an alias-free OTF; larger Q samples the PSF more finely." />
      <Slider label="PSF window half-width" value={cfg.sampling.psfFovAiry} min={2} max={60} log unit="Airy r" onChange={(v) => update((c) => { c.sampling.psfFovAiry = v; })} />
      <Select label="PSF display samples" value={cfg.sampling.psfN} options={[64, 128, 192].map((v) => ({ value: v, label: String(v) }))} onChange={(v) => update((c) => { c.sampling.psfN = v; })} />
      <Select label="Diffraction model" value={cfg.model} options={[{ value: 'scalar-debye', label: 'scalar, exact Debye defocus' }, { value: 'scalar-paraxial', label: 'scalar, paraxial defocus' }]} onChange={(v) => update((c) => { c.model = v; })}
        info="Both are scalar. A vectorial (Richards–Wolf) model is not implemented; scalar results become inaccurate above NA ≈ 0.6." />
      <Toggle label="Detector pixel integration" value={cfg.detector.enabled} onChange={(v) => update((c) => { c.detector.enabled = v; })} />
      {cfg.detector.enabled && <Slider label="Pixel pitch" value={cfg.detector.pixelPitch} min={0.05} max={20} log unit="µm" onChange={(v) => update((c) => { c.detector.pixelPitch = v; })} />}
      <Toggle label="Polychromatic (incoherent sum)" value={cfg.polychromatic} onChange={(v) => update((c) => { c.polychromatic = v; })} info="Sum of PSFs at several wavelengths with the same physical OPD (no chromatic aberration unless entered)." />
      {cfg.polychromatic && cfg.wavelengths.map((w, i) => (
        <div key={i} className="row tight">
          <Slider label={`λ${i + 1}`} value={w.lambda * 1000} min={350} max={1100} step={1} unit="nm" onChange={(v) => update((c) => { c.wavelengths[i].lambda = v / 1000; })} />
          <Slider label="weight" value={w.weight} min={0} max={1} step={0.01} onChange={(v) => update((c) => { c.wavelengths[i].weight = v; })} />
        </div>
      ))}
    </>
  );
}

export function FieldFocusControls() {
  const [cfg, update] = useUpd();
  const H = Math.hypot(cfg.field.hx, cfg.field.hy);
  return (
    <>
      <div className="row tight" style={{ alignItems: 'flex-start' }}>
        <FieldPicker size={110} value={cfg.field} onChange={(f) => update((c) => { c.field = f; })} />
        <div className="small muted" style={{ flex: 1 }}>
          Drag the object point in the <b>field</b> (normalized H, |H| ≤ 1). Field picks <i>which</i> point is imaged; pupil coordinates ρ describe rays within its beam.
          <div>H = {fmt(H)}, ψ = {fmt((Math.atan2(cfg.field.hy, cfg.field.hx) * 180) / Math.PI)}°</div>
        </div>
      </div>
      <Slider label="Focus shift Δz" value={cfg.focusShift} min={-200} max={200} step={0.1} unit="µm" onChange={(v) => update((c) => { c.focusShift = v; })} info="Observation plane displacement; adds the exact scalar defocus OPD Δz(n′ − √(n′² − NA′²ρ²))." />
    </>
  );
}

export function UnitsToggle() {
  const [cfg, update] = useUpd();
  return (
    <div className="row tight">
      <span className="small muted">Coefficient units</span>
      <Segmented small value={cfg.display.units} onChange={(v) => update((c) => { c.display.units = v; })} options={[{ value: 'waves', label: 'waves λ' }, { value: 'um', label: 'µm' }]} />
      <Info>All OPD is stored in µm. "waves" divides by the current wavelength.</Info>
    </div>
  );
}

export function ConventionToggle() {
  const [cfg, update] = useUpd();
  return (
    <div className="row tight">
      <span className="small muted">Zernike convention</span>
      <Segmented small value={cfg.zernikeConvention} onChange={(v) => update((c) => {
        // keep the physical wavefront: convert stored coefficients
        const out: Record<number, number> = {};
        for (const [j, val] of Object.entries(c.zernike)) {
          const jj = Number(j);
          const n = Math.ceil((-3 + Math.sqrt(9 + 8 * jj)) / 2), m = 2 * jj - n * (n + 2);
          const N = Math.sqrt((m === 0 ? 1 : 2) * (n + 1));
          out[jj] = v === c.zernikeConvention ? val : v === 'unnormalized' ? val * N : val / N;
        }
        c.zernike = out; c.zernikeConvention = v;
      })} options={[{ value: 'normalized', label: 'normalized [norm]' }, { value: 'unnormalized', label: 'unnormalized [unnorm]' }]} />
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sidebar">
      <Section title="System & aperture"><SystemControls /></Section>
      <Section title="Field & focus"><FieldFocusControls /></Section>
      <Section title="Aberrations" right={<UnitsToggle />}><SeidelControls /></Section>
      <Section title="Pupil" open={false}><PupilControls /></Section>
      <Section title="Sampling & model" open={false}><SamplingControls /></Section>
    </aside>
  );
}

export { SEIDEL_KEYS };
