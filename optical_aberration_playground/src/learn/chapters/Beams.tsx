/**
 * Chapter: light sources and laser beams. Kinds of source, radiometric quantities, étendue, Gaussian beams,
 * beam widths, and focusing a laser.
 */
import { Try } from '../walks/tries';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { TryThis } from '../space/guide';
import { BeamWidthLab, EtendueLab, FocusLaserLab, GaussianBeamLab, RadiometryLab, SourceLab } from '../basics/beamsLabs';

export default function BeamsChapter() {
  return (
    <>
      <LessonBlock title="What makes a laser different from an LED?" kind="approx" id="sources">
        <p>Not simply its power. A 1 W LED and a 1 W laser give out the same energy per second. What differs is how many <b>directions</b>, how many <b>colors</b> and how large an <b>area</b> the light is spread over.</p>
        <Try id="sources" />
        <SourceLab />
        <Callout kind="key">One color gives long temporal coherence. One direction from a small area gives spatial coherence, and that is what allows a tight focus. The superluminescent diode shows that the two are separate: it focuses almost like a laser but has a coherence length of only a few micrometers (<ChapterRef id="interference" />).</Callout>
      </LessonBlock>

      <LessonBlock title="Four meanings of “bright”" kind="exact" id="radiometry">
        <p>Flux, intensity, irradiance and radiance are often used as if they were the same. They have different units and they behave differently when you step back.</p>
        <TryThis
          steps={[
            <>Double the distance from 1 m to 2 m. The <T id="irradiance">irradiance</T> falls to a quarter. The <T id="radiance">radiance</T> does not change.</>,
            <>Now make the lamp larger at the same power. The irradiance stays the same and the radiance falls.</>,
          ]}
          notice={<>A wall does not look dimmer from farther away. It only looks smaller. Your eye and a camera respond to radiance.</>}
        />
        <RadiometryLab />
        <table className="calc-table">
          <thead><tr><th>Radiometric (all light, in watts)</th><th>Photometric (weighted by the eye)</th><th>Everyday example</th></tr></thead>
          <tbody>
            <tr><td>radiant flux, W</td><td>luminous flux, lumen (lm)</td><td>the number on a light-bulb box</td></tr>
            <tr><td>radiant intensity, W/sr</td><td>luminous intensity, candela (cd = lm/sr)</td><td>a flashlight beam</td></tr>
            <tr><td>irradiance, W/m²</td><td>illuminance, lux (lx = lm/m²)</td><td>light on a desk, about 500 lx</td></tr>
            <tr><td>radiance, W/(m²·sr)</td><td>luminance, nit (cd/m²)</td><td>a phone screen, about 500 nit</td></tr>
          </tbody>
        </table>
        <Callout kind="caution" title="The word “intensity”">In radiometry, intensity is power per solid angle. In most of physics and microscopy, including this site, it means power per area, which radiometry calls irradiance. Check the units.</Callout>
      </LessonBlock>

      <LessonBlock title="Étendue: why you cannot focus an LED into a fiber" kind="exact" id="etendue">
        <p>A lens can make an image of a source smaller, but then the light arrives at steeper angles. It can make the angles gentler, but then the image is larger. The product of area and solid angle, the <T id="etendue">étendue</T>, never gets smaller. This is the same rule as the constant <i>field × NA</i> of a microscope.</p>
        <TryThis
          steps={[
            <>Choose the 1 mm fiber and look for the magnification that puts the most light in. It stops at about a third.</>,
            <>Choose the single-mode fiber. Nothing helps.</>,
            <>Choose the 10 mm chip. Between about 5× and 12×, all of the light fits.</>,
          ]}
        />
        <EtendueLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"G=n^2A\\,\\pi\\sin^2\\theta=\\text{const (at best)},\\qquad \\Phi=L\\,G,\\qquad G_{\\min}\\approx\\lambda^2"}</Tex></div>
          <p>Because flux equals radiance times étendue, no passive optical system can raise the radiance. A single-mode laser has the smallest étendue possible, about λ².</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="A laser beam is never perfectly parallel" kind="exact" id="gaussian-beam">
        <p>Diffraction makes every beam spread. The usual laser beam is a <T id="gaussian-beam">Gaussian beam</T>. It has a narrowest place, the <T id="beam-waist">waist</T>, stays almost parallel for a while, and then opens into a cone.</p>
        <TryThis
          steps={[
            <>Halve the waist from 20 µm to 10 µm. The green zone, one <T id="rayleigh-range">Rayleigh range</T> on each side, shrinks to a quarter.</>,
            <>Move <b>Look at z</b> outward from 0 and read the wavefront radius. It starts flat, is most curved at one Rayleigh range, and becomes flatter again.</>,
            <>Raise <T id="m-squared">M²</T>. A poorer beam spreads faster from the same waist.</>,
          ]}
        />
        <GaussianBeamLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"w(z)=w_0\\sqrt{1+\\left(\\frac{z}{z_R}\\right)^2},\\qquad z_R=\\frac{\\pi w_0^2}{M^2\\lambda},\\qquad \\theta=\\frac{M^2\\lambda}{\\pi w_0}"}</Tex></div>
          <p>The product w₀θ = M²λ/π cannot be improved by any lens. A beam expander makes the beam wider and less divergent by the same factor.</p>
        </AtLevel>
        <Callout kind="note" title="“Collimated” and “at the waist”">A <T id="collimated-beam">collimated beam</T> is one whose Rayleigh range is much longer than your setup. A 1 mm wide red beam stays collimated for a meter or so; a 10 mm wide one for over 100 m.</Callout>
      </LessonBlock>

      <LessonBlock title="How wide is the beam? It depends on whom you ask" kind="exact" id="beam-width">
        <p>A Gaussian has no edge, so its width is a matter of definition. Data sheets use at least three. The 1/e² <i>diameter</i> is 1.7 times the <T id="fwhm">FWHM</T>, so mixing them up gives large errors in peak intensity.</p>
        <Try id="beam-width" />
        <BeamWidthLab />
        <table className="calc-table">
          <thead><tr><th>Width</th><th>Where the intensity has fallen to</th><th>In units of w</th><th>Power inside</th></tr></thead>
          <tbody>
            <tr><td><b>FWHM</b> (full width)</td><td>50%</td><td className="num">1.18 w</td><td>50%</td></tr>
            <tr><td><b>1/e² radius</b> w</td><td>13.5%</td><td className="num">1 w</td><td>86.5%</td></tr>
            <tr><td><b>1/e² diameter</b></td><td>13.5%</td><td className="num">2 w</td><td>86.5%</td></tr>
            <tr><td><b>99% diameter</b></td><td>1%</td><td className="num">3.03 w</td><td>99%</td></tr>
          </tbody>
        </table>
        <AtLevel min="math"><p>The peak irradiance of a Gaussian beam is I₀ = 2P/(πw²), twice the average over a disk of radius w.</p></AtLevel>
      </LessonBlock>

      <LessonBlock title="Focusing a laser: how much of the lens to fill" kind="numerical" id="focusing">
        <p>A wider beam at the lens makes a smaller focus. But a lens has a rim, and light outside it is lost. The ratio of beam radius to lens radius is the <T id="fill-factor">fill factor</T>.</p>
        <TryThis
          steps={[
            <>Start at 0.3 and raise the fill factor. The focus narrows quickly at first.</>,
            <>Pass 1. The focus hardly changes any more, but the light lost at the rim grows fast.</>,
          ]}
          notice={<>Two-photon and confocal microscopes often fill the back aperture to about 1, a compromise between resolution and power.</>}
        />
        <FocusLaserLab />
        <Callout kind="misconception" title="A laser focuses to a point">The focus is never smaller than about half a wavelength divided by the NA. A 633 nm laser through a perfect 0.5 NA lens makes a spot about 0.65 µm wide (FWHM).</Callout>
        <AtLevel min="advanced">
          <p>An overfilled lens gives an Airy pattern with rings. An underfilled one gives a smooth Gaussian spot, which has no rings but is wider. The calculation is the scalar, small-angle focal field of a truncated Gaussian; at high NA the polarization matters too (<ChapterRef id="polarization" />).</p>
          <References items={[REFS.siegman, REFS.saleh, REFS.boyd, REFS.iso11146]} />
        </AtLevel>
        <MoreAt level="math" what="the Gaussian-beam equations" />
        <ExploreButton label="See the Airy focus in the workspace" what="an NA 0.5 focusing lens" preset={(A) => { A.system.apertureKind = 'NAimg'; A.system.apertureValue = 0.5; A.wavelength = 0.633; }} />
      </LessonBlock>
    </>
  );
}
