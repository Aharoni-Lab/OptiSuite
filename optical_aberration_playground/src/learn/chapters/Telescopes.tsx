/**
 * Chapter: Telescopes: from the ground to space. Four parts, twelve steps:
 *   1. How a telescope forms an image: light collection, lenses versus mirrors, inside a typical
 *      telescope, and telescope designs as Seidel bookkeeping.
 *   2. What limits the image: the pupil and diffraction spikes, the atmosphere, seeing versus
 *      diffraction, and the wavefront error budget.
 *   3. Space telescopes: Hubble's spherical aberration, JWST's segment phasing, Roman's wide field,
 *      and coronagraphs with deformable mirrors.
 *   4. Summary and check-yourself questions.
 */
import { chNum } from '.';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { ScopeAnatomyLab } from '../space/scopeAnatomy';
import { PlosslFig } from '../space/spaceFigures';
import { LightBucketLab, RefractorReflectorLab, TwinkleLab } from '../space/groundLabs';
import { CoronagraphLab, DesignsLab, HubbleLab, PhasingLab, RomanFieldLab, SeeingCalc, StrehlBudget } from '../space/labs';
import { SpikeCompareLab, SpikeRuleLab } from '../space/spikes';
import { BuildsOn, CheckYourself, PartHead, TryThis } from '../space/guide';

const Step = ({ n, children }: { n: number; children: string }) => <><span className="tp-step">{n}</span>{children}</>;

export default function TelescopesChapter() {
  return (
    <>
      {/* ================================================================ roadmap */}
      <LessonBlock title="How this chapter works" kind="illustrative" id="start">
        <p>Telescopes are where the ideas of this course meet the sky. A telescope has one job: send the light of each star to one point. Every <T id="aberration">aberration</T> you have met so far spoils that in its own way, and the history of telescopes is largely the history of fighting them. The chapter goes in four parts, twelve steps, each answering one question:</p>
        <ol className="journey">
          <li><b>How a telescope forms an image</b> (steps 1–4): what the lenses and mirrors do, what you adjust, and how designers cancel aberrations with mirrors.</li>
          <li><b>What limits the image</b> (steps 5–8): diffraction, the shape of the pupil, the atmosphere, and how much wavefront error is allowed.</li>
          <li><b>Space telescopes: aberrations at work</b> (steps 9–12): Hubble, James Webb and Roman, where the telescope’s own aberrations are all that is left.</li>
          <li><b>Summary and check yourself</b>: every idea mapped back to its chapter, and eleven questions with answers.</li>
        </ol>
        <p>Every demo has a <b>Try this</b> box above it: follow the numbered steps in order, then read <i>What to notice</i>. Words with a dotted underline open the glossary, with a figure. Helpful background, linked again where it is used: wavefronts (<ChapterRef id="wavefronts">Ch. {chNum('wavefronts')}</ChapterRef>), diffraction and λ/D (<ChapterRef id="diffraction">Ch. {chNum('diffraction')}</ChapterRef>), the Seidel aberrations (<ChapterRef id="seidel">Ch. {chNum('seidel')}</ChapterRef>) and the Strehl ratio (<ChapterRef id="imaging">Ch. {chNum('imaging')}</ChapterRef>).</p>
      </LessonBlock>

      {/* ================================================================ part 1 */}
      <PartHead n={1} title="How a telescope forms an image" question="What does each piece of glass and metal do, and what do you adjust?" />

      <LessonBlock title={<Step n={1}>What a telescope does: collect light and show detail</Step>} kind="illustrative" id="ground">
        <BuildsOn items={[['wavefronts', 'flat wavefronts from a distant point'], ['diffraction', 'the diffraction limit λ/D']]} />
        <p>A star is so far away that its light arrives as flat wavefronts: a steady rain of photons, the same number per square meter everywhere. Your eye catches that rain through a pupil about 7 mm wide. A telescope is a much bigger opening that catches more of the rain and brings it all to one focus.</p>
        <TryThis
          steps={[
            <>Click <b>your eye</b>, then <b>Hubble</b>, and watch how many gold photons the mirror catches and sends to the focus.</>,
            <>Drag the <b>diameter</b> slider and watch the first row of the table: doubling the diameter collects four times the light, because what counts is the area.</>,
            <>Watch the last row: the finest detail shrinks as 1/D. Then read the note under the table to see what happens from the ground above about 15 cm.</>,
          ]}
          notice={<>A telescope has two jobs, collecting light and showing detail, and both improve with the diameter D of the main lens or mirror (the aperture). Nothing else in the telescope adds light.</>}
        />
        <LightBucketLab />
        <p>So bigger is better twice over: more light, and in principle finer detail. That is why telescopes keep growing, from Galileo’s 2 cm lens in 1609–1610 to the 39 m Extremely Large Telescope under construction in Chile.</p>
      </LessonBlock>

      <LessonBlock title={<Step n={2}>Lenses or mirrors?</Step>} kind="illustrative" id="lenses-mirrors">
        <BuildsOn items={[['lenses', 'lens types and chromatic aberration'], ['correcting', 'correcting aberrations']]} />
        <p>The first telescopes focused light with a lens (a <b>refractor</b>). Almost every research telescope today uses a curved mirror instead (a <b><T id="reflecting-telescope">reflector</T></b>). The reason is an aberration.</p>
        <TryThis
          steps={[
            <>With <b>Refractor</b> selected, follow the moving pulses: the blue ones meet on the axis before the red ones. There are two foci.</>,
            <>Switch to <b>Reflector</b>: blue and red now meet at the same point behind the primary mirror.</>,
            <>Read the note below the drawing for the practical reasons large telescopes are reflectors.</>,
          ]}
          notice={<>Glass bends blue light more than red, so a lens has <T id="chromatic-aberration">chromatic aberration</T>; a mirror reflects every color the same way. Mirrors also only need one accurate surface and can be held from behind.</>}
        />
        <RefractorReflectorLab />
        <p>Today’s largest ground telescopes are all reflectors. Most sit on high, dry mountains, above a large part of the air and its water vapor:</p>
        <table className="calc-table">
          <thead><tr><th>Telescope</th><th>Mirror</th><th>Where</th><th>Note</th></tr></thead>
          <tbody>
            <tr><td>Keck I and II</td><td>10 m, 36 segments each</td><td>Mauna Kea, Hawaii (4,145 m)</td><td>pioneered the segmented mirror that JWST later used</td></tr>
            <tr><td>Very Large Telescope</td><td>four × 8.2 m</td><td>Paranal, Chile</td><td>one-piece mirrors only 18 cm thick, shaped by actuators behind them</td></tr>
            <tr><td>Gran Telescopio Canarias</td><td>10.4 m, 36 segments</td><td>La Palma, Spain</td><td>the largest single optical telescope today</td></tr>
            <tr><td>Rubin Observatory</td><td>8.4 m</td><td>Cerro Pachón, Chile</td><td>a very wide field, to image the whole southern sky every few nights</td></tr>
            <tr><td>Extremely Large Telescope</td><td>39 m, 798 segments</td><td>Cerro Armazones, Chile</td><td>under construction, with adaptive optics built into the telescope</td></tr>
          </tbody>
        </table>
      </LessonBlock>

      <LessonBlock title={<Step n={3}>Inside a typical telescope: the optics and the knobs</Step>} kind="illustrative" id="anatomy">
        <BuildsOn items={[['apertures', 'magnification and the exit pupil'], ['lenses', 'why lenses have several elements']]} />
        <p>Here are the four kinds of telescope you are most likely to meet at a star party or in a shop, cut open. Every lens and mirror in the light path is drawn, the light of a star is traced in gold, and the numbered parts are the ones you touch.</p>
        <TryThis
          steps={[
            <>With <b>Newtonian reflector</b> selected, find the numbered parts on the drawing and read what each does in the list under the demo.</>,
            <>The image starts out of focus. Drag the <b>focus knob</b> slider toward 0 until the Moon in the round window is sharp (or press <b>find focus</b>).</>,
            <>Change the <b>eyepiece</b> from 25 mm to 10 mm: the magnification rises, the Moon grows past the edge and the field of view shrinks. The telescope itself did not change.</>,
            <>Switch the window to <b>star field</b> and compare the designs: purple halos in the <b>achromatic refractor</b>, comet-shaped stars at the edge of the <b>Newtonian</b>, clean stars in the <b>apochromatic refractor</b>.</>,
          ]}
          notice={<>The front optics form a small real image; the <T id="eyepiece">eyepiece</T> is only a magnifier for looking at it. The flaws you saw in the star field are aberrations you already know: color (chromatic aberration) and <T id="coma">coma</T>. Step 4 shows how designers remove them.</>}
        />
        <ScopeAnatomyLab />
        <p>Why so many lens elements? Each extra element, and each extra kind of glass, gives the designer one more knob to cancel an aberration (<ChapterRef id="correcting" />). Two glasses make an achromat, three an apochromat; an eyepiece needs four lenses or more because it has to stay sharp over a wide apparent field of 50–80°, where coma, astigmatism and distortion grow quickly. Mirrors avoid color problems altogether, which is why the reflectors carry their few lenses only in the eyepiece and in an optional corrector.</p>
        <p>The eyepieces in the demo are <T id="plossl">Plössls</T>, the most common kind. Here is one cut open: the field stop at its front sits where the telescope forms its image, and the two doublets turn each point of that image into a parallel beam for your eye.</p>
        <PlosslFig />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"M=\\frac{f_{\\text{telescope}}}{f_{\\text{eyepiece}}},\\qquad \\text{exit pupil}=\\frac{D}{M},\\qquad \\text{true field}\\approx\\frac{\\text{apparent field}}{M},\\qquad M_{\\text{useful}}\\lesssim 2\\,D_{\\text{mm}}"}</Tex></div>
          <p>The useful limit comes from diffraction: the eye resolves about 1′ (60″), the telescope about 120″/D<sub>mm</sub>, so a magnification of about 0.5–2 D<sub>mm</sub> shows all the detail the aperture has. On most nights the air limits a ground telescope to about 200–300× whatever its size (step 6).</p>
        </AtLevel>
        <Callout kind="misconception" title="Magnification is not what makes a telescope good">Boxes that advertise “600×” on a 60 mm telescope are selling empty magnification: past about 2× the aperture in millimeters, the image only gets bigger, dimmer and blurrier. Aperture sets how much light and detail you get; the eyepiece just chooses how large to show it.</Callout>
      </LessonBlock>

      <LessonBlock title={<Step n={4}>Telescope designs: canceling aberrations with mirrors</Step>} kind="illustrative" id="designs">
        <BuildsOn items={[['seidel', 'the Seidel aberrations and their field dependence'], ['ray-fans', 'spot diagrams']]} />
        <p>A single parabolic mirror, as in the Newtonian of step 3, is perfect for a star on the axis but shows coma off axis. Designers fix this by adding mirrors. Each curved mirror brings two numbers, its curvature and its <T id="conic-constant">conic constant</T>, and each number can cancel one Seidel term (<ChapterRef id="seidel" />). The demo shows spot diagrams, where each dot is one ray, at three places in the field.</p>
        <TryThis
          steps={[
            <>Select <b>Classical Cassegrain</b>. The center spot fits inside the dashed circle (the diffraction disk), but toward the edge the spot grows a comet tail: coma, which grows in proportion to the field H.</>,
            <>Select <b>Ritchey–Chrétien</b>: the comet tails are gone, but the edge spot is still smeared. That is astigmatism and field curvature, which grow as H².</>,
            <>Select <b>Three-mirror anastigmat</b>: all three spots now fit inside the circle.</>,
            <>Read the table below the spots: each design adds a ✓ in the next row down.</>,
          ]}
          notice={<>The aberrations here are the same Seidel terms as in the earlier chapters, sorted by how fast they grow across the field: spherical H⁰, coma H¹, astigmatism and field curvature H². More mirrors give enough freedom to cancel more rows.</>}
        />
        <DesignsLab />
        <p>Hubble and most large ground telescopes are <T id="ritchey-chretien">Ritchey–Chrétien</T>s: two hyperbolic mirrors, free of spherical aberration and coma, with astigmatism and field curvature limiting how wide a field stays sharp. JWST and Roman are <T id="three-mirror-anastigmat">three-mirror anastigmats</T>: the third mirror cancels astigmatism and flattens the field. For Roman this is the reason the design was chosen: a field of about 0.28 square degrees, sharp everywhere. Research telescopes have no eyepiece; their few lenses sit inside the instruments as field correctors. The Rubin Observatory’s camera, for example, has three corrector lenses, the largest about 1.5 m across, in front of a 3.2-gigapixel sensor.</p>
        <AtLevel min="advanced">
          <p>An anastigmat needs the Petzval sum Σ(1/R<sub>i</sub>), with alternating signs for mirrors, to vanish for a flat field, and the spherical, coma and astigmatism sums to vanish for sharpness. Korsch (1972) gave closed-form solutions for three mirrors. Many TMAs, JWST’s included, use an off-axis part of the field so that the fold mirrors and the tertiary do not block the light, which is why the instruments’ fields sit beside, not on, the optical axis.</p>
        </AtLevel>
      </LessonBlock>

      {/* ================================================================ part 2 */}
      <PartHead n={2} title="What limits the image" question="Even with a perfect design, how sharp can a star image be, and what blurs it?" />

      <LessonBlock title={<Step n={5}>Even a perfect telescope: the pupil and diffraction spikes</Step>} kind="numerical" id="spikes">
        <BuildsOn items={[['imaging', 'the PSF as the Fourier transform of the pupil'], ['apertures', 'obscured pupils']]} />
        <p>Start from a telescope with no aberrations at all. Its star image is still not a point: it is the diffraction pattern of the pupil, the squared Fourier transform of the opening the light passes through (<ChapterRef id="imaging" />). The mirror’s outline, the central obscuration of the secondary and the struts that hold it all leave their mark. Stars in pictures from the James Webb Space Telescope (JWST, or Webb) have eight spikes, Hubble’s have four, and Roman’s have twelve.</p>
        <p>Spikes come from straight edges. A strut is a long, thin obstacle, and like a narrow slit it spreads light widely across its thin direction and hardly at all along its length (<ChapterRef id="diffraction" />). So <b>every straight edge makes a line of light perpendicular to itself, on both sides of the star</b>. Try it with one strut first.</p>
        <TryThis
          steps={[
            <>Set the number of struts to <b>0</b>: the star is a bright core with faint rings and no spikes.</>,
            <>Set it to <b>1</b> and drag <b>Turn the struts</b>. The spikes turn with the strut and always stay at a right angle to it.</>,
            <>Set it to <b>2</b>. The second strut is parallel to the first, so its light lands on the same line: still 2 spikes.</>,
            <>Compare <b>3</b> with <b>4</b>. Three struts give 6 spikes, but four give only 4.</>,
          ]}
          notice={<>Count directions, not struts. The number of spikes is twice the number of <i>different</i> directions among the straight edges.</>}
        />
        <SpikeRuleLab />
        <h4>Hubble, Webb and Roman: three mirrors, three sparkles</h4>
        <p>The same rule explains why you can tell which telescope took a picture from its stars alone. Each strut and mirror edge below has the color of the spike it makes.</p>
        <TryThis
          steps={[
            <><b>Hubble:</b> press <b>top + bottom struts</b>. Two struts light up, but only one horizontal line.</>,
            <><b>Webb:</b> press <b>flat hexagon edges</b>. This vertical spike comes from the mirror segments alone. Then press <b>lower-left strut + edges</b>: here a strut and the hexagon edges are parallel and share a line.</>,
            <><b>Webb:</b> press <b>vertical strut</b>. It is parallel to no hexagon edge, so it makes the two faint extra spikes.</>,
            <><b>Roman:</b> press the two struts of the <b>top V</b> one after the other. They are not quite parallel, so each has its own line.</>,
          ]}
          notice={<>Spikes are not aberrations. They appear in a perfect telescope and are set only by the shape of the pupil. Everything later in this chapter is about what is added on top of this perfect pattern.</>}
        />
        <SpikeCompareLab />
      </LessonBlock>

      <LessonBlock title={<Step n={6}>The atmosphere: why stars twinkle</Step>} kind="numerical" id="twinkle">
        <BuildsOn items={[['wavefronts', 'wavefront error'], ['microscopy-methods', 'adaptive optics']]} />
        <p>Between the star and every ground telescope lies the whole atmosphere. Air at different temperatures has a slightly different <T id="refractive-index">refractive index</T>, and the wind keeps carrying warm and cold patches across the telescope. Each patch delays the light a little differently, so the flat wavefront arrives wrinkled, and the wrinkles change every few milliseconds. This is <T id="seeing">atmospheric seeing</T>. The wavefront stays roughly flat only over a patch about r₀ ≈ 10–20 cm wide in visible light, whatever the size of the mirror.</p>
        <TryThis
          steps={[
            <>Leave <b>Ground telescope</b> selected. Watch the middle panel: the star breaks into speckles that jump around. Wait about ten seconds while the right panel adds up the snapshots into a long exposure.</>,
            <>Drag the <b>turbulence</b> slider: at 1 (a small telescope, or a very steady night) the star is almost perfect; at 12 it becomes a wide blob.</>,
            <>Select <b>Ground + adaptive optics</b>: a sharp core comes back, with a halo around it.</>,
            <>Select <b>Space telescope</b>. Compare the <i>peak % of perfect</i> under the three modes.</>,
          ]}
          notice={<>The wrinkled wavefront on the left is an aberration like the ones in the earlier chapters, only random and changing all the time.</>}
        />
        <TwinkleLab />
        <p>The snapshot image is a cloud of speckles, and a long exposure blurs them into a smooth disk about 1 <T id="arcsecond">arcsecond</T> wide. A 10 m telescope could in principle see detail 100 times finer than that.</p>
        <Callout kind="key">The atmosphere adds a large, moving aberration in front of every ground telescope. It is usually much bigger than the telescope’s own aberrations, so those are hidden behind it. There are two ways out: measure and cancel the air’s wrinkles with <T id="adaptive-optics">adaptive optics</T>, or put the telescope above the air.</Callout>
      </LessonBlock>

      <LessonBlock title={<Step n={7}>Seeing versus diffraction, in numbers</Step>} kind="approx" id="seeing">
        <BuildsOn items={[['diffraction', 'the diffraction limit λ/D']]} />
        <p>Now put numbers on the two limits. A long exposure from a good ground site gives star images about 0.5–1 <T id="arcsecond">arcsecond</T> wide, whatever the size of the telescope. Diffraction, by contrast, shrinks with the mirror: the image of a star is about <T id="angular-resolution">λ/D</T> wide.</p>
        <TryThis
          steps={[
            <>Start with the defaults (a 2.4 m mirror, like Hubble’s, in visible light). The blue dot (diffraction) sits far to the left of the orange dot (seeing): the air blurs about 18 times more.</>,
            <>Drag <b>Mirror diameter</b> down until the two dots meet: around 10–15 cm. Below that, the telescope itself is the limit.</>,
            <>Set the diameter back to 2.4 m and raise the <b>wavelength</b> to 5 µm: in the infrared the blue dot moves most of the way to the orange one, and diffraction matters again.</>,
          ]}
          notice={<>From the ground, a bigger mirror collects more light but does not give sharper images unless adaptive optics removes the seeing. In space, the blue dot is what you get.</>}
        />
        <SeeingCalc />
        <p>Space also removes two problems for infrared astronomy: the air absorbs much of the infrared, and it glows with heat. JWST works from 0.6 to about 28 µm, so its mirror and instruments are cooled to tens of kelvin behind a five-layer sunshield; otherwise the telescope’s own heat would swamp the faint sources.</p>
      </LessonBlock>

      <LessonBlock title={<Step n={8}>How good is good enough? The wavefront error budget</Step>} kind="approx" id="budget">
        <BuildsOn items={[['imaging', 'the Strehl ratio'], ['zernike', 'Zernike terms add in quadrature']]} />
        <p>Without the air, the telescope’s own wavefront errors set the image. How small must they be? The <T id="strehl">Strehl ratio</T> is the peak of the real star image divided by the peak of a perfect one. For small errors it depends only on the rms <T id="wavefront-error">wavefront error</T> σ, through the <T id="marechal">Maréchal approximation</T>. A telescope is called <b><T id="diffraction-limited">diffraction limited</T></b> when the Strehl ratio is at least 0.8, which means σ is below about λ/13.</p>
        <TryThis
          steps={[
            <>Start with the defaults: 100 nm of error at 2 µm (JWST’s design wavelength). The Strehl ratio is about 0.9, diffraction limited.</>,
            <>Keep 100 nm and lower the <b>wavelength</b> to 0.5 µm (visible light): the Strehl ratio falls to about 0.2.</>,
            <>At 0.5 µm, lower the <b>error</b> until the Strehl ratio reaches 0.8. Compare with the second row of the table.</>,
          ]}
          notice={<>The same mirror can be excellent in the infrared and poor in visible light: the requirement is a fraction of the wavelength, not a fixed number of nanometers.</>}
        />
        <StrehlBudget />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"S\\approx e^{-(2\\pi\\sigma/\\lambda)^2}\\ \\ \\Rightarrow\\ \\ \\sigma_{\\max}=\\frac{\\lambda}{2\\pi}\\sqrt{-\\ln 0.8}\\approx\\frac{\\lambda}{13.3},\\qquad \\sigma_{\\text{total}}^2=\\sum_i\\sigma_i^2"}</Tex></div>
          <p>Independent errors add in quadrature, so a budget splits σ<sub>max</sub>² among polishing, alignment, thermal drift, vibration and the instruments. With the linearized form S ≈ 1 − (2πσ/λ)² the limit is λ/14, the value often quoted.</p>
        </AtLevel>
        <Callout kind="key">Each wavefront term from the earlier chapters is a line in this budget: tilt is pointing (the image moves), defocus is a focus error, and each Seidel or <T id="zernike">Zernike</T> term is a part of the residual σ. Zernike terms are orthogonal, so their rms values add in quadrature, which is exactly why telescope engineers use them (<ChapterRef id="zernike" />).</Callout>
      </LessonBlock>

      {/* ================================================================ part 3 */}
      <PartHead n={3} title="Space telescopes: aberrations at work" question="What happens when the telescope’s own aberrations are all that is left?">
        <p style={{ margin: '8px 0 0', fontSize: 13.5 }}>Above the air, nothing hides the telescope’s own errors: any wavefront error, even a fraction of a wavelength, shows up directly in every image. Each of the next four steps is one real telescope and one family of aberrations:</p>
        <ul>
          <li><b>Step 9, Hubble</b> (2.4 m, 1990): spherical aberration from a mirror polished to the wrong shape, and its correction.</li>
          <li><b>Step 10, James Webb</b> (6.5 m, 2021): 18 mirror segments aligned to nanometers in space; a new aberration, piston.</li>
          <li><b>Step 11, Nancy Grace Roman</b> (2.4 m): a very wide field where coma and astigmatism become a measurement error.</li>
          <li><b>Step 12, coronagraphs</b>: seeing a planet next to its star, where nanometers of error matter.</li>
        </ul>
      </PartHead>

      <LessonBlock title={<Step n={9}>Hubble: spherical aberration in orbit</Step>} kind="approx" id="hubble">
        <BuildsOn items={[['seidel', 'spherical aberration'], ['correcting', 'canceling an error with an opposite one']]} />
        <p>Hubble’s 2.4 m primary mirror was one of the smoothest ever made, but it had the wrong shape. Its <T id="conic-constant">conic constant</T> was about −1.0139 instead of the designed −1.0023, so the edge of the mirror was about 2.2 µm too flat, roughly 1/50 of the width of a hair. The cause was a test instrument, the <T id="null-corrector">null corrector</T>, with one lens about 1.3 mm out of place: the mirror was polished perfectly to match a faulty test. The result was textbook <T id="spherical-aberration">spherical aberration</T>: rays from the edge of the mirror focused a few centimeters behind rays from the center.</p>
        <TryThis
          steps={[
            <>Start with the defaults (3 waves of spherical aberration, at best focus). Compare the two images: on the log scale there is a wide halo; on the linear scale only a small part of the light is left in the peak.</>,
            <>Turn off <b>best focus</b>: the image gets worse. Turn it back on.</>,
            <>Turn on <b>add the corrective optics (1993)</b>: the halo disappears and the peak returns close to 100%. The cross is the spider of step 5, now visible again.</>,
            <>Turn the correction off and drag the aberration down to about 1 wave: the peak climbs back above 80%, the edge of diffraction limited. Hubble had about three times that.</>,
          ]}
          notice={<>Spherical aberration does not make the core much wider at first; it moves light out of the core into a halo. That is why bright stars still looked like stars but faint objects next to them were lost.</>}
        />
        <HubbleLab />
        <p>Because the error was known so precisely, it could be canceled. In 1993 astronauts installed COSTAR, a set of small mirrors with equal and opposite spherical aberration placed in front of the existing instruments, and a new camera (WFPC2) with the correction built in. Later instruments carry their own correction. It is the same idea as an aberration-corrected lens (<ChapterRef id="correcting" />): two errors of opposite sign add to zero.</p>
        <Callout kind="misconception" title="A smooth mirror is not necessarily a good mirror">Surface roughness and figure error are different things. Hubble’s mirror was smooth to a few nanometers; its figure (its overall shape) was wrong by micrometers at the edge. Image quality depends on the wavefront, which is set by the figure.</Callout>
      </LessonBlock>

      <LessonBlock title={<Step n={10}>James Webb: making 18 mirrors act as one</Step>} kind="numerical" id="jwst">
        <BuildsOn items={[['zernike', 'wavefront maps'], ['imaging', 'the PSF from the pupil phase']]} />
        <p>JWST’s 6.5 m mirror was too large for any rocket, so it is made of 18 hexagonal beryllium <T id="segmented-mirror">segments</T>, each about 1.3 m across, coated with gold. They launched folded. Each segment sits on six actuators that move it as a rigid body (piston, tip, tilt, and three more) plus a seventh that changes its curvature; the secondary mirror has six more, 132 actuators in all, moving in steps of roughly 10 nanometers.</p>
        <p>For the segments to act as one mirror their surfaces must line up to a small fraction of a wavelength. A height step between two segments is a <b><T id="segment-piston">piston</T></b> error: a wavefront term that is constant over one segment and jumps at its edge. It is not in the Seidel list at all, because it only exists for segmented mirrors.</p>
        <TryThis
          steps={[
            <>Click the five stages <b>in order</b>, from <b>1 · after unfolding</b> to <b>5 · fine phasing</b>. At each one, look at the wavefront map (left) and the star image (right), and read the story underneath.</>,
            <>At stage 3, note the Strehl ratio: the light is in one place, but the image is only as sharp as one segment.</>,
            <>At stage 5, lower the <b>observing wavelength</b> from 2 µm toward 1 µm and watch the Strehl ratio fall: the same nanometers are a bigger fraction of a shorter wavelength (step 8).</>,
            <>Press <b>New random errors</b> to repeat the alignment with a different starting state.</>,
          ]}
          notice={<>Each segment is a perfect mirror on its own; the whole difficulty is making their light add in phase.</>}
        />
        <PhasingLab />
        <p>Note the sensor: there is no separate wavefront sensor. JWST measures its wavefront with its own science camera by <T id="phase-retrieval">phase retrieval</T>, taking star images deliberately out of focus with weak lenses in NIRCam. A defocused image contains phase information that a focused image hides; computing the wavefront from intensity is the same mathematics as in the earlier chapters, run backwards.</p>
        <Callout kind="key">After alignment, JWST’s image quality was better than required: it is diffraction limited at wavelengths down to about 1.1 µm, well below the 2 µm requirement. The wavefront is checked about every two days and the segments touched up when needed, for example after a micrometeoroid hit a segment in May 2022.</Callout>
        <AtLevel min="math">
          <p>With pistons p<sub>k</sub> on N equal segments and no other error, the peak field is the average of the segment phasors:</p>
          <div className="eq-box"><Tex block>{"S=\\Big|\\frac1N\\sum_{k=1}^{N}e^{\\,i2\\pi p_k/\\lambda}\\Big|^2\\ \\xrightarrow{\\ |p_k|\\gg\\lambda,\\ \\text{random}\\ }\\ \\frac1N"}</Tex></div>
          <p>Unphased segments add incoherently: the peak is only 1/18 of a phased mirror, and the image is as wide as one segment’s diffraction pattern. That is stage 3 in the demo. A single segment off by λ/2 gives S = ((N − 2)/N)², 79% for N = 18.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title={<Step n={11}>Roman: a wide field where every aberration is a measurement error</Step>} kind="numerical" id="roman">
        <BuildsOn items={[['seidel', 'coma ∝ H and astigmatism ∝ H²'], ['ray-fans', 'elongated spots']]} />
        <p>Roman has the same mirror size as Hubble but a field of view roughly 100 times larger than Hubble’s infrared camera: its Wide Field Instrument has 18 detectors of 4096 × 4096 pixels, about 300 megapixels, with 0.11 <T id="arcsecond">arcsecond</T> pixels. One of its main goals is <T id="weak-lensing">weak gravitational lensing</T>: measuring how the gravity of dark matter slightly stretches the images of distant galaxies, typically by about 1%.</p>
        <p>That is where field-dependent aberrations matter. Astigmatism and coma make star images elongated by different amounts and in different directions across the field. An elongated PSF stretches every galaxy in the same way, which looks exactly like lensing. The standard way to see this is a <T id="psf-ellipticity">whisker plot</T>: one line per detector, its length showing how elongated a star is and its angle the direction.</p>
        <TryThis
          steps={[
            <>Start with the defaults and compare the orange whiskers with the two scale bars at the bottom left: several are longer than the 1% lensing signal.</>,
            <>Set <b>coma</b> to 0, leaving only astigmatism. Then drag <b>focus drift</b> slowly from +0.2 toward −0.2 waves.</>,
            <>Watch the whiskers shrink, almost vanish around −0.08 (the medial focus, where astigmatism blurs a star into a round spot), then grow again turned by 90°.</>,
            <>Raise <b>coma</b>: the whiskers grow toward the far edge of the field and line up with the direction away from the optical axis.</>,
          ]}
          notice={<>A small temperature change that moves the focus by a fraction of a wave changes the elongation of every star, which could imitate or hide the lensing signal.</>}
        />
        <RomanFieldLab />
        <p>So for weak lensing, an aberration does not just blur the image, it biases the measurement. The survey needs the PSF modeled at every position on every detector, at every wavelength and as the telescope’s temperature changes, and the PSF model is removed from every galaxy shape. The many stars in each wide-field image are what make this possible.</p>
      </LessonBlock>

      <LessonBlock title={<Step n={12}>Coronagraphs: seeing a planet next to its star</Step>} kind="numerical" id="coronagraph">
        <BuildsOn items={[['diffraction', 'gratings and the grating equation'], ['microscopy-methods', 'deformable mirrors in adaptive optics']]} />
        <p>A planet like Jupiter reflects about a billionth (10⁻⁹) of its star’s light; an Earth-like planet about 10⁻¹⁰. A <T id="coronagraph">coronagraph</T> blocks the star’s light inside the telescope so that faint companions next to it can be seen. Roman carries a coronagraph instrument as a technology demonstration, with two <T id="deformable-mirror">deformable mirrors</T>, designed to reach <T id="high-contrast">contrasts</T> around 10⁻⁷ or better: a step toward the 10⁻¹⁰ needed for Earth-like planets. At these levels, the enemy is a wavefront error of a few nanometers: light it scatters forms <b><T id="speckle">speckles</T></b> that look like planets.</p>
        <TryThis
          steps={[
            <>Start with the defaults: 2 nm of wavefront error and the deformable mirror off. The star itself is blocked; the field is full of speckles. Look inside the dashed circle: can you find the planet?</>,
            <>Set the <b>deformable mirror</b> to 24, then 32 actuators: a dark hole opens around the star and the planet stands out. Compare the two contrast numbers in the table.</>,
            <>Raise the <b>wavefront error</b> to 10 nm with the mirror off: the speckles brighten 25 times, because their brightness grows as the square of the error.</>,
          ]}
          notice={<>Speckles come from tiny ripples on the optics, and each ripple scatters light to one place in the image, like a grating. That is why a deformable mirror that makes the opposite ripples can clear a region of a given size.</>}
        />
        <CoronagraphLab />
        <Callout kind="key">This is the strictest aberration budget in this course. For ordinary imaging, λ/13 is good enough. For a coronagraph, the wavefront must be controlled to a few nanometers or less at the spatial frequencies where the planets are, and a deformable mirror adjusts it continuously, like the adaptive optics in <ChapterRef id="microscopy-methods" />.</Callout>
        <AtLevel min="math">
          <p>A sinusoidal phase ripple with amplitude a (radians) and f cycles across the pupil makes a pair of speckles at ±f λ/D with contrast (a/2)² each, which is the grating equation from <ChapterRef id="diffraction" /> applied to a mirror’s surface. A deformable mirror with N actuators across the pupil can make ripples up to N/2 cycles, so it controls a region out to N/2 λ/D: the dark hole.</p>
        </AtLevel>
      </LessonBlock>

      {/* ================================================================ part 4 */}
      <PartHead n={4} title="Summary and check yourself" question="Which idea from the course explains each part of a telescope?" />

      <LessonBlock title="Every idea, back to its chapter" kind="illustrative" id="summary">
        <table className="calc-table">
          <thead><tr><th>Idea from this course</th><th>Where it appears in telescopes</th><th>Step</th></tr></thead>
          <tbody>
            <tr><td>Diffraction limit λ/D (<ChapterRef id="diffraction" />)</td><td>Why bigger mirrors show finer detail, and why space wins</td><td>1, 7</td></tr>
            <tr><td>Chromatic aberration (<ChapterRef id="lenses" />)</td><td>Why large telescopes are reflectors; achromats and apochromats</td><td>2, 3</td></tr>
            <tr><td>Magnification and the exit pupil (<ChapterRef id="apertures" />)</td><td>Eyepieces, useful magnification</td><td>3</td></tr>
            <tr><td>Coma, astigmatism, field curvature (<ChapterRef id="seidel" />)</td><td>Newtonian coma; Cassegrain → Ritchey–Chrétien → three-mirror anastigmat; Roman’s whiskers</td><td>3, 4, 11</td></tr>
            <tr><td>Pupil and PSF as a Fourier pair (<ChapterRef id="imaging" />)</td><td>Diffraction spikes; phase retrieval with defocused images</td><td>5, 10</td></tr>
            <tr><td>Wavefront error (<ChapterRef id="wavefronts" />)</td><td>The atmosphere as a random, moving aberration</td><td>6</td></tr>
            <tr><td>Strehl ratio and Maréchal (<ChapterRef id="imaging" />)</td><td>The error budget: diffraction limited means σ ≲ λ/13</td><td>8</td></tr>
            <tr><td>Zernike polynomials (<ChapterRef id="zernike" />)</td><td>How telescope wavefronts are measured, budgeted and corrected</td><td>8, 10</td></tr>
            <tr><td>Spherical aberration (<ChapterRef id="seidel" />)</td><td>Hubble’s mirror</td><td>9</td></tr>
            <tr><td>Correcting aberrations (<ChapterRef id="correcting" />)</td><td>COSTAR; JWST’s 132 actuators; adaptive optics; deformable mirrors in coronagraphs</td><td>6, 9, 10, 12</td></tr>
            <tr><td>Gratings (<ChapterRef id="diffraction" />)</td><td>Speckles from mirror ripples; the dark hole</td><td>12</td></tr>
          </tbody>
        </table>
        <AtLevel min="advanced">
          <References items={[REFS.hubbleFailure, REFS.wilsonTelescope, REFS.korsch, REFS.lightsey, REFS.acton, REFS.rigby, REFS.fienup, REFS.roman, REFS.massey, REFS.malbet, REFS.traub]} />
        </AtLevel>
        <MoreAt level="advanced" what="references" />
      </LessonBlock>

      <LessonBlock title="Check yourself" kind="illustrative" id="check">
        <p>Try to answer each question before opening it. The step to revisit is given with each answer.</p>
        <CheckYourself items={[
          [<>A 10 m telescope on a mountain is four times wider than Hubble. Does it show four times finer detail?</>, <>Not without adaptive optics. From the ground the seeing blurs every star to about 1″, so the 10 m telescope collects about 17 times more light than a 2.4 m one but shows no finer detail. With adaptive optics, or in space, detail does improve as 1/D. (Steps 1, 6, 7)</>],
          [<>Your telescope has a focal length of 1200 mm and an aperture of 200 mm. Which eyepiece gives 120×, and how wide is the beam leaving it?</>, <>M = 1200/f<sub>eyepiece</sub> = 120 gives a 10 mm eyepiece. The exit pupil is 200/120 ≈ 1.7 mm. (Step 3)</>],
          [<>Why are all large telescopes reflectors?</>, <>A mirror has no chromatic aberration, only its front surface must be accurate, and it can be supported from behind or built from segments. A large lens would sag, and its glass would have to be flawless all the way through. (Step 2)</>],
          [<>Stars near the edge of a Newtonian’s field look like little comets. Which aberration is it, and how do telescope designers remove it?</>, <>Coma, which grows in proportion to the distance from the center of the field. A second curved mirror (Ritchey–Chrétien) or a coma-corrector lens cancels it. (Steps 3, 4)</>],
          [<>Are the eight spikes on JWST’s stars an aberration?</>, <>No. They are the diffraction pattern of the pupil’s straight edges and struts, and would appear in a perfect telescope. (Step 5)</>],
          [<>A telescope holds its secondary mirror with three evenly spaced struts, another with four in a cross. Both have round mirrors. Which one’s stars have more spikes?</>, <>The one with three. Its struts have three different directions, so 2 × 3 = 6 spikes. In a cross, opposite struts are parallel, so there are only two directions and 2 × 2 = 4 spikes. (Step 5)</>],
          [<>A mirror has 100 nm rms of wavefront error. Is it diffraction limited at 2 µm? At 0.5 µm?</>, <>At 2 µm, S = exp[−(2π·0.1/2)²] ≈ 0.91: yes. At 0.5 µm, S = exp[−(2π·0.1/0.5)²] ≈ 0.21: no. The rule is a fraction of the wavelength, about λ/13. (Step 8)</>],
          [<>Hubble’s mirror was never replaced. How were its images fixed?</>, <>Corrective optics with equal and opposite spherical aberration (COSTAR, and cameras with the correction built in) were installed in 1993, so the two errors cancel. (Step 9)</>],
          [<>Each of JWST’s 18 segments is a nearly perfect mirror. Why do they need to be aligned to nanometers?</>, <>Their light must add in phase. With random height steps (piston) larger than the wavelength, the peak drops to about 1/18 of a phased mirror and the image is only as sharp as one segment. (Step 10)</>],
          [<>Why does a star image elongated by 1% matter for Roman but not for a pretty picture?</>, <>The weak-lensing signal Roman measures is a stretch of galaxy shapes of about 1%. An elongated PSF stretches every galaxy the same way and looks exactly like lensing, so it must be modeled and removed. (Step 11)</>],
          [<>Why does a coronagraph need a deformable mirror even on an excellent telescope?</>, <>A few nanometers of high-frequency wavefront error scatter starlight into speckles far brighter than a planet (10⁻⁹–10⁻¹⁰ of the star). The deformable mirror cancels those ripples and clears a dark hole. (Step 12)</>],
        ]} />
        <ExploreButton module="aperture" label="Explore obscured pupils and diffraction in the workspace" what="a telescope-like configuration" preset={(A) => { A.system.apertureKind = 'fnum'; A.system.apertureValue = 8; }} />
      </LessonBlock>
    </>
  );
}
