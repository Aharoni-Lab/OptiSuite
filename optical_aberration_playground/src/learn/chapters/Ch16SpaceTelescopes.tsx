/**
 * Chapter 16 — Space telescopes: aberrations at work. Ground telescopes and the atmosphere first, then why go to space, the wavefront error budget,
 * Hubble's spherical aberration, telescope designs as Seidel bookkeeping, diffraction spikes, JWST's
 * segment phasing, Roman's wide field and weak lensing, and coronagraphs with deformable mirrors.
 */
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { ScopeAnatomyLab } from '../space/scopeAnatomy';
import { LightBucketLab, RefractorReflectorLab, TwinkleLab } from '../space/groundLabs';
import { CoronagraphLab, DesignsLab, HubbleLab, PhasingLab, RomanFieldLab, SeeingCalc, SpikesLab, StrehlBudget } from '../space/labs';

export default function Ch16() {
  return (
    <>
      <LessonBlock title="What a telescope does" kind="illustrative" id="ground">
        <p>Start on the ground, with the kind of telescope you may have looked through. Everything in the earlier chapters comes together here: a telescope has one job, to send the light of each star to one point, and every <T id="aberration">aberration</T> spoils that.</p>
        <p>A star is so far away that its light arrives as flat wavefronts, a steady rain of photons that is the same everywhere. Your eye catches that rain through a pupil about 7 mm wide. A telescope is a much bigger opening that catches more of the rain and brings it all to a focus. Pick a telescope and watch:</p>
        <LightBucketLab />
        <p>So bigger is better twice over: more light, and in principle finer detail. That is why telescopes keep growing, from Galileo’s 2 cm lens in 1609–1610 to the 39 m Extremely Large Telescope under construction in Chile.</p>
      </LessonBlock>

      <LessonBlock title="Lenses or mirrors?" kind="illustrative" id="lenses-mirrors">
        <p>The first telescopes used a lens to focus the light (a <b>refractor</b>). Almost every research telescope today uses a curved mirror instead (a <b><T id="reflecting-telescope">reflector</T></b>). Switch between the two and watch where the colors focus:</p>
        <RefractorReflectorLab />
        <p>Today’s largest ground telescopes are all reflectors. Most of them sit on high, dry mountains, above a large part of the air and its water vapor:</p>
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

      <LessonBlock title="Inside a typical telescope: the optics and the knobs" kind="illustrative" id="anatomy">
        <p>Here are the four kinds of telescope you are most likely to meet at a star party or in a shop, cut open. Every lens and mirror in the light path is drawn, with the light from a star in gold, and the numbered parts are the ones you actually touch. Pick a telescope, choose an <T id="eyepiece">eyepiece</T>, and turn the focus knob until the image in the round window is sharp:</p>
        <ScopeAnatomyLab />
        <p>Notice how the work is split. The big optics at the front (lens or mirror) collect the light and form a small real image near the back of the tube; that part is the telescope and its aperture and focal length never change. The <b>eyepiece</b> is a magnifier for looking at that image: a short-focal-length eyepiece gives a high magnification and a small field, a long one a low magnification and a wide field. Focusing only moves that image and the eyepiece by a few millimeters relative to each other.</p>
        <p>Why so many lens elements? Each extra element, and each extra kind of glass, gives the designer one more knob to cancel an aberration (<ChapterRef id="correcting" />). Two glasses make an achromat, three an apochromat; an eyepiece needs four lenses or more because it has to stay sharp over a wide apparent field of 50–80°, where coma, astigmatism and distortion grow quickly (<ChapterRef id="lenses" />). Mirrors avoid color problems altogether, which is why the reflectors carry their few lenses only in the eyepiece and in an optional corrector.</p>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"M=\\frac{f_{\\text{telescope}}}{f_{\\text{eyepiece}}},\\qquad \\text{exit pupil}=\\frac{D}{M},\\qquad \\text{true field}\\approx\\frac{\\text{apparent field}}{M},\\qquad M_{\\text{useful}}\\lesssim 2\\,D_{\\text{mm}}"}</Tex></div>
          <p>The useful limit comes from diffraction: the eye resolves about 1′ (60″), the telescope about 120″/D<sub>mm</sub>, so a magnification of about 0.5–2 D<sub>mm</sub> shows all the detail the aperture has. On most nights the air limits a ground telescope to about 200–300× whatever its size.</p>
        </AtLevel>
        <Callout kind="misconception" title="Magnification is not what makes a telescope good">Boxes that advertise “600×” on a 60 mm telescope are selling empty magnification: past about 2× the aperture in millimeters, the image only gets bigger, dimmer and blurrier. Aperture sets how much light and detail you get; the eyepiece just chooses how large to show it.</Callout>
        <p>Research telescopes follow the same pattern on a larger scale. Most are <T id="ritchey-chretien">Ritchey–Chrétien</T> reflectors with only two big mirrors; there is no eyepiece, and the lenses live inside the instruments as field correctors and camera optics. The Rubin Observatory’s camera, for example, has three corrector lenses, the largest about 1.5 m across, in front of a 3.2-gigapixel sensor.</p>
      </LessonBlock>

      <LessonBlock title="The atmosphere: why stars twinkle" kind="numerical" id="twinkle">
        <p>Between the star and every ground telescope lies the whole atmosphere. Air at different temperatures has slightly different <T id="refractive-index">refractive index</T>, and the wind keeps carrying warm and cold patches across the telescope. Each patch delays the light a little differently, so the flat wavefront arrives wrinkled, and the wrinkles change every few milliseconds. This is <T id="seeing">atmospheric seeing</T>. The wavefront stays roughly flat only over a patch about r₀ ≈ 10–20 cm wide in visible light, whatever the size of the mirror.</p>
        <TwinkleLab />
        <p>Look at the three panels together. The wrinkled wavefront is an aberration, just like the ones in the earlier chapters, only random and changing all the time. Its snapshot image is a cloud of speckles, and a long exposure blurs them into a smooth disk about 1 <T id="arcsecond">arcsecond</T> wide. A 10 m telescope could in principle see detail 100 times finer than that.</p>
        <Callout kind="key">The atmosphere adds a large, moving aberration in front of every ground telescope. As long as it is there, it is usually bigger than the telescope’s own aberrations, so those are hidden behind it. There are two ways out: measure and cancel the air’s wrinkles with adaptive optics, or put the telescope above the air.</Callout>
      </LessonBlock>

      <LessonBlock title="From the ground to space" kind="illustrative" id="why">
        <p>In space there is no air in the way, so the image is set only by the telescope itself: diffraction and the telescope’s own aberrations. Any wavefront error, even a fraction of a wavelength, now shows up directly as a blurrier star. That makes space telescopes the clearest place to see aberrations at work. This chapter follows three of them:</p>
        <ul>
          <li><b>Hubble</b> (2.4 m, launched 1990): a mirror polished very precisely to the wrong shape, and how optics corrected it.</li>
          <li><b>James Webb</b> (JWST, 6.5 m, launched 2021): a mirror made of 18 segments that had to be aligned to a small fraction of a wavelength, in space.</li>
          <li><b>Nancy Grace Roman</b> (2.4 m): a very wide field of view, where field-dependent aberrations become a measurement problem, and a coronagraph that fights speckles.</li>
        </ul>
      </LessonBlock>

      <LessonBlock title="Seeing versus diffraction, in numbers" kind="approx" id="seeing">
        <p>Put numbers on it. A long exposure from a good ground site gives star images about 0.5–1 <T id="arcsecond">arcsecond</T> wide (the <T id="seeing">seeing</T>), whatever the size of the telescope. Diffraction, by contrast, shrinks with the mirror: the image of a star is about <T id="angular-resolution">λ/D</T> wide (<ChapterRef id="diffraction" />). Compare them:</p>
        <SeeingCalc />
        <p>Space also removes two problems for infrared astronomy: the air absorbs much of the infrared, and it glows with heat. JWST works from 0.6 to about 28 µm, so its mirror and instruments are cooled to tens of kelvin behind a five-layer sunshield; otherwise the telescope’s own heat would swamp the faint sources. Large ground telescopes fight the atmosphere instead with <T id="adaptive-optics">adaptive optics</T>, the same idea as in microscopy (<ChapterRef id="microscopy" />).</p>
      </LessonBlock>

      <LessonBlock title="The wavefront error budget: how good is good enough?" kind="approx" id="budget">
        <p>The <T id="strehl">Strehl ratio</T> (<ChapterRef id="imaging" />) is the peak of the real star image divided by the peak of a perfect one. For small errors it depends only on the rms <T id="wavefront-error">wavefront error</T> σ, through the <T id="marechal">Maréchal approximation</T>. A telescope is called <b><T id="diffraction-limited">diffraction limited</T></b> when the Strehl ratio is at least 0.8, which means σ is below about λ/13.</p>
        <StrehlBudget />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"S\\approx e^{-(2\\pi\\sigma/\\lambda)^2}\\ \\ \\Rightarrow\\ \\ \\sigma_{\\max}=\\frac{\\lambda}{2\\pi}\\sqrt{-\\ln 0.8}\\approx\\frac{\\lambda}{13.3},\\qquad \\sigma_{\\text{total}}^2=\\sum_i\\sigma_i^2"}</Tex></div>
          <p>Independent errors add in quadrature, so a budget splits σ<sub>max</sub>² among polishing, alignment, thermal drift, vibration and the instruments. With the linearized form S ≈ 1 − (2πσ/λ)² the limit is λ/14, the value often quoted.</p>
        </AtLevel>
        <Callout kind="key">Each wavefront term from the earlier chapters is a line in this budget: tilt is pointing (the image moves), defocus is a focus error, and each Seidel or <T id="zernike">Zernike</T> term is a part of the residual σ. Zernike terms are orthogonal, so their rms values add in quadrature, which is exactly why telescope engineers use them (<ChapterRef id="zernike" />).</Callout>
      </LessonBlock>

      <LessonBlock title="Hubble: spherical aberration in orbit" kind="approx" id="hubble">
        <p>Hubble’s 2.4 m primary mirror was one of the smoothest ever made, but it had the wrong shape. Its <T id="conic-constant">conic constant</T> was about −1.0139 instead of the designed −1.0023, so the edge of the mirror was about 2.2 µm too flat, roughly 1/50 of the width of a hair. The cause was a test instrument, the <T id="null-corrector">null corrector</T>, with one lens about 1.3 mm out of place: the mirror was polished perfectly to match a faulty test. The result was textbook <T id="spherical-aberration">spherical aberration</T>: rays from the edge of the mirror focused a few centimeters behind rays from the center.</p>
        <HubbleLab />
        <p>Because the error was known so precisely, it could be cancelled. In 1993 astronauts installed COSTAR, a set of small mirrors with equal and opposite spherical aberration placed in front of the existing instruments, and a new camera (WFPC2) with the correction built in. Later instruments carry their own correction. It is the same idea as an aberration-corrected lens (<ChapterRef id="correcting" />): two errors of opposite sign add to zero.</p>
        <Callout kind="misconception" title="A smooth mirror is not necessarily a good mirror">Surface roughness and figure error are different things. Hubble’s mirror was smooth to a few nanometers; its figure (its overall shape) was wrong by micrometers at the edge. Image quality depends on the wavefront, which is set by the figure.</Callout>
      </LessonBlock>

      <LessonBlock title="Telescope designs are Seidel bookkeeping" kind="illustrative" id="designs">
        <p>A telescope designer adds mirrors to get enough freedom to cancel aberrations. Each curved mirror has a curvature and a conic shape, and every one of these numbers can cancel one Seidel term (<ChapterRef id="seidel" />). Compare three classic designs over the field:</p>
        <DesignsLab />
        <p>Hubble is a <T id="ritchey-chretien">Ritchey–Chrétien</T>: with two hyperbolic mirrors it is free of spherical aberration and coma, but astigmatism and field curvature, which grow as H², limit how wide a field stays sharp without extra correcting optics. JWST and Roman are <T id="three-mirror-anastigmat">three-mirror anastigmats</T>: the third mirror cancels astigmatism and flattens the field. For Roman this is the reason the design was chosen: a field of about 0.28 square degrees, sharp everywhere.</p>
        <AtLevel min="advanced">
          <p>An anastigmat needs the Petzval sum Σ(1/R<sub>i</sub>), with alternating signs for mirrors, to vanish for a flat field, and the spherical, coma and astigmatism sums to vanish for sharpness. Korsch (1972) gave closed-form solutions for three mirrors. Many TMAs, JWST’s included, use an off-axis part of the field so that the fold mirrors and the tertiary do not block the light, which is why the instruments’ fields sit beside, not on, the optical axis.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Diffraction spikes: the shape of the pupil" kind="numerical" id="spikes">
        <p>The pictures from JWST show stars with eight spikes; Hubble’s have four. These spikes are not aberrations. They are the diffraction pattern of the pupil: the image of a star is the squared Fourier transform of the pupil (<ChapterRef id="imaging" />), and every straight edge in the pupil sends light perpendicular to itself.</p>
        <SpikesLab />
      </LessonBlock>

      <LessonBlock title="JWST: making 18 mirrors act as one" kind="numerical" id="jwst">
        <p>JWST’s 6.5 m mirror was too large for any rocket, so it is made of 18 hexagonal beryllium <T id="segmented-mirror">segments</T>, each about 1.3 m across, coated with gold. They launched folded. Each segment sits on six actuators that move it as a rigid body (piston, tip, tilt, and three more) plus a seventh that changes its curvature; the secondary mirror has six more, 132 actuators in all, moving in steps of roughly 10 nanometers.</p>
        <p>For the segments to act as one mirror their surfaces must line up to a small fraction of a wavelength. A height step between two segments is a <b><T id="segment-piston">piston</T></b> error: a wavefront term that is constant over one segment and jumps at its edge. It is not in the Seidel list at all, because it only exists for segmented mirrors. Walk through the alignment, which took the first months of 2022:</p>
        <PhasingLab />
        <p>Note the sensor: there is no separate wavefront sensor. JWST measures its wavefront with its own science camera by <T id="phase-retrieval">phase retrieval</T>, taking star images deliberately out of focus with weak lenses in NIRCam. A defocused image contains phase information that a focused image hides; computing the wavefront from intensity is the same mathematics as in the earlier chapters, run backwards.</p>
        <Callout kind="key">After alignment, JWST’s image quality was better than required: it is diffraction limited at wavelengths down to about 1.1 µm, well below the 2 µm requirement. The wavefront is checked about every two days and the segments touched up when needed, for example after a micrometeoroid hit a segment in May 2022.</Callout>
        <AtLevel min="math">
          <p>With pistons p<sub>k</sub> on N equal segments and no other error, the peak field is the average of the segment phasors:</p>
          <div className="eq-box"><Tex block>{"S=\\Big|\\frac1N\\sum_{k=1}^{N}e^{\\,i2\\pi p_k/\\lambda}\\Big|^2\\ \\xrightarrow{\\ |p_k|\\gg\\lambda,\\ \\text{random}\\ }\\ \\frac1N"}</Tex></div>
          <p>Unphased segments add incoherently: the peak is only 1/18 of a phased mirror, and the image is as wide as one segment’s diffraction pattern. That is step 3 in the lab. A single segment off by λ/2 gives S = ((N − 2)/N)², 79% for N = 18.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Roman: a wide field where every aberration is a measurement error" kind="numerical" id="roman">
        <p>Roman has the same mirror size as Hubble but a field of view roughly 100 times larger than Hubble’s infrared camera: its Wide Field Instrument has 18 detectors of 4096 × 4096 pixels, about 300 megapixels, with 0.11 <T id="arcsecond">arcsecond</T> pixels. One of its main goals is <T id="weak-lensing">weak gravitational lensing</T>: measuring how the gravity of dark matter slightly stretches the images of distant galaxies, typically by about 1%.</p>
        <p>That is where field-dependent aberrations matter. Astigmatism and coma make star images elongated by different amounts and in different directions across the field: coma grows as H, astigmatism as H² (<ChapterRef id="seidel" />). An elongated PSF stretches every galaxy in the same way, which looks exactly like lensing. The standard way to see this is a <T id="psf-ellipticity">whisker plot</T> of the PSF ellipticity:</p>
        <RomanFieldLab />
        <p>So for weak lensing, an aberration does not just blur the image, it biases the measurement. The survey needs the PSF modeled at every position on every detector, at every wavelength and as the telescope’s temperature changes, and the PSF model is subtracted from every galaxy shape. The many stars in each wide-field image are what make this possible.</p>
      </LessonBlock>

      <LessonBlock title="Coronagraphs: seeing a planet next to its star" kind="numerical" id="coronagraph">
        <p>A planet like Jupiter reflects about a billionth (10⁻⁹) of its star’s light; an Earth-like planet about 10⁻¹⁰. A <T id="coronagraph">coronagraph</T> blocks the star’s light inside the telescope so that faint companions next to it can be seen. Roman carries a coronagraph instrument as a technology demonstration, with two <T id="deformable-mirror">deformable mirrors</T>, designed to reach <T id="high-contrast">contrasts</T> around 10⁻⁷ or better: a step toward the 10⁻¹⁰ needed for Earth-like planets.</p>
        <p>At these levels, the enemy is a wavefront error of a few nanometers. Light scattered by small high-frequency wavefront errors forms <b><T id="speckle">speckles</T></b> that look like planets:</p>
        <CoronagraphLab />
        <Callout kind="key">This is the strictest aberration budget in this course. For ordinary imaging, λ/13 is good enough. For a coronagraph, the wavefront must be controlled to a few nanometers or less at the spatial frequencies where the planets are, and a deformable mirror adjusts it continuously, like the adaptive optics in <ChapterRef id="microscopy" />.</Callout>
        <AtLevel min="math">
          <p>A sinusoidal phase ripple with amplitude a (radians) and f cycles across the pupil makes a pair of speckles at ±f λ/D with contrast (a/2)² each, which is the grating equation from <ChapterRef id="diffraction" /> applied to a mirror’s surface. A deformable mirror with N actuators across the pupil can make ripples up to N/2 cycles, so it controls a region out to N/2 λ/D: the dark hole.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Summary: the aberration ideas in a space telescope" kind="illustrative" id="summary">
        <table className="calc-table">
          <thead><tr><th>Idea from this course</th><th>Where it appears in space telescopes</th></tr></thead>
          <tbody>
            <tr><td>Diffraction limit λ/D (<ChapterRef id="diffraction" />)</td><td>Why bigger mirrors and space: in orbit, diffraction is the limit</td></tr>
            <tr><td>Wavefront error, Strehl, Maréchal (<ChapterRef id="imaging" />)</td><td>The error budget: diffraction limited means σ ≲ λ/13</td></tr>
            <tr><td>Spherical aberration (<ChapterRef id="seidel" />)</td><td>Hubble’s mirror, and its correction with equal and opposite optics</td></tr>
            <tr><td>Coma, astigmatism, field curvature (<ChapterRef id="seidel" />)</td><td>Ritchey–Chrétien versus three-mirror anastigmat; Roman’s field-dependent PSF and weak lensing</td></tr>
            <tr><td>Zernike polynomials (<ChapterRef id="zernike" />)</td><td>How telescope wavefronts are measured, budgeted and corrected</td></tr>
            <tr><td>Pupil and PSF as a Fourier pair (<ChapterRef id="imaging" />)</td><td>Diffraction spikes; phase retrieval with defocused images</td></tr>
            <tr><td>Correcting aberrations (<ChapterRef id="correcting" />)</td><td>COSTAR; JWST’s 132 actuators; deformable mirrors in coronagraphs</td></tr>
          </tbody>
        </table>
        <AtLevel min="advanced">
          <References items={[REFS.hubbleFailure, REFS.wilsonTelescope, REFS.korsch, REFS.lightsey, REFS.acton, REFS.rigby, REFS.fienup, REFS.roman, REFS.massey, REFS.malbet, REFS.traub]} />
        </AtLevel>
        <MoreAt level="advanced" what="references" />
        <ExploreButton module="aperture" label="Explore obscured pupils and diffraction in the workspace" what="a telescope-like configuration" preset={(A) => { A.system.apertureKind = 'fnum'; A.system.apertureValue = 8; }} />
      </LessonBlock>
    </>
  );
}
