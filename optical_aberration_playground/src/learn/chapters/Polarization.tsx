/**
 * Chapter: polarization. States of polarization, polarizers and wave plates, birefringence, reflection at
 * Brewster's angle, and where polarization matters in imaging.
 */
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { TryThis } from '../space/guide';
import { BrewsterLab, MalusLab, PolarizationLab, WaveplateLab } from '../basics/polarizationLabs';

export default function PolarizationChapter() {
  return (
    <>
      <LessonBlock title="The direction in which light oscillates" kind="exact" id="states">
        <p>The electric field of light points sideways, across the direction of travel. <T id="polarization">Polarization</T> describes what that sideways arrow does over one cycle. Any polarization can be built from a horizontal and a vertical wave with the right amplitudes and the right delay between them.</p>
        <TryThis
          steps={[
            <>Compare <b>linear 45°</b> and <b>circular</b>. Both have equal horizontal and vertical parts. Only the delay differs.</>,
            <>Start from circular and lower the vertical amplitude to 0. The circle squashes into an ellipse and then into a line.</>,
          ]}
          notice={<>Linear light oscillates along one line. In <T id="circular-polarization">circular</T> light the arrow keeps its length and turns once per wavelength.</>}
        />
        <PolarizationLab />
        <Callout kind="misconception" title="Unpolarized light and circular light are the same">Both pass equally through a polarizer at any angle, so a polarizer alone cannot tell them apart. In circular light the field turns in a perfectly regular way. In <T id="unpolarized-light">unpolarized light</T>, such as sunlight, it changes direction at random within femtoseconds to picoseconds. A quarter-wave plate shows the difference: it turns circular light into linear light, and leaves unpolarized light unpolarized.</Callout>
      </LessonBlock>

      <LessonBlock title="Polarizers: selecting one direction" kind="exact" id="polarizers">
        <p>A <T id="polarizer">polarizer</T> passes the part of the field along its axis and removes the rest. The light that comes out is linearly polarized along that axis, whatever went in.</p>
        <TryThis
          steps={[
            <>With two polarizers, turn the last one from 0° to 90°. The light dims to nothing.</>,
            <>Now put a third one in the middle at 45°. Light comes back.</>,
          ]}
          notice={<>Adding a filter lets more light through. This is only surprising if you think of a polarizer as a sieve. It is a projector: it leaves the light with a new direction.</>}
        />
        <MalusLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"I=I_0\\cos^2\\theta\\quad(\\text{Malus's law, linear light}),\\qquad I=\\tfrac12 I_0\\quad(\\text{unpolarized light})"}</Tex></div>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Wave plates: changing the polarization without losing light" kind="exact" id="waveplates">
        <p>In a <T id="birefringence">birefringent</T> crystal, light polarized along one axis travels more slowly than light polarized along the other. A <T id="wave-plate">wave plate</T> is a slice cut just thick enough to delay one part by half a wave or a quarter of a wave.</p>
        <TryThis
          steps={[
            <>Choose <b>half-wave plate</b> and turn it to 22.5°. The polarization turns by 45°, twice as much.</>,
            <>Choose <b>quarter-wave plate</b> at 45°. Linear light becomes circular.</>,
            <>Choose <b>polarizer</b> at 45° and compare the power out.</>,
          ]}
        />
        <WaveplateLab />
        <table className="calc-table">
          <thead><tr><th>Element</th><th>What it does</th><th>Does it lose light?</th></tr></thead>
          <tbody>
            <tr><td><b>Polarizer</b></td><td>keeps one direction</td><td>yes: half of unpolarized light</td></tr>
            <tr><td><b>Half-wave plate</b></td><td>turns linear polarization by twice its own angle; swaps the two circular directions</td><td>no</td></tr>
            <tr><td><b>Quarter-wave plate</b></td><td>turns linear into circular and back, at 45°</td><td>no</td></tr>
            <tr><td><b>Polarizing beam splitter</b></td><td>sends the two directions two different ways</td><td>no: both outputs are usable</td></tr>
            <tr><td><b>Faraday rotator</b></td><td>turns polarization the same way for both directions of travel</td><td>no; the basis of optical isolators</td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\Gamma=\\frac{(n_e-n_o)\\,d}{\\lambda}\\ \\text{waves},\\qquad \\begin{pmatrix}E_x'\\\\E_y'\\end{pmatrix}=\\begin{pmatrix}1&0\\\\0&e^{i2\\pi\\Gamma}\\end{pmatrix}\\begin{pmatrix}E_x\\\\E_y\\end{pmatrix}"}</Tex></div>
          <p>A plate made for 532 nm is not a half-wave plate at 633 nm, because the delay is a fixed length. Achromatic plates combine two crystals to widen the range.</p>
        </AtLevel>
        <Callout kind="note" title="Birefringence you can see">Stretched or stressed plastic is birefringent. Between two crossed polarizers it lights up in colors that map the stress. In microscopy the same setup shows crystals, collagen and starch without any stain, and DIC uses birefringent prisms (<ChapterRef id="microscopy-methods" />). Liquid-crystal displays are wave plates that a voltage can switch, placed between two polarizers.</Callout>
      </LessonBlock>

      <LessonBlock title="Reflection polarizes light: Brewster’s angle" kind="exact" id="brewster">
        <p>A flat surface reflects the two polarizations by different amounts. At one angle, <T id="brewster-angle">Brewster’s angle</T>, one of them is not reflected at all.</p>
        <TryThis
          steps={[
            <>Slide to about 56.5° for glass. The red curve touches zero.</>,
            <>Switch to <b>from inside, out to air</b>. Now there are two special angles.</>,
          ]}
          notice={<>Brewster’s angle and the <T id="critical-angle">critical angle</T> are easy to mix up. At Brewster’s angle <b>one polarization is not reflected</b>, and it exists in both directions. Beyond the critical angle <b>everything is reflected</b>, and it exists only on the way out of the denser material.</>}
        />
        <BrewsterLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\tan\\theta_B=\\frac{n_2}{n_1},\\qquad \\sin\\theta_c=\\frac{n_2}{n_1}"}</Tex></div>
          <p>At Brewster’s angle the reflected and refracted rays are at 90° to each other. The dipoles in the material would have to radiate along their own axis to feed the reflection, which they cannot do.</p>
        </AtLevel>
        <MoreAt level="math" what="Malus’s law, retardance and Brewster’s angle" />
      </LessonBlock>

      <LessonBlock title="When does polarization matter for imaging?" kind="approx" id="polarization-imaging">
        <ul>
          <li><b>High NA.</b> Steep rays bring fields with different directions to the focus, and these cannot fully interfere. Above an NA of about 0.6 to 0.7, a linearly polarized beam makes a slightly oval focus (<ChapterRef id="imaging" />).</li>
          <li><b>Interference.</b> Two beams with perpendicular polarizations make no fringes.</li>
          <li><b>Coatings and beam splitters.</b> At 45° most of them treat the two polarizations differently.</li>
          <li><b>Stress in lenses and windows.</b> It adds a wavefront error that depends on polarization, which no focus adjustment removes.</li>
          <li><b>Polarization cameras.</b> A tiny polarizer on each pixel shows glare, stress and surface angle (<ChapterRef id="sensors" />).</li>
        </ul>
        <p>For most low-NA imaging in natural light you can ignore polarization, and the PSF calculations on this site do.</p>
        <AtLevel min="advanced">
          <References items={[REFS.hecht, REFS.goldstein, REFS.born, REFS.richards]} />
        </AtLevel>
        <MoreAt level="advanced" what="references" />
        <ExploreButton label="Open an NA 0.6 system in the workspace" what="a lens at the edge of the scalar model" preset={(A) => { A.system.apertureKind = 'NAimg'; A.system.apertureValue = 0.6; }} />
      </LessonBlock>
    </>
  );
}
