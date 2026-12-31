# USAF 1951 reader

**One image in, one answer out**: the finest element that is still resolved, in lp/mm and µm, with a confidence grade.
This is the command to use for a USAF 1951 target. Images are only read, never changed.

```bash
pip install -r requirements.txt
python read_usaf.py my_image.png                                        # needs nothing else
python read_usaf.py my_image.png --magnification 10 --camera-pixel 3.45 # recommended: settles the group numbers
python read_usaf.py folder/ --out results                               # every image in a folder
python read_usaf.py my_image.png --aberrations --na 0.25                # also the lens's aberrations (a few minutes)
```

```
Image0001 (1).bmp
  limit        G5E5: 50.8 lp/mm, lines of 9.843 um (at 20 % contrast)
  crossing     55.63 +/- 1.2 lp/mm, between elements
  pixel size   1.975 um
  confidence   high (both agree)
```

## Why one answer

The repository has two ways to find the bars, which share no code: one
[fits the ideal slide to the image](registration), the other
[looks for three-bar patterns](matched_filter). Used side by side, they sometimes gave different results,
and nothing said which was right. Now the fit measures, and the matched filter checks it, bar set by bar set:

| What the check finds | What happens |
|---|---|
| The same bar sets with the same numbers | Confirmed |
| One bar set measured differently | A box that sits off its bars can only lose contrast, so the higher value counts |
| The same bar sets with other group numbers | The slide looks the same every two groups, at a quarter of the size. The rough scale you give, or the numbers printed on the slide, decide. Without either, the likelier one is given with **low** confidence, and the other one is named |
| Other bar sets | The fit starts again from the bars the matched filter found. If the slide can't be fitted there either, the matched filter's own reading is given, and the output says so |

## What it gives

| Output | Meaning |
|---|---|
| `result`, `limit_lp_per_mm`, `limit_line_width_um` | The finest element that reaches the contrast threshold (20 %, or `--contrast`) in both directions, with every coarser one passing too. An element hidden by dirt or cut by the frame is passed over |
| `limit_range` | The coarsest and the finest element the limit could be, given how well a contrast can be measured. When an element's contrast is right at the threshold, a hair's difference moves the limit by one |
| `at_least` | True when the finest element that could be measured passes: the slide ends there, or the frame cuts off the finer ones. The microscope may resolve more than the result says |
| `contrast_crossing_lp_per_mm` | Where the contrast falls through the threshold, between two elements. This doesn't jump in steps, so use it to compare systems or to follow one over time |
| `pixel_size_um` | Measured from the slide itself |
| `confidence`, `reasons` | **high**, **medium** or **low**, and why; what that means in numbers is below |
| `other_numbering` | With a low confidence: the limit if the group numbers are the other ones |
| `elements` | The contrast of every element, horizontal and vertical lines |

For each image, `usaf_results/` (or `--out`) has `<name>_usaf.json`, and the figures of the
[registration reader](registration): the overlay, contrast, scan lines, PSF and MTF. When the slide could
not be fitted, it has the matched filter's overlay and contrast curve instead.

**Small images.** If the shorter side is under 450 pixels, the reader works on a temporary copy enlarged twice, and says so in the notes.
Pixel sizes are given for your own image, which is not touched.

**Give the magnification and the camera pixel if you can.** Nominal values are enough: they only have to be within about
±40 %. They don't change what is measured; they rule out the wrong group numbers, the one large error left.

## Accuracy

Tested on simulated camera images whose true contrast is known for every element: half with Gaussian blur, half through an
aberrated microscope whose blur changes across the field. "Rough scale" is a pixel size up to 25 % off, as a nominal magnification gives.

**200 unseen images** (made after the methods were tuned):

| | No input | Rough scale given |
|---|---|---|
| Limit within one element of the truth | 99.0 % | **99.5 %** |
| Limit exact | 93.0 % | 93.5 % |
| Off by a whole group or more | 1 image (low confidence) | none |
| No answer | 1 image (low confidence) | 1 image (low confidence) |
| True limit inside `limit_range` | 99.5 % | 100 % |
| Pixel size, median error | 0.24 % | 0.25 % |
| **High confidence: within one element** | **175 of 175** | **196 of 196** |

"Not exact" is nearly always one element: the contrast there is so close to 20 % that it falls on the other side.

**250 newer images, with the current version** ([results](benchmark/results)): 150 clean, and 100 with dirt, fibers, scratches or an opaque edge over the slide (made with the simulator of
[pull request 68](https://github.com/Aharoni-Lab/OptiSuite/pull/68)). With a rough scale given:

| | 150 clean | 100 dirty |
|---|---|---|
| Limit within one element of the finest one that can be read | 98.7 % | 87 % |
| **High confidence: within one element of the lens's limit** | **127 of 129** | **68 of 70** |
| No answer | none | 5 |
| True limit inside `limit_range` | 97.3 % | 91.5 % |

None of the four high-confidence misses was a group off from the lens's limit. Without a scale, high confidence was right for 111 of 111 clean and 57 of 59 dirty slides. When dirt hides the bars near the limit, no reader can see the true one; the
reader then says so (see [Limits](#limits)). The tables above and below are from before these checks were added. The checks never change the limit, only the range and the confidence, so today some of those images would get medium instead of high.

**The hardest images of the [1,000-image benchmark](synthetic_benchmark)**: 237, with all those on which the two methods disagree.

| | Within one element | Off by a group or more | No answer |
|---|---|---|---|
| Fit alone, no input | 201 | 13 | 12 |
| Matched filter alone, no input | 170 | 22 | 39 |
| **This reader, no input** | **219** | 8 (6 with low confidence, 2 medium) | 3 |
| **This reader, rough scale given** | **226** | 1 (medium) | 3 |

The rest are 2 to 5 elements off. High confidence was never off by a group; it was off by two elements in 4 of 156 images without
input, and in 5 of 205 with a scale. The rules above were made on these images, so the unseen ones are the fairer test.

**150 images drawn at random from the other 763**: 150 within one element without input. With a scale, 149; in the last one the reader found
an element at the frame's edge that the truth leaves out, and measured its contrast correctly.

**17 photos from the lab's microscopes.** On 16, both methods give the same limit. The other one has a damaged patch and a different
layout, so the slide can't be fitted there; it is read from the matched filter alone (G7E4, medium confidence), and the printed numbers confirm the
groups. For photos there is no known truth, so this shows agreement and not accuracy.

**22 images without a USAF target** (sector stars, grids): no limit was reported for any.

```bash
python benchmark/run_benchmark.py images_folder results.jsonl --workers 6     # about a minute per image and core
```

## Limits

- **Stray light can leave no sharp limit**: the contrast fades so slowly that finer elements pass again after the first one that fails. The limit is still the element
  before the first failure, but `limit_range` then reaches to the finest that passes, and the confidence is medium at most (the STIMscope photo: G4E5, range to G6E2).
- **Dirt, an edge or the frame can hide the bars near the limit.** The confidence is then medium at most, the reason is given, and `limit_range` reaches as far as the limit could be: when a coarser element reads
  far less than a finer one, when the contrast drops from one element to the next faster than blur can make it, or when the elements between the last that passes and the first that fails could not be measured.
  When the contrast hardly falls past the limit, shade or stray light sets it, not the lens; then only the confidence is lowered.
- **Overexposure makes bright bars run together**, so the limit reads too coarse. Two of the lab's photos do this (G3E6, medium confidence).
- Without a scale and without legible printed numbers, the group numbers can be wrong by two (a factor of 4 in lp/mm). The confidence says so.
- Clipped (fully white) bars make the contrast unreliable. Lower the exposure until none are.
- The contrast is what the camera recorded, so stray light and a black level that isn't zero lower it.

## Files

| File | What it is |
|---|---|
| `read_usaf.py` | The reader. From Python: `read_usaf.read("image.png", scale=0.345)` returns the same as the JSON file |
| `registration/` | The method that measures: fits the ideal slide to the image. Also the MTF, the aberrations and the field map |
| `matched_filter/` | The method that checks it: looks for three-bar patterns |
| `benchmark/run_benchmark.py` | The test of this reader on simulated images with known truth |
| `synthetic_benchmark/` | Makes those images, and scores the two methods one by one |
