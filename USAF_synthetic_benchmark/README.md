# Synthetic USAF benchmark

1,000 randomised USAF 1951 images with exact ground truth, in two sets of 500. Every reader in `models/`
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
| Realistic | Registration | **421 (84 %)** | **466 (93 %)** | 24 (5 %) | 6 | **1.7 %** | **18 s** |
| Realistic | Matched filter | 398 (80 %) | 427 (85 %) | 34 (7 %) | 25 | 2.0 % | 25 s |
| Microscopy | Registration | **345 (69 %)** | **419 (84 %)** | 39 (8 %) | 18 | 2.0 % | **16 s** |
| Microscopy | Matched filter | 318 (64 %) | 383 (77 %) | 63 (13 %) | 28 | **1.9 %** | 23 s |

\* 10 reads at a time on a 14-core laptop, so slower than on an idle machine.

**Changes in this round.** On the realistic set, before the changes below, registration read 80 % exactly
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
  pose. On wide views showing G0/G1, that favoured the pose two groups too fine. Now that light is excused
  when the finer pose has light beyond its finest pair.

The two readers agree on 384 realistic images, and 94 % of those agreements are exact. On the microscopy
set they agree on 340 images, 81 % exact.

The full tables, broken down by every property of the image, are in
[results/images/summary.md](results/images/summary.md) and
[results/images_micro/summary.md](results/images_micro/summary.md). The `scores.csv` next to each has one
row per image.

### Where they still go wrong

- **Few elements in view, and which group pair it is.** With under 12 of the G2–G7 elements in frame,
  registration is exact on 33–47 % and the matched filter on 25–49 %. Many such crops can't be settled by any
  reader. The slide is self-similar, so a view of, say, G2 and G4 looks exactly like one of G4 and G6, and
  the finer pair that would tell them apart is out of frame. With no legible group digits, the matched filter
  assumes the finest visible pair is the slide's finest, and says so in a note. That note is on 50 of its
  97 whole-group errors. `--pixel-size` (rough is fine) or `--coarsest-group` settles it.
- **Wide blur.** The matched filter falls off on views where the limit line is ≥ 4 px wide (58 % exact on
  microscopy, against registration's 69 %): fewer elements are paired there.
- **Spherical aberration** flattens the contrast curve near 20 %, so a point of contrast moves the limit by an
  element. With ≥ ½ wave, registration is exact on 60 % and the matched filter on 53 % (77 % and 73 %
  below ½ wave). Within one element, registration still gets 80 %.
- **The nesting.** The ¼-scale copies of each group pair allow a reading two groups off: registration does
  this on 13 realistic and 28 microscopy images, the matched filter on 20 and 29. Its "another pose fits almost as well" warning flags about
  half of its whole-group errors, and fires on under 3 % of its right answers.
- Field curvature, astigmatism, coma, mechanical vignetting, colour, rotation, mirroring and file format each
  change either reader's exact rate by only a few points.

## The realistic set

Every image is drawn from its own seed (`20261210 + index`), so the set regenerates exactly.

| Property | Range |
|---|---|
| Camera | 640×480 to 3088×2064, 12 sensor sizes; 8-bit (60 %), 12-bit or 16-bit |
| Magnification | 0.4–5 µm per pixel at the slide (log-uniform), so the limit falls anywhere from G3 to G7 |
| Framing | centred near the limit ± 35 % of the view (85 %) or anywhere on the slide; G0/G1 and the digits appear when in view; crops that cut through groups |
| Orientation | half within ±4° of 0/90/180/270°, half at any angle; mirrored 50 % |
| Polarity | bright bars on dark (65 %) or dark bars on bright |
| Optics | Gaussian PSF σ 0.6–4 px, elliptical up to 1.7:1 at any angle; a defocus disk on 30 %; radial lens distortion on 50 % (up to 4 % at the corner) |
| Light | signal 25–125 % of full scale (so ~45 % of images clip), stray-light floor, vignetting up to 45 %, a gradient of up to ±20 % |
| Sensor | shot noise (4k–30k e⁻ full well), read noise, hot pixels |
| Slide | dust specks and fibres (dark, or bright on a dark field) |
| File | PNG, or JPEG quality 70–95 on a quarter of the 8-bit images |

The slide is rasterised with exact area coverage at half the camera pixel. It is mapped through the camera
geometry and lens distortion onto a 2×2 sub-pixel grid, then blurred, binned to pixels, lit, given noise and
quantised.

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

## Pictures for every image

`make_report_images.py <set>` writes one picture per image to `runs/<set>/report/<image>.jpg`, with an
`index.html` listing them worst first. Each picture has:

- **Top left and right:** each reader's overlay of the whole image: its boxes on every bar set, its scan
  lines and its answer.
- **Bottom left:** registration's close-up at its limit, at one block per image pixel, with the scan-line
  samples (bar centres cyan, gaps magenta).
- **Bottom right:** contrast against spatial frequency.
  - The truth for horizontal and vertical lines, as lines.
  - Each reader's measurements, as points.
  - The 20 % threshold, the truth limit, and each reader's limit.
- **Title:** the image's settings (format, pixel size, rotation, polarity, Airy radius, aberrations,
  vignetting).

Eight of them per set are committed in `results/<set>/examples/`: four that both readers read right, and
four where one of them doesn't.

[![rm_0130: both readers right](results/images_micro/examples/rm_0130.jpg)](results/images_micro/examples/rm_0130.jpg)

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

A reader that names only the limit is simply absent from the contrast and pixel-size tables; everything
else scores it like the rest.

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
python3 make_report_images.py images_micro --examples 8
```

- `make_realistic.py` and `make_microscopy.py` write `images/rs_NNNN.{png,jpg}` and
  `images_micro/rm_NNNN.{png,jpg}`, each with a `.json` sidecar holding every parameter and the per-element
  truth. The realistic set takes about 2 minutes, the microscopy set about 10. `make_microscopy.py --retruth`
  recomputes the truth of existing images without rendering them again.
- `run_models.py` runs the chosen models with their plots and writes `runs/<set>/results.jsonl`. It resumes
  where it stopped. About an hour per set for the two merged readers. `--list` shows which models can run
  here; `--models all` runs every one of them (see [The models](#the-models)).
- `score.py <set>` writes `results/<set>/summary.md` and `scores.csv`.
- `make_report_images.py <set>` writes the per-image pictures, `index.html` and
  `results/<set>/sample_sheet.jpg`, with a column per model in the run. `--limit N` does the first N
  images only, for a quick look, and keeps its sample sheet beside the report rather than overwriting the
  committed one.

`images/`, `images_micro/` and `runs/` are not committed; the seeds regenerate them exactly.
