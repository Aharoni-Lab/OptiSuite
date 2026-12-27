/**
 * Common confusions: each question answered with a live demonstration.
 */
import { MagnificationLab } from './planes';
import { useState, type ReactNode } from 'react';
import { Slider, Toggle, Kind } from '../ui/controls';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { useBundleFor } from '../state/useBundle';
import { airy, mtfDiffractionLimited } from '../engine/fourier';
import { osaIndex } from '../engine/zernike';
import type { Bundle } from '../engine/compute';
import { T, useLessonConfig, ExploreButton } from './kit';
import { DistortionGrid } from './glossary';
import { GeomVsWave } from './chapters/Wavefronts';
import { PupilAnatomy, SurfaceVsPupil, NaVsFnum } from './chapters/Apertures';
import { Rho4Demo, NumberingTranslator } from './chapters/Orders';
import { OrderCounter } from './OrderCounter';
import { FIGURES } from './figures';
import { CoefficientExtraction } from './chapters/Zernike';
import { DecompositionAnimator, NormalizationChange } from './chapters/SeidelZernike';
import { fmt } from '../viz/format';
import { TelecentricLab } from './telecentric';
import { WhichFocalLength } from './fnumber';
import { FovLab } from './specs';
import { DofLab } from './dof';
import { SamplingLab } from './sensor';
import { RmsOpdLab } from './opl';
import { ExposureLab } from './exposure';
import { MtfResolutionMini } from './mtfResolution';

const psfExt = (b: Bundle): [number, number, number, number] => { const h = (b.psf.n * b.psf.dx) / 2; return [-h, h, -h, h]; };

function TwinPsf() {
  const [amp, setAmp] = useState(0.15);
  const [dz, setDz] = useState(false);
  const build = (sign: number) => (c: any) => { c.zernike[osaIndex(2, 2)] = sign * amp * c.wavelength; c.zernike[osaIndex(4, 0)] = sign * 0.6 * amp * c.wavelength; c.focusShift = dz ? 12 : 0; c.sampling.psfFovAiry = 5; };
  const cA = useLessonConfig(build(1), [amp, dz]);
  const cB = useLessonConfig(build(-1), [amp, dz]);
  const a = useBundleFor(cA, 'learn-cf-twinA', { throughFocus: false }).data;
  const b = useBundleFor(cB, 'learn-cf-twinB', { throughFocus: false }).data;
  let diff = 0;
  if (a && b) for (let i = 0; i < a.psf.data.length; i++) diff = Math.max(diff, Math.abs(a.psf.data[i] - b.psf.data[i]) / a.psf.peakIdeal);
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Astigmatism Z₂² coefficient (spherical Z₄⁰ = 0.6×)" value={amp} min={0.02} max={0.3} step={0.01} unit="λ" onChange={setAmp} />
        <Toggle label="Add a known 12 µm defocus to both (phase diversity)" value={dz} onChange={setDz} />
      </div>
      {a && b ? (
        <div className="row">
          {[{ x: a, t: '+W' }, { x: b, t: '−W' }].map(({ x, t }) => (
            <div key={t} style={{ flex: '1 1 160px' }}><Heatmap data={x.opd} nx={x.pupilN} ny={x.pupilN} cmap="coolwarm" symmetric axes={false} colorbar={false} maxWidth={150} title={`wavefront ${t}`} /></div>
          ))}
          {[{ x: a, t: 'PSF of +W' }, { x: b, t: 'PSF of −W' }].map(({ x, t }) => (
            <div key={t} style={{ flex: '1 1 160px' }}><Heatmap data={x.psf.data} nx={x.psf.n} ny={x.psf.n} cmap="inferno" extent={psfExt(x)} axes={false} colorbar={false} maxWidth={170} title={t} /></div>
          ))}
        </div>
      ) : <div className="placeholder">computing…</div>}
      <p className="note">Largest PSF difference: <b>{diff < 1e-9 ? 'zero (within round-off)' : `${fmt(diff * 100, 2)}%`}</b> of the ideal peak. For a wavefront that is even, W(−x, −y) = W(x, y), the wavefronts W and −W give identical in-focus PSFs, because the pupil function P*(−x, −y) produces the same intensity as P(x, y). Adding a known defocus breaks the symmetry; this is how phase-diversity wavefront sensing resolves the sign. <Kind k="exact" /></p>
    </div>
  );
}

function ZeroErrorResolution() {
  const [na, setNa] = useState(0.25);
  const r = Array.from({ length: 121 }, (_, i) => (i / 120) * 3);
  const f = Array.from({ length: 101 }, (_, i) => (i / 100) * 4000);
  const cutoff = (2 * na) / 0.55 * 1000;
  return (
    <div className="demo">
      <Slider label="NA of a perfect lens (λ = 550 nm)" value={na} min={0.05} max={0.95} onChange={setNa} />
      <div className="cols cols-2">
        <LinePlot height={170} xLabel="r (µm)" yLabel="PSF" series={[{ x: r, y: r.map((x) => airy((2 * Math.PI * na * x) / 0.55)), label: 'Airy' }]} vlines={[{ x: (0.61 * 0.55) / na, label: `${fmt((0.61 * 0.55) / na)} µm`, color: '#d9532c' }]} legend="none" />
        <LinePlot height={170} xLabel="cycles/mm" yLabel="MTF" series={[{ x: f, y: f.map((x) => mtfDiffractionLimited(x / cutoff)), label: 'perfect lens' }]} vlines={[{ x: cutoff, label: 'cutoff', color: '#d9532c' }]} legend="none" />
      </div>
      <p className="note">With zero wavefront error the PSF is still the Airy pattern and the MTF reaches zero at 2NA/λ = {fmt(cutoff)} cycles/mm. Zero aberration means diffraction-limited, not infinitely sharp. <Kind k="exact" /></p>
    </div>
  );
}

function DistortionSharp() {
  const [w, setW] = useState(4);
  const cfg = useLessonConfig((c) => { c.classical.W311 = w * c.wavelength; c.field = { hx: 0, hy: 1 }; c.sampling.psfFovAiry = 12; }, [w]);
  const { data: b } = useBundleFor(cfg, 'learn-cf-dist', { throughFocus: false });
  return (
    <div className="demo">
      <Slider label="Distortion W₃₁₁" value={w} min={-8} max={8} step={0.1} unit="λ" onChange={setW} />
      <div className="row" style={{ alignItems: 'center' }}>
        <DistortionGrid k={w * 0.02} size={170} />
        {b ? <Heatmap data={b.psf.data} nx={b.psf.n} ny={b.psf.n} cmap="inferno" extent={psfExt(b)} xLabel="x (µm)" yLabel="y (µm)" colorbar={false} maxWidth={230} title={`PSF at the field edge · Strehl ${fmt(b.metrics.strehl)}`} overlay={{ points: [{ x: 0, y: 0, color: '#7fd1ff', r: 3 }] }} /> : <div className="placeholder">computing…</div>}
      </div>
      <p className="note">The grid bends (illustrative), but the PSF keeps its Airy shape and Strehl ratio 1; it is only displaced from the ideal image point (blue dot) by {b ? fmt(Math.hypot(b.metrics.peakX, b.metrics.peakY)) : '…'} µm. Distortion is a tilt of the wavefront: it changes where light goes, not how concentrated it is. <Kind k="numerical" /></p>
    </div>
  );
}

export interface Confusion { id: string; q: string; a: ReactNode; demo: () => ReactNode }

export const CONFUSIONS: Confusion[] = [
  { id: 'third-n3', q: 'Is third-order Seidel aberration the same as Zernike n = 3?', a: <>No. "Third order" refers to the ray error (power 3 in field and pupil combined). Zernike n counts only the pupil power of the wavefront. The five third-order aberrations have highest Zernike orders 4, 3, 2, 2 and 1.</>, demo: () => <OrderCounter compact /> },
  { id: 'third-fourth', q: 'Why is third-order ray aberration associated with fourth-degree wavefront terms?', a: <>The ray error is the slope of the wavefront: d(ρ⁴)/dρ = 4ρ³. One power is lost in differentiating.</>, demo: () => <Rho4Demo /> },
  { id: 'sa-n4', q: 'Why is spherical aberration Zernike n = 4?', a: <>Its wavefront is ρ⁴, a fourth-degree polynomial in the pupil. Expanding it in Zernikes gives ⅙Z₄⁰ + ½Z₂⁰ + ⅓Z₀⁰: the highest order present is n = 4.</>, demo: () => <DecompositionAnimator initial="W040" /> },
  { id: 'low-order', q: 'Why are some third-order Seidel aberrations considered low-order Zernike aberrations?', a: <>Astigmatism and field curvature are only quadratic in the pupil (their other two powers belong to the field H), so they are Zernike n = 2 terms; distortion is n = 1 (tilt).</>, demo: () => <DecompositionAnimator initial="W222" /> },
  { id: 'higher', q: 'What is the difference between higher-order Seidel and higher-order Zernike aberrations?', a: <>Higher-order classical terms have higher total degree in field and pupil, which may come from the field only: W₃₃₁ (fifth order) is still cubic in the pupil (Zernike n ≤ 3). Higher-order Zernikes have higher pupil degree, regardless of field.</>, demo: () => <NumberingTranslator initialKey="W331" /> },
  { id: 'spherical-only', q: 'Is Zernike only applicable to spherical lenses?', a: <>No. Zernike polynomials describe any smooth wavefront over a circular pupil, whatever produced it: aspheres, freeforms, turbulence, the eye. They are a mathematical basis, not a lens model.</>, demo: () => <CoefficientExtraction initialTarget="freeform" /> },
  { id: 'surface-pupil', q: 'What is the difference between a lens surface and a pupil?', a: <>A lens surface is curved glass. A pupil is the (flat) image of the aperture stop, where ray positions are labeled by normalized coordinates (ρ, θ). Aberrations are functions on the pupil.</>, demo: () => <SurfaceVsPupil /> },
  { id: 'lens-pupil', q: 'Does changing a lens change the pupil?', a: <>It can. The pupils are images of the stop through the lens elements in front of (entrance) or behind (exit) it. With the stop behind the lens, changing its focal length moves and resizes the entrance pupil. The normalized pupil coordinates stay the same.</>, demo: () => <PupilAnatomy initial={{ stopPosition: 20 }} /> },
  { id: 'coeff-change', q: 'Can Zernike coefficients change without changing the underlying physical wavefront?', a: <>Yes. Coefficients are defined relative to a circle. Describe the same wavefront over a smaller or decentered circle and they change: the light is the same, the coordinate system is not.</>, demo: () => <NormalizationChange /> },
  { id: 'larger-lens', q: 'Is a larger lens always associated with higher NA?', a: <>No. NA is set by the aperture stop and the focal length (the marginal-ray angle). A larger lens with the same stop has the same NA; it only reduces vignetting off axis.</>, demo: () => <PupilAnatomy /> },
  { id: 'na-fnum', q: 'When is NA approximately equal to 1/(2 f-number)?', a: <>For an object at infinity, in air, and for an aplanatic lens or a small aperture. For close objects use the working f-number; for fast lenses with a flat principal plane, NA′ = sin(atan(1/2N)), which is smaller than 1/(2N).</>, demo: () => <NaVsFnum /> },
  { id: 'diffraction-dominant', q: 'Why does diffraction matter when aberrations dominate?', a: <>Even with large aberrations the image is formed by interference of the waves from the whole pupil. The blur size follows the ray picture, but the fine structure, the true peak and the MTF at high frequencies all come from diffraction.</>, demo: () => <GeomVsWave initialA={3} /> },
  { id: 'same-psf', q: 'Why can two different wavefronts produce the same intensity PSF?', a: <>The camera records intensity |field|², which loses the phase. For an even wavefront W, the wavefronts W and −W give the same intensity everywhere at focus.</>, demo: () => <TwinPsf /> },
  { id: 'zero-error', q: 'Does zero wavefront error mean infinitely good resolution?', a: <>No. A perfect lens is diffraction-limited: its PSF is the Airy pattern and its MTF vanishes at 2NA/λ.</>, demo: () => <ZeroErrorResolution /> },
  { id: 'distortion', q: 'Why can a lens have distortion but still produce sharp images?', a: <>Distortion is a field-dependent tilt of the wavefront. A tilt moves the image point without changing the PSF shape, so each point is sharp, just in the wrong place.</>, demo: () => <DistortionSharp /> },
  { id: 'telecentric', q: 'What does telecentric mean, and how do object-side and image-side telecentricity differ?', a: <>It is about where the pupil is, not how big the lens is. If the chief rays are parallel to the axis in object space (entrance pupil at infinity, stop at the back focal point), the lens is object-side telecentric: objects keep their size when they move closer or farther, and you see no perspective. If they are parallel in image space (exit pupil at infinity, stop at the front focal point), it is image-side telecentric: moving the sensor blurs the image but does not change its size. Both at once is bi-telecentric. Slide the stop and watch the far object and the tube.</>, demo: () => <TelecentricLab compact /> },
  { id: 'which-f', q: 'Which focal length and which diameter go into the f-number N = f/D?', a: <>f is the effective focal length (EFL), measured from the rear principal plane P′ to the focus, which is the number printed on the lens. It is not the back focal distance from the last glass, nor the length of the lens. D is the entrance-pupil diameter: the iris as seen through the front of the lens, which can be larger or smaller than the iris itself and is unrelated to the size of the front glass. For a near object, use the working f-number.</>, demo: () => <WhichFocalLength /> },
  { id: 'longer-f', q: 'Does a longer focal length always give a smaller field of view and a longer working distance?', a: <>The smaller field, yes, as long as the sensor and the distance stay the same: the angle of view is about sensor size ÷ focal length. The longer working distance only follows if you keep the same magnification (the same framing): then the object distance is f(1 + 1/m), proportional to f, so twice the focal length means twice the distance. At a fixed distance, a longer lens just magnifies more.</>, demo: () => <FovLab /> },
  { id: 'dof-focus', q: 'What is the difference between depth of field and depth of focus?', a: <>Depth of field is on the object side: the range of object distances that look sharp at once. Depth of focus is on the image side: how far the sensor can move before one object's image blurs. Both grow as the aperture closes (larger f-number, smaller NA); they are linked by the longitudinal magnification m². In a microscope the depth of field is tiny (≈ λn/NA²) and the depth of focus at the camera is large.</>, demo: () => <DofLab /> },
  { id: 'pixels-sharp', q: 'Do smaller pixels, or more megapixels, always give a sharper image?', a: <>Only until the pixels are about half the size of the finest detail the optics can pass (the Nyquist size, λN<sub>w</sub>/2 at the sensor, or λ/(4NA) at a microscope sample). Beyond that they add no detail; each pixel catches fewer photons, so the image gets noisier. Larger pixels than that lose detail and produce aliasing.</>, demo: () => <SamplingLab /> },
  { id: 'pv-rms', q: 'Why are peak-to-valley and RMS wavefront errors so different, and which one matters?', a: <>PV is the distance between the two extreme points of the wavefront; RMS is the spread of all points over the pupil area. For smooth shapes PV is 3.5–6 times the RMS, and a single small defect can make PV large while barely changing the RMS. The image quality (Strehl ratio ≈ e<sup>−(2πσ)²</sup>) follows the RMS.</>, demo: () => <RmsOpdLab /> },
  { id: 'same-resolution', q: 'Two lenses have the same resolution. Why do their images look different?', a: <>"Resolution" is one point read off the <T id="mtf">MTF</T> curve: the frequency where contrast falls to a chosen threshold, often 10–20%. Two curves can pass through that same point and differ everywhere else. A lens that keeps high contrast at low and middle frequencies looks crisp; one that loses contrast early (for example to a glare halo) looks hazy, even if both reach the threshold at the same frequency. Compare MTF at the frequencies that matter for the sensor and the task, such as Nyquist/2 and Nyquist.</>, demo: () => <MtfResolutionMini /> },
  { id: 'magnifications', q: 'Lateral, transverse, longitudinal, angular, radial: how many magnifications are there?', a: <>Three first-order ones, plus two that only matter with distortion. <b>Lateral</b> and <b>transverse</b> are the same thing: <T id="magnification">m = h′/h</T>, sizes across the axis. <b>Longitudinal</b> (axial) magnification is about distances along the axis and equals m² (times n′/n): a 40× objective stretches depth 1600×. <b>Angular</b> magnification is about ray angles and equals 1/m between conjugate points; telescopes are rated by it. <b>Radial</b> and <b>tangential</b> magnification are the local magnifications along and around the radius far from the axis; they differ only when there is <T id="distortion">distortion</T>. Use lateral for sizes, longitudinal for focus and depth, angular for telescopes and beam expanders.</>, demo: () => <MagnificationLab /> },
  { id: 'iso-light', q: 'Does raising the ISO make the sensor more sensitive to light?', a: <>No. ISO is a gain applied after the light is collected. The number of photons, and so the shot noise, is set by the aperture, the exposure time and the pixel area. A dark scene at high ISO is correctly bright but noisy; the same brightness reached with a wider aperture or a longer exposure is cleaner, at the cost of depth of field or motion blur.</>, demo: () => <ExposureLab /> },
];

/** Schematic figure shown with each answer (keys of FIGURES). */
export const CONFUSION_FIGS: Record<string, string> = {
  'third-n3': 'field-pupil', 'third-fourth': 'slope-error', 'sa-n4': 'spherical-rays', 'low-order': 'pupil-powers',
  higher: 'pupil-powers', 'spherical-only': 'polar-pupil', 'surface-pupil': 'pupils', 'lens-pupil': 'pupils',
  'coeff-change': 'pupil-rescale', 'larger-lens': 'lens-apertures', 'na-fnum': 'na-fnum', 'diffraction-dominant': 'point-airy',
  'same-psf': 'imaging-chain', 'zero-error': 'rayleigh', distortion: 'distortion', telecentric: 'telecentric', 'which-f': 'na-fnum',
  'longer-f': 'fov-focal', 'dof-focus': 'dof-focus', 'pixels-sharp': 'pixels-per-spot', 'pv-rms': 'pv-rms', 'iso-light': 'pixel-chain', 'same-resolution': 'mtf-crossing', magnifications: 'magnification-types',
};

/** Reading order: the questions grouped by topic. */
export const CONFUSION_TOPICS: [topic: string, ids: string[]][] = [
  ['What “order” means', ['third-n3', 'third-fourth', 'sa-n4', 'low-order', 'higher', 'spherical-only', 'coeff-change']],
  ['Lenses, pupils and apertures', ['surface-pupil', 'lens-pupil', 'larger-lens', 'na-fnum', 'which-f', 'longer-f', 'telecentric', 'magnifications', 'dof-focus']],
  ['Image quality', ['diffraction-dominant', 'same-psf', 'zero-error', 'pv-rms', 'distortion', 'same-resolution']],
  ['Cameras', ['pixels-sharp', 'iso-light']],
];

export function ConfusionsPage({ focus }: { focus?: string }) {
  const [open, setOpen] = useState<string | null>(focus ?? CONFUSION_TOPICS[0][1][0]);
  return (
    <div className="confusions">
      <p className="lead">Questions that trip up experienced researchers too. Each answer comes with a live demonstration computed by the same engine as the workspace. See also the <T id="aberration-order">aberration order</T> entry.</p>
      {CONFUSION_TOPICS.map(([topic, ids]) => <section key={topic}><h2 className="home-h2">{topic}</h2>{ids.map((id) => CONFUSIONS.find((c) => c.id === id)!).map((c) => (
        <div key={c.id} className={`confusion ${open === c.id ? 'open' : ''}`} id={`cf-${c.id}`}>
          <button className="confusion-q" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
            <span>{c.q}</span><span className="caret">{open === c.id ? '▾' : '▸'}</span>
          </button>
          {open === c.id && (
            <div className="confusion-body">
              <p className="answer">{c.a}</p>
              {CONFUSION_FIGS[c.id] && FIGURES[CONFUSION_FIGS[c.id]] && <div className="confusion-fig">{FIGURES[CONFUSION_FIGS[c.id]]()}</div>}
              {c.demo()}
            </div>
          )}
        </div>
      ))}</section>)}
      <ExploreButton label="Try it all in the workspace" preset={(A) => { A.classical.W040 = 0.3 * A.wavelength; A.classical.W131 = 0.2 * A.wavelength; A.field = { hx: 0, hy: 0.7 }; }} />
    </div>
  );
}
