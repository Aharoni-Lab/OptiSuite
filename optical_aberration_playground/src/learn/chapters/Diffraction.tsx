/**
 * Chapter: Diffraction, Huygens’ principle and gratings.
 */
import { Try } from '../walks/tries';
import { Fold } from '../walks/Walk';
import { ArrowsWalk, BlazeWalk, DmdWalk, GratingWalk } from '../walks/waves';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { BlazeLab, CoherenceLab, DmdFourierLab, DmdLab, FresnelLab, GratingLab, GroovePathFig, HuygensAnim, ProfileCompare, SlitLab } from '../diffraction';

export default function DiffractionChapter() {
  return (
    <>
      <p>Light that passes an edge, a slit or a set of fine lines does not simply cast a sharp shadow: it spreads, and the spread-out waves add up into bright and dark bands. This is <T id="diffraction">diffraction</T>. It limits every lens (the <T id="airy">Airy pattern</T> is diffraction by the round lens opening), and it is also the most useful tool for taking light apart by color: a <T id="diffraction-grating">diffraction grating</T> sends each wavelength in a different direction. This chapter builds diffraction from one simple idea, Huygens’ principle, then goes from one slit to many, to the grating equation, to gratings that put nearly all their light into one beam, to what changes when the light is not a laser, and finally to the digital micromirror device, a grating that many people use without thinking of it as one.</p>

      <LessonBlock title="Huygens’ principle: every point of a wave is a new source" kind="illustrative" id="huygens">
        <p>In 1678 Christiaan Huygens proposed a construction that still explains most of wave optics. Take a <T id="wavefront">wavefront</T>, a surface where the wave has the same phase (for example, all the crests). <b>Every point on it acts as a small source</b> that sends out a spherical wavelet at the speed of light in that medium. A moment later, the new wavefront is the surface that touches all the wavelets, their <b>envelope</b>. This is <T id="huygens-principle">Huygens’ principle</T>.</p>
        <p>Play the animation and switch between the three cases. Use <b>Step</b> to advance a quarter of a wavelet radius at a time.</p>
        <HuygensAnim />
        <ul>
          <li><b>Plane wave.</b> All wavelets have the same radius, so their envelope is again a plane, one step further: light travels in a straight line.</li>
          <li><b>Through a slit.</b> The wall removes the wavelets that would have come from the blocked part of the wavefront. Nothing is left to cancel the sideways part of the wavelets at the edges of the opening, so the new wavefront curves into the geometric shadow. That spreading is diffraction. It is significant when the opening is not much larger than the wavelength.</li>
          <li><b>Refraction.</b> Wavelets in glass travel slower (speed c/n). The part of the wavefront that enters first has advanced less than it would have in air by the time the rest arrives, so the wavefront turns. Working out the geometry gives exactly Snell’s law, n₁ sin θ₁ = n₂ sin θ₂.</li>
        </ul>
        <Callout kind="key" title="Huygens plus interference = diffraction">Huygens used the wavelets only to find where the next wavefront is. In 1818 Augustin Fresnel added the missing step: the wavelets are waves, so they <T id="interference">interfere</T>. The field at any point is the sum of all the wavelets reaching it, each with its own phase. Where they arrive in step they add (<T id="superposition">superposition</T>); where they arrive out of step they cancel. Every diffraction pattern in this chapter is that sum.</Callout>
        <AtLevel min="math">
          <p>The Huygens–Fresnel principle in the form derived by Kirchhoff from the wave equation: the field at a point P behind an opening Σ is a sum of wavelets e<sup>ikr</sup>/r from every point Q of the opening, weighted by an obliquity factor K(χ) that depends on the angle χ between the wavelet direction and the normal of the wavefront,</p>
          <div className="eq-box"><Tex block>{"U(P)=\\frac{1}{i\\lambda}\\iint_{\\Sigma}U(Q)\\,\\frac{e^{ikr}}{r}\\,K(\\chi)\\,dS,\\qquad K(\\chi)=\\frac{1+\\cos\\chi}{2}\\ \\text{(Fresnel–Kirchhoff)}"}</Tex></div>
          <p>K = 1 straight ahead and 0 straight back, which removes the backward wave that Huygens’ construction leaves unexplained. The factor 1/(iλ) gives each wavelet a quarter-period phase shift and the right strength, so that an unobstructed wave is reproduced exactly. For an opening of half-width a seen at distance L, expanding r in the exponent gives the Fresnel (paraxial) approximation, and dropping the quadratic phase across the aperture, allowed when N<sub>F</sub> = a²/(λL) ≪ 1, gives the Fraunhofer approximation, a Fourier transform:</p>
          <div className="eq-box"><Tex block>{"U(x)\\propto\\int U(\\xi)\\,e^{\\,i\\pi(x-\\xi)^2/(\\lambda L)}\\,d\\xi\\ \\ \\xrightarrow{\\;N_F\\ll1\\;}\\ \\ U(\\theta)\\propto\\int U(\\xi)\\,e^{-i2\\pi\\xi\\sin\\theta/\\lambda}\\,d\\xi"}</Tex></div>
          <p>The far field is the <T id="fourier-transform">Fourier transform</T> of the aperture field, evaluated at the <T id="spatial-frequency">spatial frequency</T> sin θ/λ. The Fresnel lab uses the first form; the slit and grating labs below use the second. Refraction from wavelets: in a time t the incident front moves ct along its ray while the wavelet started at the first contact point grows to (c/n)t; both fronts share the same stretch ℓ of interface, so sin θ₁ = ct/ℓ and sin θ₂ = (c/n)t/ℓ, which gives sin θ₁ = n sin θ₂.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Kirchhoff’s boundary conditions (the field and its derivative unchanged in the opening, both zero on the screen) are mathematically inconsistent; the Rayleigh–Sommerfeld integrals fix this with obliquity factors cos χ (first kind) or 1 (second kind), and all three agree when the opening is many wavelengths wide and the angles are moderate. All scalar theories ignore <T id="polarization">polarization</T> and the material of the screen; they fail for openings and periods comparable to λ, where Maxwell’s equations must be solved directly (rigorous coupled-wave analysis for gratings). The edge of a wide slit in the Fresnel regime is the Cornu-spiral problem: the intensity is exactly ¼ at the geometric edge and oscillates up to about 1.37 just inside it.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Near field and far field: how far away are you looking?" kind="numerical" id="near-far">
        <p>How a diffraction pattern looks depends on how far you are from the opening. Close to a wide slit you see a sharp image of the slit with a few ripples at its edges. Far from a narrow slit you see a broad pattern that no longer looks like the slit at all. One number decides which: the <T id="fresnel-number">Fresnel number</T> N<sub>F</sub> = a²/(λL), with a the half-width of the opening and L the distance. Try it:</p>
        <Try id="near-far" />
        <FresnelLab />
        <p>When N<sub>F</sub> ≪ 1 (the <b>Fraunhofer</b> or far-field regime), the pattern keeps its shape and only grows in size with distance, so it is best described by angles. A lens brings this far-field pattern from infinity to its focal plane, which is why every pattern in the rest of the chapter is plotted against angle, and why the focus of a perfect lens is the far-field pattern of its aperture: the <T id="psf">PSF</T>.</p>
      </LessonBlock>

      <LessonBlock title="One slit, two slits, N slits" kind="numerical" id="slits">
        <p>Now add the wavelets in the far field. The lab below computes the wave field behind 1 to 8 slits by literally adding Huygens wavelets from points across every slit, and shows the far-field intensity against angle with the pattern as it would appear on a distant screen. Change N and watch the field organize itself into separate beams.</p>
        <ArrowsWalk />
        <p>The lab below does the full calculation, with slits of real width.</p>
        <SlitLab />
        <ul>
          <li><b>One slit</b> of width a: wavelets from the two halves of the slit cancel at the angle where sin θ = λ/a. The central maximum has that half-width, so a narrower slit spreads the light more. This curve is the <b>single-slit envelope</b>.</li>
          <li><b>Two slits</b> a distance d apart: the light from the two slits is in step whenever the path difference d sin θ is a whole number m of wavelengths, giving the familiar cosine-squared fringes of Young’s experiment, under the single-slit envelope.</li>
          <li><b>N slits:</b> the bright directions stay the same (d sin θ = mλ, now called <T id="diffraction-order">diffraction orders</T>), but between them the N contributions cancel almost everywhere. Each order narrows as 1/N (half-width λ/(Nd) in sin θ) and its peak grows as N²: N times the light, squeezed into 1/N of the angle. N − 2 small secondary maxima remain between neighbors. A grating is this with N in the thousands.</li>
          <li><b>Missing orders.</b> Where an order falls on a zero of the single-slit envelope it disappears. With a = d/3, orders ±3, ±6, … are missing.</li>
        </ul>
        <Callout kind="note" title="Two separate questions">Where the orders are depends only on the spacing d and the wavelength. How bright each order is depends on the shape of one slit (one period). The rest of the chapter keeps these apart: the grating equation for the first, the groove shape (blaze) for the second.</Callout>
        <AtLevel min="math">
          <p>With u = sin θ − sin θ<sub>i</sub>, β = πau/λ and γ = πdu/λ, the far-field intensity of N slits of width a and spacing d is the single-slit envelope times the array factor:</p>
          <div className="eq-box"><Tex block>{"I(\\theta)=I_0\\,\\underbrace{\\left(\\frac{\\sin\\beta}{\\beta}\\right)^{2}}_{\\text{one slit}}\\ \\underbrace{\\left(\\frac{\\sin N\\gamma}{N\\sin\\gamma}\\right)^{2}}_{N\\text{ slits}}"}</Tex><Tex block>{"\\text{orders at } d\\,u=m\\lambda,\\qquad \\text{half-width } \\delta u=\\frac{\\lambda}{Nd}"}</Tex></div>
          <p>The array factor has its principal maxima where γ = mπ, zeros at γ = mπ + kπ/N (k = 1 … N − 1) and N − 2 secondary maxima between them. Order m is missing when ma/d is a nonzero integer.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>In Fourier language the grating transmittance is a rectangle (one slit) convolved with a comb of period d, multiplied by a window of width Nd. Its transform is therefore a sinc (the envelope) times a comb of period 1/d in sin θ/λ (the orders), each tooth convolved with a sinc of width 1/(Nd) (the order shape). Any periodic object behaves this way: a sample under a microscope diffracts into orders whose spatial frequencies are multiples of 1/d, and the objective must collect at least two of them to form an image of the period (Abbe’s theory of the microscope).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The grating equation and diffraction orders" kind="exact" id="grating-equation">
        <p>A grating is a surface with many equally spaced grooves, typically 300 to 2400 per millimeter. Consider two neighboring grooves. Light that goes through (or reflects from) each of them reaches a distant point by slightly different path lengths:</p>
        <GroovePathFig />
        <GratingWalk />
        <p>Requiring the path difference to be a whole number of wavelengths gives the <T id="grating-equation">grating equation</T>:</p>
        <div className="eq-box"><Tex block>{"d\\,(\\sin\\theta_m-\\sin\\theta_i)=m\\lambda,\\qquad m=0,\\pm1,\\pm2,\\dots"}</Tex></div>
        <p><b>Sign convention used here:</b> all angles are measured from the grating normal; an angle is positive when the beam travels toward the same side (to the right in the figures), for the incident and the diffracted beam alike. With this convention one equation serves transmission and reflection gratings. Order 0 is then the straight-through beam (transmission) or the mirror reflection (reflection), for every wavelength. Many datasheets for reflection gratings write mλ = d(sin α + sin β); that is the same equation with α = −θ<sub>i</sub> and β = θ<sub>m</sub>.</p>
        <GratingLab />
        <Fold title="The five ideas in full: which orders exist, dispersion, Littrow, resolving power, free spectral range">
          <ul>
            <li><b>Which orders exist.</b> sin θ<sub>m</sub> = sin θ<sub>i</sub> + mλ/d must lie between −1 and +1. Coarse gratings (large d) have many orders, fine gratings few; if d &lt; λ/2 only order 0 remains. Orders that would need |sin θ| &gt; 1 are <b>evanescent</b>: they exist only as a field that decays within about a wavelength of the surface.</li>
            <li><b>Dispersion.</b> Longer wavelengths are bent more. The angular dispersion dθ/dλ = m/(d cos θ<sub>m</sub>) grows with the order and the groove density, which is why order 0 is white and higher orders are wider spectra.</li>
            <li><b>Littrow.</b> A reflection grating can send an order straight back along the incident beam: θ<sub>m</sub> = −θ<sub>i</sub>, so sin θ<sub>i</sub> = −mλ/(2d). Tuned lasers and many spectrometers use this geometry (button in the lab).</li>
            <li><b><T id="resolving-power">Resolving power</T></b> R = λ/δλ = |m| N: two wavelengths can be told apart when their orders are separated by one order half-width. It depends on the number N of grooves lit, not on the groove density.</li>
            <li><b>Free spectral range.</b> Wavelength λ in order m+1 falls on the same angle as λ(m+1)/m in order m. The band λ/m in order m is free of overlap; outside it, spectra from neighboring orders mix.</li>
            <li><b>Transmission and reflection gratings</b> obey the same equation; reflection gratings (ruled or holographic, aluminum or gold coated) work from the ultraviolet to the infrared and can be blazed; transmission gratings make compact, in-line spectrometers.</li>
          </ul>
        </Fold>
        <AtLevel min="math">
          <p>The grating equation is momentum (phase) matching along the surface. A periodic structure can add or remove whole multiples of its grating vector K = 2π/d to the tangential component of the wave vector:</p>
          <div className="eq-box"><Tex block>{"k\\sin\\theta_m=k\\sin\\theta_i+m\\,\\frac{2\\pi}{d}"}</Tex><Tex block>{"\\frac{d\\theta_m}{d\\lambda}=\\frac{m}{d\\cos\\theta_m},\\qquad R=\\frac{\\lambda}{\\delta\\lambda}=|m|N=\\frac{W\\,|\\sin\\theta_m-\\sin\\theta_i|}{\\lambda}\\le\\frac{2W}{\\lambda}"}</Tex></div>
          <p>The resolving power follows from the order width: a change δλ moves order m by mδλ/d in sin θ, and the order half-width is λ/(Nd); setting them equal gives δλ = λ/(mN). Written with the illuminated width W = Nd, R is the largest path difference across the grating in wavelengths, so it can never exceed 2W/λ, whatever the order or groove density. The free spectral range is Δλ<sub>FSR</sub> = λ/m.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Echelle gratings use coarse grooves (30–300 lines/mm) at steep angles and orders of 20–100, reaching R ≈ 10⁵ in a small instrument; their tiny free spectral range is untangled by a second, cross-dispersing grating or prism. Volume phase holographic gratings diffract by a periodic index modulation inside a layer and reach high first-order efficiency in transmission. Near the angle where an order becomes grazing (|sin θ<sub>m</sub>| → 1), energy is redistributed abruptly between the remaining orders (Rayleigh–Wood anomalies), strongly dependent on <T id="polarization">polarization</T>; scalar theory cannot describe it. When the incident beam is not perpendicular to the grooves the orders lie on a cone (conical diffraction).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Blazed gratings: putting the light into one order" kind="approx" id="blazed">
        <p>A plain grating spreads light over many orders, both positive and negative, most of which are wasted. A <T id="blazed-grating">blazed grating</T> fixes this with grooves shaped like a sawtooth. Each facet is a small tilted mirror. On its own, a facet would reflect light in its own mirror direction, spread by diffraction over the angular width that a mirror of its size allows: the <b>single-facet envelope</b>. The grating equation still decides where the orders are; the envelope decides how much each gets. Tilt the facets by the blaze angle θ<sub>B</sub> so that the envelope lands on one order, and that order takes almost all the light.</p>
        <BlazeWalk />
        <BlazeLab />
        <ul>
          <li>Press play: as the blaze angle grows the envelope slides across the order positions, and the light jumps from one order to the next. The orders themselves do not move.</li>
          <li>When the envelope peak sits exactly on an order, all the other orders lie on its zeros, so scalar theory gives 100% in that order. Halfway between two orders, each neighbor gets (2/π)² = 40.5%.</li>
          <li>In Littrow, the blaze condition is 2d sin θ<sub>B</sub> = mλ<sub>B</sub>. A grating blazed for λ<sub>B</sub> in first order is also blazed for λ<sub>B</sub>/2 in second order.</li>
          <li>Away from λ<sub>B</sub> the efficiency drops: in scalar theory to 40.5% at ⅔ λ<sub>B</sub> and at 2 λ<sub>B</sub>. Catalogs give the blaze wavelength for this reason: choose it inside the band you need, somewhat toward its short end.</li>
        </ul>
        <Fold title="Other groove shapes">
          <h4>Other groove shapes</h4>
          <p>Symmetric grooves cannot favor +1 over −1, so the best they can do is to split the light evenly between them. Compare a few shapes (scalar theory, thin grating):</p>
          <ProfileCompare />
        </Fold>
        <AtLevel min="math">
          <p>The efficiency of order m is |c<sub>m</sub>|², with c<sub>m</sub> the Fourier coefficients of the complex reflectance or transmittance over one period. A sawtooth phase ramp of depth α waves (α = 2d sin θ<sub>B</sub>/λ in Littrow; in general α = d[sin(θ<sub>i</sub> + 2θ<sub>B</sub>) − sin θ<sub>i</sub>]/λ) gives</p>
          <div className="eq-box"><Tex block>{"\\eta_m=\\operatorname{sinc}^2\\!\\big[\\pi(m-\\alpha)\\big],\\qquad \\eta^{\\text{binary},\\,\\pi}_{\\pm1}=\\frac{4}{\\pi^{2}}=40.5\\%,\\qquad \\eta^{\\text{sine phase}}_{m}=J_m^{2}(A)\\le J_1^{2}(1.84)=33.9\\%"}</Tex></div>
          <p>with sinc x = sin x / x. The sum over all integers m is 1 (Parseval); orders that do not propagate take their share with them, so the propagating sum is at most 1. For a binary phase grating with 50% duty cycle and phase step φ: η₀ = cos²(φ/2), η<sub>m odd</sub> = (2/πm)² sin²(φ/2), η<sub>m even ≠ 0</sub> = 0, so a π step removes order 0 completely. For 50% opaque bars: η₀ = 25%, η<sub>±1</sub> = 1/π² = 10.1%.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Scalar theory is reliable when the period is many wavelengths (d/λ ≳ 5). Real blazed gratings with d ~ λ show efficiencies that depend strongly on polarization (TE and TM curves differ by tens of percent), sharp anomalies, and peaks below 100% because of metal absorption and groove shadowing; rigorous electromagnetic models (RCWA, integral methods) are used for design. Multilevel (staircase) approximations of the sawtooth, used in diffractive optics, reach 4/π² = 40.5%, 81.1%, 95.0% in the first order with 2, 4 and 8 levels: η = sinc²(π/L) for L levels.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Coherent and incoherent light on a grating" kind="numerical" id="coherence">
        <p>Everything so far assumed one perfectly <T id="coherence">coherent</T> plane wave: one wavelength, one direction. A laser is close to that. An LED, a lamp or the sky is not. What changes?</p>
        <p>The key fact: <b>light from different points of a source, and light of different wavelengths, does not interfere</b> (on average). Each source point and each wavelength makes its own, perfectly sharp diffraction pattern, and the camera records the sum of their <T id="intensity">intensities</T>. Use the preset buttons, then vary the sliders:</p>
        <Try id="coherence" />
        <CoherenceLab />
        <ul>
          <li><b>Laser (coherent):</b> sharp orders, as narrow as the number of lit grooves allows.</li>
          <li><b>Extended source (spatially incoherent):</b> each point of the source arrives from a slightly different direction, so it makes the same set of orders shifted by the same angle. The sum is every order broadened by the angular size of the source (a <b>convolution</b> with the source’s angular profile), including order 0. There are no fringes between different source points.</li>
          <li><b>Broadband (temporally incoherent):</b> each wavelength has its orders in a different place, except order 0, which is the same for all. Order 0 stays sharp and white; higher orders become spectra, longer in higher orders.</li>
          <li><b>How many grooves count?</b> Grooves only add up coherently over the spatial coherence width of the light, about λ/Δθ for a source of angular size Δθ. If that is smaller than the lit width, the resolving power is set by the source, not by the grating: R ≈ |m| × (grooves within λ/Δθ). This is why a spectrometer has an entrance slit: the slit makes the source small in angle.</li>
        </ul>
        <Callout kind="note" title="A spectrometer in one sentence">Make the source small in angle (entrance slit and collimator), let the grating turn wavelength into angle, and let a lens turn angle into position on a detector: each pixel then sees one narrow band of wavelengths, and the slit width trades light for resolution.</Callout>
        <AtLevel min="math">
          <p>For a source with angular distribution S(θ′) and spectrum P(λ), with each component producing the coherent pattern I<sub>coh</sub>(sin θ; θ′, λ):</p>
          <div className="eq-box"><Tex block>{"I(\\theta)=\\iint S(\\theta')\\,P(\\lambda)\\;I_{\\text{coh}}\\big(\\sin\\theta-\\sin\\theta'\\,;\\lambda\\big)\\,d\\theta'\\,d\\lambda,\\qquad w_c\\approx\\frac{\\lambda}{\\Delta\\theta},\\qquad l_c\\approx\\frac{\\lambda^{2}}{\\Delta\\lambda}"}</Tex></div>
          <p>The same picture holds in the time domain: in order m the path difference between the first and last of N grooves is mNλ. Sharp orders need that path to be shorter than the coherence length λ²/Δλ, i.e. mN ≤ λ/Δλ, which is again R = mN read the other way round. For an ultrashort pulse the grating stretches the pulse in time by mNλ/c.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The coherence width comes from the van Cittert–Zernike theorem: the complex degree of coherence between two points of the grating is the Fourier transform of the source’s angular intensity distribution; for a uniform one-dimensional source of angular width Δθ it is sinc(πΔxΔθ/λ), first zero at Δx = λ/Δθ. A laser with a large divergence is still spatially coherent if the divergence comes from a smooth curved wavefront (a single mode); it then gives sharp orders in the focal plane of a lens rather than at infinity. Multimode lasers and LEDs are partially coherent: a 1 mm LED die behind a 20 mm collimator (Δθ ≈ 0.05 rad) has a coherence width of only about 10 µm at the grating, a handful of grooves of a fine grating.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="A DMD is a two-dimensional blazed grating" kind="approx" id="dmd">
        <p>A <T id="dmd">digital micromirror device</T> (DMD) is a chip covered with up to a few million aluminum micromirrors, each 5.4 to 13.7 µm across, that tilt to about +12° (ON) or −12° (OFF) about their diagonal; some newer devices tilt by ±17°. In a projector, light from a lamp or an LED comes in at twice the tilt angle (24°); ON mirrors reflect it along the device normal into the projection lens and OFF mirrors throw it away to 48°.</p>
        <p>With a laser, the same chip is something else as well: a periodic array of tilted mirrors, which is exactly a <b>blazed grating</b>, in two dimensions. The light leaves in discrete orders on a square grid of directions, spaced by λ/p (about 4° for green light and a 7.6 µm pitch). The mirror tilt fixes the blaze envelope, centered on the mirror-reflection direction. Most of the light goes into one order only if an order happens to sit at the center of that envelope: the <b>DMD blaze condition</b>. Otherwise the light is shared between up to four orders, and the "ON beam" is split.</p>
        <DmdWalk />
        <DmdLab />
        <p>Use <b>Flip the mirrors slowly</b> to see the far-field pattern change as the mirrors rotate. The grid of dots never moves: its positions are set only by the pitch and the wavelength. What moves is the blaze envelope (+), which follows the mirror-reflection direction. When the mirrors are flat, all the light goes into order (0, 0), the direction a plain mirror would send it. As they tilt, the envelope slides along the diagonal, and the power hops from one diagonal order to the next: (0, 0), (1, 1), (2, 2) and so on. At any instant, an order is bright only if it sits under the envelope.</p>
        <Fold title="Worked numbers for real chips, lasers and LEDs">
          <ul>
            <li>Move the wavelength slider: the order grid shrinks or expands around the incident direction, while the blaze cross (set by the mirror tilt and the incidence angle) stays put. Efficiency into the brightest order swings between about 100% (α an integer) and 16% (α halfway between integers, light shared by four orders) in the scalar model with ideal mirrors.</li>
            <li>For a 7.56 µm pitch, ±12° tilt and 24° incidence, the blazed wavelengths are about 725, 544 and 435 nm (orders 3, 4, 5). A 532 nm laser is close to blazed (95%); a 633 nm laser is not (26% in the best order).</li>
            <li>Because only wavelength and incidence angle can be tuned (the tilt is fixed), laser systems choose the incidence angle so that their wavelength satisfies the blaze condition, and accept that the useful beam then leaves slightly off the normal. Two lasers of different color rarely satisfy it at the same angle.</li>
            <li>With an LED (broadband, and spread over several degrees), each order is smeared over more than the order spacing; the orders merge, and the DMD behaves like an ordinary array of mirrors with a well-defined ON direction. That is why projectors never notice the grating.</li>
          </ul>
        </Fold>
        <AtLevel min="math">
          <p>Treat each mirror as a flat reflector tilted by β about the diagonal. In direction cosines (s<sub>x</sub>, s<sub>y</sub>) the orders are at s<sub>in</sub> + (m<sub>x</sub>, m<sub>y</sub>)λ/p and the mirror reflection at s<sub>spec</sub>. With α = (s<sub>spec</sub> − s<sub>in</sub>)p/λ the scalar efficiencies are</p>
          <div className="eq-box"><Tex block>{"\\eta_{m_x m_y}=\\operatorname{sinc}^2\\!\\big[\\pi(m_x-\\alpha_x)\\big]\\,\\operatorname{sinc}^2\\!\\big[\\pi(m_y-\\alpha_y)\\big],\\qquad \\alpha_x=\\alpha_y=\\frac{p\\,\\sin 2\\beta}{\\sqrt2\\,\\lambda}\\ \\ \\text{(incidence }2\\beta\\text{ in the diagonal plane)}"}</Tex></div>
          <p>The DMD is blazed when α is an integer m: λ<sub>m</sub> = p sin 2β/(√2 m). For p = 7.56 µm and β = 12° this gives 2.174 µm/m. At a half-integer α the four nearest orders get (4/π²)² = 16.4% each.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Because the tilt axis is the mirror diagonal, the blazed orders lie on the diagonal (m, m) of the order grid, in the plane of incidence; the array period along that diagonal is p/√2. Real efficiencies are lower than the scalar model: the fill factor is about 90%, the window adds reflections, and the mirror edges and gaps add their own weak diffraction. The displayed binary pattern is itself a second, coarser grating, which DMD-based structured illumination, holography (Lee holograms) and wavefront shaping use deliberately, picking out one of its orders with a spatial filter.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Which order is blocked, and why" kind="illustrative" id="dmd-blocking">
        <p>A DMD sends light into many orders at once, but an optical system wants one beam. Something in the optics (an aperture, an iris or a small stop) passes the useful light and blocks the rest. Which order gets blocked depends on what the DMD is used for:</p>
        <ul>
          <li><b>Projectors and maskless lithography (images of the mirrors).</b> The projection lens accepts only the cone around the ON direction. The OFF light goes into a black beam dump. The flat-state light is also blocked: this is order (0, 0) of the mirror grid, reflected by the window, the gaps between mirrors and the mirror hinges, which all act like a flat mirror. If it reached the screen it would add a gray veil over the black areas and ruin the contrast.</li>
          <li><b>Holography, structured illumination and beam shaping (the DMD as a programmable grating).</b> Here the displayed pattern is itself a grating, and its order 0 is the strong undiffracted beam: it holds the average brightness and none of the pattern. It is almost always blocked, along with the unwanted twin order (−1 when +1 is used) and the higher orders, so that only the designed beam remains. In DMD structured illumination, the stop keeps exactly the ±1 orders: they interfere at the sample into a clean sinusoid.</li>
        </ul>
        <Callout kind="key" title="Two grids, two sets of orders">The light is split twice. The mirror pitch (about 8 µm) makes widely spaced orders, several degrees apart; the blaze picks one of them, and each one carries a complete copy of the image. The pattern you display (period tens of mirrors) makes finely spaced orders around that copy, a fraction of a degree apart. Spatial filters act on the second set: the lab below shows what each of those orders contributes to the image.</Callout>
      </LessonBlock>

      <LessonBlock title="What each order carries: block orders and watch the image" kind="numerical" id="dmd-filtering">
        <p>Put a lens one focal length after the DMD. In its back focal plane, each diffraction order of the displayed pattern comes to a focus as a separate spot: the lens performs a Fourier transform. A second lens transforms back and forms the image. This is the 4f system. Anything placed in the middle plane (a stop, an iris, a slit) removes some orders and keeps the others, and the image changes in a predictable way. This is Abbe's theory of image formation: an image is built from the diffraction orders that the optics let through.</p>
        <Try id="dmd-filtering" />
        <DmdFourierLab />
        <ul>
          <li><b>Order 0</b> is the average brightness. Blocking it removes the background: the bars vanish, because both bars and gaps end up with the same brightness (the pattern survives only as a phase), and the letter turns into its glowing edges.</li>
          <li><b>The first orders (±1)</b> carry the period of the pattern. With order 0 they rebuild the pattern as a smooth sinusoid; without it, the two beams interfere at twice the frequency.</li>
          <li><b>The higher orders</b> carry the sharp edges. An iris that cuts them off rounds the bars and blurs the letter; the fine bars disappear first. A microscope objective's NA is exactly such an iris, which is why it limits resolution.</li>
          <li>Block <b>+1 without −1</b> to see why orders come in pairs: the image loses its symmetry and the bars shift.</li>
        </ul>
        <AtLevel min="math">
          <p>For coherent light the field at the DMD is t(x, y) (1 for ON, 0 for OFF), the field in the Fourier plane is T(f<sub>x</sub>, f<sub>y</sub>) = ℱ{'{'}t{'}'}, and the image intensity after a mask M is</p>
          <div className="eq-box"><Tex block>{"I(x,y)=\\big|\\mathcal F^{-1}\\{M\\,T\\}\\big|^2,\\qquad \\text{bars of duty }D:\\ \\ |c_0|^2=D^2,\\ \\ |c_m|^2=\\Big(\\frac{\\sin\\pi mD}{\\pi m}\\Big)^2"}</Tex></div>
          <p>For D = ½ that is 25% in order 0, 1/π² ≈ 10.1% in each first order and nothing in the even orders, out of the 50% of the light that the ON mirrors reflect. Keeping only ±1 gives I = 4|c<sub>1</sub>|² cos²(2πx/Λ), fringes of period Λ/2 and peak 4/π² ≈ 41%.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>A binary amplitude hologram (Lee hologram) uses this: it displays a carrier grating whose local shift and duty encode the phase and amplitude of a target field; the +1 order then carries that field, and a stop in the Fourier plane removes order 0 and −1. The price is efficiency: at most about 10% of the light (typically a few percent) ends up in the +1 order. Phase-only spatial light modulators (liquid crystal) avoid most of that loss, but switch at hundreds of hertz, against tens of kilohertz for a DMD.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Summary" id="summary">
        <div className="table-scroll">
          <table className="calc-table">
            <thead><tr><th>Question</th><th>Answer</th><th>Formula</th></tr></thead>
            <tbody>
              <tr><td>Why does light spread behind an opening?</td><td>Huygens wavelets at the edges are no longer canceled by neighbors.</td><td>U(P) = (1/iλ) ∬ U e<sup>ikr</sup>/r K dS</td></tr>
              <tr><td>Near or far field?</td><td>Fresnel number: ≫ 1 shadow with edge fringes; ≪ 1 far-field (Fourier) pattern.</td><td>N<sub>F</sub> = a²/(λL)</td></tr>
              <tr><td>Where are the orders?</td><td>Where neighboring grooves are a whole number of wavelengths apart in path; set by d and λ only.</td><td>d (sin θ<sub>m</sub> − sin θ<sub>i</sub>) = mλ</td></tr>
              <tr><td>Which orders exist?</td><td>Only those with |sin θ<sub>m</sub>| ≤ 1; the rest are evanescent.</td><td>|sin θ<sub>i</sub> + mλ/d| ≤ 1</td></tr>
              <tr><td>How bright is each order?</td><td>Set by the shape of one period (slit, facet, profile).</td><td>η<sub>m</sub> = |c<sub>m</sub>|²</td></tr>
              <tr><td>How do I put light in one order?</td><td>Blaze: tilt facets so their mirror direction lands on that order.</td><td>2d sin θ<sub>B</sub> = mλ<sub>B</sub> (Littrow)</td></tr>
              <tr><td>How finely can it separate colors?</td><td>By the number of coherently lit grooves times the order.</td><td>R = λ/δλ = |m|N</td></tr>
              <tr><td>How much spectrum per order without overlap?</td><td>The free spectral range.</td><td>λ/m</td></tr>
              <tr><td>What does an incoherent source change?</td><td>Source size broadens all orders; bandwidth turns orders m ≠ 0 into spectra.</td><td>w<sub>c</sub> ≈ λ/Δθ, l<sub>c</sub> ≈ λ²/Δλ</td></tr>
              <tr><td>Why does a DMD split a laser beam?</td><td>It is a 2D blazed grating with a fixed blaze; efficiency is high only when α is an integer.</td><td>α = p sin 2β/(√2 λ)</td></tr>
            </tbody>
          </table>
        </div>
        <Callout kind="misconception" title="Common misconceptions about diffraction and gratings">
          <ul>
            <li><b>"Diffraction happens only at sharp edges."</b> Any limitation of a wave (an aperture, a lens rim, a Gaussian beam waist) diffracts. Edges just make it easy to see.</li>
            <li><b>"The groove shape decides where the orders go."</b> Only the period and wavelength decide the directions. The shape decides how bright each order is.</li>
            <li><b>"Higher groove density always means better resolution."</b> Resolving power is |m|N, the number of grooves lit times the order. A coarse echelle in high order outresolves a fine grating in first order.</li>
            <li><b>"Order 0 is useless."</b> It carries no spectral information, but it is a perfect reference: it is the one direction that is the same for every wavelength.</li>
            <li><b>"Incoherent light does not diffract."</b> It diffracts exactly as coherent light does; each component makes its own pattern, and only the sum of intensities is blurred.</li>
            <li><b>"A DMD is just a mirror array, so a laser goes where the mirrors point."</b> With a laser it is a blazed grating: the light leaves in discrete orders, and how much goes where depends on wavelength and angle.</li>
            <li><b>"A grating blazed at 500 nm only works at 500 nm."</b> Efficiency falls off gradually: in scalar theory it is still about 40% at ⅔ and 2 times the blaze wavelength.</li>
          </ul>
        </Callout>
        <p>Related reading in this course: the Airy pattern as the far-field diffraction of a round pupil (<ChapterRef id="imaging" />), why stopping a lens down eventually makes it less sharp (<ChapterRef id="tradeoffs" />), and Abbe’s view of microscope resolution as collecting diffraction orders (chapter 9).</p>
        <MoreAt level="math" what="the Huygens–Fresnel integral, the N-slit formula, efficiencies and the DMD blaze condition" />
      </LessonBlock>

      <AtLevel min="advanced"><References items={[
        REFS.born, REFS.goodman,
        'C. Huygens, Traité de la lumière, Pieter van der Aa, Leiden (1690); A. Fresnel, "Mémoire sur la diffraction de la lumière," Mém. Acad. Sci. Inst. France 5, 339–475 (1826; submitted 1818).',
        'E. Hecht, Optics, 5th ed., Pearson (2017), ch. 10 (diffraction).',
        'C. Palmer and E. Loewen, Diffraction Grating Handbook, 6th ed., Newport Corporation (2005).',
        'E. G. Loewen and E. Popov, Diffraction Gratings and Applications, Marcel Dekker (1997).',
        'D. Dudley, W. M. Duncan and J. Slaughter, "Emerging digital micromirror device (DMD) applications," Proc. SPIE 4985, 14–25 (2003).',
        'Y.-X. Ren, R.-D. Lu and L. Gong, "Tailoring light with a digital micromirror device," Ann. Phys. (Berlin) 527, 447–470 (2015).',
      ]} /></AtLevel>
      <ExploreButton module="imaging" label="See diffraction by a round pupil (the Airy pattern) in the workspace" what="a diffraction-limited lens" preset={(A) => { A.classical.W040 = 0; }} />
    </>
  );
}
