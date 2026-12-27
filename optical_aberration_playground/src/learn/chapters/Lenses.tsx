/**
 * Chapter: Lens types: spherical, aspheric, cylindrical and more.
 */
import { Try } from '../walks/tries';
import { Fold } from '../walks/Walk';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { AnamorphicFig, AsphereComparison, AsphereLab, ConicFamilyFig, CylLensLab, LensGallery, SphericalAberrationAnim } from '../lenses';

export default function LensesChapter() {
  return (
    <>
      <p>A lens is a piece of transparent material whose surfaces are shaped so that light leaving it converges (or diverges) the way we want. The shape of those surfaces decides almost everything: how sharp the focus is, which directions are focused, how thick and heavy the lens is and how it can be made. This chapter starts from the ordinary spherical lens, shows what it costs and how aspheric surfaces fix it, then turns to lenses that focus in one direction only (cylindrical and toric) and to a gallery of other designs, from Fresnel lenses to metalenses.</p>

      <LessonBlock title="Why most lenses are spherical, and what it costs" kind="numerical" id="spherical">
        <p>A sphere is the only curved surface that fits onto itself in every position. When a glass blank and a grinding tool are rubbed against each other with random strokes, high spots wear away until both are matching spheres, one convex and one concave. Spherical surfaces can therefore be ground and polished to a small fraction of a wavelength with simple machines, many lenses at a time, and checked against a reference surface. A spherical surface is described by a single number, its radius.</p>
        <p>The price is that a sphere does not bring parallel rays to one point. Rays far from the axis are bent a little too strongly and cross the axis in front of the rays near the center: <T id="spherical-aberration">spherical aberration</T>. The <T id="paraxial">paraxial</T> <T id="focal-length">focal length</T> is defined by the central rays only; the edge rays have their own, shorter focus. Watch it in an exact ray trace:</p>
        <Try id="spherical" />
        <SphericalAberrationAnim />
        <p>Spherical aberration grows quickly with the beam size: the longitudinal spread between the foci grows as h², the blur in the focal plane as h³ (h is the ray height in the lens). Halving the aperture shrinks the blur 8×, which is why stopping a lens down sharpens it until diffraction takes over. With spherical surfaces only, designers reduce it by:</p>
        <ul>
          <li><b>bending</b>: choosing the split of curvature between the two surfaces. A plano-convex lens with the curved side toward the collimated beam has about 4× less spherical aberration than the same lens turned around;</li>
          <li><b>splitting the power</b> over two or more lenses, so each bends the rays less;</li>
          <li><b>combining positive and negative elements</b>, whose spherical aberrations have opposite signs, and using high-index glass (flatter surfaces for the same power).</li>
        </ul>
        <Callout kind="key" title="The cost of spheres is more glass">A spherical lens system reaches good image quality by adding elements. Every element adds weight, cost, reflections and alignment tolerances. That is what aspheric surfaces remove.</Callout>
        <AtLevel min="math">
          <p>For primary spherical aberration W = W<sub>040</sub> ρ⁴ (ρ the normalized pupil radius, R the distance to the focus, r<sub>p</sub> the pupil radius, N = R/(2r<sub>p</sub>) the working f-number), the transverse ray error and the axial crossing point of each zone are</p>
          <div className="eq-box"><Tex block>{"\\varepsilon(\\rho)=-\\frac{R}{r_p}\\frac{\\partial W}{\\partial\\rho}=-8N\\,W_{040}\\,\\rho^{3},\\qquad \\delta z(\\rho)\\approx-16N^{2}\\,W_{040}\\,\\rho^{2},\\qquad q_{\\text{best}}=\\frac{2(n^{2}-1)}{n+2}\\ \\ (\\text{object at infinity})"}</Tex></div>
          <p>Here q = (R₂ + R₁)/(R₂ − R₁) is the shape factor of a thin lens; q = +1 is plano-convex with the curved side toward the light. For n = 1.5 the best form is q ≈ 0.71, which is why "curved side toward the parallel beam" is the rule of thumb. Even at the best form a singlet cannot reach zero spherical aberration with spherical surfaces when the object is at infinity.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>A sphere is free of spherical aberration exactly at three pairs of conjugates: object at the center of curvature, at the vertex, and at the aplanatic (Weierstrass) points, at distances R·n′/n and R·n/n′ from the center of curvature. At the aplanatic points the surface is free of coma too, which is why the hemispherical front lens and the aplanatic menisci of oil-immersion microscope objectives can accept such large angles with spherical surfaces only.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Aspheric lenses: changing the shape toward the edge" kind="exact" id="aspheric">
        <p>An <T id="asphere">asphere</T> is a surface of revolution that is not a sphere. Near the axis it has the same curvature as a sphere (so the same paraxial focal length), but toward the edge it departs from the sphere, usually by a few micrometers to a millimeter, just enough to send each zone's rays to the same point. The most important family is the conics: their shape is set by the vertex radius R and one more number, the <T id="conic-constant">conic constant</T> k.</p>
        <ConicFamilyFig />
        <Fold title="What each conic constant means">
          <table className="calc-table">
            <thead><tr><th>Conic constant</th><th>Surface</th><th>Perfect for</th></tr></thead>
            <tbody>
              <tr><td>k &gt; 0</td><td>oblate ellipsoid (steeper than the sphere at the edge)</td><td>rarely used alone</td></tr>
              <tr><td>k = 0</td><td>sphere</td><td>object at the center of curvature or the aplanatic points</td></tr>
              <tr><td>−1 &lt; k &lt; 0</td><td>prolate ellipsoid</td><td>k = −1/n²: focusing parallel light from air to a point inside glass of index n</td></tr>
              <tr><td>k = −1</td><td>paraboloid</td><td>a mirror focusing parallel light (telescope mirrors, satellite dishes)</td></tr>
              <tr><td>k &lt; −1</td><td>hyperboloid</td><td>k = −n²: the exit surface of a lens whose flat side faces the parallel beam</td></tr>
            </tbody>
          </table>
        </Fold>
        <p>The lab below is an exact ray trace through a plano-convex N-BK7 lens (f = 50 mm) whose curved surface is a conic. Change k and the added A₄r⁴ term, turn the lens around, open the aperture, and press <b>Find the best k</b>: it searches numerically for the conic constant that gives the smallest RMS spot.</p>
        <Try id="aspheric" />
        <AsphereLab />
        <p>Two things to notice. With the flat side toward the beam the rays travel undeviated inside the glass and only the last surface focuses; the best k comes out at −n² = −2.30 and the spot is perfect to numerical precision. With the curved side first the best conic is a prolate ellipsoid near k ≈ −0.58, not −1/n² = −0.43, because the flat exit surface adds its own small spherical aberration that the first surface compensates. A residual remains (higher order), but it is far below the diffraction limit.</p>
        <h4>One asphere instead of several spheres</h4>
        <AsphereComparison />
        <p>This is why a phone camera, with no room for extra elements, uses five to eight lenses that are all strongly aspheric, why laser-diode collimators are single molded aspheres, and why aspheres in a camera zoom can replace two or three spherical elements.</p>
        <Fold title="How aspheres are made">
          <h4>How aspheres are made</h4>
          <ul>
            <li><b>Precision glass molding</b>: a glass preform is heated above its transition temperature and pressed in a polished aspheric mold. High volume and low unit cost once the mold exists (laser collimators, camera lenses); limited to diameters of a few centimeters and to low-transition-temperature glasses.</li>
            <li><b>Plastic injection molding</b> (PMMA, polycarbonate, cyclo-olefin polymers): the cheapest and lightest; used in phones and consumer optics. Plastics change their index with temperature about ten times more than glass, and some absorb water.</li>
            <li><b>Single-point diamond turning</b>: a lathe with a diamond tool cuts the shape directly in plastics, metals (mirrors) and infrared crystals such as germanium and zinc selenide. It cannot cut most optical glasses.</li>
            <li><b>Computer-controlled polishing and magnetorheological finishing (MRF)</b>: a small tool or a magnetically stiffened polishing fluid removes material point by point, guided by interferometric measurements. Slow and expensive, but reaches the highest accuracy in any glass and large sizes.</li>
            <li><b>Hybrid aspheres</b>: a thin, molded layer of polymer on a spherical glass lens.</li>
          </ul>
        </Fold>
        <p>Measuring an asphere is harder than making it: a sphere can be compared with a reference sphere, while an asphere needs a profilometer or an interferometer with a computer-generated hologram as the null.</p>
        <Callout kind="caution" title="Perfect on axis is not perfect everywhere">An aspheric surface removes the spherical aberration it was designed for: on axis, at one wavelength, for one object distance. Set the field angle in the lab above a few degrees: the lens that was perfect on axis has a large spot from <T id="coma">coma</T> and astigmatism. The plano-hyperbolic lens in particular violates the Abbe sine condition, so its coma is large. Wide-field lenses use aspheres together with several other surfaces and a well-placed stop.</Callout>
        <AtLevel min="math">
          <p>The standard sag equation (height z of the surface at radius r from the axis, c = 1/R) is a conic plus even polynomial terms:</p>
          <div className="eq-box"><Tex block>{"z(r)=\\frac{c\\,r^{2}}{1+\\sqrt{1-(1+k)\\,c^{2}r^{2}}}+A_{4}r^{4}+A_{6}r^{6}+\\dots,\\qquad k=-e^{2}"}</Tex></div>
          <p>Why the ellipsoid with k = −1/n² is perfect: by Fermat's principle every ray from the incoming plane wavefront must reach the focus F with the same optical path. For a surface point (z, r), z + n√(r² + (F − z)²) = nF. Squaring and rearranging gives r² − 2Rz + (1 − 1/n²) z² = 0 with R = F(n − 1)/n, which is the conic r² − 2Rz + (1 + k)z² = 0 with k = −1/n². The same argument for a ray leaving glass into air gives the hyperboloid k = −n². The tests of this course check both numerically with the exact ray trace.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The power series in r is badly conditioned: the A₄, A₆, A₈ … terms are nearly degenerate and can take huge values that cancel. Modern designs use orthogonal Forbes Q-polynomials (Q<sup>con</sup> for the departure from the conic, Q<sup>bfs</sup> for the departure from the best-fit sphere), whose coefficients directly show the slope departure that sets manufacturing difficulty. In the Seidel picture, an aspheric surface changes only the spherical-aberration coefficient at a stop surface; away from the stop it also adds coma, astigmatism and distortion through the stop-shift relations, which is how aspheres placed far from the stop correct field aberrations.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Cylindrical lenses: focusing in one direction only" kind="exact" id="cylindrical">
        <p>A <T id="cylindrical-lens">cylindrical lens</T> is curved in one direction and flat in the other, like a slice of a glass rod. It has optical power only across its curved direction: rays in that plane are focused, rays in the perpendicular plane pass as through a flat plate. A round collimated beam therefore does not come to a point but to a <b>line</b>, oriented along the lens's flat (non-powered) direction. Move the observation plane through the focus:</p>
        <Try id="cylindrical" />
        <CylLensLab />
        <p>Two crossed cylinders with the same focal length act like one spherical lens. With different focal lengths they give two line foci at different distances and a smallest, round spot between them. That is exactly the focus of an eye or a lens with <T id="astigmatism">astigmatism</T>: a cylindrical lens deliberately adds astigmatism, and a cylinder of the opposite sign cancels it.</p>
        <AnamorphicFig />
        <Fold title="Where cylindrical and toric lenses are used">
          <h4>Where cylindrical and toric lenses are used</h4>
          <ul>
            <li><b>Eyeglasses for astigmatism</b>: the prescription "sphere S, cylinder C, axis α" is a toric surface (different curvatures in two perpendicular directions), a spherical lens plus a cylindrical one.</li>
            <li><b>Laser-diode beam shaping</b>: circularizing the elliptical, astigmatic diode beam (figure above), and anamorphic prism or lens pairs that stretch one direction only.</li>
            <li><b>Light sheets and laser lines</b>: a cylindrical lens focuses a laser into a thin sheet for <T id="light-sheet">light-sheet microscopy</T>, and into a line for machine vision and laser-line scanners (where a Powell lens, a rounded roof prism, is often used instead because it spreads the light more uniformly along the line).</li>
            <li><b>Anamorphic cinema lenses</b>: squeeze a wide scene horizontally onto the film or sensor and stretch it back in projection.</li>
            <li><b>Astigmatic focus sensing</b>: a weak cylindrical lens in front of a quadrant detector makes the spot elongated one way above focus and the other way below it. CD and DVD players use it for autofocus, and 3D single-molecule localization microscopy uses it to read the depth of each molecule from the shape of its spot.</li>
            <li><b>Spectrometers and line-scan cameras</b>: matching a slit or a line of pixels.</li>
          </ul>
        </Fold>
        <AtLevel min="math">
          <p>A thin cylindrical lens of focal length f<sub>x</sub> adds the phase of a lens in x only; crossed cylinders add one in each direction. A Gaussian beam of waist w₀ at the lens has, a distance z behind it, the 1/e² half-widths</p>
          <div className="eq-box"><Tex block>{"W(x,y)=-\\frac{x^{2}}{2f_x}-\\frac{y^{2}}{2f_y},\\qquad w_{x}(z)=w_{0}\\sqrt{\\Big(1-\\frac{z}{f_x}\\Big)^{2}+\\Big(\\frac{z}{z_R}\\Big)^{2}},\\quad z_R=\\frac{\\pi w_0^{2}}{\\lambda},\\qquad z_{\\text{CLC}}=\\frac{2f_xf_y}{f_x+f_y}"}</Tex></div>
          <p>In pupil coordinates x² = ρ²cos²θ = ½ρ² + ½ρ²cos 2θ: a cylinder is half defocus and half astigmatism (Seidel W<sub>222</sub>, or Zernike Z₂⁰ plus Z₂²). A spectacle lens with sphere S, cylinder C and axis α has the power P(θ) = S + C sin²(θ − α) in the meridian θ.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Crossing two cylinders at an angle other than 90° gives an equivalent sphero-cylinder with a new axis (the powers add like the components of a matrix, not like scalars), which is how optometrists combine prescriptions and how an astigmatic system can be compensated by rotating one cylinder. Cylindrical lenses have their own aberrations: a strongly curved cylinder has spherical aberration in its powered plane, and rays inclined along the cylinder axis meet a steeper effective curvature and focus closer, so the line focus of a wide fan is bowed rather than straight.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="A gallery of other lens types" kind="illustrative" id="gallery">
        <p>Beyond spherical, aspheric and cylindrical surfaces, lenses differ in how they are bent, in combining glasses, in where the bending happens (at a surface, inside a gradient of index, or in a nanostructured layer) and in what kind of focus they make. The Fresnel card is animated: watch the bulk of the glass disappear while the facet slopes stay.</p>
        <LensGallery />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"f_{\\text{ball}}=\\frac{nD}{4(n-1)},\\qquad \\frac{1}{f}=(n-1)\\Big(\\frac{1}{R_1}-\\frac{1}{R_2}\\Big),\\qquad \\frac{\\phi_1}{V_1}+\\frac{\\phi_2}{V_2}=0\\ \\ (\\text{thin achromat}),\\qquad f_{\\text{diffractive}}(\\lambda)=f_0\\,\\frac{\\lambda_0}{\\lambda}"}</Tex></div>
          <p>For the achromat, φ₁ + φ₂ = φ is the total power and V₁, V₂ the Abbe numbers of the two glasses. For a GRIN rod with n(r) = n₀(1 − Ar²/2), paraxial rays follow r(z) = r₀ cos(√A z) + (u₀/√A) sin(√A z); the pitch length is 2π/√A. An axicon of wedge angle α deviates every ray by β ≈ (n − 1)α; the Bessel core has its first zero at r = 2.405/(k sin β) and the line focus extends to about D/(2 tan β).</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Diffractive surfaces (kinoforms, zone plates, metalenses) have an effective Abbe number of about −3.45 in the visible, opposite in sign to every glass, so a weak diffractive surface on a refractive lens makes a compact hybrid achromat. Metalens efficiency and bandwidth are limited by the phase range and dispersion of the nanostructures; dispersion-engineered designs trade aperture for bandwidth.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Which lens when" kind="illustrative" id="which-lens">
        <div className="table-scroll">
          <table className="calc-table">
            <thead><tr><th>Task</th><th>Usual choice</th><th>Why</th></tr></thead>
            <tbody>
              <tr><td>Focus or collimate a laser beam (one wavelength, on axis)</td><td>molded aspheric singlet; best-form plano-convex at low <T id="na">NA</T></td><td>one asphere is diffraction-limited at high NA; a sphere is fine above about f/10</td></tr>
              <tr><td>Focus white light, image a small field</td><td>achromatic doublet</td><td>corrects color and spherical aberration together</td></tr>
              <tr><td>Couple light into a fiber, collimate a small source</td><td>ball lens, GRIN lens, molded asphere</td><td>short focal length, easy to mount and align</td></tr>
              <tr><td>Make a line or a light sheet; correct astigmatism; circularize a diode beam</td><td>cylindrical, toric or Powell lens</td><td>power in one direction only</td></tr>
              <tr><td>Large, light condenser, magnifier or concentrator</td><td>Fresnel lens</td><td>thin and light; image quality secondary</td></tr>
              <tr><td>Long, thin focus; ring illumination</td><td>axicon</td><td>Bessel beam with a long depth of field</td></tr>
              <tr><td>Many spots or beamlets; wavefront sensing; light collection in pixels</td><td>microlens array</td><td>one small lens per channel</td></tr>
              <tr><td>Compact folded or off-axis system (AR/VR, head-up display)</td><td>freeform surfaces</td><td>correct aberrations that no symmetric surface can</td></tr>
              <tr><td>Flat, ultra-thin optics at one wavelength</td><td>metalens</td><td>lithographic, wafer-scale; strongly chromatic</td></tr>
              <tr><td>Sharp imaging over a wide field at low <T id="f-number">f-number</T></td><td>a multi-element design (spheres plus aspheres)</td><td>no single lens corrects all aberrations across a field</td></tr>
            </tbody>
          </table>
        </div>
        <Callout kind="misconception" title="Common misconceptions about lens types">
          <ul>
            <li><b>"Aspheric means no aberrations."</b> An asphere removes the aberration it was designed against, usually on-axis spherical aberration at one wavelength and one object distance. Coma, astigmatism, field curvature and chromatic aberration remain; a lens perfect on axis can be poor a few degrees off axis.</li>
            <li><b>"The parabola is the perfect lens shape."</b> The paraboloid (k = −1) is perfect for a mirror. A refracting surface needs an ellipsoid (k = −1/n²) or a hyperboloid (k = −n²), depending on the direction of the light.</li>
            <li><b>"Turning a lens around does not matter, the focal length is the same."</b> The <T id="effective-focal-length">effective focal length</T> is the same, but the spherical aberration of a plano-convex lens differs by about 4× between the two orientations.</li>
            <li><b>"A cylindrical lens is a weak spherical lens."</b> It has full power in one direction and none in the other; it turns a round beam into a line, not into a smaller round spot.</li>
            <li><b>"A Fresnel lens images as well as the lens it replaces."</b> The facet slopes are the same, but the zone steps scatter and diffract light, so the <T id="psf">PSF</T> has a halo and contrast is lower.</li>
            <li><b>"A metalens is a drop-in replacement for a glass lens."</b> It focuses each wavelength at a different distance (f ∝ 1/λ) and its efficiency is below that of a coated glass lens; it shines at single wavelengths and where flatness matters most.</li>
          </ul>
        </Callout>
        <p>Related reading in this course: the change of <T id="refractive-index">refractive index</T> with wavelength (dispersion), the <T id="grin-lens">GRIN lens</T> of miniature microscopes (<ChapterRef id="microscopy-methods" />), and the Seidel terms that each lens type corrects or adds (chapter 4).</p>
        <MoreAt level="math" what="the sag equation, Fermat's proof of the perfect conics and the cylinder formulas" />
      </LessonBlock>

      <AtLevel min="advanced"><References items={[
        REFS.kingslake, REFS.smith, REFS.welford, REFS.born,
        'G. W. Forbes, "Shape specification for axially symmetric optical surfaces," Opt. Express 15, 5218–5226 (2007).',
        'J. H. McLeod, "The axicon: a new type of optical element," J. Opt. Soc. Am. 44, 592–597 (1954); J. Durnin, J. J. Miceli and J. H. Eberly, "Diffraction-free beams," Phys. Rev. Lett. 58, 1499–1501 (1987).',
        'M. Khorasaninejad, W. T. Chen, R. C. Devlin, J. Oh, A. Y. Zhu and F. Capasso, "Metalenses at visible wavelengths: diffraction-limited focusing and subwavelength resolution imaging," Science 352, 1190–1194 (2016).',
        'J. P. Rolland, M. A. Davies, T. J. Suleski, C. Evans, A. Bauer, J. C. Lambropoulos and K. Falaggis, "Freeform optics for imaging," Optica 8, 161–176 (2021).',
        'B. Huang, W. Wang, M. Bates and X. Zhuang, "Three-dimensional super-resolution imaging by stochastic optical reconstruction microscopy," Science 319, 810–813 (2008).',
        REFS.grin,
      ]} /></AtLevel>
      <ExploreButton module="seidel" label="See spherical aberration in the workspace" preset={(A) => { A.classical.W040 = A.wavelength; }} />
    </>
  );
}
