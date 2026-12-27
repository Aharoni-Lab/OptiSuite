/**
 * Chapter: measuring aberrations and image quality. Star test, knife edge, interferometer, Shack–Hartmann
 * sensor, slanted edge, and how to choose between them.
 */
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { TryThis } from '../space/guide';
import { InterferogramLab, KnifeEdgeLab, ShackHartmannLab, SlantedEdgeLab, StarTestLab } from '../basics/measuringLabs';

export default function MeasuringChapter() {
  return (
    <>
      <LessonBlock title="What do you want to know?" kind="illustrative" id="which-measurement">
        <p>Two different questions get mixed up. <b>“What is wrong with the lens?”</b> needs the <T id="wavefront">wavefront</T>, because only the wavefront names the aberration and says how to fix it. <b>“Is the picture good enough?”</b> needs the <T id="mtf">MTF</T>, which is measured on the final image and includes the sensor. You can compute the MTF from the wavefront, but not the wavefront from the MTF.</p>
        <table className="calc-table">
          <thead><tr><th>Method</th><th>What it measures directly</th><th>Needs</th><th>Best for</th></tr></thead>
          <tbody>
            <tr><td><a className="linkbtn" href="#star-test" onClick={jump('star-test')}>Star test</a></td><td>the PSF on both sides of focus</td><td>a point source</td><td>a quick look; naming the main aberration</td></tr>
            <tr><td><a className="linkbtn" href="#knife-edge" onClick={jump('knife-edge')}>Knife edge</a></td><td>slope of the wavefront in one direction</td><td>a razor blade</td><td>making mirrors by hand</td></tr>
            <tr><td><a className="linkbtn" href="#interferometer" onClick={jump('interferometer')}>Interferometer</a></td><td>height of the wavefront, as fringes</td><td>a laser, a reference surface, no vibration</td><td>the most accurate surface testing</td></tr>
            <tr><td><a className="linkbtn" href="#shack-hartmann" onClick={jump('shack-hartmann')}>Shack–Hartmann</a></td><td>slope of the wavefront at many points</td><td>a lenslet array on a camera</td><td>fast, live measurements: eyes, adaptive optics</td></tr>
            <tr><td><a className="linkbtn" href="#phase-retrieval" onClick={jump('phase-retrieval')}>Phase retrieval</a></td><td>images, turned into a wavefront by computer</td><td>a few defocused images</td><td>systems you cannot take apart, such as space telescopes</td></tr>
            <tr><td><a className="linkbtn" href="#slanted-edge" onClick={jump('slanted-edge')}>Slanted edge</a></td><td>MTF of lens and sensor together</td><td>a printed edge</td><td>testing cameras</td></tr>
          </tbody>
        </table>
      </LessonBlock>

      <LessonBlock title="The star test: look on both sides of focus" kind="numerical" id="star-test">
        <p>An in-focus star image is small, and most aberrations look like “a bit of blur”. Defocus it slightly and the disk becomes a picture of the pupil, with the errors written into its rings. The trick of the <T id="star-test">star test</T> is to compare the two sides.</p>
        <TryThis
          steps={[
            <>Choose <b>perfect</b>. The images inside and outside focus are identical.</>,
            <>Choose <b>spherical</b>. They no longer match.</>,
            <>Choose <b>astigmatism</b>, then <b>trefoil</b>. One turns by 90° through focus. The other keeps its direction.</>,
          ]}
          notice={<>Aberrations that are the same at opposite points of the pupil (spherical, astigmatism) change from one side to the other. Those that reverse sign (coma, trefoil) look the same on both sides.</>}
        />
        <StarTestLab />
      </LessonBlock>

      <LessonBlock title="The knife edge: a landscape of slopes" kind="approx" id="knife-edge">
        <p>Bring light to a focus, cut it with a razor blade, and look back at the lens. Rays that were aimed too low hit the blade, so the parts of the lens they came from turn dark. Léon Foucault introduced this <T id="knife-edge-test">knife-edge test</T> in 1858, and it still finds errors of a small fraction of a wavelength.</p>
        <TryThis
          steps={[
            <>Set spherical to 0 and raise the knife slowly through 0. The whole mirror dims at once. That is the sign of a perfect mirror.</>,
            <>Now add defocus. A straight shadow comes from one edge. The direction tells you which side of focus the knife is on.</>,
            <>Put spherical back to 0.5. The shading looks like a doughnut lit from one side.</>,
          ]}
        />
        <KnifeEdgeLab />
        <AtLevel min="advanced"><p>The shadow pattern is computed with rays. A real knife also diffracts light, which softens the shadow and adds a bright rim to the mirror.</p></AtLevel>
      </LessonBlock>

      <LessonBlock title="The interferometer: contour lines of the error" kind="exact" id="interferometer">
        <p>Combine the light from the lens with a perfect reference beam, and every fringe becomes a contour line of the wavefront. A known <b>tilt</b> is usually added on purpose, because bent fringes are easier to judge than closed rings.</p>
        <TryThis
          steps={[
            <>Set all errors to 0. The fringes are straight.</>,
            <>Raise coma, then spherical. Each has its own shape.</>,
            <>Set the tilt to 0. The same error now shows as a few closed shapes.</>,
            <>Switch between single and double pass. The fringes double, but the error has not changed.</>,
          ]}
        />
        <InterferogramLab />
        <Callout kind="caution" title="Waves, fringes, surface error and wavefront error">A mirror that is too high by h changes the path by <b>2h</b>, because the light goes in and comes back. So λ/4 of surface error is λ/2 of wavefront error. A lens surface with the same bump changes it by only (n − 1)h, about half. Always ask which one a data sheet gives.</Callout>
        <Callout kind="note" title="A null test is only as good as its reference">An aspheric mirror needs a <T id="null-corrector">null corrector</T> to make the fringes straight. Hubble’s was assembled wrongly, so a wrong mirror gave perfect fringes (<ChapterRef id="space-telescopes" />). Simple independent tests had shown the error and were not believed.</Callout>
      </LessonBlock>

      <LessonBlock title="The Shack–Hartmann sensor: many small tilt meters" kind="numerical" id="shack-hartmann">
        <p>An array of tiny lenses cuts the beam into patches. Each lenslet focuses its patch to a spot. If the wavefront is tilted there, the spot moves sideways. A computer turns all the shifts into a wavefront. It works in white light, does not mind vibration, and can run a thousand times per second.</p>
        <TryThis
          steps={[
            <>Set everything to 0. Each spot sits in the center of its square.</>,
            <>Raise spherical. The spots near the rim move most, because the slope is steepest there.</>,
            <>Raise the error in finding each spot, then add more lenslets. More lenslets give a better answer.</>,
          ]}
        />
        <ShackHartmannLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\Delta x_k=f_{\\text{lenslet}}\\,\\frac{\\partial W}{\\partial x}\\Big|_k,\\qquad \\mathbf c=(\\mathbf D^T\\mathbf D)^{-1}\\mathbf D^T\\mathbf s"}</Tex></div>
          <p>s holds the measured slopes and D holds the slopes of each <T id="zernike">Zernike</T> mode at each lenslet. The demo solves this system for five modes.</p>
        </AtLevel>
        <MoreAt level="math" what="from spot shifts to Zernike coefficients" />
      </LessonBlock>

      <LessonBlock title="Phase retrieval: let the computer find the wavefront" kind="approx" id="phase-retrieval">
        <p>A camera records brightness and loses the phase, so one image does not fix the wavefront: W(x) and −W(−x) give exactly the same star image. Two or more images with <b>known</b> defocus remove that doubt. <T id="phase-retrieval">Phase retrieval</T> searches for the one wavefront that explains all of them. It needs no extra hardware, which is why it was used to diagnose Hubble and to align the 18 segments of JWST.</p>
      </LessonBlock>

      <LessonBlock title="The slanted edge: MTF from one photograph" kind="numerical" id="slanted-edge">
        <p>Photograph a straight black-to-white edge. Because the edge is slightly slanted, each row of pixels crosses it at a different place, and together the rows sample it much more finely than the pixel spacing. From that profile follow three curves with similar names: <T id="edge-spread-function">ESF</T>, <T id="line-spread-function">LSF</T> and <T id="mtf">MTF</T>.</p>
        <SlantedEdgeLab />
        <table className="calc-table">
          <thead><tr><th>Curve</th><th>Image of</th><th>How to get it</th></tr></thead>
          <tbody>
            <tr><td><b>PSF</b></td><td>a point</td><td>photograph a pinhole or a small bead</td></tr>
            <tr><td><b>LSF</b></td><td>a thin line</td><td>add up the PSF along one direction, or take the slope of the ESF</td></tr>
            <tr><td><b>ESF</b></td><td>an edge</td><td>photograph an edge; it is the running sum of the LSF</td></tr>
            <tr><td><b>MTF</b></td><td>sine patterns of every fineness</td><td>magnitude of the Fourier transform of the LSF, in that direction</td></tr>
          </tbody>
        </table>
        <Callout kind="caution" title="Sharpening changes the answer">Most cameras sharpen their JPEG images, which can push the measured MTF above 1. Use raw images. Also test the corners and both edge directions, because off-axis aberrations differ between them.</Callout>
        <AtLevel min="advanced">
          <References items={[REFS.malacara, REFS.platt, REFS.suiter, REFS.fienup, REFS.boreman, REFS.iso12233]} />
        </AtLevel>
        <MoreAt level="advanced" what="references" />
        <ExploreButton module="zernike" label="Decompose a wavefront in the Zernike lab" what="a wavefront with spherical aberration and coma" preset={(A) => { A.classical.W040 = 0.5 * A.wavelength; A.classical.W131 = 0.4 * A.wavelength; A.field = { hx: 0, hy: 1 }; }} />
      </LessonBlock>
    </>
  );
}

const jump = (id: string) => (e: { preventDefault: () => void }) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
