# Mathematical conventions and architecture

Everything the app computes follows the conventions below. They are also exported with every
saved configuration (`assumptions` block) so a result can be reproduced.

## 1. Coordinates

| Symbol | Meaning |
|---|---|
| `ρ, θ` | Normalized pupil coordinates. `ρ = r / R_p` where `R_p` is the pupil radius, so `0 ≤ ρ ≤ 1`. `θ` is measured counter-clockwise from the +x axis. |
| `x_p, y_p` | Cartesian normalized pupil coordinates, `x_p = ρ cos θ`, `y_p = ρ sin θ`. |
| `H`, `ψ` | Normalized field. `H = h / h_max ∈ [0, 1]`, `ψ` is the azimuth of the object point in the field. The field vector is `H⃗ = H (cos ψ, sin ψ)`. |
| `φ = θ − ψ` | Angle between the pupil vector and the field vector. This is the "θ" of textbook Seidel formulas, in which the field is along y. |

Field coordinates and pupil coordinates are separate spaces: `H⃗` says *which* object point is imaged,
`ρ⃗` says *which part of the beam* from that point is considered.

## 2. Wavefront error

`W(ρ⃗; H⃗)` is the optical path difference between the actual wavefront and the reference sphere
centered on the paraxial (Gaussian) image point, stored internally in **micrometers** of OPD.
Displays can show waves at the current wavelength: `W_waves = W_µm / λ_µm`.

The complex pupil function is

    P(ρ⃗) = A(ρ⃗) · exp[ i 2π W(ρ⃗) / λ ]

where `A` is the amplitude transmission (aperture shape, obscuration, vignetting, Gaussian illumination,
optional aplanatic apodization).

### Sign convention

Image-plane field (scalar, Fraunhofer / Debye):

    E(x⃗) ∝ ∬ P(ρ⃗) exp[ +i 2π (NA'/λ) ρ⃗ · x⃗ ] d²ρ

By stationary phase this gives the **transverse ray aberration**

    ε⃗ = −(1/NA') ∇_ρ W        (W and ε in the same length unit)

which is the textbook relation `ε_y = −(R/(n' r_p)) ∂W/∂y_p` with `NA' ≈ n' r_p / R`.
A positive x-tilt coefficient therefore moves the image toward −x. The diffraction PSF and the
geometric spot diagram use the same sign (verified by a unit test).

**Defocus.** A positive focus shift `Δz` moves the observation plane away from the lens. The exact
scalar (angular-spectrum / Debye) defocus OPD is

    W_Δz(ρ) = Δz · ( n' − sqrt(n'² − NA'² ρ²) )

whose paraxial limit is `W020 ρ²` with `W020 = NA'² Δz / (2 n')`.

## 3. Classical (Seidel and higher) aberrations

For a rotationally symmetric system the wavefront can only depend on the three rotational
invariants `H⃗·H⃗ = H²`, `ρ⃗·ρ⃗ = ρ²`, and `H⃗·ρ⃗ = H ρ cos φ`:

    W = Σ W_klm  H^k ρ^l cos^m φ ,   k = 2a + m,  l = 2b + m,  m = c

The **wavefront degree** is `k + l` (powers of field *and* pupil). The transverse ray aberration is
the pupil gradient, so its degree is `k + l − 1`. Hence:

| Wavefront degree | Ray (transverse) order | Name |
|---|---|---|
| 2 | 1 | first order: defocus `W020`, tilt `W111` (magnification), piston `W200` |
| 4 | 3 | third order (Seidel / primary) |
| 6 | 5 | fifth order (secondary) |
| 8 | 7 | seventh order |

Primary (Seidel) wavefront polynomial implemented exactly:

    W = W040 ρ⁴ + W131 H ρ³ cos φ + W222 H² ρ² cos² φ + W220 H² ρ² + W311 H³ ρ cos φ

`W220` is the sagittal field-curvature coefficient, `W220 = W220P + W222/2` with `W220P` the Petzval
term; the tangential focus sits at `W220 + W222`, the medial focus at `W220 + W222/2`. Piston `W000`, tilt `W111` and defocus `W020` are separate,
first-order terms. Coefficients are specified at full field (`H = 1`) and full pupil (`ρ = 1`).

## 4. Zernike polynomials

OSA/ANSI (ISO 24157) ordering and angle convention:

    Z_n^m(ρ, θ) = N_n^m R_n^{|m|}(ρ) · { cos(m θ)   m ≥ 0
                                          sin(|m| θ) m < 0 }

    R_n^m(ρ) = Σ_{s=0}^{(n−m)/2} (−1)^s (n−s)! / [ s! ((n+m)/2 − s)! ((n−m)/2 − s)! ] ρ^{n−2s}

* **Normalized** convention: `N_n^m = sqrt( (2 − δ_{m0}) (n + 1) )`, so that the pupil-average of
  `Z²` is 1 and each coefficient equals the RMS it contributes.
* **Unnormalized** (Fringe-style) convention: `N_n^m = 1`, so each term has unit amplitude at the
  pupil edge (`R_n^m(1) = 1`).

Every coefficient display carries a `[norm]` or `[unnorm]` tag. Converting:
`c_unnorm = c_norm · N_n^m`.

Indices shown for each polynomial: OSA/ANSI `j = (n(n+2)+m)/2` (from 0), Noll (from 1; even j ↔
cos, odd j ↔ sin, ordered by |m|), and Fringe (from 1, `j = (1 + (n+|m|)/2)² − 2|m| + [m<0]`, defined
for the standard 36 terms plus Z37 = Z_12^0). All three use the angle convention above; only the
labels differ, signs of sine terms may differ from tables that measure θ from y.

Radial polynomials are evaluated with the stable recurrence
`R_n^m = ρ (R_{n−1}^{|m−1|} + R_{n−1}^{m+1}) − R_{n−2}^m`, `R_n^n = ρ^n`.

### Exact Seidel → Zernike (unnormalized, φ = θ − ψ)

    ρ⁴            = (1/6) Z₄⁰ + (1/2) Z₂⁰ + (1/3) Z₀⁰
    ρ³ cos φ      = (1/3) Z₃¹(φ) + (2/3) Z₁¹(φ)
    ρ² cos² φ     = (1/2) Z₂²(φ) + (1/4) Z₂⁰ + (1/4) Z₀⁰
    ρ²            = (1/2) Z₂⁰ + (1/2) Z₀⁰
    ρ cos φ       = Z₁¹(φ)

with `Z_n^m(φ) = cos(mψ) Z_n^m + sin(mψ) Z_n^{−m}` for the field azimuth `ψ`. The app computes
general decompositions (any degree, any field) by projection with Gauss–Legendre × uniform-angle
quadrature, which is exact (to rounding) for polynomial wavefronts on a circular pupil.

## 5. Diffraction

* Pupil sampled on an `N × N` grid across the pupil diameter, zero-padded to `M = Q·N`
  (`Q` = padding factor). PSF sample spacing `Δx = λ / (Q · 2 NA')`; Nyquist for the incoherent PSF
  requires `Q ≥ 2`.
* Zoomed PSFs and PSFs at an arbitrary pixel pitch use a matrix Fourier transform (MFT), not
  interpolation.
* PSF is normalized so that `Σ PSF · Δx² = 1` (unit energy). Strehl = peak(PSF) / peak(PSF of the
  same pupil with W = 0), the peak located by a refined MFT search.
* OTF = normalized Fourier transform of the PSF (equal to the normalized pupil autocorrelation);
  MTF = |OTF|. The incoherent cutoff is `2 NA'/λ`. Tangential (T) frequencies are along the field
  direction ψ, sagittal (S) perpendicular to it.
* Model: scalar, Fraunhofer/Debye, isoplanatic within a patch, monochromatic per wavelength,
  incoherent sum over wavelengths. Polarization, vectorial focusing (important above NA ≈ 0.6),
  dispersion and thin-film effects are **not** modeled. The engine's `DiffractionModel` field is
  the extension point for a vectorial (Richards–Wolf) model.

## 6. Paraxial optics

Thin-lens, paraxial `y–nu` ray trace. Diagrams are **schematic paraxial** constructions, never real
ray traces. Aberrated rays in the side view are drawn to intercepts `ε` computed from the wavefront
gradient, with an exaggeration factor shown on the diagram.

* Infinity conjugate: `f/# = f / D_EP`. Image-side `NA' = n' sin α'`.
  * Aplanatic system (Abbe sine condition): `NA' = 1 / (2 f/#)` exactly (for `n' = 1`).
  * Thin lens with a flat principal plane: `tan α' = D/(2f)`, so `NA' = sin(atan(1/(2 f/#)))`.
  * `NA ≈ 1/(2 f/#)` therefore holds for small angles or for aplanatic designs.
* Finite conjugate: `1/s' − 1/s = 1/f` (real-is-positive distances shown as positive),
  `m = −s'/s`, working f-number `N_w = s'/D_XP ≈ (1 + |m|) N` (stop at lens),
  sine condition `n sin α = |m| n' sin α'`.

## 7. Architecture

```
src/engine      pure TypeScript, no DOM: zernike, seidel (classical), quadrature, pupil,
                paraxial, fft/mft, fourier (PSF/OTF/through-focus), metrics, basis
                (Gram matrices, Gram–Schmidt), imaging, testImages, config, compute
src/worker      Web Worker running engine bundles off the main thread
src/viz         canvas heatmaps, SVG plots, Three.js surfaces, color maps, export
src/ui          compact controls, panels, KaTeX equations
src/modules     one file per workspace/module; they only call the engine through the store/worker
tests           Vitest numerical validation of the engine
```

The engine takes a wavefront as a function `W(xp, yp) → µm`, so a future ray-tracing engine or an
imported lens prescription only has to provide that function (plus a pupil amplitude) to reuse the
whole diffraction and imaging pipeline.
