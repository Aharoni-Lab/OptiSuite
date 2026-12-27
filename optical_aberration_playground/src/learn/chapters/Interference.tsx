/**
 * Chapter: interference and coherence. Adding fields, the Michelson interferometer, temporal and spatial
 * coherence, thin films, and coherent versus incoherent imaging.
 */
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { TryThis } from '../space/guide';
import { CoherentImagingLab, MichelsonLab, ThinFilmLab, TwoCoherencesLab, TwoWavesLab } from '../basics/interferenceLabs';

export default function InterferenceChapter() {
  return (
    <>
      <LessonBlock title="Add the fields first, then square" kind="exact" id="two-waves">
        <p>When two light waves overlap, their electric fields add. A detector then measures the <T id="intensity">intensity</T>, which is the square of the total field. The order matters: squaring the sum is not the same as summing the squares, and the difference between the two is <T id="interference">interference</T>.</p>
        <TryThis
          steps={[
            <>Set the phase difference to 0°. Two equal waves give <b>four</b> times the intensity of one, not two.</>,
            <>Set it to 180°. The light disappears.</>,
            <>Lower the amplitude of wave 2 to 0.5 at 180°. The dark is no longer completely dark.</>,
          ]}
          notice={<>No energy is created or destroyed. Where one place gets four times the intensity, another gets none, and the average over the pattern is two.</>}
        />
        <TwoWavesLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"I=I_1+I_2+2\\sqrt{I_1I_2}\\,|\\gamma|\\cos\\Delta\\varphi,\\qquad \\Delta\\varphi=\\frac{2\\pi}{\\lambda}\\,\\mathrm{OPD}"}</Tex></div>
          <p>The last term is the interference. The <T id="coherence">degree of coherence</T> |γ| runs from 0, where only the intensities add, to 1.</p>
        </AtLevel>
        <Callout kind="note" title="Interference or diffraction?">They are the same physics: waves adding with their phases. By habit, we say <b>interference</b> when a few separate beams overlap, and <b>diffraction</b> when one wave is cut by an edge or an opening and its many parts overlap with each other (<ChapterRef id="diffraction" />). A double slit shows both: fine interference fringes inside a broad diffraction envelope.</Callout>
      </LessonBlock>

      <LessonBlock title="The Michelson interferometer: measuring with waves" kind="exact" id="michelson">
        <p>A beam splitter sends half of the light to each of two mirrors and brings the two halves back together. If one mirror moves by half a wavelength, its light travels a whole wavelength farther, and the detector goes from bright to dark to bright again. That is a ruler with marks about 300 nm apart.</p>
        <TryThis
          steps={[
            <>Choose <b>laser</b> and move the mirror. The fringes keep the same contrast everywhere.</>,
            <>Choose <b>LED</b>. The fringes fade within about 10 µm of equal arms.</>,
            <>Choose <b>white light</b>. Only two or three fringes are left, right at equal arms.</>,
          ]}
          notice={<>The distance over which fringes survive is the <T id="coherence-length">coherence length</T>. A long one is useful for measuring large distances. A short one is useful too: it marks the point of equal path exactly, which is how optical coherence tomography (OCT) sees depth in the retina.</>}
        />
        <MichelsonLab />
        <table className="calc-table">
          <thead><tr><th>Interferometer</th><th>How it splits the light</th><th>Typical use</th></tr></thead>
          <tbody>
            <tr><td><b>Michelson</b></td><td>one beam splitter, out and back along two arms</td><td>distance, OCT, infrared spectroscopy, gravitational waves</td></tr>
            <tr><td><b>Mach–Zehnder</b></td><td>one beam splitter to divide, a second to recombine</td><td>refractive-index changes, fiber and chip modulators</td></tr>
            <tr><td><b>Fizeau</b></td><td>reflections from a reference surface and a test surface in the same beam</td><td>testing lenses and mirrors (<ChapterRef id="measuring" />)</td></tr>
            <tr><td><b>Sagnac</b></td><td>two directions around the same loop</td><td>rotation sensors in aircraft</td></tr>
            <tr><td><b>Fabry–Perot</b></td><td>many reflections between two parallel mirrors</td><td>narrow filters, laser cavities</td></tr>
          </tbody>
        </table>
      </LessonBlock>

      <LessonBlock title="Two kinds of coherence" kind="exact" id="two-coherences">
        <p><T id="temporal-coherence">Temporal coherence</T> asks whether a wave still matches a <b>delayed</b> copy of itself. It depends on how many colors the light contains. <T id="spatial-coherence">Spatial coherence</T> asks whether the wave is in step at <b>two places side by side</b>. It depends on how large the source looks. The two are independent, and a double slit tells them apart.</p>
        <TryThis
          steps={[
            <>Raise only the <b>source size</b> to about 6 mrad. All fringes fade together, and at 11 mrad they are gone.</>,
            <>Set the source size back to 0 and raise the <b>width of the spectrum</b>. The central fringe stays perfect while the outer ones wash out.</>,
          ]}
          notice={<>So a star seen through a color filter and a wide lamp seen through the same filter have the same temporal coherence but very different spatial coherence. A laser usually has both; an LED behind a pinhole has mainly spatial coherence.</>}
        />
        <TwoCoherencesLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\ell_c\\approx\\frac{\\lambda^2}{\\Delta\\lambda},\\qquad d_c\\approx\\frac{\\lambda}{\\theta_{\\text{source}}}"}</Tex></div>
          <p>ℓ<sub>c</sub> is the coherence length along the beam and d<sub>c</sub> is the coherence width across it. For sunlight, θ<sub>source</sub> ≈ 9.3 mrad, so d<sub>c</sub> is only about 60 µm. For a star it can be many meters, which is how stellar interferometers measure star diameters.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The fringe visibility against source size is the Fourier transform of the source’s brightness distribution (the van Cittert–Zernike theorem). Against path difference it is the Fourier transform of the spectrum (the Wiener–Khinchin theorem). The demo uses a uniform strip source, which gives a sinc, and a Gaussian spectrum, which gives a Gaussian.</p>
        </AtLevel>
        <MoreAt level="math" what="coherence length and coherence width" />
      </LessonBlock>

      <LessonBlock title="Thin films: soap bubbles and lens coatings" kind="exact" id="thin-films">
        <p>Light reflected from the top and from the bottom of a <T id="thin-film">thin film</T> interferes. If the two reflections cancel, the surface reflects less, and the light goes through instead. This is how an <T id="ar-coating">anti-reflection coating</T> works.</p>
        <TryThis
          steps={[
            <>With the coating on glass, find the thickness that gives the least reflection near 550 nm. It is close to 100 nm, a quarter of the wavelength inside the film.</>,
            <>Look at the color patch: a little more violet and red than green is left over, which gives coated lenses their faint purple tint.</>,
            <>Switch to the soap film and reduce the thickness from 800 nm to 0. The colors change and then vanish.</>,
          ]}
        />
        <ThinFilmLab />
        <AtLevel min="math">
          <p>A single layer removes the reflection completely only if its index is √n of the glass, about 1.23 for ordinary glass. No durable solid has such a low index, so one layer of MgF₂ (1.38) still leaves about 1.3%. Stacks of several layers do better, below 0.5% across the visible.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Coherent and incoherent imaging" kind="exact" id="coherent-imaging">
        <p>The same rule decides how an image is built. In <b>incoherent</b> imaging, such as fluorescence or ordinary daylight, every object point is independent, so their <i>intensities</i> add. In <b>coherent</b> imaging, such as laser illumination, their <i>fields</i> add first. Two close points then look different.</p>
        <CoherentImagingLab />
        <Callout kind="misconception" title="Laser light gives sharper images because it is purer">For two points in phase, coherent light resolves <b>worse</b> than incoherent light. It also adds ringing at edges and <T id="speckle">speckle</T>. Lasers are chosen for brightness and for tight focusing, not for sharper wide-field images.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"I_{\\text{incoh}}=|h|^2\\otimes|o|^2,\\quad f_{\\max}=\\frac{2\\,\\mathrm{NA}}{\\lambda};\\qquad I_{\\text{coh}}=|h\\otimes o|^2,\\quad f_{\\max}=\\frac{\\mathrm{NA}}{\\lambda}\\ (\\text{field})"}</Tex></div>
          <p>The two cutoffs are not directly comparable. One limits the frequencies of the <i>intensity</i>, the other those of the <i>field</i>, and squaring a field doubles its highest frequency. The rest of this course uses incoherent imaging.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <References items={[REFS.hecht, REFS.born, REFS.goodman, REFS.saleh]} />
        </AtLevel>
        <MoreAt level="advanced" what="references" />
        <ExploreButton label="Open an incoherent PSF in the workspace" what="a diffraction-limited lens" preset={(A) => { A.system.apertureKind = 'fnum'; A.system.apertureValue = 8; }} />
      </LessonBlock>
    </>
  );
}
