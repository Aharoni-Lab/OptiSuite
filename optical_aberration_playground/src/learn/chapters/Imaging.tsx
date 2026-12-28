/**
 * Chapter: From wavefront to PSF, MTF and image formation.
 */
import { Try } from '../walks/tries';
import { Fold } from '../walks/Walk';
import { MtfWalk, PupilToSpotWalk } from '../walks/imaging';
import { useMemo, useState, type ReactNode } from 'react';
import { Slider, Segmented, Tex, Kind, Toggle } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { RayDiagram } from '../../modules/RayDiagram';
import { ImagePanel } from '../../modules/panels';
import { solveSystem } from '../../engine/paraxial';
import { airy } from '../../engine/fourier';
import { osaIndex } from '../../engine/zernike';
import type { Bundle } from '../../engine/compute';
import type { OpticalConfig } from '../../engine/config';
import { useBundleFor } from '../../state/useBundle';
import { AtLevel, Callout, ExploreButton, LessonBlock, References, REFS, Stepper, T, useLessonConfig } from '../kit';
import { EmModelFig, FourierModelFig, ImagingChainFig, MaxwellLoopFig, QuantumModelFig, RayleighFig } from '../figures';
import { fmt } from '../../viz/format';
import { ContrastSweep, LpmmRuler, MtfVsResolutionLab } from '../mtfResolution';

type Ab = 'none' | 'defocus' | 'spherical' | 'coma' | 'astigmatism';
const AB: { value: Ab; label: string; key?: string }[] = [
  { value: 'none', label: 'perfect' }, { value: 'defocus', label: 'defocus', key: 'W020' }, { value: 'spherical', label: 'spherical', key: 'W040' },
  { value: 'coma', label: 'coma', key: 'W131' }, { value: 'astigmatism', label: 'astigmatism', key: 'W222' },
];

const pupilExt = (b: Bundle): [number, number, number, number] => { const r = b.sys.xpDiameter / 2; return [-r, r, -r, r]; };
const psfExt = (b: Bundle): [number, number, number, number] => { const h = (b.psf.n * b.psf.dx) / 2; return [-h, h, -h, h]; };

function Stage({ i, b, cfg }: { i: number; b: Bundle; cfg: OpticalConfig }) {
  const [log, setLog] = useState(false);
  const lam = b.lambda;
  const re = useMemo(() => b.amp.map((a, k) => (a > 0 ? a * Math.cos((2 * Math.PI * b.opd[k]) / lam) : NaN)), [b, lam]);
  const im = useMemo(() => b.amp.map((a, k) => (a > 0 ? a * Math.sin((2 * Math.PI * b.opd[k]) / lam) : NaN)), [b, lam]);
  const amp = useMemo(() => b.amp.map((a) => (a > 0 ? a : NaN)), [b]);
  const wv = useMemo(() => b.opd.map((v) => v / lam), [b, lam]);
  const N = b.pupilN;
  const psfN = useMemo(() => b.psf.data.map((v) => v / b.psf.peakIdeal), [b]);
  const text: [string, ReactNode][] = [
    ['The optical system', 'A lens forms an image of each object point. Everything about its aberrations is collected in what happens at its exit pupil.'],
    ['Pupil amplitude', 'Which part of the beam gets through: 1 inside the clear pupil, 0 outside. (Apodized or obscured pupils have other values.)'],
    ['Wavefront phase', 'The OPD W(x, y) from the reference sphere, in waves. The phase of the light is 2πW/λ.'],
    ['Complex pupil function', 'Amplitude and phase combined: P = A·exp(i2πW/λ). Shown as its real and imaginary parts: this is what diffraction acts on.'],
    ['Diffraction → PSF', <>In the focal plane of the converging wave (scalar Debye/Fraunhofer approximation), the field is the 2D <T id="fourier-transform">Fourier transform</T> of P; its intensity is the point spread function (PSF), the image of a single point.</>],
    ['OTF and MTF', 'The Fourier transform of the PSF is the optical transfer function; its magnitude, the MTF, says how much contrast survives at each spatial frequency.'],
    ['Image', <>For incoherent light, and within a region where the PSF does not change (<T id="isoplanatic">isoplanatic</T> patch), the image is the (magnified) object <T id="convolution">convolved</T> with the PSF (equivalently, the object spectrum multiplied by the OTF).</>],
  ];
  return (
    <div>
      <p className="stage-text"><b>{text[i][0]}.</b> {text[i][1]}</p>
      {i === 0 && <p className="note">Paraxial thin-lens schematic, not a ray trace. <Kind k="illustrative" /></p>}
      {i === 0 && <RayDiagram spec={cfg.system} sol={solveSystem(cfg.system)} field={0} height={220} />}
      {i === 1 && <Heatmap data={amp} nx={N} ny={N} cmap="gray" vmin={0} vmax={1} extent={pupilExt(b)} xLabel="x (mm, exit pupil)" yLabel="y (mm)" maxWidth={300} colorbar={false} />}
      {i === 2 && <Heatmap data={wv} nx={N} ny={N} cmap="coolwarm" symmetric extent={pupilExt(b)} xLabel="x (mm, exit pupil)" yLabel="y (mm)" cLabel="W (waves)" maxWidth={340} />}
      {i === 3 && (
        <div className="row">
          <div style={{ flex: '1 1 200px' }}><Heatmap data={re} nx={N} ny={N} cmap="coolwarm" vmin={-1} vmax={1} axes={false} title="Re P = A cos(2πW/λ)" maxWidth={240} /></div>
          <div style={{ flex: '1 1 200px' }}><Heatmap data={im} nx={N} ny={N} cmap="coolwarm" vmin={-1} vmax={1} axes={false} title="Im P = A sin(2πW/λ)" maxWidth={240} /></div>
        </div>
      )}
      {i === 4 && (
        <div>
          <Toggle label="logarithmic scale (shows the faint rings)" value={log} onChange={setLog} />
          <div className="row">
            <div style={{ flex: '1 1 240px' }}><Heatmap data={psfN} nx={b.psf.n} ny={b.psf.n} cmap="inferno" log={log} vmin={log ? undefined : 0} extent={psfExt(b)} xLabel="x (µm)" yLabel="y (µm)" cLabel="I / I_peak,ideal" maxWidth={320} title={`Strehl ratio ${fmt(b.metrics.strehl)}`} overlay={{ circles: [{ x: 0, y: 0, r: b.metrics.airyRadius, color: '#7fd1ff', dash: true, label: 'Airy' }] }} /></div>
            <div style={{ flex: '1 1 240px' }}><AiryProfile b={b} /></div>
          </div>
        </div>
      )}
      {i === 5 && <MtfStage b={b} />}
      {i === 6 && <ImagePanel b={b} cfg={cfg} />}
    </div>
  );
}

function AiryProfile({ b }: { b: Bundle }) {
  const v = (r: number) => (2 * Math.PI * b.na * r) / b.lambda;
  const s = Array.from(b.profiles.s);
  let pk = 0; for (const v of b.profiles.xIdeal) pk = Math.max(pk, v);
  const nrm = (a: Float64Array) => Array.from(a, (v) => v / (pk || 1));
  return (
    <LinePlot height={220} xLabel="r (µm)" yLabel="I / I_peak,ideal" series={[
      { x: s, y: nrm(b.profiles.x), label: 'computed PSF (x cut)' },
      { x: s, y: nrm(b.profiles.xIdeal), label: 'computed, no aberration', dash: '4 3' },
      { x: s, y: s.map((r) => airy(v(r))), label: 'analytic Airy [2J₁(v)/v]²', dash: '1 3', color: 'var(--muted)' },
    ]} vlines={[{ x: b.metrics.airyRadius, label: '0.61λ/NA', color: 'var(--muted)', dash: '2 2' }]} legend="tr" />
  );
}

function MtfStage({ b }: { b: Bundle }) {
  const fMax = b.mtf.cutoff * 1000;
  const [f, setF] = useState(Math.round(fMax * 0.3));
  const fs = Array.from(b.mtf.f, (x) => x * 1000);
  const interp = (arr: Float64Array, x: number) => { const k = (x / 1000 / b.mtf.f[b.mtf.f.length - 1]) * (b.mtf.f.length - 1); const i = Math.floor(k); if (i >= arr.length - 1) return 0; return arr[i] + (k - i) * (arr[i + 1] - arr[i]); };
  const mt = 0.5 * (interp(b.mtf.T, f) + interp(b.mtf.S, f));
  const md = interp(b.mtf.dlAnalytic, f);
  const strip = (c: number) => { const n = 160, h = 18; const a = new Float64Array(n * h); for (let y = 0; y < h; y++) for (let x = 0; x < n; x++) a[y * n + x] = 0.5 + 0.5 * c * Math.cos((2 * Math.PI * x * 4) / n); return a; };
  return (
    <div>
      <Slider label="Spatial frequency (cycles per mm in the image)" value={f} min={1} max={Math.round(fMax)} step={1} unit="c/mm" onChange={setF} />
      <div className="grating-stack">
        <div><span className="small muted">object grating (contrast 1)</span><Heatmap data={strip(1)} nx={160} ny={18} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} aspect={18 / 160} maxWidth={420} /></div>
        <div><span className="small muted">image without aberration (contrast {fmt(md)})</span><Heatmap data={strip(md)} nx={160} ny={18} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} aspect={18 / 160} maxWidth={420} /></div>
        <div><span className="small muted">image with this aberration (contrast {fmt(mt)})</span><Heatmap data={strip(mt)} nx={160} ny={18} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} aspect={18 / 160} maxWidth={420} /></div>
      </div>
      <LinePlot height={200} xLabel="spatial frequency (cycles/mm)" yLabel="MTF" yRange={[0, 1.02]} series={[
        { x: fs, y: Array.from(b.mtf.T), label: 'tangential' }, { x: fs, y: Array.from(b.mtf.S), label: 'sagittal' },
        { x: fs, y: Array.from(b.mtf.dlAnalytic), label: 'diffraction limit', dash: '4 3', color: 'var(--muted)' },
      ]} vlines={[{ x: f, color: '#d9532c' }]} legend="tr" />
      <p className="note">A sinusoidal object of any frequency is imaged as a sinusoid of the same frequency with reduced contrast: the MTF value. Above the cutoff 2NA′/λ = {fmt(fMax)} cycles/mm no contrast survives, even with a perfect lens. <Kind k="exact" /> (incoherent imaging; ignoring the phase transfer function)</p>
    </div>
  );
}

function Pipeline() {
  const [ab, setAb] = useState<Ab>('spherical');
  const [A, setA] = useState(0.5);
  const [fnum, setFnum] = useState(4);
  const cfg = useLessonConfig((c) => { const k = AB.find((x) => x.value === ab)?.key; if (k) c.classical[k] = A * c.wavelength; c.field = { hx: 0, hy: ab === 'coma' || ab === 'astigmatism' ? 1 : 0 }; c.system.apertureValue = fnum; }, [ab, A, fnum]);
  const { data: b } = useBundleFor(cfg, 'learn-ch7-pipe', { throughFocus: false });
  return (
    <div className="demo">
      <div className="row tight"><Segmented small value={ab} onChange={setAb} options={AB.map(({ value, label }) => ({ value, label }))} /></div>
      <div className="cols cols-2">
        <Slider label="Aberration coefficient" value={A} min={0} max={2} step={0.05} unit="λ" onChange={setA} disabled={ab === 'none'} />
        <Slider label="f-number" value={fnum} min={1.4} max={22} log unit="f/#" onChange={setFnum} />
      </div>
      <Stepper steps={['System', 'Pupil', 'Wavefront', 'Complex pupil', 'PSF', 'MTF', 'Image']}>
        {(i) => (b ? <Stage i={i} b={b} cfg={cfg} /> : <div className="placeholder">computing…</div>)}
      </Stepper>
    </div>
  );
}

function SameRms() {
  const [rms, setRms] = useState(0.1);
  const cA = useLessonConfig((c) => { c.zernike[osaIndex(2, 2)] = rms * c.wavelength; c.sampling.psfFovAiry = 8; c.display.psfLog = true; }, [rms]);
  const cB = useLessonConfig((c) => { c.zernike[osaIndex(8, 0)] = rms * c.wavelength; c.sampling.psfFovAiry = 8; }, [rms]);
  const a = useBundleFor(cA, 'learn-ch7-a', { throughFocus: false }).data;
  const b = useBundleFor(cB, 'learn-ch7-b', { throughFocus: false }).data;
  return (
    <div className="demo">
      <Slider label="RMS wavefront error of both systems" value={rms} min={0.02} max={0.25} step={0.005} unit="λ" onChange={setRms} />
      {a && b ? (
        <>
          <div className="row">
            {[{ x: a, t: 'low order: astigmatism Z₂²' }, { x: b, t: 'high order: Z₈⁰' }].map(({ x, t }) => (
              <div key={t} style={{ flex: '1 1 220px' }}><Heatmap data={x.psf.data.map((v) => v / x.psf.peakIdeal)} nx={x.psf.n} ny={x.psf.n} cmap="inferno" log extent={psfExt(x)} xLabel="x (µm)" yLabel="y (µm)" maxWidth={300} colorbar={false} title={`${t} · Strehl ${fmt(x.metrics.strehl)}`} /></div>
            ))}
          </div>
          <LinePlot height={190} xLabel="spatial frequency (cycles/mm)" yLabel="MTF (mean of T and S)" yRange={[0, 1.02]} series={[
            { x: Array.from(a.mtf.f, (v) => v * 1000), y: Array.from(a.mtf.T, (v, i) => 0.5 * (v + a.mtf.S[i])), label: 'astigmatism' },
            { x: Array.from(b.mtf.f, (v) => v * 1000), y: Array.from(b.mtf.T, (v, i) => 0.5 * (v + b.mtf.S[i])), label: 'Z₈⁰' },
            { x: Array.from(a.mtf.f, (v) => v * 1000), y: Array.from(a.mtf.dlAnalytic), label: 'diffraction limit', dash: '4 3', color: 'var(--muted)' },
          ]} legend="tr" />
          <p className="note">Same RMS, so nearly the same <T id="strehl">Strehl ratio</T> while σ ≲ 0.1 λ (Maréchal: S ≈ exp[−(2πσ)²] = {fmt(Math.exp(-((2 * Math.PI * rms) ** 2)))}; beyond that compare the computed values), but the light goes to different places: low-order error broadens the core and lowers mid frequencies; high-order error keeps the core and scatters light far out, lowering contrast at low frequencies. <Kind k="numerical" /></p>
        </>
      ) : <div className="placeholder">computing…</div>}
    </div>
  );
}

function PixelSampling() {
  const [ratio, setRatio] = useState(1);
  const cfg0 = useLessonConfig((c) => { c.system.apertureValue = 4; }, []);
  const na = solveSystem(cfg0.system).naImage;
  const nyq = cfg0.wavelength / (4 * na);
  const pitch = nyq * ratio;
  const cfg = useLessonConfig((c) => { c.system.apertureValue = 4; c.detector = { enabled: true, pixelPitch: pitch }; c.sampling.psfFovAiry = 6; }, [pitch]);
  const { data: b } = useBundleFor(cfg, 'learn-ch7-pix', { throughFocus: false });
  return (
    <div className="demo">
      <Slider label="Pixel pitch / Nyquist pitch λ/(4NA′)" value={ratio} min={0.25} max={6} log onChange={setRatio} />
      {b && b.detector ? (
        <div className="row">
          <div style={{ flex: '1 1 220px' }}><Heatmap data={b.psf.data} nx={b.psf.n} ny={b.psf.n} cmap="inferno" extent={psfExt(b)} xLabel="x (µm)" yLabel="y (µm)" maxWidth={280} colorbar={false} title="optical PSF" /></div>
          <div style={{ flex: '1 1 220px' }}><Heatmap data={b.detector.data} nx={b.detector.n} ny={b.detector.n} cmap="inferno" extent={[-b.detector.n * b.detector.pitch / 2, b.detector.n * b.detector.pitch / 2, -b.detector.n * b.detector.pitch / 2, b.detector.n * b.detector.pitch / 2]} xLabel="x (µm)" yLabel="y (µm)" maxWidth={280} colorbar={false} title={`recorded with ${fmt(pitch)} µm pixels`} /></div>
        </div>
      ) : <div className="placeholder">computing…</div>}
      <p className="note">Nyquist pitch for f/4 at 550 nm: {fmt(nyq)} µm. Coarser pixels integrate the PSF and alias frequencies above 1/(2·pitch); the measured resolution then reflects the sensor, not the optics. Pixel integration also multiplies the MTF by a sinc (pixel MTF). <Kind k="numerical" /></p>
    </div>
  );
}

export default function ImagingChapter() {
  return (
    <>
      <LessonBlock title="Follow the light: optical system → image" kind="numerical" id="chain">
        <p>Each step below is computed by the application's diffraction engine for the same optical configuration. Change the aberration and walk through the stages.</p>
        <ImagingChainFig />
        <p>Why a Fourier transform? This chapter uses <T id="fourier-optics">Fourier optics</T>: a lens sends every direction of light to one point of its focal plane, so the field at focus is the Fourier transform of the field across the pupil.</p>
        <PupilToSpotWalk />
        <FourierModelFig />
        <Pipeline />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}P(x,y) = A(x,y)\\,e^{i2\\pi W(x,y)/\\lambda},\\\\ \\text{PSF}(u,v) \\propto \\left|\\mathcal F\\{P\\}\\!\\left(\\tfrac{u\\,NA'}{\\lambda},\\tfrac{v\\,NA'}{\\lambda}\\right)\\right|^2,\\\\ \\text{OTF} = \\frac{\\mathcal F\\{\\text{PSF}\\}}{\\mathcal F\\{\\text{PSF}\\}(0)},\\\\ I_{\\text{img}} = O * \\text{PSF}\\end{gathered}"}</Tex></div>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The engine samples P on an N×N grid, zero-pads it by a factor ≥ 2 and uses an FFT (or a matrix Fourier transform to zoom on the PSF). The PSF is normalized to unit energy, and the Strehl ratio is the peak relative to the same pupil without aberration. The OTF is the <T id="autocorrelation">autocorrelation</T> of P, computed here as the FFT of the PSF. Scalar Debye theory: polarization and vector effects (significant above NA ≈ 0.6) are ignored (Richards & Wolf 1959).</p>
        </AtLevel>
        <Callout kind="key">A perfect lens still produces a finite spot, the <T id="airy">Airy pattern</T>, because the pupil has a finite size: the Fourier transform of a disk is not a point.</Callout>
      </LessonBlock>
      <LessonBlock title="Same RMS error, different image quality" kind="numerical" id="same-rms">
        <p>Four wavefronts with exactly the same RMS error. The peak of the spot is nearly the same for all of them, but the light that leaves the peak goes to different places, and so the pictures look different.</p>
        <Try id="same-rms" />
        <SameRms />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"S\\approx e^{-(2\\pi\\sigma_W/\\lambda)^2}\\ \\ (\\text{Maréchal}),\\qquad S\\ge0.8\\iff\\sigma_W\\lesssim\\frac{\\lambda}{14}"}</Tex></div>
          <p>For small aberrations the Strehl ratio depends only on the RMS, so equal RMS means equal peak. The rest of the image does not: where the lost energy goes (a halo for high-order terms, a smear for coma) depends on the shape.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The Maréchal formula is the second-order expansion of |⟨e<sup>iφ</sup>⟩|² ≈ 1 − ⟨(φ − ⟨φ⟩)²⟩ (with the exponential form a better fit up to σ ≈ λ/5). It fails for large aberrations, and for random high-order errors it still predicts the peak while the MTF suffers at mid frequencies, which is why polishing specifications give both RMS and a slope or PSD limit.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="Resolution is not a single number" kind="exact" id="resolution">
        <p>Rayleigh (0.61λ/NA), Sparrow (0.47λ/NA), Abbe (λ/2NA) and FWHM (0.51λ/NA) are all valid "resolutions" of the same perfect lens; they answer different questions. The <T id="mtf">MTF</T> curve contains the full answer: the contrast at every spatial frequency. Two lenses can cross: one better at fine detail, the other at medium detail.</p>
        <RayleighFig />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\text{MTF}_0(\\nu)=\\frac2\\pi\\Big[\\arccos\\hat\\nu-\\hat\\nu\\sqrt{1-\\hat\\nu^2}\\Big],\\quad \\hat\\nu=\\frac{\\nu}{\\nu_c},\\quad \\nu_c=\\frac{2NA'}{\\lambda}\\ \\ (\\text{incoherent});\\qquad \\nu_c^{\\text{coh}}=\\frac{NA'}{\\lambda}"}</Tex></div>
          <p>The diffraction-limited MTF is the overlap area of two pupil disks shifted by λν/NA′. No aberration can raise an MTF above this curve; aberrations only lower it.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="MTF versus resolution: one curve or one number" kind="numerical" id="mtf-vs-resolution">
        <p>A data sheet that says a lens "resolves 200 lp/mm" gives one number. The <T id="mtf">MTF</T> gives a whole curve. They are not competing ideas: the number is read off the curve at one chosen contrast, and that choice throws most of the curve away. Two systems can have the same "resolution" and still produce images that look completely different. To see why, start from what the curve measures.</p>
        <MtfWalk />
        <Fold title="More on contrast and line pairs per millimeter">
        <p>Image a pattern of sine bars, bright and dark stripes with smoothly varying brightness. Whatever the lens, the image is again a sine pattern of the same frequency, only washed out: the bright stripes get dimmer and the dark ones lighter. The <T id="contrast-modulation">contrast</T> (or modulation) measures how strong the stripes are, from 0 (uniform gray) to 1 (black to full white). Press play and watch the bars get finer: the contrast that survives keeps falling.</p>
        <ContrastSweep />
        <h4>Line pairs per millimeter</h4>
        <p>How fine the bars are is their <T id="spatial-frequency">spatial frequency</T>: the number of line pairs (one dark plus one bright line) per millimeter in the image plane. A higher frequency means a smaller feature: at ν lp/mm one line is 1/(2ν) mm wide.</p>
        <LpmmRuler />
        </Fold>
        <h4>Same resolution, different systems</h4>
        <p>The figure below is the clean version of a common data-sheet comparison. System A and System B both have 20% contrast at 200 lp/mm, so by a 20% criterion both "resolve 200 lp/mm". But A keeps high contrast at low and middle frequencies and then falls steadily, while B loses contrast almost at once and keeps a low, long tail. Move the criterion and the two "resolutions" split apart; choose an application to shade the frequencies it actually depends on.</p>
        <MtfVsResolutionLab />
        <Callout kind="key" title="The question to ask">Not "does it resolve?" but "how much contrast is left at the frequencies that matter for this sensor and this task?". <T id="limiting-resolution">Limiting resolution</T> only says where the contrast reaches some small value; the MTF says how much contrast is available everywhere below that.</Callout>
        <AtLevel min="math">
          <p>For incoherent, shift-invariant imaging the image is the object convolved with the <T id="psf">PSF</T>, so its spectrum is the object spectrum times the <T id="otf">OTF</T>:</p>
          <div className="eq-box"><Tex block>{"I_{\\text{img}}=O\\circledast\\text{PSF},\\qquad \\text{OTF}(\\nu)=\\frac{\\mathcal F\\{\\text{PSF}\\}(\\nu)}{\\mathcal F\\{\\text{PSF}\\}(0)},\\qquad \\text{MTF}(\\nu)=|\\text{OTF}(\\nu)|,\\qquad M=\\frac{I_{\\max}-I_{\\min}}{I_{\\max}+I_{\\min}}"}</Tex></div>
          <p>A sine object of modulation M<sub>o</sub> at frequency ν gives an image of modulation M<sub>i</sub> = MTF(ν)·M<sub>o</sub> (the phase of the OTF only shifts it). Stages in series multiply (cascade), for example the lens and the pixel aperture of pitch p:</p>
          <div className="eq-box"><Tex block>{"\\text{MTF}_{\\text{system}}(\\nu)=\\text{MTF}_{\\text{lens}}(\\nu)\\cdot\\underbrace{\\left|\\frac{\\sin(\\pi p\\nu)}{\\pi p\\nu}\\right|}_{\\text{pixel aperture}}\\cdot\\text{MTF}_{\\text{motion}}\\cdots,\\qquad \\nu_N=\\frac{1}{2p}"}</Tex></div>
          <p>Single numbers are functionals of this curve. The limiting resolution at threshold t, <T id="mtf50">MTF50</T>, and an area measure such as the subjective quality factor (SQF, the mean MTF over the band the eye cares most about, weighted in ln ν):</p>
          <div className="eq-box"><Tex block>{"\\nu_t=\\min\\{\\nu:\\ \\text{MTF}(\\nu)\\le t\\},\\qquad \\text{MTF50}=\\nu_{0.5},\\qquad \\text{SQF}\\propto\\int_{\\nu_1}^{\\nu_2}\\text{MTF}(\\nu)\\,d(\\ln\\nu)"}</Tex></div>
          <p>The two systems here are built from real PSFs. A is a diffraction-limited lens (Airy PSF, cutoff ν<sub>c</sub> = 1/(λN)); B is a sharper lens whose PSF has a fraction g of its energy in a Gaussian halo of width σ:</p>
          <div className="eq-box"><Tex block>{"\\text{MTF}_A(\\nu)=\\text{MTF}_0\\!\\left(\\tfrac{\\nu}{\\nu_{cA}}\\right),\\qquad \\text{MTF}_B(\\nu)=(1-g)\\,\\text{MTF}_0\\!\\left(\\tfrac{\\nu}{\\nu_{cB}}\\right)+g\\,e^{-2\\pi^2\\sigma^2\\nu^2}"}</Tex></div>
          <p>with ν<sub>cA</sub> and ν<sub>cB</sub> solved numerically so that both equal t = 0.2 at ν = 200 lp/mm. Because every functional weights the curve differently, no single number can rank all systems: A wins on MTF50 and on any band below 200 lp/mm, B wins at 10% and beyond 200 lp/mm, and they tie at 20%. A sampled sensor adds one more limit: detail above <T id="nyquist">Nyquist</T> ν<sub>N</sub> = 1/(2p) is not lost silently but folds back as false patterns (<T id="aliasing">aliasing</T>), so MTF there is not a benefit.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Bar targets (USAF 1951) are square waves, so what they show is the contrast transfer function (CTF), not the MTF: by Coltman's series CTF(ν) = (4/π)[MTF(ν) − MTF(3ν)/3 + MTF(5ν)/5 − …], higher than the MTF at the same frequency. Production MTF is measured with a slanted edge (ISO 12233; edge-spread function → line-spread function → Fourier transform), a sine Siemens star, or random-target methods. A veiling-glare halo also depends on the scene: it lowers contrast most when large bright areas are near dark ones, which a small bar target underestimates (ISO 9358 specifies veiling-glare measurement separately). Where the OTF has a phase (coma, decentering), contrast may survive while features shift or even reverse (spurious resolution where the OTF is negative), which MTF alone hides.</p>
        </AtLevel>
        <Callout kind="misconception" title="Common misconceptions">
          <ul>
            <li><b>"Same resolution, same image quality."</b> Two systems with the same limiting resolution can differ by a factor of two in contrast at the frequencies where most image content lies.</li>
            <li><b>"Higher resolution is always sharper."</b> Perceived sharpness follows contrast at low and middle frequencies (MTF50, SQF), not the frequency where contrast finally reaches 10%.</li>
            <li><b>"Resolution is a property of the lens."</b> It depends on the criterion chosen, the wavelength, the field position, the focus and, after the sensor, the pixel aperture and sampling.</li>
            <li><b>"MTF above Nyquist is useful detail."</b> Above 1/(2p) the sensor cannot record the pattern; it aliases into coarse false patterns. Some MTF there is unavoidable, but it is not resolution.</li>
          </ul>
        </Callout>
        <Fold title="How to specify an imaging system properly">
          <Callout kind="note" title="How to specify an imaging system properly">
            <ul>
              <li>Give MTF values at named frequencies tied to the sensor, for example "≥ 50% at ν<sub>N</sub>/2 and ≥ 20% at ν<sub>N</sub>", not a single "resolution".</li>
              <li>State them at several field positions (center, 0.7 field, corner), since off-axis MTF usually falls first.</li>
              <li>Give tangential and sagittal values separately; astigmatism and coma make them differ.</li>
              <li>State the wavelength band (or spectral weighting), the object distance and the focus condition (best focus at center, or a fixed focus across the field, and the allowed defocus range).</li>
              <li>Say whether the numbers are lens only or system (lens × sensor × electronics), how they are measured (slanted edge, sine target), and add a veiling-glare or stray-light limit if dark areas next to bright ones matter.</li>
            </ul>
          </Callout>
        </Fold>
      </LessonBlock>
      <LessonBlock title="Detector pixels and sampling" kind="numerical" id="pixels">
        <Try id="pixels" />
        <PixelSampling />
        <p>A detector does not record a smooth intensity: it counts <T id="photon">photons</T>. The PSF computed here is the probability of where each one lands; with N photons per pixel the count fluctuates by √N (shot noise), which matters in low light. That is the territory of <T id="quantum-optics">quantum optics</T>.</p>
        <QuantumModelFig />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"p\\le\\frac{1}{2\\nu_c}=\\frac{\\lambda}{4NA'}=\\frac{\\lambda N}{2}\\ \\ (\\text{Nyquist}),\\qquad \\text{MTF}_{\\text{pixel}}=|\\mathrm{sinc}(p\\,\\nu)|,\\qquad \\mathrm{SNR}_{\\text{shot}}=\\sqrt{N_{\\text{photons}}}"}</Tex></div>
          <p>Coarser pixels alias detail above 1/(2p) into false low frequencies; the pixel's own area adds a sinc to the system MTF. At f/4 and 550 nm, Nyquist sampling of a perfect lens needs 1.1 µm pixels.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="Where the scalar model stops" kind="approx" id="scalar-limits">
        <p>The PSF in this application treats light as a single scalar wave and ignores <T id="polarization">polarization</T>. That is accurate for most lenses, but light is really two linked vector fields, E and B, described by <T id="maxwell-equations">Maxwell's equations</T>. Above about NA 0.6, rays converge so steeply that the field directions add up differently across the cone: the focus becomes elongated along the polarization and the scalar PSF is no longer exact (<T id="electromagnetic-optics">electromagnetic optics</T>; Richards & Wolf).</p>
        <div className="fig-grid"><EmModelFig /><MaxwellLoopFig /></div>
        <AtLevel min="advanced">
          <p>At high NA the focus is computed with the vector Debye integral (Richards and Wolf 1959): each plane wave in the converging cone keeps its polarization perpendicular to its own direction, so the focus acquires a longitudinal (z) field component of relative size ~sin θ. For linear polarization the spot becomes elongated along the polarization direction; radially polarized light instead gives a tighter spot dominated by E<sub>z</sub>. An apodization factor √cos θ (for an aplanatic lens) also enters.</p>
        </AtLevel>
      </LessonBlock>
      <AtLevel min="advanced"><References items={[REFS.goodman, REFS.born, REFS.boreman, REFS.marechal, REFS.richards]} /></AtLevel>
      <ExploreButton label="Explore the PSF and MTF in the workspace" preset={(A) => { A.classical.W040 = 0.5 * A.wavelength; }} />
    </>
  );
}
