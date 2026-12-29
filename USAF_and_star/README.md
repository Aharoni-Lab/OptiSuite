# USAF slide and sector star, read together

> **For new work use [`Combined_analysis`](../Combined_analysis):** it takes a USAF slide, a sector star, a grid, or any mix of them. This folder is the
> earlier analysis for these two targets, and the new one uses parts of it.

One analysis from two images of the same microscope: one of a USAF 1951 slide, one of a sector star. Each target knows
what the other doesn't, so together they say more than either alone:

| | USAF slide | Sector star | Together |
|---|---|---|---|
| Pixel size at the sample | yes: its bars have known sizes | no: a star looks the same at any magnification | the star's MTF comes in lp/mm |
| Resolution limit | an element, up to where the slide ends (group 7: 228 lp/mm) | the whole MTF, in every direction | a limit in lp/mm even when the finest element is still resolved |
| Which group is which | its groups look alike every two groups | its diffraction limit and the NA give a rough pixel size | the slide's numbering is settled without reading the printed numbers |
| Aberrations | everywhere in the field, but weakly | precisely, but at one place | one wavefront for the whole field |
| Can the result be trusted? | – | – | the star's MTF predicts the contrast of every bar: if both agree, both are right |

```bash
pip install -r ../USAF_reader/requirements.txt -r ../Sector_star_reader/requirements.txt
python combined_reader.py usaf.png star.png --na 0.3                       # white light
python combined_reader.py usaf.png star.png --na 0.3 --wavelengths 0.53    # a filter
python combined_reader.py usaf.png star.png --na 0.3 --no-wavefront        # without the wavefront, the slow part
```

**Taking the two images.** Same objective, camera, binning and illumination, the whole frame (no cropping), nothing
overexposed. Swap the slides and refocus as little as you can; a small change of focus is measured and allowed for. The star
can sit anywhere in the field.

**Inputs.** The two images. Give the NA (`--na`) whenever you know it: with the pixel size from the slide it fixes the
diffraction limit. Without it the slide's groups are told apart by their printed numbers alone, and the limit is fitted along with
the wavefront, which can then be far off: 0.33 waves RMS at the star instead of 0.13 in the example below. The MTF, the pixel size and
the resolution limit come out the same.
`--pixel-size` and `--condenser-na` are optional and otherwise measured.

**Outputs** (in `combined_results/`, or `--out`): `<usaf>__<star>_combined.json` with everything, `_combined.png`, the figure
below, and the star's own files (see [its README](../Sector_star_reader/README.md)). For the slide's own figures, run
[its reader](../USAF_reader/README.md) on it.

## Example

![Example](example/results/pair_001_usaf__pair_001_star_combined.png)

A simulated 10x/0.3 objective with a condenser (`python make_pairs.py --only 1 --out example/images`, then the reader with
`--na 0.3`). Top: where the bars and the spokes are measured, and the contrast of the bars, as the star's MTF predicts it
(lines) and as measured (dots). Middle: the wavefront at the star, the frame center and a corner, and its RMS over the frame.
Bottom: the MTF from both targets, and the terms of the wavefront.

Here the slide gives 0.5473 µm per pixel (true: 0.5476), and both images resolve the slide's finest element, G7E6 (228 lp/mm). The star
goes on: it puts the 20 % contrast limit near 590 lp/mm. The bars' contrast is what the star predicts, to 0.02 RMS. The common
wavefront has an RMS of 0.132 waves at the star, and the condenser fills 0.65 of the aperture (true: 0.66).

## How it works

1. **The star is read first**, and its wavefront is fitted with a free diffraction limit. With the NA that gives a rough pixel size
   (typically within a few percent, sometimes much further off).
2. **The USAF slide is read** with that rough size, which leaves one possible group numbering. The bars then give the exact pixel
   size: the distance between the same edges of a set's first and last bar, which neither blur nor bars printed too wide change.
   A lens in focus and one 4 times finer but far out of focus can blur a star alike, and the slide looks the same at both sizes. So
   the star is also fitted at a quarter of the pixel size. If that fits too, the reading that needs less aberration is taken and the
   pixel size is reported as uncertain.
3. **Cross-check.** The star's MTF, taken across each set's bars, predicts the contrast of every element. The figure shows
   both, and the verdict is *consistent* below 0.05 RMS difference, *roughly consistent* below 0.10, else *inconsistent*. The usual
   reason is a change of focus between the images; clipping, sharpening and a misread slide are the others.
4. **One wavefront for both images.** The star's complex transfer (about 300 to 900 values) and up to seven patches of the USAF
   image are fitted at once with one wavefront, W(ρ; h): the five Seidel terms, focus tilt, on-axis coma, astigmatism and trefoil, and
   the next order. Both images share it, the Airy radius, the condenser's aperture and the axial color; the USAF image has a
   focus and tilt of its own. The USAF pixels are many but not independent, so a patch counts as 60 readings; the star's points
   are weighted by the errors they showed on images with known truth.

If the two images differ in size, the fields can't be matched: you still get the pixel size, lp/mm and the star's wavefront, but no common one.

## Accuracy

`make_pairs.py` renders both targets through the same simulated microscope ([`generate_lab.py`](../Sector_star_reader/generate_lab.py)),
with a small random change of focus in between, and `validate_pairs.py` compares the results with the truth. The
error is the RMS over the pupil of fitted minus true wavefront, averaged over a 5 x 5 grid of the whole field.

| Wavefront over the whole field from | 40 pairs: median (waves RMS) | 90th percentile | 24 new pairs: median | 90th percentile |
|---|---|---|---|---|
| the USAF slide alone | 0.107 | 0.170 | 0.132 | 0.211 |
| the star alone | 0.055 | 0.184 | 0.061 | 0.164 |
| **both together** | **0.048** | **0.105** | **0.049** | **0.160** |

The fit was tuned on the 40 pairs ([`pairs.md`](results/pairs.md)); the 24 were made afterwards, with another seed, as the check
([`unseen_pairs.md`](results/unseen_pairs.md)). These numbers are from before the star's fit allowed for distortion; none of these
pairs has any, and with the present fit the 40 give nearly the same: 0.054 for the star alone (90th percentile 0.165) and 0.048 for both (0.103). Both sets say the same: most of the information is the star's, and the slide helps
where the star alone goes wrong, away from where it sits. When the star alone is already within about 0.03 waves, the slide can make it
slightly worse. For the wavefront *at the star*, the star alone is enough.

The pixel size is off by 0.04 % (median), 0.43 % at worst. One of the new pairs was first read with pixels 4 times too large, and the
check in step 2 was added because of it. On all 64 pairs, that check raises no false alarm at the right size, and
notices 63 of 64 sizes set 4 times too large on purpose.

![Accuracy](results/pairs.png)

## Limitations

- **Tested on simulated pairs only.** No real pair has been taken yet.
- **The sign.** Defocus, spherical and astigmatism come with one common sign undetermined, as from any single focus.
- **Condenser light** is modeled as the transfer of a chrome grating's fundamental. That is exact for the star's spokes, and an
  approximation for the bars.
- **Different illumination** for the two images breaks the common fit; the cross-check shows it.
- **The pixel size can be ambiguous.** Then the result says so (`pixel_size_um_also_possible`, a note, and the verdict). Give
  `--pixel-size` when you know it: camera pixel ÷ total magnification.
- **Vignetting** is not in the model, so a pupil cut off toward the edge of the field turns up as other terms.
- **A star far from the center, under a condenser,** leaves the rest of the field poorly known: on one of the new pairs the common
  wavefront was 0.39 waves off over the field, though only 0.08 at the star.
- **Slow:** a pair takes about 3 minutes, most of it for the wavefront fits.
