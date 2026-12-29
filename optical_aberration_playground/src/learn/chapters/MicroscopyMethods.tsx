/**
 * Chapter: microscopy methods. One- and two-photon excitation, optical sectioning, light sheets, label-free
 * contrast, FRET, super-resolution, deconvolution, adaptive optics and the miniscope.
 */
import { Try } from '../walks/tries';
import { Fold } from '../walks/Walk';
import { PhaseContrastWalk, PinholeWalk, PulseWalk } from '../walks/micro';
import { Tex, Kind } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { ModalityTable, SectioningLab } from '../micro/sectioning';
import { DepthInTissue, Jablonski, LaserTable, PowerLaw, PulseCalculator } from '../micro/photons';
import { FretRuler } from '../micro/fret';
import { SuperResolution, SuperResTable } from '../micro/superres';
import { MiniscopeAnatomy, MiniscopeDesigner } from '../micro/miniscope';
import { GrinExplorer } from '../micro/grin';
import { LabelFreeLab, MicroscopyMap } from '../micro/labelfree';
import { DeconvolutionLab } from '../micro/deconvolution';
import { AdaptiveOpticsLab } from '../micro/adaptive';
import { ConfocalPinhole } from '../micro/pinhole';
import { LightSheetLab } from '../micro/sheet';
import { LatticeLab } from '../micro/latticeLab';
import { LatticeWalk, LightSheetWalk } from '../walks/sheets';
import { TwoPhotonLaserLab } from '../micro/tplaser';
import { PulseAnimations } from '../micro/pulseanim';

export default function MicroscopyMethodsChapter() {
  return (
    <>
      <LessonBlock title="Fluorescence: one photon or two" kind="exact" id="photons">
        <p>A dye absorbs a photon, loses a little energy, and emits a redder photon a few nanoseconds later. In two-photon excitation, two infrared photons arriving together do the job of one visible photon. Change the wavelength and compare the energies.</p>
        <Try id="photons" />
        <Jablonski />
        <p>Because two photons must arrive within about a femtosecond of each other, the rate of two-photon excitation goes as the <b>square</b> of the intensity. That single fact explains its strengths: excitation only at the focus, and none from scattered light.</p>
        <PowerLaw />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"E=\\frac{hc}{\\lambda},\\qquad S_{1p}\\propto\\sigma_1 I,\\qquad S_{2p}\\propto\\sigma_2 I^2\\;\\Rightarrow\\;\\int S_{2p}\\,dA\\propto\\frac{P^2}{A(z)}\\propto\\frac{1}{z^2}"}</Tex></div>
          <p>For one-photon excitation the total fluorescence from each plane is the same (∫I dA = P), so every plane glows. For two-photon it scales as P²/A, and the beam area A(z) grows as z² away from focus, so planes far from focus barely contribute.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Types of microscopes: where does the light come from?" kind="approx" id="sectioning">
        <p>A widefield microscope sees every fluorescent molecule in the cone, in focus or not. In a thick sample the out-of-focus ones add a haze that can swamp the in-focus signal. Each other type of microscope is a different trick for keeping only light from one plane: a pinhole (<T id="confocal">confocal</T>), nonlinear excitation (<T id="two-photon">two-photon</T>), side illumination (<T id="light-sheet">light sheet</T>) or an evanescent wave (<T id="tirf">TIRF</T>). Switch between them on the same sample and move the focus.</p>
        <Try id="sectioning" />
        <SectioningLab />
        <ModalityTable />
        <p className="muted">Depths and damage are typical orders of magnitude in scattering tissue such as the mouse brain. <Kind k="illustrative" /></p>
      </LessonBlock>

      <LessonBlock title="The confocal pinhole: how big should it be?" kind="numerical" id="confocal-pinhole">
        <p>In a <T id="confocal">confocal</T> microscope a laser spot scans the sample, and the fluorescence is focused back onto a pinhole in front of the detector. Light from the focal plane converges onto the pinhole; light from above or below arrives spread out and is mostly blocked. Pinhole size is measured in <T id="airy-unit">Airy units</T>: 1 AU is the diameter of the Airy disk, projected back to the sample. Change it and watch three things at once: resolution, sectioning and signal.</p>
        <PinholeWalk />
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
        <p>A confocal still lights the whole cone above and below the focus; the pinhole only discards that light, and the dye there bleaches anyway. A <T id="light-sheet">light-sheet</T> microscope avoids lighting it at all: a thin sheet enters from the side, and a second objective at 90° images the lit plane onto a camera. The catch is that a focused beam stays thin only over a short distance. </p>
        <LightSheetWalk />
        <p>Now with numbers: change the sheet and look at both the side view and the camera image.</p>
        <Try id="light-sheet" />
        <LightSheetLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"w(x)=w_0\\sqrt{1+\\Big(\\frac{x}{x_R}\\Big)^2},\\qquad x_R=\\frac{\\pi w_0^2 n}{\\lambda},\\qquad \\text{FOV}\\approx 2x_R\\propto w_0^2,\\qquad \\text{DOF}_{\\text{det}}\\approx\\frac{\\lambda n}{\\mathrm{NA}_{\\text{det}}^2}"}</Tex></div>
          <p>The sheet is a Gaussian beam focused in one direction only. Sectioning needs a sheet no thicker than the detection depth of field over the whole field of view; for a 200 µm field at 488 nm that means w₀ ≈ 5 µm, so high-resolution light-sheets image smaller fields or tile them.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Ways around the trade-off: scanned Bessel beams (Planchon 2011, with two-photon or structured illumination to suppress the side lobes), lattice light sheets (next section), axially swept light sheets (the waist moves across the field synchronized with the camera's rolling shutter), and tiling. Practical artifacts: absorbing or scattering objects cast stripes along the sheet (fixed by pivoting the sheet or illuminating from both sides), and the sample must be reachable from the side (open-top and single-objective oblique designs such as OPM/SCAPE relax this).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lattice light-sheet: a thin sheet that stays thin" kind="numerical" id="lattice-light-sheet">
        <p>The last section ended with a dilemma: a sheet thin enough to section a single cell is too short to cover it. A <T id="lattice-light-sheet">lattice light-sheet</T> microscope makes the sheet from a few tilted waves that interfere. The pattern keeps its thin core over a longer distance, and it spreads the light over many weak points instead of one bright one. That is why it is used to film living cells in 3D for a long time.</p>
        <LatticeWalk />
        <Try id="lattice-light-sheet" />
        <LatticeLab />
        <Callout kind="key" title="A lattice does not beat diffraction">It is a trade. For the same length, the hexagonal lattice has a thinner central layer than a Gaussian sheet, but more of its light goes into side bands. The square lattice has weak side bands, and its central layer is about as thick as that of a Gaussian sheet of the same length.</Callout>
        <Fold title="Which light sheet for which sample?">
          <table className="calc-table">
            <thead><tr><th>Sheet</th><th>How it is made</th><th>Strength</th><th>Price</th><th>Typical use</th></tr></thead>
            <tbody>
              <tr><td>Gaussian</td><td>a cylindrical lens, or a beam swept sideways</td><td>simple; no side bands</td><td>thin or long, not both</td><td>embryos, cleared tissue, large fields</td></tr>
              <tr><td>Axially swept Gaussian</td><td>a short, thin waist is moved along the sheet, in step with the camera’s <T id="rolling-shutter">rolling shutter</T></td><td>thin everywhere, no side bands</td><td>each point is lit only part of the time</td><td>cleared tissue at even resolution</td></tr>
              <tr><td>Bessel, swept</td><td>a ring in the pupil</td><td>thin and long</td><td>strong side bands, very bright core</td><td>single cells; with two-photon light, thicker samples</td></tr>
              <tr><td>Square lattice</td><td>four spots on the ring</td><td>light stays near the plane; gentle</td><td>central layer no thinner than a Gaussian one</td><td>delicate cells, long movies</td></tr>
              <tr><td>Hexagonal lattice</td><td>six spots on the ring</td><td>thinnest layer for its length; gentle</td><td>side bands; needs deconvolution</td><td>fine structure inside thin cells</td></tr>
            </tbody>
          </table>
        </Fold>
        <Fold title="Inside a lattice light-sheet microscope">
          <ol>
            <li>A laser beam is stretched into a line and falls on a pattern display (a spatial light modulator), which shows the lattice.</li>
            <li>A lens sends the light onto a mask with a thin ring-shaped opening. Only the spots that lie on the ring pass.</li>
            <li>The mask is imaged into the pupil of the illumination objective (NA 0.65 in the first instrument). A fast mirror shakes the lattice sideways.</li>
            <li>A second objective at 90° (NA 1.1) looks at the lit plane. Both dip into the liquid around the sample, which sits on a small cover glass.</li>
            <li>The sheet and the focus move together through the cell, or the sample moves through them.</li>
          </ol>
          <p>The first instrument reported about 230 nm resolution sideways and 370 nm in depth with the shaken lattice, at up to about 100 planes per second. It works best with single cells and thin, clear samples: deeper in tissue, <T id="aberration">aberrations</T> and scattering spoil the interference, unless <T id="adaptive-optics">adaptive optics</T> corrects them.</p>
        </Fold>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"k_x=\\frac{2\\pi}{\\lambda}\\sqrt{n^2-\\mathrm{NA}^2},\\qquad L\\sim\\frac{\\lambda}{\\sqrt{n^2-\\mathrm{NA}_{\\text{in}}^2}-\\sqrt{n^2-\\mathrm{NA}_{\\text{out}}^2}},\\qquad I_{\\text{sheet}}(x,z)=\\sum_{k_y}\\Big|\\sum_{k_z}A\\,e^{i(k_x x+k_z z)}\\Big|^2"}</Tex></div>
          <p>Waves with the same NA have the same k<sub>x</sub>, so their pattern does not change along x. A ring of finite width contains a range of k<sub>x</sub>, and the length L is set by that range. Shaking the lattice along y averages out the interference between different k<sub>y</sub>, so only waves in the same column of the pupil interfere in the average.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p><b>Is a lattice better than a Gaussian sheet?</b> The published answers differ. Chang, Dean and Fiolka (2020) found square lattices and Gaussian sheets of the same length practically indistinguishable, with less out-of-focus blur for the Gaussian. Liu et al. (2023) found that lattices give finer depth resolution than Gaussian sheets of similar length, and that deconvolution returns the light of the side bands to where it came from. Much depends on the exact lattice and on the measure: the full width at half maximum used in the lab above describes only the central layer, not the finest detail that the sheet can carry.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lasers and pulses: average and peak power" kind="approx" id="lasers">
        <p>To make two-photon excitation efficient without cooking the tissue, the light is squeezed into femtosecond pulses: the same average power (and heating), but enormous peak power. Change the pulse train and watch the gain.</p>
        <PulseWalk />
        <PulseCalculator />
      </LessonBlock>

      <LessonBlock title="Femtosecond pulses in a two-photon microscope" kind="approx" id="two-photon-laser">
        <p>First, watch the ideas in slow motion: a pulse stretching in glass, the same energy delivered as a steady beam or as bursts, and pulses arriving while the beam scans across pixels.</p>
        <Try id="two-photon-laser" />
        <PulseAnimations />
        <p>What do "80 MHz, 100 fs, 30 mW" actually do to an image? Follow the light at three time scales: one pulse lasts about 100 femtoseconds; pulses arrive every 12.5 nanoseconds; and one pixel collects light for about a microsecond, about 80 pulses. Change the settings, try the presets, and watch the photons per pixel, the image and the cost to the sample.</p>
        <TwoPhotonLaserLab />
        <Callout kind="key">Average power sets the heating; peak power sets the signal. Two-photon signal grows as <Tex>{'\\bar P^2'}</Tex>/(fτ), so shorter pulses and lower repetition rates give more signal for the same heat, until each pulse excites every molecule (saturation) or the peak intensity starts to damage the tissue (∝ intensity<sup>2.5</sup>).</Callout>
        <Callout kind="misconception" title="Shorter pulses are always better">Only if they arrive short. A 50 fs pulse has a 25 nm wide spectrum, and the several centimeters of glass in an objective and scan optics (5 000–20 000 fs² of dispersion) stretch it to several hundred femtoseconds, longer than a 200 fs pulse would be after the same glass. Lasers for very short pulses come with a pre-compressor.</Callout>
        <Fold title="Lasers used in microscopes: a comparison table"><LaserTable /></Fold>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"P_{\\text{peak}}\\approx\\frac{\\bar P}{f\\,\\tau},\\qquad \\langle I^2\\rangle=\\frac{\\bar I^2}{f\\,\\tau}\\ \\ (\\text{two-photon gain}),\\qquad I_{\\text{ballistic}}(z)=I_0\\,e^{-z/\\ell_s}"}</Tex></div>
          <p>At 80 MHz and 100 fs the duty cycle fτ is 8×10⁻⁶: the two-photon signal is 125 000 times what the same average power would give as continuous light. ℓ<sub>s</sub> is the scattering length, about 50–100 µm in brain at 500 nm and 150–200 µm at 900 nm.</p>
          <div className="eq-box"><Tex block>{"\\begin{gathered}n_a\\approx\\frac{\\delta\\,\\bar P^2}{\\tau f^2}\\left(\\frac{\\pi\\,NA^2}{h c\\lambda}\\right)^2\\ \\text{(excitations per molecule per pulse)},\\\\ F\\propto f\\,\\big(1-e^{-n_a}\\big),\\qquad \\tau_{\\text{out}}=\\tau\\sqrt{1+\\Big(\\frac{4\\ln 2\\;\\text{GDD}}{\\tau^2}\\Big)^2},\\qquad \\Delta\\nu\\,\\tau=0.441\\end{gathered}"}</Tex></div>
          <p>The first formula (Denk, Strickler and Webb) says the excitations per pulse scale as <Tex>{'\\bar P^2'}</Tex>/(τf²): halving the repetition rate at the same average power quadruples the excitation per pulse and doubles the signal per second. It saturates when n<sub>a</sub> approaches 1, since a molecule can only be excited once per pulse, which also blurs the focus because the dim edges catch up with the saturated center. The pulse period should also be several fluorescence lifetimes long (12.5 ns against 2–4 ns at 80 MHz).</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Practical numbers: a Ti:sapphire laser gives 2–4 W at 80 MHz (25–50 nJ per pulse); fixed-wavelength fiber lasers at 920 or 1040 nm give 1–5 W; low-repetition-rate amplified sources (1–4 MHz, µJ pulses) are used for deep two-photon and for three-photon imaging at 1300 and 1700 nm, where the signal goes as 1/(fτ)². Dispersion is measured as GDD (fs²); a 100 fs pulse at 920 nm doubles in length after about 6 000 fs², so most commercial systems pre-chirp with prisms, gratings or chirped mirrors. Pulse width is checked with an autocorrelator at the sample plane. Pixel dwell time sets the photons per pixel, but resonant scanners (dwell ~0.1 µs, ~8 pulses per pixel) trade photons for frame rate, which is why fast imaging needs more power or more pulses (higher repetition rate) per pixel. Photodamage at the focus rises roughly as intensity<sup>2–2.5</sup> (Koester 1999; Hopt and Neher 2001); heating from water absorption at 920 nm limits average power to roughly 100–200 mW at the surface for long sessions in mouse cortex (Podgorski and Ranganathan 2016).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Why infrared goes deeper into tissue" kind="approx" id="depth-tissue">
        <p>Short pulses are one reason two-photon microscopes use infrared lasers. The other is scattering: tissue scatters red and infrared light much less than blue. Compare how much light still reaches the focus unscattered at depth.</p>
        <Try id="depth-tissue" />
        <DepthInTissue />
      </LessonBlock>

      <LessonBlock title="Seeing transparent cells without labels" kind="numerical" id="labelfree">
        <p>Living cells are nearly transparent: they barely absorb light, they only delay it a little (a phase shift), and cameras cannot see phase. <T id="phase-contrast">Phase contrast</T>, <T id="dic">DIC</T> and darkfield are optical tricks, done in the objective's back focal plane, that turn phase into brightness. Each image below is computed from the same cell by Fourier optics.</p>
        <PhaseContrastWalk />
        <LabelFreeLab />
      </LessonBlock>

      <LessonBlock title="FRET and BRET: a ruler for molecules" kind="exact" id="fret">
        <p>Two dyes a few nanometers apart can pass energy directly from one (the donor) to the other (the acceptor), without a photon, by <T id="fret">Förster resonance energy transfer</T>. The efficiency falls with the sixth power of the distance, so the color of the light reports distances far below the diffraction limit (but not images). In <T id="bret">BRET</T> the donor is an enzyme that makes its own light.</p>
        <Try id="fret" />
        <FretRuler />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"E=\\frac{1}{1+(r/R_0)^6},\\qquad R_0^6\\propto\\frac{\\kappa^2\\,Q_D\\,J}{n^4}"}</Tex></div>
          <p>R₀ depends on the donor quantum yield Q<sub>D</sub>, the overlap J between donor emission and acceptor absorption spectra, the relative orientation κ² (2/3 for freely rotating dyes) and the index n.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Beyond the diffraction limit" kind="approx" id="superres">
        <p>The PSF cannot be made much smaller than λ/(2NA), about 200–250 nm. Super-resolution methods all play the same trick: use the molecules themselves, switching them on and off so that neighbors inside one PSF are not seen at the same time (STED, PALM/STORM), or code fine detail into coarse patterns (SIM). Or make the sample bigger (expansion). Try each.</p>
        <Try id="superres" />
        <SuperResolution />
        <SuperResTable />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"d_{\\text{STED}}\\approx\\frac{\\lambda}{2\\,\\mathrm{NA}\\sqrt{1+I/I_s}},\\qquad \\sigma_{\\text{loc}}\\approx\\frac{\\sigma_{\\text{PSF}}}{\\sqrt{N}},\\qquad k_{\\text{SIM}}\\le\\frac{2\\,\\mathrm{NA}}{\\lambda}+k_{\\text{pattern}}"}</Tex></div>
          <p>STED improves as the depletion intensity rises above the saturation intensity I<sub>s</sub>; localization improves with the number of detected photons N (plus background and pixel terms in the full Thompson–Mortensen formula); SIM at most doubles the frequency support, because the pattern itself must pass the optics.</p>
        </AtLevel>
        <Callout kind="misconception" title="Super-resolution beats physics">None of these break the diffraction limit of the optics: they add information the optics never had to carry, from switching, known illumination patterns, or the sample. They pay in photons, time, special dyes or sample preparation.</Callout>
      </LessonBlock>

      <LessonBlock title="Deconvolution: undoing the blur" kind="numerical" id="deconvolution">
        <p>Every image is the sample convolved with the PSF, plus noise. If the <T id="psf">PSF</T> is known, the blur can be partly undone in software: <T id="deconvolution">deconvolution</T>. In Fourier space blurring is a multiplication by the <T id="otf">OTF</T>, so undoing it is a division, and that is where the difficulty lies. Change the blur, the light level and the method.</p>
        <Try id="deconvolution" />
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
        <p>An objective is corrected for a perfect sample: the right coverslip, the right medium, no structure. Real tissue has a different refractive index and is full of structure, so the deeper you image, the more the wavefront is distorted, the focus spreads, and signal and resolution collapse. <T id="adaptive-optics">Adaptive optics</T> measures the distortion and puts the opposite shape on a deformable mirror in the pupil: the <T id="zernike">Zernike</T> modes of <ChapterRef id="zernike" />, now in the microscope. Increase the depth, then correct.</p>
        <Try id="adaptive" />
        <AdaptiveOpticsLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"W_{\\text{residual}}=W_{\\text{sample}}+W_{\\text{mirror}},\\qquad S\\approx e^{-(2\\pi\\sigma_W)^2},\\qquad \\sigma_W^2=\\sum_j c_j^2"}</Tex></div>
          <p>With orthonormal Zernike modes the RMS error is the root-sum-square of the coefficients, so each mode can be corrected independently: the basis of modal sensorless AO. A Shack–Hartmann sensor measures the local slope ∂W/∂x, ∂W/∂y in each lenslet; in deep tissue a "guide star" (a bright bead or a two-photon spot) provides the light to measure.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The miniscope: a microscope on a mouse's head" kind="illustrative" id="miniscope">
        <p>A <T id="miniscope">miniscope</T> packs the whole epi-fluorescence microscope (LED, filters, dichroic, objective, tube lens and CMOS sensor) into a few grams, so that neural activity can be imaged in a freely moving animal. A <T id="grin-lens">GRIN lens</T> often serves as the objective, or as an implanted relay to reach deep structures. Click through the parts.</p>
        <MiniscopeAnatomy />
      </LessonBlock>

      <LessonBlock title="How a GRIN lens works" kind="exact" id="grin">
        <p>A <T id="grin-lens">GRIN (gradient-index) lens</T> is a glass rod with flat ends that focuses because its refractive index changes inside it: highest on the axis, falling toward the edge. Choose the light going in and the length of the rod, and watch the rays and the wavefronts.</p>
        <Try id="grin" />
        <GrinExplorer />
      </LessonBlock>

      <LessonBlock title="Design a miniscope" kind="approx" id="miniscope-design">
        <p>Choose the sensor, magnification and NA, and see whether the field of view, pixel size and optics are balanced.</p>
        <Try id="miniscope-design" />
        <MiniscopeDesigner />
        <AtLevel min="advanced">
          <Callout kind="caution" title="What the simple model leaves out">GRIN optics have strong field-dependent aberrations and chromatic focal shift; tissue scattering, not diffraction, usually sets the useful resolution in one-photon miniscopes; and motion, brain pulsation and background fluorescence need computational correction (for example motion registration and source extraction such as CNMF-E).</Callout>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The wider world of optical microscopy" kind="illustrative" id="map">
        <p>These two chapters followed the fluorescence photon. Optical microscopy is much larger: open any entry for a one-line summary, or jump to the section that covers it.</p>
        <MicroscopyMap />
        <AtLevel min="advanced">
          <References items={[REFS.pawley, REFS.lakowicz, REFS.denk, REFS.axelrod, REFS.huisken, REFS.forster, REFS.hell, REFS.smlm, REFS.sim, REFS.exm, REFS.janesick, REFS.miniscope, REFS.grin, REFS.labelfree, REFS.kohler, REFS.decon, REFS.ao, REFS.confocal, REFS.ism, REFS.lightsheetAdv, REFS.latticeCompare]} />
        </AtLevel>
        <MoreAt level="advanced" what="limitations and references" />
        <ExploreButton module="aperture" label="Explore NA and diffraction in the workspace" what="a high-NA objective-like configuration" preset={(A) => { A.system.apertureKind = 'NAimg'; A.system.apertureValue = 0.5; }} />
      </LessonBlock>
    </>
  );
}
