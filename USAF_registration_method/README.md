# USAF reader by template registration

Reads a microscope image of a 1951 USAF target by **fitting the ideal template to the capture** with OpenCV,
then measuring every bar set where the fitted template says it is. It reports the finest element that still
reaches a required contrast (default 20 %), like `../USAF_matched_filter_reader/usaf_reader.py`, but finds the
elements in a different way.

```bash
pip install -r requirements.txt
python usaf_registration_reader.py my_image.png                    # 20 % contrast threshold
python usaf_registration_reader.py my_image.png --pixel-size 2.4   # µm/px at the sample, within ×/÷2
python usaf_registration_reader.py my_image.png --magnification 20 --camera-pixel 6.5   # the same, worked out
python usaf_registration_reader.py my_image.png --contrast 0.3 --polarity dark
python usaf_registration_reader.py my_image.png --no-mtf           # skip the MTF (about 2-5 s)
python usaf_registration_reader.py my_image.png --forward-model    # + contrast from one fit to all bar sets
python usaf_registration_reader.py my_image.png --limit-from blend # ... and read the limit off it
python usaf_registration_reader.py my_image.png --aberrations --na 0.25   # + Seidel aberrations (2-10 min)
python run_benchmark.py                                            # all benchmark images, see below
```

| File | What it is |
|---|---|
| `USAF1951_G2-G7_0.5um_px.png` | The template: ideal slide, groups 2–7, 0.5 µm/px, bright bars (from `../USAF_matched_filter_reader/generate_usaf_target.py`) |
| `USAF1951_G2-G7_0.5um_px.json` | Its sidecar: the exact box of every bar set and reference square, in template pixels |
| `usaf_registration_reader.py` | The reader |
| `usaf_model_fit.py` | Every element's contrast from one forward model fitted to all the bar sets at once, instead of each on its own pixels (see [Forward model](#forward-model)) |
| `usaf_mtf.py` | The system's PSF and MTF from the registered bars, near the limit (see [MTF](#mtf)) |
| `usaf_aberrations.py` | The lens's aberrations (defocus, spherical, coma, astigmatism, field curvature) from a wavefront fitted to the bars across the field (see [Aberrations](#aberrations)) |
| `usaf_field_map.py` | Field map of the microscope from the same fit: blur along x and y per bar set and across the field, distortion, edge profiles and MTF (see [Field map](#field-map-blur-distortion-and-mtf)) |
| `validate_field_map.py` | Checks the field map on simulated images with a known blur tilt, astigmatism and barrel distortion |
| `run_benchmark.py` | Runs the reader on the benchmark images of `../USAF_matched_filter_reader/benchmark` and compares it with the truth and the other readers: [`benchmark_results/summary.md`](benchmark_results/summary.md) (tables) and [`benchmark_results/gallery.md`](benchmark_results/gallery.md) (every image's overlay, registration check and scan lines) |

Results go to `registration_results/` next to the image (or `--out`):

- `<stem>_registration.json` / `.csv`: every element: contrast of the horizontal and vertical lines (Michelson,
  plus a lock-in modulation), line width in px, whether each bar set was matched or only predicted, the match
  score, and pass/fail. The JSON also has the limit, the pixel size, rotation, mirroring, the layout of each group
  pair, and the log. The pixel size comes twice: from the fitted scale (`pixel_size_um_from_fit`), and from the distance between
  the same edges of each set's first and last bar (`pixel_size_um_from_bars`), which blur doesn't change. The second is the more
  exact one (median error 0.26 % against 1.7 % on 21 aberrated microscopy images) and is used for the MTF and aberrations.
  **A bar set whose partner is out of view** (common for the large outer groups when the slide fills the frame:
  the vertical set in view, the horizontal one cut off by the edge) is still measured when it was matched,
  across its own lines only (`partly_in_view`; `in_image_H` / `in_image_V` say which). With one direction only
  the element can't pass, so it doesn't count for the limit. Its contrast is in the CSV and the plots, and its
  edges can be used for the MTF. On `USAF-Test-3` this adds G3E2 and G3E3 (vertical lines), which give the
  slanted-edge MTF across the vertical lines there.
- `<stem>_registration_overlay.png`: every fitted bar set outlined (green passes, red fails, orange = the limit,
  gray = outside the image or not located, thin = predicted, not matched, light blue = measured across its own
  lines only because the element's other bar set is out of view).
  It also shows every scan line (yellow) with the pixel read at each bar center (cyan dot) and gap center
  (magenta dot): the samples behind the scan-line contrast.
- `<stem>_registration_scan_zoom.png`: a close-up of the limit element, the one before it and the two after it,
  every image pixel drawn as a block, with the outlines and scan lines on top. Use it to check that each scan line
  crosses the bars square and through their middle, and which pixels it read.
- `<stem>_registration_check.png`: the capture in green and the fitted model of every matched bar set in
  magenta (the template bar set, blurred and clipped as estimated); where they agree it's white. The quickest
  way to see whether the registration worked.
- `<stem>_registration_ctf.png`: contrast against frequency for both line directions.
- `<stem>_registration_mtf.png` / `.csv`: the MTF across the horizontal and across the vertical lines (and the
  average over all directions), against frequency at the slide (lp/mm) and in cycles per pixel, with MTF50
  marked and the measured bar contrasts for reference, and the slanted-edge MTF from the largest bar edges as
  an independent check (dash-dot). The JSON's `mtf` and `mtf_slanted_edge` entries have the curves, MTF50,
  MTF20, MTF10 and the MTF at Nyquist for each, and where they were measured. See [MTF](#mtf).
- `<stem>_registration_slanted_edge.png`: how the slanted-edge MTF was measured. Every candidate edge is drawn on
  the image: used, or left out and why. With it are the pooled ESF with its pixels, the LSF, the MTF and the
  steps. See [Slanted edge](#slanted-edge-an-independent-check).
- `<stem>_registration_aberrations.png` (with `--aberrations`): the field points, the data against the fitted
  model at each, the wavefront at the center, edge and corner, and the RMS wavefront across the field. The
  JSON's `aberrations` entry has the coefficients. See [Aberrations](#aberrations).
- `<stem>_registration_scanlines.png` / `.csv`: an independent check, as in the matched-filter reader. For
  every measured bar set, **one scan line through its center**, across the bars, reading the nearest raw pixel
  (no interpolation or averaging, one sample per pixel), plotted against the reader's profile (at the middle
  of the bars, fitted along the central 70 % of them), with the ideal bar positions shaded. Its contrast is in the per-element CSV
  and JSON as `scanline_contrast_H/V`. A single scan line is noisier than the reader's profile, and near the
  limit it can differ by a few percent either way, so the reader's value stays the one used for the limit.

## How it works

The idea is "fit the template to the capture". One finding shaped the whole design: **a single global
transform can't fit a real slide**. The size of each bar set is fixed by the standard, but where the elements
sit is not. Real slides place the columns, the reference square and the nested group pairs differently from the
template. On the example photo the best single affine fit (ECC) is about 20 % off in scale and up to a whole
element off at the edges, which is far too much for measuring contrast. So the template is fitted coarse to
fine, as a set of parts:

1. **Pose search, whole template.** The dominant edge angle (mod 90°) comes from the image gradients. Then the
   template is rendered at every scale (5 % steps, template 1/8 to 2× the image width), 4 rotations (that angle +
   k·90°), mirrored or not, and correlated with a 256-px-wide copy of the capture (`cv2.matchTemplate`,
   normalized cross-correlation). Both are band-passed (difference of Gaussians) first, so uneven illumination
   and glare don't decide the result. Bright and dark bars are both tried. This is the speed-up from the Medium
   article: register small copies first, then carry the transform up to full resolution. The whole search
   takes about 3 s. When the fine, bar-like structure (energy in a fine band-pass, which smooth blobs of
   light don't have) fills only a small part of the frame, the same search runs again on a box around it,
   and the best poses of both searches go on to step 2. A small target in a corner of a large, busy frame is
   found this way.
   - **Feature matching doesn't work here.** SIFT + RANSAC (the PyImageSearch recipe) was tried first. On the
     example it gives about 60 inliers out of 370 matches and a degenerate transform: every bar looks like every
     other bar, and the real slide's digits are a different font from the template's.
   - **The target is self-similar.** Every group pair is a ¼-scale copy of the pair around it, so scale s and 4s
     correlate almost equally well (0.660 against 0.660 on the example). So every sibling s·4ⁿ of the best pose
     (shifted with the template's own nesting map) goes through steps 2–3, and the one whose parts explain the
     image best wins. Its score is the summed NCC of the matched bar sets, multiplied by:
     - the share of the image's bright pixels that matched bar sets cover;
     - 1 − the share of in-image bar sets the pose puts on dark background. A bar set blurred flat still puts
       its light where it is, so no light at all means the pose is wrong. Bar sets too small to match (down
       to ¼ px lines) count too, with the threshold scaled for how much the widened measuring box dilutes
       their light: the wrong sibling's empty pair is often a quarter of a pair the camera barely resolves;
     - 1 − ½ × the light found where a pair finer than the template's finest (group 8/9) would sit. Light
       there means the image has a finer pair, and the pose numbers the groups two too coarse. This is the
       same reasoning as the matched-filter reader's "light at the next finer pair" check. It needs 0.4 of
       the reference light: blur from the pair around lights that spot to about 0.3.
     - 1 − ½ × the light found where a pair coarser than the template's coarsest (group 0/1, the 4× copy
       around it) would sit. Light there means the image shows a coarser pair, and the pose numbers the
       groups two too fine. On `USAF-Test-1.png` this is what tells the sharp G4/G5 in the center from G2/G3:
       the blurred bars around them are the real G2/G3.
       But a full slide has groups 0/1 around groups 2–7, so on a low-magnification view the right pose
       sees light there too, and the pose two groups too fine wins by explaining G0/G1 with the template's
       G2/G3. That pose gives itself away: it finds light beyond its finest pair (the real G6/G7), where the
       right pose finds none. So when a pose's ×4 finer sibling has light beyond its finest pair and the pose
       itself has none, the coarser-pair light is not held against it, and the lit G0/G1 bar sets count as
       explained in its coverage. On a wide view of the slide, G0/G1 used to read as G2/G3 (rs_0001 in the
       synthetic benchmark now reads right); the real photos read as before.

     All these light tests measure against a smooth map of the empty slide's level, not one level for the
     whole image. The map is a gray-scale opening (bright bars) or closing (dark bars), a fifth of the image
     wide. An image-wide percentile had two faults. On dark bars it was a gray between bars and slide, so the
     reference light came out negative and the tests were off. And with vignetting, empty slide in a dim
     corner read as lit. Fixing both took the 500 synthetic microscopy images from 69 % to 74 % exact, with
     whole-group errors down from 39 to 22.

     A note warns when the runner-up scores above 0.8 of the best.

     **A pixel-size hint.** `--pixel-size` (µm/px at the sample), or `--magnification` with
     `--camera-pixel` (the camera's own pixel, divided by the magnification), only has to be roughly right.
     Nesting levels are ×4 apart, so it picks one:
     - The candidates kept are those within ×2 of the hinted scale, halfway to the next level.
     - A slide past group 7 is fitted one pair further in, at ¼ of the scale, and relabeled by +2 (and one
       with groups 0/1 one pair further out, by −2). That pose has the same physical scale as the hint, so it
       is kept too, but only when the scale fitted under it is within ±50 % of the hint: some images have a
       spurious pose family 1.6–1.7× off that would otherwise win.
     - The hint only chooses the level. Line widths, the reported pixel size, the MTF and the aberrations
       use the fitted scale (about 1 % from the truth on the synthetic benchmark, whatever the hint's error).
     - A note says when the fitted pixel size is more than 15 % from the hint: check the objective, the tube
       lens, the camera adapter and the camera's binning. A hint off by more than ×2 (unaccounted 2×2
       binning, say) picks the wrong level, and this note is what shows it.

     On the synthetic benchmark, with every hint deliberately off by up to ±30 % (a fixed random factor per
     image), whole-level errors went from 17 to 0 on the 695 images used in this work and from 10 to 0 on 700
     held out from it. Exact reads went from 542 to 550 (8 better, none worse, p = 0.008) and from 600 to 607
     (8 better, 1 worse, p = 0.04). Up to ±60 % off, the 695 still lost every whole-level error (546 exact,
     6 better, 2 worse): past ±50 %, a slide past group 7 can lose its relabeled pose and go unread.

     **The printed group numbers.** Geometry alone can't tell a view of groups 2–7 from a view of groups
     4–9 on a high-resolution slide: the bars are identical, and only the printed digits differ. So after
     the pose is chosen (and only without a pixel-size hint, which settles the level itself), the slide's
     group numbers are read with the matched-filter reader's digit reader
     (`../USAF_matched_filter_reader/group_digits.py`):
     - The element numbers 1–6 printed beside the bars, found through the fitted pose, are the reference
       digits, in the slide's own font, blur and exposure.
     - Each group number is compared with them, and every shift of the numbering by 0, ±2 or ±4 groups
       predicts which digit should be there.
     - A shift wins on clear readings. Two are needed, unless one clear reading for it is backed by clear
       mismatches: legible numbers score 0.85 or more against their own digit, so a number scoring below
       0.6 against the digit a shift predicts rules that shift out. Without mismatches, a slide past group 6
       could never be decided, since 7, 8 and 9 have no reference digit.
     - When it decides, the reader switches to the sibling pose that carries those labels if one was fitted
       and matches about as many bar sets. Otherwise it keeps the pose and relabels every group: for a
       slide past the template's groups 2–7, its G2–G7 bar sets become G4–G9.
     - When the numbers (or a pixel-size hint) confirm the pose but there is light beyond its finest pair
       (the slide's G8/G9), the pose one pair coarser is fitted and relabeled by +2, so G8/G9 are measured
       too.

     The digits take about half a second. When the numbers are too small or too blurred, nothing changes.
     On 20 test views (10 of groups 2–7 on a G0–G7 slide, the same 10 at 4× on a G0–G9 slide), it now
     numbers all 18 views where a pose was found correctly. Before, none of the G0–G9 views was. It also
     fixed 6 microscopy and 11 realistic synthetic images that were two groups off, and changed no exact read.
2. **Group-pair blocks.** Each pair's block (its 24 bar sets and its square, with the nested pair blanked out)
   is searched with NCC around where the coarser fit puts it, over a range of scales. A block that matches
   weakly or lies mostly outside the image doesn't steer the pairs inside it. Once the inner pairs are fitted,
   the bar sets of such a pair that are in view are found from the inner pair's layout (wider search,
   stricter acceptance). If no block matches at all (a view of a corner of G2/G3 next to a corner of G4/G5),
   the bar sets are matched one by one, coarse to fine across all pairs, from the pose search's placement.
3. **Bar sets.** Each of the 72 bar sets (3 bars, 5 × 5 line widths) is searched with NCC within 3 line widths
   of where the bar sets already found around it put it, coarse to fine. Its scale is the bar-set scale, which
   (unlike the layout) is the same over the whole slide. It is measured on the largest bar sets, and it gives
   the pixel size. The match is polished with ECC (`cv2.findTransformECC`, translation, at full resolution).
   A bar set that doesn't match keeps its predicted position and is marked `predicted`. If there's no light
   there either, it isn't where the layout says: it is marked `unlocated`, not measured, and the limit steps
   over it. Before this rule, the reader measured the empty background next to such a bar set (G4E2 on the
   example) and reported its "contrast".
4. **Blur and saturation model, then a second fit.** A sharp template has no well-defined best position on a
   blurred bar set. Near the limit a bar set is a soft blob with a faint ripple, and the match could settle
   half a line width off, where the profile reads about 0 % instead of 22 %. So after the first fit, the blur
   (Gaussian σ) and the saturation (the level where the camera clips) are fitted on the mid-sized matched bar
   sets, and the bar sets are matched again against the template blurred and clipped the same way. On the
   simulated images the fitted σ is within 10 % of the true blur (1.79 against 1.68 px, 3.72 against 3.76 px).
   On the example it finds σ ≈ 7.7 px and clipping at 55 %, and the second fit matches 72 of 72 bar sets
   instead of 51. σ is reported in µm (`blur_sigma_um`).

   **Along the bars**, the last step places each matched set by its own bar ends (`along_polish`). Along them,
   the only cue is the two bar ends, and the area-based fits get pulled off by anything the model lacks. On the STIMscope photo, the brightness falls steadily
   along the vertical bars, so the model slid toward the bright top and the boxes sat 2–3 px too high. Each end
   is now found as the point halfway between the dark level outside and the bright level just inside, which
   a brightness slope doesn't move, and the set is centered between the two ends. The search stops short of the
   digit beside each horizontal set. If an end isn't clear, or the two ends don't give the bar length within
   15 %, the set is left where it was. This runs once, after the pose is chosen, so it changes no answer. On the
   benchmark, contrasts moved by at most 0.85 % and no limit changed. The simulated images, where the fit was
   already right, stay within about 0.1 px.

   **Across the bars**, each matched set is then centered between its two outer edges (`across_polish`): the
   first bar's leading edge and the last bar's trailing one, each at the half level between the dark outside
   and the bright inside. Near the limit the bars fix the position poorly, and on real slides a small set can
   sit a pixel or so from where the template's layout puts it: the separate element 2 of the even groups sat
   about half a line width off on the team's photos, so the bar and gap samples fell on the edges and G6E2's
   horizontal bars read −2 % where the matched filter read 27 %. The outer edges stay visible after the bars
   inside have merged, and their midpoint is the set's center whatever the blur or clipping. A set moves at most
   half a line width, and only when both edges are clear and give its width within 15 %. On the 1,000-image
   benchmark it took exact reads from 437 to 452 (realistic) and from 373 to 378 (microscopy); on the six
   labeled photos the two readers' contrasts now agree within 0.05 at every element up to the limit.
5. **Contrast.** A grid across the bars, over the central 70 % of their length, is mapped through the bar set's
   transform and sampled from the raw image (cubic interpolation). At each point across the bars a quadratic
   is fitted along them, and its value at their middle is the profile (see
   [the measurement](#forward-model), `PROF_FIT`). Michelson contrast =
   (I_bar − I_gap)/(I_bar + I_gap) from the 3 bar centers and 2 gap centers, signed. It is the same definition as
   the matched-filter reader, so the numbers can be compared directly. Like that reader, it puts back what the
   cubic interpolation loses at the finest bars: the contrast is divided by the spline's frequency response at the
   bars' frequency, sinc⁴(f)/(2/3 + 1/3·cos 2πf) (0.83 at 1.25 px lines, 0.97 at 1.7 px, 1 above 3 px). On 500
   realistic synthetic images this cut the bias at 1–1.5 px lines from −3.3 % to −1.0 %; the uncorrected
   reading had made the reader stop one element early on borderline elements.
6. **Limit.** Going from coarse to fine, the result is the last element whose horizontal and vertical lines
   both reach the threshold before the first one that doesn't. Elements outside the image or not located are
   skipped. First the measured contrasts are **made to fall with frequency** (`MONOTONE`): an objective's
   contrast cannot rise as the bars get finer, so where the measurement says it does, the elements that
   disagree are averaged into one level (the isotonic fit, pooling adjacent violators). A dip then borrows
   precision from its neighbours instead of ending the reading. Replayed over 1382 recorded readings this is
   worth +17 images against −6 (p = 0.03) and gains on all three benchmark sets at once — microscopy 394 → 400,
   realistic 454 → 456, obstructed 225 → 228. It replaced a rule that stepped over *any* isolated failure,
   which was a real defect: the truth never steps over one, so that leniency could only read past the limit,
   and switching it off alone was worth +12 on the microscopy set while costing 11 on the obstructed set,
   where an occlusion really does knock out a single element. Pooling gets both. Note it makes the two rules
   below unreachable — a sequence that falls throughout cannot fail and then pass again — and they are kept
   for when `MONOTONE` is off. One isolated failure, where the next element passes again, is stepped over and
   named in the notes.
   That is the matched-filter reader's rule (`--skip-isolated 0` turns it off). So is the **obscured** rule: a
   failing element that reads at least 30 % below three finer ones (within one group pair) in the same
   direction can't be explained by blur. It is under dust or damage, cut by the frame edge, or measured a line
   width off. It is stepped over wherever it is, the coarsest element in view included, and named in the notes. The finest element that
   passes at all is reported too (`result_finest_pass`).

### Why not non-rigid registration?

The template and a real slide don't differ by a smooth deformation of the image; they differ **piecewise
rigidly**. Every bar set is exact by the standard: its size, its 3 bars and its gaps are the same on every
slide, and they share one rotation and one scale in the image. Only *where* each bar set sits varies, because
manufacturers lay out the columns and the nested pairs their own way. So the model here is a set of rigid
parts: each bar set may move, but never stretch, with its neighbors' positions as soft springs for
predicting it.

A dense non-rigid warp (B-spline / free-form deformation, optical flow, Demons) would be the wrong model:

- **It would bend the ruler.** The warp would also stretch and squeeze bars to fit blur and blooming, but
  contrast is read at the bar and gap centers the template defines. A warp that moves those to fit the blur
  changes the measurement.
- **It has no anchor where it matters.** Blurred-out elements have no texture, so there the warp is set only
  by its regularization, smeared from the neighbors. That is exactly where the limit is decided.
- **The offsets aren't smooth.** Neighboring elements can be offset differently (a column's spacing, the
  nested pair's position), which a smooth field can't follow.

What did limit the first version was the **appearance** model: sharp bars matched against blurred ones. The
blur/saturation model (step 4) fixed that, and brought it level with the matched-filter reader on the simulated
images.

The `datasets_ir` link (OpenCV's loader for an image-registration dataset) has no method to reuse, so it isn't
used.

## Results

Full tables: [`benchmark_results/summary.md`](benchmark_results/summary.md) (from `python run_benchmark.py`;
the other readers' answers are copied from the matched-filter benchmark). About 10 s per image on a laptop.

**Scan line vs. the reader's profile.** Every image in the gallery has its scan-line plot (`<image>_registration_scanlines.jpg`;
the values are written too, but kept out of git). Over all measured bar sets, the single center scan line and the reader
agree to within 0.8 % contrast (median; synthetic and photos alike). Near the limit (reader contrast 10–40 %), the scan
line reads about 2–2.5 % lower (median), and individual sets differ by up to 9 % (synthetic) or 13 % (photos) (95th
percentile). On the synthetic images the reader is within 0.35 % of the truth, so that gap is the scan line's: reading
the nearest pixel misses bar and gap centers by up to half a pixel, and noise is not averaged out.

**The example photo** (`../USAF_matched_filter_reader/test_image_g3e6_(1).png`, labeled G3E6). Outputs are in
[`example_results/`](example_results/).

- The pose search finds the rotation (208.3°, slide seen from the back) and two nesting levels that tie (NCC
  0.660 both). The part fit settles it: the 4× sibling matches fewer bar sets and leaves light where a finer
  pair would be.
- The blur and saturation model gives σ ≈ 18.7 µm and clipping at 55 % of the bar level. Matched against that
  model, **all 72 bar sets are matched** (51 with the sharp template). G4E2, which used to be placed off its
  bars by extrapolation, now sits on them.
- Pixel size from the bar-set scale: **2.42 µm/px** (matched-filter reader 2.34, nominal 2.4). The layout scale
  is about 15 % smaller than the bar-set scale, which is why one global transform can't work.
- **Limit at 20 %: G3E6**, the same as the label, the matched-filter reader and SIFT. G3E6 reads 40 %/40 %
  (H/V). Every G4 element reads 0–11 %: they're blurred into a saturated blob (9 % of the pixels are at full
  scale).

**Simulated images** (15, exact truth, groups 2–7, 2.4 µm/px, mirrored and tilted):

| Reader | Exact | Within 1 element | Mean abs. error (elements) |
|---|---|---|---|
| Registration, no hint | 14/15 | 15/15 | 0.07 |
| Registration, pixel size given | 14/15 | 15/15 | 0.07 |
| Matched filter, no hint | 13/15 | 15/15 | 0.13 |
| SIFT pipeline | 0/15 | 0/15 | 22.0 (12 no answer) |

- Per bar set, the contrast is within **0.33 %** of the analytic truth on average (95 % within 1.4 %, worst
  3.7 %, 1044 bar sets). With the sharp template it was 0.49 % on average, worst 22 %: a few bar sets near the
  limit locked half a line width off and read about 0 %. The blur model removed those.
- The fitted blur is within about 10 % of the simulated one, and the pixel size is 2.37–2.43 µm/px (true 2.4).
- The miss is one element coarse, at an element whose true contrast is just above 20 %.

**Team-labeled photos** (6; the label is a judgment of "resolved", not a measured 20 %): 1/6 exact, mean
error −2.3 elements. That's close to the matched-filter reader, whose answers it now matches on 6 of 6. Both read
coarser than the team's labels, which look like a lower contrast threshold.

**Unlabeled photos** (11):
- It agrees with the matched-filter reader on USAF-Test-1 (G5E5), USAF-Test-2 (G6E3), USAF-Test-3 (G6E1),
  STIMscope (G5E5) and Image0001 (G5E5, 1.99 against 1.96 µm/px), and is one element coarser on SingleWell.
  The isolated-failure rule and the blur model closed the earlier gaps.
- `SingleWell.PNG` (a small target seen through a well): **G6E5 at 3.87 µm/px**, against the matched
  filter's G7E1 at 3.83. Both limits sit on 1.2–1.3 px lines, where the interpolation-loss correction
  (step 5) adds a few points of contrast; before it, the two readers read G6E4 and G6E5. The coarse pair G2/G3 is hidden by the well wall and is marked not located.
  Two fixes made this work:
  - The export has a white strip along the right edge and the bottom 3 rows. Its straight edges had
    decided the rotation estimate (−13° instead of −31°). Uniform strips at the frame edge are now
    replaced by the nearest real row or column before anything else.
  - The dark-background test now counts only predicted bar sets that lie among the matched ones. A bar set
    beyond all of them can be hidden by a field stop or a well wall, which says nothing about the pose.
- `USAF-Test-1.png`: **G5E5 at 2.57 µm/px**, the same as the matched filter (2.55). It used to read G3E5,
  numbering the sharp center pair G2/G3 instead of G4/G5. The two numberings tied (0.98) until the light test
  outside the coarsest pair was added.
- `23110507…bmp` (a 4K frame, the target in the top-right corner above two huge saturated blobs): **G6E2 at
  1.32 µm/px**, all 48 bar sets of G4–G7 matched. It used to give no answer. At 256 px wide the target was a few
  pixels of mush and the blobs decided the correlation. Now the pose search also runs on a box around the
  image's fine, bar-like structure (see step 1). No other reader has an answer for this photo, so it is
  checked only by eye on the overlay.

## Registration or matched filter?

Use **registration as the default reader** and the
[matched-filter reader](../USAF_matched_filter_reader/) as a cross-check. The numbers below are from the two
benchmark summaries ([this one](benchmark_results/summary.md) and
[the matched filter's](../USAF_matched_filter_reader/benchmark/results/summary.md)).

**Accuracy: about even on these 15 simulated images and the photos. On 1,000 varied synthetic images,
registration is ahead.**

| | Registration | Matched filter |
|---|---|---|
| Simulated images, limit exact | 14/15 (15/15 within 1 element) | 13/15 (15/15 within 1 element) |
| Simulated, contrast error vs. truth: mean / 95th pct / worst | 0.33 % / 1.4 % / 3.7 % | 0.5 % / 2.3 % / 4.1 % |
| Team-labeled photos, exact | 1/6, always an answer | 1/6, always an answer |
| Unlabeled photos both were run on | same limit on 5 of 6; SingleWell G6E5 vs G7E1 | |
| [Synthetic benchmark](../USAF_synthetic_benchmark/README.md), 500 realistic images: exact / within 1 / no answer | 90 % / 97 % / 5 | 82 % / 88 % / 25 |
| Synthetic benchmark, 500 aberrated microscopy images: exact / within 1 / no answer | 76 % / 90 % / 8 | 67 % / 80 % / 28 |

- Registration misses one simulated image and the matched filter two, each by one element.
- On the synthetic benchmark, the matched filter's shortfall is mostly wide blur (fewer elements paired) and
  crops that show too little to tell which group pair is in view. Where both answer, they agree closely, and
  their contrast is equally close to the truth (95th percentile about 2 %).
- On the labeled photos, both read 1–3 elements coarser than the labels. That is the 20 % threshold against
  the team's judgment by eye, not a fault of either reader: the two measure the same contrast (within 0.05
  up to the limit), and at the labeled element the better direction is at 11–21 % and the other often
  near 0. No single contrast rule reproduces all six labels; a lower threshold (`--contrast 0.08`–`0.10`) puts
  four or five within one element.
- The contrast errors are close but not strictly like for like: the matched filter's counts each element once
  (507), registration's counts the H and V bar sets separately (1044).

**Speed: registration is somewhat faster.** Median about 10 s per image, against 14 s for the matched filter
(same laptop). Both suit batch analysis, not live use.

**Flexibility: each wins somewhere.**

| Registration | Matched filter |
|---|---|
| Places every bar set, including ones too blurred to detect, as well as rotation, mirroring, partial views and a target tiny in a large frame (`23110507…`). | Finds bar sets independently and needs no template of the slide's layout, so it copes better with a slide or target variant that differs from the template, or with only a few bar sets in view. |
| The same fit gives the field map (blur, distortion, MTF), the scan-line checks and the pixel size. | Reads the printed group digits to settle which groups are in view. Registration relies on the layout, and warns when another pose fits almost as well (the numbering may be off by 2). |
| Handles dirt and damage with the "not located" and isolated-failure rules. | Has a dark-frame/background correction and a CTF curve fit, which registration lacks so far. |

**In practice:**
- Use registration by default.
- Also run the matched filter when registration warns about another pose, when the slide's layout is
  unusual, or when you need a dark-frame correction.
- If the two differ by more than one element, treat the result as uncertain and give `--pixel-size`.

## Forward model

`usaf_model_fit.py`, switched on with `--forward-model`. Every element's contrast comes from one model
fitted to all the bar sets at once, instead of being measured on each bar set's own pixels.

**Why.** The limit is the finest element whose contrast reaches the threshold, and near that crossing the
contrast falls only a few points from one element to the next: a median of 8.2 points on the synthetic
benchmark's realistic set and 5.4 on its microscopy set, where aberrations flatten the curve. The threshold
therefore lands anywhere inside that step, and on 40 % of the microscopy images the truth is decided by
under one point of contrast. Measuring a bar set on its own pixels cannot settle those: near the limit a bar
set is about 7 x 5 px, and shot noise over its ~35 pixels alone puts a floor of about 0.2 points on its
contrast, before anything else goes wrong.

**The model.** Every bar set in the frame is a picture of the same three-bar object through the same optics:

```
pixel value  =  A(x, y) . B(u ; w, LSF)  +  C(x, y)
```

`B` is the three-bar indicator (bars at u = 0..1, 2..3, 4..5 line widths) convolved with the system's line
spread function across the bars and averaged over the pixel's own square projected on the bar normal; `w` is
that set's line width in capture px, from the registered pose; `A` is the clear-slide signal and `C` the
floor, both low-order polynomials over the image (vignetting, illumination gradient, stray light). The LSF is
a mixture of one to four Gaussians chosen by BIC, with its log width free to drift quadratically over the
field, fitted separately across the horizontal and the vertical lines so astigmatism comes out as two
different LSFs. The fit is robust (Huber, iteratively reweighted, and bar sets whose pixels scatter more than
shot noise allows are down-weighted), and bar sets far from the limit count for less, since an aberrated
objective's optics there are not the optics that decide.

Each bar set's pixels are first collapsed into a profile across the bars, which is the same least-squares
problem on a fiftieth of the rows and takes the fit from minutes to seconds.

**What it buys.**

- A fine element's contrast no longer rests on its own ~35 noisy pixels. The LSF is pinned by every bar edge
  in the frame, most of them on the large, high-contrast sets, the way the slanted-edge method gets the MTF
  past Nyquist from one well-sampled edge. `A` and `C` come from the whole frame too, so a bar set too faint
  to measure still has a signal and a floor, and a contrast can be predicted for elements the reader cannot
  measure at all.
- It is the same expression the benchmark's generators evaluate for the truth, so the five points it is read
  at are the truth's own. Below 1.25 px lines the per-set measurement reports the bars' fundamental instead,
  which is a different quantity (off by 4.8 points at the 90th percentile).
- The reading is continuous and carries an error bar: the curve crosses the threshold at a frequency, with a
  span that says how well that crossing is known, rather than at a whole element.

A bar set whose pose is uncertain is left out of the fit but still predicted: `B` is defined relative to that
set's own box, so the five points are self-consistent whatever the pose error, while a mislocated set would
corrupt the shared LSF.

**What it cannot do.** A positive mixture of Gaussians has a positive transfer function, so it cannot
represent contrast reversal (spurious resolution past the first zero of a badly defocused system). Those
elements are far below the threshold anyway. The width drift over the field is a scaling, not a change of
shape, so it follows field curvature and defocus better than it follows coma. Both gaps have been closed
and measured -- `ASYM` makes the spread lopsided and `PHYS` replaces it with a diffraction pupil that does
stop dead at a cutoff and does reverse -- and both are off, because neither changed a reading; see below.

**Reading the limit off it.** `--limit-from model` reads the limit from the fitted curve, `--limit-from
blend` from the fitted curve and the per-set measurement combined by inverse variance, and the default
`measured` leaves the reading as it was. All three are reported either way, under `forward_model` in the
JSON, along with the fitted LSF and the threshold crossing.

**Pictures.** `<stem>_registration_model_ctf.png` is the contrast curve: the measurement with its error bars,
the fitted model as a continuous line with a band, the threshold, and where each crosses it.
`<stem>_registration_model_profiles.png` is the fit itself, bar set by bar set around the limit -- the
capture's own pixels, the profile they average to, the fitted model through them, and the five crosses the
contrast is read at. `<stem>_registration_model_lsf.png` is the fitted line spread function and its MTF,
with the elements' own frequencies marked.

**What it is worth.** On the 500-image microscopy benchmark (`images_micro`, aberrated optics), reading
every element's contrast three ways from one read of each image:

| reading | exact | within one element | mean &#124;error&#124; | against the measurement |
|---|---|---|---|---|
| per bar set, as it stands | 395 (79 %) | 452 (90 %) | 0.69 | -- |
| the fitted curve alone | 371 (74 %) | 458 (92 %) | 0.68 | better on 33, worse on 57 (p = 0.015) |
| the two blended | **401 (80 %)** | 462 (92 %) | 0.65 | better on 22, worse on 16 (p = 0.42) |

Read these against the row above them, not against the figures this section carried before `PROF_ALONG`
was fixed. Measured against the per-bar-set measurement as it was then, the blend was worth 396 against 379
and the gain was decisive (better on 26, worse on 9, p = 0.006). Most of that was the blend covering for a
defect in the measurement, and once the measurement was fixed directly the blend's remaining margin is six
images at p = 0.42 -- no longer significant, for a 48 % longer read. It is kept because it is measured and
costs nothing when it is off, not because it is recommended.

So the blend is worth about one point and the model alone now reads worse than the measurement it was
meant to improve on, significantly so: it is unbiased where the
measurement is not, but noisier, and it loses as many images as it wins. Sorted by how close the truth's
own call was, what is left of the blend's gain is where it should be -- 78 % to 82 % on images whose margin
is half a point to one point, 87 % to 91 % from one to two points, and nothing above two, where there was
nothing to win.

**Where its error actually is.** `../USAF_synthetic_benchmark/diagnose_error.py` splits a reader's contrast
error against the truth into three parts that can be measured apart: geometry, by evaluating the truth's own
profile at the reader's sample points instead of its own; noise, by re-rendering each image twice from its
stored parameters, once as the sensor is and once with the sensor made noiseless; and what is left. Over 30
images and 1,293 bar sets, in median absolute contrast points:

| line width | measured | the model | geometry | noise |
|---|---|---|---|---|
| under 1 px | 1.19 | **0.27** | 0.15 | 0.24 |
| 1 - 2 px | 0.91 | **0.39** | 0.04 | 0.28 |
| 2 - 4 px | 0.58 | 0.58 | 0.02 | 0.16 |
| over 4 px | **0.38** | 0.85 | 0.01 | 0.09 |

Registration is not the limit: the reader puts its bar sets a median of 0.003 line widths off in phase,
0.6 % off in line width and 0.4 degrees off in angle, which costs 0.01 points on a well-resolved set. Noise
is not the limit. Nor is the truth an unfair target -- it models a whole bar set with one kernel taken at
its center, and taking the kernel at the set's corners instead moves it by 0.10 points.

**Why more model does not help.** The element that decides a reading has a median line width of 4.47 px;
only 16 % of images are decided under 2 px. The model beats the measurement only below about 2.5 px, so on
most images the blend is already the measurement, and anything that sharpens the model at the fine end
cannot reach the other 84 %. Four changes were measured and none moved a single reading:

| tried | what it did to the contrast | readings changed |
|---|---|---|
| a lopsided line spread, for coma (`ASYM`) | 0.75 -> 0.73 pts | 0 of 24 |
| a diffraction pupil with a hard cutoff (`PHYS`) | 0.75 -> 0.76 pts | 0 of 24 |
| a line-width-dependent model floor (`MODEL_FLOOR`) | moved 17,741 of 22,598 | 0 of 500 |
| a linear illumination field (`POLY = 3`) | 2.09 -> 1.59 pts under 2 px | 0 of 60 |

BIC preferred both richer line spreads, so the bins really do want them; the contrast did not follow. The
two field terms are the clearest case of the same thing: a linear field is a quarter better than the
quadratic on lines under 2 px and worse above 4 px, and because readings are decided above 4 px the
quadratic stays. `MODEL_FLOOR` was a misdiagnosis of mine worth recording -- the model's sigma is
`hypot(max(s, MODEL_FLOOR), mis)`, and `mis`, the measured model-against-measurement rms, was already
flooring it near 1.2 points, so the flat 0.15 points it replaced had never been binding.

**The lever was in the measurement.** Chasing that residual found it, and it was not in the model at all.
A bar set's profile was averaged along the middle 60 % of the bars to beat down noise. But the contrast
being measured belongs to one point -- the truth takes the optics kernel at the bar set's center -- and the
optics change along a bar. At 20 px lines that 60 % reached over 60 px of field whose blur and vignetting
differ end to end, so the average had stopped being the thing being asked for, and the error grew with line
width instead of shrinking: 5 contrast points on the coarsest sets. Sampling the noiseless twins at the
truth's own five points, over 587 bar sets of 2 px and wider, the whole table is in the averaging:

| sampled | 2-3 px | 3-5 px | 5-8 px | over 15 px | all |
|---|---|---|---|---|---|
| center line only | 0.92 | 0.76 | 0.30 | 0.12 | 0.36 |
| averaged along 60 % | 1.30 | 0.80 | 0.45 | 0.20 | 0.52 |
| averaged along all of them | 1.36 | 1.92 | 1.87 | 4.98 | 1.95 |

Narrowing it to 30 % (`PROF_ALONG`) is worth 16 images on the microscopy set, 379 to 395 exact, better on
22 and worse on 6 (p = 0.004), for one number and no extra work. On the realistic set, whose blur barely
varies over the field, it is exactly neutral -- 55 of 60 either way, 0.34 contrast points either way -- which
is the shape a real fix should have: it pays where the optics vary along a bar and costs nothing where they
do not. The interpolation kernel looked like the other half of it and was not: scipy's cubic spline
overshoots at the bar edges and inflates contrast by 0.31 points where lanczos inflates it by 0.12, but
once the extent is right the kernel is worth nothing (0.41 against 0.42 points, 46 of 60 either way), so
the spline stays.

**But not neutral on the realistic set.** Sixty images were too few. Re-reading all 500 for the tables, 30 %
read 13 of them an element off that 60 % had right, against 4 the other way, 11 of the 13 one element coarse.
There the blur barely varies along a bar, so the shorter average only threw away pixels: it is noisier, and
the 30 % average read 0.11 points low at 4-8 px. Neither length is right for both sets, and the length stopped
being the question. A plain mean already cancels a linear change along the bars, about their middle; what
biases it is a curved one -- blur or vignetting changing across the field, the light falling toward the bar
ends. So the reader now fits a quadratic along the bars at each point across them, over the central 70 %,
and takes its value at the middle (`PROF_FIT`), which uses most of the bar without being pulled by its ends.
On 200 design images, replayed through the limit, fits over 60-75 % all read 177 exact against 173 at the
30 % mean; 70 % is the middle of that plateau. Then end to end over all four sets, against the 30 % mean:

| set | exact, 30 % mean | exact, fitted over 70 % | median contrast error (points) | robust sigma |
|---|---|---|---|---|
| realistic, 500 | 448 | 454 (+9 -3) | 0.37 -> 0.35 | 0.49 -> 0.52 |
| microscopy, 500 | 406 | 410 (+11 -7) | 0.44 -> 0.38 | 0.67 -> 0.55 |
| obstructed, 395 | 288 | 289 (+4 -3) | 0.46 -> 0.40 | 0.68 -> 0.56 |
| case matrix, 108 | 107 | 107 (+0 -0) | | |

Of those, the 1,303 images outside the 200 it was designed on are +19 -11 (p = 0.2): the readings move
little, but the measurement is better on every set (contrast error on sets of 1.25 px and wider whose truth
is 0.08-0.45 and that nothing covers; Wilcoxon p = 2e-5, 8e-96 and 1e-55).

**What is left.** On the widths that decide readings the measurement's own residual was 0.39 to 0.53 points
and was neither noise (0.09) nor geometry (0.01); the averaging above was most of it. It is also
worth knowing what no estimator can reach here: 40 % of these images have the truth itself within one
contrast point of the 20 % threshold, so contrast accuracy alone caps the exact rate near 96 %, and 99 % is
not available at any accuracy. Folding a Gaussian error of sd sigma through the margins gives 79 % at 0.6
points, 87 % at 0.3 and 96 % at 0.05.

**And what this benchmark in particular cannot reach.** Of the 105 images the reader still misses, 69 are
within two elements -- those are contrast calls, and the cap above is theirs. The other 26 are structural:
18 read a whole group or more out and 8 give no answer. Fourteen of the 18 have a fitted pixel size that is
a clean factor of 4, 1/4 or 16 off, which is the target's own self-similarity: each group pair is an exact
quarter-scale copy of the pair around it, so a pose four times out fits the same pixels about as well. The
reader is built for this -- it fits every rung of the 4^n ladder and then reads the slide's printed group
numbers to say which numbering it is looking at (`read_printed_groups`), using the slide's own element
numbers as reference glyphs. The target does carry those numerals and the benchmark draws them: 60 printed
strings, of which 8 to 37 fall inside the frame on each of these images and none is dropped for being too
small. On an image the reader gets right the tie-breaker does its job -- two or three digits readable and
every vote for the numbering it already has. On these it reads nothing on 19 of 23 and abstains, so the
pose score decides alone, and about 2.8 % of the set turns on a coin toss it should not have to.

Why so few digits read under a badly wrong pose had two answers, and the first one was a gate the reader
never got past. Before it can look for a single numeral it has to decide which bar set is the slide's
horizontal one, which it does by fitting the printed layout both ways round and asking that one fit beat the
other by `MIN_TRANSPOSE_RATIO`. Under a wrong nesting level the layout fits badly either way, so the test is
inconclusive and the whole reading is abandoned: that happens on 14 of the 23 misses against 3 of 40 images
the reader gets right. The reading was not failing for want of legible digits; it was never attempted.

The question also answers itself one step further on. Forcing each assignment in turn, the slide's element
numbers are found where one of them predicts them and nowhere at all under the other -- 4 to 12 reference
glyphs against exactly 0, on every one of the 17 undecided images measured. The evidence that settles the
axes sits just past the gate that suppresses it. So `BOTH_WAYS` reads it both ways and lets the references
pick the side: `MIN_AXIS_REFS` of them found one way round and none the other settles it, and only then are
the group numbers read. One judgement is folded in here that `MIN_VOTES` would normally forbid -- a single
group number is allowed to decide, but only when the axes came from the references and that number is the
only hypothesis with any vote at all, nothing having been read against it. On the four images where this
reaches a vote the shift it asks for is the one the reading needed, four times out of four, and on the one
of those that was already right it votes for no change. Across 150 microscopy images it costs nothing -- median contrast error identical at 0.41 points and
119 exact readings against 118, the one gain being an image whose sibling pose the numerals confirm.

What stays open is the second answer: on the rest of the misses the group numerals still do not read even
once the axes are known. rm_0013 is the clean example -- six element numbers read, no group number, so the
reader abstains honestly rather than guessing. And rm_0041, read two groups coarse, had exactly one readable
digit voting for the +2 groups that would have corrected it; `MIN_VOTES` wants two and the reading stood.
Whether that threshold should move is still a question for measurement rather than for taste, because a
tie-breaker that fires on one glyph can also move a reading that was already right.

One part of it was a real defect and is fixed. The 4^n ladder was capped so the finest pair sat exactly at
the frame (`S_MAX_MULT`, 16 x image width / template width), but a capture framed on its own limit element
fills the frame with it, so the pair runs off the edge and the correct rung lands just outside -- by under
3 % on three of the 500 images, each of which then read a whole group out. At 24 the true scale is inside
the bound on all 500 instead of 497, which recovers one of the three outright; the other two now have the
right rung fitted and still lose on score, which is the ambiguity above rather than the bound.

## MTF

The bar contrasts are a CTF: the contrast of a three-bar square wave, one value per element. The MTF (the
contrast a sine wave keeps) is what optics are specified by, and it can't be read off the CTF reliably:
Coltman's series needs the CTF at 3, 5, 7… times each frequency and assumes an endless square wave, not three
bars. So the reader estimates the **point spread function** instead, and the MTF is its Fourier transform.

The registration knows where every bar edge is, to a fraction of a pixel. In a patch around the limit, the
image is modeled as

    image = background plane + (ideal slide ⊛ PSF)

where the ideal slide is the matched bar sets drawn from their fitted transforms at 1/3 or 1/5 of a pixel. The
PSF is solved for directly, as a free 2D kernel on that finer grid, by least squares with three constraints:
a smoothness penalty, PSF ≥ 0 (most of what keeps noise out of it), and robust weights (dust, fibers, hot
pixels). Since the slide's scale isn't a whole number of pixels and the target is usually turned a little,
the bar edges fall at every sub-pixel phase, so the kernel can be finer than a pixel, as in the slanted-edge
method (ISO 12233). It uses every pixel near the bars of a dozen or more bar sets, not one edge.
The kernel is 2D, so the MTF comes out along any direction: across each kind of bar, and averaged over all.

It is the **pre-sampling MTF**: optics, defocus, aberrations and the pixel's own area, which is what the
slanted-edge method also gives. Frequencies are in cycles per pixel and, with the pixel size from the fit (or
`--pixel-size`), in lp/mm at the slide.

Details that mattered for accuracy:

- **What isn't modeled is left out.** The element and group numbers and the reference squares aren't in the
  model (real slides draw them differently from the template), so the pixels they light are dropped, using the
  template under each nearby bar set's own fit. Unresolved bar sets are kept: they are still on the slide.
- **The kernel's size comes from the kernel.** The reader's Gaussian blur estimate sets the first kernel
  radius, but it can be off by 2–3× on a poor fit. A kernel much wider than the PSF grows a faint pedestal and
  pulls the low frequencies down, so when the fitted kernel's core is much narrower, the patch, radius and masks
  are set up again from it.
- **Where.** The patch is centered on the matched bar set closest in frequency to the limit that has at least
  four bar sets around it, and grows when there aren't four. An aberrated objective's PSF changes across the
  field: the MTF is that of this patch (`mtf.patch_px` in the JSON).
- **Clipping.** Clipped pixels are left out. When a lot of the bars are clipped, the MTF comes from the edges and
  gaps only and is less certain; a note says so, and the bar contrasts are then no CTF either.

**Accuracy** on the synthetic benchmarks, against each image's true MTF
([`../USAF_synthetic_benchmark/eval_mtf.py`](../USAF_synthetic_benchmark/eval_mtf.py), no hints given):

| Set | Images with an MTF | RMS error, 0 to Nyquist (median / 90th pct) | Curves within 0.03 / 0.05 RMS | MTF50 error (median, median \|err\|) | MTF50 within 5 % / 10 % |
|---|---|---|---|---|---|
| Realistic (500) | 494 | 0.013 / 0.037 | 85 % / 94 % | −0.4 %, 1.6 % | 85 % / 95 % |
| Microscopy (500) | 492 | 0.021 / 0.039 | 78 % / 95 % | +4.6 %, 6.3 % | 41 % / 68 % |

Each image is scored in both directions (across H and V lines). The images with no MTF are mostly those
with no reading at all. The fit takes about 2–5 s on top of the reading.
[`mtf_realistic.png`](../USAF_synthetic_benchmark/results/mtf_realistic.png) and
[`mtf_microscopy.png`](../USAF_synthetic_benchmark/results/mtf_microscopy.png) show a sample of curves
against the truth.

**On the benchmark's own simulated images** (`synA/B/C`, a Gaussian blur of known width and 2.4 µm pixels),
where the true MTF50 is that Gaussian's times the pixel's:

| σ (µm) | 2.0 | 3.0 | 4.0 | 5.5 | 7.0 | 9.0 |
|---|---|---|---|---|---|---|
| True MTF50 (cycles/px) | 0.207 | 0.144 | 0.110 | 0.081 | 0.064 | 0.050 |
| Estimated, synA H / V | 0.204 / 0.206 | 0.145 / 0.145 | 0.109 / 0.109 | 0.083 / 0.082 | 0.066 / 0.065 | 0.050 / 0.050 |
| Estimated, synB H / V | 0.211 / 0.211 | 0.142 / 0.143 | 0.109 / 0.108 | 0.079 / 0.080 | 0.062 / 0.062 | 0.050 / 0.050 |

**On the photos** (`benchmark_results/<image>/<image>_registration_mtf.png`), the readings are unchanged, and
every photo but one (`24020043…`, too few bar sets matched) gets an MTF. The bar contrasts sit above the
MTF, as a square wave's should (its harmonics add contrast). Many of these photos are overexposed: on eleven of
them 40–95 % of the bar pixels in the patch are clipped, and the note says the MTF is less certain there.

What it can't see: PSF energy beyond the kernel (up to 24 px). Diffraction rings and the halos of spherical
aberration spread a few percent of the light tens of pixels out, which lowers the true MTF at low frequencies.
On the microscopy set that is why MTF50 reads a few percent high (+4.6 % median). Fitting that far light as
well (wide rings added to the model) helped those images but misfired on others, where it took up small misfits
of the background instead, so it was left out.

### Slanted edge: an independent check

The long edges of the largest bar sets are also measured the classic way, as in ISO 12233, so there is a second
MTF that shares nothing with the PSF fit but the registration (where the edges are):

- **Suitable edges.** An edge is used when its bars are wide enough for its whole spread to fit before the next
  edge: line width ≥ 2 × the window, the window being 4 × the PSF's core width (from the fit above) and at least
  4 px. The widest window the chosen bars allow (half a line, up to 32 px) is used, to catch an aberrated PSF's
  tails. The 8 largest such bar sets per direction give up to 48 edges, all six long edges of each, away from
  the bar ends. A window cut shorter than the edge's spread loses its tails and reads far too high (tested:
  MTF50 +15 % to +90 %), so when no bars are wide enough there is no slanted-edge MTF, and the JSON says why.
- **Each edge** is placed pixel by pixel by its exact distance across the edge. It is normalized by its own
  dark and bright levels, measured in 20-px segments along it, since the light can change along a bar. It is
  then centered on its own LSF: the center is found in segments along the edge and fitted with a line, as in
  ISO 12233. On a real slide the registration can put a large bar set a few px off (up to 3 px on
  `Image0001 (1)`), and its angle a little off.
- **Edges left out:**
  - Edges with any clipped pixels: a clipped edge's top is flat, not blurred.
  - Edges more than 3 px from where the registration puts them.
  - Dim edges (under half the median contrast: dust, a damaged bar).
- **Blur that nearly fills the window:** `lsf_at_window_edge_H/V` is the LSF where the taper starts, as a
  fraction of its peak. Above 0.1 a note says the tails are cut and the MTF reads somewhat high.
- **Notes:** the JSON and the notes flag a result from fewer than 12 edges, and edges under 1° off the pixel
  grid. ISO 12233 asks for about 5°. Under 1°, the sub-pixel phases come only from the bar spacing and the
  slight tilt, and uneven light along a bar shows as ripple in the LSF.
- **The pooled ESF** is binned at ¼ px, differentiated, tapered at its ends and Fourier-transformed. The bin
  width's and the derivative's own transfer are divided out. Because the slide is turned against the pixels
  and its scale isn't a whole number of pixels, the pooled edges fill the sub-pixel bins (`bins_filled`: at least
  98 % on the 254 benchmark curves checked); empty bins are interpolated.

**A failed fit gives no MTF.** If the fitted model leaves more than half the bar signal unexplained near the
limit (`residual_rms_rel` > 0.5), the registration there is wrong, and no MTF is reported from the PSF; a note
says so. On the photos the residual is 0.5–5 %, 23 % on `STIMscope`, and 570 % on `24020043…`, whose
registration fails.

**Which edges, and how** (`<stem>_registration_slanted_edge.png`): every candidate edge is drawn on the image.
Used edges are blue (horizontal bars) or orange (vertical bars). Left-out edges are dashed red (clipped), dotted
gray (misplaced) or dotted magenta (dim). Next to it:
- the pooled ESF, with a sample of its pixels by distance;
- the LSF, with the taper;
- the MTF;
- the steps, with the bar sets, line widths, window and edge counts.

The JSON's `edges_H` / `edges_V` list every edge:
- its bar set and number (1–6 across the set);
- its end points in the image;
- `status` (`used`, `clipped`, `off by > 3 px`, `dim`, `no contrast`);
- its offset from the registration, and its contrast.

It measures somewhere else than the PSF fit: on the largest bars, usually away from the limit. With a PSF
that changes across the field, the two can differ for that reason alone.

**Accuracy** against each image's true MTF at the place it measured:

| Set | Images with a slanted-edge MTF | RMS error, 0 to Nyquist (median / 90th pct) | MTF50 error (median, median \|err\|) | MTF50 within 5 % / 10 % | Against the PSF method's MTF50 (median \|difference\|) |
|---|---|---|---|---|---|
| Realistic (500) | 353 | 0.002 / 0.006 | 0.0 %, 0.1 % | 100 % / 100 % | 1.3 % |
| Microscopy (500) | 306 | 0.032 / 0.078 | +4.9 %, 8.9 % | 33 % / 55 % | 8.4 % |

Where it applies it is the more accurate of the two on clean optics (0.1 % against 1.6 % for MTF50 on the
realistic set; on `synA/B/C` within 1 % of the truth on all 15). But it applies less often. On the realistic
set, 330 of the 1,000 directions get none: 200 because their edges are clipped, 119 because no bars are wide
enough for the blur. On the microscopy set its bars sit further
out in an aberrated field, and its window can't hold the halos, so it does worse there than the PSF fit.
**On the photos** (17; every one has a `<stem>_registration_slanted_edge.png` in `benchmark_results/<stem>/`
showing which edges it used or why there is none):

| Photo | Slanted edge MTF50 H / V (lp/mm) | Edges used H / V (of the candidates) | PSF MTF50 H / V (lp/mm) |
|---|---|---|---|
| `Image0001 (1)` | 46.4 / 44.9 | 46 of 48 / 45 of 48 | 35.9 / 40.2 |
| `IMX33_teledyne_202511` | 94.1 / 101.2 | 16 of 24 / 26 of 48 (the rest clipped) | 76.2 / 86.8 |
| `res_slide_with i44_432` | 103.2 / 137.9 | 7 of 12 / 6 of 12 (the rest clipped) | 114.8 / 114.6 |
| `test_image_g6e6` | 47.1 / 41.8 | 4 of 6 / 4 of 6 | 39.7 / 38.6 |
| `test_image_g6e1` | 29.8 / 27.9 | 4 of 6 / 4 of 6 | 22.9 / 27.3 |
| `test_image_g5e4` | 28.9 / – | 4 of 6 / – | 26.1 / 26.4 |
| `SingleWell` | – / 57.5 | – / 8 of 12 | 65.4 / 56.2 |
| `USAF-Test-3` | – / 24.0 | – / 10 of 12 (G3E2, G3E3, at the corner of the field) | 41.1 / 35.9 |

The other nine have none. On three (`USAF-Test-2`, `test_image_g4e4`, `23110507…`) the large bars are clipped:
those photos are overexposed. On the other six no bars are wide enough for the blur. Sets whose edges are all
clipped are skipped when choosing the 8 per direction, so they don't crowd out unclipped ones.

Only `Image0001 (1)` and `IMX33` have enough unclipped edges for a solid measurement. On `Image0001 (1)` the
edge reads 10–25 % above the PSF fit near the limit. The field map below shows why: the per-bar-set
slanted-edge MTF50 runs from 29 to 68 lp/mm across the field, and the large bars sit in its sharper parts. Its
edges are only 0.4° off the pixel grid, so its LSF ripples (the note says so). On `USAF-Test-3` the edge reads
24 lp/mm against 36 near the center. Its two bar sets sit at the corner of the field, where the photo is
visibly out of focus, and their LSF is the flat-topped shape of defocus.

When the two agree, both are probably right; when they disagree, a PSF that changes across the field or
clipping is the usual reason.

The field map below also gives the slanted-edge MTF, pooled and for each large bar set on its own. It also gives an MTF from a Gaussian-blurred edge model of the largest bar sets: it is
quick, but it assumes the PSF's shape, while this one doesn't.

## Field map: blur, distortion and MTF

```bash
python usaf_field_map.py my_image.png              # -> field_map_results/<stem>_field.json, .csv, _field_map.png,
                                                   #    _field_slanted_edge.png
```

Once the template is registered, every matched bar set is a small optical test at a known place in the
field. `usaf_field_map.py` fits each one with a model of how the microscope images it: 3 bars blurred by a
Gaussian (σ), magnified by m about the bar set's center, shifted, with gain and offset, and clipped where the
camera saturates (the clip level comes from the reader). It fits the image's own pixels, each placed by its
exact distance across the bars, since interpolating the image would add blur of its own. A bar set measures
only across its bars: vertical bars give the blur and magnification along the slide's x axis, horizontal
bars along y.

From the per-bar-set values it reports:

- **Blur map.** σ in µm at the sample (`sigma_um`, including the camera pixel's footprint;
  `sigma_optics_um` without it). Along x and y, the field fit is σ = a + b·x + c·y + d·r² (r = 1 in the frame
  corner). The b and c terms show tilt, d shows field curvature (fitted only when the bar sets surround the
  frame center), and x and y blur that differ show astigmatism.
- **Distortion.** Radial distortion about the frame center, k1 (x_d = x(1 + k1 r²); negative is barrel), from
  the local magnification of each bar set across its bars. It's a robust fit: bar sets fitted onto the wrong
  edges are left out. Positions aren't used, because real slides lay the elements out differently from the
  template, while the bars themselves are exact.
- **Edge profiles and MTF.** The ESF, LSF and MTF along x and y come from the pooled edges of the largest bar
  sets. When the target is rotated against the pixel grid, the edges are sampled at sub-pixel phases (the
  slanted-edge method).
- **Slanted-edge MTF** (the same as the reader's, from `usaf_mtf.py`).
  - **Pooled:** over the largest suitable bar sets along x and y. It is drawn dash-dot with the Gaussian-edge
    MTF, and shown edge by edge in `_field_slanted_edge.png`.
  - **Per bar set:** for each bar set wide and unclipped enough on its own, its 6 edges give an MTF50
    (`se_mtf50_lp_per_mm` in the CSV). That is a map of sharpness across the field that needs no blur model.
    On simulated images with a uniform blur, every bar set reads within 2 % of the truth (21 sets on
    `synA_s4.0`: 0.1098–0.1103 cycles/px against 0.110).
- **A plot** (`_field_map.png`) with six panels:
  - blur per bar set on the image;
  - blur against field position;
  - magnification against the distortion term;
  - the MTF with the LSF, Gaussian-edge and slanted edge;
  - the slanted-edge MTF50 of each large bar set on the image;
  - that MTF50 against the MTF50 of each bar set's fitted Gaussian. Points above the line mean the PSF has a
    sharper core than a Gaussian, with wider tails.

**Validation** (`python validate_field_map.py`; simulated image with a 2 µm Gaussian and 2.4 µm pixels):

| Test | Fitted | True |
|---|---|---|
| Uniform blur, σ = 2 / 4 / 5.5 / 9 µm (incl. pixel: 2.12 / 4.06 / 5.54 / 9.03) | 2.20 / 4.04 / 5.61 / 9.09 µm | |
| Blur tilting across the field (0.5–4 px added) | each bar set within 0.08 µm rms | |
| Astigmatism: 1.5 px extra blur along the image x, slide at −28° | x 3.88, y 2.77 µm | x 3.82, y 2.71 µm |
| Barrel distortion, −3 % at the corner | −3.08 ± 0.03 % | −3.0 % |
| No distortion | +0.01 to +0.05 % at the corner | 0 |

**On the photos** (outputs in [`field_map_examples/`](field_map_examples/)):

All 17 photos are in `field_map_examples/`.

- `Image0001 (1).bmp`: **barrel distortion −1.15 ± 0.21 % at the frame corner** (−0.65 % at the edge of the
  target). x and y blur agree (MTF50 48 lp/mm both ways by the Gaussian edges, 45 and 46 by the slanted
  edges), so there's no sign of astigmatism. The slanted-edge MTF50 of 16 bar sets on their own runs from
  29 lp/mm (G2E6, at the left edge) to 68 lp/mm (G2E1, bottom center): the field is not uniformly sharp.
  Every bar set reads above its fitted Gaussian, as a PSF with a sharp core and wide tails does. The blur rises
  from about 3 µm in the center to 5–8 µm outwards, but there the small groups sit in the center, so see the
  first point under "What it can't separate".
- `23110507…bmp`: σ ≈ 2.6 µm along x and 3.0 µm along y, MTF50 about 105 lp/mm. The target covers r = 0.14–0.54
  in one corner, so the distortion (−3 ± 2.6 %) isn't determined.
- `USAF-Test-3.bmp`: x blur 5.1 µm against y 4.2 µm (MTF50 57 against 83 lp/mm along x and y): astigmatism, or
  a direction-dependent blur such as camera or stage motion.
- The example photo `test_image_g3e6_(1).png` is blurred to σ ≈ 17 µm and clipped at 55 %. Only 24 of 60 bar
  sets can be trusted, and the numbers are rough.

**What it can't separate (yet):**

- **Bar size and field position.** On one image the small groups sit together, usually in the middle. A real
  PSF has a sharp core and wider tails, and a Gaussian fitted to large bars sees more of the tails. So a blur
  trend that follows bar size can be the PSF's shape, not the field. The output notes it when size and field
  position correlate. The way out is a few images with the target moved around the field, so the same
  elements sample different positions.
- **Coverage.** Trends come only from where the target is. Beyond that they are extrapolated, and the output
  notes it.
- **Saturation.** The model clips, but clipped edges carry no information near the bar level, so the MTF is
  approximate then.
- **Only x and y.** The bars measure blur only along the slide's two axes. A PSF elongated at 45° to them
  looks like equal x and y blur.
- **Distortion center.** It's assumed to be the frame center.

## Aberrations

If you also have an image of a sector star from the same microscope, [`USAF_and_star`](../USAF_and_star/README.md) reads both together:
the star adds the MTF in every direction and a sharper look at the wavefront, and checks the bars' contrast.

```bash
python usaf_registration_reader.py my_image.png --aberrations --na 0.25           # white light
python usaf_registration_reader.py my_image.png --aberrations --na 0.25 --wavelengths 0.52   # a filter
```

The MTF above comes from one free-form PSF near the limit. The registration knows every bar anywhere on the
target, though, so the PSF can be measured all over the field, and a lens's PSF changes across the field in a
known way. `--aberrations` fits the classic (Seidel) wavefront of a rotationally symmetric system to patches
spread over the field, all together:

    W(ρ; h) = W020 ρ²  +  W040 ρ⁴  +  W131 (h·ρ) ρ²  +  W222 (h·ρ)²  +  W220 |h|² ρ²
              defocus     spherical    coma              astigmatism      field curvature

ρ is the pupil coordinate, h the field position (0 at the frame center, 1 at its corner), W in waves at
0.55 µm. Each term has its own signature: spherical and defocus are the same everywhere, coma grows with |h|
and points away from the center, astigmatism and field curvature grow with |h|². That is what makes them
separable from one image.

How:

1. **Field points.** Up to 7 matched bar sets spread over the target (each the farthest from those already
   chosen). A set larger than a patch (64 px half-side) is taken at a corner of its outer bar, so the patch
   has edges both ways: one straight edge gives the PSF across it only.
2. **The model of each patch** is the ideal slide (from the registration) through the model PSF, plus a gain
   with a gradient and a background plane. The PSF is |FT(pupil · e^(2πiW))|² for each wavelength, summed,
   with the pixel's area; it's computed at the patch's corners and blended across it, as field curvature and
   astigmatism change it within a patch. Each patch has its own sub-pixel shift, and its geometry may flex
   slightly (x and y scale, rotation): a single bar set's registration can be ~1 % off in scale, which the
   fit would otherwise explain as coma.
3. **What else is in the model.** Besides the five Seidel terms:
   - **Focus tilt**, (t·h) ρ²: defocus changing linearly across the field, from a slide or sensor that isn't
     square to the axis (two coefficients, x and y). On the microscope images this was often the largest
     single gain.
   - **An extra Gaussian blur**, the same over the field, when the NA is given and the blur is well beyond the
     diffraction limit (the bars' blur more than the Airy radius): scatter, vibration, a sensor's crosstalk,
     the parts of a defocused PSF the five terms can't shape. Without it the coefficients grow to many waves
     to make the blur up. It's left out near the diffraction limit, where it trades against small defocus.
   - **The bar width** per patch: the printed bars can be slightly wider or narrower than nominal, which
     looks like blur at the edges (`bar_edge_offset_px` per field point).
   - **A weak prior** pulling each coefficient toward 0, scaled to the blur and to how far out the bars
     reach, so a term the data can't pin down (field curvature on an image covering only its central third)
     stays modest instead of running to tens of waves.
   - The pupil is sampled finely enough for several waves of aberration on a sub-pixel Airy disc (otherwise
     the computed PSF wraps around).
4. **The fit** is robust least squares over all patches' pixels at once (soft L1 beyond 3 noise sigmas):
   the coefficients, the Airy radius if not given, the extra blur, the shifts. The even terms have local
   minima near focus and the Airy radius trades against them, so it starts from several Airy radii (held while
   the coefficients adapt), either sign of defocus, and, when the blur is large, from mostly defocus and from
   defocus with astigmatism of either sign; then it tries the twin with astigmatism's sign swapped.

The JSON gets an `aberrations` block: the coefficients, the focus tilt, the Airy radius, the extra blur
(`extra_gaussian_blur_sigma_px`), each field point (where, its residual against the noise, the RMS wavefront
there, the bar-width offset, the free kernel's shape), the RMS wavefront and Strehl ratio (Maréchal) at the center and corner, and notes. The figure
`<stem>_registration_aberrations.png` shows the field points on the image, the data against the model for
each, the wavefront at the center, edge and corner, and the RMS wavefront across the field (gray where it's
extrapolated beyond the last bar set).

**What one image can't tell.** An in-focus intensity PSF is the same for W(ρ) and −W(−ρ). So defocus,
spherical, astigmatism and field curvature come with one common sign undetermined (reported with spherical ≥ 0,
or defocus ≥ 0 without it); coma's sign is found. A through-focus pair would settle it. And a larger
diffraction blur looks much like a smaller, defocused one: **give the NA** (`--na`, which with the measured
pixel size gives the Airy radius; or `--airy-radius` in px) whenever it's known. Without it the Airy radius is
fitted and a note says so.

**Accuracy** on the [microscopy set](../USAF_synthetic_benchmark/README.md#aberrations) (60 images, the true
coefficients known):

Median error in waves (and the correlation with the truth) over the 60 images, split by whether the optics
vignette (see below):

| Airy radius | Images | Defocus | Spherical | Coma | Astigmatism | Field curvature | RMS wavefront at the field points |
|---|---|---|---|---|---|---|---|
| given (NA known) | 18, no vignetting | 0.04 (0.81) | 0.04 (1.00) | 0.03 (1.00) | 0.07 (0.94) | 0.21 (0.96) | 5 % (0.99) |
| given | 42, vignetting | 0.07 (0.66) | 0.08 (0.95) | 0.10 (0.69) | 0.17 (0.56) | 0.11 (0.80) | 8 % (0.95) |
| fitted | 18, no vignetting | 0.06 (0.78) | 0.05 (0.99) | 0.03 (0.99) | 0.06 (0.93) | 0.19 (0.95) | 8 % (0.96) |
| fitted | 42, vignetting | 0.09 (0.67) | 0.08 (0.95) | 0.08 (0.66) | 0.19 (0.55) | 0.10 (0.81) | 11 % (0.72) |

The true values spread over ±0.2 (defocus) to ±1 wave (spherical, field curvature). The overall wavefront
error (its RMS, and the Strehl ratio from it) is the most reliable number; coma and spherical are the best
single terms, defocus the worst (its sign is the one the image can't tell, and it trades against spherical).
With the Airy radius fitted, it comes out more than 30 % off on about a fifth of the images (18 %), nearly always
too small on a near diffraction-limited system. The JSON's `noise_only_uncertainty_waves` are from the noise
alone, and much smaller than these errors, which come from the model and the registration.

| Synthetic (known truth, Airy radius given) | A microscope photo (NA 0.3) |
|---|---|
| ![rm_0005](aberration_examples/rm_0005_aberrations.png) | ![Image0001](<aberration_examples/na0.3/Image0001 (1)_aberrations.png>) |

On the synthetic image the fit gives defocus +0.42, spherical +0.94, coma +0.63, astigmatism −0.22 and
field curvature +0.61 waves; the truth, in the same sign convention, is +0.40, +0.94, +0.63, −0.44 and +0.81.
The extra blur came out at 0.9 px where the truth has none: it takes up part of the field curvature and
astigmatism, the two terms it trades with
([`aberration_examples/rm_0005_aberrations.json`](aberration_examples/rm_0005_aberrations.json)).

**The microscope images, with NA 0.3.** All 17 of the real images (the labeled and the unlabeled photos)
were run with `--na 0.3`; the figures and JSON are in [`aberration_examples/na0.3/`](aberration_examples/na0.3):

| Image | Pixel (µm) | Blur σ (px) | Airy radius (px) | Extra blur σ (px) | RMS wavefront at the field points (waves, median) | Residual vs a free PSF (median) | Field covered |
|---|---|---|---|---|---|---|---|
| [23110507_20250811101748](aberration_examples/na0.3/23110507_20250811101748_aberrations.png) | 1.32 | 2.6 | 0.85 | 2.8 | 0.28 | 0.50 | 0.54 |
| [24020043_20261112182551](aberration_examples/na0.3/24020043_20261112182551_aberrations.png) | 1.74 | 6.4 | 0.64 | 0.0 | 0.22 | 0.79 | 0.33 |
| [IMX33_teledyne_202511](aberration_examples/na0.3/IMX33_teledyne_202511_aberrations.png) | 1.88 | 1.5 | 0.60 | 1.0 | 0.23 | 1.39 | 0.44 |
| [Image0001 (1)](aberration_examples/na0.3/Image0001%20%281%29_aberrations.png) | 1.99 | 3.1 | 0.56 | 2.8 | 0.26 | 0.27 | 0.68 |
| [STIMscopeLFOVImage](aberration_examples/na0.3/STIMscopeLFOVImage_aberrations.png) | 1.09 | 6.4 | 1.03 | 1.5 | 1.30 | 0.45 | 0.49 |
| [SingleWell](aberration_examples/na0.3/SingleWell_aberrations.png) | 3.87 | 1.5 | 0.29 | 0.4 | 0.30 | 2.97 | 0.16 |
| [USAF-Test-1](aberration_examples/na0.3/USAF-Test-1_aberrations.png) | 2.57 | 2.6 | 0.43 | 1.4 | 0.49 | 1.68 | 0.34 |
| [USAF-Test-2](aberration_examples/na0.3/USAF-Test-2_aberrations.png) | 2.44 | 2.1 | 0.46 | 1.4 | 0.28 | 1.86 | 0.68 |
| [USAF-Test-3](aberration_examples/na0.3/USAF-Test-3_aberrations.png) | 1.17 | 5.3 | 0.95 | 3.6 | 0.51 | 0.78 | 0.54 |
| [af_z59_880_cam1_VEN-50…](aberration_examples/na0.3/af_z59_880_cam1_VEN-505-36U3M-M01_20260227_163955_aberrations.png) | 2.45 | 7.7 | 0.46 | 5.7 | 1.97 | 0.48 | 0.65 |
| [res_slide_with i44_432](aberration_examples/na0.3/res_slide_with%20i44_432_aberrations.png) | 1.85 | 1.8 | 0.60 | 0.5 | 0.17 | 1.77 | 0.67 |
| [test_image_g3e6_(1)](aberration_examples/na0.3/test_image_g3e6_%281%29_aberrations.png) | 2.42 | 7.7 | 0.46 | 7.3 | 1.36 | 0.85 | 0.65 |
| [test_image_g3e6](aberration_examples/na0.3/test_image_g3e6_aberrations.png) | 2.40 | 9.2 | 0.47 | 5.5 | 2.04 | 0.80 | 0.64 |
| [test_image_g4e4](aberration_examples/na0.3/test_image_g4e4_aberrations.png) | 2.50 | 5.3 | 0.45 | 4.1 | 1.47 | 1.94 | 0.63 |
| [test_image_g5e4](aberration_examples/na0.3/test_image_g5e4_aberrations.png) | 2.48 | 3.7 | 0.45 | 3.6 | 0.63 | 1.88 | 0.63 |
| [test_image_g6e1](aberration_examples/na0.3/test_image_g6e1_aberrations.png) | 2.47 | 3.7 | 0.45 | 1.4 | 0.56 | 2.88 | 0.64 |
| [test_image_g6e6](aberration_examples/na0.3/test_image_g6e6_aberrations.png) | 2.48 | 2.1 | 0.45 | 1.6 | 0.32 | 2.36 | 0.64 |

"Residual vs a free PSF" is each patch's residual over that of a free-form kernel fitted to the patch alone
(1 = the model fits as well as a PSF with no physics in it). The changes above roughly halved it on these
images: the median over the 17 went from 2.6 to 1.4, with the largest gains on the
labeled `test_image_g3e6` (4.4 → 0.80), `24020043` (3.4 → 0.79) and `af_z59` (1.9 → 0.48).

What to make of it:

- **The pixel size and the NA together put the Airy radius at 0.3–1 px**, while the bars are blurred by σ 1.5–9
  px. So the blur is 5–20× the diffraction limit at NA 0.3: either the objective works at a much lower
  effective NA, or most of the blur is defocus, aberration and the extra Gaussian. Read the coefficients as an
  effective description of the PSF across the field, not as the lens's own Seidel terms. On the heavily
  blurred images they run to several waves and the corner values (extrapolated past the last bar set) to tens;
  the RMS wavefront at the field points and the extra blur are the robust numbers.
- **Near focus** (`Image0001`, `res_slide`, `IMX33`, `USAF-Test-2`, `test_image_g6e6`) the RMS wavefront at the
  field points is 0.2–0.3 waves and the extra blur 0.5–2.8 px: Image0001 is close to diffraction-limited at the
  center (Strehl 0.98), its wavefront error growing toward the edge, mostly as astigmatism and the focus tilt.
- **Defocused** (`test_image_g3e6*`, `g4e4`, `af_z59`, `STIMscope`) 1.3–2 waves, with an extra blur of 1.5–7 px.
- **Saturated images** (`SingleWell`, `test_image_g6*`, `USAF-Test-2`, `g4e4`, `g5e4`): only the edges outside
  the clipped bars are fitted, the residual stays 1.9–3× that of a free PSF, and the coefficients are the least
  reliable. A shorter exposure would help most.
- **Partial field** (`SingleWell` 0.16, `24020043` 0.33, `USAF-Test-1` 0.34): the field-dependent terms (coma,
  astigmatism, field curvature, focus tilt) rest on bars near the center and are extrapolated beyond; the notes
  say so.

**Vignetting** (a pupil clipped more toward the edge of the field, by a lens mount or a stop away from
the pupil) isn't in the model. It makes the PSF lopsided like coma, and on images with it the coma and
astigmatism are much less reliable (table). Fitting a vignetting stop as well was tried and made it worse: the
two trade off.

It takes 2–10 minutes per image (more on a large, heavily blurred one), which is why it's not on by default.

## Limitations

- **The template is groups 2–7 only.** A slide that goes to group 9, or an image showing groups 0–1, has
  structure the template doesn't have. The fit then either ignores it or, worse, numbers the pairs two groups off.
  The self-similarity check can't see past the template. Pass `--pixel-size` (or `--magnification` and
  `--camera-pixel`) when the magnification is known.
- **Self-similarity.** When the image shows no context around its coarsest pair and the finer pairs give no
  clear light test, two nesting levels can explain the image equally well. A note says so. A pixel-size
  hint settles it: within ×/÷2 in general, within ±50 % for a slide past group 7 or with groups 0/1.
- **Small target in a large busy frame.** The second pose search on the box around the fine structure
  handles this when the target has the finest detail in the frame. A busier frame (text, a sharp grid) can
  still pull the box elsewhere; cropping to the target then helps. When only
  part of the slide shows through a well or field stop, the nesting level is less certain (a note gives the
  runner-up's score); `--pixel-size` settles it.
- **Mirroring is decided by the layout only.** A single bar set is symmetric under mirroring, so whether the
  slide is seen from the back comes from where the elements sit relative to each other. When the layout fit is
  poor this can flip, which swaps which column is which group.
- **Saturation.** Clipped bars bias the contrast; a note says when pixels are at full scale.
- No background (dark-frame) correction or CTF curve fit yet. Both exist in the matched-filter reader and would
  work here unchanged on the per-element table.
