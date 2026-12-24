# Synthetic microscopy USAF benchmark (aberrated optics)

500 images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, natural (cos⁴) and mechanical (cat's-eye) vignetting, white or one-color light, plus the camera, framing, noise, dust, distortion and JPEG of the first set. Every model runs with no hints, as a deployed tool gets none. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 410 (82 %) | 462 (92 %) | 14 (3 %) | 9 | 0.53 | -0.10 |
| Matched filter | 500 | 335 (67 %) | 401 (80 %) | 46 (9 %) | 29 | 1.45 | -0.19 |
| YOLO (OmniTargetReader) | 500 | 1 (0 %) | 8 (2 %) | 50 (10 %) | 431 | 11.81 | -10.48 |
| SIFT (auto warp) | 500 | 1 (0 %) | 2 (0 %) | 40 (8 %) | 456 | 12.57 | -12.25 |
| SIFT (forced) | 500 | 2 (0 %) | 2 (0 %) | 18 (4 %) | 475 | 12.04 | -11.88 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 426 | 349 (82 %) | 398 (93 %) | 8 (2 %) | 8 | 0.42 | +0.03 |
| Matched filter | 426 | 289 (68 %) | 350 (82 %) | 32 (8 %) | 22 | 1.23 | -0.15 |
| YOLO (OmniTargetReader) | 426 | 1 (0 %) | 8 (2 %) | 42 (10 %) | 365 | 11.10 | -9.59 |
| SIFT (auto warp) | 426 | 1 (0 %) | 2 (0 %) | 39 (9 %) | 383 | 12.67 | -12.35 |
| SIFT (forced) | 426 | 2 (0 %) | 2 (0 %) | 15 (4 %) | 404 | 11.95 | -11.77 |

### Two models at a time (within 1 element counts as right)

Where both answered. The last column is how often the two give the same answer, and how much of that agreement is exactly right — an agreement that is usually right is worth trusting in the field, where there is no truth to check against.

| Models | Images | Both right | Only the first | Only the second | Both wrong | Same answer |
|---|---|---|---|---|---|---|
| Registration vs Matched filter | 500 | 387 (77 %) | 75 | 14 | 24 (5 %) | 360 (72 %), of which exact 313 (87 %) |
| Registration vs YOLO (OmniTargetReader) | 500 | 8 (2 %) | 454 | 0 | 38 (8 %) | 1 (0 %), of which exact 1 (100 %) |
| Registration vs SIFT (auto warp) | 500 | 2 (0 %) | 460 | 0 | 38 (8 %) | 1 (0 %), of which exact 1 (100 %) |
| Registration vs SIFT (forced) | 500 | 2 (0 %) | 460 | 0 | 38 (8 %) | 2 (0 %), of which exact 2 (100 %) |
| Matched filter vs YOLO (OmniTargetReader) | 500 | 6 (1 %) | 395 | 2 | 97 (19 %) | 2 (0 %), of which exact 1 (50 %) |
| Matched filter vs SIFT (auto warp) | 500 | 2 (0 %) | 399 | 0 | 99 (20 %) | 1 (0 %), of which exact 1 (100 %) |
| Matched filter vs SIFT (forced) | 500 | 2 (0 %) | 399 | 0 | 99 (20 %) | 2 (0 %), of which exact 2 (100 %) |
| YOLO (OmniTargetReader) vs SIFT (auto warp) | 500 | 0 (0 %) | 8 | 2 | 490 (98 %) | 1 (0 %), of which exact 0 (0 %) |
| YOLO (OmniTargetReader) vs SIFT (forced) | 500 | 0 (0 %) | 8 | 2 | 490 (98 %) | 1 (0 %), of which exact 0 (0 %) |
| SIFT (auto warp) vs SIFT (forced) | 500 | 0 (0 %) | 2 | 2 | 496 (99 %) | 1 (0 %), of which exact 0 (0 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 19822 | +0.19 % | 0.33 % | 1.92 % | 3.44 % | 1.16 % | 50 s |
| Matched filter | 17132 | +0.16 % | 0.44 % | 1.80 % | 2.83 % | 0.64 % | 55 s |

Times are wall time per read with several reads running at once, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 1.5–4 px | 207 | 79 % / 91 % / 4 % | 63 % / 79 % / 10 % | 0 % / 0 % / 10 % | 0 % / 0 % / 8 % | 0 % / 0 % / 2 % |
| < 1.5 px | 114 | 82 % / 93 % / 3 % | 71 % / 84 % / 6 % | 1 % / 3 % / 10 % | 0 % / 0 % / 8 % | 1 % / 1 % / 4 % |
| ≥ 4 px | 179 | 85 % / 93 % / 1 % | 69 % / 79 % / 11 % | 0 % / 2 % / 10 % | 1 % / 1 % / 8 % | 0 % / 0 % / 5 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 2–4 px | 144 | 85 % / 94 % / 2 % | 77 % / 90 % / 4 % | 0 % / 2 % / 9 % | 0 % / 0 % / 12 % | 0 % / 0 % / 6 % |
| < 2 px | 78 | 79 % / 97 % / 3 % | 72 % / 90 % / 5 % | 1 % / 3 % / 13 % | 0 % / 0 % / 10 % | 3 % / 3 % / 3 % |
| ≥ 4 px | 278 | 81 % / 90 % / 3 % | 60 % / 72 % / 13 % | 0 % / 1 % / 10 % | 0 % / 1 % / 5 % | 0 % / 0 % / 3 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| astigmatism | 71 | 83 % / 94 % / 4 % | 73 % / 90 % / 10 % | 0 % / 0 % / 8 % | 0 % / 0 % / 14 % | 0 % / 0 % / 4 % |
| coma | 49 | 88 % / 96 % / 0 % | 67 % / 76 % / 14 % | 0 % / 4 % / 18 % | 2 % / 2 % / 10 % | 2 % / 2 % / 4 % |
| defocus | 7 | 100 % / 100 % / 0 % | 86 % / 86 % / 14 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| field curvature | 183 | 82 % / 91 % / 4 % | 71 % / 81 % / 7 % | 1 % / 1 % / 11 % | 0 % / 0 % / 8 % | 1 % / 1 % / 4 % |
| none ≥ ¼ wave | 21 | 90 % / 95 % / 5 % | 86 % / 90 % / 0 % | 0 % / 0 % / 5 % | 0 % / 0 % / 5 % | 0 % / 0 % / 5 % |
| spherical | 169 | 78 % / 91 % / 2 % | 57 % / 75 % / 11 % | 0 % / 2 % / 8 % | 0 % / 1 % / 6 % | 0 % / 0 % / 2 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 290 | 84 % / 92 % / 3 % | 67 % / 79 % / 11 % | 0 % / 2 % / 10 % | 0 % / 1 % / 8 % | 0 % / 0 % / 4 % |
| ½–1 | 113 | 76 % / 93 % / 4 % | 66 % / 83 % / 8 % | 0 % / 1 % / 11 % | 0 % / 0 % / 7 % | 0 % / 0 % / 3 % |
| ≥ 1 | 97 | 81 % / 93 % / 1 % | 67 % / 79 % / 6 % | 1 % / 2 % / 9 % | 0 % / 0 % / 9 % | 1 % / 1 % / 4 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 385 | 83 % / 92 % / 2 % | 67 % / 79 % / 10 % | 0 % / 1 % / 11 % | 0 % / 1 % / 8 % | 1 % / 1 % / 4 % |
| ≥ ½ | 115 | 80 % / 92 % / 4 % | 67 % / 85 % / 8 % | 0 % / 3 % / 8 % | 0 % / 0 % / 8 % | 0 % / 0 % / 3 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 414 | 82 % / 92 % / 3 % | 67 % / 81 % / 9 % | 0 % / 1 % / 10 % | 0 % / 0 % / 8 % | 0 % / 0 % / 4 % |
| ≥ ½ | 86 | 83 % / 94 % / 1 % | 65 % / 78 % / 9 % | 0 % / 2 % / 12 % | 0 % / 0 % / 7 % | 1 % / 1 % / 2 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < ½ | 272 | 86 % / 94 % / 3 % | 76 % / 86 % / 8 % | 0 % / 1 % / 12 % | 0 % / 0 % / 8 % | 0 % / 0 % / 4 % |
| ≥ ½ | 228 | 78 % / 91 % / 2 % | 56 % / 73 % / 11 % | 0 % / 2 % / 7 % | 0 % / 0 % / 8 % | 0 % / 0 % / 3 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 143 | 77 % / 92 % / 3 % | 64 % / 82 % / 6 % | 1 % / 2 % / 13 % | 0 % / 1 % / 6 % | 0 % / 0 % / 3 % |
| yes | 357 | 84 % / 92 % / 3 % | 68 % / 80 % / 10 % | 0 % / 1 % / 9 % | 0 % / 0 % / 9 % | 1 % / 1 % / 4 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| one color | 222 | 80 % / 90 % / 5 % | 64 % / 78 % / 13 % | 0 % / 2 % / 10 % | 0 % / 0 % / 7 % | 0 % / 0 % / 4 % |
| white | 278 | 83 % / 94 % / 1 % | 69 % / 82 % / 6 % | 0 % / 1 % / 10 % | 0 % / 1 % / 9 % | 0 % / 0 % / 3 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| oblique | 182 | 86 % / 94 % / 2 % | 66 % / 78 % / 12 % | 0 % / 1 % / 10 % | 1 % / 1 % / 5 % | 0 % / 0 % / 5 % |
| within 10° of square | 318 | 80 % / 92 % / 3 % | 68 % / 81 % / 8 % | 0 % / 2 % / 10 % | 0 % / 0 % / 10 % | 1 % / 1 % / 3 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 270 | 81 % / 92 % / 3 % | 67 % / 80 % / 10 % | 0 % / 2 % / 10 % | 0 % / 0 % / 6 % | 0 % / 0 % / 4 % |
| yes | 230 | 83 % / 93 % / 3 % | 67 % / 80 % / 9 % | 0 % / 1 % / 10 % | 0 % / 0 % / 10 % | 0 % / 0 % / 3 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| bright-bars | 257 | 79 % / 91 % / 2 % | 64 % / 79 % / 8 % | 0 % / 3 % / 19 % | 0 % / 1 % / 16 % | 1 % / 1 % / 7 % |
| dark-bars | 243 | 86 % / 94 % / 3 % | 70 % / 81 % / 10 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12-bit PNG | 85 | 79 % / 87 % / 9 % | 74 % / 84 % / 11 % | 0 % / 0 % / 0 % | 0 % / 1 % / 6 % | 0 % / 0 % / 1 % |
| 16-bit PNG | 95 | 82 % / 94 % / 2 % | 64 % / 79 % / 11 % | 0 % / 0 % / 13 % | 0 % / 0 % / 6 % | 0 % / 0 % / 3 % |
| 8-bit PNG | 235 | 83 % / 93 % / 1 % | 66 % / 80 % / 9 % | 0 % / 2 % / 11 % | 0 % / 0 % / 8 % | 0 % / 0 % / 5 % |
| JPEG | 85 | 82 % / 95 % / 1 % | 65 % / 79 % / 7 % | 0 % / 4 % / 13 % | 0 % / 0 % / 12 % | 1 % / 1 % / 2 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12–23 | 180 | 83 % / 93 % / 1 % | 66 % / 83 % / 10 % | 0 % / 0 % / 9 % | 0 % / 1 % / 7 % | 1 % / 1 % / 2 % |
| < 12 | 55 | 71 % / 76 % / 16 % | 53 % / 58 % / 18 % | 0 % / 0 % / 4 % | 2 % / 2 % / 0 % | 0 % / 0 % / 4 % |
| ≥ 24 | 265 | 84 % / 95 % / 1 % | 71 % / 83 % / 7 % | 0 % / 3 % / 12 % | 0 % / 0 % / 11 % | 0 % / 0 % / 5 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 74 | 82 % / 86 % / 8 % | 62 % / 69 % / 19 % | 0 % / 0 % / 11 % | 0 % / 0 % / 1 % | 0 % / 0 % / 4 % |
| yes | 426 | 82 % / 93 % / 2 % | 68 % / 82 % / 8 % | 0 % / 2 % / 10 % | 0 % / 0 % / 9 % | 0 % / 0 % / 4 % |

## Which faults cost the most

Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says what the capture was, not what a reader thought of it. Each cell is the share read exactly right **with** the fault / **without** it / the difference in percentage points. A negative difference is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag needs 8 images on both sides to appear, and the faults overlap, so a drop is the cost of that condition and whatever travels with it, not of that condition alone.

| Fault | Images | Registration: with / without / Δpt | Matched filter: with / without / Δpt | YOLO (OmniTargetReader): with / without / Δpt | SIFT (auto warp): with / without / Δpt | SIFT (forced): with / without / Δpt |
|---|---|---|---|---|---|---|
| `random-framing` | 42 | 76% / 83% / -6 | 43% / 69% / -26 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 0% / -0 |
| `spherical` | 149 | 78% / 84% / -6 | 59% / 70% / -11 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 1% / -1 |
| `few-elements` | 73 | 74% / 83% / -9 | 58% / 69% / -11 | 0% / 0% / -0 | 1% / 0% / +1 | 1% / 0% / +1 |
| `fibres` | 121 | 74% / 84% / -10 | 62% / 69% / -7 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 1% / -1 |
| `field-curvature` | 170 | 78% / 84% / -7 | 64% / 69% / -5 | 1% / 0% / +1 | 0% / 0% / -0 | 1% / 0% / +0 |
| `jpeg-hard` | 24 | 83% / 82% / +1 | 54% / 68% / -13 | 0% / 0% / -0 | 0% / 0% / -0 | 4% / 0% / +4 |
| `hot-pixels` | 142 | 82% / 82% / -0 | 63% / 69% / -6 | 1% / 0% / +1 | 0% / 0% / -0 | 0% / 1% / -1 |
| `limit-unbounded` | 74 | 82% / 82% / +1 | 62% / 68% / -6 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 0% / -0 |
| `low-snr` | 66 | 79% / 82% / -4 | 67% / 67% / -0 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 0% / -0 |
| `astigmatism` | 115 | 80% / 83% / -3 | 67% / 67% / -0 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 1% / -1 |
| `dust` | 305 | 82% / 82% / -0 | 66% / 69% / -3 | 0% / 1% / -1 | 0% / 0% / +0 | 1% / 0% / +1 |
| `clipped` | 159 | 80% / 83% / -3 | 67% / 67% / +0 | 1% / 0% / +1 | 0% / 0% / -0 | 1% / 0% / +0 |
| `jpeg` | 85 | 82% / 82% / +0 | 65% / 67% / -3 | 0% / 0% / -0 | 0% / 0% / -0 | 1% / 0% / +1 |
| `vignetted` | 125 | 82% / 82% / +1 | 66% / 67% / -1 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 1% / -1 |
| `illumination-gradient` | 140 | 80% / 83% / -3 | 68% / 67% / +1 | 0% / 0% / -0 | 0% / 0% / -0 | 1% / 0% / +1 |
| `coma` | 168 | 83% / 82% / +1 | 65% / 68% / -2 | 0% / 0% / -0 | 1% / 0% / +1 | 1% / 0% / +0 |
| `mirrored` | 230 | 83% / 81% / +2 | 67% / 67% / -1 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 0% / +0 |
| `8-bit` | 320 | 83% / 81% / +2 | 66% / 69% / -3 | 0% / 0% / +0 | 0% / 0% / +0 | 1% / 0% / +1 |
| `aliased-limit` | 33 | 88% / 82% / +6 | 64% / 67% / -4 | 0% / 0% / -0 | 0% / 0% / -0 | 3% / 0% / +3 |
| `off-axis` | 262 | 85% / 78% / +7 | 66% / 68% / -2 | 0% / 0% / -0 | 0% / 0% / +0 | 1% / 0% / +1 |
| `fine-limit` | 78 | 79% / 82% / -3 | 72% / 66% / +6 | 1% / 0% / +1 | 0% / 0% / -0 | 3% / 0% / +3 |
| `blurred` | 179 | 85% / 80% / +5 | 69% / 66% / +4 | 0% / 0% / -0 | 1% / 0% / +1 | 0% / 1% / -1 |
| `cats-eye` | 157 | 85% / 81% / +4 | 70% / 66% / +4 | 0% / 0% / -0 | 1% / 0% / +1 | 1% / 0% / +1 |
| `defocus` | 116 | 84% / 81% / +3 | 72% / 66% / +6 | 1% / 0% / +1 | 0% / 0% / -0 | 2% / 0% / +2 |
| `dark-bars` | 243 | 86% / 79% / +7 | 70% / 64% / +7 | 0% / 0% / -0 | 0% / 0% / -0 | 0% / 1% / -1 |

Worst for each: Registration loses most to `fibres` (-10 pt); Matched filter loses most to `random-framing` (-26 pt); YOLO (OmniTargetReader) loses most to `dust` (-1 pt); SIFT (auto warp) loses most to `dark-bars` (-0 pt); SIFT (forced) loses most to `dark-bars` (-1 pt).

What each tag means:

- `random-framing` — the frame was placed at random rather than around the limit element
- `spherical` — spherical aberration of 0.75 waves or more (W040)
- `few-elements` — 12 or fewer elements in frame: little context to fix the group numbering from
- `fibres` — fibres somewhere in the frame (never on the G2-G7 bar sets)
- `field-curvature` — field curvature of 0.6 waves or more (W220): sharp centre, soft edge
- `jpeg-hard` — JPEG quality 80 or below, where the artefacts reach the bar contrast
- `hot-pixels` — stuck bright pixels
- `limit-unbounded` — the finest element in frame still passes, so the true limit is only a lower bound
- `low-snr` — signal below 80 times the read noise
- `astigmatism` — astigmatism of half a wave or more (W222): one axis resolves further
- `dust` — dust somewhere in the frame (never on the G2-G7 bar sets)
- `clipped` — floor + signal is past full scale, so the bright bars saturate and flatten
- `jpeg` — saved as JPEG, so the bars carry block and ringing artefacts
- `vignetted` — 25 % or more light lost at the corner (realistic: vignetting; microscopy: cos^4)
- `illumination-gradient` — a brightness slope of 17 % or more across the frame
- `coma` — coma of a quarter wave or more (W131): H and V blur unequally
- `mirrored` — the image is mirrored, so the group numbering runs the other way
- `8-bit` — 8 bits per pixel: the coarsest quantisation of the three
- `aliased-limit` — under 1.4 px: at or past the Nyquist limit of the sensor, where bars can alias
- `off-axis` — rotated more than 5 degrees from a multiple of 90
- `fine-limit` — the truth limit's lines are under 2.0 px: the answer sits where sampling starts to bite
- `blurred` — a wide PSF (realistic: sigma 2.5 px or more; microscopy: Airy radius 4 px or more)
- `cats-eye` — a mechanical stop cuts half a pupil radius or more off axis (cat's eye): the PSF turns asymmetric
- `defocus` — defocus of a quarter wave or more (W020)
- `dark-bars` — the bars are dark on a bright field, so the contrast is signed the other way

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 48 | rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2), rm_0028.png (G6E2→G6E3), rm_0029.png (G5E4→G5E2) |
| one element coarser | 19 | rm_0012.png (G7E5→G7E4), rm_0053.png (G6E3→G6E2), rm_0064.png (G4E5→G4E4), rm_0100.png (G7E1→G6E6) |
| off by another whole group or more | 8 | rm_0014.png (G5E6→G4E4), rm_0039.png (G7E1→G5E3), rm_0098.png (G4E4→G5E4), rm_0189.png (G7E4→G6E1) |
| no answer: not located | 7 | rm_0109.png (G6E2→none), rm_0133.png (G7E1→none), rm_0199.png (G4E4→none), rm_0205.png (G6E2→none) |
| off by 2 groups (the self-similar nesting) | 6 | rm_0013.png (G7E2→G5E2), rm_0038.png (G6E6→G4E6), rm_0143.png (G7E4→G5E5), rm_0271.png (G7E4→G5E4) |
| no answer: the coarsest element in view already fails | 1 | rm_0065.png (G6E2→none) |
| no answer: no element of the template lands inside the image | 1 | rm_0429.png (G4E1→none) |

Its warning that another pose fits almost as well flags 8 of the 14 group-level errors, and fires on 19 of the 462 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 62 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G5E6), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| one element coarser | 28 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0053.png (G6E3→G6E2), rm_0064.png (G4E5→G4E4) |
| off by 2 groups (the self-similar nesting) | 24 | rm_0014.png (G5E6→G7E6), rm_0038.png (G6E6→G4E6), rm_0041.png (G4E5→G6E5), rm_0046.png (G6E2→G4E2) |
| off by another whole group or more | 22 | rm_0045.png (G7E3→G6E1), rm_0088.png (G3E5→G7E5), rm_0106.jpg (G5E4→G4E2), rm_0118.png (G5E3→G2E1) |
| crash: Could not identify groups from the layout; please pass --pixel | 13 | rm_0013.png (G7E2→crash), rm_0015.png (G6E4→crash), rm_0049.jpg (G6E6→crash), rm_0073.jpg (G2E1→crash) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 9 | rm_0034.jpg (G7E6→crash), rm_0255.png (G4E1→crash), rm_0276.jpg (G7E3→crash), rm_0277.png (G4E5→crash) |
| no answer | 6 | rm_0093.jpg (G4E5→none), rm_0148.png (G4E5→none), rm_0426.png (G7E1→none), rm_0440.png (G6E6→none) |
| crash: TimeoutExpired: Command '['C:\\Users\\danii\\Desktop\\personal-projects\\OptiSuite\\.venv\ | 1 | rm_0074.png (G7E5→crash) |

**YOLO (OmniTargetReader)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 431 | rm_0002.jpg (G7E6→crash), rm_0003.png (G5E6→crash), rm_0004.jpg (G7E1→crash), rm_0005.png (G3E1→crash) |
| off by another whole group or more | 43 | rm_0001.png (G6E5→G5E2), rm_0006.png (G7E6→G6E3), rm_0022.jpg (G6E4→G5E2), rm_0033.jpg (G6E6→G5E4) |
| other small error (2–5 elements, or +1) | 12 | rm_0041.png (G4E5→G5E1), rm_0102.png (G6E4→G6E6), rm_0108.png (G5E1→G5E3), rm_0115.jpg (G6E3→G5E5) |
| off by 2 groups (the self-similar nesting) | 7 | rm_0000.png (G6E6→G5E1), rm_0082.png (G5E2→G3E1), rm_0150.png (G4E6→G6E6), rm_0185.png (G5E3→G3E3) |
| one element coarser | 6 | rm_0009.png (G6E2→G6E1), rm_0061.jpg (G3E5→G3E4), rm_0118.png (G5E3→G5E2), rm_0160.png (G3E2→G3E1) |

**SIFT (auto warp)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 226 | rm_0000.png (G6E6→crash), rm_0001.png (G6E5→crash), rm_0006.png (G7E6→crash), rm_0008.png (G7E1→crash) |
| crash: ValueError: not enough values to unpack (expected 4, got 0) | 221 | rm_0002.jpg (G7E6→crash), rm_0005.png (G3E1→crash), rm_0007.png (G7E4→crash), rm_0012.png (G7E5→crash) |
| off by another whole group or more | 35 | rm_0003.png (G5E6→G2E3), rm_0004.jpg (G7E1→G4E2), rm_0010.png (G7E1→G5E3), rm_0022.jpg (G6E4→G5E3) |
| crash: UnboundLocalError: cannot access local variable 'center_x' where it is not a | 7 | rm_0073.jpg (G2E1→crash), rm_0077.png (G5E4→crash), rm_0113.png (G7E2→crash), rm_0170.jpg (G4E5→crash) |
| off by 2 groups (the self-similar nesting) | 5 | rm_0020.png (G6E4→G4E3), rm_0040.png (G7E1→G5E2), rm_0052.png (G7E2→G5E2), rm_0264.png (G6E2→G4E2) |
| crash: TypeError: unsupported operand type(s) for -: 'NoneType' and 'int' | 2 | rm_0158.png (G7E6→crash), rm_0268.png (G7E1→crash) |
| other small error (2–5 elements, or +1) | 2 | rm_0309.png (G5E6→G5E2), rm_0484.png (G6E1→G5E5) |
| one element coarser | 1 | rm_0373.png (G7E2→G7E1) |

**SIFT (forced)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 247 | rm_0001.png (G6E5→crash), rm_0003.png (G5E6→crash), rm_0004.jpg (G7E1→crash), rm_0006.png (G7E6→crash) |
| crash: ValueError: not enough values to unpack (expected 4, got 0) | 221 | rm_0002.jpg (G7E6→crash), rm_0005.png (G3E1→crash), rm_0007.png (G7E4→crash), rm_0012.png (G7E5→crash) |
| off by another whole group or more | 17 | rm_0000.png (G6E6→G4E2), rm_0022.jpg (G6E4→G5E2), rm_0067.png (G4E5→G2E2), rm_0087.png (G7E1→G4E2) |
| crash: UnboundLocalError: cannot access local variable 'center_x' where it is not a | 7 | rm_0073.jpg (G2E1→crash), rm_0077.png (G5E4→crash), rm_0113.png (G7E2→crash), rm_0170.jpg (G4E5→crash) |
| other small error (2–5 elements, or +1) | 5 | rm_0015.png (G6E4→G6E2), rm_0019.png (G6E5→G6E2), rm_0157.png (G5E3→G4E4), rm_0202.png (G6E3→G6E5) |
| off by 2 groups (the self-similar nesting) | 1 | rm_0431.png (G6E5→G4E4) |

