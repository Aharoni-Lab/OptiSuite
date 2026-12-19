/**
 * Chapter 15 — Microscopy: from photons to pixels. NA and light collection, reading an objective, the
 * types of microscope as answers to out-of-focus light, one- and two-photon excitation and lasers,
 * FRET and BRET, super-resolution, detectors, and the miniscope.
 */
import { chNum } from '.';
import { Tex, Kind } from '../../ui/controls';
import { AtLevel, Callout, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { NaCollection } from '../micro/collection';
import { ObjectiveCalculator } from '../micro/anatomy';
import { ModalityTable, SectioningLab } from '../micro/sectioning';
import { DepthInTissue, FilterCube, Jablonski, LaserTable, PowerLaw, PulseCalculator } from '../micro/photons';
import { FretRuler } from '../micro/fret';
import { SuperResolution, SuperResTable } from '../micro/superres';
import { DetectorLab, DetectorTable } from '../micro/detectors';
import { MiniscopeAnatomy, MiniscopeDesigner } from '../micro/miniscope';
import { GrinExplorer } from '../micro/grin';
import { EpiFluorescence } from '../micro/epi';
import { BrightnessBudget, EquationSheet } from '../micro/equations';
import { NyquistLab } from '../micro/nyquist';
import { LabelFreeLab, MicroscopyMap } from '../micro/labelfree';
import { CondenserAperture, KohlerDiagram } from '../micro/kohler';
import { DeconvolutionLab } from '../micro/deconvolution';
import { AdaptiveOpticsLab } from '../micro/adaptive';
import { ConfocalPinhole } from '../micro/pinhole';
import { LightSheetLab } from '../micro/sheet';
import { TwoPhotonLaserLab } from '../micro/tplaser';
import { PulseAnimations } from '../micro/pulseanim';
import { InfinityLab } from '../micro/infinity';
import { HomogenizerLab } from '../micro/homogenizer';

export default function Ch9() {
  return (
    <>
      <LessonBlock title="The journey of a fluorescence photon" kind="illustrative" id="journey">
        <p>Almost every modern biological microscope does the same five things: <b>excite</b> molecules with light, <b>collect</b> the light they emit, <b>separate</b> it from the excitation light, <b>form an image</b>, and <b>count</b> the photons. Each section of this chapter follows one step. Along the way, two questions decide almost every design choice: <i>how many photons can I get?</i> and <i>where did each photon come from?</i></p>
        <ol className="journey">
          <li><b>Light source</b>: LED, continuous laser or pulsed laser (one- or two-photon).</li>
          <li><b>Objective</b>: its <T id="na">NA</T> sets both resolution and how much light is collected.</li>
          <li><b>Filters</b>: the <T id="dichroic">dichroic</T> and emission filter use the <T id="stokes-shift">Stokes shift</T> to keep only the fluorescence.</li>
          <li><b>Sectioning</b>: confocal, two-photon, light-sheet or TIRF reject light from other depths.</li>
          <li><b>Detector</b>: <T id="pmt">PMT</T>, <T id="scmos">sCMOS</T>, EMCCD or <T id="spad">SPAD</T> turns photons into numbers, adding its own noise.</li>
        </ol>
      </LessonBlock>

      <LessonBlock title="The epi-fluorescence microscope" kind="illustrative" id="epi">
        <p>Most fluorescence microscopes are <T id="epi-fluorescence">epi-fluorescence</T> microscopes: the excitation light comes down <i>through the objective</i>, and the fluorescence goes back up through the same objective. A <T id="dichroic">dichroic mirror</T> separates the two by color. Press <b>Follow the light</b> to trace a photon, click any part, and try removing the emission filter. Compare with transmitted brightfield, where light shines through the sample from below.</p>
        <EpiFluorescence />
        <Callout kind="key">Epi-illumination has two big advantages: most of the bright excitation light passes on through the sample, away from the detector, and the objective acts as its own condenser, so illumination and collection are always aligned.</Callout>
      </LessonBlock>

      <LessonBlock title="Köhler illumination: even light, controlled angles" kind="approx" id="kohler">
        <p>A lamp filament or LED die is anything but uniform, yet a good microscope lights its field perfectly evenly. The trick, due to August Köhler (1893), is to <i>never</i> image the source onto the sample. Instead the source is imaged onto the condenser's aperture diaphragm, so each point of the source becomes a parallel beam crossing the whole field, while a separate field diaphragm is imaged onto the sample. Compare with critical illumination, and open and close the two diaphragms.</p>
        <KohlerDiagram />
        <h4>The condenser aperture: contrast versus resolution</h4>
        <p>The aperture diaphragm sets the range of angles that light the sample. That changes how the image is formed, from coherent (one direction of light, narrow aperture) to nearly incoherent (all directions). The image below is computed for a bar target and a transparent cell.</p>
        <CondenserAperture />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"I(x)=\\sum_{s}\\,\\Big|\\,h\\otimes\\big(o(x)\\,e^{i2\\pi f_s x}\\big)\\Big|^2,\\qquad |f_s|\\le\\frac{\\sigma\\,\\mathrm{NA}}{\\lambda},\\qquad f_{\\max}=\\frac{\\mathrm{NA}(1+\\sigma)}{\\lambda}"}</Tex></div>
          <p>Each point s of the condenser aperture is an incoherent source that lights the sample with a tilted plane wave (spatial frequency f<sub>s</sub>). Each gives a coherent image; the image you see is the sum of their intensities (Abbe's method, used for the plot above). A tilt shifts the object spectrum, so diffraction orders up to NA(1+σ)/λ still enter the objective.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Summing over source points is equivalent to Hopkins' transmission cross-coefficient (TCC): I = ∬ TCC(f₁, f₂) Õ(f₁) Õ*(f₂) e<sup>i2π(f₁−f₂)x</sup> df₁ df₂, with TCC the overlap of the shifted pupil with the source. It is the basis of partially coherent imaging in lithography. For a weak phase object in focus the image contrast is odd in the defocus, which is why the transparent cell appears only out of focus.</p>
        </AtLevel>
        <Callout kind="key">Setting up Köhler: focus the sample; close the field diaphragm and focus its edges with the condenser height; center it; open it just past the field of view; then set the aperture diaphragm to about 70–80% of the objective's NA. In epi-fluorescence the same idea applies, with the objective as condenser: the field diaphragm limits the lit area to what you image, sparing the rest from bleaching.</Callout>
      </LessonBlock>

      <LessonBlock title="Beam homogenizers: flat illumination from any source" kind="illustrative" id="homogenizer">
        <p>Köhler illumination makes an incoherent lamp even. Lasers and LEDs need more help: a laser beam is Gaussian (bright in the middle) and <T id="coherence">coherent</T> (it interferes with itself), and an LED shows the structure of its dies. Widefield fluorescence, optogenetic stimulation, single-molecule imaging and structured illumination all want a <T id="beam-homogenizer">homogenized</T> flat-top field, so that every cell gets the same light. Pick a source and a homogenizer.</p>
        <HomogenizerLab />
        <table className="calc-table">
          <thead><tr><th>Homogenizer</th><th>How it works</th><th>Strengths</th><th>Limits</th></tr></thead>
          <tbody>
            <tr><td>Diffuser (ground glass, engineered diffuser)</td><td>scatters each point into a cone</td><td>cheap, insensitive to alignment</td><td>soft edges, light lost outside the field; speckle with lasers (rotate or vibrate it)</td></tr>
            <tr><td>Light pipe (integrating rod, square-core fiber)</td><td>multiple wall reflections add mirror images of the source</td><td>very flat, achromatic, robust</td><td>needs length ≈ 5–10 widths; the square exit face must be imaged onto the sample</td></tr>
            <tr><td>Imaging microlens arrays (fly's eye) + condenser</td><td>overlaps the images of many sub-apertures</td><td>sharp-edged flat top, high efficiency, independent of the input profile</td><td>interference grid with lasers; needs careful alignment</td></tr>
            <tr><td>Refractive beam shaper (aspheric pair)</td><td>remaps a Gaussian into a flat top</td><td>no interference, near 100% efficiency</td><td>works only for the designed beam size and a single-mode Gaussian input</td></tr>
            <tr><td>Multimode fiber + speckle reducer</td><td>scrambles modes; a vibrating fiber averages speckle in time</td><td>flexible delivery, round flat field</td><td>speckle averaging needs time compared with the exposure</td></tr>
            <tr><td>Integrating sphere</td><td>many diffuse reflections inside a white sphere</td><td>best uniformity, for calibration</td><td>very low efficiency</td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"N_{\\text{reflections}}\\approx\\frac{L\\tan\\theta}{w},\\qquad \\text{fly's eye: } D_{\\text{field}}=\\frac{p\\,F_{\\text{cond}}}{f_{\\text{lenslet}}},\\qquad \\text{fringe period}=\\frac{\\lambda F_{\\text{cond}}}{p}"}</Tex></div>
          <p>In a rod of width w and length L, a ray at angle θ is reflected about L tan θ/w times; the field becomes flat once every point of the exit face sees several images of the source. In a fly's-eye homogenizer with lenslet pitch p and focal length f<sub>lenslet</sub>, a condenser of focal length F<sub>cond</sub> makes a square field of side pF<sub>cond</sub>/f<sub>lenslet</sub>; with coherent light the overlapping beamlets interfere with period λF<sub>cond</sub>/p.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The étendue of the source limits how flat and how small a field can be: a fly's eye works best when the Fresnel number of each lenslet channel, p²/(4λf<sub>lenslet</sub>), is large, and when the source's spatial coherence is low. Laser speckle can be reduced by moving diffusers, by many laser modes (multimode diodes) or by combining several independent beams; its contrast falls as 1/√(number of independent patterns averaged during the exposure).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="NA: how much light an objective collects" kind="exact" id="na-collection">
        <p>A fluorescent molecule emits in all directions. The objective catches only the photons heading into its cone, of half-angle α. The <T id="na">numerical aperture</T> NA = n sin α measures that cone, including the refractive index n of the medium in front of the lens. Watch the photons: at low NA almost all of them are lost.</p>
        <NaCollection />
        <Callout kind="key">Collection grows much faster than NA: a 1.4 oil objective gathers about 30% of all emitted photons, a 0.3 dry lens under 3%. In epi-fluorescence the NA works twice, concentrating the excitation and collecting the emission, so image brightness scales as NA⁴/M².</Callout>
        <Callout kind="misconception" title="Higher magnification means more detail">Detail is set by NA, not magnification. Magnification only spreads the image over more camera pixels; beyond what is needed to sample the PSF it adds nothing ("empty magnification") and dims the image as 1/M².</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\eta=\\frac{\\Omega}{4\\pi}=\\frac{1-\\cos\\alpha}{2},\\quad \\sin\\alpha=\\frac{NA}{n},\\qquad d_{xy}\\approx\\frac{0.61\\lambda}{NA},\\quad d_z\\approx\\frac{2n\\lambda}{NA^2},\\qquad B\\propto\\frac{NA^4}{M^2}"}</Tex></div>
          <p>The axial resolution falls as 1/NA², faster than the lateral one, so high NA matters even more for thin optical sections. These are paraxial estimates; at NA &gt; 0.7 vector effects and the exact definitions change the numbers by tens of percent. <Kind k="approx" /></p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The equations: NA, resolution and brightness" kind="approx" id="equations">
        <p>All the key numbers of a microscope follow from three quantities: the numerical aperture, the refractive index of the immersion medium and the wavelength. Change them and watch every formula update.</p>
        <EquationSheet />
        <h4>Why light collection goes as NA², and brightness as NA⁴</h4>
        <p>Three things set how bright a fluorescence image is: how strongly the sample is excited, what fraction of the emitted light the objective catches, and over how large an area of the camera that light is spread. Change NA and magnification and see each factor.</p>
        <BrightnessBudget />
        <Callout kind="misconception" title="A 100× objective gives a brighter image than a 60×">For the same NA, the higher magnification spreads the same light over (100/60)² ≈ 2.8× more camera area: each pixel gets less. A 60×/1.4 is brighter than a 100×/1.4, and a 40×/1.3 is brighter still.</Callout>
      </LessonBlock>

      <LessonBlock title="Reading an objective" kind="exact" id="objective">
        <p>Everything engraved on an objective matters. Pick a lens, then click each part of its engraving. The calculator derives the rest, using the tube lens: focal length, beam size at the back aperture, field of view, resolution, brightness and the camera pixel needed to sample it (<T id="nyquist">Nyquist</T>).</p>
        <ObjectiveCalculator />
        <Callout kind="caution" title="Immersion and coverslips">An oil objective needs oil, and a water objective water. Using the wrong medium, or a coverslip of the wrong thickness, adds <T id="spherical-aberration">spherical aberration</T> that grows with depth and NA (Chapter {chNum('seidel')}). Imaging deep into aqueous tissue with an oil lens is the classic case: water-immersion lenses are designed for it.</Callout>
      </LessonBlock>

      <LessonBlock title="Infinity-corrected objectives and the tube lens" kind="exact" id="infinity">
        <p>An <T id="infinity-corrected">infinity-corrected</T> objective does not form an image by itself. It sends the light from each point of the sample out as a parallel beam; a separate <T id="tube-lens">tube lens</T> then focuses the beams onto the camera or the eyepiece. The engraved magnification is only true with the tube lens it was designed for.</p>
        <InfinityLab />
        <Callout kind="key" title="Why the whole industry moved to infinity optics">The parallel "infinity space" between objective and tube lens can hold filter cubes, dichroic mirrors, DIC prisms, beamsplitters for a second camera or laser scanning, at any length, without shifting the focus or adding aberrations. The magnification is M = f<sub>tube</sub>/f<sub>objective</sub>, and the objective is telecentric on the sample side (its stop is in its back focal plane, Chapter {chNum('apertures')}).</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"M=\\frac{f_{\\text{tube}}}{f_{\\text{obj}}},\\qquad D_{\\text{BA}}=2\\,NA\\,f_{\\text{obj}}=\\frac{2\\,NA\\,f_{\\text{tube}}}{M},\\qquad \\theta_{\\text{chief}}=\\frac{\\text{FN}/2}{f_{\\text{tube}}}"}</Tex></div>
          <p>Example: a Nikon 20×/0.75 has f<sub>obj</sub> = 200/20 = 10 mm and a 15 mm beam at its back aperture; on a 180 mm Olympus tube lens it gives 18×. The chief ray of the edge of a field number FN leaves at angle θ, so after a distance L its beam is displaced by Lθ, which sets how long the infinity space can be before the tube lens vignettes the corners.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Older objectives were made for a finite mechanical tube length of 160 mm (170 mm for some), engraved "160/0.17" (tube length / coverslip thickness); infinity objectives are engraved "∞/0.17". Thread standards (RMS, M25, M27, M32) and the parfocal distance (45 or 60 mm) also differ. Some manufacturers correct residual lateral color in the tube lens, so an objective on a foreign tube lens can show color fringes at the field edge even when the magnification is rescaled correctly. In laser-scanning and two-photon microscopes, the scan lens and tube lens form a telescope that images the scanner onto the objective's back aperture, and its magnification is chosen to fill that aperture (see the laser section below).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Nyquist: how small should a pixel be?" kind="numerical" id="nyquist">
        <p>An objective delivers detail down to a certain size; a camera then chops the image into pixels. If the pixels (projected back onto the sample) are too large, they throw away detail the optics worked hard to deliver, or invent false patterns. The <T id="nyquist">Nyquist</T> criterion says how small is small enough: at least two pixels per period of the finest detail the objective passes.</p>
        <NyquistLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"f_c=\\frac{2NA}{\\lambda}\\ \\Rightarrow\\ \\Delta x_{\\text{sample}}=\\frac{p_{\\text{camera}}}{M}\\le\\frac{1}{2f_c}=\\frac{\\lambda}{4NA}"}</Tex></div>
          <p>The incoherent transfer function (OTF) of the objective is exactly zero above f<sub>c</sub>, so the image is band-limited and the sampling theorem applies. Example: λ = 520 nm, NA 1.4 needs ≤ 93 nm at the sample, i.e. ≤ 5.6 µm camera pixels at 60×.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Types of microscopes: where does the light come from?" kind="approx" id="sectioning">
        <p>A widefield microscope sees every fluorescent molecule in the cone, in focus or not. In a thick sample the out-of-focus ones add a haze that can swamp the in-focus signal. Each other type of microscope is a different trick for keeping only light from one plane: a pinhole (<T id="confocal">confocal</T>), nonlinear excitation (<T id="two-photon">two-photon</T>), side illumination (<T id="light-sheet">light sheet</T>) or an evanescent wave (<T id="tirf">TIRF</T>). Switch between them on the same sample and move the focus.</p>
        <SectioningLab />
        <ModalityTable />
        <p className="muted">Depths and damage are typical orders of magnitude in scattering tissue such as the mouse brain. <Kind k="illustrative" /></p>
      </LessonBlock>

      <LessonBlock title="The confocal pinhole: how big should it be?" kind="numerical" id="confocal-pinhole">
        <p>In a <T id="confocal">confocal</T> microscope a laser spot scans the sample, and the fluorescence is focused back onto a pinhole in front of the detector. Light from the focal plane converges onto the pinhole; light from above or below arrives spread out and is mostly blocked. Pinhole size is measured in <T id="airy-unit">Airy units</T>: 1 AU is the diameter of the Airy disk, projected back to the sample. Change it and watch three things at once: resolution, sectioning and signal.</p>
        <ConfocalPinhole />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"h_{\\text{conf}}(\\mathbf r)=h_{\\text{ill}}(\\mathbf r)\\cdot\\big(h_{\\text{det}}\\otimes P\\big)(\\mathbf r),\\qquad 1\\ \\mathrm{AU}=\\frac{1.22\\,\\lambda}{\\mathrm{NA}},\\qquad \\text{FWHM}_{xy}\\approx\\frac{0.51\\lambda}{\\mathrm{NA}}\\to\\frac{0.37\\lambda}{\\mathrm{NA}}\\ (P\\to 0)"}</Tex></div>
          <p>The effective PSF is the product of where the light goes (illumination PSF) and where the detector looks (detection PSF blurred by the pinhole P). With a tiny pinhole it is the square of a PSF, √2 narrower. The thin-layer signal is the energy of h<sub>ill</sub> ⊗ h<sub>det</sub> inside the pinhole, which falls off as 1/z² away from focus.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Image scanning microscopy (Sheppard 1988; Zeiss Airyscan, Müller and Enderlein 2010) replaces the pinhole with a small detector array: each element is a tiny pinhole displaced from the axis, its image is shifted back by half the displacement and all are summed, keeping the √2 resolution gain and nearly all the light. Spinning-disk confocals use thousands of pinholes at once (with crosstalk between neighbors in thick samples). Model limits: scalar and paraxial (a vector high-NA model gives a thinner section), no Stokes shift, no scattering.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Light-sheet: light only the plane you image" kind="numerical" id="light-sheet">
        <p>A confocal still lights the whole cone above and below the focus; the pinhole only discards that light, and the dye there bleaches anyway. A <T id="light-sheet">light-sheet</T> microscope avoids lighting it at all: a thin sheet enters from the side, and a second objective at 90° images the lit plane onto a camera. The catch is that a focused beam stays thin only over a short distance. Change the sheet and look at both the side view and the camera image.</p>
        <LightSheetLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"w(x)=w_0\\sqrt{1+\\Big(\\frac{x}{x_R}\\Big)^2},\\qquad x_R=\\frac{\\pi w_0^2 n}{\\lambda},\\qquad \\text{FOV}\\approx 2x_R\\propto w_0^2,\\qquad \\text{DOF}_{\\text{det}}\\approx\\frac{\\lambda n}{\\mathrm{NA}_{\\text{det}}^2}"}</Tex></div>
          <p>The sheet is a Gaussian beam focused in one direction only. Sectioning needs a sheet no thicker than the detection depth of field over the whole field of view; for a 200 µm field at 488 nm that means w₀ ≈ 5 µm, so high-resolution light-sheets image smaller fields or tile them.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Ways around the trade-off: scanned Bessel beams (Planchon 2011, with two-photon or structured illumination to suppress the side lobes), lattice light sheets (Chen 2014: an optical lattice whose interference cancels most of the side lobes), axially swept light sheets (the waist moves across the field synchronized with the camera's rolling shutter), and tiling. Practical artifacts: absorbing or scattering objects cast stripes along the sheet (fixed by pivoting the sheet or illuminating from both sides), and the sample must be reachable from the side (open-top and single-objective oblique designs such as OPM/SCAPE relax this).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Seeing transparent cells without labels" kind="numerical" id="labelfree">
        <p>Living cells are nearly transparent: they barely absorb light, they only delay it a little (a phase shift), and cameras cannot see phase. <T id="phase-contrast">Phase contrast</T>, <T id="dic">DIC</T> and darkfield are optical tricks, done in the objective's back focal plane, that turn phase into brightness. Each image below is computed from the same cell by Fourier optics.</p>
        <LabelFreeLab />
      </LessonBlock>

      <LessonBlock title="Fluorescence: one photon or two" kind="exact" id="photons">
        <p>A dye absorbs a photon, loses a little energy, and emits a redder photon a few nanoseconds later. In two-photon excitation, two infrared photons arriving together do the job of one visible photon. Change the wavelength and compare the energies.</p>
        <Jablonski />
        <p>Because two photons must arrive within about a femtosecond of each other, the rate of two-photon excitation goes as the <b>square</b> of the intensity. That single fact explains its strengths: excitation only at the focus, and none from scattered light.</p>
        <PowerLaw />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"E=\\frac{hc}{\\lambda},\\qquad S_{1p}\\propto\\sigma_1 I,\\qquad S_{2p}\\propto\\sigma_2 I^2\\;\\Rightarrow\\;\\int S_{2p}\\,dA\\propto\\frac{P^2}{A(z)}\\propto\\frac{1}{z^2}"}</Tex></div>
          <p>For one-photon excitation the total fluorescence from each plane is the same (∫I dA = P), so every plane glows. For two-photon it scales as P²/A, and the beam area A(z) grows as z² away from focus, so planes far from focus barely contribute.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lasers and pulses" kind="approx" id="lasers">
        <p>To make two-photon excitation efficient without cooking the tissue, the light is squeezed into femtosecond pulses: the same average power (and heating), but enormous peak power. Change the pulse train and watch the gain.</p>
        <PulseCalculator />
        <h4 id="two-photon-laser">Femtosecond pulses in a two-photon microscope</h4>
        <p>First, watch the ideas in slow motion: a pulse stretching in glass, the same energy delivered as a steady beam or as bursts, and pulses arriving while the beam scans across pixels.</p>
        <PulseAnimations />
        <p>What do "80 MHz, 100 fs, 30 mW" actually do to an image? Follow the light at three time scales: one pulse lasts about 100 femtoseconds; pulses arrive every 12.5 nanoseconds; and one pixel collects light for about a microsecond, about 80 pulses. Change the settings, try the presets, and watch the photons per pixel, the image and the cost to the sample.</p>
        <TwoPhotonLaserLab />
        <Callout kind="key">Average power sets the heating; peak power sets the signal. Two-photon signal grows as P̄²/(fτ), so shorter pulses and lower repetition rates give more signal for the same heat, until each pulse excites every molecule (saturation) or the peak intensity starts to damage the tissue (∝ intensity<sup>2.5</sup>).</Callout>
        <Callout kind="misconception" title="Shorter pulses are always better">Only if they arrive short. A 50 fs pulse has a 25 nm wide spectrum, and the several centimeters of glass in an objective and scan optics (5 000–20 000 fs² of dispersion) stretch it to several hundred femtoseconds, longer than a 200 fs pulse would be after the same glass. Lasers for very short pulses come with a pre-compressor.</Callout>
        <LaserTable />
        <p>The other reason to use infrared is scattering: tissue scatters red and infrared light much less than blue. Compare how much light still reaches the focus unscattered at depth.</p>
        <DepthInTissue />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"P_{\\text{peak}}\\approx\\frac{\\bar P}{f\\,\\tau},\\qquad \\langle I^2\\rangle=\\frac{\\bar I^2}{f\\,\\tau}\\ \\ (\\text{two-photon gain}),\\qquad I_{\\text{ballistic}}(z)=I_0\\,e^{-z/\\ell_s}"}</Tex></div>
          <p>At 80 MHz and 100 fs the duty cycle fτ is 8×10⁻⁶: the two-photon signal is 125 000 times what the same average power would give as continuous light. ℓ<sub>s</sub> is the scattering length, about 50–100 µm in brain at 500 nm and 150–200 µm at 900 nm.</p>
          <div className="eq-box"><Tex block>{"\\begin{gathered}n_a\\approx\\frac{\\delta\\,\\bar P^2}{\\tau f^2}\\left(\\frac{\\pi\\,NA^2}{h c\\lambda}\\right)^2\\ \\text{(excitations per molecule per pulse)},\\\\ F\\propto f\\,\\big(1-e^{-n_a}\\big),\\qquad \\tau_{\\text{out}}=\\tau\\sqrt{1+\\Big(\\frac{4\\ln 2\\;\\text{GDD}}{\\tau^2}\\Big)^2},\\qquad \\Delta\\nu\\,\\tau=0.441\\end{gathered}"}</Tex></div>
          <p>The first formula (Denk, Strickler and Webb) says the excitations per pulse scale as P̄²/(τf²): halving the repetition rate at the same average power quadruples the excitation per pulse and doubles the signal per second. It saturates when n<sub>a</sub> approaches 1, since a molecule can only be excited once per pulse, which also blurs the focus because the dim edges catch up with the saturated center. The pulse period should also be several fluorescence lifetimes long (12.5 ns against 2–4 ns at 80 MHz).</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Practical numbers: a Ti:sapphire laser gives 2–4 W at 80 MHz (25–50 nJ per pulse); fixed-wavelength fiber lasers at 920 or 1040 nm give 1–5 W; low-repetition-rate amplified sources (1–4 MHz, µJ pulses) are used for deep two-photon and for three-photon imaging at 1300 and 1700 nm, where the signal goes as 1/(fτ)². Dispersion is measured as GDD (fs²); a 100 fs pulse at 920 nm doubles in length after about 6 000 fs², so most commercial systems pre-chirp with prisms, gratings or chirped mirrors. Pulse width is checked with an autocorrelator at the sample plane. Pixel dwell time sets the photons per pixel, but resonant scanners (dwell ~0.1 µs, ~8 pulses per pixel) trade photons for frame rate, which is why fast imaging needs more power or more pulses (higher repetition rate) per pixel. Photodamage at the focus rises roughly as intensity<sup>2–2.5</sup> (Koester 1999; Hopt and Neher 2001); heating from water absorption at 920 nm limits average power to roughly 100–200 mW at the surface for long sessions in mouse cortex (Podgorski and Ranganathan 2016).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Separating the colors: the filter cube" kind="illustrative" id="filters">
        <p>Fluorescence is typically 10⁴ to 10⁶ times weaker than the excitation light, so it can only be seen because it has a different color. A <T id="dichroic">dichroic mirror</T> and filters split the two. Move the filter edges and see how much signal you keep, and when excitation light starts to leak through.</p>
        <FilterCube />
      </LessonBlock>

      <LessonBlock title="FRET and BRET: a ruler for molecules" kind="exact" id="fret">
        <p>Two dyes a few nanometers apart can pass energy directly from one (the donor) to the other (the acceptor), without a photon, by <T id="fret">Förster resonance energy transfer</T>. The efficiency falls with the sixth power of the distance, so the color of the light reports distances far below the diffraction limit (but not images). In <T id="bret">BRET</T> the donor is an enzyme that makes its own light.</p>
        <FretRuler />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"E=\\frac{1}{1+(r/R_0)^6},\\qquad R_0^6\\propto\\frac{\\kappa^2\\,Q_D\\,J}{n^4}"}</Tex></div>
          <p>R₀ depends on the donor quantum yield Q<sub>D</sub>, the overlap J between donor emission and acceptor absorption spectra, the relative orientation κ² (2/3 for freely rotating dyes) and the index n.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Beyond the diffraction limit" kind="approx" id="superres">
        <p>The PSF cannot be made much smaller than λ/(2NA), about 200–250 nm. Super-resolution methods all play the same trick: use the molecules themselves, switching them on and off so that neighbors inside one PSF are not seen at the same time (STED, PALM/STORM), or code fine detail into coarse patterns (SIM). Or make the sample bigger (expansion). Try each.</p>
        <SuperResolution />
        <SuperResTable />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"d_{\\text{STED}}\\approx\\frac{\\lambda}{2\\,\\mathrm{NA}\\sqrt{1+I/I_s}},\\qquad \\sigma_{\\text{loc}}\\approx\\frac{\\sigma_{\\text{PSF}}}{\\sqrt{N}},\\qquad k_{\\text{SIM}}\\le\\frac{2\\,\\mathrm{NA}}{\\lambda}+k_{\\text{pattern}}"}</Tex></div>
          <p>STED improves as the depletion intensity rises above the saturation intensity I<sub>s</sub>; localization improves with the number of detected photons N (plus background and pixel terms in the full Thompson–Mortensen formula); SIM at most doubles the frequency support, because the pattern itself must pass the optics.</p>
        </AtLevel>
        <Callout kind="misconception" title="Super-resolution beats physics">None of these break the diffraction limit of the optics: they add information the optics never had to carry, from switching, known illumination patterns, or the sample. They pay in photons, time, special dyes or sample preparation.</Callout>
      </LessonBlock>

      <LessonBlock title="Detectors: turning photons into numbers" kind="numerical" id="detectors">
        <p>The last step decides how many of the hard-won photons become useful signal. A scanning microscope uses a single, very sensitive point detector (a <T id="pmt">PMT</T>); a widefield microscope uses a camera with millions of pixels (<T id="scmos">sCMOS</T>, EMCCD). Even a perfect detector shows <T id="shot-noise">shot noise</T>; real ones add <T id="read-noise">read noise</T>, gain noise and dark counts, and miss some photons (<T id="quantum-efficiency">quantum efficiency</T>). Drag the light level down and watch which detector survives.</p>
        <DetectorLab />
        <DetectorTable />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\mathrm{SNR}=\\frac{\\eta N}{\\sqrt{F^2\\,(\\eta N + D\\,t)+\\sigma_r^2/G^2}}"}</Tex></div>
          <p>η: quantum efficiency; N: photons; D·t: dark counts; σ<sub>r</sub>: read noise (electrons); G: gain before readout; F: excess noise factor (√2 for EMCCD, about 1.1–1.3 for PMTs, 1 for sCMOS). Gain divides away the read noise at the cost of F; at high light every detector approaches the shot-noise limit √(ηN).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Deconvolution: undoing the blur" kind="numerical" id="deconvolution">
        <p>Every image is the sample convolved with the PSF, plus noise. If the <T id="psf">PSF</T> is known, the blur can be partly undone in software: <T id="deconvolution">deconvolution</T>. In Fourier space blurring is a multiplication by the <T id="otf">OTF</T>, so undoing it is a division, and that is where the difficulty lies. Change the blur, the light level and the method.</p>
        <DeconvolutionLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"g=h\\otimes f+n,\\qquad \\hat F_{\\text{Wiener}}=\\frac{H^{*}\\,G}{|H|^2+K},\\qquad f^{(k+1)}=f^{(k)}\\cdot\\Big[h^{\\dagger}\\otimes\\frac{g}{h\\otimes f^{(k)}}\\Big]"}</Tex></div>
          <p>K ≈ noise power / signal power: where |H|² ≪ K the filter gives up instead of amplifying noise. Richardson–Lucy (h<sup>†</sup>: the PSF mirrored) multiplies the estimate by the back-projected ratio of data to prediction; it keeps the image positive and maximizes the Poisson likelihood.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>In 3D the missing cone of the widefield OTF (no axial frequencies at low lateral frequency) is where deconvolution struggles most. Practical tools add regularization (total variation, Tikhonov), stop early, or use a measured PSF from sub-resolution beads; a wrong PSF (spherical aberration from index mismatch) causes ringing and false structure.</p>
        </AtLevel>
        <Callout kind="misconception" title="Deconvolution beats the diffraction limit">It cannot restore frequencies the objective did not pass at all (above 2NA/λ). It restores the contrast of frequencies the OTF passed weakly, which sharpens the image and improves the measurable resolution, but only as far as the noise allows.</Callout>
      </LessonBlock>

      <LessonBlock title="Adaptive optics: correcting the sample's aberrations" kind="numerical" id="adaptive">
        <p>An objective is corrected for a perfect sample: the right coverslip, the right medium, no structure. Real tissue has a different refractive index and is full of structure, so the deeper you image, the more the wavefront is distorted, the focus spreads, and signal and resolution collapse. <T id="adaptive-optics">Adaptive optics</T> measures the distortion and puts the opposite shape on a deformable mirror in the pupil: the <T id="zernike">Zernike</T> modes of earlier chapters, now in the microscope. Increase the depth, then correct.</p>
        <AdaptiveOpticsLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"W_{\\text{residual}}=W_{\\text{sample}}+W_{\\text{mirror}},\\qquad S\\approx e^{-(2\\pi\\sigma_W)^2},\\qquad \\sigma_W^2=\\sum_j c_j^2"}</Tex></div>
          <p>With orthonormal Zernike modes the RMS error is the root-sum-square of the coefficients, so each mode can be corrected independently: the basis of modal sensorless AO. A Shack–Hartmann sensor measures the local slope ∂W/∂x, ∂W/∂y in each lenslet; in deep tissue a "guide star" (a bright bead or a two-photon spot) provides the light to measure.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The miniscope: a microscope on a mouse's head" kind="illustrative" id="miniscope">
        <p>A <T id="miniscope">miniscope</T> packs the whole epi-fluorescence microscope (LED, filters, dichroic, objective, tube lens and CMOS sensor) into a few grams, so that neural activity can be imaged in a freely moving animal. A <T id="grin-lens">GRIN lens</T> often serves as the objective, or as an implanted relay to reach deep structures. Click through the parts.</p>
        <MiniscopeAnatomy />
        <h4>How a GRIN lens works</h4>
        <p>A <T id="grin-lens">GRIN (gradient-index) lens</T> is a glass rod with flat ends that focuses because its refractive index changes inside it: highest on the axis, falling toward the edge. Choose the light going in and the length of the rod, and watch the rays and the wavefronts.</p>
        <GrinExplorer />
        <p>Then design one: choose the sensor, magnification and NA, and see whether the field of view, pixel size and optics are balanced.</p>
        <MiniscopeDesigner />
        <AtLevel min="advanced">
          <Callout kind="caution" title="What the simple model leaves out">GRIN optics have strong field-dependent aberrations and chromatic focal shift; tissue scattering, not diffraction, usually sets the useful resolution in one-photon miniscopes; and motion, brain pulsation and background fluorescence need computational correction (for example motion registration and source extraction such as CNMF-E).</Callout>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The wider world of optical microscopy" kind="illustrative" id="map">
        <p>This chapter followed the fluorescence photon. Optical microscopy is much larger: open any entry for a one-line summary, or jump to the section that covers it.</p>
        <MicroscopyMap />
        <AtLevel min="advanced">
          <References items={[REFS.pawley, REFS.lakowicz, REFS.denk, REFS.axelrod, REFS.huisken, REFS.forster, REFS.hell, REFS.smlm, REFS.sim, REFS.exm, REFS.janesick, REFS.miniscope, REFS.grin, REFS.labelfree, REFS.kohler, REFS.decon, REFS.ao, REFS.confocal, REFS.ism, REFS.lightsheetAdv]} />
        </AtLevel>
        <MoreAt level="advanced" what="limitations and references" />
        <ExploreButton module="aperture" label="Explore NA and diffraction in the workspace" what="a high-NA objective-like configuration" preset={(A) => { A.system.apertureKind = 'NAimg'; A.system.apertureValue = 0.5; }} />
      </LessonBlock>
    </>
  );
}
