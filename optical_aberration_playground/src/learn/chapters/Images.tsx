/**
 * Chapter: lenses and images. Refraction, dispersion, the lens equation, real and virtual images,
 * magnification, and the several distances called "focal length".
 */
import { MagnificationWalk } from '../walks/more';
import { Fold } from '../walks/Walk';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { TryThis } from '../space/guide';
import { FocalDistancesLab, ImageFinderLab, PrismLab, RefractionLab } from '../basics/imagesLabs';
import { MagnificationLab, RadialTangentialFig, TelescopeFig } from '../planes';

export default function ImagesChapter() {
  return (
    <>
      <LessonBlock title="Refraction: why light bends" kind="exact" id="refraction">
        <p>Light travels more slowly in glass than in air. When a beam meets the surface at an angle, one side of it enters the glass first and slows down first, so the whole wavefront swings around. That change of direction is <T id="refraction">refraction</T>, and <T id="snells-law">Snell’s law</T> says how large it is. Some light is always reflected as well.</p>
        <TryThis
          steps={[
            <>Start with air into glass and raise the angle. The ray inside always stays closer to the normal than the ray outside.</>,
            <>Press <b>Swap the materials</b>, so that light goes from glass into air. Raise the angle slowly past 41°.</>,
            <>Choose diamond into air. How large is the critical angle now?</>,
          ]}
          notice={<>Going into air, the refracted ray bends away until it runs along the surface, and then disappears. This is <T id="total-internal-reflection">total internal reflection</T>. Optical fibers, prisms in binoculars and TIRF microscopes all depend on it. It never happens on the way into a denser material.</>}
        />
        <RefractionLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"n_1\\sin\\theta_1=n_2\\sin\\theta_2,\\qquad \\theta_c=\\arcsin\\frac{n_2}{n_1},\\qquad R(0)=\\left(\\frac{n_1-n_2}{n_1+n_2}\\right)^2"}</Tex></div>
          <p>At normal incidence an uncoated glass surface reflects about 4%. A lens with ten uncoated surfaces would lose a third of its light and fill the image with stray reflections, which is why lenses are coated (<ChapterRef id="interference" />). At other angles the reflection depends on polarization (<ChapterRef id="polarization" />); the demo shows the average.</p>
        </AtLevel>
        <MoreAt level="math" what="Snell’s law and the critical angle" />
      </LessonBlock>

      <LessonBlock title="Dispersion: each color bends by a different amount" kind="exact" id="dispersion">
        <p>The refractive index of glass is a little higher for blue light than for red. This is <T id="dispersion">dispersion</T>. A prism makes it visible, and a lens has the same problem, because each small part of a lens acts like a thin prism.</p>
        <PrismLab />
        <Callout kind="misconception" title="A prism and a grating make the same rainbow">They spread colors for different reasons, and in the opposite order. A prism <b>refracts</b>, and bends violet most. A grating <b>diffracts</b>, and turns red most, because the angle grows with the wavelength (<ChapterRef id="diffraction" />).</Callout>
      </LessonBlock>

      <LessonBlock title="Where is the image?" kind="exact" id="lens-equation">
        <p>A converging lens turns the light from one object point so that it meets again at one image point. Two distances and the <T id="focal-length">focal length</T> are tied together by the <T id="thin-lens-equation">thin-lens equation</T>. Three rays are enough to find the image: one arrives parallel to the axis and leaves through F′ (red), one passes straight through the center (green), and one passes through F and leaves parallel (purple).</p>
        <TryThis
          steps={[
            <>Press the five buttons in order and read the verdict under each drawing.</>,
            <>Drag the object from 200 mm toward the lens. The image moves away and grows, slowly at first and then very fast near F.</>,
            <>Continue inside the focal length. The rays no longer meet behind the lens.</>,
          ]}
          notice={<>The object and the image always move in the same direction. When the object crosses F, the image runs off to infinity on the right and comes back from infinity on the left as a virtual image.</>}
        />
        <ImageFinderLab />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\frac1s+\\frac1{s'}=\\frac1f,\\qquad m=\\frac{h'}{h}=-\\frac{s'}{s}"}</Tex></div>
          <p>Here s is positive for an object in front of the lens, and s′ is positive for a real image behind it. A negative s′ means a virtual image on the object’s side. A negative f means a diverging lens.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <Callout kind="caution" title="Two sign conventions">Many design texts and programs use the Cartesian convention instead: distances to the left of the lens are negative, so 1/s′ − 1/s = 1/f and m = s′/s. The physics is the same. Mixing the two in one calculation is a common source of errors, so check which one a formula uses before you put in numbers.</Callout>
        </AtLevel>
        <MoreAt level="math" what="the lens equation" />
      </LessonBlock>

      <LessonBlock title="Real or virtual: can you put a sensor there?" kind="exact" id="real-virtual">
        <table className="calc-table">
          <thead><tr><th></th><th><T id="real-image">Real image</T></th><th><T id="virtual-image">Virtual image</T></th></tr></thead>
          <tbody>
            <tr><td>Do the rays meet there?</td><td>Yes</td><td>No, they only seem to come from there</td></tr>
            <tr><td>Does a screen or sensor show it?</td><td>Yes</td><td>No</td></tr>
            <tr><td>Can the eye see it?</td><td>Yes, from behind the image, looking toward the lens</td><td>Yes, looking through the lens; the eye’s own lens makes a real image on the retina</td></tr>
            <tr><td>Single lens, single object</td><td>Always upside down</td><td>Always upright</td></tr>
            <tr><td>Examples</td><td>Camera sensor, projector screen, retina</td><td>Magnifying glass, bathroom mirror, eyepiece</td></tr>
          </tbody>
        </table>
        <Callout kind="misconception" title="The image is always in the focal plane">Only for an object at infinity. The <T id="focal-plane">focal plane</T> belongs to the lens and stays put. The <b>image plane</b> depends on where the object is. Focusing a camera means moving the lens so that the image plane lands on the sensor.</Callout>
      </LessonBlock>

      <LessonBlock title="Magnification: lateral, longitudinal, angular" kind="exact" id="magnification">
        <p>"Magnification" is not one number. It depends on which direction you measure in. Lateral and transverse are two names for the same thing; longitudinal (axial) and angular magnification are different quantities, and fixed relations connect them. The lesson takes them one at a time.</p>
        <MagnificationWalk />
        <Fold title="Free play: any object distance, with all numbers"><MagnificationLab /></Fold>
        <ul>
          <li><b>Lateral (transverse) magnification</b> m = h′/h compares sizes <b>across</b> the axis. Negative means inverted. This is the "40×" on an objective and what sets how big the sensor's field is at the object.</li>
          <li><b>Longitudinal (axial) magnification</b> m<sub>z</sub> = dz′/dz compares distances <b>along</b> the axis. For a lens in air it is <b>m²</b>: always positive, and much larger or smaller than m when m is far from 1. Images of 3D objects are therefore stretched or squashed in depth unless m = ±1.</li>
          <li><b>Angular magnification</b> u′/u compares <b>ray angles</b>. Between conjugate points in air it is <b>1/m</b>: a larger image is always reached by a narrower cone. That is the Lagrange invariant again (n u h is conserved), and the reason NA and magnification trade against each other.</li>
        </ul>
        <AtLevel min="math">
          <p>For a thin lens in air with Cartesian distances (light toward +z, object at z = −s, image at z′ = s′), 1/s′ + 1/s = 1/f gives</p>
          <div className="eq-box"><Tex block>{"m=\\frac{h'}{h}=-\\frac{s'}{s},\\qquad m_z=\\frac{dz'}{dz}=\\frac{n'}{n}\\,m^2,\\qquad m_u=\\frac{u'}{u}=\\frac{n}{n'}\\,\\frac1m,\\qquad m\\,m_u=\\frac{n}{n'}\\ \\ (\\text{from } n\\,u\\,h=n'u'h')"}</Tex></div>
          <p>With primary distortion h′ = m h(1 + D r²), r = h/h<sub>max</sub>: tangential m<sub>t</sub> = m(1 + D r²) and radial m<sub>r</sub> = m(1 + 3D r²). For an afocal pair separated by f₁ + f₂: θ′/θ = −f₁/f₂ and D′/D = f₂/f₁.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>For a thick system, measure s and s′ from the principal planes, or use Newton's form x x′ = f f′, with x and x′ measured from the front and back focal points: then |m| = f/x = x′/f′ and |dx′/dx| = f f′/x² = (n′/n) m², since f′/f = n′/n. The longitudinal relation is exact only for small axial steps; for a finite depth Δz the image depth is m₁m₂Δz, the product of the lateral magnifications at the two ends. Immersion (n′ ≠ n) also rescales axial distances: focusing 10 µm into water with an air objective moves the focus by about 13 µm in the sample, a common error in z-stacks.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Magnification that changes across the picture" kind="exact" id="local-magnification">
        <p>The lateral magnification is defined on the axis. If the lens has <T id="distortion">distortion</T>, the magnification changes with the distance from the center, and a small square in the field no longer stays square: its size <b>around</b> the axis follows the <b>tangential magnification</b> h′/h, its size <b>along</b> the radius follows the <b>radial magnification</b> dh′/dh. They are equal only without distortion.</p>
        <RadialTangentialFig />
      </LessonBlock>

      <LessonBlock title="Magnification by angle: telescopes and magnifiers" kind="exact" id="angular-magnification">
        <p>When the object is very far away (a star) or the image is meant for the eye at infinity, sizes are not useful, because both object and image are at infinity. These instruments are rated by how much they enlarge <b>angles</b>.</p>
        <TelescopeFig />
        <Fold title="Which magnification should I use? All five in one table">
        <table className="calc-table pl-which">
          <thead><tr><th>Quantity</th><th>Definition</th><th>Use it for</th><th>Example</th></tr></thead>
          <tbody>
            <tr><td><b>Lateral</b> (transverse, linear)</td><td>m = h′/h = −s′/s</td><td>sizes in a plane across the axis: field of view, pixel size at the sample, image size on the sensor</td><td>40× objective, 6.5 µm camera pixels → 0.16 µm per pixel at the sample</td></tr>
            <tr><td><b>Longitudinal</b> (axial)</td><td>dz′/dz = m² n′/n</td><td>anything along the axis: focusing, z-stacks, depth of field versus depth of focus, imaging 3D objects</td><td>the same 40× objective: 1 µm of sample depth spans 1.6 mm at the camera; a camera at m = 1/50: 1 m of scene depth spans 0.4 mm at the sensor</td></tr>
            <tr><td><b>Angular</b></td><td>u′/u = (n/n′)/m; afocal: −f₁/f₂</td><td>ray angles and beam divergence; telescopes, binoculars, beam expanders</td><td>an 8× binocular; a 5× beam expander leaves the beam 5× wider and 5× less divergent</td></tr>
            <tr><td><b>Magnifying power</b></td><td>250 mm / f</td><td>loupes and eyepieces viewed by eye</td><td>a 25 mm loupe is 10×; a 10× eyepiece after a 40× objective gives 400×</td></tr>
            <tr><td><b>Radial</b> and <b>tangential</b></td><td>dh′/dh and h′/h at field height h</td><td>local shape changes caused by distortion, far from the axis</td><td>barrel distortion in a wide-angle lens squashes faces at the edge of the frame radially</td></tr>
          </tbody>
        </table>
        </Fold>
      </LessonBlock>

      <LessonBlock title="Three distances that get called “focal length”" kind="exact" id="focal-distances">
        <p>A real lens is not infinitely thin, so “the distance from the lens to the focus” is not clear: from which part of the lens? The <T id="effective-focal-length">effective focal length</T> (EFL) is measured from the rear <T id="principal-plane">principal plane</T> H′, where the ray would have bent if it had bent only once. The <T id="back-focal-distance">back focal distance</T> (BFD) is measured from the last glass surface. H′ can be inside the lens or outside it.</p>
        <TryThis
          steps={[
            <>Leave the thickness at 16 mm and drag <b>Lens shape</b> from one end to the other.</>,
            <>Set the shape to +1.0, then to −1.0: the same flat-on-one-side lens, turned around.</>,
          ]}
          notice={<>The EFL stays at 100 mm, so the magnification stays the same too. The BFD changes by many millimeters, so the camera has to move when you turn the lens around.</>}
        />
        <FocalDistancesLab />
        <table className="calc-table">
          <thead><tr><th>Name</th><th>Measured from</th><th>Use it for</th></tr></thead>
          <tbody>
            <tr><td><b>Effective focal length</b> (EFL, f)</td><td>rear principal plane H′ to F′</td><td>magnification, field of view, f-number</td></tr>
            <tr><td><b>Back focal distance</b> (BFD)</td><td>last glass surface to F′</td><td>checking that a sensor, filter or mirror fits behind the lens</td></tr>
            <tr><td><b>Flange focal distance</b></td><td>mounting flange to the sensor</td><td>matching a lens mount: 17.526 mm for C-mount, 12.526 mm for CS-mount</td></tr>
            <tr><td><b>Working distance</b></td><td>object to the first surface of the lens</td><td>room for the sample; it is not a focal length at all</td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\frac1f=(n-1)\\left[\\frac1{R_1}-\\frac1{R_2}+\\frac{(n-1)\\,t}{n R_1R_2}\\right],\\qquad \\mathrm{BFD}=f\\left[1-\\frac{(n-1)\\,t}{nR_1}\\right]"}</Tex></div>
          <p>For a lens with one flat side and light entering through the curved side, H′ lies t/n inside the glass measured from the flat surface. <ChapterRef id="apertures" /> uses the EFL to define the f-number, and shows telephoto lenses, where H′ is in front of the whole lens.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <References items={[REFS.hecht, REFS.smith, REFS.kingslake, REFS.born]} />
        </AtLevel>
        <MoreAt level="advanced" what="references" />
        <ExploreButton label="Explore a finite-distance image in the workspace" what="a lens imaging a nearby object" preset={(A) => { A.system.conjugate = 'finite'; A.system.objectDistance = 100; A.system.focalLength = 50; }} />
      </LessonBlock>
    </>
  );
}
