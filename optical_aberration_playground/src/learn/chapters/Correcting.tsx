/**
 * Chapter: Correcting aberrations: the engineer’s toolbox.
 */
import { Fold } from '../walks/Walk';
import { Try } from '../walks/tries';
import { FieldCurvatureWalk } from '../walks/aberrations';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { AchromatLab, BendingLab, CorrectionTable } from '../correction';
import {
  AdaptiveOpticsAnim, AsphereStopLab, BalanceLab, ChapterRef, CollarLab, DiagnoseLab, DistortionFixFig, OptimizerLab, PetzvalLab, Playbook,
  SecondarySpectrumLab, SplitLab, StopShiftLab, SymmetryLab, ToleranceLab, VignetteLab, WienerLab, WorkflowFig,
} from '../correcting';

export default function CorrectingChapter() {
  return (
    <>
      <p>The earlier chapters explain what each aberration is and how it looks. This chapter is about the other half of the job: how an optical engineer removes an aberration, or reduces it until it no longer matters, and in which order to try things. There is no single trick. There is a set of levers, each of which acts strongly on some aberrations and weakly or in the opposite direction on others, and a workflow for using them. Every lab below computes real numbers: third-order (Seidel) sums traced surface by surface, exact ray traces, an actual optimizer and a Monte Carlo tolerance analysis.</p>

      <LessonBlock title="The workflow: diagnose first, then pull a lever" kind="illustrative" id="workflow">
        <WorkflowFig />
        <p>The most common mistake in correcting a lens is to start fixing before knowing what is wrong. The first question is always: <b>which aberration dominates, and where does it come from?</b> The tools are the <T id="ray-fan">ray-intercept curves</T> (<ChapterRef id="ray-fans">that chapter</ChapterRef> shows how to read them), the spot diagram, the wavefront map, and the <T id="seidel">Seidel sums</T> listed surface by surface, which tell you not only how much of each aberration there is but which surface produces it.</p>
        <p>The lab below is such a diagnosis for a simple lens. Each bar is the RMS wavefront error that one aberration contributes at the edge of the field. Change the aperture and the field and watch the ranking change.</p>
        <Try id="workflow" />
        <DiagnoseLab />
        <p>The ranking follows directly from how each Seidel term scales with the aperture D and the field angle θ: spherical aberration ∝ D⁴, coma ∝ D³θ, astigmatism and field curvature ∝ D²θ², distortion ∝ Dθ³ (as a wavefront tilt). A fast, narrow-field lens (a microscope objective, a laser focuser) is a spherical-aberration problem; a slow, wide-field lens (a wide-angle camera lens, a scanner) is an astigmatism, field-curvature and distortion problem.</p>
        <Callout kind="key" title="Almost every lever trades one aberration for another">Bending a lens to remove coma changes its spherical aberration; moving the stop to remove astigmatism changes coma and distortion; adding a negative element to flatten the field adds spherical aberration of its own. Correction is the art of finding a set of changes whose side effects cancel. That is why the diagnosis must look at all aberrations at once, and why designers keep a table of surface contributions open at all times.</Callout>
        <AtLevel min="math">
          <p>With the paraxial marginal ray (height y, slope u) and chief ray (ȳ, ū) traced through the system, each surface of curvature c between indices n and n′ contributes (Welford, ch. 7)</p>
          <div className="eq-box"><Tex block>{"\\begin{aligned}&S_I=-A^{2}y\\,\\Delta\\!\\left(\\tfrac{u}{n}\\right),\\quad S_{II}=-A\\bar A\\,y\\,\\Delta\\!\\left(\\tfrac{u}{n}\\right),\\quad S_{III}=-\\bar A^{2}y\\,\\Delta\\!\\left(\\tfrac{u}{n}\\right),\\\\ &S_{IV}=-H^{2}c\\,\\Delta\\!\\left(\\tfrac{1}{n}\\right),\\quad S_V=\\frac{\\bar A}{A}\\,(S_{III}+S_{IV}),\\quad C_I=A\\,y\\,\\Delta\\!\\left(\\tfrac{\\delta n}{n}\\right),\\quad C_{II}=\\bar A\\,y\\,\\Delta\\!\\left(\\tfrac{\\delta n}{n}\\right)\\end{aligned}"}</Tex></div>
          <p>where A = n(u + yc) and Ā = n(ū + ȳc) are the refraction invariants of the two rays, H = n(uȳ − ūy) is the Lagrange invariant, Δ(·) is the change across the surface and δn = n<sub>F</sub> − n<sub>C</sub>. The wavefront coefficients follow as W₀₄₀ = S<sub>I</sub>/8, W₁₃₁ = S<sub>II</sub>/2, W₂₂₂ = S<sub>III</sub>/2, W₂₂₀ = (S<sub>III</sub> + S<sub>IV</sub>)/4, W₃₁₁ = S<sub>V</sub>/2. The labs of this chapter evaluate exactly these sums (S<sub>V</sub> in an equivalent form that stays finite where A = 0); the tests check them against Welford's closed-form thin-lens results.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The surface-by-surface table is the designer's map: a surface with a large S<sub>I</sub> of one sign that is cancelled by another surface of the opposite sign is a warning of high sensitivity (it will show up again in tolerancing). Aberrations of the pupil imaging (the chief ray's own spherical aberration, coma of the pupil) govern how distortion and field-dependent terms change with the stop and are listed by modern programs alongside the image aberrations (Sasián, ch. 9–10).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 1: bending a lens" kind="exact" id="bending">
        <p><T id="lens-bending">Bending</T> changes the shape of a lens (how its power is shared between its two surfaces) while keeping its focal length. It is the first and cheapest lever: it costs no extra element. For a single lens the spherical aberration is a parabola in the shape factor B and coma is a straight line, so you can choose the shape of least spherical aberration or of zero coma, but you cannot reach zero spherical aberration with spherical surfaces when the object is far away.</p>
        <Try id="bending" />
        <BendingLab />
        <p>The two special shapes lie close together (for N-BK7 and a distant object, B ≈ 0.74 for minimum spherical and B ≈ 0.83 for zero coma), so a well-bent singlet is nearly free of coma too. In a multi-element lens, bending each element is how the designer moves aberration from one place to another without touching the first-order layout.</p>
        <AtLevel min="math">
          <p>For a thin lens of power K, index n, shape factor B = (c₁ + c₂)/(c₁ − c₂) and conjugate factor C = (u + u′)/(u − u′), with the stop at the lens (Welford §7.4):</p>
          <div className="eq-box"><Tex block>{"S_I=\\frac{y^{4}K^{3}}{4}\\Big[\\big(\\tfrac{n}{n-1}\\big)^{2}+\\tfrac{n+2}{n(n-1)^{2}}B^{2}+\\tfrac{4(n+1)}{n(n-1)}BC+\\tfrac{3n+2}{n}C^{2}\\Big],\\qquad S_{II}=-\\frac{y^{2}K^{2}H}{2}\\Big[\\tfrac{n+1}{n(n-1)}B+\\tfrac{2n+1}{n}C\\Big]"}</Tex></div>
          <p>Minimum spherical aberration is at B = −2(n² − 1)C/(n + 2), zero coma at B = −(2n + 1)(n − 1)C/(n + 1). S<sub>III</sub> = H²K and S<sub>IV</sub> = H²K/n do not depend on B at all: bending cannot fix astigmatism or field curvature of a lens at the stop.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 2: splitting the power" kind="exact" id="splitting">
        <p>Spherical aberration grows with the cube of how strongly a surface bends the rays. Two lenses that each do half the bending therefore make much less than half the aberration. This is the oldest trick for fast lenses, and the lab shows the condition that is easy to forget: each element must be shaped for the beam it actually receives.</p>
        <Try id="splitting" />
        <SplitLab />
        <AtLevel min="math">
          <p>For N thin elements in contact, each of power K/N and at the same height y, S<sub>I</sub> = Σ (y⁴(K/N)³/4) σ(B<sub>k</sub>, C<sub>k</sub>) ≈ N · N⁻³ = N⁻² times the singlet value if every σ stays similar. Element k works at conjugate factor C<sub>k</sub> = −(2k + 1) when the object is at infinity, and its best-form σ falls as 8.6 − 1.4C<sup>2</sup> for N-BK7, crossing zero near |C| ≈ 2.5: from the second element on, a meniscus can be bent to zero spherical aberration or beyond. The cost of splitting is more surfaces (reflections, weight, alignment) and more higher-order residuals between the elements.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 3: moving the stop" kind="exact" id="stop">
        <p>The <T id="aperture-stop">aperture stop</T> decides which part of each lens an oblique beam passes through. On axis, every beam fills the lens symmetrically wherever the stop is, so spherical aberration does not change; off axis, a stop in front of the lens makes the oblique beam use the upper part of the lens, a stop behind it the lower part. The field aberrations therefore depend on the <T id="stop-shift">stop position</T>, and in a fully predictable way.</p>
        <Try id="stop" />
        <StopShiftLab />
        <p>Three things to try. Press <b>coma-free stop</b> for any bending: the astigmatism curve has its minimum exactly there. Press <b>Wollaston landscape lens</b> (1812): a meniscus concave toward a front stop, the solution that cheap cameras used for a century. And notice that distortion, zero with the stop at the lens, grows quickly as the stop moves away: a single lens with a front stop has barrel distortion, with a rear stop pincushion.</p>
        <AtLevel min="math">
          <p>Moving the stop changes the chief-ray height at every surface by δȳ = E·y with the same E everywhere (E is the stop-shift parameter). The new sums are (Welford §8.4):</p>
          <div className="eq-box"><Tex block>{"\\begin{aligned}S_I^{*}&=S_I, & S_{II}^{*}&=S_{II}+E\\,S_I, & S_{III}^{*}&=S_{III}+2E\\,S_{II}+E^{2}S_I,\\\\ S_{IV}^{*}&=S_{IV}, & S_V^{*}&=S_V+E(3S_{III}+S_{IV})+3E^{2}S_{II}+E^{3}S_I, & C_{II}^{*}&=C_{II}+E\\,C_I,\\ \\ C_I^{*}=C_I\\end{aligned}"}</Tex></div>
          <p>Coma vanishes at E = −S<sub>II</sub>/S<sub>I</sub>, where the astigmatism takes its minimum S<sub>III</sub> − S<sub>II</sub>²/S<sub>I</sub>. A system already free of spherical aberration and coma (aplanatic) has astigmatism independent of the stop position; a system free of S<sub>I</sub>, S<sub>II</sub> and S<sub>III</sub> has distortion that changes only through E(S<sub>IV</sub>). The tests of this course check these equations against a full recomputation with the stop moved.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Putting the stop at the front focal point makes the chief rays parallel to the axis in image space (image-space telecentricity), wanted for measurement and for sensors with microlenses; the stop-shift equations then fix how much coma, astigmatism and distortion the rest of the system has to absorb. In multi-element designs, the stop is usually placed where the chief-ray heights are balanced on both sides, which is the next lever.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 4: symmetry about the stop" kind="exact" id="symmetry">
        <p>Coma, distortion and lateral color are <b>odd</b> in the field: they change sign when a ray path is turned around. If the part of the lens behind the stop is the mirror image of the part in front, the rear half undoes the front half's odd aberrations. At unit magnification the cancellation is exact; at other conjugates it is partial but still large. This is why so many classic lenses (Rapid Rectilinear, Double Gauss, Dagor, most copy and relay lenses) are nearly symmetric.</p>
        <Try id="symmetry" />
        <SymmetryLab />
        <p>The even aberrations (spherical, astigmatism, field curvature, axial color) are not cancelled by symmetry: each half contributes the same sign and they add. They must be corrected within each half, by bending, glass choice and the other levers.</p>
        <AtLevel min="math">
          <p>At magnification −1 the system turned around about its stop is identical to itself, and the chief and marginal rays satisfy ȳ<sub>rear</sub> = −ȳ<sub>front</sub>, y<sub>rear</sub> = y<sub>front</sub> at mirrored surfaces with mirrored angles. Every contribution that is odd in Ā (S<sub>II</sub> ∝ AĀ, S<sub>V</sub>, C<sub>II</sub> ∝ Ā) appears once with each sign, and the sums vanish; contributions even in Ā (S<sub>I</sub>, S<sub>III</sub>, S<sub>IV</sub>, C<sub>I</sub>) double.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 5: glass choice and achromatization" kind="exact" id="glass">
        <p>Glass bends blue light more than red (dispersion, measured by the Abbe number V; lower V means more dispersion). A single lens therefore has <T id="chromatic-aberration">axial color</T> of about f/V. The cure, since the 1750s, is the <T id="achromat">achromat</T>: a positive lens of low-dispersion crown glass and a weaker negative lens of high-dispersion flint. Their powers do not cancel, but their color errors do.</p>
        <Try id="glass" />
        <AchromatLab />
        <p>An achromat brings two wavelengths together; the others still focus slightly apart, the <b>secondary spectrum</b>. Whether it matters depends on the depth of focus: for an f/10 telescope objective it is invisible, for a fast lens or an f/2 microscope objective it is the limit. Reducing it requires glasses whose dispersion curves have unusual shapes:</p>
        <SecondarySpectrumLab />
        <p>Glass choice also acts on the monochromatic aberrations. A higher index means flatter surfaces for the same power, so less spherical aberration and a smaller Petzval contribution φ/n; an index difference at a cemented interface gives the designer a surface that corrects spherical aberration and coma without changing the color correction. The price of exotic glasses is cost, weight, fragility, thermal sensitivity and sometimes poor chemical resistance.</p>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\phi_1+\\phi_2=\\phi,\\qquad \\frac{\\phi_1}{V_1}+\\frac{\\phi_2}{V_2}=0\\ \\Rightarrow\\ \\phi_1=\\frac{\\phi V_1}{V_1-V_2},\\ \\ \\phi_2=-\\frac{\\phi V_2}{V_1-V_2},\\qquad \\frac{\\Delta f_{\\text{sec}}}{f}\\approx\\frac{P_1-P_2}{V_1-V_2}"}</Tex></div>
          <p>with P = (n<sub>g</sub> − n<sub>F</sub>)/(n<sub>F</sub> − n<sub>C</sub>) the partial dispersion. On the P–V glass map most glasses lie near one “normal line”, so P₁ − P₂ is roughly proportional to V₁ − V₂ and the secondary spectrum of every ordinary pair is about the same (≈ f/2000). Only glasses off the line (fluorophosphates such as N-FK51A, calcium fluoride, short flints) reduce it.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>A thin apochromat with three glasses solves Σφ<sub>i</sub> = φ, Σφ<sub>i</sub>/V<sub>i</sub> = 0 and Σφ<sub>i</sub>P<sub>i</sub>/V<sub>i</sub> = 0; the powers blow up when the three glasses lie nearly on one line of the P–V map, so the third glass must be far from the line formed by the other two. A diffractive surface has V ≈ −3.45 and an anomalous P, which is why hybrid refractive–diffractive achromats are compact; its other orders scatter light.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 6: flattening the field" kind="exact" id="field">
        <p>Even a lens free of all other aberrations images a flat object onto a curved surface, the Petzval surface. Its curvature depends only on the <T id="petzval-sum">Petzval sum</T> Σφ/n: not on bending, not on the stop position, not on the spacing of the lenses. Every positive lens curves the field toward itself; the only ways out are negative power, a different index, or a curved detector.</p>
        <FieldCurvatureWalk />
        <PetzvalLab />
        <ul>
          <li><b>Separated positive and negative elements.</b> A negative lens where the marginal ray is low contributes its full −φ/n to the Petzval sum but little to the power; the Cooke triplet (positive, negative, positive) is the classic layout.</li>
          <li><b>Index choice.</b> High-index positive and low-index negative elements reduce Σφ/n at the same total power.</li>
          <li><b>A <T id="field-flattener">field flattener</T></b>: a negative lens near the image (the Piazzi Smith lens). It hardly changes the focal length or the axial aberrations, but its surfaces are nearly in focus, so dust and scratches on it show in the image.</li>
          <li><b>A curved sensor or film</b>, as in Schmidt cameras, the Kepler space telescope's curved focal plane and research curved CMOS sensors.</li>
          <li><b>Balancing with astigmatism.</b> Leaving some Petzval curvature and some astigmatism of the opposite sign makes the medial surface flat, at the price of a little astigmatic blur at the edge.</li>
        </ul>
        <AtLevel min="math">
          <p>For thin lenses in air the Petzval surface has radius R<sub>P</sub> = −1/Σ(φ<sub>i</sub>/n<sub>i</sub>) (the sign says it curves toward the lens for positive Σ). With astigmatism, the focus shifts at image height h are</p>
          <div className="eq-box"><Tex block>{"\\Delta z_P=\\tfrac{h^{2}}{2}\\kappa_P,\\quad \\Delta z_S=\\tfrac{h^{2}}{2}(\\kappa_P+\\kappa_a),\\quad \\Delta z_T=\\tfrac{h^{2}}{2}(\\kappa_P+3\\kappa_a),\\qquad \\kappa_P=\\frac{S_{IV}}{H^{2}}=\\sum\\frac{\\phi_i}{n_i},\\ \\ \\kappa_a=\\frac{S_{III}}{H^{2}}"}</Tex></div>
          <p>so the tangential surface is always three times as far from the Petzval surface as the sagittal one (the “3:1 rule”). The medial surface (κ<sub>P</sub> + 2κ<sub>a</sub>) is flat when κ<sub>P</sub> = −2κ<sub>a</sub>.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 7: aspheres and freeforms" kind="exact" id="aspheres">
        <p>An <T id="asphere">aspheric surface</T> adds shape beyond the sphere, mostly a ρ⁴ term and higher. At or near the stop it is a pure spherical-aberration corrector: one molded asphere replaces two or three spherical elements in a laser collimator or a phone camera. Away from the stop, the same departure also acts on the field aberrations, through exactly the stop-shift equations of lever 3:</p>
        <Try id="aspheres" />
        <AsphereStopLab />
        <p>The lens-types chapter (<ChapterRef id="lenses" />) shows the conic family, an exact asphere ray trace with a best-conic search, and how aspheres are made and measured. <T id="freeform-optic">Freeform</T> surfaces drop rotational symmetry altogether; they correct the asymmetric aberrations of tilted and folded systems (head-up displays, AR glasses, compact spectrometers, off-axis telescopes) that no symmetric surface can reach. Both cost more to make and to test, and they are sensitive to centering and to the clocking of the part.</p>
        <AtLevel min="math">
          <p>A departure Δz = A₄r⁴ on a surface between indices n and n′ adds a wavefront error of about (n′ − n)A₄r⁴ for a ray crossing at height r = yρ, so |ΔW₀₄₀| ≈ |n′ − n| |A₄| y⁴ for the marginal ray height y there, and ΔS<sub>II</sub> = EΔS<sub>I</sub>, ΔS<sub>III</sub> = E²ΔS<sub>I</sub>, ΔS<sub>V</sub> = E³ΔS<sub>I</sub>, ΔS<sub>IV</sub> = 0 with E = ȳ/y at that surface.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 8: balancing orders against each other" kind="exact" id="balancing">
        <p>Perfect correction is never available: when the third-order sums are zero, fifth-order and higher terms remain. The designer's answer is <b>balancing</b>: deliberately leave a small amount of a lower-order aberration whose shape opposes the higher-order residual, and choose the focus so that the total wavefront is as flat as possible in the RMS sense. This is exactly what the <T id="zernike">Zernike polynomials</T> describe: each Zernike term is a power of ρ balanced by all lower powers to have the smallest RMS.</p>
        <Try id="balancing" />
        <BalanceLab />
        <p>The quality measure behind “as flat as possible” is the <T id="rms-wavefront-error">RMS wavefront error</T>, which sets the <T id="strehl">Strehl ratio</T>: S ≈ exp[−(2πσ)²] (Maréchal), so σ ≤ λ/14 ≈ 0.07 λ means S ≥ 0.8, the usual definition of diffraction-limited.</p>
        <AtLevel min="math">
          <p>Over the unit disk ⟨ρ<sup>2k</sup>⟩ = 1/(k + 1), so for W = W₀₂₀ρ² + W₀₄₀ρ⁴ + W₀₆₀ρ⁶ the variance is a quadratic form in the coefficients. Its minima give the balanced shapes:</p>
          <div className="eq-box"><Tex block>{"\\sigma(\\rho^{4})=\\tfrac{2}{3\\sqrt5}=0.298,\\qquad \\sigma(\\rho^{4}-\\rho^{2})=\\tfrac{1}{6\\sqrt5}=0.0745,\\qquad \\rho^{6}-1.5\\rho^{4}+0.6\\rho^{2}=\\tfrac{1}{20}\\,(20\\rho^{6}-30\\rho^{4}+12\\rho^{2}-1)+\\tfrac{1}{20}"}</Tex></div>
          <p>The last bracket is the radial part of Z₆⁰. In terms of rays: the longitudinal aberration of a lens balanced this way is zero for the marginal ray and largest near the 0.707 zone, which is what a typical design's ray-intercept curve looks like.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Lever 9: vignetting on purpose" kind="exact" id="vignetting">
        <Try id="vignetting" />
        <VignetteLab />
      </LessonBlock>

      <LessonBlock title="A playbook, aberration by aberration" kind="illustrative" id="playbook">
        <p>The same information sorted the other way round: for each aberration, what causes it, how to recognize it, which levers act on it and what the fix costs. Click a card.</p>
        <Playbook />
        <Fold title="Overview table: which tool acts on which aberration"><CorrectionTable /></Fold>
        <Callout kind="caution" title="Stopping down is a fix with a price">Closing the aperture reduces every aberration, spherical aberration fastest (∝ D⁴), and is the first thing a photographer tries. It also costs light (∝ D²) and widens the diffraction blur (∝ 1/D), so beyond some f-number the image gets worse again. Finding that optimum is the subject of <ChapterRef id="tradeoffs" />.</Callout>
      </LessonBlock>

      <LessonBlock title="Computer optimization" kind="numerical" id="optimization">
        <p>Real lenses have tens of variables (curvatures, thicknesses, air spaces, glasses, aspheric coefficients) and hundreds of things to control. Since the late 1950s this has been done by computer. The designer writes a <T id="merit-function">merit function</T>: a sum of weighted squared errors (“operands”) such as the RMS spot size or wavefront error at several fields and wavelengths, plus constraints that keep the focal length, the distortion, the lens thicknesses and the overall length where they must be. The optimizer then changes the variables to make the merit function as small as possible.</p>
        <Try id="optimization" />
        <OptimizerLab />
        <ul>
          <li><b>Damped least squares</b> (DLS, the Levenberg–Marquardt method) linearizes the operands around the current design and takes a step that would zero them, shortened by a damping factor so that the linearization stays valid. It converges fast but only to the bottom of the valley it starts in: a <b>local minimum</b>.</li>
          <li><b>Global search</b> (multi-start, simulated annealing, genetic algorithms, saddle-point construction, “global synthesis” and “hammer” modes of commercial programs) explores other valleys. The lab's 25-start search finds both classic landscape lenses.</li>
          <li><b>The starting point</b> still matters most: experienced designers start from a known form (a patent, a Cooke triplet, a Double Gauss) with the right first-order layout, because no optimizer invents a good topology from a flat plate.</li>
          <li><b>Weights are design decisions</b>: the optimum depends on how much field curvature you will accept for less coma. Changing a weight moves the solution.</li>
        </ul>
        <AtLevel min="math">
          <p>With operands f<sub>i</sub>(x), targets t<sub>i</sub> and weights w<sub>i</sub>, the merit function and the damped least-squares step are</p>
          <div className="eq-box"><Tex block>{"\\Phi(\\mathbf x)=\\sum_i w_i^{2}\\,\\big(f_i(\\mathbf x)-t_i\\big)^{2}=\\lVert\\mathbf r\\rVert^{2},\\qquad \\big(J^{\\mathsf T}J+\\lambda\\,\\mathrm{diag}(J^{\\mathsf T}J)\\big)\\,\\Delta\\mathbf x=-J^{\\mathsf T}\\mathbf r,\\qquad J_{ij}=\\frac{\\partial r_i}{\\partial x_j}"}</Tex></div>
          <p>λ → 0 is the Gauss–Newton step, large λ a short gradient-descent step; the lab lowers λ after each successful step and raises it after a failed one. Constraints enter either as heavily weighted operands or exactly through Lagrange multipliers.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Commercial merit functions are built from real-ray data (transverse ray errors at a pupil grid, or OPD), not from Seidel sums; Seidel and fifth-order sums are used early, to steer a design into the right region, because they are cheap and show where each aberration comes from. Optimizing directly for MTF or for as-built performance (including tolerance sensitivity in the merit function) gives designs that are easier to manufacture at a slightly worse nominal value.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Tolerancing and compensators" kind="numerical" id="tolerancing">
        <p>Every lens is made with errors: radii a fraction of a percent off, thicknesses and air gaps off by tens of micrometers, an index that differs from the catalog in the third decimal, elements decentered or tilted in their mounts. <T id="tolerancing">Tolerancing</T> predicts how much these errors cost, decides how tight each must be, and chooses which adjustments (<T id="compensator">compensators</T>) the assembly will have: usually the focus, sometimes one air space, an element that can be centered while watching the image, or a tilt.</p>
        <Try id="tolerancing" />
        <ToleranceLab />
        <ol>
          <li><b>Sensitivity analysis</b>: perturb one parameter at a time and record the change in performance, with the compensators re-optimized.</li>
          <li><b>Budget</b>: assign tolerances so that the errors add up (in root-sum-square) to what the specification allows, loosening cheap tolerances and tightening only the sensitive ones.</li>
          <li><b>Monte Carlo</b>: build thousands of virtual lenses with random errors from realistic distributions and count how many pass: the predicted yield.</li>
          <li><b>Desensitize</b>: if the yield is poor, go back to the design and choose a solution in which no single surface carries a large aberration that another surface must cancel.</li>
        </ol>
        <AtLevel min="math">
          <p>To first order, independent errors add in quadrature: with sensitivities ∂σ²/∂p<sub>i</sub> evaluated after re-optimizing the compensators,</p>
          <div className="eq-box"><Tex block>{"\\sigma_{\\text{built}}^{2}\\approx\\sigma_{\\text{design}}^{2}+\\sum_i\\Big(\\frac{\\partial\\sigma}{\\partial p_i}\\Big)^{2}\\Delta p_i^{2},\\qquad \\text{yield}=P\\big(S(\\mathbf p)\\geq S_{\\min}\\big)"}</Tex></div>
          <p>The lab uses a third-order model of the two-element lens: radii, thicknesses, gap and index enter through the full paraxial Seidel calculation; an element decenter δ makes each of its surfaces see the axial beam off its own axis, δĀ = −ncδ, which adds on-axis coma ΔS<sub>II</sub> = −A δĀ y Δ(u/n). The field-averaged Strehl uses the closed-form RMS of balanced Seidel terms and Maréchal's formula. Each tolerance is a ±2σ limit of a normal distribution.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Correcting while you look: adaptive optics" kind="illustrative" id="after">
        <p>Some aberrations are not known when the lens is designed: they come from the atmosphere, from the sample, from a coverslip of the wrong thickness, or from the lens's own manufacturing errors. They are corrected while the system is in use.</p>
        <Try id="after" />
        <AdaptiveOpticsAnim />
      </LessonBlock>

      <LessonBlock title="Correction collars on microscope objectives" kind="exact" id="collars">
        <p>A strong objective is designed for one thickness of cover glass. If the glass is thicker or thinner, spherical aberration appears. A ring on the objective moves a lens group to cancel it. Change the glass, then turn the collar until the spot is sharp again.</p>
        <Try id="collars" />
        <CollarLab />
      </LessonBlock>

      <LessonBlock title="Correcting in software: what works and what cannot" kind="numerical" id="digital">
        <p>Aberrations that only misplace light, distortion and lateral color, are corrected well in software: every phone and most cameras store a distortion and lateral-color profile of their lens and remap the image after capture. This is why some modern lenses are designed with deliberate distortion: the optical designer spends the degrees of freedom on sharpness and lets the software straighten the lines.</p>
        <Try id="digital" />
        <DistortionFixFig />
        <p>Aberrations that blur, spherical, coma, astigmatism, defocus, are a different matter. Software can sharpen a known, moderate blur by deconvolution, but it cannot recover spatial frequencies the lens did not transmit:</p>
        <WienerLab />
        <Callout kind="key" title="What software can and cannot fix">Software can undo anything that moves light without losing it (distortion, lateral color, a known vignetting). It can partly undo blur whose <T id="mtf">MTF</T> stays well above the noise. It cannot undo blur where the MTF is zero or below the noise, and it cannot undo axial color, because each color channel is itself blurred by the others' wavelengths. Optical correction comes first; software is the last mile.</Callout>
        <AtLevel min="math">
          <p>A deformable mirror with surface displacement d(x, y) changes the reflected wavefront by 2d, so it corrects W with d = −W/2 (in reflection at normal incidence). The Wiener filter G = H*/(|H|² + 1/SNR²) gives the restored transfer |H|²/(|H|² + 1/SNR²), which is ≈ 1 where |H| ≫ 1/SNR and → 0 where |H| → 0. A plane plate of thickness t in a beam of slope u adds W₀₄₀ = t(n² − 1)u⁴/(8n³) in third order; the collar lab uses the exact OPD t(n cos θ<sub>g</sub> − cos θ).</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Misconceptions and summary" kind="illustrative" id="summary">
        <Callout kind="misconception" title="Common misconceptions about correcting aberrations">
          <ul>
            <li><b>“Each aberration has its own knob.”</b> Almost every lever acts on several aberrations; correction means choosing changes whose side effects cancel.</li>
            <li><b>“Bending can fix everything in a single lens.”</b> Bending acts on spherical and coma only; astigmatism and field curvature of a lens at the stop do not depend on its shape, and spherical aberration of a positive spherical singlet never reaches zero for a distant object.</li>
            <li><b>“Moving the stop changes the spherical aberration.”</b> It does not: the axial beam is unchanged. It changes coma, astigmatism, distortion and lateral color.</li>
            <li><b>“An achromat has no chromatic aberration.”</b> It brings two wavelengths together; the secondary spectrum remains, and lateral color is a separate problem.</li>
            <li><b>“The Petzval sum can be fixed by bending or by the stop.”</b> It depends only on Σφ/n: it needs negative power, another index or a curved detector.</li>
            <li><b>“Zero third-order aberrations means a perfect lens.”</b> Fifth- and higher-order terms remain; good designs balance them against deliberate third-order residuals and the focus.</li>
            <li><b>“The optimizer finds the best design.”</b> It finds the bottom of the nearest valley of the merit function you wrote. The starting form and the weights decide which.</li>
            <li><b>“A design that meets the specification is finished.”</b> Not until it is toleranced: a design whose surfaces cancel each other's large aberrations can lose most of its performance to a few micrometers of decenter.</li>
            <li><b>“Software can fix any blur.”</b> It cannot restore frequencies at MTF zeros or below the noise; it is excellent for distortion and lateral color.</li>
          </ul>
        </Callout>
        <div className="table-scroll">
          <table className="calc-table cx-table">
            <thead><tr><th>Lever</th><th>Acts on</th><th>Leaves alone</th><th>Typical cost</th></tr></thead>
            <tbody>
              <tr><td>Bending</td><td>spherical, coma</td><td>astigmatism, Petzval (at the stop), color</td><td>none (free)</td></tr>
              <tr><td>Splitting power</td><td>spherical (≈ 1/N²), higher orders</td><td>Petzval</td><td>more elements</td></tr>
              <tr><td>Stop position</td><td>coma, astigmatism, distortion, lateral color</td><td>spherical, Petzval, axial color</td><td>size of the elements, vignetting</td></tr>
              <tr><td>Symmetry about the stop</td><td>coma, distortion, lateral color (cancel)</td><td>even aberrations (they add)</td><td>layout fixed; exact only at 1:1</td></tr>
              <tr><td>Glass choice, achromats</td><td>axial and lateral color, spherical, Petzval</td><td>—</td><td>special glasses: cost, fragility</td></tr>
              <tr><td>Negative elements, field flattener</td><td>Petzval (field curvature)</td><td>—</td><td>stronger surfaces, dust in focus</td></tr>
              <tr><td>Aspheres, freeforms</td><td>spherical (at the stop), field terms (away from it)</td><td>Petzval, color</td><td>manufacturing and testing</td></tr>
              <tr><td>Balancing orders, best focus</td><td>RMS of the residual</td><td>—</td><td>none; needs a quality metric</td></tr>
              <tr><td>Vignetting, stopping down</td><td>all off-axis blur; spherical</td><td>distortion</td><td>light, diffraction</td></tr>
              <tr><td>Optimization</td><td>everything in the merit function</td><td>what you forgot to include</td><td>finds local minima</td></tr>
              <tr><td>Compensators, AO, collars</td><td>build errors, sample-induced errors</td><td>—</td><td>mechanics, sensing, speed</td></tr>
              <tr><td>Software</td><td>distortion, lateral color, mild blur</td><td>MTF zeros, axial color</td><td>resampling, noise amplification</td></tr>
            </tbody>
          </table>
        </div>
        <MoreAt level="math" what="the surface Seidel sums, stop-shift equations, Petzval and achromat conditions, and the DLS step" />
      </LessonBlock>

      <AtLevel min="advanced"><References items={[
        REFS.welford, REFS.kingslake, REFS.smith,
        'R. E. Fischer, B. Tadic-Galeb and P. R. Yoder, Optical System Design, 2nd ed., McGraw-Hill (2008), ch. 5–7, 17 (lens design, optimization, tolerancing).',
        'R. R. Shannon, The Art and Science of Optical Design, Cambridge University Press (1997).',
        REFS.sasian, REFS.wyant, REFS.marechal,
        'M. J. Kidger, Fundamental Optical Design, SPIE Press (2001), ch. 5–7, 9 (stop shift, symmetry, Petzval sum).',
        'K. Levenberg, "A method for the solution of certain non-linear problems in least squares," Q. Appl. Math. 2, 164–168 (1944); D. W. Marquardt, J. Soc. Ind. Appl. Math. 11, 431–441 (1963); G. H. Spencer, "A flexible automatic lens correction procedure," Appl. Opt. 2, 1257–1264 (1963).',
        REFS.ao, REFS.decon,
      ]} /></AtLevel>
      <ExploreButton module="seidel" label="Balance spherical aberration with focus in the workspace" preset={(A, B) => { A.classical.W040 = A.wavelength; B.classical.W040 = B.wavelength; B.classical.W020 = -B.wavelength; }} />
    </>
  );
}
