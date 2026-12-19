# Obstructed USAF benchmark (something on the bars)

400 twins of the microscopy set, re-rendered by `obstruct.py` with one speck, fibre, smear, bubble or edge sitting on a bar set, painted into the object before the blur so the optics smear it as they smear the bars. A bar set with more than a quarter of its sampled region blocked counts as unmeasurable, so the truth limit here is the finest element the reader could still honestly measure, which is often coarser than the clear twin's. A twin shares its optics, framing and camera with its source image but draws its own noise, so the two are not pixel-paired. Every model runs with no hints, as a deployed tool gets none. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 400 | 225 (56 %) | 312 (78 %) | 34 (8 %) | 21 | 1.49 | +0.07 |
| Matched filter | 400 | 203 (51 %) | 279 (70 %) | 47 (12 %) | 35 | 2.00 | +0.15 |
| YOLO (OmniTargetReader) | 400 | 2 (0 %) | 6 (2 %) | 30 (8 %) | 358 | 11.83 | -10.26 |
| SIFT (auto warp) | 400 | 0 (0 %) | 0 (0 %) | 27 (7 %) | 370 | 12.40 | -12.07 |
| SIFT (forced) | 400 | 0 (0 %) | 1 (0 %) | 18 (4 %) | 379 | 16.48 | -15.33 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 342 | 194 (57 %) | 265 (77 %) | 29 (8 %) | 18 | 1.52 | +0.07 |
| Matched filter | 342 | 180 (53 %) | 244 (71 %) | 36 (11 %) | 25 | 1.83 | +0.14 |
| YOLO (OmniTargetReader) | 342 | 2 (1 %) | 6 (2 %) | 24 (7 %) | 307 | 10.03 | -8.14 |
| SIFT (auto warp) | 342 | 0 (0 %) | 0 (0 %) | 25 (7 %) | 314 | 12.71 | -12.36 |
| SIFT (forced) | 342 | 0 (0 %) | 1 (0 %) | 15 (4 %) | 324 | 16.61 | -15.28 |

### Two models at a time (within 1 element counts as right)

Where both answered. The last column is how often the two give the same answer, and how much of that agreement is exactly right — an agreement that is usually right is worth trusting in the field, where there is no truth to check against.

| Models | Images | Both right | Only the first | Only the second | Both wrong | Same answer |
|---|---|---|---|---|---|---|
| Registration vs Matched filter | 400 | 259 (65 %) | 53 | 20 | 68 (17 %) | 271 (68 %), of which exact 181 (67 %) |
| Registration vs YOLO (OmniTargetReader) | 400 | 6 (2 %) | 306 | 0 | 88 (22 %) | 2 (0 %), of which exact 2 (100 %) |
| Registration vs SIFT (auto warp) | 400 | 0 (0 %) | 312 | 0 | 88 (22 %) | 0 (0 %), of which exact 0 (–) |
| Registration vs SIFT (forced) | 400 | 1 (0 %) | 311 | 0 | 88 (22 %) | 0 (0 %), of which exact 0 (–) |
| Matched filter vs YOLO (OmniTargetReader) | 400 | 3 (1 %) | 276 | 3 | 118 (30 %) | 2 (0 %), of which exact 2 (100 %) |
| Matched filter vs SIFT (auto warp) | 400 | 0 (0 %) | 279 | 0 | 121 (30 %) | 0 (0 %), of which exact 0 (–) |
| Matched filter vs SIFT (forced) | 400 | 1 (0 %) | 278 | 0 | 121 (30 %) | 1 (0 %), of which exact 0 (0 %) |
| YOLO (OmniTargetReader) vs SIFT (auto warp) | 400 | 0 (0 %) | 6 | 0 | 394 (98 %) | 0 (0 %), of which exact 0 (–) |
| YOLO (OmniTargetReader) vs SIFT (forced) | 400 | 0 (0 %) | 6 | 1 | 393 (98 %) | 0 (0 %), of which exact 0 (–) |
| SIFT (auto warp) vs SIFT (forced) | 400 | 0 (0 %) | 0 | 1 | 399 (100 %) | 0 (0 %), of which exact 0 (–) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 13714 | -0.54 % | 0.48 % | 2.83 % | 4.04 % | 1.08 % | 32 s |
| Matched filter | 12308 | -0.77 % | 0.45 % | 3.28 % | 3.95 % | 0.67 % | 40 s |

Times are wall time per read with several reads running at once, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 1.5–4 px | 164 | 57 % / 75 % / 9 % | 53 % / 69 % / 10 % | 1 % / 1 % / 7 % | 0 % / 0 % / 10 % | 0 % / 1 % / 5 % |
| < 1.5 px | 91 | 58 % / 86 % / 8 % | 52 % / 75 % / 10 % | 1 % / 2 % / 8 % | 0 % / 0 % / 5 % | 0 % / 0 % / 7 % |
| ≥ 4 px | 145 | 54 % / 77 % / 9 % | 48 % / 68 % / 15 % | 0 % / 1 % / 8 % | 0 % / 0 % / 4 % | 0 % / 0 % / 3 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 2–4 px | 109 | 64 % / 86 % / 8 % | 62 % / 84 % / 8 % | 1 % / 2 % / 7 % | 0 % / 0 % / 8 % | 0 % / 0 % / 6 % |
| < 2 px | 49 | 61 % / 92 % / 2 % | 57 % / 86 % / 2 % | 2 % / 4 % / 10 % | 0 % / 0 % / 10 % | 0 % / 2 % / 10 % |
| no limit left | 5 | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| ≥ 4 px | 237 | 53 % / 73 % / 10 % | 45 % / 61 % / 16 % | 0 % / 1 % / 7 % | 0 % / 0 % / 5 % | 0 % / 0 % / 3 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| astigmatism | 56 | 57 % / 84 % / 12 % | 52 % / 79 % / 12 % | 2 % / 2 % / 5 % | 0 % / 0 % / 12 % | 0 % / 2 % / 7 % |
| coma | 37 | 51 % / 84 % / 5 % | 43 % / 65 % / 24 % | 0 % / 5 % / 16 % | 0 % / 0 % / 8 % | 0 % / 0 % / 3 % |
| defocus | 5 | 20 % / 40 % / 40 % | 40 % / 60 % / 20 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| field curvature | 141 | 60 % / 81 % / 9 % | 55 % / 74 % / 8 % | 1 % / 1 % / 7 % | 0 % / 0 % / 7 % | 0 % / 0 % / 6 % |
| none ≥ ¼ wave | 18 | 61 % / 83 % / 6 % | 67 % / 100 % / 0 % | 0 % / 0 % / 6 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| spherical | 143 | 55 % / 72 % / 7 % | 46 % / 60 % / 13 % | 0 % / 1 % / 7 % | 0 % / 0 % / 5 % | 0 % / 0 % / 3 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 236 | 55 % / 75 % / 9 % | 48 % / 67 % / 15 % | 0 % / 2 % / 9 % | 0 % / 0 % / 5 % | 0 % / 0 % / 4 % |
| ½–1 | 92 | 53 % / 79 % / 10 % | 55 % / 76 % / 10 % | 1 % / 1 % / 4 % | 0 % / 0 % / 10 % | 0 % / 0 % / 5 % |
| ≥ 1 | 72 | 65 % / 85 % / 4 % | 54 % / 72 % / 4 % | 1 % / 1 % / 6 % | 0 % / 0 % / 8 % | 0 % / 0 % / 4 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 310 | 55 % / 76 % / 9 % | 49 % / 68 % / 13 % | 0 % / 1 % / 8 % | 0 % / 0 % / 6 % | 0 % / 0 % / 4 % |
| ≥ ½ | 90 | 61 % / 83 % / 6 % | 56 % / 74 % / 9 % | 1 % / 2 % / 7 % | 0 % / 0 % / 10 % | 0 % / 1 % / 6 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 335 | 56 % / 76 % / 9 % | 51 % / 70 % / 12 % | 1 % / 1 % / 8 % | 0 % / 0 % / 7 % | 0 % / 0 % / 4 % |
| ≥ ½ | 65 | 57 % / 86 % / 5 % | 48 % / 66 % / 12 % | 0 % / 3 % / 6 % | 0 % / 0 % / 6 % | 0 % / 0 % / 5 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 212 | 57 % / 81 % / 10 % | 53 % / 75 % / 12 % | 1 % / 1 % / 8 % | 0 % / 0 % / 6 % | 0 % / 0 % / 7 % |
| ≥ ½ | 188 | 55 % / 75 % / 7 % | 48 % / 63 % / 11 % | 0 % / 2 % / 6 % | 0 % / 0 % / 7 % | 0 % / 0 % / 2 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 117 | 50 % / 76 % / 6 % | 44 % / 70 % / 8 % | 1 % / 2 % / 8 % | 0 % / 0 % / 4 % | 0 % / 0 % / 3 % |
| yes | 283 | 59 % / 79 % / 10 % | 53 % / 70 % / 13 % | 0 % / 1 % / 7 % | 0 % / 0 % / 8 % | 0 % / 0 % / 5 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| one colour | 173 | 53 % / 75 % / 11 % | 46 % / 65 % / 16 % | 1 % / 2 % / 7 % | 0 % / 0 % / 8 % | 0 % / 1 % / 5 % |
| white | 227 | 59 % / 81 % / 7 % | 55 % / 73 % / 9 % | 0 % / 1 % / 8 % | 0 % / 0 % / 6 % | 0 % / 0 % / 4 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| oblique | 148 | 55 % / 83 % / 6 % | 50 % / 70 % / 16 % | 0 % / 1 % / 9 % | 0 % / 0 % / 5 % | 0 % / 0 % / 4 % |
| within 10° of square | 252 | 57 % / 75 % / 10 % | 51 % / 69 % / 10 % | 1 % / 2 % / 7 % | 0 % / 0 % / 8 % | 0 % / 0 % / 5 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 215 | 58 % / 77 % / 8 % | 55 % / 71 % / 12 % | 0 % / 2 % / 7 % | 0 % / 0 % / 6 % | 0 % / 0 % / 3 % |
| yes | 185 | 54 % / 79 % / 9 % | 46 % / 69 % / 11 % | 1 % / 1 % / 8 % | 0 % / 0 % / 8 % | 0 % / 0 % / 6 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| bright-bars | 205 | 49 % / 78 % / 8 % | 41 % / 67 % / 13 % | 1 % / 3 % / 15 % | 0 % / 0 % / 13 % | 0 % / 0 % / 9 % |
| dark-bars | 195 | 64 % / 78 % / 9 % | 61 % / 72 % / 10 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12-bit PNG | 66 | 58 % / 76 % / 12 % | 56 % / 76 % / 11 % | 0 % / 0 % / 0 % | 0 % / 0 % / 8 % | 0 % / 2 % / 3 % |
| 16-bit PNG | 68 | 53 % / 81 % / 7 % | 46 % / 69 % / 12 % | 0 % / 0 % / 7 % | 0 % / 0 % / 9 % | 0 % / 0 % / 4 % |
| 8-bit PNG | 195 | 53 % / 77 % / 8 % | 47 % / 67 % / 14 % | 1 % / 2 % / 9 % | 0 % / 0 % / 5 % | 0 % / 0 % / 5 % |
| JPEG | 71 | 68 % / 79 % / 7 % | 61 % / 72 % / 6 % | 1 % / 3 % / 10 % | 0 % / 0 % / 10 % | 0 % / 0 % / 6 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12–23 | 133 | 51 % / 73 % / 9 % | 51 % / 67 % / 15 % | 0 % / 0 % / 8 % | 0 % / 0 % / 7 % | 0 % / 0 % / 5 % |
| < 12 | 43 | 40 % / 56 % / 19 % | 28 % / 42 % / 19 % | 0 % / 0 % / 5 % | 0 % / 0 % / 0 % | 0 % / 0 % / 2 % |
| ≥ 24 | 224 | 62 % / 85 % / 6 % | 55 % / 77 % / 8 % | 1 % / 3 % / 8 % | 0 % / 0 % / 8 % | 0 % / 0 % / 4 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 58 | 53 % / 81 % / 9 % | 40 % / 60 % / 19 % | 0 % / 0 % / 10 % | 0 % / 0 % / 3 % | 0 % / 0 % / 5 % |
| yes | 342 | 57 % / 77 % / 8 % | 53 % / 71 % / 11 % | 1 % / 2 % / 7 % | 0 % / 0 % / 7 % | 0 % / 0 % / 4 % |

## Which faults cost the most

Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says what the capture was, not what a reader thought of it. Each cell is the share read exactly right **with** the fault / **without** it / the difference in percentage points. A negative difference is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag needs 8 images on both sides to appear, and the faults overlap, so a drop is the cost of that condition and whatever travels with it, not of that condition alone.

| Fault | Images | Registration: with / without / Δpt | Matched filter: with / without / Δpt | YOLO (OmniTargetReader): with / without / Δpt | SIFT (auto warp): with / without / Δpt | SIFT (forced): with / without / Δpt |
|---|---|---|---|---|---|---|
| `obstructed-limit` | 180 | 38% / 71% / -34 | 34% / 64% / -30 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `limit-hidden` | 188 | 39% / 71% / -32 | 36% / 64% / -29 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `random-framing` | 35 | 34% / 58% / -24 | 23% / 53% / -31 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `many-sets-lost` | 63 | 30% / 61% / -31 | 35% / 54% / -19 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-edge` | 68 | 31% / 61% / -31 | 35% / 54% / -19 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `few-elements` | 56 | 45% / 58% / -13 | 34% / 53% / -20 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `limit-unbounded` | 58 | 53% / 57% / -3 | 40% / 53% / -13 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `mirrored` | 185 | 54% / 58% / -4 | 46% / 55% / -9 | 1% / 0% / +0 | 0% / 0% / +0 | 0% / 0% / +0 |
| `fibres` | 94 | 52% / 58% / -5 | 47% / 52% / -5 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-smear` | 83 | 51% / 58% / -7 | 48% / 51% / -3 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `dust` | 245 | 54% / 59% / -5 | 49% / 54% / -6 | 0% / 1% / -0 | 0% / 0% / +0 | 0% / 0% / +0 |
| `blurred` | 145 | 54% / 57% / -3 | 48% / 53% / -5 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `spherical` | 123 | 54% / 57% / -4 | 48% / 52% / -4 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `illumination-gradient` | 108 | 51% / 58% / -7 | 51% / 51% / +0 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `clipped` | 118 | 53% / 57% / -4 | 47% / 52% / -5 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `coma` | 133 | 55% / 57% / -2 | 49% / 52% / -3 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `off-axis` | 207 | 57% / 56% / +1 | 49% / 53% / -4 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `distorted` | 140 | 57% / 56% / +1 | 49% / 52% / -2 | 1% / 0% / +0 | 0% / 0% / +0 | 0% / 0% / +0 |
| `8-bit` | 266 | 57% / 55% / +2 | 51% / 51% / +0 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `vignetted` | 108 | 59% / 55% / +4 | 49% / 51% / -2 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `low-snr` | 55 | 55% / 57% / -2 | 56% / 50% / +7 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `defocus` | 93 | 57% / 56% / +1 | 53% / 50% / +3 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `jpeg-hard` | 20 | 65% / 56% / +9 | 50% / 51% / -1 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `field-curvature` | 129 | 59% / 55% / +4 | 53% / 49% / +4 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-fibre` | 86 | 64% / 54% / +10 | 53% / 50% / +3 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `astigmatism` | 90 | 61% / 55% / +6 | 56% / 49% / +6 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `cats-eye` | 124 | 62% / 54% / +8 | 55% / 49% / +6 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `fine-limit` | 49 | 61% / 56% / +6 | 57% / 50% / +7 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-speck` | 80 | 64% / 54% / +9 | 54% / 50% / +4 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `hot-pixels` | 121 | 65% / 52% / +13 | 55% / 49% / +7 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `aliased-limit` | 23 | 70% / 55% / +14 | 61% / 50% / +11 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-bubble` | 83 | 67% / 53% / +14 | 60% / 48% / +12 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `jpeg` | 71 | 68% / 54% / +14 | 61% / 49% / +12 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `dark-bars` | 195 | 64% / 49% / +14 | 61% / 41% / +20 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `obstructed-coarser` | 125 | 68% / 51% / +17 | 65% / 44% / +20 | 1% / 0% / +0 | 0% / 0% / +0 | 0% / 0% / +0 |

Worst for each: Registration loses most to `obstructed-limit` (-34 pt); Matched filter loses most to `random-framing` (-31 pt); YOLO (OmniTargetReader) loses most to `off-axis` (-1 pt); SIFT (auto warp) loses most to `8-bit` (+0 pt); SIFT (forced) loses most to `8-bit` (+0 pt).

What each tag means:

- `obstructed-limit` — the clear limit element's own bar set is covered past the threshold, so the truth moves coarser
- `limit-hidden` — the obstruction moved the truth: the finest measurable passing element is coarser than the clear limit
- `random-framing` — the frame was placed at random rather than around the limit element
- `many-sets-lost` — five or more bar sets are covered past the threshold, so stepping over one is not enough
- `ob-edge` — the edge of a mount or field stop cutting in from one side
- `few-elements` — 12 or fewer elements in frame: little context to fix the group numbering from
- `limit-unbounded` — the finest element in frame still passes, so the true limit is only a lower bound
- `mirrored` — the image is mirrored, so the group numbering runs the other way
- `fibres` — fibres somewhere in the frame (never on the G2-G7 bar sets)
- `ob-smear` — a partly transmitting smear of oil or a fingerprint
- `dust` — dust somewhere in the frame (never on the G2-G7 bar sets)
- `blurred` — a wide PSF (realistic: sigma 2.5 px or more; microscopy: Airy radius 4 px or more)
- `spherical` — spherical aberration of 0.75 waves or more (W040)
- `illumination-gradient` — a brightness slope of 17 % or more across the frame
- `clipped` — floor + signal is past full scale, so the bright bars saturate and flatten
- `coma` — coma of a quarter wave or more (W131): H and V blur unequally
- `off-axis` — rotated more than 5 degrees from a multiple of 90
- `distorted` — radial distortion of 1 % or more at the corner
- `8-bit` — 8 bits per pixel: the coarsest quantisation of the three
- `vignetted` — 25 % or more light lost at the corner (realistic: vignetting; microscopy: cos^4)
- `low-snr` — signal below 80 times the read noise
- `defocus` — defocus of a quarter wave or more (W020)
- `jpeg-hard` — JPEG quality 80 or below, where the artefacts reach the bar contrast
- `field-curvature` — field curvature of 0.6 waves or more (W220): sharp centre, soft edge
- `ob-fibre` — a fibre lying across the slide, over several elements at once
- `astigmatism` — astigmatism of half a wave or more (W222): one axis resolves further
- `cats-eye` — a mechanical stop cuts half a pupil radius or more off axis (cat's eye): the PSF turns asymmetric
- `fine-limit` — the truth limit's lines are under 2.0 px: the answer sits where sampling starts to bite
- `ob-speck` — an opaque speck sitting on one bar set
- `hot-pixels` — stuck bright pixels
- `aliased-limit` — under 1.4 px: at or past the Nyquist limit of the sensor, where bars can alias
- `ob-bubble` — a bubble in the mountant: a bright centre inside a dark rim
- `jpeg` — saved as JPEG, so the bars carry block and ringing artefacts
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

**YOLO (OmniTargetReader)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 297 | ro_0002.jpg (G7E6→crash), ro_0003.png (G5E6→crash), ro_0004.jpg (G5E1→crash), ro_0005.png (G3E1→crash) |
| crash: no output (exit 3221226091) | 60 | ro_0191.png (G7E6→crash), ro_0192.png (G6E3→crash), ro_0193.png (G5E6→crash), ro_0194.png (G7E2→crash) |
| off by another whole group or more | 27 | ro_0000.png (G6E5→G4E3), ro_0001.png (G6E4→G5E1), ro_0022.jpg (G6E4→G5E1), ro_0036.png (G6E1→G3E4) |
| other small error (2–5 elements, or +1) | 7 | ro_0078.png (G4E3→G3E6), ro_0102.png (G6E4→G6E6), ro_0108.png (G5E1→G4E4), ro_0115.jpg (G6E3→G5E5) |
| off by 2 groups (the self-similar nesting) | 3 | ro_0006.png (G7E6→G5E6), ro_0254.png (G6E2→G4E2), ro_0268.png (G6E6→G5E1) |
| one element coarser | 3 | ro_0009.png (G6E2→G6E1), ro_0118.png (G5E3→G5E2), ro_0160.png (G3E2→G3E1) |
| crash: no output (exit 1073807364) | 1 | ro_0190.png (G5E3→crash) |

**SIFT (auto warp)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 150 | ro_0000.png (G6E5→crash), ro_0001.png (G6E4→crash), ro_0006.png (G7E6→crash), ro_0008.png (G7E1→crash) |
| crash: ValueError: not enough values to unpack (expected 4, got 0) | 150 | ro_0002.jpg (G7E6→crash), ro_0005.png (G3E1→crash), ro_0007.png (G7E4→crash), ro_0012.png (G7E5→crash) |
| crash: no output (exit 3221226091) | 60 | ro_0191.png (G7E6→crash), ro_0192.png (G6E3→crash), ro_0193.png (G5E6→crash), ro_0194.png (G7E2→crash) |
| off by another whole group or more | 25 | ro_0003.png (G5E6→G3E3), ro_0004.jpg (G5E1→G2E3), ro_0010.png (G7E1→G5E3), ro_0019.png (G7E2→G6E2) |
| crash: UnboundLocalError: cannot access local variable 'center_x' where it is not a | 6 | ro_0118.png (G5E3→crash), ro_0120.png (G4E6→crash), ro_0160.png (G3E2→crash), ro_0321.jpg (G6E1→crash) |
| other small error (2–5 elements, or +1) | 3 | ro_0046.png (G6E2→G5E3), ro_0152.jpg (G5E4→G6E3), ro_0373.png (G7E1→G6E3) |
| off by 2 groups (the self-similar nesting) | 2 | ro_0036.png (G6E1→G4E2), ro_0157.png (G5E3→G3E2) |
| crash: Auto Config:  ('classic with sift', False, 0) | 1 | ro_0187.png (G6E6→crash) |
| crash: Speed: 107.0ms preprocess, 9680.9ms inference, 285.3ms postprocess per image | 1 | ro_0188.png (G7E2→crash) |
| crash: Speed: 77.5ms preprocess, 9607.0ms inference, 279.6ms postprocess per image  | 1 | ro_0189.png (G7E4→crash) |
| crash: no output (exit 1073807364) | 1 | ro_0190.png (G5E3→crash) |

**SIFT (forced)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 160 | ro_0000.png (G6E5→crash), ro_0004.jpg (G5E1→crash), ro_0006.png (G7E6→crash), ro_0008.png (G7E1→crash) |
| crash: ValueError: not enough values to unpack (expected 4, got 0) | 150 | ro_0002.jpg (G7E6→crash), ro_0005.png (G3E1→crash), ro_0007.png (G7E4→crash), ro_0012.png (G7E5→crash) |
| crash: no output (exit 3221226091) | 61 | ro_0190.png (G5E3→crash), ro_0191.png (G7E6→crash), ro_0192.png (G6E3→crash), ro_0193.png (G5E6→crash) |
| off by another whole group or more | 16 | ro_0001.png (G6E4→G2E4), ro_0003.png (G5E6→G2E4), ro_0022.jpg (G6E4→G5E2), ro_0033.jpg (G6E6→G2E2) |
| crash: UnboundLocalError: cannot access local variable 'center_x' where it is not a | 6 | ro_0118.png (G5E3→crash), ro_0120.png (G4E6→crash), ro_0160.png (G3E2→crash), ro_0321.jpg (G6E1→crash) |
| other small error (2–5 elements, or +1) | 3 | ro_0036.png (G6E1→G5E2), ro_0128.png (G6E5→G6E6), ro_0159.jpg (G7E3→G7E1) |
| off by 2 groups (the self-similar nesting) | 2 | ro_0046.png (G6E2→G4E3), ro_0152.jpg (G5E4→G7E3) |
| crash: Retrying image: C:\Users\danii\Desktop\personal-projects\OptiSuite\USAF_synt | 1 | ro_0188.png (G7E2→crash) |
| crash: Speed: 123.9ms preprocess, 10506.8ms inference, 107.3ms postprocess per imag | 1 | ro_0189.png (G7E4→crash) |

