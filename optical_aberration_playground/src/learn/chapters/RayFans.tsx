/**
 * Chapter: Reading ray-intercept curves (ray fans).
 */
import { Try } from '../walks/tries';
import { FanWalk } from '../walks/aberrations';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { DesignPlot, FanBuilder, FanQuizGame, FocusLab, OpdVsRay, SignatureGallery, TanSagFig, TanSagPlots } from '../rayFans';

export default function RayFansChapter() {
  return (
    <>
      <p>A <T id="ray-fan">ray-intercept curve</T> (also called a ray fan, a transverse ray aberration plot, or an H-tan U plot) is the most compact picture of what a lens does wrong. Lens-design programs print one for every design, and an experienced designer can name the <T id="seidel">aberrations</T> in it at a glance. At first sight it is just a few wiggly lines with unlabeled axes. This chapter builds the plot one ray at a time, shows what each axis means, gives the signature of every primary aberration, and ends with a real multi-field, multi-color plot and a 30-second reading checklist.</p>

      <LessonBlock title="What a ray fan is: one ray, one dot" kind="exact" id="what">
        <p>Take one object point and trace a <b>fan</b> of rays from it: rays that cross the pupil along one straight line, from one edge to the other. A perfect lens would send all of them to one point, the ideal (Gaussian) image point. A real lens does not: each ray lands a little off. The ray fan plots, for every ray of the fan, <b>which ray it is</b> (where it crossed the pupil) against <b>how far it missed</b> the ideal image point.</p>
        <ul>
          <li><b>Horizontal axis, ρ<sub>y</sub>:</b> the ray's position in the pupil, in <T id="pupil-coordinates">normalized pupil coordinates</T>: −1 is one edge of the pupil, 0 the center (the <T id="chief-ray">chief ray</T>), +1 the other edge (a <T id="marginal-ray">marginal ray</T>). It answers "which ray?".</li>
          <li><b>Vertical axis, ε<sub>y</sub>:</b> the <T id="transverse-ray-aberration">transverse ray aberration</T>, the distance in the image plane between where the ray lands and the ideal image point, usually in µm or mm. It answers "how far does it miss, and to which side?".</li>
        </ul>
        <p>Press <b>Trace the rays</b> and watch the plot grow: each ray traced on the left becomes one dot on the right, in the same color. Then pick single rays with the slider or by hovering over the plot.</p>
        <Try id="what" />
        <FanBuilder />
        <Callout kind="key" title="Read the plot as a list of rays">A ray fan is not a picture of the image and not a wavefront. It is a table "pupil position → miss distance" drawn as a curve. A flat line on zero means every ray hits the ideal point. Anything else tells which part of the pupil misses, by how much and in which direction.</Callout>
        <AtLevel min="math">
          <p>The ray aberration follows from the wavefront error W(ρ) (an <T id="opd">OPD</T> in the exit pupil) through its <T id="gradient">gradient</T>. With R the distance from the exit pupil to the image and r<sub>p</sub> the exit-pupil radius,</p>
          <div className="eq-box"><Tex block>{"\\vec\\varepsilon=-\\frac{R}{r_p}\\,\\nabla_{\\rho}W\\;\\approx\\;-\\frac{1}{\\mathrm{NA}'}\\nabla_{\\rho}W,\\qquad \\varepsilon_y(\\rho_y)=-\\frac{\\lambda}{\\mathrm{NA}'}\\,\\frac{\\partial W}{\\partial\\rho_y}\\Big|_{\\rho_x=0}\\quad(W\\text{ in waves})"}</Tex></div>
          <p>The examples in this chapter use NA′ = 0.1 (f/5) and λ = 550 nm, so one wave of wavefront slope across the pupil radius moves a ray by λ/NA′ = 5.5 µm, and the <T id="airy">Airy</T> radius is 0.61 λ/NA′ = 3.36 µm. The sign convention is the one of the workspace: ε = −∇W/NA′, the field point on +y.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Tangential and sagittal fans" kind="exact" id="tan-sag">
        <p>One line across the pupil is not enough, because an off-axis object point breaks the circular symmetry. By convention two fans are traced, at right angles (see <T id="tangential-sagittal">tangential and sagittal</T>; the two planes are shown in 3D in <ChapterRef id="apertures" />):</p>
        <ul>
          <li>the <b>tangential</b> (meridional) fan lies in the plane that contains the optical axis and the object point. With the field point on the y axis it is the line ρ<sub>x</sub> = 0 of the pupil, and the plot shows <b>ε<sub>y</sub> against ρ<sub>y</sub></b>;</li>
          <li>the <b>sagittal</b> fan crosses it at right angles, the line ρ<sub>y</sub> = 0, and the plot shows <b>ε<sub>x</sub> against ρ<sub>x</sub></b>.</li>
        </ul>
        <Try id="tan-sag" />
        <TanSagFig />
        <p>Now compare the two plots for each aberration at full field (<T id="field-coordinate">H</T> = 1):</p>
        <TanSagPlots />
        <h4>Why the two plots look so different</h4>
        <p>The meridional plane is a mirror plane of the whole system: a ray at +ρ<sub>x</sub> is the mirror image of the ray at −ρ<sub>x</sub>. So in the sagittal fan, ε<sub>x</sub> is always <b>odd</b> (ε<sub>x</sub>(−ρ) = −ε<sub>x</sub>(ρ)): it can be a sloped line or an S, never a U or an offset. The tangential fan has no such mirror once the object is off axis: the top and bottom of the pupil see the lens differently, so ε<sub>y</sub> can have even parts (the U of <T id="coma">coma</T>) and an offset (<T id="distortion">distortion</T>). This is why the sagittal plot is often flat or much smaller:</p>
        <ul>
          <li><b>Spherical aberration</b> and <b>defocus</b> do not care about direction: T and S are identical.</li>
          <li><b>Coma</b>: the sagittal ε<sub>x</sub> is zero; the sagittal rays do miss, but in y, by one third of the tangential miss (the classic 3 : 1 ratio, dashed curve).</li>
          <li><b><T id="astigmatism">Astigmatism</T></b>: only the tangential rays get the extra focus error, so the two straight lines have different slopes.</li>
          <li><b><T id="field-curvature">Field curvature</T></b>: both sections are defocused equally, so the slopes are equal.</li>
        </ul>
        <AtLevel min="math">
          <p>For the field on +y, W = W<sub>040</sub>ρ⁴ + W<sub>131</sub>Hρ²ρ<sub>y</sub> + W<sub>222</sub>H²ρ<sub>y</sub>² + W<sub>220</sub>H²ρ² + W<sub>311</sub>H³ρ<sub>y</sub> + W<sub>020</sub>ρ². Differentiating along each fan (with K = λ/NA′):</p>
          <div className="table-scroll">
            <table className="calc-table">
              <thead><tr><th>Term</th><th>Tangential ε<sub>y</sub>(ρ<sub>y</sub>)</th><th>Sagittal ε<sub>x</sub>(ρ<sub>x</sub>)</th><th>Sagittal ε<sub>y</sub>(ρ<sub>x</sub>)</th></tr></thead>
              <tbody>
                <tr><td>Defocus W<sub>020</sub></td><td><Tex>{'-2KW_{020}\\,\\rho'}</Tex></td><td><Tex>{'-2KW_{020}\\,\\rho'}</Tex></td><td>0</td></tr>
                <tr><td>Spherical W<sub>040</sub></td><td><Tex>{'-4KW_{040}\\,\\rho^3'}</Tex></td><td><Tex>{'-4KW_{040}\\,\\rho^3'}</Tex></td><td>0</td></tr>
                <tr><td>Coma W<sub>131</sub></td><td><Tex>{'-3KW_{131}H\\rho^2'}</Tex></td><td>0</td><td><Tex>{'-KW_{131}H\\rho^2'}</Tex></td></tr>
                <tr><td>Astigmatism W<sub>222</sub></td><td><Tex>{'-2KW_{222}H^2\\rho'}</Tex></td><td>0</td><td>0</td></tr>
                <tr><td>Field curvature W<sub>220</sub></td><td><Tex>{'-2KW_{220}H^2\\rho'}</Tex></td><td><Tex>{'-2KW_{220}H^2\\rho'}</Tex></td><td>0</td></tr>
                <tr><td>Distortion W<sub>311</sub></td><td><Tex>{'-KW_{311}H^3'}</Tex></td><td>0</td><td><Tex>{'-KW_{311}H^3'}</Tex></td></tr>
              </tbody>
            </table>
          </div>
          <p>The tangential focus error is W<sub>220</sub> + W<sub>222</sub> and the sagittal one W<sub>220</sub>; with the Petzval term W<sub>220P</sub> = W<sub>220</sub> − ½W<sub>222</sub>, the tangential image surface is three times as far from the Petzval surface as the sagittal one. The tests of this course check every entry of the table against the engine's analytic gradient.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The signature of each aberration" kind="numerical" id="signatures">
        <p>Each primary aberration has a ray-fan shape of its own, set by the power of ρ in its ray error. Learn these six shapes and most fans can be read by eye. In each card: the tangential and sagittal fans (gray band = ± the Airy radius), the <T id="spot-diagram">spot diagram</T> (rays traced through a grid over the whole pupil, colored by ρ<sub>y</sub>, with the Airy circle) and the diffraction <T id="psf">PSF</T> of the same wavefront, both at the same scale.</p>
        <SignatureGallery />
        <div className="table-scroll">
          <table className="calc-table">
            <thead><tr><th>Shape of the tangential curve</th><th>Meaning</th></tr></thead>
            <tbody>
              <tr><td>Straight sloped line through 0</td><td>focus error: defocus; or astigmatism / field curvature if it changes with field and between T and S</td></tr>
              <tr><td>Flat line shifted off 0</td><td>the image is displaced, not blurred: distortion (or lateral color, if it depends on wavelength)</td></tr>
              <tr><td>S-curve (odd, cubic)</td><td>spherical aberration (the same at every field)</td></tr>
              <tr><td>U or ∩ (even, parabola)</td><td>coma: both edges miss to the same side; tangential 3× sagittal</td></tr>
              <tr><td>Wiggles with more crossings of zero</td><td>higher-order (fifth-order and above) terms balanced against the third-order ones</td></tr>
            </tbody>
          </table>
        </div>
        <p>Practice with random fans. Each round shows the fans on axis and at full field, because some aberrations differ only in how they change with field:</p>
        <FanQuizGame />
      </LessonBlock>

      <LessonBlock title="Focus and the fan: rotating the curve" kind="numerical" id="focus">
        <p>Moving the image plane along the axis is the simplest and most important thing a fan reveals. Defocus adds a straight line through the origin, so <b>refocusing rotates the whole fan about its center</b>. A designer uses this all the time: the best image plane is the one that makes the fan as flat as possible overall, not the one where the center is flat.</p>
        <Try id="focus" />
        <FocusLab />
        <Callout kind="key" title="How to find best focus on a fan">Imagine rotating the curve about the origin until it stays inside the narrowest horizontal band. For spherical aberration that gives the tilted S: the center slope (defocus) is opposite to the edge bend. The slope of the curve at ρ = 0 is the focus error of the central rays; the slope of a chord from the origin to a point is the focus error of that zone.</Callout>
        <AtLevel min="math">
          <p>For W = W<sub>040</sub>ρ⁴ + W<sub>020</sub>ρ², ε = −K(4W<sub>040</sub>ρ³ + 2W<sub>020</sub>ρ). Averaging ε² over the pupil (⟨ρ²⟩ = ½, ⟨ρ⁴⟩ = ⅓, ⟨ρ⁶⟩ = ¼):</p>
          <div className="eq-box"><Tex block>{"\\langle\\varepsilon^2\\rangle=K^2\\Big(4W_{040}^2+\\tfrac{16}{3}W_{040}W_{020}+2W_{020}^2\\Big)\\ \\Rightarrow\\ W_{020}^{\\text{best spot}}=-\\tfrac43W_{040},\\qquad W_{020}^{\\text{best wavefront}}=-W_{040},\\qquad W_{020}^{\\text{marginal}}=-2W_{040}"}</Tex></div>
          <p>The smallest enclosing circle is at W<sub>020</sub> = −1.5 W<sub>040</sub>, three quarters of the way from the paraxial to the marginal focus. A focus shift Δz corresponds to W<sub>020</sub> = NA′²Δz/(2λ) (paraxial, in air), and the zone at pupil radius ρ focuses a distance ε(ρ)/(ρ NA′) from the observation plane (negative toward the lens).</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Which focus is "best" depends on the criterion. For small aberrations (Strehl above about 0.5) the diffraction focus, the peak of the Strehl ratio, is close to the smallest RMS wavefront focus (−W<sub>040</sub>), not to the smallest RMS spot (−4/3 W<sub>040</sub>): geometric spot size and diffraction image quality are optimized at slightly different planes. With large aberrations the geometric prediction becomes good. Design programs offer both as merit functions.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Reading a real design plot" kind="numerical" id="design">
        <p>A lens-design report shows a grid of fans: one row per field point (typically on axis, 0.7 field and full field), tangential on the left and sagittal on the right, and one curve per wavelength (often the F, d and C lines: blue, green, red). The plot below is computed from Seidel coefficients plus a simple <T id="chromatic-aberration">chromatic</T> model (the lens power follows the glass dispersion, Cauchy's 1/λ² law). As design programs do, each tangential curve is measured from the chief ray of the primary wavelength, so distortion does not appear here, while lateral color does. Switch the presets and open the sliders.</p>
        <FanWalk />
        <DesignPlot />
        <Callout kind="note" title="What good looks like">Compare the curves with the Airy radius, 0.61 λ/NA′. If every curve stays within about ± the Airy radius, the geometric errors are smaller than the diffraction blur and the lens is close to diffraction-limited; then judge it by its OPD (wavefront) or MTF, not by the ray fan. If the curves are many Airy radii tall, the ray picture is the whole story. Different colors should lie on top of each other: separation at the center slope is axial color, separation at ρ = 0 is lateral color.</Callout>
        <AtLevel min="advanced">
          <p>Details that differ between programs: real fans are traced with exact (finite) rays, not from the Seidel polynomial; the reference is normally the primary-wavelength chief ray at each field; vignetted fans stop short of ±1 where the rays are blocked; and some programs plot the sagittal ε<sub>y</sub> as well, or plot against the ray's pupil coordinate in object space. In systems without rotational symmetry (tilted or freeform elements), fans must be checked at ±field and in both x and y, because the mirror symmetry used above is gone.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="OPD fans: the wavefront behind the ray fan" kind="exact" id="opd-fans">
        <p>Design programs also print <b>OPD fans</b>: the wavefront error W along the same two pupil lines, in waves. The ray fan is the <T id="gradient">derivative</T> of the OPD fan, scaled by −λ/NA′: rays travel at right angles to the wavefront, so where the wavefront is tilted, the ray goes off. Move the pupil point and watch the tangent on the left set the dot on the right.</p>
        <Try id="opd-fans" />
        <OpdVsRay />
        <p>Because of the derivative, every curve on the ray fan is one power of ρ lower than on the OPD fan: a parabola in W (defocus) is a straight line in ε, a fourth-power bowl (spherical) an S-curve, an odd cubic (coma) a U, and a tilted line (distortion) a constant. Read the OPD fan when the errors are below a wave or so (it maps directly onto <T id="strehl">Strehl ratio</T> and <T id="rms-wavefront-error">RMS wavefront error</T>); read the ray fan when the errors are large and geometric.</p>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"W_T(\\rho)=W(0,\\rho),\\qquad \\varepsilon_y(\\rho)=-\\frac{\\lambda}{\\mathrm{NA}'}\\,\\frac{dW_T}{d\\rho},\\qquad W_T(\\rho)=-\\frac{\\mathrm{NA}'}{\\lambda}\\int_0^{\\rho}\\varepsilon_y(s)\\,ds"}</Tex></div>
          <p>The second form shows that the OPD fan is the area under the ray fan: a small ray error spread over the whole pupil can add up to a large wavefront error, and a large ray error confined to the very edge of the pupil may matter little.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Reading a ray fan in 30 seconds" kind="illustrative" id="checklist">
        <ol className="rf-checklist">
          <li><b>Scale first.</b> Find the maximum scale (± how many µm) and compare it with the Airy radius 0.61 λ/NA′ or the pixel size. Small curves on a large scale can be excellent.</li>
          <li><b>Which plot is which.</b> Left: tangential, ε<sub>y</sub> versus ρ<sub>y</sub>. Right: sagittal, ε<sub>x</sub> versus ρ<sub>x</sub>. Rows: field points, from on axis to full field.</li>
          <li><b>On axis first.</b> The on-axis fans show only spherical aberration, defocus and axial color: an S, a slope, and colors with different slopes.</li>
          <li><b>Look at ρ = 0.</b> An offset there is a shift of the image (lateral color between wavelengths; distortion if measured from the ideal point).</li>
          <li><b>Even or odd?</b> A U (both edges on the same side) is coma; an odd S or slope is focus or spherical. Compare the U with the sagittal ε<sub>y</sub> for the 3 : 1 ratio.</li>
          <li><b>Compare T and S slopes</b> at the center: different slopes = astigmatism; equal slopes that change with field = field curvature.</li>
          <li><b>Watch the field dependence.</b> Coma grows as H, astigmatism and field curvature as H², distortion as H³; spherical aberration does not change.</li>
          <li><b>Imagine refocusing.</b> Rotate the curves mentally about the origin; if a rotation flattens them, a focus change fixes much of it.</li>
        </ol>
        <Callout kind="misconception" title="Common misconceptions about ray fans">
          <ul>
            <li><b>"The ray fan is a picture of the wavefront."</b> It is the slope of the wavefront (times −λ/NA′). A flat ray fan at a nonzero level is a tilted wavefront: a perfect but displaced image.</li>
            <li><b>"The horizontal axis is image height."</b> It is the position of the ray in the pupil. Field height is chosen by which plot you look at (the rows), not by the horizontal axis.</li>
            <li><b>"Tangential error is the error in the tangential direction of the image."</b> "Tangential" names the fan of rays (the pupil section in the meridional plane); its plot shows the ε<sub>y</sub> component. The sagittal fan's rays can also miss in y (coma), which the standard sagittal plot does not show.</li>
            <li><b>"A flat sagittal fan means the lens is fine in x."</b> The fans sample only two lines of the pupil. Skew rays between them can carry errors that neither fan shows; check the spot diagram or the OPD map too.</li>
            <li><b>"Bigger curves always mean a worse image."</b> Only relative to diffraction: below about the Airy radius the curves no longer predict the image; the MTF and Strehl ratio do.</li>
            <li><b>"Best focus is where the curve is flat at the center."</b> That is the paraxial focus. With spherical aberration the best image is where the whole curve fits in the narrowest band: the tilted S.</li>
          </ul>
        </Callout>
        <MoreAt level="math" what="the ray-error formula, the term-by-term table and the best-focus derivation" />
      </LessonBlock>

      <AtLevel min="advanced"><References items={[
        REFS.smith, REFS.kingslake, REFS.welford, REFS.sasian, REFS.mahajan,
        'R. E. Fischer, B. Tadic-Galeb and P. R. Yoder, Optical System Design, 2nd ed., McGraw-Hill (2008), ch. 4–5 (ray-intercept curves and their interpretation).',
        'J. M. Geary, Introduction to Lens Design: With Practical ZEMAX Examples, Willmann-Bell (2002), ch. 9–11.',
      ]} /></AtLevel>
      <ExploreButton module="seidel" label="Open ray fans in the Seidel explorer" what="coma and spherical aberration at full field"
        preset={(A) => { A.classical.W131 = 0.5 * A.wavelength; A.classical.W040 = 0.3 * A.wavelength; A.field = { hx: 0, hy: 1 }; }} />
    </>
  );
}
