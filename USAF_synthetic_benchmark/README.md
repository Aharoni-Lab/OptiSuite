# Synthetic USAF benchmark

1,000 randomized USAF 1951 images with exact ground truth, in two sets of 500. Both readers are scored on
them with no hints (no pixel size, no group):

- **`images/`, realistic** (`rs_`): the variety a deployed tool will see, with Gaussian blur.
- **`images_micro/`, microscopy** (`rm_`): a diffraction-limited objective with Seidel aberrations (defocus,
  spherical, coma, astigmatism, field curvature) and vignetting. The blur changes across the field.

A third set, **`images_obstructed/`** (`ro_`), has 400 of the microscopy images again, each with something on the bars, and
**`images_obstructed_fresh/`** has 200 more on seeds that nothing was tuned on. See
[The obstructed set](#the-obstructed-set).

For every image there is a picture with each reader's boxes and scan lines and the contrast curves against
the truth (see [Pictures for every image](#pictures-for-every-image)).

![16 of the 500 microscopy images, with the truth and both readers' answers](results/images_micro/sample_sheet.jpg)

## Results

These are the two methods on their own, without any input. The [USAF reader](../USAF_reader/README.md#accuracy) combines them into one
answer, and its accuracy is there.

| Set | Reader | Exact | Within 1 element | Off by ≥ 1 group | No answer / crash | Contrast error, 95th pct | Median time per read* |
|---|---|---|---|---|---|---|---|
| Realistic | Registration | **459 (92 %)** | **490 (98 %)** | 3 (1 %) | 5 | **1.7 %** | **19 s** |
| Realistic | Matched filter | 449 (90 %) | 475 (95 %) | 7 (1 %) | 17 | 1.8 % | 27 s |
| Microscopy | Registration | **421 (84 %)** | **474 (95 %)** | 10 (2 %) | 7 | 1.8 % | **18 s** |
| Microscopy | Matched filter | 407 (81 %) | 458 (92 %) | 15 (3 %) | 22 | **1.7 %** | 24 s |

\* 10 reads at a time on a 14-core laptop, so slower than on an idle machine.

**Latest changes** (both readers, scored on the same 1,000 images before and after):

| Set | Reader | Exact | Within 1 element | Off by ≥ 1 group | No answer |
|---|---|---|---|---|---|
| Realistic | Registration | 452 → 459 | 487 → 490 | 5 → 3 | 5 → 5 |
| Realistic | Matched filter | 408 → 449 | 440 → 475 | 22 → 7 | 25 → 17 |
| Microscopy | Registration | 378 → 421 | 450 → 474 | 15 → 10 | 8 → 7 |
| Microscopy | Matched filter | 334 → 407 | 401 → 458 | 45 → 15 | 28 → 22 |

The changes were tuned on these images, so they were also checked on 200 new ones (100 per set, other seeds) that
played no part in the tuning:

| New images (100 each) | Reader | Exact | Within 1 element | Off by ≥ 1 group | No answer |
|---|---|---|---|---|---|
| Realistic | Registration | 93 → 92 | 99 → 99 | 0 → 0 | 1 → 1 |
| Realistic | Matched filter | 84 → 89 | 90 → 93 | 2 → 1 | 6 → 6 |
| Microscopy | Registration | 79 → 91 | 91 → 95 | 3 → 2 | 5 → 3 |
| Microscopy | Matched filter | 75 → 87 | 85 → 93 | 6 → 2 | 6 → 5 |

So registration gains on aberrated images and is unchanged, within the noise, on the realistic ones. The matched filter
gains on both.

- **Both readers: a near miss ends the reading.** An element that fails while the next one passes used to be stepped
  over. It now has to read under 55 % of both its neighbors, as under dust or damage; otherwise it is the limit, and
  a note says that finer elements pass again. The truth here stops at the first failure too, with no stepping over, so
  part of the microscopy gain (about 13 images per reader) comes from following the same rule as the truth, not from
  measuring better.
- **Both readers: bars centered where they modulate most.** Each bar set's profile is now read where the pattern at the
  bars' own frequency is strongest, with a parabola across the middle of the bars instead of a single sample.
- **Registration: the sibling numbering is fitted.** When light sits where the chosen numbering has none, or is missing
  where it should be, the pose two groups over is fitted from the one found, and the better of the two is kept.
- **Matched filter: a finer pair is recognized by its pattern, not by its light.** Uneven light used to pass for an
  unresolved finer pair. The light now has to follow the layout of the 24 bar sets that pair would have.
- **Both readers: printed digits are weighed together.** When no single number is clear, the scores of all of them
  decide, leaving out numbers whose two candidates score alike.
- **Registration: a lone "7" is recognized.** The slide prints no element number 7 to compare it with, so a view with
  only that number legible used to be read as group 5. A number that scores under 0.5 against the digit the assumed
  numbering expects, under 0.6 against every other candidate, and doesn't match an upside-down 6 (a 9) is now taken
  for a 7, and a note says so. It put 4 microscopy images and one of the new ones exactly right and changed no other
  answer. Digits broken up by heavy noise can still pass for a 7; `--pixel-size` settles it.

The runs before these changes are kept as `runs/<set>/results_before_centering.jsonl` (not in git).

**Earlier changes.** The round before this one:

- **Registration: each bar set placed across its bars from its outer edges.** The pose puts a small bar
  set where the template's layout has it. On the real slides a set can sit a pixel or so off that (the
  separate element 2 of the even groups did, by about half a line width), and near the limit that moves
  the bar and gap samples onto the edges, which reads as no contrast: G6E2's horizontal bars read −2 %
  where the matched filter read 27 %. The set's two outer edges stay visible after the bars inside have
  merged, and their midpoint is its center whatever the blur or clipping, so each matched set is now
  centered there (at most half a line width). Exact reads went from 437 to 452 on the realistic set (16
  images better, 1 worse) and from 373 to 378 on microscopy (17 better, 11 worse, all by one element);
  the 95th-percentile contrast error fell from 1.7 % to 1.6 % and from 2.0 % to 1.8 %.
- **Matched filter: the unresolved-finer-pair test goes one level only.** When it found light where a finer
  pair should be, it renumbered by 2 groups and tested again, one level deeper. But a pair two levels finer
  is 16× smaller and sits inside the blurred blob of the first one, so the test passed there too: every
  image it renumbered by 4 or 6 groups was wrong (37 of 37, with pixel sizes up to 47 µm/px), while the
  first step was right on 42 of 46.
- **Matched filter: the printed group numbers decide in more cases.** When no two numbers read clearly, a
  numbering is still ruled out by a number that clearly isn't the digit it predicts there (the registration
  reader's rule, now shared in `group_digits.py`).

  Together: exact 398 → 408 and within one element 427 → 440 on the realistic set, 318 → 334 and
  383 → 401 on microscopy; whole-group errors 34 → 22 and 63 → 45 (44 images better, 1 worse, and on that
  one the groups are now numbered right). The runs before these changes are kept as
  `runs/<set>/results_before_alignment.jsonl`.

**Before that.** On the realistic set, before the changes below, registration read 80 % exactly
(91 % within one element) and the matched filter 60 % (67 %). The matched filter's contrast error was
first reported as 8.7 % at the 95th percentile. That was a scoring artifact: on targets rotated by about 90°
it named the horizontal and vertical lines by the image's axes. Scored against the bars' own directions, it
was 2.4 %.

- **Matched filter, dark bars.** Its check for an unresolved finer pair looked for light, so on dark bars
  the bright background always looked like a finer pair, and it read 2–6 groups too coarse. It now looks for
  shadow there. Dark-bar images went from 28 % exact to 73 %.
- **Matched filter, few elements in view.** It numbered the elements from which consecutive ones sit next to
  each other on the slide. With only a few elements paired, that left several numberings tied, and it gave up
  (73 crashes on the microscopy set, 41 on the realistic set). It now fits the slide's own layout to the
  paired bar sets under each numbering: the right one fits to under a line width or so, and wrong ones are
  tens of line widths off. On the 80 images where the old vote was decisive and right, the fit agreed every
  time, and on the crash images it numbered every answered image right. Two more tests follow if the fit
  is ambiguous: which numbering predicts elements that are really there, and which one makes the printed
  group numbers read clearly.
- **Matched filter, elements outside the frame.** Its reading stopped at the first element it couldn't find.
  On a crop showing, say, only the even groups, the next element (G3E1) is simply outside the image. Missing
  elements that the fitted layout puts outside the image are now stepped over, like cut-off ones. A missing
  element that should be in view still ends the reading.

  Together these took the matched filter from 75 % to 80 % exact on the realistic set and from 55 % to 64 %
  on microscopy, with no answers down from 62 to 25 and from 102 to 28. No image it read exactly before
  changed.
- **Both readers, interpolation loss.** Cubic interpolation damps the finest bars (the spline keeps 83 % of
  the modulation at 1.25 px lines). Both readers read 2–3 % low at 1–2 px lines and stopped one element early
  on borderline elements. They now divide by the spline's response at the bars' frequency.
- **Registration, obscured elements.** A failing element that reads at least 30 % below three finer ones
  can't be blurred. It is under dust, cut by the frame or off by a line width, so it is now stepped over.
- **Registration, coarser pairs in view.** It used to count light outside the coarsest pair against a
  pose. On wide views showing G0/G1, that favored the pose two groups too fine. Now that light is excused
  when the finer pose has light beyond its finest pair.
- **Registration, the light tests.** A pose two groups off puts a template pair where the slide has nothing,
  and the reader checks for light there. Three faults kept that check from working on microscopy images:
  - On dark bars the background level was the 30th percentile of the image, a gray between bars and slide.
    The reference light came out negative and the checks were switched off. That is why dark-bar images
    had twice the whole-group errors of bright-bar ones.
  - One level for the whole image read empty slide in a vignetted corner as lit. Light is now measured
    against a smooth map of the empty slide's level (a gray-scale opening or closing a fifth of the image
    wide).
  - Bar sets too small to match (under 0.6 px lines) were left out of the empty-slide check. But the wrong
    sibling's empty pair is often just that: a quarter of a pair the camera barely resolves. They now count,
    with the threshold scaled for how much the measuring box dilutes a tiny set's light. The check for a
    finer pair beyond the finest now needs 0.4 of the reference light, not 0.15: blur from the pair around
    lights that spot to about 0.3.
- **Registration, views of corners.** When no pair's block matches as a whole (a corner of G2/G3 next to a
  corner of G4/G5), the bar sets are now matched one by one from the pose search's placement, instead of
  giving no answer.

  Together these took registration from 69 % to 74 % exact on microscopy (84 % to 89 % within one element),
  with whole-group errors down from 39 to 22 and no answers from 18 to 8. On the realistic set it went from
  84 % to 86 % exact. No image it read exactly before changed, and the real photos read as before.
- **Registration, printed group numbers.** The bars can't tell a view of groups 2–7 from the same view of
  groups 4–9 on a high-resolution slide; only the printed digits differ. Registration now reads them with
  the matched filter's digit reader, against the slide's own element numbers. A group number that clearly
  isn't the digit a numbering predicts also rules that numbering out: past group 6 that is often the only
  evidence, since the slide prints no element number 7, 8 or 9. If the numbers settle it, the reader
  switches to the sibling pose with those labels, or relabels every group (G2–G7 → G4–G9) when the slide
  goes past the template. It took registration to 75 % exact (90 % within one element) on microscopy and to
  87 % (97 %) on the realistic set. Whole-group errors fell from 22 to 16 and from 16 to 5. No exact read was
  lost, and on the real photos the numbers confirmed the existing numbering on 23 of 32 and contradicted it
  on none.

The two readers agree on 456 realistic images, and 96 % of those agreements are exact. On the microscopy
set they agree on 444 images, 88 % exact.

The full tables, broken down by every property of the image, are in
[results/images/summary.md](results/images/summary.md) and
[results/images_micro/summary.md](results/images_micro/summary.md). The `scores.csv` next to each has one
row per image.

### Where they still go wrong

- **Few elements in view, and which group pair it is.** With under 12 of the G2–G7 elements in frame,
  registration is exact on 58–67 % and the matched filter on 58–71 %. Many such crops can't be settled by any
  reader. The slide is self-similar, so a view of, say, G2 and G4 looks exactly like one of G4 and G6, and
  the finer pair that would tell them apart is out of frame. With no legible group digits, the matched filter
  assumes the finest visible pair is the slide's finest, and says so in a note. That note is on 21 of its
  22 whole-group errors. `--pixel-size` (rough is fine) or `--coarsest-group` settles it.
- **Wide blur.** On microscopy views where the limit line is ≥ 4 px wide, the matched filter is exact on 80 % and
  registration on 85 % (88 % and 87 % at 2–4 px).
- **Spherical aberration** flattens the contrast curve near 20 %, so a point of contrast moves the limit by an
  element. With ≥ ½ wave, registration is exact on 79 % and the matched filter on 73 % (89 % each
  below ½ wave). Within one element, registration still gets 93 %.
- **The nesting.** The ¼-scale copies of each group pair allow a reading two groups off: registration does
  this on 1 realistic and 5 microscopy images, the matched filter on 7 and 10. Registration's "another pose
  fits almost as well" warning flags 6 of its 13 whole-group errors, and fires on under 2 % of its reads within one
  element. Where two printed numbers are legible, or a lone 7, they settle it.
- Field curvature, astigmatism, coma, mechanical vignetting, color, rotation, mirroring and file format each
  change either reader's exact rate by only a few points.

## MTF

The registration reader also estimates the system's MTF (see
[its README](../USAF_registration_method/README.md#mtf)). The generators know each image's true MTF exactly,
so `eval_mtf.py` scores it: the pre-sampling MTF across each kind of bar at the reader's patch, from the blur
kernel (realistic) or the Fourier-optics PSF there (microscopy), times the object raster and the pixel area.

| Set | Images with an MTF | RMS error, 0 to Nyquist (median / 90th pct) | MTF50 error (median, median \|err\|) | MTF50 within 5 % / 10 % |
|---|---|---|---|---|
| Realistic | 494 of 500 | 0.012 / 0.035 | −0.2 %, 1.5 % | 86 % / 96 % |
| Microscopy | 493 of 500 | 0.022 / 0.039 | +5.1 %, 6.7 % | 40 % / 69 % |

The slanted-edge MTF, from the largest suitable bar edges and measured independently, is scored the same way
against the truth where it measured:

| Set | Images with one | RMS error, 0 to Nyquist (median / 90th pct) | MTF50 error (median, median \|err\|) | MTF50 within 5 % / 10 % |
|---|---|---|---|---|
| Realistic | 353 of 500 | 0.002 / 0.006 | 0.0 %, 0.1 % | 100 % / 100 % |
| Microscopy | 307 of 500 | 0.032 / 0.079 | +5.0 %, 8.9 % | 33 % / 56 % |

Where there is none, the edges are clipped or no bars are wide enough for the blur.

Most images with no PSF-based MTF have no reading either. On the microscopy set, MTF50 reads a few percent high because
diffraction rings and aberration halos put some light further out than the fitted kernel reaches.
[`results/mtf_realistic.png`](results/mtf_realistic.png) and
[`results/mtf_microscopy.png`](results/mtf_microscopy.png) show a sample of curves against the truth (the slanted edge dotted);
`results/mtf_<set>.csv` has every image's errors.

## Aberrations

The microscopy set draws each image's optics from a Seidel wavefront (defocus, spherical, coma, astigmatism,
field curvature) with known coefficients, so `eval_aberrations.py` scores the registration reader's
`--aberrations` fit (see [its README](../USAF_registration_method/README.md#aberrations)) on 60 images, with
the Airy radius given (as when the NA is known) and fitted. Median error in waves (and the correlation with
the truth):

| Airy radius | Images | Defocus | Spherical | Coma | Astigmatism | Field curvature | RMS wavefront at the field points |
|---|---|---|---|---|---|---|---|
| given | 18, no vignetting | 0.04 (0.81) | 0.04 (1.00) | 0.03 (0.99) | 0.07 (0.94) | 0.19 (0.96) | 5 % (0.99) |
| given | 42, vignetting | 0.07 (0.78) | 0.08 (0.95) | 0.10 (0.69) | 0.18 (0.45) | 0.11 (0.79) | 8 % (0.96) |
| fitted | 18, no vignetting | 0.06 (0.77) | 0.05 (0.99) | 0.02 (0.99) | 0.12 (0.93) | 0.24 (0.94) | 10 % (0.94) |
| fitted | 42, vignetting | 0.08 (0.65) | 0.08 (0.96) | 0.09 (0.59) | 0.20 (0.56) | 0.11 (0.72) | 10 % (0.70) |

The even terms are compared with the sign that fits best (one image can't tell it). Vignetting (an
off-axis stop the generator draws for 70 % of the images) isn't in the model.
[`results/aberrations_given.png`](results/aberrations_given.png) and
[`results/aberrations_fitted.png`](results/aberrations_fitted.png) plot every estimate against the truth;
`results/aberrations_<mode>.csv` has them all.

## The realistic set

Every image is drawn from its own seed (`20261210 + index`), so the set regenerates exactly.

| Property | Range |
|---|---|
| Camera | 640×480 to 3088×2064, 12 sensor sizes; 8-bit (60 %), 12-bit or 16-bit |
| Magnification | 0.4–5 µm per pixel at the slide (log-uniform), so the limit falls anywhere from G3 to G7 |
| Framing | centered near the limit ± 35 % of the view (85 %) or anywhere on the slide; G0/G1 and the digits appear when in view; crops that cut through groups |
| Orientation | half within ±4° of 0/90/180/270°, half at any angle; mirrored 50 % |
| Polarity | bright bars on dark (65 %) or dark bars on bright |
| Optics | Gaussian PSF σ 0.6–4 px, elliptical up to 1.7:1 at any angle; a defocus disk on 30 %; radial lens distortion on 50 % (up to 4 % at the corner) |
| Light | signal 25–125 % of full scale (so ~45 % of images clip), stray-light floor, vignetting up to 45 %, a gradient of up to ±20 % |
| Sensor | shot noise (4k–30k e⁻ full well), read noise, hot pixels |
| Slide | dust specks and fibers (dark, or bright on a dark field) |
| File | PNG, or JPEG quality 70–95 on a quarter of the 8-bit images |

The slide is rasterized with exact area coverage at half the camera pixel. It is mapped through the camera
geometry and lens distortion onto a 2×2 sub-pixel grid, then blurred, binned to pixels, lit, given noise and
quantized.

Each bar set's contrast is computed from the same model in 1D:

1. The three bars are blurred by the PSF projected on the bar normal, plus the defocus disk's line spread
   and the raster's own blur.
2. The profile is sampled at the four sub-pixel offsets.
3. The gain, floor and clipping at that place in the frame are applied.

An element passes when both directions reach 20 % Michelson contrast and a line spans at least 1 px. The
limit is the last passing element before the first failure, coarse to fine, over the elements fully in the
frame.

**Check:** the truth was compared with noise-free renders, reading the rendered pixels along the same bars.
Where a line is wider than 4 px, the two agree to within 0.1 % on average (95th percentile 0.5–0.7 %). At
1.5–4 px the remaining 1–2 % comes from the check's own interpolation, not the truth.

## The microscopy set

`make_microscopy.py` keeps the camera, framing, light, sensor, slide and file of the realistic set, with
polarity 50/50. It replaces the optics and adds vignetting. Seeds are `20261211 + index`.

**The point spread function** is computed by Fourier optics. A circular pupil carries the Seidel wavefront

W = W020 ρ² + W040 ρ⁴ + W131 (h·ρ) ρ² + W222 (h·ρ)² + W220 |h|² ρ²

(defocus, spherical, coma, astigmatism, field curvature; h is the position in the field, 1 at the corner).
The PSF is |FFT of the pupil|², at 1 or 3 wavelengths (0.47/0.55/0.63 µm for white light, 60 % of
images).

| Term | Share of images | Range (waves) |
|---|---|---|
| Airy radius | all | 0.8–8 px (log-uniform) |
| defocus W020 | 60 % | ±0.5 |
| spherical W040 | 70 % | ±1.5 |
| coma W131 | 50 % | 0–1 at the corner |
| astigmatism W222 | 60 % | 0–1.2 at the corner |
| field curvature W220 | 85 % | ±1 at the corner, up to ±2.5 for small Airy radii |

All terms are capped for large Airy radii, so that the blur stays a realistic size. The PSF is computed on
a 9×7 grid over the field and blended bilinearly between grid points, so the blur changes across the frame.

**Vignetting**:
- Mechanical: a second stop shifted with field position clips the pupil to a cat's eye on 70 % of the
  images. Both the light and the PSF follow the clipped pupil.
- Natural: cos⁴ fall-off.

**The truth** uses the same PSF as the image at each bar set's position, projected onto the bar normal. Coma
makes this line spread lopsided, so where the bars appear isn't where the kernel's centroid puts them. Both
readers place the bars where the 3-bar pattern fits best, so the truth does the same. It shifts the profile
to where it correlates best with the bar pattern, within a line width of the centroid. Sampling at the
centroid had read 2–4 points low on coma images near the limit. Both readers agreed with each other and
disagreed with that truth, and it moved the truth limit on 62 of the 500 images. The view itself is still
chosen with the centroid placement, so the seeds give the same images as before.

**Check:** on 14 noise-free renders, read along the same bars, the truth agrees to a median of 0.2–0.6 %
(95th percentile 0.9–2.8 %) at every Airy radius. On the benchmark, both readers' contrast is within 2 % of
it at the 95th percentile.

## The obstructed set

The two sets above keep dust and fibers clear of the bars, so nothing in them tests whether a reader notices that it can't
measure a bar set. `obstruct.py` renders microscopy images again with one thing over a bar set: a speck, a fiber, a smear, a
bubble or the edge of a mount. It is painted before the blur, so the optics smear it as they smear the bars. Optics, framing
and camera are the source image's; the noise is new. The printed numbers are in one font on every machine.

Each image has two true limits, and is scored against both:

- **`truth_limit_clear`** is what the optics resolve with nothing on the slide, as in the clean sets.
- **`truth_limit`** steps over the bar sets with more than a quarter of their measured region covered (`cover_fail`), and is
  otherwise the same: the last element that passes before the first that fails. On 5 images (6 of the new ones) nothing
  is left; the right answer there is no limit, and a reader that gives none is scored exact.

A covered bar set is often only dimmed, with its lines still resolved. A reader that counts it is right about the optics, and
only `truth_limit_clear` shows that.

Half the set (`--target any`) has the obstruction anywhere, mostly off the limit. The other half has it on the limit element.
The first two images are specks on the limit. In this order, since images already there are skipped:

```bash
python3 obstruct.py --from images_micro --n 2 --target limit --kinds speck
python3 obstruct.py --from images_micro --n 200 --target any
python3 obstruct.py --from images_micro --start 200 --n 200 --target limit --cover 0.30 0.90 --seed 20261218
```

The new images come from their own sources, half with the obstruction anywhere and half on the limit element. Source 1186 is
left out, because it took over 15 minutes to render:

```bash
python3 make_microscopy.py --start 1000 --n 186 --seed 31000000 --out images_micro_fresh
python3 make_microscopy.py --start 1187 --n 14 --seed 31000000 --out images_micro_fresh
python3 obstruct.py --from images_micro_fresh --out images_obstructed_fresh --n 100 --target any --seed 32000000
python3 obstruct.py --from images_micro_fresh --out images_obstructed_fresh --start 100 --n 100 --target limit \
    --cover 0.30 0.90 --seed 33000000
```

### What leaving out blocked bars changes

The registration reader leaves out a bar set that fails and has lost over a quarter of its light. Exact limits with that check
off (`COVER_FAIL = float("inf")`, which gives the same limits as without the check), and on:

| Images | Reader | `truth_limit_clear`: off → on | `truth_limit`: off → on |
|---|---|---|---|
| New seeds, 200 | `USAF_reader`, rough scale given | 111 → **113** | 128 → 127 |
| New seeds, 200 | Registration, no hints | 106 → **107** | 116 → 115 |
| Obstructed, 400 | Registration, no hints | 219 → **227** | 244 → 252 |

On the clean sets, where the two limits are the same, registration goes from 414 to 415 of 500 (microscopy) and stays at 449 of
500 (realistic). These are below the totals at the top because the printed numbers here are drawn in another font.

**It rarely acts, mostly on mount edges, but then it often mends a large error.** It changes 16 of the 400 limits, and 5 of the
new 200 with either reader. Without it, those were up to 25 elements too coarse, or missing. None ended further from
`truth_limit_clear`, and no exact limit was lost against it.

**It can step past the limit.** When the element at the limit is covered and fails, and the next one passes, the limit comes out
one element too fine where it was too coarse before. That is what costs exact limits against `truth_limit`.

An earlier version left out every bar set that had lost the light, also those that still passed. It got 301 of the 400 against
`truth_limit`, which steps over covered sets by the same rule, but only 177 against `truth_limit_clear`. On the new seeds
`USAF_reader` got 89 with it. Nearly all the limits it lost there came out one element too coarse.

The matched filter has no such check. Against `truth_limit_clear` it reads 203 of the 400 exactly, and 101 of the new 200. Its
code hasn't changed since the 400 were read, so those reads are from the earlier commit named in the summary.

What else it doesn't do:

- **A straight edge** is recognized on 28 of the 68 images that have one, and on 13 of the 36 new ones. On the others, the bar
  sets behind it can still be left out one by one.
- **Clean images** sometimes get a note that a bar set is blocked: 31 of 500 microscopy, 14 of 500 realistic. The limit
  changed on 2 of the 1,000: one became right, and one went from no answer to one element off.
- **The thresholds were tuned** on the 400 images and the clean sets, so the new seeds are the fairer measure.

Full tables: [the 400](results/images_obstructed/summary.md), [the new 200](results/images_obstructed_fresh/summary.md).

## Pictures for every image

`make_report_images.py <set>` writes one picture per image to `runs/<set>/report/<image>.jpg`, with an
`index.html` listing them worst first. Each picture has:

- **Top left and right:** each reader's overlay of the whole image: its boxes on every bar set, its scan
  lines and its answer.
- **Bottom left:** registration's close-up at its limit, at one block per image pixel, with the scan-line
  samples (bar centers cyan, gaps magenta).
- **Bottom right:** contrast against spatial frequency.
  - The truth for horizontal and vertical lines, as lines.
  - Each reader's measurements, as points.
  - The 20 % threshold, the truth limit, and each reader's limit.
- **Title:** the image's settings (format, pixel size, rotation, polarity, Airy radius, aberrations,
  vignetting).

Eight of them per set are committed in `results/<set>/examples/`: four that both readers read right, and
four where one of them doesn't.

[![rm_0001: both readers right](results/images_micro/examples/rm_0001.jpg)](results/images_micro/examples/rm_0001.jpg)

Each reader's own full outputs (JSON, CSV, overlay, scan lines, CTF plot) are in
`runs/<set>/{reg,mf}/<image>/`.

## Running it

```bash
python3 make_realistic.py --n 500 --workers 8
```

```bash
python3 make_microscopy.py --n 500 --workers 8
```

```bash
python3 run_readers.py --images images --workers 10
```

```bash
python3 run_readers.py --images images_micro --workers 10
```

```bash
python3 run_readers.py --images images_obstructed --workers 10
```

```bash
python3 score.py images
```

```bash
python3 score.py images_micro
```

```bash
python3 score.py images_obstructed
```

```bash
python3 make_report_images.py images_micro --examples 8
```

```bash
python3 eval_mtf.py --images images
```

```bash
python3 eval_mtf.py --images images_micro
```

```bash
python3 eval_aberrations.py --given-airy --limit 60
```

```bash
python3 eval_aberrations.py --limit 60
```

- `make_realistic.py` and `make_microscopy.py` write `images/rs_NNNN.{png,jpg}` and
  `images_micro/rm_NNNN.{png,jpg}`, each with a `.json` sidecar holding every parameter and the per-element
  truth. The realistic set takes about 2 minutes, the microscopy set about 10. `make_microscopy.py --retruth`
  recomputes the truth of existing images without rendering them again.
- `run_readers.py` runs both readers with their plots and writes `runs/<set>/results.jsonl`. It resumes
  where it stopped. About an hour per set.
- `score.py <set>` writes `results/<set>/summary.md` and `scores.csv`.
- `eval_mtf.py --images <set>` runs the registration reader with its MTF and scores the MTF against the
  truth: `results/mtf_<set>.csv`, `.png` and `_summary.txt` (`<set>` named `realistic` or `microscopy` there).
  About 25 minutes per set.
- `eval_aberrations.py [--given-airy]` runs the reader's aberration fit on the microscopy set and scores it
  against the true Seidel coefficients: `results/aberrations_<given|fitted>.csv`, `.png` and `_summary.txt`.
  About 30 minutes for 60 images.
- `make_report_images.py <set>` writes the per-image pictures, `index.html` and
  `results/<set>/sample_sheet.jpg`.

`images/`, `images_micro/`, `images_obstructed/`, the `_fresh` sets and `runs/` are not committed; the seeds regenerate them exactly.
