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

Then open the address Vite prints (by default http://localhost:5173).

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Numerical validation tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Static build in `dist/`. It can be served from any folder, because asset paths are relative. |

## Modules

| Tab | What it shows |
|---|---|
| **Workspace** | Twelve linked panels: optical system, entrance/exit pupil, 2D and 3D wavefront, Seidel and Zernike coefficients, PSF, PSF profiles and encircled energy, through-focus, MTF, image formation and performance metrics. Drag panel headers to rearrange them, expand any panel to full screen, and export each one as PNG or SVG. |
| **Seidel ↔ Zernike** | Why the two descriptions differ (e.g. ρ⁴ = ⅙Z₄⁰ + ½Z₂⁰ + ⅓Z₀⁰), with an animated removal of piston and defocus. |
| **Zernike** | Pyramid up to n = 10 (extendable). For each term: its equation, radial and angular parts, Noll/OSA/Fringe indices, 3D view, PSF and MTF. Also combining terms, an orthogonality demo, progressive reconstruction, and the normalized/unnormalized toggle. |
| **Seidel & field** | Primary terms plus 6th- and 8th-degree terms; a draggable field map of PSFs; ray fans. |
| **Aperture · NA · f/#** | Paraxial lab: choose what is held constant; infinite and finite conjugates; stop, entrance pupil and exit pupil; when NA ≈ 1/(2N) holds. |
| **Aperture scaling** | Fixed physical wavefront versus fixed normalized coefficients; how the Zernike decomposition changes with aperture size and decentre. |
| **Pupil shapes** | Circular, annular, rectangular, elliptical, vignetted, segmented, Gaussian and uploaded masks. For each: its PSF and MTF, the Gram matrix of the Zernikes over it, and a Gram–Schmidt orthonormal basis. |
| **Diffraction vs aberration** | Sweep the pupil diameter of a fixed lens and find the best aperture by MTF, Strehl, FWHM or EE80. |
| **Image formation** | USAF, Siemens star, points, grid, beads, neurons, a photo, or your own image. Optional detector integration, three-wavelength RGB imaging, and field-dependent PSFs. |
| **Experiments** | Twelve guided experiments: predict, set up, change the parameters, then read the explanation. |
| **Compare A/B** | Two configurations side by side on common scales. |

Two configurations, A and B, are edited from the top bar. The **File** menu saves and loads JSON,
copies a share URL with the configuration in the hash, and exports the coefficients (CSV), the
wavefront and PSF arrays (`.npy`/CSV) and the MTF (CSV).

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
tests/        numerical validation
```

The engine has no UI dependencies. Every heavy computation runs in a Web Worker, so the interface
stays responsive.

## Validation

`tests/engine.test.ts` checks the numerics against analytic results:

- **Zernike polynomials:** index conversions; the radial recurrence against the explicit formula up to n = 20; orthonormality to 1e-12; and the exact Seidel-to-Zernike decompositions.
- **Diffraction:** the Airy pattern and the analytic diffraction-limited MTF; how FWHM scales with λ and NA; Strehl exact for pure defocus and close to the Maréchal estimate.
- **Through focus and sampling:** the sinc² axial intensity through focus, and convergence of the PSF as sampling increases.
- **Scaling and sign conventions:** aperture scaling (R<sup>l</sup>) and decentred subapertures; consistent tilt signs.
- **Other:** energy conservation in convolution; paraxial relations; and the Gram matrix of an annulus with its Gram–Schmidt basis.

## Limits

- The model uses scalar diffraction. It applies the aplanatic (cos θ)<sup>−1/2</sup> apodization, but no vector or polarization effects, so it is approximate above NA ≈ 0.6.
- Image formation within an isoplanatic patch is a convolution. With "field-dependent PSF" turned on, the PSF is interpolated piecewise across the field (Nagy–O'Leary).
- Aberrations are specified directly as coefficients; no lens surfaces are traced.
