# The case matrix (one variable at a time)

108 cases from `make_cases.py`: a clean, almost noise-free capture whose blur is solved by bisection so the limit lands on exactly the element asked for, swept across the scored elements and three sensor sizes. Nothing else varies, so a miss here is the reader's own bias rather than the capture's fault. Every model runs with no hints, as a deployed tool gets none. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 108 | 107 (99 %) | 107 (99 %) | 1 (1 %) | 0 | 0.11 | +0.11 |
| Matched filter | 108 | 106 (98 %) | 108 (100 %) | 0 (0 %) | 0 | 0.02 | -0.02 |
| YOLO (OmniTargetReader) | 108 | 0 (0 %) | 0 (0 %) | 0 (0 %) | 108 | – | – |
| SIFT (auto warp) | 108 | 2 (2 %) | 4 (4 %) | 25 (23 %) | 72 | 11.06 | -4.89 |
| SIFT (forced) | 108 | 0 (0 %) | 1 (1 %) | 13 (12 %) | 93 | 12.73 | -9.53 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 105 | 104 (99 %) | 104 (99 %) | 1 (1 %) | 0 | 0.11 | +0.11 |
| Matched filter | 105 | 103 (98 %) | 105 (100 %) | 0 (0 %) | 0 | 0.02 | -0.02 |
| YOLO (OmniTargetReader) | 105 | 0 (0 %) | 0 (0 %) | 0 (0 %) | 105 | – | – |
| SIFT (auto warp) | 105 | 2 (2 %) | 4 (4 %) | 25 (24 %) | 69 | 11.06 | -4.89 |
| SIFT (forced) | 105 | 0 (0 %) | 1 (1 %) | 13 (12 %) | 90 | 12.73 | -9.53 |

### Two models at a time (within 1 element counts as right)

Where both answered. The last column is how often the two give the same answer, and how much of that agreement is exactly right — an agreement that is usually right is worth trusting in the field, where there is no truth to check against.

| Models | Images | Both right | Only the first | Only the second | Both wrong | Same answer |
|---|---|---|---|---|---|---|
| Registration vs Matched filter | 108 | 107 (99 %) | 0 | 1 | 0 (0 %) | 105 (97 %), of which exact 105 (100 %) |
| Registration vs YOLO (OmniTargetReader) | 108 | 0 (0 %) | 107 | 0 | 1 (1 %) | 0 (0 %), of which exact 0 (–) |
| Registration vs SIFT (auto warp) | 108 | 4 (4 %) | 103 | 0 | 1 (1 %) | 2 (2 %), of which exact 2 (100 %) |
| Registration vs SIFT (forced) | 108 | 1 (1 %) | 106 | 0 | 1 (1 %) | 0 (0 %), of which exact 0 (–) |
| Matched filter vs YOLO (OmniTargetReader) | 108 | 0 (0 %) | 108 | 0 | 0 (0 %) | 0 (0 %), of which exact 0 (–) |
| Matched filter vs SIFT (auto warp) | 108 | 4 (4 %) | 104 | 0 | 0 (0 %) | 2 (2 %), of which exact 2 (100 %) |
| Matched filter vs SIFT (forced) | 108 | 1 (1 %) | 107 | 0 | 0 (0 %) | 0 (0 %), of which exact 0 (–) |
| YOLO (OmniTargetReader) vs SIFT (auto warp) | 108 | 0 (0 %) | 0 | 4 | 104 (96 %) | 0 (0 %), of which exact 0 (–) |
| YOLO (OmniTargetReader) vs SIFT (forced) | 108 | 0 (0 %) | 0 | 1 | 107 (99 %) | 0 (0 %), of which exact 0 (–) |
| SIFT (auto warp) vs SIFT (forced) | 108 | 0 (0 %) | 4 | 1 | 103 (95 %) | 1 (1 %), of which exact 0 (0 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 4700 | +0.44 % | 0.32 % | 3.45 % | 8.18 % | 0.81 % | 34 s |
| Matched filter | 4752 | +0.06 % | 0.27 % | 1.38 % | 2.80 % | 0.05 % | 56 s |

Times are wall time per read with several reads running at once, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Pixel size at sample**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 1–2.5 µm/px | 24 | 100 % / 100 % / 0 % | 96 % / 100 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 25 % | 0 % / 0 % / 21 % |
| < 1 µm/px | 6 | 100 % / 100 % / 0 % | 100 % / 100 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 33 % | 0 % / 0 % / 0 % |
| ≥ 2.5 µm/px | 78 | 99 % / 99 % / 1 % | 99 % / 100 % / 0 % | 0 % / 0 % / 0 % | 3 % / 5 % / 22 % | 0 % / 1 % / 10 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 2–4 px | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Blur σ (major axis)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 1–2 px | 105 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 24 % | 0 % / 1 % / 12 % |
| < 1 px | 3 | 100 % / 100 % / 0 % | 100 % / 100 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |

**Blur shape**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| round | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| within 10° of square | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| bright-bars | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 8-bit PNG | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Saturation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| not clipped | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Lens distortion**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| < 1 % | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Dust / fibers**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 108 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 23 % | 0 % / 1 % / 12 % |

**Image size**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| > 2048 px wide | 36 | 100 % / 100 % / 0 % | 100 % / 100 % / 0 % | 0 % / 0 % / 0 % | 3 % / 3 % / 22 % | 0 % / 0 % / 11 % |
| ≤ 1024 px wide | 36 | 100 % / 100 % / 0 % | 94 % / 100 % / 0 % | 0 % / 0 % / 0 % | 0 % / 3 % / 25 % | 0 % / 3 % / 22 % |
| ≤ 2048 px wide | 36 | 97 % / 97 % / 3 % | 100 % / 100 % / 0 % | 0 % / 0 % / 0 % | 3 % / 6 % / 22 % | 0 % / 0 % / 3 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| 12–23 | 6 | 100 % / 100 % / 0 % | 83 % / 100 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 17 % | 0 % / 0 % / 33 % |
| ≥ 24 | 102 | 99 % / 99 % / 1 % | 99 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 24 % | 0 % / 1 % / 11 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off | YOLO (OmniTargetReader): exact / within 1 / group off | SIFT (auto warp): exact / within 1 / group off | SIFT (forced): exact / within 1 / group off |
|---|---|---|---|---|---|---|
| no | 3 | 100 % / 100 % / 0 % | 100 % / 100 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % | 0 % / 0 % / 0 % |
| yes | 105 | 99 % / 99 % / 1 % | 98 % / 100 % / 0 % | 0 % / 0 % / 0 % | 2 % / 4 % / 24 % | 0 % / 1 % / 12 % |

## Which faults cost the most

Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says what the capture was, not what a reader thought of it. Each cell is the share read exactly right **with** the fault / **without** it / the difference in percentage points. A negative difference is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag needs 8 images on both sides to appear, and the faults overlap, so a drop is the cost of that condition and whatever travels with it, not of that condition alone.

| Fault | Images | Registration: with / without / Δpt | Matched filter: with / without / Δpt | YOLO (OmniTargetReader): with / without / Δpt | SIFT (auto warp): with / without / Δpt | SIFT (forced): with / without / Δpt |
|---|---|---|---|---|---|---|

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| off by 2 groups (the self-similar nesting) | 1 | cs_G2E1_medium_centre_square_bright_plain.png (G2E1→G4E1) |

Its warning that another pose fits almost as well flags 0 of the 1 group-level errors, and fires on 0 of the 107 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 2 | cs_G5E3_small_centre_square_bright_plain.png (G5E3→G5E2), cs_G7E3_small_centre_square_bright_plain.png (G7E3→G7E2) |

**YOLO (OmniTargetReader)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 108 | cs_G2E1_large_centre_square_bright_plain.png (G2E1→crash), cs_G2E1_medium_centre_square_bright_plain.png (G2E1→crash), cs_G2E1_small_centre_square_bright_plain.png (G2E1→crash), cs_G2E2_large_centre_square_bright_plain.png (G2E2→crash) |

**SIFT (auto warp)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 65 | cs_G2E1_large_centre_square_bright_plain.png (G2E1→crash), cs_G2E1_medium_centre_square_bright_plain.png (G2E1→crash), cs_G2E1_small_centre_square_bright_plain.png (G2E1→crash), cs_G2E2_large_centre_square_bright_plain.png (G2E2→crash) |
| off by another whole group or more | 18 | cs_G2E2_medium_centre_square_bright_plain.png (G2E2→G7E3), cs_G2E3_large_centre_square_bright_plain.png (G2E3→G5E2), cs_G2E5_large_centre_square_bright_plain.png (G2E5→G4E2), cs_G3E4_medium_centre_square_bright_plain.png (G3E4→G2E2) |
| other small error (2–5 elements, or +1) | 8 | cs_G2E3_small_centre_square_bright_plain.png (G2E3→G3E2), cs_G2E4_small_centre_square_bright_plain.png (G2E4→G3E2), cs_G2E5_small_centre_square_bright_plain.png (G2E5→G3E2), cs_G2E6_large_centre_square_bright_plain.png (G2E6→G3E3) |
| off by 2 groups (the self-similar nesting) | 7 | cs_G3E1_small_centre_square_bright_plain.png (G3E1→G5E1), cs_G3E2_small_centre_square_bright_plain.png (G3E2→G5E2), cs_G4E4_small_centre_square_bright_plain.png (G4E4→G2E4), cs_G5E1_small_centre_square_bright_plain.png (G5E1→G3E2) |
| crash: TypeError: unsupported operand type(s) for -: 'NoneType' and 'int' | 7 | cs_G4E4_large_centre_square_bright_plain.png (G4E4→crash), cs_G4E6_large_centre_square_bright_plain.png (G4E6→crash), cs_G4E6_medium_centre_square_bright_plain.png (G4E6→crash), cs_G5E2_medium_centre_square_bright_plain.png (G5E2→crash) |
| one element coarser | 1 | cs_G3E3_medium_centre_square_bright_plain.png (G3E3→G3E2) |

**SIFT (forced)**

| Kind | Images | Examples |
|---|---|---|
| crash: no result | 93 | cs_G2E1_large_centre_square_bright_plain.png (G2E1→crash), cs_G2E1_medium_centre_square_bright_plain.png (G2E1→crash), cs_G2E1_small_centre_square_bright_plain.png (G2E1→crash), cs_G2E2_large_centre_square_bright_plain.png (G2E2→crash) |
| off by another whole group or more | 8 | cs_G2E4_large_centre_square_bright_plain.png (G2E4→G4E2), cs_G4E6_medium_centre_square_bright_plain.png (G4E6→G1E1), cs_G5E2_large_centre_square_bright_plain.png (G5E2→G2E2), cs_G5E3_large_centre_square_bright_plain.png (G5E3→G0E2) |
| off by 2 groups (the self-similar nesting) | 5 | cs_G2E3_large_centre_square_bright_plain.png (G2E3→G4E4), cs_G4E3_small_centre_square_bright_plain.png (G4E3→G2E2), cs_G6E1_small_centre_square_bright_plain.png (G6E1→G4E2), cs_G6E3_small_centre_square_bright_plain.png (G6E3→G4E4) |
| other small error (2–5 elements, or +1) | 2 | cs_G4E1_small_centre_square_bright_plain.png (G4E1→G4E2), cs_G6E2_small_centre_square_bright_plain.png (G6E2→G5E4) |

