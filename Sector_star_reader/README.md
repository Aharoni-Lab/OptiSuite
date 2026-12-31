# Sector star reader

Reads an image of a **sector star** (Siemens star) and measures the imaging system's **MTF in 8 directions**,
with MTF50 and MTF10, from the image alone. It finds the star by itself: the center, the number of spoke pairs,
rotation and mirroring, and a tilted (elliptical) view. A star that is cut by the frame (even one far larger
than the field, center near the edge), has a center disk, an outer border ring or scale circles, sits on a
bright or dark background, or is sinusoidal instead of binary is handled too. It corrects for the light of a
condenser, which makes a star read too sharp. It was tested on 2,500 synthetic images with an exactly known MTF; 500 of
them are computed by wave optics to look like real lab photos of a star target ([below](#lab-photos-by-wave-optics)).

```bash
pip install -r requirements.txt
python star_reader.py my_star.png                          # results in star_results/ next to the image
python star_reader.py my_star.png --pixel-size 0.65        # µm/px at the sample: adds lp/mm
python star_reader.py my_star.png --camera-pixel 3.45 --magnification 10
python star_reader.py my_star.png --aberrations --pixel-size 0.65 --na 0.3   # also the lens's aberrations
python star_reader.py *.png --method edge                  # one of the other methods (see Methods)
python star_reader.py my_star.png --light incoherent       # fluorescence: nothing to correct for a condenser
python examples/run_examples.py                            # the worked examples below
```

| File | What it is |
|---|---|
| `star_reader.py` | The reader: JSON, CSV and figures per image |
| `star_geometry.py` | Finds the star: center, spoke count, rotation, mirror, tilt |
| `star_mtf.py` | The MTF, by the main method and the five it was compared with |
| `star_aberrations.py` | The lens's aberrations from the star, as a fitted wavefront (see [Aberrations](#aberrations)) |
| `generate_star.py` | Synthetic star images with their exact true MTF, for the benchmark |
| `generate_scope.py` | The same through a physical microscope: objective, camera, field stop, field-varying PSF, exact local truth |
| `generate_lab.py` | Star images as a lab microscope takes them, by wave optics: condenser-lit, reflected or fluorescent light, measured aberrations, clipped lamp spots, stray light, features beside the star |
| `benchmark/` | `make_benchmark.py` (the 2,500 images), `run_benchmark.py`, `score.py`, `lab_gallery.py`, `eval_aberrations.py` (the aberrations against the truth); results in [`images_lab`](benchmark/results/images_lab/summary.md), [`images`](benchmark/results/images/summary.md), [`images_micro`](benchmark/results/images_micro/summary.md) and [`images_scope`](benchmark/results/images_scope/summary.md) |
| `examples/` | `run_examples.py` and its results |

**Inputs.** Only the image (8 or 16 bit, PNG, TIFF, BMP or JPEG). The pixel size at the sample (`--pixel-size`,
or `--camera-pixel` with `--magnification`) only adds lp/mm to the output; nothing else depends on it.
`--cycles` overrides the spoke count, if it is ever found wrong. `--light incoherent` tells it that the image is
fluorescence; by default it finds out from the image whether a condenser has to be corrected for. For the aberrations, give the
NA (`--na`) and the pixel size if you know them.

**Outputs** (in `star_results/`, or `--out`):

- `<name>_star.json`: the MTF curves (mean and per direction, 0–0.5 cycles/px in steps of 0.005), MTF50 and
  MTF10 (cycles/px, and lp/mm with a pixel size), MTF50 per direction, the center, spoke count, tilt, the
  radii used, how the curve was normalized, a confidence grade (high, medium or low) with its reasons, and notes
  (for example a warning about clipped pixels).
  A frequency the star cannot show (finer than its innermost measurable radius, coarser than its outer edge)
  has no value; MTF50 or MTF10 beyond the measured range is reported as such (`mtf50_flag`: `above`, `below`).
- `<name>_star_mtf.csv`: the same curves as a table.
- `<name>_star_mtf.png`: the curves, and MTF50 by direction as a polar plot (round = isotropic, elongated =
  astigmatism or anisotropic blur).
- `<name>_star_aberrations.png` (with `--aberrations`): the wavefront, and how well it explains the star.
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
2N edge lines, each located at several radii.

The spokes are also counted a second way, for stars too faint, noisy or unevenly lit to follow edge by edge: they
keep their angles at every radius, so their harmonic adds up in phase over all radii, while noise and shading do
not. A result is accepted only if its spokes are in phase all around the center and along the radius (the
*coherence*: 0.97–1 for a star, under 0.65 for bar targets and stripes). An image without a sector star is
refused, with an exception: a checkerboard has straight edges that meet at its corners and can still pass for a star.

If neither way finds a star, its **symmetry** is tried, for spokes too faint or too fine for their edges to vote: half a turn
maps a star onto itself (or onto its negative, with an odd number of spoke pairs), so the image correlated with itself
turned by 180° peaks at twice the center, and every pixel counts. Checkerboards and grids are symmetric too, so
such a star needs a coherence of 0.8 and at least 10 spoke pairs, and a note says how it was found. It is looked at
in windows of several sizes, and only spoke counts that a window can resolve well inside itself are considered: otherwise
a few corner pixels of a USAF target can look in phase by chance.

When no whole circle shows the spokes (a star much larger than
the field, whose coarse spokes are all on circles that leave the frame), the same is done on the arcs of
circles inside the frame. The angle map is then fitted to all the edges: under a tilted view a star looks
like an affine image of itself, so the phase of the spokes at polar angle φ is θ(φ) = angle(B·u(φ)), with B a
2×2 matrix (rotation, aspect, shear, mirror). This gives every pixel its pattern phase ψ = N·θ(φ) and its local
spoke frequency f = N·|θ′(φ)| / (2πρ) cycles/px, along the direction across the spokes there.

**Measuring** (`star_mtf.py`, method `fourier`). No resampling: every pixel is used where it is. The pixels
are grouped by local frequency in 16 angular windows of 22.5° (wider for stars with few spokes), and in each
group a least-squares fit of a0 + a1·Δφ + Σ (b_k cos kψ + c_k sin kψ), k = 1–3, plus terms for a brightness
drift across the window, gives the modulation |b1, c1| / a0 of the spokes' fundamental. On a binary
(square-wave) star the third harmonic adds a point at 3f, for free, put on the fundamental's scale at the frequencies
both show (rough or too wide spokes and strong astigmatism move it by up to some 10 %). Noise bias is subtracted from each
magnitude and dust is down-weighted. The rings that hold spokes are found from the rings' mean level: a center
disk, the outer border, the background and thin scale circles show up as steps, and are kept clear of by
3σ of the blur. Parts of the star in the dark (outside the field stop's image) are left out.

**Light from a condenser.** In a brightfield microscope the light that fine spokes diffract partly misses the lens. The
star's local mean level then sinks toward its center (by up to half), and the visible contrast, which is relative
to that mean, reads too high. So the mean level's trend with the spoke frequency is fitted and every ring is put on
the scale of the coarse spokes. An uneven lamp also changes the level, so the two have to be told apart: the
lamp is smooth over the image, the darkening follows the theory of partial coherence (one curve per condenser
aperture), a clear background shows the lamp by itself, and the third harmonic of wide spokes and the fundamental of
spokes three times finer have the same contrast but a different level, whatever the lamp does. Where the darkening
isn't clearly there (fluorescence), nothing is corrected.

![What a condenser does](examples/results/condenser_effect.png)

**Clipped spokes.** Where the camera clipped the bright spokes, the bright half of the period is rebuilt from the dark half
and the positions of the edges, since the profile of a binary star has only odd harmonics. Groups that stay
clipped are left out where enough others remain.

**Normalizing** (where most of the accuracy is won). Modulation is relative: it has to be divided by the
modulation at zero frequency, m0, which the star never shows directly. In order of preference:

1. **The background around the star.** It is printed at one of the two spoke levels (chrome or clear), and
   the blur keeps the star's local mean at a0 = (Lw + Lb)/2. So m0 = (4/π)·|b − a0| / a0 on a binary star, and
   |b − a0| / a0 on a sinusoidal one. This measures a PSF halo or flare, which lowers the MTF at low
   frequencies, instead of normalizing it away. The background is farther out than the spokes, so the light
   falloff between them matters: the light is modeled as a 2-D quadratic over the image (a quartic for a steep lamp
   spot, where that fits clearly better), and the dark level
   as an offset plus a share c of the light (autofluorescence in fluorescence, light through the chrome),
   Lb = o + c·G, Lw = o + (c + 1)·G. The levels are read in 16 angular sectors per ring (trimmed means, so
   dust, the shadow of the field stop and dim, quantized pixels don't bias them); sectors that don't fit are
   left out, and c is the smallest value in 0–1 that fits about as well as the best. Refused when the background is clipped or not flat, or when
   the model doesn't describe it (c at its upper limit, or most sectors left out).
2. **The star's solid center disk**, where no background is in view (a star larger than the field). It is printed
   at one of the two spoke levels too, and is compared with the spokes just outside it.
3. **The spokes' plateau levels**, where the spokes are wide enough to have a flat middle, extrapolated to
   infinitely wide spokes (the wings of a PSF fill in the middle in proportion to f).
4. **Extrapolation** to f = 0: the geometric mean of a fit of ln m in powers of f² (right for compact PSFs)
   and of ln m0 − a f^p with the best p in 1–2 (right for PSFs with a halo, whose quadratic part ends below
   the star's coarsest frequency).

Where a shadow of the field stop cuts the star and the dark around it is more than 15 % below the spokes' own dark
level, that dark is the shadow, not the star's background, and the plateau levels are used.

Whether a star is binary or sinusoidal is told from the third harmonic: on a binary star it is the fundamental at
3f (m3(f) = m1(3f)), on a sinusoidal one zero. The two are compared with their signs over the whole star, which
tells them apart in about 97 % of the images; where the MTF at 3f is too low for that, the star is taken to be
binary, with a note.

## Methods compared

| Method (`--method`) | What it does |
|---|---|
| `fourier` (default) | As above |
| `fourier_p` | The same, normalized by plateau levels or extrapolation (no background or disk) |
| `fourier_x` | The same, normalized by extrapolation only |
| `circle` | The textbook version: whole circles, image radius instead of the local frequency (no tilt correction), fundamental only, plain least squares |
| `michelson` | The spokes' visible contrast, (max − min)/(max + min) of the profile folded over one period, per window and frequency, converted from square-wave to sine response with Coltman's series |
| `edge` | Every spoke edge as a slanted edge (ISO 12233 e-SFR): pixels near an edge, at radii where the neighboring edge is far enough away, binned at ¼ px by distance to the edge, differentiated, windowed and Fourier transformed |

## Benchmark: 2,000 images, and 500 lab photos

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
- **Position:** anywhere in the frame, but in the lit part of the field: the center within 0.9 of the field stop's
  radius, and at least 80 % of the visible star lit (for stars smaller than the field).
- **Target and light:** chrome or fluorescent stars of 5–1000 µm, 18–144 spoke pairs, fabrication blur of the
  edges (an object property, not in the truth); brightfield with Köhler falloff and a gradient, or
  fluorescence (30 %: 40–4000 photons at the brightest spoke, an autofluorescence floor); dust on the target
  and on the camera window, sCMOS noise, 4 % overexposed. 40 % of the stars are cut by the frame.

### Results

Shares are of all images of each set. A failed image, or no answer where the true value is within the
star's range, counts as a miss; "beyond the range" counts as right when the truth is beyond the star's finest
(or coarsest) frequency. The curve RMS is in MTF units (0–1), over the star's frequency range. The directional
error is that of MTF50 in each of the 8 directions. The 90th percentile reads "miss" when more than 10 % are
misses. Times are per image, with 12 images read in parallel on a 14-core laptop; the methods were timed in separate
runs, so differences of a second mean little.

**Realistic camera photos (`images`, 500)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 10 | 95 % / 96 % | 0.1 % / 1.3 % | 95 % | 0.003 / 0.014 | 0.3 % | 99 % | 7.1 s |
| Fourier, windows, plateaus or extrapolated | 10 | 91 % / 96 % | 0.4 % / 3.9 % | 92 % | 0.006 / 0.032 | 0.8 % | 99 % | 5.1 s |
| Fourier, windows, extrapolated only | 10 | 91 % / 96 % | 0.5 % / 3.7 % | 92 % | 0.006 / 0.034 | 0.8 % | 99 % | 5.0 s |
| Fourier, whole circles | 12 | 77 % / 82 % | 0.5 % / miss | 83 % | 0.008 / 0.072 | 3.3 % | 87 % | 2.5 s |
| Michelson + Coltman | 10 | 60 % / 67 % | 2.1 % / miss | 67 % | 0.046 / 0.156 | 2.8 % | 57 % | 5.8 s |
| Spoke edges (e-SFR) | 10 | 39 % / 41 % | 0.1 % / miss | 41 % | 0.003 / 0.090 | 0.6 % | 0 % | 8.6 s |

Geometry (shared by all methods): spoke count right on 488 of 500 images; center error median 0.01 px, 95th percentile 0.22 px.

**Microscope, one PSF (`images_micro`, 500)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 1 | 95 % / 97 % | 0.3 % / 2.0 % | 98 % | 0.003 / 0.011 | 0.5 % | 99 % | 9.3 s |
| Fourier, windows, plateaus or extrapolated | 1 | 65 % / 82 % | 2.8 % / 21.5 % | 89 % | 0.012 / 0.043 | 3.2 % | 99 % | 6.5 s |
| Fourier, windows, extrapolated only | 1 | 66 % / 83 % | 3.0 % / 19.1 % | 90 % | 0.013 / 0.042 | 3.5 % | 99 % | 6.3 s |
| Fourier, whole circles | 1 | 62 % / 80 % | 3.3 % / 31.5 % | 81 % | 0.016 / 0.050 | 7.6 % | 84 % | 3.0 s |
| Michelson + Coltman | 1 | 44 % / 64 % | 4.5 % / miss | 62 % | 0.038 / 0.121 | 5.4 % | 61 % | 7.3 s |
| Spoke edges (e-SFR) | 1 | 31 % / 39 % | 2.5 % / miss | 40 % | 0.022 / 0.054 | 3.7 % | 0 % | 10.6 s |

Geometry (shared by all methods): spoke count right on 499 of 500 images; center error median 0.15 px, 95th percentile 1.83 px.

**Through a microscope (`images_scope`, 1,000)**

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 12 | 90 % / 94 % | 0.6 % / 5.3 % | 94 % | 0.005 / 0.025 | 0.9 % | 99 % | 8.7 s |
| Fourier, windows, plateaus or extrapolated | 14 | 58 % / 78 % | 3.6 % / 23.6 % | 88 % | 0.016 / 0.058 | 3.9 % | 99 % | 7.5 s |
| Fourier, windows, extrapolated only | 14 | 58 % / 79 % | 3.9 % / 21.7 % | 88 % | 0.018 / 0.053 | 4.2 % | 99 % | 7.3 s |
| Fourier, whole circles | 14 | 52 % / 72 % | 4.3 % / 32.9 % | 83 % | 0.020 / 0.062 | 4.8 % | 88 % | 3.8 s |
| Michelson + Coltman | 14 | 42 % / 61 % | 4.5 % / miss | 56 % | 0.039 / 0.108 | 5.9 % | 53 % | 8.6 s |
| Spoke edges (e-SFR) | 14 | 17 % / 26 % | 4.7 % / miss | 28 % | 0.029 / 0.079 | 5.6 % | 0 % | 11.9 s |

Geometry (shared by all methods): spoke count right on 986 of 1000 images; center error median 0.04 px, 95th percentile 0.39 px.

Breakdowns by every property of the images (spoke count, blur, tilt, noise, clipping, objective, Airy radius,
pixel at the sample, field stop, light, ...) and the worst cases are in the three `summary.md` files; every
image's scores are in `scores.csv` next to them.

**The best method is `fourier`**, the default, on all four sets (the lab photos are [below](#lab-photos-by-wave-optics)). Measuring in angular windows at each pixel's
own frequency is what makes it work on tilted stars and lets it give the MTF per direction (the whole-circle
version gets 64 % of the MTF50s within 10 % on stars tilted to an aspect above 1.15, against 95 %). Taking m0
from the background is what makes it work in a microscope: aberrated PSFs have wide halos that lower the MTF
already below the star's coarsest frequency, which every self-normalizing method misses (normalizing by
extrapolation or plateaus: 78–83 % within 10 % instead of 94–97 %). The contrast method is biased by noise
(max − min grows with noise). The edge method is the most exact where it works (median error 0.1 %), but needs
edges far apart compared with the blur, so it gives an answer for fewer than half the images, and none on
sinusoidal stars.

**How far to trust one result.** The reader grades each result high, medium or low, from what the misses have in common
(how the curve was normalized, clipping, coherence, noise, MTF50 near the coarsest spokes). MTF50 within 5 % / 10 %, by
grade, of the images that were read:

| Confidence | `images` | `images_micro` | `images_scope` | `images_lab` |
|---|---|---|---|---|
| high | 99 % / 99 % (374 images) | 99 % / 100 % (351) | 96 % / 98 % (573) | 87 % / 97 % (327) |
| medium | 97 % / 97 % (37) | 92 % / 100 % (53) | 88 % / 95 % (240) | 71 % / 94 % (65) |
| low | 87 % / 92 % (79) | 82 % / 87 % (95) | 77 % / 84 % (175) | 50 % / 69 % (107) |

The grades have since become stricter in three cases (much of the background around the spokes had to be left out, its light doesn't follow the lamp, or the light sinks a lot toward the
star's center). If several stars are in view, the largest is read. On 240 new images, not used for tuning, made with the four generators and, for half of them, made harsh (dirt, a lamp spot,
little light, overexposure), MTF50 was within 5 % / 10 %:

| Confidence | 120 new images | 120 harsh |
|---|---|---|
| high | 100 % / 100 % (75 images) | 89 % / 100 % (35) |
| medium | 77 % / 91 % (22) | 59 % / 76 % (29) |
| low | 83 % / 87 % (23) | 78 % / 85 % (55) |

One harsh star, with 144 spoke pairs, was refused.

**On unseen images.** The reader was improved on the benchmark images themselves, so it was also run on 500 images from
other seeds, not used for tuning (one of them did reveal a crash, since fixed). MTF50 within 5 % / 10 %: 97 % / 98 %
of 100 camera photos, 96 % / 96 % of 100 single-PSF microscope images and 88 % / 94 % of 300 images through a
microscope, in line with the benchmark.

**Images without a star.** The reader says "no sector star found" instead of giving a number. It refused all 185 USAF images it
was given: 168 synthetic ones, not chosen, and our 17 microscope photos. On the 2,500 star images it refused 23 stars; 21 of
them have 72 or more spoke pairs, too fine or too faint to stand out from the noise.

What the microscope set adds:

- **Magnification and sampling.** The reader is about equally good from 4× to 60× (93–95 % within 10 %) and a little
  worse at 100× (91 %). What matters is the blur in pixels: 95 % at an Airy radius of 2–4 px, 92 % under 1 px
  (undersampled), but 86 % at 8 px or more, where the spokes are unresolved over most of the star and MTF50 sits near its
  coarsest frequency.
- **Field of view.** A star much larger than the field is read from the arcs in view: 91 % within 10 % for
  stars over 1,000 px in radius, 93 % for stars cut by the frame. A field stop in view darkens the corners and
  hides part of the background: 90 % against 94 %.
- **Field-dependent PSF.** Where MTF50 changes by more than 20 % across the star (coma, astigmatism, field
  curvature, slide tilt), the reader still gets 96 %: it reports the MTF of the star's area, with each
  direction measured where those spokes are.
- **Fluorescence.** With 300 photons or more at the brightest spoke, 94 %; below 300, 83 % (shot noise, and
  the autofluorescence floor, which the background model takes into account).

## Lab photos by wave optics

There are no real star photos to test on yet, so `generate_lab.py` makes the closest thing (**`images_lab`**, 500 images). A
chrome star in a brightfield microscope is lit through a condenser, so the light of neighboring points interferes and
the image is not the star blurred by a PSF. These images are computed by wave optics instead (Abbe's method, the
condenser as ~40 points, 3–5 wavelengths), the calculation that
[Mehta & Oldenbourg (2014)](https://arxiv.org/pdf/1305.7149) found to match a real photo of a 36-pair star.

![The first 15 images, not selected](benchmark/results/images_lab/gallery.jpg)

- **Light:** a condenser at 0.35–0.96 of the objective's NA, mostly 0.6–0.8, as
  [microscope makers advise](https://zeiss-campus.magnet.fsu.edu/articles/basics/kohler.html) (217 images), a diffuse LED
  (126), reflected light (56), fluorescence (101).
- **Aberrations** as measured across the field of a 20×/0.75 objective by
  [Shakeri et al. (2015)](https://doi.org/10.1117/12.2077085): constant, linear and quadratic astigmatism, constant and
  linear coma; plus field curvature, spherical, focus error, slide tilt, axial color, a clipped pupil, a wide halo.
- **Magnification:** objectives from 2×/0.08 to 100×/1.40 oil, camera adapters 0.35–1×.
- **Target:** 18–144 spoke pairs, most often [36, as sold for microscopes](https://www.edmundoptics.com/p/high-resolution-microscopy-star-target/38664/);
  spokes slightly too wide or narrow and rough; labels, bars and smaller stars beside it; dust, scratches, mottle.
- **Camera and exposure** set by our own microscope photos of USAF targets: steep lamp spots, stray light up to a third of the
  bright level, and clipping (94 of the 500 are overexposed).

**What "truth" means here.** For fluorescence it is the usual MTF. For a chrome star in brightfield it is the contrast with
which that microscope, lit as it is, shows chrome lines of each frequency, computed from the lines' diffraction
orders, not from the image. **It depends on the condenser and isn't the lens's incoherent MTF**: for a perfect lens
MTF50 is 20 % higher than in incoherent light with the condenser at 0.4 of the objective's NA, 13 % higher at 0.7, and the
same with the condenser at the full NA. To compare lenses, keep the condenser setting the same, or use fluorescence.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 1 | 77 % / 90 % | 1.8 % / 9.8 % | 93 % | 0.010 / 0.049 | 2.4 % | 99 % | 7.2 s |
| Fourier, windows, plateaus or extrapolated | 1 | 28 % / 46 % | 11.1 % / 32.3 % | 85 % | 0.046 / 0.107 | 12.2 % | 99 % | 4.9 s |
| Fourier, windows, extrapolated only | 1 | 29 % / 46 % | 10.6 % / 32.3 % | 86 % | 0.043 / 0.099 | 11.8 % | 99 % | 4.8 s |
| Fourier, whole circles | 1 | 27 % / 44 % | 10.6 % / 61.9 % | 77 % | 0.048 / 0.116 | 14.0 % | 85 % | 2.5 s |
| Michelson + Coltman | 1 | 34 % / 48 % | 6.4 % / miss | 45 % | 0.060 / 0.128 | 7.9 % | 53 % | 5.6 s |
| Spoke edges (e-SFR) | 1 | 12 % / 19 % | 7.3 % / miss | 24 % | 0.044 / 0.132 | 9.1 % | 0 % | 8.3 s |

Before this set existed, the reader divided by the star's local mean and got the condenser-lit images wrong. MTF50 within
5 % / 10 %, before and now:

| Images | Before | Now |
|---|---|---|
| all 500 | 45 % / 61 % | 77 % / 90 % |
| condenser (217) | 29 % / 44 % | 76 % / 90 % |
| reflected light (56) | 14 % / 41 % | 61 % / 77 % |
| diffuse LED (126) | 50 % / 70 % | 70 % / 89 % |
| fluorescence (101) | 89 % / 96 % | 94 % / 100 % |
| not overexposed (406) | 48 % / 64 % | 84 % / 96 % |
| overexposed (94) | 32 % / 46 % | 44 % / 66 % |
| **200 other images, not used for tuning** | 44 % / 59 % | 74 % / 86 % |

On those 200 the median error is 1.6 % (7.4 % before), and 97 % of the 110 results graded high are within 10 %. They
are the fairest estimate; the reader was improved on the 500.

**What to do at the microscope:** keep the brightest areas below the camera's full scale (33 of the 49 misses are
overexposed), leave plain background around the star (without it the curve has to be extrapolated, which is less exact), switch the camera's gamma, sharpening and automatic contrast off, and note the condenser setting.

## Aberrations

```bash
python star_reader.py my_star.png --aberrations --pixel-size 0.65 --na 0.3                      # white light
python star_reader.py my_star.png --aberrations --pixel-size 0.65 --na 0.3 --wavelengths 0.52   # a filter
```

A star shows more than its MTF. An aberrated lens also shifts the fine spokes sideways against the coarse ones (coma), and blurs
some directions more than others (astigmatism). `--aberrations` fits the wavefront that explains all of it (`star_aberrations.py`),
with the same terms and signs as the [USAF reader](../USAF_reader/registration/README.md#aberrations), so the two can be compared, or
[combined](../Combined_analysis/README.md) when you have an image of each.

![The aberrations of the condenser example](examples/results/condenser_star_aberrations.png)

The condenser example (a 40x/1.3 lens under a condenser): on the image, the points where the transfer was measured; the MTF and
the sideways shift of the spokes in four directions, measured (dots) and fitted (lines); the wavefront at the star, the frame center
and corner; the PSF; the RMS wavefront over the field; and every term with its uncertainty. The fit gives an RMS wavefront of 0.083 waves
at the star where the truth is 0.063: this one is harder than most, with defocus 0.06 too high. The
[astigmatic example](examples/results/astigmatic_star_aberrations.png) comes out at 0.128 (true 0.126). Both are compared
term by term in [`aberrations.md`](examples/results/aberrations.md).

How:

1. **The data.** The reader already measures, for each direction and radius, how strong the spokes are and where they sit. Together
   that is the complex transfer function at several hundred frequencies and directions, over the part of the field the star covers.
2. **The model.** The transfer function of a pupil with the wavefront W(ρ; h) at field position h: the five Seidel terms (defocus,
   spherical, coma, astigmatism, field curvature), focus tilt, coma, astigmatism and trefoil of the lens alone, and the next order
   (secondary astigmatism, spherical and coma). Each wavelength counts, with axial color. The camera's pixels, the charge spreading
   between them and, for a color camera, its color interpolation are included. So is the lens's distortion, which bends the spokes: without it,
   a star imaged with 2.5 to 5 % distortion looked like an aberration of up to several waves.
3. **Condenser light.** Under a condenser that doesn't fill the objective's aperture, fine spokes are transferred differently
   (partially coherent light). The reader tells this from the star, and fits the condenser's aperture too, or takes it from
   `--condenser-na`. When neither kind of light fits well, both are tried.
4. **The fit** is robust least squares from 200 random starts or more, since quite different wavefronts can blur nearly alike.

The JSON gets an `aberrations` block and the figure is `<name>_star_aberrations.png`. The result to trust is
`wavefront_at_star`: the terms at the star in RMS waves (at 0.55 µm), with their uncertainty, the RMS wavefront and the Strehl ratio.
Values elsewhere in the field are extrapolated, unless the star covers much of it.

**Accuracy** (`benchmark/eval_aberrations.py`; images with a known wavefront from the three microscope sets, each fitted with the
diffraction limit given and without it):

| Images | Diffraction limit | n | Wavefront error, median (waves RMS) | 90th percentile | True RMS, median | Error of the RMS, median | Error within the stated ± (2σ) |
|---|---|---|---|---|---|---|---|
| field aberrations | given | 28 | 0.007 | 0.057 | 0.213 | 0.003 | 98 % |
| field aberrations | fitted | 28 | 0.011 | 0.079 | 0.213 | 0.003 | 97 % |
| microscope, focus tilt, axial color | given | 28 | 0.012 | 0.082 | 0.053 | 0.004 | 98 % |
| microscope, focus tilt, axial color | fitted | 28 | 0.026 | 0.137 | 0.053 | 0.014 | 96 % |
| lab images | given | 30 | 0.035 | 0.099 | 0.082 | 0.007 | 92 % |
| lab images | fitted | 30 | 0.041 | 0.138 | 0.082 | 0.010 | 89 % |

The error is the RMS over the pupil of fitted minus true, over all 13 terms. Of 90 images the reader found no star in 4 (small ones,
badly blurred). Lab images have terms the model leaves out, uneven light and printed spokes a little too wide, so they do worst. The stated
uncertainties hold: 89 to 98 % of the true values lie within 2σ (95 % expected). Where the star itself was vignetted (10 images) the
median error is 0.028 waves, against 0.016 elsewhere. A fitted diffraction limit is within 3 % (median), but about 50 % or more off
on a tenth of the images. A fit takes about 12 s.

![Fitted against true terms](benchmark/results/aberrations.png)

**What one image can't tell.** Defocus, spherical, astigmatism and field curvature share one undetermined sign, as with the USAF
slide (reported with spherical ≥ 0). And without the NA, a larger diffraction blur looks much like a smaller one with some defocus:
give `--na` and the pixel size whenever you know them. Vignetting is not modeled.

## Examples

`python examples/run_examples.py` regenerates nine benchmark images from their seeds (the images are not
stored), reads them, and compares the result with the truth. Lines are the true MTF, dots the measured one,
in four of the eight directions. The gray band is below the star's coarsest frequency.

![Examples vs truth](examples/results/examples_vs_truth.png)

| Example | What it shows | Spoke pairs found (true) | MTF50 measured / true | MTF10 measured / true | Mean-curve RMS error |
|---|---|---|---|---|---|
| tilted | camera photo, star tilted (aspect 1.28) and cut by the frame, 144 spoke pairs | 144 (144) | 0.1502 / 0.1503 (-0.1 %) | 0.2755 / 0.2762 (-0.3 %) | 0.0009 |
| astigmatic | microscope off axis: astigmatism, coma, vignetted pupil; MTF50 varies with direction | 72 (72) | 0.1239 / 0.1230 (+0.8 %) | 0.3270 / 0.3216 (+1.7 %) | 0.0032 |
| sinusoidal | sinusoidal star, microscope with coma (a PSF halo) | 72 (72) | 0.1071 / 0.1067 (+0.4 %) | 0.2748 / 0.2756 (-0.3 %) | 0.0031 |
| cut | star larger than the frame, slight defocus, 48 spoke pairs | 48 (48) | 0.1580 / 0.1575 (+0.3 %) | 0.2778 / 0.2812 (-1.2 %) | 0.0046 |
| fluorescence | 40x/0.65 achromat, GFP fluorescence: field stop in view, vignetting, field-varying PSF | 72 (72) | 0.1287 / 0.1245 (+3.4 %) | 0.3796 / 0.3709 (+2.3 %) | 0.0087 |
| oil_100x | 100x/1.40 oil, 2.4 µm camera: a 40 µm star 2,000 px across, read from partial arcs | 144 (144) | 0.0325 / 0.0306 (+6.2 %) | 0.0667 / 0.0707 (-5.8 %) | 0.0103 |
| condenser | 40x/1.3 oil, chrome star lit through a condenser (NA 0.64 of the objective's), uneven lamp | 36 (36) | 0.1560 / 0.1560 (+0.0 %) | 0.2870 / 0.2892 (-0.8 %) | 0.0040 |
| reflected | 60x/1.2 water, reflected light, strong astigmatism: MTF50 varies 2.4-fold with direction | 36 (36) | 0.1122 / 0.1126 (-0.4 %) | 0.2859 / 0.2922 (-2.1 %) | 0.0030 |
| overexposed | a miss: clear areas far beyond the camera's full scale; graded low | 100 (100) | 0.1602 / 0.1155 (+38.7 %) | 0.3070 / 0.2904 (+5.7 %) | 0.0913 |

The reader's own figures for the astigmatic example: the curves and MTF50 by direction, and the overlay with
the 50 % contour, which is farther out where the spokes blur sooner.

![MTF](examples/results/astigmatic_star_mtf.png)

<img src="examples/results/astigmatic_star_overlay.png" width="420" alt="Overlay">

## Limitations

What the main method's misses (MTF50 more than 10 % off) come from: 22 of the 500 realistic images, 16 of the
500 single-PSF microscope images, and 73 of the 1,000 images through a microscope.

- **The star isn't found** (14, 4 and 22). On 36 of these 40 images the spokes are blurred even at the star's rim: the
  true MTF50 is at or below the coarsest frequency the star shows, typically many spokes (90–144 pairs) on a small or
  strongly blurred star. Use a larger star or fewer spokes. 10 of the 22 through a microscope are also fluorescence
  images with about 150 photons or fewer. On 2 more of those images the spoke count is wrong (both graded low).
- **Clipping** (4, 4 and 16, with more than 2 % of the pixels near the star clipped). Pixels at full scale or zero
  flatten the spokes and make the MTF read too high. The reader warns above 0.5 %; lower the exposure.
- **No usable background** (most of the remaining misses). When the background around the star is hidden (a
  border ring, the frame, a star much larger than the field), uneven or clipped, the reader falls back to the center
  disk, the plateau levels or the extrapolation. The extrapolation is the weakest: it can't fully see a PSF halo below the star's coarsest frequency. Leave some
  plain background around the star in the image.
- **Few photons** (25 of the microscope misses, 11 of them stars not found, have under 300 photons at the brightest
  spoke). Average frames or expose longer.
- **Large blur** (9 microscope misses with an Airy radius of 8 px or more). Use a lower magnification, a
  larger star, or fewer spokes, so the spokes are resolved over more of the star.
- **A field stop in view** (16 microscope misses). Its dark edge hides or replaces the background around the
  star. Open the field stop, or move the star to the center of the field.
- **Binary or sinusoidal** is told wrong on 7, 2 and 5 images, mostly stars too blurred to show a third harmonic, which
  the reader notes. MTF50 is usually still right on them (3 of the 14 are misses), but can be off by up to a factor 4/π.
- **Not every pattern without a star is refused**: a checkerboard can be read as one. Check the overlay.
- **Frequency range.** A star shows frequencies from N/(2π·R_outer) to the frequency at its innermost
  measurable radius; outside that there is no curve. Use a star with more spokes, or a larger one, to reach
  lower frequencies.
- **Field dependence.** The MTF is that of the star's area. For a field map, image the star at several field
  positions.
- **Condenser light.** Telling the lamp's shape from the condenser's darkening is the largest remaining error on
  properly exposed lab images: 7 of their 16 misses are lit this way, with MTF50 off by 11 to 28 % or not found. A clear background around the star
  helps most.
- **The target itself.** Rough or rounded spoke edges and spokes printed too wide or narrow lower or raise the contrast of the
  finest spokes. The reader measures what the star shows, so this is counted as the microscope's.
- **Aberrations** are measured at the star. How they change across the field takes several star images, or a USAF slide as well
  ([`Combined_analysis`](../Combined_analysis/README.md)). Vignetting is not in the model.
- **Gamma** is not corrected: the image must be proportional to the light.
- No real sector-star photos have been tested yet: the benchmark is synthetic, including the lab photos.
