# Sector star reader

Reads an image of a **sector star** (Siemens star) and measures the imaging system's **MTF in 8 directions**,
with MTF50 and MTF10, from the image alone. It finds the star by itself: the center, the number of spoke pairs,
rotation and mirroring, and a tilted (elliptical) view. A star that is cut by the frame (even one far larger
than the field, center near the edge), has a center disk, an outer border ring or scale circles, sits on a
bright or dark background, or is sinusoidal instead of binary is handled too. It was tested on 2,000 synthetic
images with an exactly known MTF, half of them rendered through a physical microscope model (objectives 4×/0.10
to 100×/1.40 oil, brightfield and fluorescence, vignetting, field stop, field-dependent aberrations).

```bash
pip install -r requirements.txt
python star_reader.py my_star.png                          # results in star_results/ next to the image
python star_reader.py my_star.png --pixel-size 0.65        # µm/px at the sample: adds lp/mm
python star_reader.py my_star.png --camera-pixel 3.45 --magnification 10
python star_reader.py *.png --method edge                  # one of the other methods (see Methods)
python examples/run_examples.py                            # the worked examples below
```

| File | What it is |
|---|---|
| `star_reader.py` | The reader: JSON, CSV and figures per image |
| `star_geometry.py` | Finds the star: center, spoke count, rotation, mirror, tilt |
| `star_mtf.py` | The MTF, by the main method and the five it was compared with |
| `generate_star.py` | Synthetic star images with their exact true MTF, for the benchmark |
| `generate_scope.py` | The same through a physical microscope: objective, camera, field stop, field-varying PSF, exact local truth |
| `benchmark/` | `make_benchmark.py` (the 2,000 images), `run_benchmark.py`, `score.py`; results in [`images`](benchmark/results/images/summary.md), [`images_micro`](benchmark/results/images_micro/summary.md) and [`images_scope`](benchmark/results/images_scope/summary.md) |
| `examples/` | `run_examples.py` and its results |

**Inputs.** Only the image (8 or 16 bit, PNG, TIFF, BMP or JPEG). The pixel size at the sample (`--pixel-size`,
or `--camera-pixel` with `--magnification`) only adds lp/mm to the output; nothing else depends on it.
`--cycles` overrides the spoke count, if it is ever found wrong.

**Outputs** (in `star_results/`, or `--out`):

- `<name>_star.json`: the MTF curves (mean and per direction, 0–0.5 cycles/px in steps of 0.005), MTF50 and
  MTF10 (cycles/px, and lp/mm with a pixel size), MTF50 per direction, the center, spoke count, tilt, the
  radii used, how the curve was normalized, and notes (for example a warning about clipped pixels).
  A frequency the star cannot show (finer than its innermost measurable radius, coarser than its outer edge)
  has no value; MTF50 or MTF10 beyond the measured range is reported as such (`mtf50_flag`: `above`, `below`).
- `<name>_star_mtf.csv`: the same curves as a table.
- `<name>_star_mtf.png`: the curves, and MTF50 by direction as a polar plot (round = isotropic, elongated =
  astigmatism or anisotropic blur).
- `<name>_star_overlay.png`: the image with the spoke region used (blue), the contour where the spokes fall to
  50 % modulation in each direction (orange) and the ring of the mean MTF10 (red).

The direction of a curve is the direction across the spokes (the grating vector), measured from the image's x
axis, clockwise on screen (image y points down). Opposite sides of the star measure the same direction.

## How it works

**Finding the star** (`star_geometry.py`). The spoke edges are straight lines through the center, so every
strong edge pixel votes for the line through it along its edge direction; the center is where the lines meet
(a vote, then a robust least-squares fit). Several candidates are kept (votes at three smoothings, on the image
with its shading removed, and with votes of short reach, which find a small star in a large, vignetted field);
the one around which the most circles agree on a spoke count wins. The spoke count comes from counting the
black-white transitions around circles at many radii, each averaged over a band of radii (the edges are radial,
so this keeps them and cuts the noise). The center is then refined as the least-squares intersection of the
2N edge lines, each located at several radii. When no whole circle shows the spokes (a star much larger than
the field, whose coarse spokes are all on circles that leave the frame), the same is done on the arcs of
circles inside the frame. The angle map is then fitted to all the edges: under a tilted view a star looks
like an affine image of itself, so the phase of the spokes at polar angle φ is θ(φ) = angle(B·u(φ)), with B a
2×2 matrix (rotation, aspect, shear, mirror). This gives every pixel its pattern phase ψ = N·θ(φ) and its local
spoke frequency f = N·|θ′(φ)| / (2πρ) cycles/px, along the direction across the spokes there.

**Measuring** (`star_mtf.py`, method `fourier`). No resampling: every pixel is used where it is. The pixels
are grouped by local frequency in 16 angular windows of 22.5° (wider for stars with few spokes), and in each
group a least-squares fit of a0 + a1·Δφ + Σ (b_k cos kψ + c_k sin kψ), k = 1–3, plus terms for a brightness
drift across the window, gives the modulation |b1, c1| / a0 of the spokes' fundamental. On a binary
(square-wave) star the third harmonic adds a point at 3f, for free. Noise bias is subtracted from each
magnitude and dust is down-weighted. The rings that hold spokes are found from the rings' mean level: a center
disk, the outer border, the background and thin scale circles show up as steps, and are kept clear of by
3σ of the blur.

**Normalizing** (where most of the accuracy is won). Modulation is relative: it has to be divided by the
modulation at zero frequency, m0, which the star never shows directly. In order of preference:

1. **The background around the star.** It is printed at one of the two spoke levels (chrome or clear), and
   the blur keeps the star's local mean at a0 = (Lw + Lb)/2. So m0 = (4/π)·|b − a0| / a0 on a binary star, and
   |b − a0| / a0 on a sinusoidal one. This measures a PSF halo or flare, which lowers the MTF at low
   frequencies, instead of normalizing it away. The background is farther out than the spokes, so the light
   falloff between them matters: the light is modeled as a 2-D quadratic over the image, and the dark level
   as an offset plus a share c of the light (autofluorescence in fluorescence, light through the chrome),
   Lb = o + c·G, Lw = o + (c + 1)·G. The levels are read in 16 angular sectors per ring (trimmed means, so
   dust, the shadow of the field stop and dim, quantized pixels don't bias them); sectors that don't fit are
   left out, and c is the value in 0–1 that fits best. Refused when the background is clipped or not flat.
2. **The spokes' plateau levels**, where the spokes are wide enough to have a flat middle.
3. **Extrapolation** to f = 0: the geometric mean of a fit of ln m in powers of f² (right for compact PSFs)
   and of ln m0 − a f^p with the best p in 1–2 (right for PSFs with a halo, whose quadratic part ends below
   the star's coarsest frequency).

Whether a star is binary or sinusoidal is told from the third harmonic (on a binary star m3(f) = m1(3f)).
Where the MTF at 3f is too low for that, the reader picks whichever hypothesis makes the background agree with
the extrapolation.

## Methods compared

| Method (`--method`) | What it does |
|---|---|
| `fourier` (default) | As above |
| `fourier_p` | The same, normalized by plateau levels or extrapolation (no background) |
| `fourier_x` | The same, normalized by extrapolation only |
| `circle` | The textbook version: whole circles, image radius instead of the local frequency (no tilt correction), fundamental only, plain least squares |
| `michelson` | The spokes' visible contrast, (max − min)/(max + min) of the profile folded over one period, per window and frequency, converted from square-wave to sine response with Coltman's series |
| `edge` | Every spoke edge as a slanted edge (ISO 12233 e-SFR): pixels near an edge, at radii where the neighboring edge is far enough away, binned at ¼ px by distance to the edge, differentiated, windowed and Fourier transformed |

## Benchmark: 2,000 images

`generate_star.py` renders a star on a 4× finer grid, blurs it with a known PSF, integrates over the pixels
and adds a sensor. The true MTF is computed exactly from the same kernels (PSF, pixel aperture, sharpening),
per direction, so the reader is scored against the system's real MTF, not a fitted one. Two sets of 500:

- **`images` (realistic camera photos):** Gaussian-like blur σ 0.45–4 px, half of it anisotropic, 30 % with a
  defocus disk added; 40 % tilted (aspect up to 1.3), 30 % barrel or pincushion distortion, 15 % sharpened,
  25 % of the 8-bit images JPEG.
- **`images_micro` (microscope, one PSF):** a diffraction-limited pupil (Airy radius 0.8–6 px) with Seidel
  aberrations (defocus, spherical, coma, astigmatism, field curvature) at a random field point, 40 % with a
  vignetted (cat's-eye) pupil, white or one-color light.

Both: 12–144 spoke pairs (15 % sinusoidal stars), star 0.35–0.95 of the frame (15 % larger than the frame and
cut), random rotation and mirror, bright or dark background, center disk 50 %, border ring 40 %, scale circles
25 %, 8–16 bit, vignetting, a brightness gradient, shot and read noise, a black-level offset, dust, hot pixels,
and 10 % overexposed.

`generate_scope.py` makes a third set of 1,000, **`images_scope` (through a microscope)**, where blur, star size
and pixel scale come from a physical microscope instead of being drawn independently:

- **Optics:** 19 real objectives from 4×/0.10 to 100×/1.40 oil, plan-apochromat or achromat (field number
  18–26.5 mm); a camera adapter 0.35–1.5×; 8 cameras (pixel 2.4–6.5 µm, 1024² to 2048 × 2048, 8–16 bit). The
  pixel at the sample is 0.016–4.6 µm and the Airy radius 0.4–12 px, so a 4× objective sees a whole 500 µm star in
  a few hundred px (often undersampled), and a 100× oil objective sees only the center of a 50 µm star.
- **Field:** the field stop's image is smaller than the sensor on 16 % of the images (dark corners). The PSF
  varies across the star: coma ∝ field height, astigmatism and field curvature ∝ its square, spherical from
  a cover-glass mismatch, focus error, slide tilt (a defocus gradient), axial color in white light, and a
  cat's-eye pupil beyond a field height on half of the images. It is rendered on a grid of up to 5 × 5 PSFs
  blended across the star, and the truth is the local MTF exactly where the reader measures each direction.
- **Target and light:** chrome or fluorescent stars of 5–1000 µm, 18–144 spoke pairs, fabrication blur of the
  edges (an object property, not in the truth); brightfield with Köhler falloff and a gradient, or
  fluorescence (30 %: 40–4000 photons at the brightest spoke, an autofluorescence floor); dust on the target
  and on the camera window, sCMOS noise, 4 % overexposed. 40 % of the stars are cut by the frame.

### Results

Shares are of all images of each set. A failed image, or no answer where the true value is within the
star's range, counts as a miss; "beyond the range" counts as right when the truth is beyond the star's finest
(or coarsest) frequency. The curve RMS is in MTF units (0–1), over the star's frequency range. The directional
error is that of MTF50 in each of the 8 directions. The 90th percentile reads "miss" when more than 10 % are
misses. Times are per image, with 12 images read in parallel on a 14-core laptop.

**Realistic camera photos (`images`, 500)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 15 | 91 % / 94 % | 0.1 % / 3.2 % | 92 % | 0.005 / 0.025 | 0.3 % | 99 % | 9.0 s |
| Fourier, windows, plateaus or extrapolated | 15 | 89 % / 93 % | 0.3 % / 5.6 % | 91 % | 0.006 / 0.028 | 0.7 % | 99 % | 8.6 s |
| Fourier, windows, extrapolated only | 15 | 89 % / 94 % | 0.4 % / 5.6 % | 91 % | 0.007 / 0.028 | 0.8 % | 99 % | 8.5 s |
| Fourier, whole circles | 16 | 77 % / 82 % | 0.5 % / miss | 82 % | 0.008 / 0.059 | 3.4 % | 86 % | 6.3 s |
| Michelson + Coltman | 15 | 60 % / 65 % | 1.2 % / miss | 66 % | 0.046 / 0.152 | 2.1 % | 57 % | 7.3 s |
| Spoke edges (e-SFR) | 15 | 39 % / 40 % | 0.1 % / miss | 41 % | 0.003 / 0.093 | 0.6 % | 0 % | 9.9 s |

Geometry (shared by all methods): spoke count right on 482 of 500 images; center error median 0.01 px, 95th percentile 0.27 px.

**Microscope, one PSF (`images_micro`, 500)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 1 | 89 % / 95 % | 0.4 % / 5.4 % | 95 % | 0.006 / 0.025 | 0.7 % | 99 % | 10.3 s |
| Fourier, windows, plateaus or extrapolated | 1 | 59 % / 81 % | 3.9 % / 20.5 % | 88 % | 0.017 / 0.051 | 4.3 % | 99 % | 9.9 s |
| Fourier, windows, extrapolated only | 1 | 66 % / 84 % | 3.0 % / 16.7 % | 89 % | 0.014 / 0.041 | 3.7 % | 99 % | 9.7 s |
| Fourier, whole circles | 1 | 60 % / 78 % | 3.4 % / 40.8 % | 80 % | 0.016 / 0.050 | 7.9 % | 84 % | 7.0 s |
| Michelson + Coltman | 1 | 47 % / 64 % | 4.2 % / miss | 63 % | 0.038 / 0.122 | 5.3 % | 60 % | 8.1 s |
| Spoke edges (e-SFR) | 1 | 31 % / 39 % | 2.6 % / miss | 40 % | 0.023 / 0.054 | 3.7 % | 0 % | 11.5 s |

Geometry (shared by all methods): spoke count right on 495 of 500 images; center error median 0.16 px, 95th percentile 2.51 px.

**Through a microscope (`images_scope`, 1,000)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 30 | 75 % / 85 % | 1.1 % / 21.5 % | 89 % | 0.009 / 0.054 | 1.7 % | 99 % | 10.8 s |
| Fourier, windows, plateaus or extrapolated | 30 | 50 % / 76 % | 4.7 % / 27.4 % | 86 % | 0.022 / 0.061 | 5.0 % | 99 % | 10.5 s |
| Fourier, windows, extrapolated only | 30 | 57 % / 78 % | 3.8 % / 24.5 % | 87 % | 0.018 / 0.050 | 4.2 % | 99 % | 10.3 s |
| Fourier, whole circles | 29 | 50 % / 70 % | 4.2 % / > 100 % | 79 % | 0.020 / 0.061 | 4.8 % | 88 % | 7.2 s |
| Michelson + Coltman | 30 | 41 % / 59 % | 4.6 % / miss | 55 % | 0.039 / 0.103 | 5.8 % | 52 % | 8.5 s |
| Spoke edges (e-SFR) | 31 | 17 % / 26 % | 4.7 % / miss | 28 % | 0.029 / 0.078 | 5.5 % | 0 % | 12.4 s |

Geometry (shared by all methods): spoke count right on 966 of 1000 images; center error median 0.04 px, 95th percentile 0.76 px.

Breakdowns by every property of the images (spoke count, blur, tilt, noise, clipping, objective, Airy radius,
pixel at the sample, field stop, light, ...) and the worst cases are in the three `summary.md` files; every
image's scores are in `scores.csv` next to them.

**The best method is `fourier`**, the default, on all three sets. Measuring in angular windows at each pixel's
own frequency is what makes it work on tilted stars and lets it give the MTF per direction (the whole-circle
version gets 67 % of the MTF50s within 10 % on stars tilted to an aspect above 1.15, against 94 %). Taking m0
from the background is what makes it work in a microscope: aberrated PSFs have wide halos that lower the MTF
already below the star's coarsest frequency, which every self-normalizing method misses (normalizing by
extrapolation or plateaus: 76–84 % within 10 % instead of 85–95 %). The contrast method is biased by noise
(max − min grows with noise). The edge method is the most exact where it works (median error 0.1 %), but needs
edges far apart compared with the blur, so it gives an answer for fewer than half the images, and none on
sinusoidal stars.

What the microscope set adds:

- **Magnification and sampling.** The reader is equally good from 10× to 40× (87–88 % within 10 %), and a
  little worse at 4× (84 %, undersampled: Airy radius under 1 px, 72 %) and at 100× (81 %, Airy radius 8 px or
  more, 65 %: the spokes are unresolved over most of the star and MTF50 sits near its coarsest frequency).
  Best: an Airy radius of 2–4 px (91 %).
- **Field of view.** A star much larger than the field is read from the arcs in view: 82 % within 10 % for
  stars over 1,000 px in radius, 86 % for stars cut by the frame. A field stop in view darkens the corners and
  hides the background: 69 % against 88 %.
- **Field-dependent PSF.** Where MTF50 changes by more than 20 % across the star (coma, astigmatism, field
  curvature, slide tilt), the reader still gets 86 %: it reports the MTF of the star's area, with each
  direction measured where those spokes are.
- **Fluorescence.** With 300 photons or more at the brightest spoke, 87 %; below 300, 70 % (shot noise, and
  the autofluorescence floor, which the background model takes into account).

## Examples

`python examples/run_examples.py` regenerates six benchmark images from their seeds (the images are not
stored), reads them, and compares the result with the truth. Lines are the true MTF, dots the measured one,
in four of the eight directions. The gray band is below the star's coarsest frequency.

![Examples vs truth](examples/results/examples_vs_truth.png)

| Example | What it shows | Spoke pairs found (true) | MTF50 measured / true | MTF10 measured / true | Mean-curve RMS error |
|---|---|---|---|---|---|
| tilted | camera photo, star tilted (aspect 1.28) and cut by the frame, 144 spoke pairs | 144 (144) | 0.1538 / 0.1503 (+2.3 %) | 0.2797 / 0.2762 (+1.3 %) | 0.0115 |
| astigmatic | microscope off axis: astigmatism, coma, vignetted pupil; MTF50 varies with direction | 72 (72) | 0.1229 / 0.1230 (-0.1 %) | 0.3214 / 0.3216 (-0.1 %) | 0.0038 |
| sinusoidal | sinusoidal star, microscope with coma (a PSF halo) | 72 (72) | 0.1072 / 0.1067 (+0.5 %) | 0.2762 / 0.2756 (+0.2 %) | 0.0026 |
| cut | star larger than the frame, slight defocus, 48 spoke pairs | 48 (48) | 0.1574 / 0.1575 (-0.1 %) | 0.2781 / 0.2812 (-1.1 %) | 0.0033 |
| fluorescence | 40x/0.65 achromat, GFP fluorescence: field stop in view, vignetting, field-varying PSF | 72 (72) | 0.1259 / 0.1245 (+1.1 %) | 0.3723 / 0.3709 (+0.4 %) | 0.0123 |
| oil_100x | 100x/1.40 oil, 2.4 µm camera: a 40 µm star 2,000 px across, read from partial arcs | 144 (144) | 0.0310 / 0.0306 (+1.1 %) | 0.0663 / 0.0707 (-6.2 %) | 0.0102 |

The reader's own figures for the astigmatic example: the curves and MTF50 by direction, and the overlay with
the 50 % contour, which is farther out where the spokes blur sooner.

![MTF](examples/results/astigmatic_star_mtf.png)

<img src="examples/results/astigmatic_star_overlay.png" width="420" alt="Overlay">

## Limitations

What the main method's misses (MTF50 more than 10 % off) come from: 30 of the 500 realistic images, 27 of the
500 single-PSF microscope images, and 146 of the 1,000 images through a microscope.

- **The star isn't found** (15, 1 and 30). When the spokes are unresolved at almost every radius, the spoke
  count can't be found: many spokes on a small, blurred star (144 spoke pairs on a star under about 300 px
  radius, or 64–90 under 150 px). Through a microscope, about 13 of the 30 are blurred so much that the true
  MTF50 is below the star's coarsest frequency, 10 are fluorescence images with fewer than 70 photons, and
  most of the rest are small stars on undersampled systems (Airy radius under 1 px).
- **Clipping** (about 10 per set). Pixels at full scale or zero flatten the spokes and make the MTF read too
  high. The reader warns when more than 0.2 % of the pixels near the star are clipped; lower the exposure.
- **A field stop in view** (27 microscope misses). Its dark edge hides or replaces the background around the
  star. Open the field stop, or move the star to the center of the field.
- **Few photons** (20 more fluorescence misses, under 300 photons at the brightest spoke). Average frames or
  expose longer.
- **No usable background** (most of the remaining misses). When the background around the star is hidden (a
  border ring, the frame, a star much larger than the field), uneven or clipped, the reader falls back to the
  plateau levels or the extrapolation, which can't fully see a PSF halo below the star's coarsest frequency,
  so the MTF reads too high. Leave some plain background around the star in the image.
- **Large blur** (16 microscope misses with an Airy radius of 8 px or more). Use a lower magnification, a
  larger star, or fewer spokes, so the spokes are resolved over more of the star.
- **Binary or sinusoidal** is decided from the levels when the third harmonic is too weak, and is sometimes
  wrong (2–4 images per set; MTF off by the factor 4/π).
- **Frequency range.** A star shows frequencies from N/(2π·R_outer) to the frequency at its innermost
  measurable radius; outside that there is no curve. Use a star with more spokes, or a larger one, to reach
  lower frequencies.
- **Field dependence.** The MTF is that of the star's area. For a field map, image the star at several field
  positions.
- No real sector-star photos have been tested yet: the benchmark is synthetic.
