# Synthetic microscopy USAF benchmark (aberrated optics)

500 images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, natural (cos⁴) and mechanical (cat's-eye) vignetting, white or one-colour light, plus the camera, framing, noise, dust, distortion and JPEG of the first set. Every model runs with no hints, as a deployed tool gets none. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 379 (76 %) | 450 (90 %) | 18 (4 %) | 8 | 0.73 | -0.10 |
| Matched filter | 500 | 335 (67 %) | 402 (80 %) | 46 (9 %) | 28 | 1.44 | -0.19 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 426 | 322 (76 %) | 389 (91 %) | 11 (3 %) | 7 | 0.62 | -0.06 |
| Matched filter | 426 | 289 (68 %) | 351 (82 %) | 32 (8 %) | 21 | 1.23 | -0.15 |

### Two models at a time (within 1 element counts as right)

Where both answered. The last column is how often the two give the same answer, and how much of that agreement is exactly right — an agreement that is usually right is worth trusting in the field, where there is no truth to check against.

| Models | Images | Both right | Only the first | Only the second | Both wrong | Same answer |
|---|---|---|---|---|---|---|
| Registration vs Matched filter | 500 | 388 (78 %) | 62 | 14 | 36 (7 %) | 390 (78 %), of which exact 316 (81 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 19456 | +0.15 % | 0.47 % | 1.97 % | 3.34 % | 1.16 % | 33 s |
| Matched filter | 17178 | +0.16 % | 0.44 % | 1.82 % | 2.85 % | 0.64 % | 38 s |

Times are wall time per read with several reads running at once, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 207 | 71 % / 87 % / 6 % | 63 % / 79 % / 10 % |
| < 1.5 px | 114 | 77 % / 91 % / 2 % | 71 % / 85 % / 6 % |
| ≥ 4 px | 179 | 81 % / 92 % / 2 % | 69 % / 79 % / 11 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 144 | 80 % / 92 % / 3 % | 77 % / 90 % / 4 % |
| < 2 px | 78 | 79 % / 97 % / 1 % | 72 % / 91 % / 5 % |
| ≥ 4 px | 278 | 73 % / 87 % / 5 % | 60 % / 72 % / 13 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 71 | 79 % / 94 % / 4 % | 73 % / 90 % / 10 % |
| coma | 49 | 86 % / 96 % / 0 % | 67 % / 76 % / 14 % |
| defocus | 7 | 100 % / 100 % / 0 % | 86 % / 86 % / 14 % |
| field curvature | 183 | 76 % / 88 % / 5 % | 71 % / 81 % / 7 % |
| none ≥ ¼ wave | 21 | 95 % / 95 % / 0 % | 86 % / 95 % / 0 % |
| spherical | 169 | 68 % / 88 % / 4 % | 57 % / 75 % / 11 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 290 | 80 % / 91 % / 4 % | 67 % / 80 % / 11 % |
| ½–1 | 113 | 70 % / 89 % / 4 % | 66 % / 83 % / 8 % |
| ≥ 1 | 97 | 71 % / 88 % / 2 % | 67 % / 79 % / 6 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 385 | 77 % / 90 % / 3 % | 67 % / 79 % / 10 % |
| ≥ ½ | 115 | 72 % / 91 % / 4 % | 67 % / 85 % / 8 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 414 | 75 % / 90 % / 4 % | 67 % / 81 % / 9 % |
| ≥ ½ | 86 | 78 % / 92 % / 1 % | 65 % / 78 % / 9 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 272 | 85 % / 93 % / 3 % | 76 % / 86 % / 8 % |
| ≥ ½ | 228 | 65 % / 86 % / 4 % | 56 % / 73 % / 11 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 143 | 73 % / 90 % / 5 % | 64 % / 83 % / 6 % |
| yes | 357 | 77 % / 90 % / 3 % | 68 % / 80 % / 10 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one colour | 222 | 75 % / 87 % / 5 % | 64 % / 78 % / 13 % |
| white | 278 | 77 % / 92 % / 3 % | 69 % / 82 % / 6 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 182 | 77 % / 91 % / 3 % | 66 % / 78 % / 12 % |
| within 10° of square | 318 | 75 % / 90 % / 4 % | 68 % / 82 % / 8 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 270 | 76 % / 89 % / 3 % | 67 % / 80 % / 10 % |
| yes | 230 | 76 % / 92 % / 4 % | 67 % / 81 % / 9 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 257 | 70 % / 88 % / 4 % | 64 % / 79 % / 8 % |
| dark-bars | 243 | 82 % / 92 % / 4 % | 70 % / 82 % / 10 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 85 | 75 % / 85 % / 11 % | 74 % / 85 % / 11 % |
| 16-bit PNG | 95 | 76 % / 93 % / 2 % | 64 % / 79 % / 11 % |
| 8-bit PNG | 235 | 76 % / 89 % / 3 % | 66 % / 80 % / 9 % |
| JPEG | 85 | 76 % / 94 % / 1 % | 65 % / 79 % / 7 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 180 | 77 % / 92 % / 2 % | 66 % / 83 % / 10 % |
| < 12 | 55 | 56 % / 67 % / 20 % | 53 % / 58 % / 18 % |
| ≥ 24 | 265 | 79 % / 93 % / 2 % | 71 % / 83 % / 7 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 74 | 77 % / 82 % / 9 % | 62 % / 69 % / 19 % |
| yes | 426 | 76 % / 91 % / 3 % | 68 % / 82 % / 8 % |

## Which faults cost the most

Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says what the capture was, not what a reader thought of it. Each cell is the share read exactly right **with** the fault / **without** it / the difference in percentage points. A negative difference is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag needs 8 images on both sides to appear, and the faults overlap, so a drop is the cost of that condition and whatever travels with it, not of that condition alone.

| Fault | Images | Registration: with / without / Δpt | Matched filter: with / without / Δpt |
|---|---|---|---|
| `random-framing` | 42 | 64% / 77% / -13 | 43% / 69% / -26 |
| `few-elements` | 73 | 60% / 78% / -18 | 58% / 69% / -11 |
| `spherical` | 149 | 64% / 81% / -16 | 59% / 70% / -11 |
| `fibres` | 121 | 69% / 78% / -10 | 62% / 69% / -7 |
| `field-curvature` | 170 | 69% / 79% / -11 | 64% / 69% / -5 |
| `jpeg-hard` | 24 | 79% / 76% / +4 | 54% / 68% / -13 |
| `hot-pixels` | 142 | 76% / 76% / +0 | 63% / 69% / -6 |
| `astigmatism` | 115 | 72% / 77% / -5 | 67% / 67% / -0 |
| `clipped` | 159 | 72% / 77% / -5 | 67% / 67% / +0 |
| `dust` | 305 | 75% / 77% / -2 | 66% / 69% / -3 |
| `limit-unbounded` | 74 | 77% / 76% / +1 | 62% / 68% / -6 |
| `coma` | 168 | 75% / 76% / -1 | 65% / 68% / -2 |
| `8-bit` | 320 | 76% / 76% / +0 | 66% / 69% / -3 |
| `jpeg` | 85 | 76% / 76% / +1 | 65% / 67% / -3 |
| `vignetted` | 125 | 75% / 76% / -1 | 66% / 67% / -1 |
| `mirrored` | 230 | 76% / 76% / -0 | 67% / 67% / -1 |
| `low-snr` | 66 | 76% / 76% / -0 | 67% / 67% / -0 |
| `illumination-gradient` | 140 | 76% / 76% / -0 | 68% / 67% / +1 |
| `off-axis` | 262 | 79% / 73% / +6 | 66% / 68% / -2 |
| `aliased-limit` | 33 | 85% / 75% / +10 | 64% / 67% / -4 |
| `fine-limit` | 78 | 79% / 75% / +4 | 72% / 66% / +6 |
| `cats-eye` | 157 | 80% / 74% / +6 | 70% / 66% / +4 |
| `defocus` | 116 | 80% / 74% / +6 | 72% / 66% / +6 |
| `blurred` | 179 | 81% / 73% / +8 | 69% / 66% / +4 |
| `dark-bars` | 243 | 82% / 70% / +12 | 70% / 64% / +7 |

Worst for each: Registration loses most to `few-elements` (-18 pt); Matched filter loses most to `random-framing` (-26 pt).

What each tag means:

- `random-framing` — the frame was placed at random rather than around the limit element
- `few-elements` — 12 or fewer elements in frame: little context to fix the group numbering from
- `spherical` — spherical aberration of 0.75 waves or more (W040)
- `fibres` — fibres somewhere in the frame (never on the G2-G7 bar sets)
- `field-curvature` — field curvature of 0.6 waves or more (W220): sharp centre, soft edge
- `jpeg-hard` — JPEG quality 80 or below, where the artefacts reach the bar contrast
- `hot-pixels` — stuck bright pixels
- `astigmatism` — astigmatism of half a wave or more (W222): one axis resolves further
- `clipped` — floor + signal is past full scale, so the bright bars saturate and flatten
- `dust` — dust somewhere in the frame (never on the G2-G7 bar sets)
- `limit-unbounded` — the finest element in frame still passes, so the true limit is only a lower bound
- `coma` — coma of a quarter wave or more (W131): H and V blur unequally
- `8-bit` — 8 bits per pixel: the coarsest quantisation of the three
- `jpeg` — saved as JPEG, so the bars carry block and ringing artefacts
- `vignetted` — 25 % or more light lost at the corner (realistic: vignetting; microscopy: cos^4)
- `mirrored` — the image is mirrored, so the group numbering runs the other way
- `low-snr` — signal below 80 times the read noise
- `illumination-gradient` — a brightness slope of 17 % or more across the frame
- `off-axis` — rotated more than 5 degrees from a multiple of 90
- `aliased-limit` — under 1.4 px: at or past the Nyquist limit of the sensor, where bars can alias
- `fine-limit` — the truth limit's lines are under 2.0 px: the answer sits where sampling starts to bite
- `cats-eye` — a mechanical stop cuts half a pupil radius or more off axis (cat's eye): the PSF turns asymmetric
- `defocus` — defocus of a quarter wave or more (W020)
- `blurred` — a wide PSF (realistic: sigma 2.5 px or more; microscopy: Airy radius 4 px or more)
- `dark-bars` — the bars are dark on a bright field, so the contrast is signed the other way

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 69 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G6E3), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| one element coarser | 26 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0053.png (G6E3→G6E2), rm_0064.png (G4E5→G4E4) |
| off by 2 groups (the self-similar nesting) | 12 | rm_0013.png (G7E2→G5E1), rm_0038.png (G6E6→G4E6), rm_0041.png (G4E5→G2E5), rm_0143.png (G7E4→G5E5) |
| off by another whole group or more | 6 | rm_0014.png (G5E6→G4E4), rm_0189.png (G7E4→G6E1), rm_0348.png (G2E1→G3E1), rm_0352.png (G4E5→G2E1) |
| no answer: not located | 6 | rm_0109.png (G6E2→none), rm_0133.png (G7E1→none), rm_0199.png (G4E4→none), rm_0205.png (G6E2→none) |
| no answer: the coarsest element in view already fails | 1 | rm_0065.png (G6E2→none) |
| no answer: no element of the template lands inside the image | 1 | rm_0429.png (G4E1→none) |

Its warning that another pose fits almost as well flags 12 of the 18 group-level errors, and fires on 22 of the 450 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 62 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G5E6), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| one element coarser | 29 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0053.png (G6E3→G6E2), rm_0064.png (G4E5→G4E4) |
| off by 2 groups (the self-similar nesting) | 24 | rm_0014.png (G5E6→G7E6), rm_0038.png (G6E6→G4E6), rm_0041.png (G4E5→G6E5), rm_0046.png (G6E2→G4E2) |
| off by another whole group or more | 22 | rm_0045.png (G7E3→G6E1), rm_0088.png (G3E5→G7E5), rm_0106.jpg (G5E4→G4E2), rm_0118.png (G5E3→G2E1) |
| crash: Could not identify groups from the layout; please pass --pixel | 13 | rm_0013.png (G7E2→crash), rm_0015.png (G6E4→crash), rm_0049.jpg (G6E6→crash), rm_0073.jpg (G2E1→crash) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 9 | rm_0034.jpg (G7E6→crash), rm_0255.png (G4E1→crash), rm_0276.jpg (G7E3→crash), rm_0277.png (G4E5→crash) |
| no answer | 6 | rm_0093.jpg (G4E5→none), rm_0148.png (G4E5→none), rm_0426.png (G7E1→none), rm_0440.png (G6E6→none) |

