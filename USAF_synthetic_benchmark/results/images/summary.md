# Realistic synthetic USAF benchmark

500 images from `make_realistic.py` (seed 20261210 + index): random camera, magnification, rotation, mirror, framing, polarity, PSF (elliptical Gaussian, sometimes with a defocus disk), illumination, saturation, noise, dust, lens distortion and JPEG. Every model runs with no hints, as a deployed tool gets none. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 455 (91 %) | 481 (96 %) | 10 (2 %) | 7 | 0.33 | -0.11 |
| Matched filter | 500 | 410 (82 %) | 442 (88 %) | 25 (5 %) | 19 | 0.81 | -0.24 |
| YOLO (OmniTargetReader) | 500 | 4 (1 %) | 8 (2 %) | 88 (18 %) | 370 | 11.21 | -9.95 |
| SIFT (auto warp) | 500 | 1 (0 %) | 3 (1 %) | 52 (10 %) | 438 | 12.87 | -12.29 |
| SIFT (forced) | 500 | 2 (0 %) | 3 (1 %) | 42 (8 %) | 452 | 17.25 | -16.71 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 447 | 412 (92 %) | 436 (98 %) | 4 (1 %) | 5 | 0.21 | -0.12 |
| Matched filter | 447 | 373 (83 %) | 404 (90 %) | 19 (4 %) | 13 | 0.72 | -0.26 |
| YOLO (OmniTargetReader) | 447 | 4 (1 %) | 8 (2 %) | 78 (17 %) | 328 | 10.42 | -9.08 |
| SIFT (auto warp) | 447 | 1 (0 %) | 3 (1 %) | 47 (11 %) | 390 | 12.53 | -11.89 |
| SIFT (forced) | 447 | 2 (0 %) | 3 (1 %) | 41 (9 %) | 400 | 17.45 | -16.89 |

### Two models at a time (within 1 element counts as right)

Where both answered. The last column is how often the two give the same answer, and how much of that agreement is exactly right — an agreement that is usually right is worth trusting in the field, where there is no truth to check against.

| Models | Images | Both right | Only the first | Only the second | Both wrong | Same answer |
|---|---|---|---|---|---|---|
| Registration vs Matched filter | 500 | 433 (87 %) | 48 | 9 | 10 (2 %) | 422 (84 %), of which exact 399 (95 %) |
| Registration vs YOLO (OmniTargetReader) | 500 | 8 (2 %) | 473 | 0 | 19 (4 %) | 3 (1 %), of which exact 3 (100 %) |
| Registration vs SIFT (auto warp) | 500 | 2 (0 %) | 479 | 1 | 18 (4 %) | 0 (0 %), of which exact 0 (–) |
| Registration vs SIFT (forced) | 500 | 3 (1 %) | 478 | 0 | 19 (4 %) | 2 (0 %), of which exact 2 (100 %) |
| Matched filter vs YOLO (OmniTargetReader) | 500 | 7 (1 %) | 435 | 1 | 57 (11 %) | 3 (1 %), of which exact 3 (100 %) |
| Matched filter vs SIFT (auto warp) | 500 | 3 (1 %) | 439 | 0 | 58 (12 %) | 1 (0 %), of which exact 1 (100 %) |
| Matched filter vs SIFT (forced) | 500 | 3 (1 %) | 439 | 0 | 58 (12 %) | 3 (1 %), of which exact 2 (67 %) |
| YOLO (OmniTargetReader) vs SIFT (auto warp) | 500 | 1 (0 %) | 7 | 2 | 490 (98 %) | 0 (0 %), of which exact 0 (–) |
| YOLO (OmniTargetReader) vs SIFT (forced) | 500 | 0 (0 %) | 8 | 3 | 489 (98 %) | 0 (0 %), of which exact 0 (–) |
| SIFT (auto warp) vs SIFT (forced) | 500 | 0 (0 %) | 3 | 3 | 494 (99 %) | 3 (1 %), of which exact 0 (0 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 24356 | -0.08 % | 0.23 % | 1.93 % | 3.86 % | 1.03 % | 38 s |
| Matched filter | 22498 | -0.04 % | 0.20 % | 1.98 % | 3.55 % | 0.42 % | 51 s |

Times are wall time per read with several reads running at once, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Pixel size at sample**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 1–2.5 µm/px | 201 | 93 % / 97 % / 1 % | 83 % / 85 % / 5 % | 0 % / 0 % / 19 % | 0 % / 0 % / 11 % | 1 % / 1 % / 4 % |
| < 1 µm/px | 36 | 89 % / 89 % / 8 % | 92 % / 92 % / 6 % | 3 % / 3 % / 25 % | 0 % / 0 % / 14 % | 0 % / 3 % / 8 % |
| ≥ 2.5 µm/px | 263 | 90 % / 97 % / 2 % | 80 % / 90 % / 5 % | 1 % / 3 % / 15 % | 0 % / 1 % / 10 % | 0 % / 0 % / 11 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 2–4 px | 186 | 94 % / 98 % / 1 % | 85 % / 92 % / 2 % | 1 % / 1 % / 17 % | 0 % / 0 % / 12 % | 1 % / 1 % / 6 % |
| < 2 px | 129 | 88 % / 98 % / 0 % | 79 % / 89 % / 4 % | 2 % / 3 % / 19 % | 0 % / 1 % / 10 % | 0 % / 0 % / 18 % |
| ≥ 4 px | 185 | 91 % / 94 % / 5 % | 81 % / 84 % / 9 % | 1 % / 1 % / 17 % | 1 % / 1 % / 9 % | 0 % / 1 % / 4 % |

**Blur σ (major axis)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 1–2 px | 196 | 92 % / 96 % / 2 % | 84 % / 90 % / 5 % | 1 % / 2 % / 18 % | 0 % / 0 % / 11 % | 1 % / 1 % / 7 % |
| < 1 px | 131 | 87 % / 97 % / 1 % | 80 % / 89 % / 3 % | 1 % / 2 % / 18 % | 0 % / 1 % / 8 % | 0 % / 0 % / 16 % |
| ≥ 2 px | 173 | 92 % / 96 % / 3 % | 82 % / 86 % / 7 % | 1 % / 1 % / 17 % | 1 % / 1 % / 12 % | 0 % / 1 % / 5 % |

**Blur shape**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| defocus disk | 145 | 90 % / 97 % / 2 % | 78 % / 86 % / 5 % | 1 % / 1 % / 15 % | 0 % / 1 % / 8 % | 0 % / 0 % / 6 % |
| elliptical | 149 | 95 % / 97 % / 1 % | 88 % / 92 % / 3 % | 1 % / 2 % / 19 % | 0 % / 1 % / 11 % | 1 % / 1 % / 10 % |
| round | 206 | 89 % / 95 % / 3 % | 81 % / 88 % / 6 % | 0 % / 1 % / 18 % | 0 % / 0 % / 12 % | 0 % / 0 % / 9 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| oblique | 201 | 92 % / 96 % / 1 % | 82 % / 87 % / 6 % | 0 % / 1 % / 16 % | 0 % / 0 % / 10 % | 0 % / 0 % / 7 % |
| within 10° of square | 299 | 90 % / 96 % / 2 % | 82 % / 89 % / 4 % | 1 % / 2 % / 19 % | 0 % / 1 % / 10 % | 0 % / 1 % / 9 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 253 | 91 % / 95 % / 3 % | 79 % / 86 % / 7 % | 1 % / 2 % / 16 % | 0 % / 0 % / 9 % | 0 % / 0 % / 6 % |
| yes | 247 | 91 % / 97 % / 1 % | 85 % / 91 % / 3 % | 0 % / 2 % / 19 % | 0 % / 1 % / 12 % | 0 % / 1 % / 11 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| bright-bars | 335 | 92 % / 97 % / 2 % | 84 % / 89 % / 4 % | 1 % / 2 % / 26 % | 0 % / 1 % / 16 % | 1 % / 1 % / 13 % |
| dark-bars | 165 | 88 % / 95 % / 2 % | 78 % / 87 % / 6 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12-bit PNG | 82 | 94 % / 96 % / 1 % | 85 % / 91 % / 2 % | 0 % / 0 % / 0 % | 1 % / 1 % / 9 % | 0 % / 0 % / 7 % |
| 16-bit PNG | 109 | 94 % / 96 % / 1 % | 89 % / 92 % / 3 % | 0 % / 3 % / 23 % | 0 % / 0 % / 11 % | 0 % / 0 % / 15 % |
| 8-bit PNG | 224 | 90 % / 96 % / 3 % | 80 % / 87 % / 6 % | 2 % / 2 % / 18 % | 0 % / 1 % / 9 % | 0 % / 0 % / 7 % |
| JPEG | 85 | 87 % / 96 % / 2 % | 74 % / 85 % / 8 % | 0 % / 0 % / 26 % | 0 % / 0 % / 15 % | 1 % / 2 % / 6 % |

**Saturation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| clipped | 226 | 93 % / 96 % / 2 % | 83 % / 89 % / 4 % | 2 % / 4 % / 38 % | 0 % / 1 % / 12 % | 0 % / 1 % / 11 % |
| not clipped | 274 | 89 % / 96 % / 2 % | 81 % / 88 % / 5 % | 0 % / 0 % / 0 % | 0 % / 0 % / 9 % | 0 % / 0 % / 6 % |

**Lens distortion**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < 1 % | 314 | 92 % / 97 % / 2 % | 84 % / 92 % / 3 % | 1 % / 2 % / 18 % | 0 % / 1 % / 11 % | 1 % / 1 % / 11 % |
| |k1| ≥ 1 % | 186 | 90 % / 95 % / 3 % | 78 % / 82 % / 9 % | 1 % / 1 % / 17 % | 0 % / 1 % / 9 % | 0 % / 1 % / 5 % |

**Dust / fibers**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 152 | 89 % / 95 % / 3 % | 78 % / 85 % / 7 % | 1 % / 1 % / 17 % | 1 % / 1 % / 10 % | 0 % / 0 % / 9 % |
| yes | 348 | 92 % / 97 % / 2 % | 84 % / 90 % / 4 % | 1 % / 2 % / 18 % | 0 % / 0 % / 11 % | 1 % / 1 % / 8 % |

**Image size**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| > 2048 px wide | 160 | 97 % / 99 % / 1 % | 89 % / 92 % / 2 % | 1 % / 1 % / 19 % | 0 % / 1 % / 13 % | 0 % / 1 % / 6 % |
| ≤ 1024 px wide | 56 | 84 % / 88 % / 7 % | 71 % / 73 % / 16 % | 0 % / 0 % / 20 % | 0 % / 0 % / 9 % | 2 % / 2 % / 4 % |
| ≤ 2048 px wide | 284 | 89 % / 96 % / 1 % | 80 % / 89 % / 4 % | 1 % / 2 % / 17 % | 0 % / 0 % / 9 % | 0 % / 0 % / 11 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12–23 | 83 | 89 % / 93 % / 4 % | 77 % / 80 % / 8 % | 1 % / 1 % / 20 % | 0 % / 0 % / 10 % | 0 % / 0 % / 6 % |
| < 12 | 12 | 17 % / 25 % / 50 % | 17 % / 17 % / 33 % | 0 % / 0 % / 8 % | 0 % / 0 % / 8 % | 0 % / 0 % / 8 % |
| ≥ 24 | 405 | 94 % / 99 % / 0 % | 85 % / 92 % / 3 % | 1 % / 2 % / 17 % | 0 % / 1 % / 11 % | 0 % / 1 % / 9 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 53 | 81 % / 85 % / 11 % | 70 % / 72 % / 11 % | 0 % / 0 % / 19 % | 0 % / 0 % / 9 % | 0 % / 0 % / 2 % |
| yes | 447 | 92 % / 98 % / 1 % | 83 % / 90 % / 4 % | 1 % / 2 % / 17 % | 0 % / 1 % / 11 % | 0 % / 1 % / 9 % |

## Which faults cost the most

Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says what the capture was, not what a reader thought of it. Each cell is the share read exactly right **with** the fault / **without** it / the difference in percentage points. A negative difference is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag needs 8 images on both sides to appear, and the faults overlap, so a drop is the cost of that condition and whatever travels with it, not of that condition alone.

| Fault | Images | Registration: with / without / Δpt | Matched filter: with / without / Δpt | YOLO (OmniTargetReader): with / without / Δpt | SIFT (auto warp): with / without / Δpt | SIFT (forced): with / without / Δpt |
|---|---|---|---|---|---|---|
| `few-elements` | 17 | 35% / 93% / -58 | 35% / 84% / -48 | 0% / 1% / -1 | 0% / 0% / -0 | 0% / 0% / -0 |
| `random-framing` | 28 | 68% / 92% / -25 | 61% / 83% / -23 | 0% / 1% / -1 | 0% / 0% / -0 | 0% / 0% / -0 |
| `jpeg-hard` | 33 | 79% / 92% / -13 | 64% / 83% / -20 | 0% / 1% / -1 | 0% / 0% / -0 | 0% / 0% / -0 |
| `aliased-limit` | 29 | 79% / 92% / -12 | 69% / 83% / -14 | 0% / 1% / -1 | 0% / 0% / -0 | 0% / 0% / -0 |
| `limit-unbounded` | 53 | 81% / 92% / -11 | 70% / 83% / -14 | 0% / 1% / -1 | 0% / 0% / -0 | 0% / 0% / -0 |
| `jpeg` | 85 | 87% / 92% / -5 | 74% / 84% / -9 | 0% / 1% / -1 | 0% / 0% / -0 | 1% / 0% / +1 |
| `dark-bars` | 165 | 88% / 92% / -4 | 78% / 84% / -7 | 0% / 1% / -1 | 0% / 0% / -0 | 0% / 1% / -1 |
| `8-bit` | 309 | 89% / 94% / -4 | 79% / 87% / -9 | 1% / 0% / +1 | 0% / 1% / -1 | 1% / 0% / +1 |
| `low-snr` | 68 | 87% / 92% / -5 | 79% / 82% / -3 | 0% / 1% / -1 | 0% / 0% / -0 | 0% / 0% / -0 |
| `fine-limit` | 130 | 88% / 92% / -4 | 78% / 83% / -5 | 2% / 1% / +1 | 0% / 0% / -0 | 0% / 1% / -1 |
| `distorted` | 186 | 90% / 92% / -2 | 78% / 84% / -6 | 1% / 1% / +0 | 0% / 0% / -0 | 0% / 1% / -1 |
| `defocus-ring` | 145 | 90% / 92% / -2 | 78% / 84% / -6 | 1% / 1% / -0 | 0% / 0% / -0 | 0% / 1% / -1 |
| `blurred` | 124 | 92% / 91% / +1 | 77% / 84% / -6 | 1% / 1% / +0 | 1% / 0% / +1 | 0% / 1% / -1 |
| `vignetted` | 153 | 91% / 91% / -0 | 80% / 83% / -2 | 1% / 1% / -0 | 1% / 0% / +1 | 0% / 1% / -1 |
| `off-axis` | 280 | 91% / 91% / +0 | 82% / 82% / -0 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / -0 |
| `psf-anisotropic` | 63 | 92% / 91% / +1 | 79% / 82% / -3 | 2% / 1% / +1 | 0% / 0% / -0 | 2% / 0% / +1 |
| `fibres` | 133 | 91% / 91% / -0 | 84% / 81% / +3 | 1% / 1% / -0 | 0% / 0% / -0 | 0% / 1% / -1 |
| `illumination-gradient` | 143 | 91% / 91% / -0 | 85% / 81% / +4 | 0% / 1% / -1 | 0% / 0% / -0 | 1% / 0% / +0 |
| `clipped` | 176 | 92% / 90% / +2 | 81% / 82% / -1 | 2% / 0% / +1 | 1% / 0% / +1 | 1% / 0% / +0 |
| `mirrored` | 247 | 91% / 91% / -1 | 85% / 79% / +5 | 0% / 1% / -1 | 0% / 0% / +0 | 0% / 0% / +0 |
| `hot-pixels` | 169 | 93% / 90% / +4 | 83% / 81% / +2 | 1% / 1% / -0 | 1% / 0% / +1 | 1% / 0% / +0 |
| `dust` | 290 | 92% / 90% / +3 | 84% / 79% / +5 | 1% / 0% / +1 | 0% / 0% / -0 | 1% / 0% / +1 |

Worst for each: Registration loses most to `few-elements` (-58 pt); Matched filter loses most to `few-elements` (-48 pt); YOLO (OmniTargetReader) loses most to `dark-bars` (-1 pt); SIFT (auto warp) loses most to `8-bit` (-1 pt); SIFT (forced) loses most to `distorted` (-1 pt).

What each tag means:

- `few-elements` — 12 or fewer elements in frame: little context to fix the group numbering from
- `random-framing` — the frame was placed at random rather than around the limit element
- `jpeg-hard` — JPEG quality 80 or below, where the artefacts reach the bar contrast
- `aliased-limit` — under 1.4 px: at or past the Nyquist limit of the sensor, where bars can alias
- `limit-unbounded` — the finest element in frame still passes, so the true limit is only a lower bound
- `jpeg` — saved as JPEG, so the bars carry block and ringing artefacts
- `dark-bars` — the bars are dark on a bright field, so the contrast is signed the other way
- `8-bit` — 8 bits per pixel: the coarsest quantisation of the three
- `low-snr` — signal below 80 times the read noise
- `fine-limit` — the truth limit's lines are under 2.0 px: the answer sits where sampling starts to bite
- `distorted` — radial distortion of 1 % or more at the corner
- `defocus-ring` — a defocus disc on top of the Gaussian, which hollows the PSF out
- `blurred` — a wide PSF (realistic: sigma 2.5 px or more; microscopy: Airy radius 4 px or more)
- `vignetted` — 25 % or more light lost at the corner (realistic: vignetting; microscopy: cos^4)
- `off-axis` — rotated more than 5 degrees from a multiple of 90
- `psf-anisotropic` — the PSF is 1.5 times wider on one axis than the other, so H and V blur differently
- `fibres` — fibres somewhere in the frame (never on the G2-G7 bar sets)
- `illumination-gradient` — a brightness slope of 17 % or more across the frame
- `clipped` — floor + signal is past full scale, so the bright bars saturate and flatten
- `mirrored` — the image is mirrored, so the group numbering runs the other way
- `hot-pixels` — stuck bright pixels
- `dust` — dust somewhere in the frame (never on the G2-G7 bar sets)

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 25 | rs_0005.jpg (G7E1→G6E6), rs_0025.jpg (G4E6→G4E5), rs_0056.jpg (G6E5→G6E4), rs_0090.png (G5E6→G5E5) |
| off by 2 groups (the self-similar nesting) | 7 | rs_0055.png (G7E6→G5E5), rs_0072.png (G4E6→G6E6), rs_0202.jpg (G3E5→G5E4), rs_0242.png (G6E6→G4E6) |
| no answer: no element of the template lands inside the image | 5 | rs_0039.png (G3E4→none), rs_0086.jpg (G5E5→none), rs_0121.png (G5E1→none), rs_0221.png (G7E5→none) |
| other small error (2–5 elements, or +1) | 3 | rs_0113.png (G7E1→G7E2), rs_0138.png (G7E1→G7E6), rs_0260.png (G4E4→G4E6) |
| off by another whole group or more | 3 | rs_0195.png (G5E2→G2E5), rs_0333.png (G6E4→G2E4), rs_0384.png (G6E6→G5E6) |
| no answer: not located | 2 | rs_0123.png (G4E2→none), rs_0381.png (G5E5→none) |

Its warning that another pose fits almost as well flags 6 of the 10 group-level errors, and fires on 3 of the 481 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 31 | rs_0005.jpg (G7E1→G6E6), rs_0025.jpg (G4E6→G4E5), rs_0056.jpg (G6E5→G6E4), rs_0090.png (G5E6→G5E5) |
| other small error (2–5 elements, or +1) | 15 | rs_0012.png (G6E5→G6E6), rs_0033.png (G7E3→G7E5), rs_0040.png (G7E4→G7E2), rs_0072.png (G4E6→G4E4) |
| off by 2 groups (the self-similar nesting) | 13 | rs_0080.jpg (G6E6→G4E6), rs_0082.png (G3E6→G2E1), rs_0084.png (G4E4→G6E4), rs_0104.png (G6E6→G4E6) |
| off by another whole group or more | 12 | rs_0006.png (G6E3→G5E2), rs_0050.png (G7E1→G2E1), rs_0099.png (G3E4→G7E4), rs_0135.png (G7E1→G6E1) |
| no answer | 6 | rs_0144.png (G6E6→none), rs_0196.png (G3E6→none), rs_0249.png (G6E2→none), rs_0256.png (G5E4→none) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 6 | rs_0166.jpg (G5E4→crash), rs_0204.png (G4E3→crash), rs_0244.jpg (G5E2→crash), rs_0269.jpg (G5E2→crash) |
| crash: Could not identify groups from the layout; please pass --pixel | 5 | rs_0003.png (G6E6→crash), rs_0086.jpg (G5E5→crash), rs_0320.png (G5E4→crash), rs_0363.png (G5E1→crash) |
| crash: Too few bar sets detected - is this a USAF target image? | 2 | rs_0039.png (G3E4→crash), rs_0121.png (G5E1→crash) |

**YOLO (OmniTargetReader)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 370 | rs_0000.png (G6E6→crash), rs_0003.png (G6E6→crash), rs_0004.png (G5E2→crash), rs_0005.jpg (G7E1→crash) |
| off by another whole group or more | 73 | rs_0001.jpg (G4E2→G3E1), rs_0010.png (G6E2→G2E3), rs_0025.jpg (G4E6→G5E6), rs_0027.png (G7E3→G6E1) |
| other small error (2–5 elements, or +1) | 34 | rs_0002.png (G5E1→G4E2), rs_0023.jpg (G6E4→G5E5), rs_0034.jpg (G6E6→G6E2), rs_0054.png (G5E3→G5E5) |
| off by 2 groups (the self-similar nesting) | 15 | rs_0024.png (G5E3→G3E2), rs_0091.jpg (G5E6→G4E1), rs_0116.jpg (G5E3→G3E4), rs_0243.png (G6E2→G4E2) |
| one element coarser | 4 | rs_0120.png (G6E2→G6E1), rs_0190.png (G6E2→G6E1), rs_0371.png (G6E2→G6E1), rs_0493.png (G4E2→G4E1) |

**SIFT (auto warp)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 310 | rs_0000.png (G6E6→crash), rs_0001.jpg (G4E2→crash), rs_0002.png (G5E1→crash), rs_0003.png (G6E6→crash) |
| crash: ValueError: not enough values to unpack (expected 4, got 0) | 120 | rs_0015.png (G6E3→crash), rs_0026.png (G4E6→crash), rs_0031.jpg (G4E5→crash), rs_0032.png (G6E2→crash) |
| off by another whole group or more | 46 | rs_0013.png (G7E5→G2E2), rs_0016.png (G5E4→G4E3), rs_0018.png (G5E4→G4E4), rs_0028.png (G6E1→G2E2) |
| other small error (2–5 elements, or +1) | 8 | rs_0068.png (G5E3→G6E2), rs_0091.jpg (G5E6→G5E3), rs_0111.png (G6E1→G5E2), rs_0119.png (G5E3→G5E1) |
| off by 2 groups (the self-similar nesting) | 6 | rs_0079.png (G7E1→G5E2), rs_0118.jpg (G5E3→G3E3), rs_0261.jpg (G6E1→G4E2), rs_0271.png (G4E4→G2E4) |
| crash: UnboundLocalError: cannot access local variable 'center_x' where it is not a | 4 | rs_0035.png (G4E5→crash), rs_0070.png (G4E5→crash), rs_0081.png (G5E1→crash), rs_0084.png (G4E4→crash) |
| crash: TypeError: unsupported operand type(s) for -: 'NoneType' and 'int' | 4 | rs_0125.png (G7E4→crash), rs_0377.png (G6E6→crash), rs_0419.png (G6E4→crash), rs_0435.png (G6E5→crash) |
| one element coarser | 1 | rs_0024.png (G5E3→G5E2) |

**SIFT (forced)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 329 | rs_0000.png (G6E6→crash), rs_0002.png (G5E1→crash), rs_0003.png (G6E6→crash), rs_0004.png (G5E2→crash) |
| crash: ValueError: not enough values to unpack (expected 4, got 0) | 120 | rs_0015.png (G6E3→crash), rs_0026.png (G4E6→crash), rs_0031.jpg (G4E5→crash), rs_0032.png (G6E2→crash) |
| off by another whole group or more | 33 | rs_0012.png (G6E5→G2E4), rs_0022.jpg (G7E2→G2E2), rs_0023.jpg (G6E4→G4E2), rs_0027.png (G7E3→G4E2) |
| off by 2 groups (the self-similar nesting) | 9 | rs_0001.jpg (G4E2→G2E3), rs_0120.png (G6E2→G4E2), rs_0159.png (G7E1→G5E2), rs_0190.png (G6E2→G4E3) |
| other small error (2–5 elements, or +1) | 4 | rs_0164.png (G6E2→G5E6), rs_0223.png (G7E5→G6E6), rs_0433.png (G5E6→G5E2), rs_0436.jpg (G7E2→G7E3) |
| crash: UnboundLocalError: cannot access local variable 'center_x' where it is not a | 3 | rs_0035.png (G4E5→crash), rs_0070.png (G4E5→crash), rs_0084.png (G4E4→crash) |

