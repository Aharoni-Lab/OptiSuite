# One analysis from any targets you have

Give it an image of a USAF 1951 slide, a sector star, a grid distortion target, or any one or two of them, taken with the same
microscope. It gives **one** result, and every image goes into it: pixel size, MTF, resolution limit, aberrations and distortion.

```bash
pip install -r requirements.txt
python analyze.py image1.png image2.png image3.png --na 0.3 --pitch 50    # all three targets
python analyze.py image1.png image2.png --na 0.3 --pitch 50               # any two
python analyze.py image1.png --na 0.3                                     # or one
python analyze.py folder/ --na 0.3                                        # the images in a folder (three at most)
```

**You don't have to say which target is which.** Every image is recognized, in any order, and the analysis uses what is there. How well that works is
[below](#recognizing-the-targets).

Your images are only read, never changed. All three together usually take about 3 minutes, now and then several times
longer; a grid alone takes about a minute.

<p align="center">
  <img src="examples/results/usaf_star_grid_combined.png" width="950" alt="Combined analysis of three images: the sector star, USAF slide and dot grid with the places measured, the MTF of the microscope, each image's own MTF against the common model, which image each aberration is known from, the wavefront at the center and in a corner, the RMS wavefront over the field, and the distortion">
</p>

A simulated 10×/0.3 microscope. The MTF falls to a half at 169 ± 9 lp/mm (true: 176). The RMS wavefront at the center is read as 0.15 waves where the truth is 0.06:
an example of how much less certain the aberrations are than the MTF.

## What each target adds

| | USAF slide | Sector star | Grid | Used for the final result |
|---|---|---|---|---|
| Pixel size | yes | no | yes, with its pitch | both, each weighted by how well it knows it |
| MTF at the center | at the bars | best: every frequency and direction | yes | one model fitted to all images |
| MTF at the edges and corners | where bars lie | no | yes | the same model |
| Defocus, spherical | some | best | some | all images |
| Coma, astigmatism, field curvature | some | only where it lies | best: it fills the field | all images |
| Distortion | no | no | yes | the grid; the USAF slide's scale is corrected with it |

The report says how much of each aberration is known from which image, and `uncertainty_grows_without` in the JSON says how much
worse each would be without that image.

## What to give it

| Option | When |
|---|---|
| `--na` | whenever you can. It fixes the diffraction limit; without it the aberrations are much less certain, and the MTF somewhat less |
| `--pitch` | with a grid: its pitch in µm, center to center. With a USAF slide it can be found if it is a usual one |
| `--magnification` and `--camera-pixel` | if you have no pitch: a rough scale, which settles the USAF slide's group numbers |
| `--wavelengths` | with a filter or LED, for example `--wavelengths 0.525`. The default is white light |
| `--light incoherent` | for fluorescence |
| `--condenser-na` | for transmitted light through a condenser, if you know it |

**Taking the images.** Same objective, camera and binning, the whole frame, each in focus as well as you can, nothing overexposed. A small change of
focus from one slide to the next is measured and allowed for.

**If you can take only one,** take the grid: it shows the MTF over the whole field, the distortion and the pixel size. **If you can take two,**
take the grid and the sector star.

## How it works

1. **Read.** Each image is read by its own reader: [`USAF_reader`](../USAF_reader), [`Sector_star_reader`](../Sector_star_reader),
   [`Grid_distortion_reader`](../Grid_distortion_reader).
2. **Scale.** The grid and the USAF slide each give the pixel size. They are averaged by their uncertainty, or the report says that they disagree.
3. **Measure the blur.** The star gives the MTF and phase at one place. Patches of the USAF slide and of the grid (up to 13, spread to the corners) are compared
   with the ideal pattern, which is known exactly.
4. **Fit one lens.** One wavefront, one diffraction limit and one condenser setting must explain all images at once. Only the focus and tilt of each slide, a
   little extra blur, and each target's own errors (how much too wide its bars or dots are, for example) may differ between images. The fit starts both from
   the star's answer and from the other images' answer, takes both to the end, and keeps the better one. Distortion bends the star's spokes a little, which is fitted too.
5. **Check.** Each image's own MTF, measured without the model, is compared with the common one, and the bars' contrast with what the star predicts. If they
   differ, the report says so and the confidence drops.

Results are for the focus of the image that covers the field best: the grid, else the USAF slide, else the star.

## Accuracy

Tested on 40 simulated sets that were not used for tuning: 40 microscopes (2× to 20×, NA 0.08 to 0.5), each photographing all three targets with its own light,
noise, focus and tilt. The same sets were analyzed with all seven choices of targets. Median error:

| Images given | Wavefront, over the field (waves) | MTF, center | MTF, corners | Pixel size | Distortion at the corner |
|---|---|---|---|---|---|
| USAF slide | 0.099 | 0.035 | 0.048 | 0.42 % | - |
| Sector star | 0.054 | 0.014 | 0.041 | - | - |
| Grid | 0.070 | 0.029 | 0.022 | 0.009 % | 0.005 % |
| Star + USAF | 0.050 | 0.032 | 0.051 | 0.42 % | - |
| USAF + grid | 0.070 | 0.027 | 0.025 | 0.011 % | 0.005 % |
| Star + grid | 0.048 | 0.028 | 0.021 | 0.009 % | 0.005 % |
| **All three** | **0.046** | **0.024** | **0.023** | **0.011 %** | **0.005 %** |

- The true wavefront was 0.10 waves (median), so 0.046 is a bit under half of it. Aberrations well above that show; those of a well-corrected lens are too small to measure this way.
- **In 9 of 10 sets the wavefront error with all three was below 0.09 waves; the worst was 0.13.** An earlier 80 sets, with the same method for sets that have a grid, gave a median of 0.043, 0.12 in 9 of 10, and 0.23 at worst.
  High confidence is no guarantee: its worst was 0.13 here and 0.20 in the earlier sets.
- **A grid is what makes the edges and corners reliable** (0.02 against 0.04 to 0.05). Without one, little is known about the field away from the star or the bars, so the fit keeps what changes over the
  field small unless the images clearly show it. Without this, the MTF50 in the corners read about 20 % too low with a USAF slide; now it reads about 13 % too low. A lens that is truly poor in the corners can look
  somewhat better there than it is.
- **At the center, the star alone gives the best MTF** (0.014). One lens fitted to everything is a little worse there, and with a grid better toward the corners.
- MTF errors are RMS differences on a scale of 0 to 1. The stated uncertainty (± 1 standard deviation) of the MTF50 held in 48 to 92 % of the cases, depending on the targets and the place, and twice
  that in 85 to 100 %. The stated 95 % uncertainty of the distortion held in all 40 sets with a grid; the largest error was 0.16 %.

The files are in [`results/`](benchmark/results).

## Recognizing the targets

Each reader finds its own target and refuses anything else, so they are asked in turn (`recognize.py`): first the star and the grid reader, then,
for what both refuse, the USAF reader. If all three refuse, the program says that it doesn't recognize the image. Two images of the same target are refused too: give one of each.

**Tested** on simulated photos of all three targets, the USAF and star benchmarks, and real USAF photos from the lab:

| Images | Recognized |
|---|---|
| 339, used to set the rules | 335 before the last rule, 338 with it |
| 165 others, not used for that | 165 |

The one missed is a faint star. It is reported as not recognized, not as something else. The star reader sometimes takes a USAF slide for a star, but only with low confidence, so
then the USAF reader is asked first (the last rule): it read all 3 such slides, and refused all 16 real stars read with low confidence.

When an image isn't recognized, say what it is: `--usaf my.png`, `--star my.png` or `--grid my.png`. These can be mixed with images to be recognized.

## Real images

Panels from open-access papers ([sources and licenses](examples/real/ATTRIBUTION.md)). There is no truth to compare with, so they only show whether the analysis copes:

| Images | What came out |
|---|---|
| Endoscope: USAF slide + line grid | Both read and used together: −15.9 ± 1.6 % barrel distortion, 12.0 µm per pixel. The report says that the images don't fully agree; confidence medium |
| 20× objective: USAF slide | Down to G7E4, 0.650 µm per pixel; confidence medium |
| Miniscope: USAF slide + dot grid | The two give different pixel sizes (0.383 and 0.660 µm), so the report says so and the confidence is low. The scale bar in the paper's figure gives a third value, 0.70 µm |
| Fluorescent sector star | 72 spoke pairs, MTF50 at 0.072 cycles per pixel by the star reader, 0.060 by the fitted lens; confidence low |

They are small figure panels, resampled and compressed by the journals, so this is not a test of accuracy.

## Limits

- **One star measures one place.** With a star alone, the MTF at the edges and corners is extrapolated and often wrong; the report marks it.
- **Haze** (stray light spread over the whole image) lowers the true MTF at all frequencies. No target shows it without a dark reference, so it is not in the result.
- **Two lenses can explain the same images.** The fit follows both candidates to the end and takes the better one. If they fit equally well, the report says so and the
  confidence drops: the MTF still holds, the aberrations may not.
- **A star partly in the dark** (outside the lit spot) is read less well, and its aberrations can be wrong. Put it in the bright part of the field.
- **A wavefront's sign.** Defocus, spherical, astigmatism and field curvature can all be turned over together without changing the images. The size is right, the common sign is a convention.
- **Images of different size** that are not another binning are taken as cut around the same center, with a note.
- The tests are simulated images. The simulator has uneven light, dust, tilt, noise, JPEG, rough edges, haze and distortion, but no simulator has everything.

## Files

| File | |
|---|---|
| `analyze.py` | the analysis: command line, and `analyze()` for use from Python |
| `recognize.py` | which target each image shows |
| `joint_fit.py` | the common fit of one lens to all images |
| `grid_patches.py` | blur of the grid image over the field |
| `bars_vs_star.py` | the slide's bars against what the star predicts |
| `report.py` | text and figure |
| `benchmark/make_sets.py`, `usaf_scene.py` | simulator: three targets seen by one microscope, with the truth |
| `benchmark/validate_sets.py` | test on simulated sets, with every choice of targets |
| `examples/` | two simulated sets, and real panels from papers |

```bash
cd benchmark
python make_sets.py --out images --n 40 --seed 16180339     # the test images
python validate_sets.py images --out results              # all seven choices of targets
```
