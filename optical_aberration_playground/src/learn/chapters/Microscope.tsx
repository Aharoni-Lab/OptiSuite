/**
 * Chapter: the microscope as an instrument. Light path, filters, NA and light collection, objectives,
 * infinity optics, illumination, detectors and pixel size.
 */
import { Try } from '../walks/tries';
import { KohlerWalk } from '../walks/micro';
import { chNum } from '.';
import { Tex, Kind } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { NaCollection } from '../micro/collection';
import { ObjectiveCalculator } from '../micro/anatomy';
import { FilterCube } from '../micro/photons';
import { DetectorLab, DetectorTable } from '../micro/detectors';
import { EpiFluorescence } from '../micro/epi';
import { BrightnessBudget, EquationSheet } from '../micro/equations';
import { NyquistLab } from '../micro/nyquist';
import { CondenserAperture, KohlerDiagram } from '../micro/kohler';
import { InfinityLab } from '../micro/infinity';
import { HomogenizerLab } from '../micro/homogenizer';

export default function MicroscopeChapter() {
  return (
    <>
      <LessonBlock title="The journey of a fluorescence photon" kind="illustrative" id="journey">
        <p>Almost every modern biological microscope does the same five things: <b>excite</b> molecules with light, <b>collect</b> the light they emit, <b>separate</b> it from the excitation light, <b>form an image</b>, and <b>count</b> the photons. This chapter follows the instrument itself, from the light source to the camera; <ChapterRef id="microscopy-methods" /> then covers the sectioning step and everything built on it. Along the way, two questions decide almost every design choice: <i>how many photons can I get?</i> and <i>where did each photon come from?</i></p>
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
        <Try id="epi" />
        <EpiFluorescence />
        <Callout kind="key">Epi-illumination has two big advantages: most of the bright excitation light passes on through the sample, away from the detector, and the objective acts as its own condenser, so illumination and collection are always aligned.</Callout>
      </LessonBlock>

      <LessonBlock title="Separating the colors: the filter cube" kind="illustrative" id="filters">
        <p>Fluorescence is typically 10⁴ to 10⁶ times weaker than the excitation light, so it can only be seen because it has a different color. A <T id="dichroic">dichroic mirror</T> and filters split the two. Move the filter edges and see how much signal you keep, and when excitation light starts to leak through.</p>
        <Try id="filters" />
        <FilterCube />
      </LessonBlock>

      <LessonBlock title="NA: how much light an objective collects" kind="exact" id="na-collection">
        <p>A fluorescent molecule emits in all directions. The objective catches only the photons heading into its cone, of half-angle α. The <T id="na">numerical aperture</T> NA = n sin α measures that cone, including the refractive index n of the medium in front of the lens. Watch the photons: at low NA almost all of them are lost.</p>
        <Try id="na-collection" />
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
        <Try id="equations" />
        <EquationSheet />
        <h4>Why light collection goes as NA², and brightness as NA⁴</h4>
        <p>Three things set how bright a fluorescence image is: how strongly the sample is excited, what fraction of the emitted light the objective catches, and over how large an area of the camera that light is spread. Change NA and magnification and see each factor.</p>
        <BrightnessBudget />
        <Callout kind="misconception" title="A 100× objective gives a brighter image than a 60×">For the same NA, the higher magnification spreads the same light over (100/60)² ≈ 2.8× more camera area: each pixel gets less. A 60×/1.4 is brighter than a 100×/1.4, and a 40×/1.3 is brighter still.</Callout>
      </LessonBlock>

      <LessonBlock title="Reading an objective" kind="exact" id="objective">
        <p>Everything engraved on an objective matters. Pick a lens, then click each part of its engraving. The calculator derives the rest, using the tube lens: focal length, beam size at the back aperture, field of view, resolution, brightness and the camera pixel needed to sample it (<T id="nyquist">Nyquist</T>).</p>
        <Try id="objective" />
        <ObjectiveCalculator />
        <Callout kind="caution" title="Immersion and coverslips">An oil objective needs oil, and a water objective water. Using the wrong medium, or a coverslip of the wrong thickness, adds <T id="spherical-aberration">spherical aberration</T> that grows with depth and NA (Chapter {chNum('seidel')}). Imaging deep into aqueous tissue with an oil lens is the classic case: water-immersion lenses are designed for it.</Callout>
      </LessonBlock>

      <LessonBlock title="Infinity-corrected objectives and the tube lens" kind="exact" id="infinity">
        <p>An <T id="infinity-corrected">infinity-corrected</T> objective does not form an image by itself. It sends the light from each point of the sample out as a parallel beam; a separate <T id="tube-lens">tube lens</T> then focuses the beams onto the camera or the eyepiece. The engraved magnification is only true with the tube lens it was designed for.</p>
        <Try id="infinity" />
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

      <LessonBlock title="Köhler illumination: even light, controlled angles" kind="approx" id="kohler">
        <p>A lamp filament or LED die is anything but uniform, yet a good microscope lights its field perfectly evenly. The trick, due to August Köhler (1893), is to <i>never</i> image the source onto the sample. Instead the source is imaged onto the condenser's aperture diaphragm, so each point of the source becomes a parallel beam crossing the whole field, while a separate field diaphragm is imaged onto the sample. Compare with critical illumination, and open and close the two diaphragms.</p>
        <KohlerWalk />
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
        <Try id="homogenizer" />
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

      <LessonBlock title="Detectors: turning photons into numbers" kind="numerical" id="detectors">
        <p>The last step decides how many of the hard-won photons become useful signal. A scanning microscope uses a single, very sensitive point detector (a <T id="pmt">PMT</T>); a widefield microscope uses a camera with millions of pixels (<T id="scmos">sCMOS</T>, EMCCD). Even a perfect detector shows <T id="shot-noise">shot noise</T>; real ones add <T id="read-noise">read noise</T>, gain noise and dark counts, and miss some photons (<T id="quantum-efficiency">quantum efficiency</T>). Drag the light level down and watch which detector survives.</p>
        <Try id="detectors" />
        <DetectorLab />
        <DetectorTable />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\mathrm{SNR}=\\frac{\\eta N}{\\sqrt{F^2\\,(\\eta N + D\\,t)+\\sigma_r^2/G^2}}"}</Tex></div>
          <p>η: quantum efficiency; N: photons; D·t: dark counts; σ<sub>r</sub>: read noise (electrons); G: gain before readout; F: excess noise factor (√2 for EMCCD, about 1.1–1.3 for PMTs, 1 for sCMOS). Gain divides away the read noise at the cost of F; at high light every detector approaches the shot-noise limit √(ηN).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Nyquist: how small should a pixel be?" kind="numerical" id="nyquist">
        <p>An objective delivers detail down to a certain size; a camera then chops the image into pixels. If the pixels (projected back onto the sample) are too large, they throw away detail the optics worked hard to deliver, or invent false patterns. The <T id="nyquist">Nyquist</T> criterion says how small is small enough: at least two pixels per period of the finest detail the objective passes.</p>
        <Try id="nyquist" />
        <NyquistLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"f_c=\\frac{2NA}{\\lambda}\\ \\Rightarrow\\ \\Delta x_{\\text{sample}}=\\frac{p_{\\text{camera}}}{M}\\le\\frac{1}{2f_c}=\\frac{\\lambda}{4NA}"}</Tex></div>
          <p>The incoherent transfer function (OTF) of the objective is exactly zero above f<sub>c</sub>, so the image is band-limited and the sampling theorem applies. Example: λ = 520 nm, NA 1.4 needs ≤ 93 nm at the sample, i.e. ≤ 5.6 µm camera pixels at 60×.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Where to go next" kind="illustrative" id="microscope-next">
        <p>You now have the whole instrument: a source, an objective, filters, a tube lens and a detector matched to it. What it cannot do yet is reject light from other depths, see transparent cells well, or beat the diffraction limit. Those are different <i>methods</i> built on the same microscope, and the subject of <ChapterRef id="microscopy-methods" />.</p>
        <AtLevel min="advanced">
          <References items={[REFS.pawley, REFS.lakowicz, REFS.kohler, REFS.inoue, REFS.janesick, REFS.voelkel]} />
        </AtLevel>
        <MoreAt level="advanced" what="references" />
        <ExploreButton module="aperture" label="Explore NA and diffraction in the workspace" what="a high-NA objective-like configuration" preset={(A) => { A.system.apertureKind = 'NAimg'; A.system.apertureValue = 0.5; }} />
      </LessonBlock>
    </>
  );
}
