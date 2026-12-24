# Synthetic USAF benchmark

1,000 randomized USAF 1951 images with exact ground truth, in two sets of 500. Every reader in `models/`
can be scored on them with no hints (no pixel size, no group):

- **`images/`, realistic** (`rs_`): the variety a deployed tool will see, with Gaussian blur.
- **`images_micro/`, microscopy** (`rm_`): a diffraction-limited objective with Seidel aberrations (defocus,
  spherical, coma, astigmatism, field curvature) and vignetting. The blur changes across the field.

For every image there is a picture with each reader's boxes and scan lines and the contrast curves against
the truth (see [Pictures for every image](#pictures-for-every-image)).

![16 of the 500 microscopy images, with the truth and both readers' answers](results/images_micro/sample_sheet.jpg)

## Results

| Set | Reader | Exact | Within 1 element | Off by ≥ 1 group | No answer / crash | Contrast error, 95th pct | Median time per read* |
|---|---|---|---|---|---|---|---|
| Realistic (500) | Registration | **454 (91 %)** | **484 (97 %)** | 8 (2 %) | 6 | 2.03 % | 63 s |
| Realistic (500) | Matched filter | 410 (82 %) | 442 (88 %) | 25 (5 %) | 18 | 1.98 % | 56 s |
| Microscopy (500) | Registration | **410 (82 %)** | **462 (92 %)** | 14 (3 %) | 9 | 1.92 % | 50 s |
| Microscopy (500) | Matched filter | 335 (67 %) | 401 (80 %) | 46 (9 %) | 29 | 1.80 % | 55 s |
| Obstructed (400) | Registration | **289 (72 %)** | **330 (82 %)** | 21 (5 %) | 20 | 4.27 % | 28 s |
| Obstructed (400) | Matched filter | 199 (50 %) | 276 (69 %) | 53 (13 %) | 34 | 3.39 % | 60 s |
| Case matrix (108) | Registration | **107 (99 %)** | 107 (99 %) | 1 (1 %) | 0 | 3.45 % | 34 s |
| Case matrix (108) | Matched filter | 106 (98 %) | **108 (100 %)** | 0 (0 %) | 0 | 1.38 % | 56 s |
| Realistic (500) | YOLO | 4 (1 %) | 8 (2 %) | 88 (18 %) | 370 | – | 8 s |
| Realistic (500) | SIFT (auto warp) | 1 (0 %) | 3 (1 %) | 52 (10 %) | 438 | – | 16 s |
| Realistic (500) | SIFT (forced) | 2 (0 %) | 3 (1 %) | 42 (8 %) | 452 | – | 13 s |
| Microscopy (500) | YOLO | 1 (0 %) | 8 (2 %) | 50 (10 %) | 431 | – | 9 s |
| Microscopy (500) | SIFT (auto warp) | 1 (0 %) | 2 (0 %) | 40 (8 %) | 456 | – | 12 s |
| Microscopy (500) | SIFT (forced) | 2 (0 %) | 2 (0 %) | 18 (4 %) | 475 | – | 11 s |
| Obstructed (400) | YOLO | 2 (0 %) | 6 (2 %) | 30 (8 %) | 358 | – | 22 s |
| Obstructed (400) | SIFT (auto warp) | 0 (0 %) | 0 (0 %) | 27 (7 %) | 370 | – | 22 s |
| Obstructed (400) | SIFT (forced) | 0 (0 %) | 1 (0 %) | 18 (4 %) | 379 | – | 22 s |
| Case matrix (108) | YOLO | 0 (0 %) | 0 (0 %) | 0 (0 %) | 108 | – | 8 s |
| Case matrix (108) | SIFT (auto warp) | 2 (2 %) | 4 (4 %) | 25 (23 %) | 72 | – | 18 s |
| Case matrix (108) | SIFT (forced) | 0 (0 %) | 1 (1 %) | 13 (12 %) | 93 | – | 12 s |

\* several reads at a time on a laptop, so slower than on an idle machine. The registration and matched-filter
reads of this table shared the machine with a second run, so their times are about double an ordinary run's.

YOLO and SIFT were read before 68 of the obstructed set's edge images were re-rendered with the obstruction
where its truth puts it (they need PyTorch, which this machine does not have). Both are near 0 % there either
way.

The four sets answer four different questions, and the drop down the table is the point: the realistic set
asks whether a reader works, the microscopy set what aberrations cost it, the obstructed set whether it
knows when it cannot measure, and the case matrix whether it is right when nothing is wrong with the
capture at all. The two merged readers are near perfect on the last of those and lose a third of their
accuracy on the third.

`yolo` and the two SIFT readers answer on between 0 % and 33 % of the frames of a set, and across all
1,508 they read 15 exactly right. That is not a verdict on the readers so much as on what they expect to
be handed: see
[What the outside readers need](#what-the-outside-readers-need). They take no contrast curve and no pixel
size, so the contrast column is empty for them.

**Latest changes** (both readers, scored on the same 1,000 images before and after). The figures in these
notes are from the run that was current when each change landed, so they do not match the table above,
which is the present run on the present readers:

- **Registration: each bar set placed across its bars from its outer edges.** The pose puts a small bar
  set where the template's layout has it. On the real slides a set can sit a pixel or so off that (the
  separate element 2 of the even groups did, by about half a line width), and near the limit that moves
  the bar and gap samples onto the edges, which reads as no contrast: G6E2's horizontal bars read −2 %
  where the matched filter read 27 %. The set's two outer edges stay visible after the bars inside have
  merged, and their midpoint is its center whatever the blur or clipping, so each matched set is now
  centerd there (at most half a line width). Exact reads went from 437 to 452 on the realistic set (16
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

**Earlier changes.** On the realistic set, before the changes below, registration read 80 % exactly
(91 % within one element) and the matched filter 60 % (67 %). The matched filter's contrast error was
first reported as 8.7 % at the 95th percentile. That was a scoring artefact: on targets rotated by about 90°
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

The two readers agree on 410 realistic images, and 96 % of those agreements are exact. On the microscopy
set they agree on 360 images, 87 % exact.

The full tables, broken down by every property of the image, are in
[results/images/summary.md](results/images/summary.md) and
[results/images_micro/summary.md](results/images_micro/summary.md). The `scores.csv` next to each has one
row per image.

### Where they still go wrong

- **Few elements in view, and which group pair it is.** With under 12 of the G2–G7 elements in frame,
  registration is exact on 33 % of the realistic set's 12 such views and 71 % of the microscopy set's 55, the
  matched filter on 17 % and 53 %. Many such crops can't be settled by any
  reader. The slide is self-similar, so a view of, say, G2 and G4 looks exactly like one of G4 and G6, and
  the finer pair that would tell them apart is out of frame. With no legible group digits, the matched filter
  assumes the finest visible pair is the slide's finest, and says so in a note. That note is on 61 of its
  71 whole-group errors. `--pixel-size` (rough is fine) or `--coarsest-group` settles it.
- **Wide blur.** The matched filter falls off on views where the limit line is ≥ 4 px wide (60 % exact on
  microscopy, against registration's 81 %): fewer elements are paired there.
- **Spherical aberration** flattens the contrast curve near 20 %, so a point of contrast moves the limit by an
  element. With ≥ ½ wave, registration is exact on 78 % and the matched filter on 56 % (86 % and 76 %
  below ½ wave). Within one element, registration still gets 91 %.
- **The nesting.** The ¼-scale copies of each group pair allow a reading two groups off: registration does
  this on 5 realistic and 6 microscopy images, the matched filter on 13 and 24. Registration's "another pose
  fits almost as well" warning flags 14 of its 22 whole-group errors, and fires on 21 of its 946 reads within
  one element. Where the printed numbers are legible, they settle it.
- Field curvature, astigmatism, coma, mechanical vignetting, color, rotation, mirroring and file format each
  change either reader's exact rate by only a few points.

## MTF

The registration reader also estimates the system's MTF (see
[its README](../USAF_registration_method/README.md#mtf)). The generators know each image's true MTF exactly,
so `eval_mtf.py` scores it: the pre-sampling MTF across each kind of bar at the reader's patch, from the blur
kernel (realistic) or the Fourier-optics PSF there (microscopy), times the object raster and the pixel area.

| Set | Images with an MTF | RMS error, 0 to Nyquist (median / 90th pct) | MTF50 error (median, median \|err\|) | MTF50 within 5 % / 10 % |
|---|---|---|---|---|
| Realistic | 494 of 500 | 0.013 / 0.037 | −0.4 %, 1.6 % | 85 % / 95 % |
| Microscopy | 492 of 500 | 0.021 / 0.039 | +4.6 %, 6.3 % | 41 % / 68 % |

The slanted-edge MTF, from the largest suitable bar edges and measured independently, is scored the same way
against the truth where it measured:

| Set | Images with one | RMS error, 0 to Nyquist (median / 90th pct) | MTF50 error (median, median \|err\|) | MTF50 within 5 % / 10 % |
|---|---|---|---|---|
| Realistic | 353 of 500 | 0.002 / 0.006 | 0.0 %, 0.1 % | 100 % / 100 % |
| Microscopy | 306 of 500 | 0.032 / 0.078 | +4.9 %, 8.9 % | 33 % / 55 % |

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
| given | 18, no vignetting | 0.04 (0.81) | 0.04 (1.00) | 0.03 (1.00) | 0.07 (0.94) | 0.21 (0.96) | 5 % (0.99) |
| given | 42, vignetting | 0.07 (0.66) | 0.08 (0.95) | 0.10 (0.69) | 0.17 (0.56) | 0.11 (0.80) | 8 % (0.95) |
| fitted | 18, no vignetting | 0.06 (0.78) | 0.05 (0.99) | 0.03 (0.99) | 0.06 (0.93) | 0.19 (0.95) | 8 % (0.96) |
| fitted | 42, vignetting | 0.09 (0.67) | 0.08 (0.95) | 0.08 (0.66) | 0.19 (0.55) | 0.10 (0.81) | 11 % (0.72) |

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
| Framing | centerd near the limit ± 35 % of the view (85 %) or anywhere on the slide; G0/G1 and the digits appear when in view; crops that cut through groups |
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

### The printed numbers

The slide carries its group and element numbers and the images have them: `make_realistic.py` draws the
layout's 60 printed strings with the target generator's own text renderer, skipping only those outside the
frame or under three sub-pixels tall. Typically 8 to 37 of them are in view. This matters for reading a
reader's group errors, because each group pair on the target is an exact quarter-scale copy of the pair
around it, so the bars alone fix the numbering only up to steps of two groups and the printed numbers are
what settle it.

## Fault tags

The two big sets vary about twenty things at once, so a bare 69 % says a reader is right most of the time
without saying when it is wrong. `faults.py` labels every image with the conditions it carries, derived only
from its own truth sidecar, so a tag describes the capture and never a reader's opinion of it:

```bash
python3 faults.py --describe                  # the taxonomy: 31 tags in seven groups
python3 faults.py images_micro --prevalence   # how often each fires, to check the thresholds
```

Thresholds come from the distributions the generators actually sample, aimed between a tenth and a third of
a set -- a tag on every image separates nothing, and a tag on three measures nothing. That is why the Seidel
terms carry different thresholds in waves: each is sampled over a different range, so one quarter-wave line
would fire on two thirds of the set for spherical and a fifth for defocus. The tags that sit near half a set
(`8-bit`, `mirrored`, `dark-bars`, `off-axis`) are not severities but genuine either/or conditions, and are
left alone.

`score.py` uses them for the **Which faults cost the most** table: for every tag, each model's share read
exactly right with the fault, without it, and the gap in percentage points, worst first. The tags overlap,
so a gap is the cost of that condition and whatever travels with it, not of that condition alone.

Read the positive rows with care: they are usually selection, not robustness. Both readers score *better* on
the microscopy set's `blurred`, `dark-bars`, `defocus` and `cats-eye` images, by 4 to 12 points, because a
heavy blur puts the limit on a coarse element and a coarse element is an easy read. The tag says what the
capture was; it cannot say whether the answer was hard. Where a condition makes the answer coarser, its
column measures the easier answer as much as the harder capture.

## The obstructed twins

Both generators deliberately keep dust and fibers clear of every G2-G7 bar set, by 3 sigma + 2 px, so the
stored truth stays exact. That makes the clean sets a clean measurement of optics and sampling, and leaves
the benchmark with nothing covering the thing being measured. `obstruct.py` adds that axis as a separate
set, so the clean sets keep their meaning:

```bash
python3 obstruct.py --kinds-help
python3 obstruct.py --preview images_micro/rm_0000.json --target limit    # what it would cover, no render
python3 obstruct.py --from images_micro --n 100 --target any --workers 7
```

Five kinds -- `speck`, `fiber`, `smear`, `bubble`, `edge` -- are multiplied into the transmission *before*
the blur, at the same point as the dirt, so they are blurred by the same PSF: a speck on the slide, not a
sticker on the picture. Each is sized to block a chosen share of the region a reader actually samples
(`--cover`), which is what gives the set a spread either side of the threshold; the coverage written to the
sidecar is always re-measured from the mask.

Putting something on the bars changes the question, so the sidecar carries both answers:

| Key | Meaning |
|---|---|
| `truth_limit_clear` | the limit from the optics alone, the exact model, as in the clean sets |
| `truth_limit` | the finest element that passes **and** is still measurable: what a perfect reader should say |
| `obstructed` | per bar set, the share of its sampled region that is covered |
| `unmeasurable` | the bar sets past `cover_fail` (0.25), the convention this set is scored by |

Covering an element *coarser* than the limit does not move the truth: a reader is expected to step over it
(`--skip-isolated`, and the registration reader's obscured-element logic), and whether it does is what this
axis measures. Covering the limit element moves the truth to the next coarser measurable element. A twin
keeps the optics, framing and camera of the image it came from but draws fresh noise, so it is not a
pixel-for-pixel pair.

`--target` decides which element gets covered, and the default, `any`, is not the one to build a set with:
it put the obstruction on the limit in only a tenth of 200 twins, too few to measure anything. The set as
scored is two batches -- 200 at `--target any` as a control, where the obstruction is mostly a distractor,
and 200 at `--target limit --cover 0.30 0.90`, where it covers the limit element and the truth moves on four
out of five.

That split is what the axis is for, and the two batches separate cleanly:

| | Images | Exact (reg / mf) | Mean signed error |
|---|---|---|---|
| Obstruction on a coarser set, limit unchanged | 212 | 71 % / 64 % | -0.70 / -0.43 |
| Obstruction on the limit, truth moves coarser | 188 | 39 % / 36 % | **+0.95** / **+0.84** |

A distractor costs registration about five points against its 76 % on the clean microscopy set, so stepping
over an obscured element mostly works. Covering the limit is the failure: a signed error of almost exactly
+1 element means both readers report the covered element regardless, measuring through the blockage and
returning a limit the pixels do not support. Neither reader has any notion of a bar set being *unmeasurable*
rather than merely low in contrast, which is the gap this set exists to show.

## The case matrix

The random sets measure the distribution a reader meets in practice; which group and element combinations
turn up is an accident of the draw, and a combination that never came up was never tested. `make_cases.py`
builds the other half: one image per named cell, identified by its coordinates rather than a seed, so
`cs_G5E3_medium_center_square_bright_plain` is the same image on any machine and can be regenerated alone.

```bash
python3 make_cases.py --list                  # the planned cases, nothing rendered
python3 make_cases.py --workers 7             # the default sweep: limit x sensor, 108 cases
python3 make_cases.py --axes limit place rot  # a different slice
python3 make_cases.py --matrix                # which cells came out as asked
```

Axes: `limit` (each of the 36 elements as the intended truth limit), `sensor` (how much of the slide is in
frame), `place` (the limit element center, edge or corner of the frame), `rot`, `pol`, `mirror`. Everything
else sits at a clean baseline -- no dust, no JPEG, no distortion, no vignetting, little noise -- because a
case matrix is for isolating one variable; `--noise` and `--jpeg` put those back when they are the variable.

Placing the limit on a chosen element is the trick. Line width in camera pixels has to clear 1.0 for an
element to pass, so the pixel size is pinned first (the target is rendered 2.6 px wide) and the blur is then
found by bisection, on the same `truth_for` that writes the sidecar, so the truth limit lands exactly on the
element asked for. The two are coupled -- a fine limit needs a small pixel size, which narrows the field of
view -- which is why "how many elements are in frame" is set by the sensor size rather than being an axis of
its own. Cells that cannot be reached are still written, with both the requested and the achieved limit, and
`--matrix` reports which came out as asked.

The bisection aims at the middle of the interval, not at its edge, and that detail is the whole value of the
set. A whole range of blurs puts the limit on the element asked for, and both ends of that range are knife
edges: at the sharp end the next finer element has only just dropped under the 20 % contrast threshold, at
the blurred end the element asked for is about to drop under it itself. Targeting either end gives a case
where the deciding contrast reads 0.200 against a 0.200 threshold, so every reader whose contrast estimate
is high by a thousandth reads one element finer, and the matrix measures rounding instead of the reader --
which is exactly what the first sweep did, handing both readers a spurious +1 element bias on every cell.
Centring the blur leaves both margins near 0.04, about twice the readers' 95th-percentile contrast error.
Each sidecar records `margin` with the contrast at the limit and at the next finer element, and the
generator prints them, so a return to the knife edge shows up in the first line of output.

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

Eight of them per set are committed in `results/<set>/examples/`: four that both merged readers read
right, and four where one of them doesn't. "Both right" means `reg` and `mf`, not every reader in the run
— with the branch readers scored, almost nothing is exact for all five. The case matrix has seven, because
only three of its 108 are a miss for either reader.

[![rm_0001: both readers right](results/images_micro/examples/rm_0001.jpg)](results/images_micro/examples/rm_0001.jpg)

Each reader's own full outputs (JSON, CSV, overlay, scan lines, CTF plot) are in
`runs/<set>/<model>/<image>/`, the model named as on the command line with `:` as `_` (so `sift:auto`
writes to `runs/<set>/sift_auto/`).

## The models

Which readers the benchmark scores is `models/`, one adapter per reader. `run_models.py --list` says what
each needs and whether it can run here:

| Name | Reader | Gives | Hints it takes |
|---|---|---|---|
| `reg` | template registration (`USAF_registration_method/`) | limit, contrast per bar set, pixel size | pixel size |
| `mf` | matched filter (`USAF_matched_filter_reader/`) | limit, contrast per bar set, pixel size | pixel size, coarsest group |
| `yolo` | OmniTargetReader, from `origin/OmniTargetReader` | limit | – |
| `sift:auto` | SIFT + YOLO classifier, from `origin/usaf_target`, its own warp choice | limit | – |
| `sift:sift` | the same, forced onto the SIFT warp | limit | – |
| `regm` | template registration, as the working tree has it | limit, contrast per bar set, pixel size | pixel size |
| `regfm` | the same read, contrast from the forward model instead | limit, contrast per bar set, pixel size | pixel size |
| `regfmb` | the same read, the two combined by inverse variance | limit, contrast per bar set, pixel size | pixel size |

A reader that names only the limit is simply absent from the contrast and pixel-size tables; everything
else scores it like the rest.

The last three come out of one read, so `run_models.py` would do the same work three times over. Use
`run_forward_model.py` instead: one read per image, all three rows, resumable, and it writes to its own
`results_forward_model.jsonl` rather than the shared results. `regm` is there because `reg` in the shared
results was read by a committed version of the reader; comparing a new reading against it would mix a
change in the forward model with whatever else moved in between.

Two scripts go with them. `score_margin.py` scores readers by how close the truth's own call was -- the
single most useful cut of this benchmark, because a reader's exact rate is mostly decided by how many
images sit within a contrast point of the threshold, and that is a property of the images, not the reader.
`diagnose_error.py` splits a contrast error into geometry, noise and what is left, by evaluating the truth
at the reader's own sample points and by re-rendering each image with its sensor made noiseless; it is what
says whether a reader is worth improving and where.

### What the outside readers need

The three readers from the other branches answer rarely and are almost never right, and the reason is one
thing, not a general weakness: **OmniTargetReader calibrates its coordinates from a white square.**
`find_square_corners` thresholds the frame with Otsu, takes every 4-sided contour, and keeps those whose
sides agree within 10 %, whose corners sit within 5° of a right angle, and **at least 70 % of whose
interior is brighter than pixel value 200**. The group and element numbering is then laid out from that
square. Our slides render the bar pattern and nothing else, so there is no such fiducial to find.

Running that test on its own, without the network, settles it across all 1,508 images: a frame that holds
no acceptable square is **never** read — 0 answers in 1,226 such frames, across all four sets — and the
41 frames that hold one but still fail do so in a later stage. The case matrix is the clean end of the
benchmark and it fares worst of all: those renders sit right on the threshold, peaking between 200 and
203, so no contour has 70 % of its interior above it, none of the 108 holds a square, and `yolo` answers
on none of them.

That also explains the shape of the failure rather than just its size:

- **It never reads a dark-bars frame.** For `yolo` the square test says why: on a dark-bars capture the
  only large bright region is the background, whose contour is the frame itself, and an oblong frame fails
  the 10 % side test. All three readers happen to share the outcome — 0 answers in 603 dark-bars frames,
  every set — but only `yolo`'s cause is established here; the SIFT readers fail further upstream.
- **Where it does answer, it has found an accidental square** — a saturated blob that happens to look
  square. On the realistic set the frames it answers on have a median 8.3 % of pixels above 200; the ones
  it passes over have 0.000 %.
- **So its answers are anchored to nothing.** Errors spread from −29 to +12 elements with no spike at −6,
  −12 or −24, so this is not a numbering convention that could be mapped back.

Inverting the 60 dark-bars frames it refused makes it answer on 49 of them and read 3 right: normalizing
polarity buys confident wrong answers, not reads, which is worse in the field than silence. The honest fix
is to render the slide's calibration square, which is a change to the generators rather than to the reader.

The SIFT readers fail earlier and for their own reasons. Of their 2,735 failures over the four sets, 1,580
give up without raising, in the pattern-crop stage, with `Pattern crop classifier unresolved`. The other
1,155 are the reader falling over: 982 an unhandled `ValueError: not enough values to unpack`, 122 the
helper process dying without printing anything at all, 33 an `UnboundLocalError` on an unset `center_x`,
13 a `NoneType` subtraction, and 5 odder still. Inverting polarity moves them barely at all (0 of 60 to
5 of 60). The install is sound: the same reader
returns G7E3 in 3.9 s on the demo image shipped in its own `test_img/`.

Both helpers used to record a bare `no result` for these, because the readers say why on stdout and return
nothing. They now capture that line, so a future run names the reason in `runs/<set>/results.jsonl` and in
the summary's failure table. The runs already recorded predate that and still read `no result`.

**The two branch readers need exporting first.** They were never merged, so `setup_models.py` pulls the
few files each needs out of its branch with `git archive`, into `external/`, which is not committed:

```bash
python3 setup_models.py
```

Both need `ultralytics` (and so torch). Point `USAF_BENCH_OMNI` / `USAF_BENCH_SIFT` at a checkout of your
own to use that instead.

**Adding a reader** is a module in `models/` that exposes `MODELS = [Model(...)]` with a `run(image,
out_dir, hints)` returning the limit (and the contrast curve and pixel size, if it has them), plus its name
in `_ADAPTERS`. Nothing else changes: the runner takes the name on the command line, and the scorer picks
the models out of `results.jsonl` and labels them from the registry.

### Hints

The headline runs give every reader no hints, as a deployed tool gets none. `--hint` passes one from the
image's own truth to the readers that accept it, which measures what knowing it is worth. Those runs are
kept apart, under `runs/<set>/hints-<name>/`, and are scored with `--runs`:

```bash
python3 run_models.py --images images_micro --models reg mf --hint pixel-size
```

```bash
python3 score.py images_micro --runs runs/images_micro/hints-pixel-size --out results/images_micro/hints-pixel-size
```

A truth-exact pixel size flatters a reader: in the field it comes from a nominal magnification and a camera
pixel, and is a few to tens of percent off. `--hint-error 0.3` multiplies each image's pixel size by a factor
between ÷1.3 and ×1.3, fixed per image (from a hash of its name, so reruns and readers see the same one) and
spread evenly in log. Those runs go to `runs/<set>/hints-pixel-size-err30/`:

```bash
python3 run_models.py --images images_micro --models reg --hint pixel-size --hint-error 0.3
```

## Running it

```bash
python3 make_realistic.py --n 500 --workers 8
```

```bash
python3 make_microscopy.py --n 500 --workers 8
```

```bash
python3 run_models.py --images images --workers 10
```

```bash
python3 run_models.py --images images_micro --workers 10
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
python3 score.py images_cases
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

```bash
python3 obstruct.py --from images_micro --n 100 --workers 7
```

```bash
python3 make_cases.py --workers 7
```

- `make_realistic.py` and `make_microscopy.py` write `images/rs_NNNN.{png,jpg}` and
  `images_micro/rm_NNNN.{png,jpg}`, each with a `.json` sidecar holding every parameter and the per-element
  truth. The realistic set takes about 2 minutes, the microscopy set about 10. `make_microscopy.py --retruth`
  recomputes the truth of existing images without rendering them again.
- `run_models.py` runs the chosen models with their plots and writes `runs/<set>/results.jsonl`. It resumes
  where it stopped. About an hour per set for the two merged readers. `--list` shows which models can run
  here; `--models all` runs every one of them (see [The models](#the-models)).
- `score.py <set>` writes `results/<set>/summary.md` and `scores.csv`, including the fault breakdown
  (see [Fault tags](#fault-tags)). `--out` writes elsewhere, which is what to use for a partial run so the
  committed results are not overwritten.
- `obstruct.py --from <set>` writes obstructed twins to `images_obstructed/` (see
  [The obstructed twins](#the-obstructed-twins)); `make_cases.py` writes the deterministic matrix to
  `images_cases/` (see [The case matrix](#the-case-matrix)). Both are gitignored, like the other image sets.
- `eval_mtf.py --images <set>` runs the registration reader with its MTF and scores the MTF against the
  truth: `results/mtf_<set>.csv`, `.png` and `_summary.txt` (`<set>` named `realistic` or `microscopy` there).
  About 25 minutes per set.
- `eval_aberrations.py [--given-airy]` runs the reader's aberration fit on the microscopy set and scores it
  against the true Seidel coefficients: `results/aberrations_<given|fitted>.csv`, `.png` and `_summary.txt`.
  About 30 minutes for 60 images.
- `make_report_images.py <set>` writes the per-image pictures, `index.html` and
  `results/<set>/sample_sheet.jpg`, with a column per model in the run. `--limit N` does the first N
  images only, for a quick look, and keeps its sample sheet beside the report rather than overwriting the
  committed one.

`images/`, `images_micro/` and `runs/` are not committed; the seeds regenerate them exactly.
