# Realistic synthetic USAF benchmark

500 images from `make_realistic.py` (seed 20261210 + index): random camera, magnification, rotation, mirror, framing, polarity, PSF (elliptical Gaussian, sometimes with a defocus disk), illumination, saturation, noise, dust, lens distortion and JPEG. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 459 (92 %) | 490 (98 %) | 3 (1 %) | 5 | 0.15 | -0.06 |
| Matched filter | 500 | 449 (90 %) | 475 (95 %) | 7 (1 %) | 17 | 0.23 | +0.14 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 447 | 411 (92 %) | 440 (98 %) | 3 (1 %) | 3 | 0.15 | -0.05 |
| Matched filter | 447 | 403 (90 %) | 429 (96 %) | 5 (1 %) | 12 | 0.20 | +0.10 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 469 |
| Only registration right | 21 |
| Only matched filter right | 6 |
| Both wrong | 4 |
| Same answer from both | 456, of which exactly right 436 (96 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 24558 | -0.11 % | 0.26 % | 1.75 % | 2.97 % | 0.87 % | 19 s |
| Matched filter | 24100 | +0.04 % | 0.22 % | 1.83 % | 3.17 % | 0.39 % | 27 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Pixel size at sample**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2.5 µm/px | 201 | 91 % / 97 % / 0 % | 90 % / 95 % / 0 % |
| < 1 µm/px | 36 | 97 % / 97 % / 0 % | 92 % / 92 % / 0 % |
| ≥ 2.5 µm/px | 263 | 92 % / 99 % / 1 % | 89 % / 95 % / 2 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 186 | 96 % / 99 % / 0 % | 92 % / 97 % / 1 % |
| < 2 px | 129 | 86 % / 97 % / 0 % | 89 % / 98 % / 0 % |
| ≥ 4 px | 185 | 92 % / 97 % / 2 % | 88 % / 91 % / 3 % |

**Blur σ (major axis)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2 px | 196 | 95 % / 98 % / 0 % | 91 % / 95 % / 2 % |
| < 1 px | 131 | 86 % / 97 % / 0 % | 89 % / 98 % / 0 % |
| ≥ 2 px | 173 | 92 % / 98 % / 2 % | 89 % / 92 % / 2 % |

**Blur shape**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| defocus disk | 145 | 92 % / 99 % / 0 % | 88 % / 94 % / 1 % |
| elliptical | 149 | 91 % / 97 % / 1 % | 95 % / 97 % / 1 % |
| round | 206 | 92 % / 98 % / 1 % | 88 % / 95 % / 2 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 201 | 94 % / 98 % / 0 % | 93 % / 97 % / 1 % |
| within 10° of square | 299 | 91 % / 98 % / 1 % | 88 % / 94 % / 1 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 253 | 92 % / 97 % / 1 % | 89 % / 92 % / 2 % |
| yes | 247 | 91 % / 99 % / 0 % | 90 % / 98 % / 0 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 335 | 91 % / 98 % / 1 % | 90 % / 95 % / 1 % |
| dark-bars | 165 | 93 % / 98 % / 1 % | 89 % / 95 % / 2 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 82 | 94 % / 99 % / 0 % | 91 % / 95 % / 1 % |
| 16-bit PNG | 109 | 92 % / 98 % / 0 % | 93 % / 99 % / 0 % |
| 8-bit PNG | 224 | 92 % / 97 % / 1 % | 91 % / 95 % / 2 % |
| JPEG | 85 | 91 % / 99 % / 0 % | 82 % / 91 % / 1 % |

**Saturation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| clipped | 226 | 94 % / 98 % / 0 % | 92 % / 96 % / 1 % |
| not clipped | 274 | 90 % / 98 % / 1 % | 88 % / 94 % / 1 % |

**Lens distortion**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < 1 % | 314 | 94 % / 99 % / 1 % | 92 % / 97 % / 0 % |
| |k1| ≥ 1 % | 186 | 88 % / 97 % / 1 % | 86 % / 91 % / 4 % |

**Dust / fibers**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 152 | 88 % / 98 % / 0 % | 85 % / 93 % / 2 % |
| yes | 348 | 94 % / 98 % / 1 % | 92 % / 96 % / 1 % |

**Image size**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| > 2048 px wide | 160 | 95 % / 99 % / 0 % | 94 % / 96 % / 0 % |
| ≤ 1024 px wide | 56 | 88 % / 93 % / 2 % | 80 % / 80 % / 7 % |
| ≤ 2048 px wide | 284 | 91 % / 99 % / 1 % | 89 % / 97 % / 1 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 83 | 89 % / 95 % / 1 % | 87 % / 90 % / 1 % |
| < 12 | 12 | 58 % / 67 % / 8 % | 58 % / 58 % / 17 % |
| ≥ 24 | 405 | 93 % / 100 % / 0 % | 91 % / 97 % / 1 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 53 | 91 % / 94 % / 0 % | 87 % / 87 % / 4 % |
| yes | 447 | 92 % / 98 % / 1 % | 90 % / 96 % / 1 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 23 | rs_0005.jpg (G7E1→G6E6), rs_0056.jpg (G6E5→G6E4), rs_0075.png (G6E2→G6E1), rs_0120.png (G6E2→G6E1) |
| other small error (2–5 elements, or +1) | 10 | rs_0024.png (G5E3→G5E4), rs_0033.png (G7E3→G7E5), rs_0082.png (G3E6→G4E1), rs_0113.png (G7E1→G7E2) |
| no answer: no element of the template lands inside the image | 5 | rs_0039.png (G3E4→none), rs_0086.jpg (G5E5→none), rs_0121.png (G5E1→none), rs_0221.png (G7E5→none) |
| off by another whole group or more | 2 | rs_0195.png (G5E2→G2E5), rs_0412.png (G5E4→G4E1) |
| off by 2 groups (the self-similar nesting) | 1 | rs_0260.png (G4E4→G6E3) |

Its warning that another pose fits almost as well flags 1 of the 3 group-level errors, and fires on 8 of the 490 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 22 | rs_0005.jpg (G7E1→G6E6), rs_0056.jpg (G6E5→G6E4), rs_0075.png (G6E2→G6E1), rs_0120.png (G6E2→G6E1) |
| crash: Could not identify groups from the layout; please pass --pixel | 8 | rs_0079.png (G7E1→crash), rs_0086.jpg (G5E5→crash), rs_0099.png (G3E4→crash), rs_0166.jpg (G5E4→crash) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 7 | rs_0048.png (G7E1→crash), rs_0204.png (G4E3→crash), rs_0244.jpg (G5E2→crash), rs_0269.jpg (G5E2→crash) |
| off by 2 groups (the self-similar nesting) | 7 | rs_0082.png (G3E6→G6E1), rs_0084.png (G4E4→G6E4), rs_0188.jpg (G5E3→G7E2), rs_0272.png (G5E6→G7E6) |
| other small error (2–5 elements, or +1) | 5 | rs_0033.png (G7E3→G7E5), rs_0046.png (G6E6→G7E1), rs_0088.jpg (G5E3→G5E4), rs_0113.png (G7E1→G7E2) |
| crash: Too few bar sets detected - is this a USAF target image? | 2 | rs_0039.png (G3E4→crash), rs_0121.png (G5E1→crash) |

