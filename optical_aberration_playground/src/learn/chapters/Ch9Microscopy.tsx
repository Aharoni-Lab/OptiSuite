/**
 * Chapter 9 — Microscopy: from photons to pixels. NA and light collection, reading an objective, the
 * types of microscope as answers to out-of-focus light, one- and two-photon excitation and lasers,
 * FRET and BRET, super-resolution, detectors, and the miniscope.
 */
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
        <Callout kind="key">Setting up Köhler: focus the sample; close the field diaphragm and focus its edges with the condenser height; center it; open it just past the field of view; then set the aperture diaphragm to about 70–80% of the objective's NA. In epi-fluorescence the same idea applies, with the objective as condenser: the field diaphragm limits the lit area to what you image, sparing the rest from bleaching.</Callout>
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
        <Callout kind="caution" title="Immersion and coverslips">An oil objective needs oil, and a water objective water. Using the wrong medium, or a coverslip of the wrong thickness, adds <T id="spherical-aberration">spherical aberration</T> that grows with depth and NA (Chapter 4). Imaging deep into aqueous tissue with an oil lens is the classic case: water-immersion lenses are designed for it.</Callout>
      </LessonBlock>

      <LessonBlock title="Nyquist: how small should a pixel be?" kind="numerical" id="nyquist">
        <p>An objective delivers detail down to a certain size; a camera then chops the image into pixels. If the pixels (projected back onto the sample) are too large, they throw away detail the optics worked hard to deliver, or invent false patterns. The <T id="nyquist">Nyquist</T> criterion says how small is small enough: at least two pixels per period of the finest detail the objective passes.</p>
        <NyquistLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"f_c=\frac{2NA}{\lambda}\ \Rightarrow\ \Delta x_{\text{sample}}=\frac{p_{\text{camera}}}{M}\le\frac{1}{2f_c}=\frac{\lambda}{4NA}"}</Tex></div>
          <p>The incoherent transfer function (OTF) of the objective is exactly zero above f<sub>c</sub>, so the image is band-limited and the sampling theorem applies. Example: λ = 520 nm, NA 1.4 needs ≤ 93 nm at the sample, i.e. ≤ 5.6 µm camera pixels at 60×.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Types of microscopes: where does the light come from?" kind="approx" id="sectioning">
        <p>A widefield microscope sees every fluorescent molecule in the cone, in focus or not. In a thick sample the out-of-focus ones add a haze that can swamp the in-focus signal. Each other type of microscope is a different trick for keeping only light from one plane: a pinhole (<T id="confocal">confocal</T>), nonlinear excitation (<T id="two-photon">two-photon</T>), side illumination (<T id="light-sheet">light sheet</T>) or an evanescent wave (<T id="tirf">TIRF</T>). Switch between them on the same sample and move the focus.</p>
        <SectioningLab />
        <ModalityTable />
        <p className="muted">Depths and damage are typical orders of magnitude in scattering tissue such as the mouse brain. <Kind k="illustrative" /></p>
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
      </LessonBlock>

      <LessonBlock title="Lasers and pulses" kind="approx" id="lasers">
        <p>To make two-photon excitation efficient without cooking the tissue, the light is squeezed into femtosecond pulses: the same average power (and heating), but enormous peak power. Change the pulse train and watch the gain.</p>
        <PulseCalculator />
        <LaserTable />
        <p>The other reason to use infrared is scattering: tissue scatters red and infrared light much less than blue. Compare how much light still reaches the focus unscattered at depth.</p>
        <DepthInTissue />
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
        <Callout kind="misconception" title="Super-resolution beats physics">None of these break the diffraction limit of the optics: they add information the optics never had to carry, from switching, known illumination patterns, or the sample. They pay in photons, time, special dyes or sample preparation.</Callout>
      </LessonBlock>

      <LessonBlock title="Detectors: turning photons into numbers" kind="numerical" id="detectors">
        <p>The last step decides how many of the hard-won photons become useful signal. A scanning microscope uses a single, very sensitive point detector (a <T id="pmt">PMT</T>); a widefield microscope uses a camera with millions of pixels (<T id="scmos">sCMOS</T>, EMCCD). Even a perfect detector shows <T id="shot-noise">shot noise</T>; real ones add <T id="read-noise">read noise</T>, gain noise and dark counts, and miss some photons (<T id="quantum-efficiency">quantum efficiency</T>). Drag the light level down and watch which detector survives.</p>
        <DetectorLab />
        <DetectorTable />
      </LessonBlock>

      <LessonBlock title="Deconvolution: undoing the blur" kind="numerical" id="deconvolution">
        <p>Every image is the sample convolved with the PSF, plus noise. If the <T id="psf">PSF</T> is known, the blur can be partly undone in software: <T id="deconvolution">deconvolution</T>. In Fourier space blurring is a multiplication by the <T id="otf">OTF</T>, so undoing it is a division, and that is where the difficulty lies. Change the blur, the light level and the method.</p>
        <DeconvolutionLab />
        <Callout kind="misconception" title="Deconvolution beats the diffraction limit">It cannot restore frequencies the objective did not pass at all (above 2NA/λ). It restores the contrast of frequencies the OTF passed weakly, which sharpens the image and improves the measurable resolution, but only as far as the noise allows.</Callout>
      </LessonBlock>

      <LessonBlock title="Adaptive optics: correcting the sample's aberrations" kind="numerical" id="adaptive">
        <p>An objective is corrected for a perfect sample: the right coverslip, the right medium, no structure. Real tissue has a different refractive index and is full of structure, so the deeper you image, the more the wavefront is distorted, the focus spreads, and signal and resolution collapse. <T id="adaptive-optics">Adaptive optics</T> measures the distortion and puts the opposite shape on a deformable mirror in the pupil: the <T id="zernike">Zernike</T> modes of earlier chapters, now in the microscope. Increase the depth, then correct.</p>
        <AdaptiveOpticsLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"W_{\text{residual}}=W_{\text{sample}}+W_{\text{mirror}},\qquad S\approx e^{-(2\pi\sigma_W)^2},\qquad \sigma_W^2=\sum_j c_j^2"}</Tex></div>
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
          <References items={[REFS.pawley, REFS.lakowicz, REFS.denk, REFS.axelrod, REFS.huisken, REFS.forster, REFS.hell, REFS.smlm, REFS.sim, REFS.exm, REFS.janesick, REFS.miniscope, REFS.grin, REFS.labelfree, REFS.kohler, REFS.decon, REFS.ao]} />
        </AtLevel>
        <MoreAt level="advanced" what="limitations and references" />
        <ExploreButton module="aperture" label="Explore NA and diffraction in the workspace" what="a high-NA objective-like configuration" preset={(A) => { A.system.apertureKind = 'NAimg'; A.system.apertureValue = 0.5; }} />
      </LessonBlock>
    </>
  );
}
