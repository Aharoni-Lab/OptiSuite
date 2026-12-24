# Obstructed USAF benchmark (something on the bars)

400 twins of the microscopy set, re-rendered by `obstruct.py` with one speck, fiber, smear, bubble or edge sitting on a bar set, painted into the object before the blur so the optics smear it as they smear the bars. A bar set with more than a quarter of its sampled region blocked counts as unmeasurable, so the truth limit here is the finest element the reader could still honestly measure, which is often coarser than the clear twin's. A twin shares its optics, framing and camera with its source image but draws its own noise, so the two are not pixel-paired. Every model runs with no hints, as a deployed tool gets none. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 400 | 289 (72 %) | 330 (82 %) | 21 (5 %) | 20 | 1.05 | -0.18 |
| Matched filter | 400 | 199 (50 %) | 276 (69 %) | 53 (13 %) | 34 | 2.17 | -0.14 |
| YOLO (OmniTargetReader) | 400 | 2 (0 %) | 6 (2 %) | 30 (8 %) | 358 | 11.83 | -10.26 |
| SIFT (auto warp) | 400 | 0 (0 %) | 0 (0 %) | 27 (7 %) | 370 | 12.40 | -12.07 |
| SIFT (forced) | 400 | 0 (0 %) | 1 (0 %) | 18 (4 %) | 379 | 16.48 | -15.33 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 342 | 246 (72 %) | 282 (82 %) | 17 (5 %) | 17 | 1.03 | -0.04 |
| Matched filter | 342 | 176 (51 %) | 241 (70 %) | 42 (12 %) | 24 | 2.03 | -0.20 |
| YOLO (OmniTargetReader) | 342 | 2 (1 %) | 6 (2 %) | 24 (7 %) | 307 | 10.03 | -8.14 |
| SIFT (auto warp) | 342 | 0 (0 %) | 0 (0 %) | 25 (7 %) | 314 | 12.71 | -12.36 |
| SIFT (forced) | 342 | 0 (0 %) | 1 (0 %) | 15 (4 %) | 324 | 16.61 | -15.28 |

### Two models at a time (within 1 element counts as right)

Where both answered. The last column is how often the two give the same answer, and how much of that agreement is exactly right — an agreement that is usually right is worth trusting in the field, where there is no truth to check against.

| Models | Images | Both right | Only the first | Only the second | Both wrong | Same answer |
|---|---|---|---|---|---|---|
| Registration vs Matched filter | 400 | 255 (64 %) | 75 | 21 | 49 (12 %) | 209 (52 %), of which exact 173 (83 %) |
| Registration vs YOLO (OmniTargetReader) | 400 | 6 (2 %) | 324 | 0 | 70 (18 %) | 2 (0 %), of which exact 2 (100 %) |
| Registration vs SIFT (auto warp) | 400 | 0 (0 %) | 330 | 0 | 70 (18 %) | 0 (0 %), of which exact 0 (–) |
| Registration vs SIFT (forced) | 400 | 1 (0 %) | 329 | 0 | 70 (18 %) | 0 (0 %), of which exact 0 (–) |
| Matched filter vs YOLO (OmniTargetReader) | 400 | 3 (1 %) | 273 | 3 | 121 (30 %) | 2 (0 %), of which exact 2 (100 %) |
| Matched filter vs SIFT (auto warp) | 400 | 0 (0 %) | 276 | 0 | 124 (31 %) | 0 (0 %), of which exact 0 (–) |
| Matched filter vs SIFT (forced) | 400 | 1 (0 %) | 275 | 0 | 124 (31 %) | 1 (0 %), of which exact 0 (0 %) |
| YOLO (OmniTargetReader) vs SIFT (auto warp) | 400 | 0 (0 %) | 6 | 0 | 394 (98 %) | 0 (0 %), of which exact 0 (–) |
| YOLO (OmniTargetReader) vs SIFT (forced) | 400 | 0 (0 %) | 6 | 1 | 393 (98 %) | 0 (0 %), of which exact 0 (–) |
| SIFT (auto warp) vs SIFT (forced) | 400 | 0 (0 %) | 0 | 1 | 399 (100 %) | 0 (0 %), of which exact 0 (–) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 14298 | -0.98 % | 0.36 % | 4.27 % | 4.42 % | 1.10 % | 28 s |
| Matched filter | 12088 | -0.71 % | 0.45 % | 3.39 % | 3.78 % | 0.68 % | 60 s |

Times are wall time per read with several reads running at once, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 1.5–4 px | 164 | 71 % / 82 % / 4 % | 52 % / 69 % / 12 % | 1 % / 1 % / 7 % | 0 % / 0 % / 10 % | 0 % / 1 % / 5 % |
| < 1.5 px | 91 | 69 % / 87 % / 8 % | 49 % / 73 % / 14 % | 1 % / 2 % / 8 % | 0 % / 0 % / 5 % | 0 % / 0 % / 7 % |
| ≥ 4 px | 145 | 75 % / 81 % / 6 % | 47 % / 67 % / 14 % | 0 % / 1 % / 8 % | 0 % / 0 % / 4 % | 0 % / 0 % / 3 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 2–4 px | 109 | 79 % / 90 % / 3 % | 58 % / 81 % / 13 % | 1 % / 2 % / 7 % | 0 % / 0 % / 8 % | 0 % / 0 % / 6 % |
| < 2 px | 49 | 67 % / 94 % / 4 % | 57 % / 86 % / 4 % | 2 % / 4 % / 10 % | 0 % / 0 % / 10 % | 0 % / 2 % / 10 % |
| no limit left | 5 | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| ≥ 4 px | 237 | 72 % / 78 % / 7 % | 46 % / 62 % / 16 % | 0 % / 1 % / 7 % | 0 % / 0 % / 5 % | 0 % / 0 % / 3 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| astigmatism | 56 | 75 % / 89 % / 7 % | 52 % / 79 % / 14 % | 2 % / 2 % / 5 % | 0 % / 0 % / 12 % | 0 % / 2 % / 7 % |
| coma | 37 | 70 % / 84 % / 8 % | 49 % / 68 % / 22 % | 0 % / 5 % / 16 % | 0 % / 0 % / 8 % | 0 % / 0 % / 3 % |
| defocus | 5 | 60 % / 80 % / 0 % | 20 % / 40 % / 20 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| field curvature | 141 | 74 % / 85 % / 6 % | 52 % / 70 % / 12 % | 1 % / 1 % / 7 % | 0 % / 0 % / 7 % | 0 % / 0 % / 6 % |
| none ≥ ¼ wave | 18 | 83 % / 83 % / 6 % | 61 % / 100 % / 0 % | 0 % / 0 % / 6 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| spherical | 143 | 69 % / 77 % / 3 % | 47 % / 62 % / 13 % | 0 % / 1 % / 7 % | 0 % / 0 % / 5 % | 0 % / 0 % / 3 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 236 | 72 % / 80 % / 6 % | 47 % / 66 % / 15 % | 0 % / 2 % / 9 % | 0 % / 0 % / 5 % | 0 % / 0 % / 4 % |
| ½–1 | 92 | 73 % / 86 % / 4 % | 54 % / 75 % / 12 % | 1 % / 1 % / 4 % | 0 % / 0 % / 10 % | 0 % / 0 % / 5 % |
| ≥ 1 | 72 | 74 % / 86 % / 4 % | 51 % / 71 % / 10 % | 1 % / 1 % / 6 % | 0 % / 0 % / 8 % | 0 % / 0 % / 4 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 310 | 71 % / 81 % / 6 % | 48 % / 67 % / 14 % | 0 % / 1 % / 8 % | 0 % / 0 % / 6 % | 0 % / 0 % / 4 % |
| ≥ ½ | 90 | 78 % / 89 % / 2 % | 56 % / 74 % / 11 % | 1 % / 2 % / 7 % | 0 % / 0 % / 10 % | 0 % / 1 % / 6 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 335 | 72 % / 81 % / 6 % | 50 % / 70 % / 13 % | 1 % / 1 % / 8 % | 0 % / 0 % / 7 % | 0 % / 0 % / 4 % |
| ≥ ½ | 65 | 72 % / 88 % / 2 % | 48 % / 66 % / 12 % | 0 % / 3 % / 6 % | 0 % / 0 % / 6 % | 0 % / 0 % / 5 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 212 | 75 % / 85 % / 8 % | 51 % / 74 % / 14 % | 1 % / 1 % / 8 % | 0 % / 0 % / 6 % | 0 % / 0 % / 7 % |
| ≥ ½ | 188 | 70 % / 79 % / 3 % | 48 % / 64 % / 12 % | 0 % / 2 % / 6 % | 0 % / 0 % / 7 % | 0 % / 0 % / 2 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 117 | 70 % / 81 % / 3 % | 44 % / 69 % / 9 % | 1 % / 2 % / 8 % | 0 % / 0 % / 4 % | 0 % / 0 % / 3 % |
| yes | 283 | 73 % / 83 % / 6 % | 52 % / 69 % / 15 % | 0 % / 1 % / 7 % | 0 % / 0 % / 8 % | 0 % / 0 % / 5 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| one color | 173 | 69 % / 80 % / 5 % | 43 % / 64 % / 17 % | 1 % / 2 % / 7 % | 0 % / 0 % / 8 % | 0 % / 1 % / 5 % |
| white | 227 | 74 % / 84 % / 5 % | 55 % / 73 % / 10 % | 0 % / 1 % / 8 % | 0 % / 0 % / 6 % | 0 % / 0 % / 4 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| oblique | 148 | 74 % / 85 % / 3 % | 49 % / 70 % / 16 % | 0 % / 1 % / 9 % | 0 % / 0 % / 5 % | 0 % / 0 % / 4 % |
| within 10° of square | 252 | 71 % / 81 % / 6 % | 50 % / 68 % / 12 % | 1 % / 2 % / 7 % | 0 % / 0 % / 8 % | 0 % / 0 % / 5 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 215 | 73 % / 80 % / 6 % | 54 % / 70 % / 14 % | 0 % / 2 % / 7 % | 0 % / 0 % / 6 % | 0 % / 0 % / 3 % |
| yes | 185 | 72 % / 85 % / 5 % | 45 % / 68 % / 12 % | 1 % / 1 % / 8 % | 0 % / 0 % / 8 % | 0 % / 0 % / 6 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| bright-bars | 205 | 74 % / 83 % / 4 % | 40 % / 67 % / 14 % | 1 % / 3 % / 15 % | 0 % / 0 % / 13 % | 0 % / 0 % / 9 % |
| dark-bars | 195 | 70 % / 82 % / 7 % | 60 % / 71 % / 13 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12-bit PNG | 66 | 73 % / 79 % / 11 % | 56 % / 76 % / 9 % | 0 % / 0 % / 0 % | 0 % / 0 % / 8 % | 0 % / 2 % / 3 % |
| 16-bit PNG | 68 | 81 % / 87 % / 4 % | 44 % / 68 % / 12 % | 0 % / 0 % / 7 % | 0 % / 0 % / 9 % | 0 % / 0 % / 4 % |
| 8-bit PNG | 195 | 68 % / 82 % / 5 % | 46 % / 67 % / 16 % | 1 % / 2 % / 9 % | 0 % / 0 % / 5 % | 0 % / 0 % / 5 % |
| JPEG | 71 | 75 % / 85 % / 3 % | 59 % / 70 % / 11 % | 1 % / 3 % / 10 % | 0 % / 0 % / 10 % | 0 % / 0 % / 6 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12–23 | 133 | 72 % / 78 % / 6 % | 51 % / 68 % / 17 % | 0 % / 0 % / 8 % | 0 % / 0 % / 7 % | 0 % / 0 % / 5 % |
| < 12 | 43 | 53 % / 63 % / 19 % | 28 % / 42 % / 16 % | 0 % / 0 % / 5 % | 0 % / 0 % / 0 % | 0 % / 0 % / 2 % |
| ≥ 24 | 224 | 76 % / 89 % / 2 % | 53 % / 75 % / 11 % | 1 % / 3 % / 8 % | 0 % / 0 % / 8 % | 0 % / 0 % / 4 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 58 | 74 % / 83 % / 7 % | 40 % / 60 % / 19 % | 0 % / 0 % / 10 % | 0 % / 0 % / 3 % | 0 % / 0 % / 5 % |
| yes | 342 | 72 % / 82 % / 5 % | 51 % / 70 % / 12 % | 1 % / 2 % / 7 % | 0 % / 0 % / 7 % | 0 % / 0 % / 4 % |

## Which faults cost the most

Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says what the capture was, not what a reader thought of it. Each cell is the share read exactly right **with** the fault / **without** it / the difference in percentage points. A negative difference is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag needs 8 images on both sides to appear, and the faults overlap, so a drop is the cost of that condition and whatever travels with it, not of that condition alone.

| Fault | Images | Registration: with / without / Δpt | Matched filter: with / without / Δpt | YOLO (OmniTargetReader): with / without / Δpt | SIFT (auto warp): with / without / Δpt | SIFT (forced): with / without / Δpt |
|---|---|---|---|---|---|---|
| `random-framing` | 35 | 51% / 74% / -23 | 26% / 52% / -26 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-edge` | 68 | 53% / 76% / -23 | 29% / 54% / -25 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `many-sets-lost` | 63 | 54% / 76% / -22 | 29% / 54% / -25 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `obstructed-limit` | 180 | 69% / 75% / -5 | 36% / 61% / -26 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `limit-hidden` | 188 | 69% / 75% / -6 | 37% / 61% / -25 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `few-elements` | 56 | 64% / 74% / -9 | 34% / 52% / -18 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `fibres` | 94 | 65% / 75% / -10 | 45% / 51% / -7 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `limit-unbounded` | 58 | 74% / 72% / +2 | 40% / 51% / -12 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `mirrored` | 185 | 72% / 73% / -1 | 45% / 54% / -9 | 1% / 0% / +0 | 0% / 0% / +0 | 0% / 0% / +0 |
| `dust` | 245 | 71% / 74% / -2 | 47% / 54% / -7 | 0% / 1% / -0 | 0% / 0% / +0 | 0% / 0% / +0 |
| `jpeg-hard` | 20 | 70% / 72% / -2 | 45% / 50% / -5 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `spherical` | 123 | 70% / 73% / -3 | 48% / 51% / -3 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `8-bit` | 266 | 70% / 77% / -7 | 50% / 50% / -0 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `clipped` | 118 | 71% / 73% / -2 | 46% / 51% / -6 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `low-snr` | 55 | 67% / 73% / -6 | 53% / 49% / +3 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `coma` | 133 | 71% / 73% / -2 | 50% / 49% / +1 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `illumination-gradient` | 108 | 69% / 73% / -4 | 52% / 49% / +3 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-smear` | 83 | 73% / 72% / +2 | 48% / 50% / -2 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `blurred` | 145 | 75% / 71% / +5 | 47% / 51% / -4 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `off-axis` | 207 | 75% / 69% / +6 | 48% / 52% / -4 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `distorted` | 140 | 76% / 70% / +5 | 48% / 51% / -3 | 1% / 0% / +0 | 0% / 0% / +0 | 0% / 0% / +0 |
| `defocus` | 93 | 75% / 71% / +4 | 48% / 50% / -2 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `aliased-limit` | 23 | 65% / 73% / -7 | 61% / 49% / +12 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `field-curvature` | 129 | 73% / 72% / +1 | 51% / 49% / +2 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `fine-limit` | 49 | 67% / 73% / -6 | 57% / 49% / +8 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `vignetted` | 108 | 79% / 70% / +9 | 47% / 51% / -3 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-fibre` | 86 | 74% / 72% / +3 | 53% / 49% / +5 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-bubble` | 83 | 71% / 73% / -1 | 60% / 47% / +13 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `cats-eye` | 124 | 78% / 70% / +9 | 52% / 49% / +4 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `hot-pixels` | 121 | 77% / 70% / +7 | 54% / 48% / +6 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |
| `obstructed-coarser` | 125 | 72% / 72% / -0 | 60% / 45% / +15 | 1% / 0% / +0 | 0% / 0% / +0 | 0% / 0% / +0 |
| `dark-bars` | 195 | 70% / 74% / -4 | 60% / 40% / +20 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `astigmatism` | 90 | 78% / 71% / +7 | 56% / 48% / +7 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `jpeg` | 71 | 75% / 72% / +3 | 59% / 48% / +11 | 1% / 0% / +1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `ob-speck` | 80 | 86% / 69% / +18 | 54% / 49% / +5 | 2% / 0% / +2 | 0% / 0% / +0 | 0% / 0% / +0 |

Worst for each: Registration loses most to `ob-edge` (-23 pt); Matched filter loses most to `random-framing` (-26 pt); YOLO (OmniTargetReader) loses most to `off-axis` (-1 pt); SIFT (auto warp) loses most to `8-bit` (+0 pt); SIFT (forced) loses most to `8-bit` (+0 pt).

What each tag means:

- `random-framing` — the frame was placed at random rather than around the limit element
- `ob-edge` — the edge of a mount or field stop cutting in from one side
- `many-sets-lost` — five or more bar sets are covered past the threshold, so stepping over one is not enough
- `obstructed-limit` — the clear limit element's own bar set is covered past the threshold, so the truth moves coarser
- `limit-hidden` — the obstruction moved the truth: the finest measurable passing element is coarser than the clear limit
- `few-elements` — 12 or fewer elements in frame: little context to fix the group numbering from
- `fibres` — fibres somewhere in the frame (never on the G2-G7 bar sets)
- `limit-unbounded` — the finest element in frame still passes, so the true limit is only a lower bound
- `mirrored` — the image is mirrored, so the group numbering runs the other way
- `dust` — dust somewhere in the frame (never on the G2-G7 bar sets)
- `jpeg-hard` — JPEG quality 80 or below, where the artefacts reach the bar contrast
- `spherical` — spherical aberration of 0.75 waves or more (W040)
- `8-bit` — 8 bits per pixel: the coarsest quantisation of the three
- `clipped` — floor + signal is past full scale, so the bright bars saturate and flatten
- `low-snr` — signal below 80 times the read noise
- `coma` — coma of a quarter wave or more (W131): H and V blur unequally
- `illumination-gradient` — a brightness slope of 17 % or more across the frame
- `ob-smear` — a partly transmitting smear of oil or a fingerprint
- `blurred` — a wide PSF (realistic: sigma 2.5 px or more; microscopy: Airy radius 4 px or more)
- `off-axis` — rotated more than 5 degrees from a multiple of 90
- `distorted` — radial distortion of 1 % or more at the corner
- `defocus` — defocus of a quarter wave or more (W020)
- `aliased-limit` — under 1.4 px: at or past the Nyquist limit of the sensor, where bars can alias
- `field-curvature` — field curvature of 0.6 waves or more (W220): sharp centre, soft edge
- `fine-limit` — the truth limit's lines are under 2.0 px: the answer sits where sampling starts to bite
- `vignetted` — 25 % or more light lost at the corner (realistic: vignetting; microscopy: cos^4)
- `ob-fibre` — a fibre lying across the slide, over several elements at once
- `ob-bubble` — a bubble in the mountant: a bright centre inside a dark rim
- `cats-eye` — a mechanical stop cuts half a pupil radius or more off axis (cat's eye): the PSF turns asymmetric
- `hot-pixels` — stuck bright pixels
- `obstructed-coarser` — a coarser element is covered but the limit survives: the reader has to step over it
- `dark-bars` — the bars are dark on a bright field, so the contrast is signed the other way
- `astigmatism` — astigmatism of half a wave or more (W222): one axis resolves further
- `jpeg` — saved as JPEG, so the bars carry block and ringing artefacts
- `ob-speck` — an opaque speck sitting on one bar set

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 50 | ro_0000.png (G6E5→G7E1), ro_0009.png (G6E2→G6E3), ro_0010.png (G7E1→G7E2), ro_0022.jpg (G6E4→G6E5) |
| one element coarser | 20 | ro_0012.png (G7E5→G7E4), ro_0018.jpg (G4E3→G4E2), ro_0035.jpg (G6E5→G6E4), ro_0048.png (G7E4→G7E3) |
| off by another whole group or more | 13 | ro_0014.png (G5E6→G4E3), ro_0039.png (G7E1→G5E3), ro_0059.png (G6E2→G4E4), ro_0060.png (G4E4→G6E2) |
| no answer: not located | 9 | ro_0013.png (G7E2→none), ro_0057.png (none→none), ro_0133.png (G7E1→none), ro_0199.png (G4E4→none) |
| off by 2 groups (the self-similar nesting) | 8 | ro_0038.png (G6E6→G4E6), ro_0125.png (G4E6→G2E6), ro_0169.png (G5E1→G7E2), ro_0256.jpg (G4E1→G5E6) |
| no answer: no element of the template lands inside the image | 6 | ro_0092.png (G4E5→none), ro_0177.png (G6E2→none), ro_0249.png (G4E2→none), ro_0264.png (G4E2→none) |
| no answer: the coarsest element in view already fails | 5 | ro_0050.png (none→none), ro_0138.png (none→none), ro_0205.png (G6E1→none), ro_0247.png (G6E1→none) |

Its warning that another pose fits almost as well flags 13 of the 21 group-level errors, and fires on 18 of the 330 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 95 | ro_0000.png (G6E5→G7E1), ro_0001.png (G6E4→G6E5), ro_0009.png (G6E2→G5E6), ro_0010.png (G7E1→G7E2) |
| off by another whole group or more | 29 | ro_0004.jpg (G5E1→G6E3), ro_0045.png (G7E3→G6E1), ro_0098.png (G5E4→G4E4), ro_0118.png (G5E3→G2E1) |
| off by 2 groups (the self-similar nesting) | 24 | ro_0014.png (G5E6→G7E6), ro_0018.jpg (G4E3→G6E3), ro_0038.png (G6E6→G4E6), ro_0041.png (G4E5→G6E5) |
| one element coarser | 19 | ro_0012.png (G7E5→G7E4), ro_0053.png (G6E3→G6E2), ro_0064.png (G4E5→G4E4), ro_0074.png (G7E5→G7E4) |
| crash: Could not identify groups from the layout; please pass --pixel | 15 | ro_0013.png (G7E2→crash), ro_0015.png (G6E4→crash), ro_0061.jpg (G3E5→crash), ro_0065.png (G6E2→crash) |
| no answer | 10 | ro_0050.png (none→G6E5), ro_0057.png (none→G4E2), ro_0076.jpg (G7E6→none), ro_0093.jpg (G5E1→none) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 9 | ro_0011.png (G6E1→crash), ro_0049.jpg (G6E6→crash), ro_0138.png (none→crash), ro_0199.png (G4E4→crash) |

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

