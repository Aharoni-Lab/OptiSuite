# Optical Aberration Playground

**An interactive textbook and laboratory for imaging optics, in the browser.**

Optics is easiest to learn by changing something and watching what happens. The playground makes that
possible for the whole imaging chain: from a ray and a wavefront, through the pupil, aberrations and
diffraction, to the point-spread function (PSF), the MTF, the image on a sensor and the noise in its pixels.
Every slider recomputes the physics live, from one pupil function, so the ray picture, the wavefront, the
PSF, the MTF and the simulated image always agree with each other.

It is written for two kinds of reader:

- **Learners** (students, biologists building a microscope, engineers new to optics) start in **Learn
  optics**. Twenty-two chapters explain the ideas with interactive figures, worked examples and tables, at
  three depths: Intuition, Mathematics and Advanced.
- **Practitioners** use the **Workspace** and the specialist modules to check a design or a measurement.
  Typical questions: what Strehl ratio a given Zernike spectrum gives, which aperture is sharpest, or
  whether the camera pixels sample the PSF well enough.

The playground is part of OptiSuite but separate from the USAF and Siemens-star readers. It measures
nothing: it is a teaching and sanity-check tool for the optics behind those measurements. It runs entirely
in the browser, with no server and no external services.

### What you can learn here

- **Rays, wavefronts and optical path:** optical path length in uniform and graded-index media, OPD, PV
  versus RMS wavefront error, and when diffraction matters.
- **Diffraction and gratings:** Huygens' principle animated (open space, a slit, refraction), one, two
  and N slits, the grating equation and its orders, blazed gratings and groove profiles, coherent
  versus incoherent light on a grating, and a DMD as a two-dimensional blazed grating: the power in each
  order as the mirrors tilt, which order is blocked and why, and a 4f lab that blocks orders of a DMD
  pattern and shows the image that is left.
- **Apertures:** stops and pupils, NA and f-number (which f and which D), and telecentricity.
- **Aberrations:**
  - what "third order" means;
  - the Seidel terms one by one;
  - Zernike polynomials from first principles, and how they relate to Seidel;
  - how to read ray-intercept curves (ray fans), tangential and sagittal errors.
- **Reading ray-intercept curves:** ray fans built live next to the rays, tangential versus sagittal,
  the signature of every aberration (with a quiz), focus and best focus, a real multi-field,
  multi-wavelength design plot, and OPD fans next to ray fans.
- **Image quality:** the Airy disk, PSF, MTF and Strehl ratio, and the aperture at which diffraction and
  aberrations balance.
- **MTF versus resolution:** why two systems with the same limiting resolution can produce very different
  images. Two real MTF curves cross a contrast threshold at the same frequency, with the threshold, the
  sensor's Nyquist frequency and application bands to adjust, and the same scenes rendered through both.
- **Lens types:** why spherical lenses have spherical aberration, aspheres and the conic constant (an
  exact ray-trace lab with a best-k search), cylindrical and toric lenses, and a gallery from achromats,
  ball, Fresnel and GRIN lenses to axicons, microlens arrays, freeform optics and metalenses.
- **Correcting aberrations:** the design loop (diagnose, choose a lever, optimize, tolerance,
  compensate), labs for bending, splitting power, stop position, symmetry, glass choice, field
  flattening, aspheres, balancing and vignetting, a playbook for each aberration, a damped-least-squares
  optimizer, Monte Carlo tolerancing, and correction after the fact (adaptive optics, correction collars,
  software).
- **Specifying a system:** field of view, working distance, magnification, depth of field and depth of
  focus, aperture, exposure time and ISO, sensor formats and crop factor, and telephoto and macro lenses.
- **Image sensors:** pixel size versus resolution, pixels per spot and Nyquist sampling, aliasing, shot
  noise, read noise and dark noise, SNR, and dynamic range and bit depth; then other kinds of sensor: CCD
  versus CMOS readout (animated), EMCCD gain, rolling versus global shutters (a bent propeller), event
  cameras (a live simulation of ON/OFF events against a frame camera), and a gallery of SPAD,
  time-of-flight, color, polarization, line-scan, SWIR, thermal and PMT detectors.
- **Microscopy:** collecting light, objectives, infinity optics and tube lenses, Köhler illumination and
  beam homogenizers, and confocal and light-sheet sectioning. Also label-free contrast, one- and two-photon
  excitation and femtosecond lasers, FRET, super-resolution, deconvolution, adaptive optics and miniscopes.

## Run it

You need Node.js 20 or newer.

```bash
cd optical_aberration_playground
```

```bash
npm install
```

```bash
npm run dev
```

This command starts a local server on your own computer and prints its address, usually
`http://localhost:5173/`. Open that address in a browser on the same computer while the command is still
running. It is not a public web page: it does not open from GitHub, and it stops when you stop
`npm run dev` with Ctrl+C. If port 5173 is busy, Vite picks the next free port, so use the address it
prints.

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Runs the numerical validation tests (Vitest). |
| `npm run typecheck` | Checks the TypeScript types. |
| `npm run build` | Makes a static build in `dist/`. It can be served from any folder, because asset paths are relative. |

## Where to start

| If you want to… | Go to |
|---|---|
| Learn imaging optics from the beginning | **Learn optics** → Chapter 1 (the chapters are grouped in six parts), or the **Overview** of the families of optics |
| Understand what "third-order aberration" means | **What does "order" mean?** in the chapter list, then Chapter 8 |
| Tell two similar ideas apart (étendue or radiance? polarizer or wave plate?) | **Learn optics** → **Easily confused** |
| Clear up a specific point of confusion | **Learn optics** → **Common questions** |
| Find anything by name | **Search** in the top bar, or Ctrl/⌘ K |
| Practice and test yourself | **Learn optics** → **Optics games** (ten games, three levels each) |
| Look up a term | The **Glossary** button in the top bar (searchable on every page) |
| See every representation of one wavefront at once | **Workspace** The optical system drawing is interactive: drag its handles to change the aperture, the stop position, the field point and the focal length, and the rays take the color of the wavelength (dashed in the ultraviolet and infrared). |
| Be shown around the real interface | **Tour** in the top bar (10 guided steps) |
| Choose a lens, a camera or a microscope objective | Chapters 16, 18, 19 and 20 |
| Read ray fans, or fix an aberration in a design | Chapters 10 and 17 |
| Measure the aberrations or the MTF of a real lens, or choose a test slide | Chapter 15 |

### Find a topic

| Question | Chapter and section |
|---|---|
| What is optical path length, and how does it depend on the refractive index (uniform and graded-index media)? | 1 · Optical path length |
| What are PV and RMS wavefront error, and which one matters? | 1 · Optical path length → PV versus RMS |
| What are the stop, the pupils, NA and f-number? Which f and which D go into N = f/D? | 3 |
| What are the meridional (tangential) and sagittal planes? | 3 · Meridional and sagittal planes |
| Lateral, transverse, longitudinal, angular, radial magnification: which is which, and when do I use each? | 2 · Magnification |
| What is telecentricity? | 3 · Telecentricity |
| Why is spherical aberration "third order" but Zernike n = 4? | 8, 12 |
| How are aberrations corrected? | 17 (9 · a preview) |
| What does each Zernike term do to the image? | 11 · What each aberration does to the image |
| How do the PSF, MTF and Strehl ratio follow from the wavefront? | 13 |
| Why can stopping down sharpen an image, and when does it stop helping? | 14 |
| How much light does an objective collect, and why is brightness ∝ NA⁴/M²? | 20 · NA, The equations |
| What is an infinity-corrected objective, and what does the tube lens do? | 20 · Infinity-corrected objectives |
| How do Köhler illumination and beam homogenizers give an even field? | 20 · Köhler, Beam homogenizers |
| How do confocal, light-sheet and two-photon microscopes section a sample? | 21 |
| What is a lattice light-sheet microscope, and when does it beat an ordinary light sheet? | 21 · Lattice light-sheet |
| Which test slide should I use: USAF 1951, sector star, grid, Ronchi or Richardson, and what does each tell me? | 15 · Test targets, Which slide for which question |
| How do aberrations matter in space telescopes like Hubble, JWST and Roman? | 22 |
| How does a telescope work: lenses or mirrors, eyepieces, focusing, why stars twinkle? | 22 |
| How do field of view, magnification, working distance, NA and resolution relate? | 18 · Field of view, Working distance, Spec table |
| Does a longer focal length mean a smaller field of view, or a longer working distance? | 18 · Field of view |
| What is the difference between depth of field and depth of focus? | 18 · Depth of field and depth of focus |
| How do aperture, exposure time, f-number and ISO set brightness and depth of field? | 18 · Exposure |
| What is the crop factor, and what are the sensor formats? | 18 · Sensor formats |
| How do telephoto and macro lenses work? | 18 · Telephoto and macro |
| How many pixels per resolved spot? What is the Nyquist rate, and what happens when you undersample? | 19 · Pixels per spot, Sampling theorem; 20 · Nyquist |
| How do pixel size, noise and dynamic range trade off? | 19 · Noise, Dynamic range |
| How does a diffraction grating work, what are its orders, and what does a blazed grating or a DMD do? | 4 |
| Why does light spread through a slit (Huygens' principle)? | 4 · Huygens' principle |
| How do I read a ray fan (ray-intercept curve), and what are tangential and sagittal errors? | 10 |
| Two lenses have the same resolution; why do their images differ? | 13 · MTF versus resolution |
| How do aspheric and cylindrical lenses work? | 16 |
| How does an engineer correct or compensate each aberration? | 17 |
| What are event cameras, rolling shutters and other sensor types? | 19 · Other kinds of sensor |
| Where does an image form, and is it real or virtual? | 2 |
| What do front, back and effective focal length mean? | 2 · Three distances that get called “focal length” |
| Why do two beams make fringes, and what is coherence? | 5 |
| How do polarizers and wave plates differ? | 6 |
| Power, irradiance, radiance: what does "bright" mean? What is étendue? | 7 |
| How small can a laser beam be focused, and what are M² and the Rayleigh range? | 7 |
| How are aberrations measured (star test, interferometer, Shack–Hartmann sensor)? | 15 |

## The learning layer (Learn optics)

### How a chapter is read

- **One section at a time.** A chapter opens on its first section, with a bar that shows where you are and Back and
  Next buttons. **Whole page** shows everything at once; the choice is remembered.
- **Guided lessons.** The 28 ideas that newcomers most often stumble over (wavefront error, pupils, gratings, W₁₃₁,
  MTF, sampling, noise, Köhler illumination, the confocal pinhole, light sheets, test targets and others) are taught step by step: one change to one
  figure per step, a slider where it helps, and a short question to test the idea. Arrow keys move between steps.
- **Try this.** Each free-play lab comes after a short list of what to do and what to notice.
- **Folded extras.** Reference tables and side topics are closed until you open them.
- Search, glossary terms and the "Easily confused" pages open the right section directly.

### Chapters

| # | Chapter | Inside |
|---|---|---|
| | **Foundations** | |
| 1 | Light, rays and wavefronts | Models of light; rays and wavefronts; optical path length in a glass slab and in graded-index media, with a ray tracer that shows equal optical paths at focus; PV versus RMS error; geometric versus wave optics |
| 2 | Lenses and images | Refraction and dispersion; finding the image with principal rays; real versus virtual images; lateral, longitudinal and angular magnification with a wiggling-object lab, and a which-magnification-when table; front, back and effective focal length |
| 3 | Apertures, pupils and f-number | Aperture stop and field stop; marginal and chief rays; meridional (tangential) and sagittal planes in 3D, with the two line foci of astigmatism; the pupil as a flat disk; NA and f-number; which f and which D; telecentricity, animated |
| | **Light as a wave** | |
| 4 | Diffraction, Huygens' principle and gratings | Huygens wavelets and the Fresnel number; one, two and N slits as a live wave field; the grating equation, orders, dispersion and resolving power; blazed gratings and groove profiles; coherent versus incoherent illumination; the DMD as a 2D blazed grating |
| 5 | Interference and coherence | Adding fields before squaring; a Michelson interferometer with a laser, an LED and white light; temporal versus spatial coherence; thin films and anti-reflection coatings; coherent versus incoherent imaging |
| 6 | Polarization | Linear, circular and elliptical light; polarizers and Malus's law; wave plates; Brewster's angle; when polarization matters for imaging |
| 7 | Light sources and laser beams | Laser versus LED; power, irradiance, intensity and radiance; étendue; Gaussian beams, the waist and the Rayleigh range; beam-width definitions and M²; how much of a lens to fill |
| | **Describing aberrations** | |
| 8 | What does aberration order mean? | Taylor expansions; ray order, wavefront degree and Zernike order, counted with tokens; the five numbering systems |
| 9 | Seidel aberrations | The primary wavefront polynomial term by term; why aberrations vanish on axis; a preview of how each term is corrected |
| 10 | Reading ray-intercept curves | Ray fans built ray by ray; tangential and sagittal fans; the signature of each aberration with spot diagrams, PSFs and a quiz; focus and best focus; a real design plot with color; OPD fans versus ray fans |
| 11 | Zernike polynomials from first principles | Radial × angular construction; a gallery of each aberration's PSF and image; the pyramid; orthogonality; fitting; normalization and numbering conventions |
| 12 | Seidel versus Zernike | One wavefront, two descriptions; exact decompositions; how pupil normalization changes the coefficients |
| | **Image quality** | |
| 13 | From wavefront to PSF, MTF and image | The full imaging chain; same RMS but different images; resolution criteria; detector sampling; where the scalar model stops |
| 14 | Aperture, diffraction and aberration trade-offs | Why stopping down sharpens and then blurs; how each term scales with aperture; the best aperture |
| 15 | Measuring aberrations and image quality | Which method answers which question; the star test, the knife edge, the interferometer, the Shack–Hartmann sensor, phase retrieval and the slanted-edge MTF, most with a lab; test targets (USAF 1951, sector star, Ronchi ruling, distortion grid, concentric circles, slanted edge, beads, stage micrometer, Richardson slide): a guided lesson, nine slides under one simulated microscope with faults to switch on, a chooser with pros and cons, and a find-the-fault game |
| | **Designing optical systems** | |
| 16 | Lens types: spherical, aspheric, cylindrical and more | Spherical aberration of a spherical singlet (animated exact ray trace); the asphere sag equation and conic family; an aspheric-singlet lab with RMS spot versus k and a best-k search; one asphere versus several spheres; how aspheres are made; cylindrical lenses, line foci and crossed cylinders (Gaussian-beam footprint lab), toric lenses and diode-beam circularization; a gallery of other types; which lens when |
| 17 | Correcting aberrations: the engineer's toolbox | The design loop; bending, splitting, stop shift, symmetry, glass choice, field flatteners, aspheres, balancing and vignetting, each with a lab; a per-aberration playbook; optimization; tolerancing; adaptive optics, correction collars and software correction |
| 18 | Specifying an imaging system | Field of view versus focal length, sensor and distance; working distance; a specification table for standard objectives (WD, field, resolution, depth of field, pixel at the sample, brightness); depth of field versus depth of focus; aperture, exposure time and ISO in a rendered scene; sensor formats and crop factor; telephoto designs, perspective and macro lenses |
| 19 | Image sensors: pixels, sampling and noise | Inside a pixel (QE, full well, read noise, gain, bit depth) and typical sensors; pixel size versus optical resolution with a Siemens star and the system MTF; the sampling theorem, aliasing and a zone plate; shot, read and dark noise and binning; dynamic range and the ADC |
| | **Applications** | |
| 20 | The microscope: light, objectives and pixels | The journey of a fluorescence photon; epi-fluorescence and filter cubes; NA, light collection and brightness; reading an objective; infinity optics and tube lenses; Köhler illumination; beam homogenizers; detectors; Nyquist sampling |
| 21 | Microscopy methods: from confocal to super-resolution | One- and two-photon excitation; microscope types; the confocal pinhole; light sheets; lattice light-sheet; femtosecond lasers, dispersion and peak power; label-free contrast; FRET and BRET; super-resolution; deconvolution; adaptive optics; miniscopes |
| 22 | Telescopes: from the ground to space | In four parts and twelve steps, each demo with step-by-step instructions. How a telescope forms an image: light collection, lenses versus mirrors, a cutaway of four typical telescopes (every lens and mirror, focus, eyepieces, collimation), and mirror designs as Seidel bookkeeping (Cassegrain, Ritchey–Chrétien, three-mirror anastigmat). What limits the image: diffraction spikes (build a spider strut by strut; why Hubble shows 4, Webb 8 and Roman 12), the atmosphere (live turbulence, adaptive optics), seeing versus diffraction, and the wavefront error budget (Strehl, Maréchal). Space telescopes: Hubble's spherical aberration, phasing JWST's 18 segments, Roman's field-dependent PSF and weak lensing, coronagraphs and deformable mirrors. Ends with a summary map and check-yourself questions. |

Every chapter has:

- **Three depths:** Intuition, Mathematics and Advanced. The higher depths add equations, derivations and
  worked numbers.
- **Interactive figures and labs** computed with the same engine as the workspace, plus tables that
  summarize trade-offs and typical values.
- **Honest labels:** each result is tagged as an exact relation, a physical approximation, a numerical
  result or an illustration.
- **Goals, an outline and a self-check:** what you will be able to do, which chapters it builds on, a
  page outline that follows your scrolling, and questions at the end.
- **References** to standard texts.
- **Explore in workspace,** a button that loads a matching configuration. A banner then lets you restore
  your previous configuration.

### Around the chapters

- **Overview: the families of optics.** Paraxial, ray, scalar wave, Fourier, electromagnetic and quantum optics, and which
  one a problem needs. It includes one slit-diffraction experiment answered five ways, a 1D Maxwell (Yee)
  simulation, crossing beams (why two light beams pass through each other unchanged although they form
  fringes where they overlap: superposition, and energy redistributed rather than exchanged), and a short
  look at nonlinear optics.
- **What does "order" mean?** Its own page and Chapter 8 share one interactive picture.
  Each Seidel term is drawn as tokens: one for each power of the field H and of the pupil ρ. Three buttons
  count the tokens three ways:
  - Every power of H and ρ gives the wavefront degree: 4 for all five terms.
  - The slope ∂/∂ρ uses up one ρ, leaving the ray-aberration order: 3 for all five, hence "third order".
  - With the object point fixed, only the powers of ρ count. This is the Zernike radial order: 4, 3, 2, 2, 1.

  A disclosure adds the azimuthal order m and the OSA, Noll and Fringe indices.
- **Easily confused.** Twenty-five sets of ideas that look or sound alike, drawn side by side with the
  differences in a table and one practical test to tell them apart. A picture quiz checks whether you can.
- **Site search.** Ctrl/⌘ K finds chapters, sections, glossary terms, comparisons and questions.
- **Common questions.** Twenty-four questions that often trip people up, each answered with a figure and
  a live demonstration. Examples: "Is third-order Seidel the same as Zernike n = 3?", "Which focal length
  and which diameter go into N = f/D?", "What is the difference between depth of field and depth of
  focus?", "Do smaller pixels always give a sharper image?" and "Does raising the ISO make the sensor more
  sensitive?"
- **Optics games.** Ten replayable games, each at Beginner, Intermediate and Advanced level. Six are arcade games played in real time with the mouse, keyboard or touch:
  - **Snell shooter:** aim a laser through water, glass blocks, prisms and a lens at moving targets; at Advanced the only ways past the wall are total internal reflection (a right-angle prism and a light pipe) or a periscope mirror.
  - **Seidel detective:** aberrations keep creeping into a telescope; recognize the culprit from the live diffraction image of a star and cancel it with correction pads (defocus, astigmatism, coma, spherical), like adaptive optics.
  - **Achromat runner:** keep every color focused on a moving camera by setting the lens power and the crown/flint balance of a doublet made of real Schott glasses; glasses get swapped, and at Advanced the secondary spectrum decides which pair wins.
  - **Buzz beam:** the buzz-wire game with a laser beam as the wire: steer a ring along a folded Gaussian beam without touching it, through a lens relay, a ×3 beam expander and a tight focus (the beam width comes from ABCD propagation).
  - **Image catcher:** slide the screen to where a lens forms the image and snap it before the subject leaves; subjects inside the focal length need a "magnifier" call instead. The reveal draws the principal rays.
  - **Phased-array defender:** steer the beam of an antenna array by its phase step and burn falling meteors, in a live interference field; more antennas narrow the beam, and wide spacing adds grating lobes that can hit your own satellites.

  Four are challenges that ask for a decision before showing the answer:
  - **Name that blur:** identify the aberration from the point image, the blurred star target, or a mix of two. Missed aberrations come back more often.
  - **Find the stop:** pick the aperture stop of a two-lens system and click where the pupils are; the pupil builder then constructs the answer.
  - **Focus in few shots:** bracket the focus with a few pictures of a star, with defocus, spherical aberration and astigmatism; the reveal shows the Strehl curve, the paraxial and the best focus.
  - **Photon budget:** resolve two fluorescent spots before they bleach by choosing the objective, the camera, the exposure and the power.

  Best scores are kept in `localStorage`.
- **Glossary.** 225 terms, searchable from the top bar on every page. Each entry has a plain explanation,
  a formal definition, equations, a figure where useful, misconceptions, related terms, its chapter and an
  experiment. Underlined terms in the lessons and in the workspace module introductions open it. Many
  entries have an animation: orthogonality (perpendicular arrows, then a sweep that adds up the product of
  two pupil shapes), gradient, convolution, Fourier series, pupil autocorrelation, superposition,
  interference, coherence, conic surfaces, cylindrical and Fresnel lenses, event cameras and rolling
  shutters.
- **Equation inspector.** In the equations, any variable, exponent, coefficient or whole term can be
  hovered or clicked (or selected with the keyboard) to show its meaning and a linked visualization. For
  example, select ρ³ in W₁₃₁Hρ³cosθ.
- **Contextual help.** The **?** on each workspace panel opens a drawer that covers:
  - what the panel shows, and how to read its axes and colors;
  - the model, and what changes the result;
  - misconceptions and limitations;
  - links to chapters, glossary terms and experiments.

  Where useful, the drawer also shows values from the current configuration. **Learn the physics** in the
  top bar opens the chapter for the current module.
- **Learning companion.** A collapsible panel on the right of the workspace, collapsed by default below
  1280 px. It explains configuration A or B from the values just computed:
  - the regime: diffraction-limited, moderately aberrated or aberration-dominated;
  - the diffraction scale and the largest Zernike contribution;
  - whether the Maréchal approximation applies.

  After each change it lists the inputs that changed, the results that changed (with factors), the
  results that stayed the same, and why. The explanations are generated deterministically from the engine
  results (`src/learn/companionLogic.ts`); no external service is used.
- **Welcome and guided tour.** On a first visit, a welcome dialog offers a 10-step tour of the real
  workspace, the Fundamentals, or the workspace directly. The tour goes from a perfect pupil to defocus,
  spherical aberration, its Zernike decomposition, balancing, stopping down and an A/B comparison. Each
  step highlights its panel, waits for you to make the change (or makes it for you), and explains the
  result. On exit it offers to restore your configuration. Progress is remembered in `localStorage`.

<p>
  <img src="docs/screenshots/4-equation-inspector.png" alt="Equation inspector" width="48%">
  <img src="docs/screenshots/6-learning-companion.png" alt="Learning companion" width="48%">
</p>

## The workspace and modules

The top bar has five entries, in the order a newcomer would use them: **Learn optics** (the ideas) → **Workspace** (one lens, every view) → **Labs** (eight focused tools, one topic each) → **Experiments** (test yourself), plus **Compare A/B** at any time. Hovering an entry says what it is for and where it sits in that path. The **Labs** menu groups the tools in the same order as the chapters and says which chapter each one goes with. On the right, the help buttons (**Learn the physics** for the current page, **Glossary**, **Tour**) are kept apart from the configuration controls (**Config A / B**, **File**), which are hidden on the Learn pages, where they do nothing.

| Entry | What it shows |
|---|---|
| **Learn optics** | The Fundamentals described above: chapters, overview, easily confused ideas, common questions, games and glossary. |
| **Workspace** | Opens with a short start-here guide (pick a starting aberration, change one thing, watch what it does) and an **Essentials** view of five panels: optical system, wavefront, PSF, MTF and image. **All panels** shows twelve linked panels: optical system, entrance and exit pupil, 2D and 3D wavefront, Seidel and Zernike coefficients, PSF, PSF profiles and encircled energy, through-focus, MTF, image formation and performance metrics. Drag panel headers to rearrange them, expand any panel to full screen, and export each one as PNG or SVG. |
| *Labs: apertures and pupils* | |
| **Aperture · NA · f/#** | A paraxial lab: choose what is held constant; infinite and finite conjugates; stop, entrance pupil and exit pupil; when NA ≈ 1/(2N) holds. |
| *Labs: describing aberrations* | |
| **Seidel & field** | Primary terms plus 6th- and 8th-degree terms; a draggable field map of PSFs; ray fans. |
| **Zernike** | A pyramid up to n = 10 (extendable). For each term: its equation, radial and angular parts, Noll, OSA and Fringe indices, 3D view, PSF and MTF. Also combining terms, an orthogonality demo, progressive reconstruction, and a normalized/unnormalized toggle. |
| **Pupil shapes** | Circular, annular, rectangular, elliptical, vignetted, segmented, Gaussian and uploaded masks. For each: its PSF and MTF, the Gram matrix of the Zernikes over it, and a Gram–Schmidt orthonormal basis. |
| **Seidel ↔ Zernike** | Why the two descriptions differ (e.g. ρ⁴ = ⅙Z₄⁰ + ½Z₂⁰ + ⅓Z₀⁰), with an animated removal of piston and defocus. |
| **Aperture scaling** | A fixed physical wavefront versus fixed normalized coefficients; how the Zernike decomposition changes with aperture size and decenter. |
| *Labs: image quality* | |
| **Image formation** | USAF 1951 target, Siemens star, points, grid, beads, neurons, a photo, or your own image. Optional detector integration, three-wavelength RGB imaging, and field-dependent PSFs. |
| **Diffraction vs aberration** | Sweeps the pupil diameter of a fixed lens and finds the best aperture by MTF, Strehl ratio, FWHM or EE80. |
| **Experiments** | Twelve guided experiments: predict, set up, change the parameters, then read the explanation. |
| **Compare A/B** | Two configurations side by side, on common scales. Hovering the Config A / Config B switch in the top bar explains the two configurations and summarizes what each holds. |

Configurations A and B are edited from the top bar. The **File** menu does the following:

- saves and loads a configuration as JSON;
- copies a share URL with the configuration in its hash;
- exports the coefficients (CSV), the wavefront and PSF arrays (`.npy` or CSV), and the MTF (CSV).

## Conventions

All conventions and model assumptions are in [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md). In brief:

- **Zernike polynomials:** OSA/ANSI ordering, θ measured counter-clockwise from +x. A normalized
  coefficient equals its RMS contribution; an unnormalized coefficient equals the value at the pupil edge.
- **Classical terms:** Hopkins W<sub>klm</sub> H<sup>k</sup>ρ<sup>l</sup>cos<sup>m</sup>φ in vector form.
  W220 is the sagittal field curvature.
- **Wavefront and ray errors:** OPD is in µm. The transverse ray error is ε = −∇<sub>ρ</sub>W / NA′.
- **Diffraction:** scalar Fourier optics. Exact Debye defocus is used through focus. PSFs are normalized to
  unit energy, and the Strehl ratio is relative to the same pupil without aberration.
- **Paraxial model:** a thin lens with a separate stop, either aplanatic (sine condition) or a flat thin
  lens. It is a schematic, not a ray-traced lens design.
- **Lesson formulas** (Chapters 18–20): first-order thin-lens and paraxial relations unless a figure says
  otherwise. Catalog values for objectives and sensors are representative, not taken from one manufacturer.

## Code layout

```
src/engine/        pure TypeScript numerics: FFT/MFT, Zernike, quadrature, classical terms,
                   pupil, paraxial, wavefront, Fourier optics, metrics, imaging, test targets
src/worker/        Web Worker entry, heavy tasks, and the client (latest-request-wins channels)
src/state/         zustand store (configurations A/B, layout, URL sharing) and the bundle hook
src/viz/           canvas heatmaps, SVG line plots, Three.js surface, bar chart, exporters
src/ui/            shared controls (sliders, panels, KaTeX, info tips)
src/modules/       one file per tab
src/learn/         Fundamentals: lesson kit, glossary, equation inspector, panel help,
                   common questions, figures, section index, chapter quizzes, site search, learning companion, welcome dialog and tour
src/learn/chapters/  the twenty-two chapters; index.ts sets their order and numbers
src/learn/basics/  labs for images, interference, polarization, beams and measuring
src/learn/lookalikes/  the "Easily confused" comparisons, their drawings and the quiz
src/learn/walks/   the guided lessons, their player and physics, and the "Try this" lists
src/learn/micro/   microscopy labs (Chapters 20 and 21) and their physics
src/learn/*.tsx    other lesson labs: optical path, f-number, telecentricity, Zernike gallery,
                   aberration correction, field of view, depth of field, exposure, camera
                   lenses, image sensors, lens types (lensMath.ts holds the shared first-order
                   formulas; lensTypes.ts the exact aspheric ray trace)
tests/             numerical validation and interaction tests
```

The engine has no UI dependencies. Every heavy computation runs in a Web Worker, so the interface stays
responsive.

## Validation

The test suite (`npm test`, 410 tests) checks the numbers, not only that the pages render.

`tests/engine.test.ts` compares the numerics with analytic results:

- **Zernike polynomials:** index conversions; the radial recurrence against the explicit formula up to
  n = 20; orthonormality to 1e-12; and the exact Seidel-to-Zernike decompositions.
- **Diffraction:** the Airy pattern and the analytic diffraction-limited MTF; how FWHM scales with λ and
  NA; the Strehl ratio, exact for pure defocus and close to the Maréchal estimate.
- **Through focus and sampling:** the sinc² axial intensity through focus, and convergence of the PSF as
  sampling increases.
- **Scaling and signs:** aperture scaling (R<sup>l</sup>) and decentered subapertures; consistent tilt signs.
- **Other:** energy conservation in convolution; paraxial relations; and the Gram matrix of an annulus with
  its Gram–Schmidt basis.

`tests/microscopy.test.ts` covers the microscopy physics:

- light collection (NA²/4n²) and brightness ∝ NA⁴/M²;
- reading an objective's markings;
- GRIN pitch;
- Nyquist sampling of two points;
- label-free contrast;
- deconvolution against a naive inverse filter;
- adaptive-optics Strehl ratio and Shack–Hartmann spots;
- Köhler illumination;
- the confocal pinhole and light-sheet scalings, and lattice light sheets against Gaussian ones;
- two-photon pulses, FRET distances, super-resolution scalings and detector SNR.

`tests/targets.test.tsx` photographs the nine test targets with the simulated microscope and reads the photos:

- the slanted edge and the star must return the true MTF of the pupil, and the grid the true distortion and pixel size;
- the statements about which slide shows which fault are compared with the simulation.

`tests/opticsOverview.test.ts` checks the slit-diffraction limits and the Yee simulation (speed c, the
Fresnel reflection, and slowing to c/n).

`tests/learn.test.ts` and `tests/learn-ui.test.tsx` (jsdom) cover the learning layer:

- **Links:** every glossary link and related term resolves, and every confusion has a figure.
- **Chapters:** all twenty-two chapters have an Explore button, references and depth levels, and the section
  index matches the sections on each page.
- **Basics** (`tests/basics.test.ts`): the physics behind the image, interference, polarization, beam and
  measuring labs.
- **Guided lessons** (`tests/walks.test.tsx`): the physics behind them, and every step of every lesson with its sliders
  at both ends.
- **Lesson physics:**
  - graded-index rays refocus with equal optical paths;
  - the thin-lens field of view, depth of field, hyperfocal distance and exposure value;
  - the objective table;
  - pixel MTF, aliasing, SNR and dynamic range;
  - (`tests/lensTypes.test.ts`) the asphere sag equation, the exact conic ray trace, the perfect
    ellipsoid (k = −1/n²) and hyperboloid (k = −n²), the best-k search and cylindrical-lens footprints;
  - the lens-bending optima and achromat focal powers (Sellmeier data);
  - (`tests/mtfResolution.test.ts`) valid MTFs built from real PSFs that cross the threshold at the same
    frequency, limiting resolution and MTF50, the pixel-sinc cascade, and rendered-image contrast against
    the MTF;
  - (`tests/diffraction.test.ts`) the grating equation and which orders exist, dispersion and resolving
    power, N-slit peaks and missing orders, blaze envelopes and groove-profile efficiencies (40.5% for a
    binary π phase grating), incoherent broadening, Fresnel integrals, DMD order selection, and the 4f filtering of DMD patterns
    (Parseval, 25% and 1/π² in orders 0 and ±1 of 50% bars, cos² fringes at half the period with ±1 only);
  - (`tests/rayFans.test.ts`) every fan against the analytic derivative of each Seidel term, coma's 3:1
    ratio, best focus for spherical aberration (−4/3 W040 for the smallest RMS spot) and the color model;
  - (`tests/correcting.test.ts`) surface Seidel sums against Welford's thin-lens formulas, the stop-shift
    equations, power splitting, the Petzval sum, a symmetric pair canceling coma and distortion, the
    optimizer and the Monte Carlo statistics;
  - homogenizer uniformity.
- **Games:** the pupil builder (marginal and chief rays through the pupils, telecentric cases); every
  challenge's round generator; best focus with spherical aberration; and the photon-budget trade-offs.
  `tests/arcade.test.ts` checks the arcade physics: the 2D ray tracer against Snell's law, total internal
  reflection and mirrors; that every Snell shooter target can be reached (and, at Advanced, not by a
  straight shot); the real-time PSF against the Strehl ratio; and the glass indices, Abbe numbers and
  achromat condition, with every Achromat runner level winnable and no singlet scoring.
  `tests/arcade2.test.ts` checks the Gaussian beam waist λf/(πw) and that every Buzz beam ring fits; the
  thin-lens equation, magnification and blur spot, with every subject's real image on the screen rail;
  and the array factor's steering, beam width and grating lobes.
- **Glossary figures** (`tests/glossaryViz.test.ts`): normalized Zernikes are orthonormal under the
  quadrature used by the animated orthogonality figure, ⟨ρ², ρ⁴⟩ = 1/4, and the conic sag.
- **Sensor types** (`tests/sensorTypes.test.ts`): CCD and CMOS readout timing, rolling-shutter row
  times, the event-pixel model (exact event times, ON/OFF balance, rate |∇L·v|/C), EMCCD SNR,
  time-of-flight depth and polarization.
- **Crossing beams** (`tests/crossingBeams.test.ts`): total − B equals A, the fringe period
  λ/(2 sin(θ/2)), the fringe-averaged intensity I₁ + I₂, power conserved through the overlap and in
  each beam, no fringes for perpendicular polarizations, and the linearity of the 1D Maxwell solver.
- **Interface:** panel help coverage, the Seidel classification, the equation inspector (hover, pin,
  keyboard), the help drawer, and every tour step (including "do it for me", card placement and restoring
  the configuration on exit).

`tests/companion.test.ts` checks the learning companion's explanations, and `tests/testImages.test.ts`
checks the built-in test targets.

## Limits

- **Scalar diffraction.** The model applies the aplanatic (cos θ)<sup>−1/2</sup> apodization but has no
  vector or polarization effects, so it is approximate above NA ≈ 0.6.
- **Field dependence.** Within an isoplanatic patch, image formation is a convolution. With
  "field-dependent PSF" turned on, the PSF is interpolated piecewise across the field (Nagy–O'Leary).
- **No lens surfaces.** Aberrations are specified directly as coefficients; no surfaces are traced.
  The lens-bending and achromat lessons use thin-lens third-order formulas.
- **Simplified lesson models.** Some lesson scenes are illustrations computed from the right physics with
  simplified models: the exposure photograph, the homogenizer profiles and the microscope images. Each one
  is labeled as such on the page.
