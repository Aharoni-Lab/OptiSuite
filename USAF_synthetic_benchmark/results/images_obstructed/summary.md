# Obstructed USAF benchmark (something on the bars)

400 twins of the microscopy set, re-rendered by `obstruct.py` with one speck, fibre, smear, bubble or edge sitting on a bar set, painted into the object before the blur so the optics smear it as they smear the bars. A bar set with more than a quarter of its sampled region blocked counts as unmeasurable, so the truth limit here is the finest element the reader could still honestly measure, which is often coarser than the clear twin's. A twin shares its optics, framing and camera with its source image but draws its own noise, so the two are not pixel-paired. Every model runs with no hints, as a deployed tool gets none. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 400 | 225 (56 %) | 312 (78 %) | 34 (8 %) | 21 | 1.49 | +0.07 |
| Matched filter | 400 | 203 (51 %) | 279 (70 %) | 47 (12 %) | 35 | 2.00 | +0.15 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 342 | 194 (57 %) | 265 (77 %) | 29 (8 %) | 18 | 1.52 | +0.07 |
| Matched filter | 342 | 180 (53 %) | 244 (71 %) | 36 (11 %) | 25 | 1.83 | +0.14 |

### Two models at a time (within 1 element counts as right)

Where both answered. The last column is how often the two give the same answer, and how much of that agreement is exactly right — an agreement that is usually right is worth trusting in the field, where there is no truth to check against.

| Models | Images | Both right | Only the first | Only the second | Both wrong | Same answer |
|---|---|---|---|---|---|---|
| Registration vs Matched filter | 400 | 259 (65 %) | 53 | 20 | 68 (17 %) | 271 (68 %), of which exact 181 (67 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 13714 | -0.54 % | 0.48 % | 2.83 % | 4.04 % | 1.08 % | 32 s |
| Matched filter | 12308 | -0.77 % | 0.45 % | 3.28 % | 3.95 % | 0.67 % | 40 s |

Times are wall time per read with several reads running at once, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 164 | 57 % / 75 % / 9 % | 53 % / 69 % / 10 % |
| < 1.5 px | 91 | 58 % / 86 % / 8 % | 52 % / 75 % / 10 % |
| ≥ 4 px | 145 | 54 % / 77 % / 9 % | 48 % / 68 % / 15 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 109 | 64 % / 86 % / 8 % | 62 % / 84 % / 8 % |
| < 2 px | 49 | 61 % / 92 % / 2 % | 57 % / 86 % / 2 % |
| no limit left | 5 | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| ≥ 4 px | 237 | 53 % / 73 % / 10 % | 45 % / 61 % / 16 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 56 | 57 % / 84 % / 12 % | 52 % / 79 % / 12 % |
| coma | 37 | 51 % / 84 % / 5 % | 43 % / 65 % / 24 % |
| defocus | 5 | 20 % / 40 % / 40 % | 40 % / 60 % / 20 % |
| field curvature | 141 | 60 % / 81 % / 9 % | 55 % / 74 % / 8 % |
| none ≥ ¼ wave | 18 | 61 % / 83 % / 6 % | 67 % / 100 % / 0 % |
| spherical | 143 | 55 % / 72 % / 7 % | 46 % / 60 % / 13 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 236 | 55 % / 75 % / 9 % | 48 % / 67 % / 15 % |
| ½–1 | 92 | 53 % / 79 % / 10 % | 55 % / 76 % / 10 % |
| ≥ 1 | 72 | 65 % / 85 % / 4 % | 54 % / 72 % / 4 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 310 | 55 % / 76 % / 9 % | 49 % / 68 % / 13 % |
| ≥ ½ | 90 | 61 % / 83 % / 6 % | 56 % / 74 % / 9 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 335 | 56 % / 76 % / 9 % | 51 % / 70 % / 12 % |
| ≥ ½ | 65 | 57 % / 86 % / 5 % | 48 % / 66 % / 12 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 212 | 57 % / 81 % / 10 % | 53 % / 75 % / 12 % |
| ≥ ½ | 188 | 55 % / 75 % / 7 % | 48 % / 63 % / 11 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 117 | 50 % / 76 % / 6 % | 44 % / 70 % / 8 % |
| yes | 283 | 59 % / 79 % / 10 % | 53 % / 70 % / 13 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one colour | 173 | 53 % / 75 % / 11 % | 46 % / 65 % / 16 % |
| white | 227 | 59 % / 81 % / 7 % | 55 % / 73 % / 9 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 148 | 55 % / 83 % / 6 % | 50 % / 70 % / 16 % |
| within 10° of square | 252 | 57 % / 75 % / 10 % | 51 % / 69 % / 10 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 215 | 58 % / 77 % / 8 % | 55 % / 71 % / 12 % |
| yes | 185 | 54 % / 79 % / 9 % | 46 % / 69 % / 11 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 205 | 49 % / 78 % / 8 % | 41 % / 67 % / 13 % |
| dark-bars | 195 | 64 % / 78 % / 9 % | 61 % / 72 % / 10 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 66 | 58 % / 76 % / 12 % | 56 % / 76 % / 11 % |
| 16-bit PNG | 68 | 53 % / 81 % / 7 % | 46 % / 69 % / 12 % |
| 8-bit PNG | 195 | 53 % / 77 % / 8 % | 47 % / 67 % / 14 % |
| JPEG | 71 | 68 % / 79 % / 7 % | 61 % / 72 % / 6 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 133 | 51 % / 73 % / 9 % | 51 % / 67 % / 15 % |
| < 12 | 43 | 40 % / 56 % / 19 % | 28 % / 42 % / 19 % |
| ≥ 24 | 224 | 62 % / 85 % / 6 % | 55 % / 77 % / 8 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 58 | 53 % / 81 % / 9 % | 40 % / 60 % / 19 % |
| yes | 342 | 57 % / 77 % / 8 % | 53 % / 71 % / 11 % |

## Which faults cost the most

Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says what the capture was, not what a reader thought of it. Each cell is the share read exactly right **with** the fault / **without** it / the difference in percentage points. A negative difference is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag needs 8 images on both sides to appear, and the faults overlap, so a drop is the cost of that condition and whatever travels with it, not of that condition alone.

| Fault | Images | Registration: with / without / Δpt | Matched filter: with / without / Δpt |
|---|---|---|---|
| `obstructed-limit` | 180 | 38% / 71% / -34 | 34% / 64% / -30 |
| `limit-hidden` | 188 | 39% / 71% / -32 | 36% / 64% / -29 |
| `random-framing` | 35 | 34% / 58% / -24 | 23% / 53% / -31 |
| `many-sets-lost` | 63 | 30% / 61% / -31 | 35% / 54% / -19 |
| `ob-edge` | 68 | 31% / 61% / -31 | 35% / 54% / -19 |
| `few-elements` | 56 | 45% / 58% / -13 | 34% / 53% / -20 |
| `limit-unbounded` | 58 | 53% / 57% / -3 | 40% / 53% / -13 |
| `mirrored` | 185 | 54% / 58% / -4 | 46% / 55% / -9 |
| `dust` | 245 | 54% / 59% / -5 | 49% / 54% / -6 |
| `fibres` | 94 | 52% / 58% / -5 | 47% / 52% / -5 |
| `ob-smear` | 83 | 51% / 58% / -7 | 48% / 51% / -3 |
| `clipped` | 118 | 53% / 57% / -4 | 47% / 52% / -5 |
| `spherical` | 123 | 54% / 57% / -4 | 48% / 52% / -4 |
| `blurred` | 145 | 54% / 57% / -3 | 48% / 53% / -5 |
| `illumination-gradient` | 108 | 51% / 58% / -7 | 51% / 51% / +0 |
| `coma` | 133 | 55% / 57% / -2 | 49% / 52% / -3 |
| `off-axis` | 207 | 57% / 56% / +1 | 49% / 53% / -4 |
| `distorted` | 140 | 57% / 56% / +1 | 49% / 52% / -2 |
| `8-bit` | 266 | 57% / 55% / +2 | 51% / 51% / +0 |
| `vignetted` | 108 | 59% / 55% / +4 | 49% / 51% / -2 |
| `defocus` | 93 | 57% / 56% / +1 | 53% / 50% / +3 |
| `low-snr` | 55 | 55% / 57% / -2 | 56% / 50% / +7 |
| `field-curvature` | 129 | 59% / 55% / +4 | 53% / 49% / +4 |
| `jpeg-hard` | 20 | 65% / 56% / +9 | 50% / 51% / -1 |
| `astigmatism` | 90 | 61% / 55% / +6 | 56% / 49% / +6 |
| `fine-limit` | 49 | 61% / 56% / +6 | 57% / 50% / +7 |
| `ob-speck` | 80 | 64% / 54% / +9 | 54% / 50% / +4 |
| `ob-fibre` | 86 | 64% / 54% / +10 | 53% / 50% / +3 |
| `cats-eye` | 124 | 62% / 54% / +8 | 55% / 49% / +6 |
| `hot-pixels` | 121 | 65% / 52% / +13 | 55% / 49% / +7 |
| `aliased-limit` | 23 | 70% / 55% / +14 | 61% / 50% / +11 |
| `jpeg` | 71 | 68% / 54% / +14 | 61% / 49% / +12 |
| `ob-bubble` | 83 | 67% / 53% / +14 | 60% / 48% / +12 |
| `dark-bars` | 195 | 64% / 49% / +14 | 61% / 41% / +20 |
| `obstructed-coarser` | 125 | 68% / 51% / +17 | 65% / 44% / +20 |

Worst for each: Registration loses most to `obstructed-limit` (-34 pt); Matched filter loses most to `random-framing` (-31 pt).

What each tag means:

- `obstructed-limit` — the clear limit element's own bar set is covered past the threshold, so the truth moves coarser
- `limit-hidden` — the obstruction moved the truth: the finest measurable passing element is coarser than the clear limit
- `random-framing` — the frame was placed at random rather than around the limit element
- `many-sets-lost` — five or more bar sets are covered past the threshold, so stepping over one is not enough
- `ob-edge` — the edge of a mount or field stop cutting in from one side
- `few-elements` — 12 or fewer elements in frame: little context to fix the group numbering from
- `limit-unbounded` — the finest element in frame still passes, so the true limit is only a lower bound
- `mirrored` — the image is mirrored, so the group numbering runs the other way
- `dust` — dust somewhere in the frame (never on the G2-G7 bar sets)
- `fibres` — fibres somewhere in the frame (never on the G2-G7 bar sets)
- `ob-smear` — a partly transmitting smear of oil or a fingerprint
- `clipped` — floor + signal is past full scale, so the bright bars saturate and flatten
- `spherical` — spherical aberration of 0.75 waves or more (W040)
- `blurred` — a wide PSF (realistic: sigma 2.5 px or more; microscopy: Airy radius 4 px or more)
- `illumination-gradient` — a brightness slope of 17 % or more across the frame
- `coma` — coma of a quarter wave or more (W131): H and V blur unequally
- `off-axis` — rotated more than 5 degrees from a multiple of 90
- `distorted` — radial distortion of 1 % or more at the corner
- `8-bit` — 8 bits per pixel: the coarsest quantisation of the three
- `vignetted` — 25 % or more light lost at the corner (realistic: vignetting; microscopy: cos^4)
- `defocus` — defocus of a quarter wave or more (W020)
- `low-snr` — signal below 80 times the read noise
- `field-curvature` — field curvature of 0.6 waves or more (W220): sharp centre, soft edge
- `jpeg-hard` — JPEG quality 80 or below, where the artefacts reach the bar contrast
- `astigmatism` — astigmatism of half a wave or more (W222): one axis resolves further
- `fine-limit` — the truth limit's lines are under 2.0 px: the answer sits where sampling starts to bite
- `ob-speck` — an opaque speck sitting on one bar set
- `ob-fibre` — a fibre lying across the slide, over several elements at once
- `cats-eye` — a mechanical stop cuts half a pupil radius or more off axis (cat's eye): the PSF turns asymmetric
- `hot-pixels` — stuck bright pixels
- `aliased-limit` — under 1.4 px: at or past the Nyquist limit of the sensor, where bars can alias
- `jpeg` — saved as JPEG, so the bars carry block and ringing artefacts
- `ob-bubble` — a bubble in the mountant: a bright centre inside a dark rim
- `dark-bars` — the bars are dark on a bright field, so the contrast is signed the other way
- `obstructed-coarser` — a coarser element is covered but the limit survives: the reader has to step over it

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 100 | ro_0000.png (G6E5→G7E1), ro_0009.png (G6E2→G6E3), ro_0010.png (G7E1→G7E2), ro_0022.jpg (G6E4→G6E5) |
| off by another whole group or more | 23 | ro_0004.jpg (G5E1→G6E4), ro_0014.png (G5E6→G4E3), ro_0098.png (G5E4→G4E4), ro_0134.png (G6E6→G7E6) |
| one element coarser | 20 | ro_0012.png (G7E5→G7E4), ro_0035.jpg (G6E5→G6E4), ro_0048.png (G7E4→G7E3), ro_0053.png (G6E3→G6E2) |
| no answer: not located | 12 | ro_0013.png (G7E2→none), ro_0018.jpg (G4E3→none), ro_0050.png (none→none), ro_0057.png (none→none) |
| off by 2 groups (the self-similar nesting) | 11 | ro_0038.png (G6E6→G4E6), ro_0125.png (G4E6→G2E6), ro_0142.jpg (G5E4→G3E4), ro_0152.jpg (G5E4→G3E4) |
| no answer: no element of the template lands inside the image | 5 | ro_0092.png (G4E5→none), ro_0177.png (G6E2→none), ro_0235.png (G4E4→none), ro_0279.png (G3E6→none) |
| no answer: the coarsest element in view already fails | 4 | ro_0205.png (G6E1→none), ro_0243.png (G7E4→none), ro_0247.png (G6E1→none), ro_0348.png (none→none) |

Its warning that another pose fits almost as well flags 16 of the 34 group-level errors, and fires on 17 of the 312 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 98 | ro_0000.png (G6E5→G7E1), ro_0001.png (G6E4→G6E5), ro_0009.png (G6E2→G5E6), ro_0010.png (G7E1→G7E2) |
| off by another whole group or more | 25 | ro_0004.jpg (G5E1→G6E4), ro_0045.png (G7E3→G6E1), ro_0098.png (G5E4→G4E4), ro_0118.png (G5E3→G2E1) |
| off by 2 groups (the self-similar nesting) | 22 | ro_0014.png (G5E6→G7E6), ro_0018.jpg (G4E3→G6E4), ro_0038.png (G6E6→G4E6), ro_0041.png (G4E5→G6E5) |
| crash: Could not identify groups from the layout; please pass --pixel | 19 | ro_0011.png (G6E1→crash), ro_0013.png (G7E2→crash), ro_0015.png (G6E4→crash), ro_0061.jpg (G3E5→crash) |
| one element coarser | 17 | ro_0012.png (G7E5→G7E4), ro_0053.png (G6E3→G6E2), ro_0064.png (G4E5→G4E4), ro_0074.png (G7E5→G7E4) |
| no answer | 10 | ro_0050.png (none→G7E1), ro_0057.png (none→G4E2), ro_0076.jpg (G7E6→none), ro_0093.jpg (G5E1→none) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 6 | ro_0049.jpg (G6E6→crash), ro_0240.png (G7E3→crash), ro_0249.png (G4E2→crash), ro_0302.png (G7E4→crash) |

