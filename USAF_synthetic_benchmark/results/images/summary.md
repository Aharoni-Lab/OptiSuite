# Realistic synthetic USAF benchmark

500 images from `make_realistic.py` (seed 20261210 + index): random camera, magnification, rotation, mirror, framing, polarity, PSF (elliptical Gaussian, sometimes with a defocus disk), illumination, saturation, noise, dust, lens distortion and JPEG. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 437 (87 %) | 487 (97 %) | 5 (1 %) | 5 | 0.23 | -0.13 |
| Matched filter | 500 | 398 (80 %) | 427 (85 %) | 34 (7 %) | 25 | 1.08 | -0.46 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 447 | 394 (88 %) | 439 (98 %) | 2 (0 %) | 3 | 0.18 | -0.11 |
| Matched filter | 447 | 360 (81 %) | 389 (87 %) | 27 (6 %) | 20 | 0.94 | -0.42 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 422 |
| Only registration right | 65 |
| Only matched filter right | 5 |
| Both wrong | 8 |
| Same answer from both | 397, of which exactly right 374 (94 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 24502 | -0.28 % | 0.24 % | 1.70 % | 2.89 % | 0.87 % | 18 s |
| Matched filter | 21838 | -0.05 % | 0.20 % | 2.01 % | 3.53 % | 0.40 % | 25 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Pixel size at sample**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2.5 µm/px | 201 | 88 % / 97 % / 1 % | 78 % / 83 % / 6 % |
| < 1 µm/px | 36 | 94 % / 94 % / 3 % | 89 % / 89 % / 3 % |
| ≥ 2.5 µm/px | 263 | 86 % / 98 % / 1 % | 79 % / 87 % / 8 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 186 | 92 % / 99 % / 0 % | 84 % / 91 % / 3 % |
| < 2 px | 129 | 75 % / 97 % / 0 % | 80 % / 89 % / 5 % |
| ≥ 4 px | 185 | 91 % / 96 % / 3 % | 75 % / 77 % / 12 % |

**Blur σ (major axis)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2 px | 196 | 92 % / 98 % / 1 % | 84 % / 89 % / 6 % |
| < 1 px | 131 | 76 % / 96 % / 1 % | 80 % / 89 % / 4 % |
| ≥ 2 px | 173 | 91 % / 98 % / 2 % | 75 % / 78 % / 10 % |

**Blur shape**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| defocus disk | 145 | 87 % / 98 % / 1 % | 77 % / 84 % / 4 % |
| elliptical | 149 | 92 % / 97 % / 1 % | 87 % / 90 % / 6 % |
| round | 206 | 84 % / 98 % / 1 % | 76 % / 83 % / 9 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 201 | 89 % / 97 % / 0 % | 79 % / 86 % / 7 % |
| within 10° of square | 299 | 86 % / 98 % / 1 % | 80 % / 85 % / 6 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 253 | 89 % / 96 % / 2 % | 76 % / 82 % / 9 % |
| yes | 247 | 85 % / 98 % / 0 % | 83 % / 89 % / 5 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 335 | 88 % / 98 % / 1 % | 83 % / 88 % / 4 % |
| dark-bars | 165 | 86 % / 97 % / 1 % | 73 % / 80 % / 12 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 82 | 95 % / 99 % / 0 % | 82 % / 87 % / 2 % |
| 16-bit PNG | 109 | 83 % / 96 % / 0 % | 82 % / 88 % / 6 % |
| 8-bit PNG | 224 | 87 % / 97 % / 2 % | 80 % / 84 % / 8 % |
| JPEG | 85 | 86 % / 99 % / 0 % | 74 % / 84 % / 8 % |

**Saturation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| clipped | 226 | 89 % / 98 % / 1 % | 83 % / 87 % / 4 % |
| not clipped | 274 | 86 % / 97 % / 1 % | 77 % / 84 % / 9 % |

**Lens distortion**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < 1 % | 314 | 88 % / 98 % / 1 % | 82 % / 89 % / 4 % |
| |k1| ≥ 1 % | 186 | 86 % / 96 % / 2 % | 75 % / 79 % / 12 % |

**Dust / fibres**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 152 | 84 % / 98 % / 1 % | 72 % / 81 % / 8 % |
| yes | 348 | 89 % / 97 % / 1 % | 83 % / 87 % / 6 % |

**Image size**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| > 2048 px wide | 160 | 92 % / 98 % / 1 % | 88 % / 91 % / 3 % |
| ≤ 1024 px wide | 56 | 84 % / 91 % / 4 % | 71 % / 71 % / 12 % |
| ≤ 2048 px wide | 284 | 85 % / 98 % / 0 % | 76 % / 85 % / 8 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 83 | 88 % / 95 % / 1 % | 70 % / 72 % / 11 % |
| < 12 | 12 | 42 % / 50 % / 25 % | 25 % / 25 % / 42 % |
| ≥ 24 | 405 | 89 % / 99 % / 0 % | 83 % / 90 % / 5 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 53 | 81 % / 91 % / 6 % | 72 % / 72 % / 13 % |
| yes | 447 | 88 % / 98 % / 0 % | 81 % / 87 % / 6 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 46 | rs_0005.jpg (G7E1→G6E6), rs_0009.png (G6E2→G6E1), rs_0025.jpg (G4E6→G4E5), rs_0028.png (G6E1→G5E6) |
| other small error (2–5 elements, or +1) | 7 | rs_0033.png (G7E3→G7E4), rs_0113.png (G7E1→G7E2), rs_0132.png (G7E1→G7E4), rs_0138.png (G7E1→G7E6) |
| no answer: no element of the template lands inside the image | 5 | rs_0039.png (G3E4→none), rs_0086.jpg (G5E5→none), rs_0121.png (G5E1→none), rs_0221.png (G7E5→none) |
| off by another whole group or more | 3 | rs_0195.png (G5E2→G2E5), rs_0384.png (G6E6→G5E6), rs_0412.png (G5E4→G4E1) |
| off by 2 groups (the self-similar nesting) | 2 | rs_0072.png (G4E6→G6E6), rs_0242.png (G6E6→G4E6) |

Its warning that another pose fits almost as well flags 2 of the 5 group-level errors, and fires on 9 of the 487 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 26 | rs_0005.jpg (G7E1→G6E6), rs_0028.png (G6E1→G5E6), rs_0056.jpg (G6E5→G6E4), rs_0075.png (G6E2→G6E1) |
| off by 2 groups (the self-similar nesting) | 20 | rs_0003.png (G6E6→G4E6), rs_0025.jpg (G4E6→G6E5), rs_0080.jpg (G6E6→G4E6), rs_0084.png (G4E4→G6E4) |
| other small error (2–5 elements, or +1) | 17 | rs_0033.png (G7E3→G7E5), rs_0040.png (G7E4→G7E2), rs_0072.png (G4E6→G4E4), rs_0082.png (G3E6→G4E1) |
| off by another whole group or more | 14 | rs_0006.png (G6E3→G5E2), rs_0046.png (G6E6→G5E6), rs_0051.png (G5E3→G1E3), rs_0104.png (G6E6→G2E6) |
| no answer | 8 | rs_0002.png (G5E1→none), rs_0015.png (G6E3→none), rs_0029.png (G6E2→none), rs_0144.png (G6E6→none) |
| crash: Could not identify groups from the layout; please pass --pixel | 8 | rs_0079.png (G7E1→crash), rs_0086.jpg (G5E5→crash), rs_0099.png (G3E4→crash), rs_0166.jpg (G5E4→crash) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 7 | rs_0048.png (G7E1→crash), rs_0204.png (G4E3→crash), rs_0244.jpg (G5E2→crash), rs_0269.jpg (G5E2→crash) |
| crash: Too few bar sets detected - is this a USAF target image? | 2 | rs_0039.png (G3E4→crash), rs_0121.png (G5E1→crash) |

