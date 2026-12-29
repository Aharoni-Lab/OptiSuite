/**
 * Guided experiments: predict → set up → change parameters → observe → understand.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useStore, type ModuleId, type ConfigId } from '../state/store';
import { useLearn } from '../learn/learnStore';
import { defaultConfig, type OpticalConfig } from '../engine/config';
import { useBundle } from '../state/useBundle';
import { PANEL_META, useRayFan } from './panels';
import { CompareView } from './Compare';
import { Panel, Slider, Tex, Kind } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { Heatmap } from '../viz/Heatmap';
import { useWorker } from '../worker/client';
import { fmt } from '../viz/format';
import { osaIndex, normFactor } from '../engine/zernike';

type View = { panel: string; cfg?: ConfigId } | { special: 'compare' | 'rayfan' | 'gram' };
interface Ctl { label: string; target: ConfigId | 'both'; get: (c: OpticalConfig) => number; set: (c: OpticalConfig, v: number) => void; min: number; max: number; step?: number; unit?: string; log?: boolean }
interface Experiment {
  q: string; options: ReactNode[]; answer: number;
  setup: (A: OpticalConfig, B: OpticalConfig) => void;
  views: View[]; controls: Ctl[]; module?: ModuleId; moduleLabel?: string;
  observe: ReactNode; explain: ReactNode;
}

const wv = (c: OpticalConfig, w: number) => w * c.wavelength; // waves → µm
const W = (k: string, label: string, target: ConfigId | 'both' = 'A', max = 2): Ctl => ({ label, target, get: (c) => (c.classical[k] ?? 0) / c.wavelength, set: (c, v) => { c.classical[k] = v * c.wavelength; }, min: -max, max, step: 0.01, unit: 'λ' });
const Hctl: Ctl = { label: 'Field H', target: 'both', get: (c) => Math.hypot(c.field.hx, c.field.hy), set: (c, v) => { c.field = { hx: 0, hy: v }; }, min: 0, max: 1, step: 0.01 };
const focusCtl = (t: ConfigId | 'both' = 'both'): Ctl => ({ label: 'Focus shift', target: t, get: (c) => c.focusShift, set: (c, v) => { c.focusShift = v; }, min: -150, max: 150, step: 0.5, unit: 'µm' });
const epdCtl = (t: ConfigId | 'both' = 'A'): Ctl => ({ label: 'Entrance pupil Ø', target: t, get: (c) => c.system.apertureValue, set: (c, v) => { c.system.apertureKind = 'EPD'; c.system.apertureValue = v; }, min: 1, max: 30, step: 0.1, unit: 'mm' });
const zSet = (c: OpticalConfig, n: number, m: number, rmsWaves: number) => { c.zernikeConvention = 'normalized'; c.zernike[osaIndex(n, m)] = wv(c, rmsWaves); };

const EXPERIMENTS: Experiment[] = [
  {
    q: 'Why is Seidel spherical aberration "third order" but Zernike spherical aberration n = 4?',
    options: ['Seidel order counts the power of the ray error (ρ³); Zernike n counts the power of the wavefront in the pupil (ρ⁴).', 'It is only a naming convention: the two polynomials are identical.', 'Zernike orders include the field coordinate, Seidel orders do not.'],
    answer: 0,
    setup: (A) => { A.classical.W040 = wv(A, 1); A.field = { hx: 0, hy: 0 }; },
    views: [{ panel: 'wf2d' }, { special: 'rayfan' }, { panel: 'zernike' }, { panel: 'seidel' }],
    controls: [W('W040', 'W040 spherical')], module: 'svz', moduleLabel: 'Open Seidel ↔ Zernike',
    observe: 'The wavefront grows as ρ⁴ (fourth degree), the ray fan is a cubic (third order), and the Zernike bars show n = 4, 2 and 0.',
    explain: <><p>The transverse ray error is the pupil gradient of the wavefront, <Tex>{'\\varepsilon = -\\nabla_\\rho W/NA\''}</Tex>, so <Tex>{'W_{040}\\rho^4 \\Rightarrow \\varepsilon \\propto 4W_{040}\\rho^3'}</Tex>. Classical names follow the ray power, Zernike indices the wavefront's pupil power. And <Tex>{'\\rho^4 = \\tfrac16 Z_4^0 + \\tfrac12 Z_2^0 + \\tfrac13 Z_0^0'}</Tex> (unnormalized): the Seidel term contains defocus and piston, the Zernike term does not. <Kind k="exact" /></p></>,
  },
  {
    q: 'Why does changing the aperture size change the Zernike coefficients of the same lens?',
    options: ['The lens aberrations themselves change when the iris moves.', 'The same physical wavefront is re-expressed on a new unit circle: ρ⁴ terms shrink as (R/R₀)⁴ and lower orders appear.', 'It does not: Zernike coefficients are independent of the aperture.'],
    answer: 1,
    setup: (A) => { A.apertureMode = 'physical'; A.referenceEPD = 12.5; A.system.apertureKind = 'EPD'; A.system.apertureValue = 12.5; A.classical.W040 = wv(A, 1); A.classical.W131 = wv(A, 0.4); A.field = { hx: 0, hy: 0.7 }; },
    views: [{ panel: 'wf2d' }, { panel: 'zernike' }, { panel: 'seidel' }, { panel: 'metrics' }],
    controls: [epdCtl('A')], module: 'scaling', moduleLabel: 'Open Aperture scaling',
    observe: 'Reduce the entrance pupil: the Z₄⁰ bar collapses much faster than Z₃¹, and the wavefront RMS falls steeply. The aberration coefficients W_klm shown as solid bars scale as (D/D_ref)^l.',
    explain: <p>In physical-aperture mode the OPD in µm belongs to the lens. Normalizing to the new pupil radius substitutes ρ → (R/R₀)ρ′, so each pupil power l scales as (R/R₀)<sup>l</sup>. Zernikes of the new circle are a different basis, so the decomposition changes even though nothing physical did. <Kind k="exact" /></p>,
  },
  {
    q: 'What is the difference between defocus and spherical aberration?',
    options: ['None: both are ρ-symmetric blur.', 'Defocus is removed completely by refocusing; spherical aberration focuses different zones at different depths, so no plane is sharp and the through-focus behavior is asymmetric.', 'Spherical aberration can be removed by refocusing, defocus cannot.'],
    answer: 1,
    setup: (A, B) => { A.classical.W020 = wv(A, 0.75); A.field = { hx: 0, hy: 0 }; B.classical.W040 = wv(B, 0.75); B.field = { hx: 0, hy: 0 }; },
    views: [{ panel: 'focus', cfg: 'A' }, { panel: 'focus', cfg: 'B' }, { special: 'compare' }],
    controls: [focusCtl('both'), W('W020', 'A: W020 defocus', 'A'), W('W040', 'B: W040 spherical', 'B')],
    observe: 'In A the through-focus peak is symmetric and reaches 1 at a shifted plane. In B the peak never reaches 1 and the intensity is distributed differently before and after the best focus.',
    explain: <p>Defocus W020ρ² is a pure change of reference sphere: moving the image plane by Δz = 2n′W020/NA′² cancels it exactly. Spherical aberration ρ⁴ cannot be canceled by any ρ² term; the best one can do is balance it (W020 = −W040), leaving <Tex>{'W_{040}(\\rho^4-\\rho^2)'}</Tex> with 1/4 of the RMS-relevant residual. <Kind k="exact" /></p>,
  },
  {
    q: 'Why does coma produce an asymmetric PSF?',
    options: ['Because the pupil is asymmetric off axis.', 'Coma is an odd function of the pupil coordinate (cos φ), and only even wavefronts give centrosymmetric PSFs: rays from outer zones land progressively further to one side.', 'Because coma increases with wavelength.'],
    answer: 1,
    setup: (A) => { A.classical.W131 = wv(A, 0.8); A.field = { hx: 0, hy: 1 }; },
    views: [{ panel: 'psf' }, { panel: 'wf2d' }, { special: 'rayfan' }],
    controls: [W('W131', 'W131 coma'), Hctl],
    observe: 'The PSF has a bright core and a flare toward one side along the field direction; the tangential ray fan is U-shaped (all rays shifted one way).',
    explain: <p>For <Tex>{'W(-\\vec\\rho) = W(\\vec\\rho)'}</Tex> the field <Tex>{'E(\\vec x)'}</Tex> satisfies <Tex>{'|E(-\\vec x)| = |E(\\vec x)|'}</Tex>, so the PSF is centrosymmetric. Coma W131 H ρ³cos φ changes sign under <Tex>{'\\vec\\rho \\to -\\vec\\rho'}</Tex>, so this symmetry is lost. Its ray error ε<sub>T</sub> ∝ 3W131Hρ² is always positive: every zone images to a ring displaced to the same side (the comatic circles). <Kind k="exact" /></p>,
  },
  {
    q: 'Why can astigmatism create two different focal planes?',
    options: ['Because the tangential and sagittal sections of the wavefront have different curvature, so each focuses at its own distance as a line.', 'Because astigmatism splits the wavelength.', 'It cannot; astigmatism only blurs.'],
    answer: 0,
    setup: (A) => { A.classical.W222 = wv(A, 1.0); A.field = { hx: 0, hy: 1 }; },
    views: [{ panel: 'focus' }, { special: 'rayfan' }, { panel: 'wf2d' }],
    controls: [W('W222', 'W222 astigmatism'), focusCtl('A')],
    observe: 'Through focus the PSF turns into a line in one direction, a cross/circle in between, then a line in the perpendicular direction.',
    explain: <p><Tex>{'W_{222}H^2\\rho^2\\cos^2\\phi'}</Tex> is a defocus that acts only along the field direction: the tangential section has extra curvature 2W222H², the sagittal none. Each section focuses at its own plane (Δz<sub>T</sub> − Δz<sub>S</sub> = 2n′W222H²/NA′²), giving two perpendicular line foci with the circle of least confusion between them. <Kind k="exact" /></p>,
  },
  {
    q: 'Why can distortion exist without any image blur?',
    options: ['Because distortion is a tilt of the wavefront: it moves the image point but leaves the PSF shape unchanged.', 'Because distortion only affects color.', 'Distortion always blurs the image.'],
    answer: 0,
    setup: (A) => { A.classical.W311 = wv(A, 3); A.field = { hx: 0, hy: 1 }; },
    views: [{ panel: 'psf' }, { panel: 'metrics' }, { panel: 'zernike' }],
    controls: [W('W311', 'W311 distortion', 'A', 6), Hctl],
    observe: 'The Strehl ratio stays at 1 and the PSF keeps its Airy shape, but its peak is displaced (see "PSF peak position" in the metrics). The Zernike fit is pure tilt.',
    explain: <p><Tex>{'W_{311}H^3\\rho\\cos\\phi'}</Tex> is linear in the pupil coordinate, i.e. a tilt (Zernike n = 1). Tilt changes where the reference sphere is centered, not its shape, so ε = −W311H³/NA′ is the same for every ray. The image is displaced by an amount ∝ H³, which warps a grid (barrel/pincushion) without blurring it. <Kind k="exact" /></p>,
  },
  {
    q: 'Why does stopping down a lens sometimes improve image quality?',
    options: ['Smaller apertures always give sharper images.', 'Aberrations shrink fast with aperture (spherical ∝ D⁴ in OPD) while diffraction blur grows only ∝ 1/D, so an aberrated lens can be sharper at a smaller stop.', 'Stopping down reduces the wavelength.'],
    answer: 1,
    setup: (A) => { A.apertureMode = 'physical'; A.referenceEPD = 25; A.system.focalLength = 50; A.system.apertureKind = 'EPD'; A.system.apertureValue = 25; A.classical.W040 = wv(A, 2.5); A.field = { hx: 0, hy: 0 }; A.sampling.psfFovAiry = 12; },
    views: [{ panel: 'psf' }, { panel: 'mtf' }, { panel: 'metrics' }],
    controls: [epdCtl('A')], module: 'tradeoff', moduleLabel: 'Open Diffraction vs aberration',
    observe: 'Start at D = 25 mm (2.5 λ of spherical aberration): low Strehl and a halo. Reduce D: Strehl rises toward 1 while the Airy disk grows. The MTF at low and mid frequencies first improves, then the cutoff 2NA′/λ falls.',
    explain: <p>The wavefront error of a fixed lens scales as (D/D<sub>ref</sub>)<sup>l</sup> while the diffraction blur scales as λ/NA′ ∝ 1/D. Image quality is computed here from the full pupil function at every aperture, not by adding blur diameters. <Kind k="numerical" /></p>,
  },
  {
    q: 'Why does increasing NA not always improve experimental resolution?',
    options: ['Higher NA always resolves finer detail.', 'Higher NA raises the cutoff, but aberrations that grow with aperture (e.g. spherical aberration from an index mismatch) can lower contrast at the frequencies you care about.', 'NA only affects brightness.'],
    answer: 1,
    setup: (A, B) => {
      for (const c of [A, B]) { c.apertureMode = 'physical'; c.referenceEPD = 25; c.system.focalLength = 50; c.system.apertureKind = 'EPD'; c.classical.W040 = wv(c, 1.6); c.field = { hx: 0, hy: 0 }; c.display.mtfFreq = 0.35; }
      A.system.apertureValue = 14; B.system.apertureValue = 25;
    },
    views: [{ special: 'compare' }],
    controls: [epdCtl('A'), epdCtl('B')],
    observe: 'B has the higher NA (and cutoff) but, with its larger spherical aberration, lower MTF over a wide band than A.',
    explain: <p>Resolution in practice is contrast at a given spatial frequency. NA sets the cutoff 2NA′/λ, but the MTF below the cutoff is reduced by the wavefront error, which for a fixed system grows steeply with aperture. <Kind k="numerical" /></p>,
  },
  {
    q: 'Can two different wavefronts produce identical intensity PSFs?',
    options: ['No, the PSF determines the wavefront uniquely.', <>Yes: for example W and −W when W is even (<Tex>{'W(-\\vec\\rho) = W(\\vec\\rho)'}</Tex>), or any W and <Tex>{'-W(-\\vec\\rho)'}</Tex>. This is why phase retrieval from one in-focus PSF is ambiguous.</>, 'Only if both are zero.'],
    answer: 1,
    setup: (A, B) => { zSet(A, 2, 2, 0.12); zSet(A, 4, 0, 0.08); zSet(B, 2, 2, -0.12); zSet(B, 4, 0, -0.08); },
    views: [{ special: 'compare' }],
    controls: [focusCtl('both')],
    observe: 'In focus, A and B give the same PSF and MTF even though their wavefronts have opposite sign. Add a focus shift to both: the PSFs become different, which is how phase diversity removes the ambiguity.',
    explain: <p>The PSF of <Tex>{'P(\\vec\\rho)'}</Tex> equals that of <Tex>{'P^*(-\\vec\\rho)'}</Tex> (complex conjugate, point-reflected), because |F{'{P*(−ρ)}'}| = |F{'{P}'}|*. For a real amplitude, <Tex>{'P^*(-\\vec\\rho)'}</Tex> has wavefront <Tex>{'-W(-\\vec\\rho)'}</Tex>. If W is even this is simply −W. A known defocus breaks the symmetry. <Kind k="exact" /></p>,
  },
  {
    q: 'Can two systems have identical RMS wavefront errors but different imaging quality?',
    options: ['No, RMS wavefront error fully determines image quality.', 'Yes: RMS (via Maréchal) predicts the Strehl ratio approximately, but low- and high-order aberrations send the lost light to different places, giving different MTFs and halos.', 'Only for different wavelengths.'],
    answer: 1,
    setup: (A, B) => { zSet(A, 2, 2, 0.12); zSet(B, 10, 0, 0.12); A.display.psfLog = true; B.display.psfLog = true; },
    views: [{ special: 'compare' }],
    controls: [],
    observe: 'Both have 0.12 λ RMS and similar Strehl ratios. Low-order astigmatism (A) reduces mid-frequency contrast and spreads the core; high-order Z₁₀⁰ (B) keeps a sharp core but throws light into a wide halo, lowering low-frequency contrast and EE.',
    explain: <p>For small aberrations S ≈ exp(−(2πσ)²) depends only on the RMS σ. Where the scattered light goes depends on the spatial frequency content of the wavefront: a phase pattern with k cycles across the pupil scatters light to about k·λ/(2NA′) from the core. <Kind k="approx" /> (Maréchal)</p>,
  },
  {
    q: 'Why are higher-order Zernike aberrations different from higher-order classical aberrations?',
    options: ['They are the same thing with different names.', 'Classical higher order means higher total degree in field and pupil; a "fifth-order" term such as W331 H³ρ³cos φ is still cubic in the pupil and decomposes into Zernike n = 3 and 1.', 'Zernike orders are always half the classical order.'],
    answer: 1,
    setup: (A) => { A.classical.W331 = wv(A, 1); A.field = { hx: 0, hy: 1 }; },
    views: [{ panel: 'zernike' }, { panel: 'seidel' }, { panel: 'wf2d' }],
    controls: [{ label: 'W331 elliptical coma', target: 'A', get: (c) => (c.classical.W331 ?? 0) / c.wavelength, set: (c, v) => { c.classical.W331 = v * c.wavelength; }, min: -2, max: 2, step: 0.01, unit: 'λ' }, { label: 'W060 fifth-order spherical', target: 'A', get: (c) => (c.classical.W060 ?? 0) / c.wavelength, set: (c, v) => { c.classical.W060 = v * c.wavelength; }, min: -2, max: 2, step: 0.01, unit: 'λ' }, Hctl],
    observe: 'With only W331 the Zernike bars show coma (n = 3) and tilt (n = 1), no higher radial orders. Add W060: only now do n = 6 terms appear.',
    explain: <p>Classical degree k + l mixes field and pupil powers. Zernike radial order is the pupil degree alone. Fifth-order (sixth-degree) classical terms have l = 6, 4, 3, 2 or 1, so only W060 and W151/W242/W240 bring in higher Zernike orders. <Kind k="exact" /></p>,
  },
  {
    q: 'How does changing the pupil shape affect Zernike orthogonality?',
    options: ['It has no effect.', 'Standard Zernikes are orthogonal only on a uniformly weighted circle; on an annulus, rectangle or with Gaussian illumination they couple, so fitted coefficients depend on which terms you include.', 'Zernikes become orthogonal on any shape after normalization.'],
    answer: 1,
    setup: (A) => { A.pupil.shape = 'annular'; A.pupil.obscuration = 0.5; zSet(A, 4, 0, 0.1); },
    views: [{ special: 'gram' }, { panel: 'pupil' }, { panel: 'zernike' }],
    controls: [{ label: 'Obscuration ε', target: 'A', get: (c) => c.pupil.obscuration, set: (c, v) => { c.pupil.obscuration = v; }, min: 0, max: 0.9, step: 0.01 }],
    module: 'pupils', moduleLabel: 'Open Pupil shapes',
    observe: 'The Gram matrix has large off-diagonal elements between piston, defocus and spherical aberration. The least-squares Zernike fit of a pure Z₄⁰ is still exact, but subsets of terms would give different values. Set ε = 0 to recover the identity.',
    explain: <p>Orthogonality is an integral property: ⟨Z<sub>i</sub>, Z<sub>j</sub>⟩ = ∬ w Z<sub>i</sub>Z<sub>j</sub> dA / ∬ w dA. Remove the central disk and ρ⁴, ρ² and 1 are no longer balanced against each other. Gram–Schmidt over the actual pupil restores an orthonormal basis (annular Zernikes for an annulus). <Kind k="numerical" /></p>,
  },
];

export default function Experiments() {
  const [idx, setIdx] = useState(() => { const p = useLearn.getState().pendingExperiment; useLearn.getState().setPendingExperiment(null); return p !== null && p >= 0 && p < EXPERIMENTS.length ? p : 0; });
  const [choice, setChoice] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const replace = useStore((s) => s.replace);
  const update = useStore((s) => s.update);
  const setModule = useStore((s) => s.setModule);
  const setActive = useStore((s) => s.setActive);
  const configs = useStore((s) => s.configs);
  const ex = EXPERIMENTS[idx];
  const run = () => {
    const A = defaultConfig('A'), B = defaultConfig('B');
    ex.setup(A, B);
    replace(A, 'A'); replace(B, 'B'); setActive('A'); setDone(true);
  };
  return (
    <div className="module">
      <h2 className="module-title">Guided experiments</h2>
      <p className="lead">Make a prediction, set up the experiment (this replaces configurations A and B; save first from the File menu if needed), change the parameters, then read the explanation.</p>
      <div className="cols cols-12">
        <Panel title="Experiments">
          <div className="exp-list">
            {EXPERIMENTS.map((e, i) => (
              <button key={i} className={`exp-item ${i === idx ? 'on' : ''}`} onClick={() => { setIdx(i); setChoice(null); setDone(false); }}><span className="num">{i + 1}</span><span>{e.q}</span></button>
            ))}
          </div>
        </Panel>
        <div>
          <Panel title={`Experiment ${idx + 1}`}>
            <h3 style={{ margin: '2px 0 6px', fontSize: 14 }}>{ex.q}</h3>
            <div className="step"><span className="badge">1</span>Predict</div>
            {ex.options.map((o, i) => (
              <button key={i} className={`choice ${choice === null ? '' : i === ex.answer ? 'right' : i === choice ? 'wrong' : ''}`} onClick={() => setChoice(i)}>{o}</button>
            ))}
            <div className="step"><span className="badge">2</span>Set up and observe</div>
            <div className="row tight">
              <button className="btn primary" onClick={run}>{done ? 'Reset experiment' : 'Set up experiment'}</button>
              {ex.module && <button className="btn" onClick={() => { if (!done) run(); setModule(ex.module!); }}>{ex.moduleLabel}</button>}
            </div>
            {done && <p className="note">{ex.observe}</p>}
            {done && ex.controls.length > 0 && (
              <>
                <div className="step"><span className="badge">3</span>Change parameters</div>
                <div className="cols cols-2">
                  {ex.controls.map((c, i) => {
                    const id: ConfigId = c.target === 'B' ? 'B' : 'A';
                    return <Slider key={i} label={c.label} value={c.get(configs[id])} min={c.min} max={c.max} step={c.step} unit={c.unit} log={c.log}
                      onChange={(v) => { if (c.target === 'both') { update((cc) => c.set(cc, v), 'A'); update((cc) => c.set(cc, v), 'B'); } else update((cc) => c.set(cc, v), id); }} />;
                  })}
                </div>
              </>
            )}
            {(choice !== null || done) && (
              <>
                <div className="step"><span className="badge">4</span>Understand</div>
                <div className="explain-body">{ex.explain}</div>
              </>
            )}
          </Panel>
          {done && <ExperimentViews views={ex.views} />}
        </div>
      </div>
    </div>
  );
}

function ExperimentViews({ views }: { views: View[] }) {
  return (
    <div className="panel-grid" style={{ marginTop: 10 }}>
      {views.map((v, i) => {
        if ('special' in v) {
          if (v.special === 'compare') return <Panel key={i} title="A versus B" className="wide"><CompareView compact /></Panel>;
          if (v.special === 'rayfan') return <Panel key={i} title="Ray fans (A)"><RayFan /></Panel>;
          return <Panel key={i} title="Gram matrix of Zernikes over the pupil (A)"><Gram /></Panel>;
        }
        return <PanelFor key={i} id={v.panel} cfg={v.cfg ?? 'A'} />;
      })}
    </div>
  );
}

function PanelFor({ id, cfg }: { id: string; cfg: ConfigId }) {
  const { cfg: c, data } = useBundle(cfg);
  const meta = PANEL_META[id];
  const C = meta.comp;
  return (
    <Panel title={`${meta.title} (${cfg})`} info={meta.info} className={meta.wide ? 'wide' : ''}>
      {data ? <C b={data} cfg={c} /> : <div className="placeholder">computing…</div>}
    </Panel>
  );
}

function RayFan() {
  const cfg = useStore((s) => s.configs.A);
  const fan = useRayFan(cfg);
  const d = useMemo(() => {
    const r: number[] = [], t: number[] = [], s: number[] = [];
    for (let i = 0; i <= 80; i++) { const p = -1 + i / 40; r.push(p); t.push(fan.tangential(p)); s.push(fan.sagittal(p)); }
    return { r, t, s };
  }, [fan]);
  return <LinePlot height={210} xLabel="pupil coordinate ρ" yLabel="ε (µm)" series={[{ x: d.r, y: d.t, label: 'tangential' }, { x: d.r, y: d.s, label: 'sagittal' }]} legend="tl" />;
}

function Gram() {
  const cfg = useStore((s) => s.configs.A);
  const res = useWorker<any>('exp-gram', 'pupilAnalysis', { cfg, nMax: 4, n: 64 }, JSON.stringify(cfg.pupil), true, 60);
  if (!res.data) return <div className="placeholder">computing…</div>;
  const K = res.data.K;
  const G = new Float64Array(K * K);
  let off = 0;
  for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { G[(K - 1 - i) * K + j] = res.data.G[i * K + j]; if (i !== j) off = Math.max(off, Math.abs(res.data.G[i * K + j])); }
  return (
    <div>
      <Heatmap data={G} nx={K} ny={K} cmap="coolwarm" vmin={-1.2} vmax={1.2} axes={false} title={`n ≤ 4 · max off-diagonal ${fmt(off)}`} maxWidth={300} />
      <p className="note">Rows/columns in OSA order j = 0 … {K - 1}. Normalization factor of Z₄⁰: {fmt(normFactor(4, 0))}.</p>
    </div>
  );
}
