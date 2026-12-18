# Sector star reader

Reads an image of a **sector star** (Siemens star) and measures the imaging system's **MTF in 8 directions**,
with MTF50 and MTF10, from the image alone. It finds the star by itself: the centre, the number of spoke pairs,
rotation and mirroring, and a tilted (elliptical) view. A star that is cut by the frame, has a centre disk,
an outer border ring or scale circles, sits on a bright or dark background, or is sinusoidal instead of
binary is handled too.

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
| `star_geometry.py` | Finds the star: centre, spoke count, rotation, mirror, tilt |
| `star_mtf.py` | The MTF, by the main method and the five it was compared with |
| `generate_star.py` | Synthetic star images with their exact true MTF, for the benchmark |
| `benchmark/` | `make_benchmark.py` (the 1,000 images), `run_benchmark.py`, `score.py`; results in [`benchmark/results/images/summary.md`](benchmark/results/images/summary.md) and [`benchmark/results/images_micro/summary.md`](benchmark/results/images_micro/summary.md) |
| `examples/` | `run_examples.py` and its results |

**Inputs.** Only the image (8 or 16 bit, PNG, TIFF, BMP or JPEG). The pixel size at the sample (`--pixel-size`,
or `--camera-pixel` with `--magnification`) only adds lp/mm to the output; nothing else depends on it.
`--cycles` overrides the spoke count, if it is ever found wrong.

**Outputs** (in `star_results/`, or `--out`):

- `<name>_star.json`: the MTF curves (mean and per direction, 0–0.5 cycles/px in steps of 0.005), MTF50 and
  MTF10 (cycles/px, and lp/mm with a pixel size), MTF50 per direction, the centre, spoke count, tilt, the
  radii used, how the curve was normalised, and notes (for example a warning about clipped pixels).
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

**Finding the star** (`star_geometry.py`). The spoke edges are straight lines through the centre, so every
strong edge pixel votes for the line through it along its edge direction; the centre is where the lines meet
(a vote, then a robust least-squares fit). The spoke count comes from counting the black-white transitions
around circles at many radii. The angle map is then fitted to all the edges: under a tilted view a star looks
like an affine image of itself, so the phase of the spokes at polar angle φ is θ(φ) = angle(B·u(φ)), with B a
2×2 matrix (rotation, aspect, shear, mirror). This gives every pixel its pattern phase ψ = N·θ(φ) and its local
spoke frequency f = N·|θ′(φ)| / (2πρ) cycles/px, along the direction across the spokes there.

**Measuring** (`star_mtf.py`, method `fourier`). No resampling: every pixel is used where it is. The pixels
are grouped by local frequency in 16 angular windows of 22.5° (wider for stars with few spokes), and in each
group a least-squares fit of a0 + a1·Δφ + Σ (b_k cos kψ + c_k sin kψ), k = 1–3, plus terms for a brightness
drift across the window, gives the modulation |b1, c1| / a0 of the spokes' fundamental. On a binary
(square-wave) star the third harmonic adds a point at 3f, for free. Noise bias is subtracted from each
magnitude and dust is down-weighted. The rings that hold spokes are found from the rings' mean level: a centre
disk, the outer border, the background and thin scale circles show up as steps, and are kept clear of by
3σ of the blur.

**Normalising** (where most of the accuracy is won). Modulation is relative: it has to be divided by the
modulation at zero frequency, m0, which the star never shows directly. In order of preference:

1. **The background around the star.** It is printed at one of the two spoke levels (chrome or clear), and
   the blur keeps the star's local mean at a0 = (Lw + Lb)/2. So m0 = (4/π)·|b − a0| / a0 on a binary star, and
   |b − a0| / a0 on a sinusoidal one, with the light falloff between the spokes and the background fitted.
   This measures a PSF halo or flare, which lowers the MTF at low frequencies, instead of normalising it away.
   It is refused when the background is clipped or not flat.
2. **The spokes' plateau levels**, where the spokes are wide enough to have a flat middle.
3. **Extrapolation** of ln m to f = 0 in powers of f² (the form of any PSF with a finite width).

Whether a star is binary or sinusoidal is told from the third harmonic (on a binary star m3(f) = m1(3f)).
Where the MTF at 3f is too low for that, the reader picks whichever hypothesis makes the background agree with
the extrapolation.

## Methods compared

| Method (`--method`) | What it does |
|---|---|
| `fourier` (default) | As above |
| `fourier_p` | The same, normalised by plateau levels or extrapolation (no background) |
| `fourier_x` | The same, normalised by extrapolation only |
| `circle` | The textbook version: whole circles, image radius instead of the local frequency (no tilt correction), fundamental only, plain least squares |
| `michelson` | The spokes' visible contrast, (max − min)/(max + min) of the profile folded over one period, per window and frequency, converted from square-wave to sine response with Coltman's series |
| `edge` | Every spoke edge as a slanted edge (ISO 12233 e-SFR): pixels near an edge, at radii where the neighbouring edge is far enough away, binned at ¼ px by distance to the edge, differentiated, windowed and Fourier transformed |

## Benchmark: 1,000 images

`generate_star.py` renders a star on a 4× finer grid, blurs it with a known PSF, integrates over the pixels
and adds a sensor. The true MTF is computed exactly from the same kernels (PSF, pixel aperture, sharpening),
per direction, so the reader is scored against the system's real MTF, not a fitted one. Two sets of 500:

- **`images` (realistic camera photos):** Gaussian-like blur σ 0.45–4 px, half of it anisotropic, 30 % with a
  defocus disk added; 40 % tilted (aspect up to 1.3), 30 % barrel or pincushion distortion, 15 % sharpened,
  25 % of the 8-bit images JPEG.
- **`images_micro` (microscope):** a diffraction-limited pupil (Airy radius 0.8–6 px) with Seidel aberrations
  (defocus, spherical, coma, astigmatism, field curvature) at a random field point, 40 % with a vignetted
  (cat's-eye) pupil, white or one-colour light.

Both: 12–144 spoke pairs (15 % sinusoidal stars), star 0.35–0.95 of the frame (15 % larger than the frame and
cut), random rotation and mirror, bright or dark background, centre disk 50 %, border ring 40 %, scale circles
25 %, 8–16 bit, vignetting, a brightness gradient, shot and read noise, a black-level offset, dust, hot pixels,
and 10 % overexposed.

### Results

Shares are of all 500 images of each set. A failed image, or no answer where the true value is within the
star's range, counts as a miss; "beyond the range" counts as right when the truth is beyond the star's finest
(or coarsest) frequency. The curve RMS is in MTF units (0–1), over the star's frequency range. The directional
error is that of MTF50 in each of the 8 directions. The 90th percentile reads "miss" when more than 10 % are
misses.

**Realistic camera photos (`images`)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 12 | 93 % / 94 % | 0.1 % / 2.7 % | 93 % | 0.004 / 0.024 | 0.3 % | 99 % | 4.3 s |
| Fourier, windows, plateaus or extrapolated | 11 | 91 % / 94 % | 0.3 % / 3.8 % | 91 % | 0.005 / 0.033 | 0.6 % | 99 % | 4.3 s |
| Fourier, windows, extrapolated only | 11 | 91 % / 93 % | 0.3 % / 4.5 % | 91 % | 0.005 / 0.033 | 0.6 % | 99 % | 4.2 s |
| Fourier, whole circles | 18 | 75 % / 79 % | 0.3 % / miss | 81 % | 0.006 / 0.074 | 3.1 % | 85 % | 2.0 s |
| Michelson + Coltman | 10 | 53 % / 64 % | 2.8 % / miss | 66 % | 0.053 / 0.158 | 3.9 % | 55 % | 3.0 s |
| Spoke edges (e-SFR) | 14 | 37 % / 38 % | 0.1 % / miss | 39 % | 0.004 / 0.146 | 0.6 % | 0 % | 5.2 s |

Geometry (shared by all methods): spoke count right on 479 of 500 images; centre error median 0.09 px, 95th percentile 0.70 px.

**Microscope (`images_micro`)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 9 | 89 % / 92 % | 0.3 % / 6.7 % | 95 % | 0.004 / 0.025 | 0.6 % | 99 % | 5.4 s |
| Fourier, windows, plateaus or extrapolated | 9 | 48 % / 69 % | 5.1 % / 39.7 % | 85 % | 0.020 / 0.060 | 5.8 % | 99 % | 5.5 s |
| Fourier, windows, extrapolated only | 9 | 47 % / 68 % | 5.5 % / 38.4 % | 85 % | 0.021 / 0.060 | 6.1 % | 99 % | 5.4 s |
| Fourier, whole circles | 9 | 47 % / 66 % | 4.9 % / 67.6 % | 79 % | 0.023 / 0.059 | 9.6 % | 85 % | 2.4 s |
| Michelson + Coltman | 9 | 48 % / 67 % | 4.1 % / miss | 61 % | 0.037 / 0.120 | 4.6 % | 60 % | 3.7 s |
| Spoke edges (e-SFR) | 9 | 32 % / 39 % | 2.0 % / miss | 39 % | 0.022 / 0.052 | 3.4 % | 0 % | 6.8 s |

Geometry (shared by all methods): spoke count right on 492 of 500 images; centre error median 0.27 px, 95th percentile 2.06 px.

Breakdowns by every property of the images (spoke count, blur, tilt, noise, clipping, aberrations, ...) and the
worst cases are in the two `summary.md` files; every image's scores are in `scores.csv` next to them.

**The best method is `fourier`**, the default. Measuring in angular windows at each pixel's own frequency is
what makes it work on tilted stars and lets it give the MTF per direction (the whole-circle version gets 64 % of
the MTF50s within 10 % on stars tilted to an aspect above 1.15, against 94 %). Taking m0 from the background is what
makes it work in a microscope: aberrated PSFs have wide halos that lower the MTF already below the star's
coarsest frequency, which every self-normalising method misses (normalising by extrapolation or plateaus:
68–69 % within 10 % instead of 92 %). The contrast method is biased by noise (max − min grows with
noise). The edge method is the most exact where it works (median error 0.1 %), but needs edges far apart
compared with the blur, so it gives an answer for fewer than half the images, and none on sinusoidal stars.

## Examples

`python examples/run_examples.py` regenerates four benchmark images from their seeds (the images are not
stored), reads them, and compares the result with the truth. Lines are the true MTF, dots the measured one,
in four of the eight directions. The grey band is below the star's coarsest frequency.

![Examples vs truth](examples/results/examples_vs_truth.png)

| Example | What it shows | Spoke pairs found (true) | MTF50 measured / true | MTF10 measured / true | Mean-curve RMS error |
|---|---|---|---|---|---|
| tilted | camera photo, star tilted (aspect 1.28) and cut by the frame, 144 spoke pairs | 144 (144) | 0.1538 / 0.1503 (+2.3 %) | 0.2797 / 0.2762 (+1.3 %) | 0.0118 |
| astigmatic | microscope off axis: astigmatism, coma, vignetted pupil; MTF50 varies with direction | 72 (72) | 0.1228 / 0.1230 (-0.1 %) | 0.3228 / 0.3216 (+0.4 %) | 0.0008 |
| sinusoidal | sinusoidal star, microscope with coma (a PSF halo) | 72 (72) | 0.1071 / 0.1067 (+0.4 %) | 0.2759 / 0.2756 (+0.1 %) | 0.0020 |
| cut | star larger than the frame, slight defocus, 48 spoke pairs | 48 (48) | 0.1573 / 0.1575 (-0.2 %) | 0.2778 / 0.2812 (-1.2 %) | 0.0039 |

The reader's own figures for the astigmatic example: the curves and MTF50 by direction, and the overlay with
the 50 % contour, which is farther out where the spokes blur sooner.

![MTF](examples/results/astigmatic_star_mtf.png)

<img src="examples/results/astigmatic_star_overlay.png" width="420" alt="Overlay">

## Limitations

What the main method's misses (MTF50 more than 10 % off) come from: 29 of the 500 realistic images and 42 of
the 500 microscope images.

- **Clipping** (about 10 per set). Pixels at full scale or zero flatten the spokes and make the MTF read too
  high. The reader warns when more than 0.2 % of the pixels near the star are clipped; lower the exposure.
- **The star isn't found** (12 and 9). When the spokes are unresolved at almost every radius, the spoke count
  can't be found: many spokes on a small, blurred star (144 spoke pairs on a star under about 300 px radius,
  or 64–90 under 150 px).
- **No usable background** (most of the other microscope misses). When the background around the star is
  hidden (a border ring, the frame), uneven or clipped, the reader falls back to the plateau levels or the
  extrapolation, which can't see a PSF halo below the star's coarsest frequency, so the MTF reads too high.
  Leave some plain background around the star in the image.
- **Binary or sinusoidal** is decided from the levels when the third harmonic is too weak, and is sometimes
  wrong (3–4 images per set; MTF off by the factor 4/π).
- **Frequency range.** A star shows frequencies from N/(2π·R_outer) to the frequency at its innermost
  measurable radius; outside that there is no curve. Use a star with more spokes, or a larger one, to reach
  lower frequencies.
- **Field dependence.** The MTF is that of the star's area. For a field map, image the star at several field
  positions.
- No real sector-star photos have been tested yet: the benchmark is synthetic.
