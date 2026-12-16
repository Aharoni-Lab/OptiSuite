# Optical Aberration Playground

An interactive web app for learning and checking how optical aberrations work. It links the
classical (Seidel / Hopkins) and Zernike descriptions of a wavefront to the ray picture, the
diffraction PSF, the MTF and the simulated image, all computed live from one pupil function.

This is part of OptiSuite but separate from the USAF readers: it measures nothing. It is a
teaching and sanity-check tool for the optics behind the measurements.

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

This starts a local server on your own computer and prints its address, usually `http://localhost:5173/`.
Open that address in a browser on the same computer while the command is still running. It is not a
public web page: it does not work from GitHub, and it stops working once you stop `npm run dev`
(Ctrl+C). If port 5173 is busy, Vite picks the next free port, so use the address it prints.

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Numerical validation tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Static build in `dist/`. It can be served from any folder, because asset paths are relative. |

## Modules

| Tab | What it shows |
|---|---|
| **Learn optics** | Fundamentals: the interactive textbook, common confusions and the glossary (see below). |
| **Workspace** | Twelve linked panels: optical system, entrance/exit pupil, 2D and 3D wavefront, Seidel and Zernike coefficients, PSF, PSF profiles and encircled energy, through-focus, MTF, image formation and performance metrics. Drag panel headers to rearrange them, expand any panel to full screen, and export each one as PNG or SVG. |
| **Seidel ↔ Zernike** | Why the two descriptions differ (e.g. ρ⁴ = ⅙Z₄⁰ + ½Z₂⁰ + ⅓Z₀⁰), with an animated removal of piston and defocus. |
| **Zernike** | Pyramid up to n = 10 (extendable). For each term: its equation, radial and angular parts, Noll/OSA/Fringe indices, 3D view, PSF and MTF. Also combining terms, an orthogonality demo, progressive reconstruction, and the normalized/unnormalized toggle. |
| **Seidel & field** | Primary terms plus 6th- and 8th-degree terms; a draggable field map of PSFs; ray fans. |
| **Aperture · NA · f/#** | Paraxial lab: choose what is held constant; infinite and finite conjugates; stop, entrance pupil and exit pupil; when NA ≈ 1/(2N) holds. |
| **Aperture scaling** | Fixed physical wavefront versus fixed normalized coefficients; how the Zernike decomposition changes with aperture size and decenter. |
| **Pupil shapes** | Circular, annular, rectangular, elliptical, vignetted, segmented, Gaussian and uploaded masks. For each: its PSF and MTF, the Gram matrix of the Zernikes over it, and a Gram–Schmidt orthonormal basis. |
| **Diffraction vs aberration** | Sweep the pupil diameter of a fixed lens and find the best aperture by MTF, Strehl, FWHM or EE80. |
| **Image formation** | USAF, Siemens star, points, grid, beads, neurons, a photo, or your own image. Optional detector integration, three-wavelength RGB imaging, and field-dependent PSFs. |
| **Experiments** | Twelve guided experiments: predict, set up, change the parameters, then read the explanation. |
| **Compare A/B** | Two configurations side by side on common scales. |

Two configurations, A and B, are edited from the top bar. The **File** menu saves and loads JSON,
copies a share URL with the configuration in the hash, and exports the coefficients (CSV), the
wavefront and PSF arrays (`.npy`/CSV) and the MTF (CSV).

## Fundamentals and help

The app also teaches the physics, for readers new to aberrations. The advanced workspace is unchanged.

- **Learn optics (Fundamentals).** Eight interactive chapters, each built on the same engine:
  1. light, rays and wavefronts;
  2. apertures and pupils;
  3. what aberration order means;
  4. Seidel aberrations;
  5. Zernike polynomials from first principles;
  6. Seidel versus Zernike;
  7. from wavefront to PSF, MTF and image;
  8. aperture, diffraction and aberration trade-offs.

  Each chapter offers three depths (Intuition, Mathematics, Advanced). Every result is labeled as an exact relation, a physical approximation, a numerical result or an illustration. Each chapter gives references and has an **Explore in workspace** button that loads its configuration; the previous configuration can be restored from the banner that appears.
- **What does "order" mean?** The landing page, its own page and Chapter 3 share one interactive picture. Each Seidel term is drawn as tokens: one for each power of the field H and of the pupil ρ. Three buttons count them three ways. Every term and ρ: the wavefront degree, 4 for all five. After the slope ∂/∂ρ uses up one ρ: the ray-aberration order, 3 for all five, hence "third order". Only the ρ powers, with the object point fixed: the Zernike radial order, 4, 3, 2, 2, 1. A disclosure adds the azimuthal order m and the OSA, Noll and Fringe indices.
- **Equation inspector.** In the equations, any variable, exponent, coefficient or whole term can be hovered or clicked (or selected with the keyboard) for its meaning and a linked visualization. For example, select ρ³ in W₁₃₁Hρ³cosθ.
- **Common confusions.** Fifteen questions (e.g. "Is third-order Seidel the same as Zernike n = 3?", "Why can two wavefronts give the same PSF?"), each answered with a live demonstration.
- **Glossary.** About 50 terms, searchable from the top bar on every page. Each entry has a plain explanation, a formal definition, equations, misconceptions, related terms, its chapter and an experiment. Underlined terms in the lessons open it.
- **Contextual help.** The **?** on each panel opens a drawer describing what the panel shows, how to read its axes and colors, the model, what changes it, misconceptions, limitations, and links to chapters, terms and experiments. Where useful it also shows values from the current configuration. **Learn the physics** in the top bar opens the chapter for the current module.
- **Learning companion.** A collapsible panel on the right of the workspace, collapsed by default below 1280 px. It explains configuration A or B from the values just computed: the regime (diffraction-limited, moderately aberrated, aberration-dominated), the diffraction scale, the largest Zernike contribution, and whether the Maréchal approximation applies. After each change it lists the inputs you changed, the results that changed (with factors), the results that stayed the same, and why. For example, it shows how NA, Airy radius and cutoff scale with the aperture, and why Strehl is unchanged in normalized aperture mode but not in physical mode. It links to the relevant chapters, glossary terms and experiments. The explanations are generated deterministically from the engine's results (`src/learn/companionLogic.ts`, tested in `tests/companion.test.ts`); no external service is used.
- **Welcome and guided tour.** On a first visit, a welcome dialog offers a 10-step guided tour of the real workspace, the Fundamentals, or the workspace directly. The tour goes from a perfect pupil to defocus, spherical aberration, its Zernike decomposition, balancing, stopping down and an A/B comparison. Each step highlights the panel or control it concerns, waits for you to make the change (or do it for you, or skip it), and explains the result. On exit it offers to restore your configuration. The choice, tour completion and visited chapters are remembered in `localStorage`.

## Conventions

All conventions and model assumptions are in [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md). In brief:

- **Zernike polynomials:** OSA/ANSI ordering, θ measured counter-clockwise from +x. A normalized coefficient equals its RMS contribution; an unnormalized coefficient equals the value at the pupil edge.
- **Classical terms:** Hopkins W<sub>klm</sub> H<sup>k</sup>ρ<sup>l</sup>cos<sup>m</sup>φ in vector form. W220 is the sagittal field curvature.
- **Wavefront and ray errors:** OPD is in µm. The transverse ray error is ε = −∇<sub>ρ</sub>W / NA′.
- **Diffraction:** scalar Fourier optics. Exact Debye defocus is used through focus. PSFs are normalized to unit energy, and the Strehl ratio is relative to the same pupil without aberration.
- **Paraxial model:** a thin lens with a separate stop, either aplanatic (sine condition) or a flat thin lens. It is a schematic, not a ray-traced lens design.

## Layout

```
src/engine/   pure TypeScript numerics (FFT/MFT, Zernike, quadrature, classical terms,
              pupil, paraxial, wavefront, Fourier optics, metrics, imaging, test targets)
src/worker/   Web Worker entry, heavy tasks, and the client (latest-request-wins channels)
src/state/    zustand store (configs A/B, layout, URL sharing) and the bundle hook
src/viz/      canvas heatmaps, SVG line plots, Three.js surface, bar chart, exporters
src/ui/       shared controls (sliders, panels, KaTeX, info tips)
src/modules/  one file per tab
src/learn/    Fundamentals: chapters, equation inspector, glossary, panel help,
              common confusions, welcome dialog and guided tour
tests/        numerical validation and interaction tests
```

The engine has no UI dependencies. Every heavy computation runs in a Web Worker, so the interface
stays responsive.

## Validation

`tests/engine.test.ts` checks the numerics against analytic results:

- **Zernike polynomials:** index conversions; the radial recurrence against the explicit formula up to n = 20; orthonormality to 1e-12; and the exact Seidel-to-Zernike decompositions.
- **Diffraction:** the Airy pattern and the analytic diffraction-limited MTF; how FWHM scales with λ and NA; Strehl exact for pure defocus and close to the Maréchal estimate.
- **Through focus and sampling:** the sinc² axial intensity through focus, and convergence of the PSF as sampling increases.
- **Scaling and sign conventions:** aperture scaling (R<sup>l</sup>) and decentered subapertures; consistent tilt signs.
- **Other:** energy conservation in convolution; paraxial relations; and the Gram matrix of an annulus with its Gram–Schmidt basis.

`tests/learn.test.ts` and `tests/learn-ui.test.tsx` (jsdom) cover the learning layer:

- **Links:** every glossary link and related term resolves.
- **Panel help:** every workspace panel and module panel title has a help entry, and the Zernike help answers the five required questions.
- **Chapters:** all eight chapters have Explore buttons, references and depth levels.
- **Classification:** the Seidel table matches the classical classification.
- **Equation inspector:** hover, click to pin, keyboard selection and whole-term selection.
- **Help drawer:** the glossary search and the drawer's back navigation.
- **Tour:** each tour step requires its interaction and is satisfied by "do it for me", the tour card never covers the header of the element it highlights, and exiting restores the configuration and module.

## Limits

- The model uses scalar diffraction. It applies the aplanatic (cos θ)<sup>−1/2</sup> apodization, but no vector or polarization effects, so it is approximate above NA ≈ 0.6.
- Image formation within an isoplanatic patch is a convolution. With "field-dependent PSF" turned on, the PSF is interpolated piecewise across the field (Nagy–O'Leary).
- Aberrations are specified directly as coefficients; no lens surfaces are traced.
