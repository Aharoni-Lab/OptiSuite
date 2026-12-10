# Realistic synthetic USAF benchmark

500 images from `make_realistic.py` (seed 20261210 + index): random camera, magnification, rotation, mirror, framing, polarity, PSF (elliptical Gaussian, sometimes with a defocus disk), illumination, saturation, noise, dust, lens distortion and JPEG. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 399 (80 %) | 453 (91 %) | 29 (6 %) | 15 | 0.86 | -0.03 |
| Matched filter | 500 | 299 (60 %) | 337 (67 %) | 90 (18 %) | 66 | 4.65 | -4.38 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 447 | 361 (81 %) | 408 (91 %) | 26 (6 %) | 10 | 0.86 | +0.05 |
| Matched filter | 447 | 276 (62 %) | 312 (70 %) | 81 (18 %) | 47 | 4.51 | -4.27 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 310 |
| Only registration right | 143 |
| Only matched filter right | 27 |
| Both wrong | 20 |
| Same answer from both | 298, of which exactly right 267 (90 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 22892 | -0.17 % | 0.24 % | 1.88 % | 3.70 % | 0.93 % | 14 s |
| Matched filter | 17706 | -0.09 % | 0.30 % | 8.70 % | 10.07 % | 0.51 % | 24 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Pixel size at sample**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2.5 µm/px | 201 | 83 % / 93 % / 3 % | 53 % / 57 % / 25 % |
| < 1 µm/px | 36 | 92 % / 92 % / 6 % | 58 % / 58 % / 28 % |
| ≥ 2.5 µm/px | 263 | 76 % / 89 % / 8 % | 65 % / 76 % / 11 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 186 | 84 % / 92 % / 5 % | 67 % / 74 % / 16 % |
| < 2 px | 129 | 64 % / 91 % / 6 % | 58 % / 74 % / 18 % |
| ≥ 4 px | 185 | 86 % / 89 % / 6 % | 54 % / 56 % / 20 % |

**Blur σ (major axis)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2 px | 196 | 82 % / 89 % / 7 % | 65 % / 71 % / 17 % |
| < 1 px | 131 | 66 % / 90 % / 6 % | 56 % / 72 % / 21 % |
| ≥ 2 px | 173 | 88 % / 92 % / 5 % | 57 % / 60 % / 17 % |

**Blur shape**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| defocus disk | 145 | 80 % / 90 % / 6 % | 54 % / 61 % / 20 % |
| elliptical | 149 | 82 % / 91 % / 5 % | 66 % / 72 % / 19 % |
| round | 206 | 78 % / 91 % / 7 % | 59 % / 68 % / 16 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 201 | 82 % / 90 % / 7 % | 55 % / 63 % / 22 % |
| within 10° of square | 299 | 78 % / 91 % / 5 % | 63 % / 71 % / 15 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 253 | 80 % / 87 % / 8 % | 59 % / 66 % / 17 % |
| yes | 247 | 80 % / 94 % / 4 % | 61 % / 68 % / 19 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 335 | 81 % / 91 % / 6 % | 75 % / 84 % / 2 % |
| dark-bars | 165 | 78 % / 90 % / 6 % | 28 % / 35 % / 50 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 82 | 85 % / 90 % / 5 % | 63 % / 67 % / 16 % |
| 16-bit PNG | 109 | 78 % / 94 % / 4 % | 61 % / 72 % / 18 % |
| 8-bit PNG | 224 | 80 % / 89 % / 8 % | 58 % / 65 % / 20 % |
| JPEG | 85 | 75 % / 91 % / 4 % | 59 % / 68 % / 15 % |

**Saturation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| clipped | 226 | 80 % / 91 % / 6 % | 65 % / 73 % / 13 % |
| not clipped | 274 | 80 % / 90 % / 5 % | 55 % / 63 % / 22 % |

**Lens distortion**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < 1 % | 314 | 80 % / 91 % / 5 % | 65 % / 73 % / 16 % |
| |k1| ≥ 1 % | 186 | 79 % / 90 % / 6 % | 51 % / 58 % / 22 % |

**Dust / fibres**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 152 | 76 % / 89 % / 7 % | 59 % / 68 % / 12 % |
| yes | 348 | 81 % / 91 % / 5 % | 60 % / 67 % / 20 % |

**Image size**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| > 2048 px wide | 160 | 86 % / 89 % / 8 % | 63 % / 67 % / 24 % |
| ≤ 1024 px wide | 56 | 71 % / 80 % / 11 % | 39 % / 45 % / 14 % |
| ≤ 2048 px wide | 284 | 78 % / 93 % / 4 % | 62 % / 72 % / 15 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 83 | 82 % / 90 % / 5 % | 41 % / 45 % / 16 % |
| < 12 | 12 | 33 % / 33 % / 25 % | 0 % / 0 % / 8 % |
| ≥ 24 | 405 | 81 % / 92 % / 5 % | 65 % / 74 % / 19 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 53 | 72 % / 85 % / 6 % | 43 % / 47 % / 17 % |
| yes | 447 | 81 % / 91 % / 6 % | 62 % / 70 % / 18 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 52 | rs_0005.jpg (G7E1→G6E6), rs_0006.png (G6E3→G6E2), rs_0025.jpg (G4E6→G4E5), rs_0028.png (G6E1→G5E6) |
| off by 2 groups (the self-similar nesting) | 16 | rs_0001.jpg (G4E2→G6E2), rs_0082.png (G3E6→G5E6), rs_0090.png (G5E6→G7E5), rs_0122.png (G7E6→G5E6) |
| off by another whole group or more | 13 | rs_0009.png (G6E2→G7E6), rs_0045.png (G6E5→G7E6), rs_0078.png (G6E3→G7E6), rs_0094.jpg (G5E5→G2E6) |
| no answer: no element of the template lands inside the image | 6 | rs_0039.png (G3E4→none), rs_0072.png (G4E6→none), rs_0086.jpg (G5E5→none), rs_0121.png (G5E1→none) |
| no answer: not located | 5 | rs_0029.png (G6E2→none), rs_0034.jpg (G6E6→none), rs_0056.jpg (G6E5→none), rs_0116.jpg (G5E3→none) |
| other small error (2–5 elements, or +1) | 5 | rs_0113.png (G7E1→G7E2), rs_0138.png (G7E1→G7E6), rs_0202.jpg (G3E5→G4E4), rs_0260.png (G4E4→G4E6) |
| no answer: the coarsest element in view already fails | 4 | rs_0065.png (G4E6→none), rs_0097.png (G5E6→none), rs_0211.png (G7E6→none), rs_0376.png (G4E5→none) |

Its warning that another pose fits almost as well flags 11 of the 29 group-level errors, and fires on 8 of the 453 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| off by another whole group or more | 71 | rs_0006.png (G6E3→G5E2), rs_0032.png (G6E2→G2E2), rs_0042.png (G6E3→G2E3), rs_0046.png (G6E6→G5E6) |
| crash: Could not identify groups from the layout; please pass --pixel | 45 | rs_0003.png (G6E6→crash), rs_0044.png (G6E6→crash), rs_0070.png (G4E5→crash), rs_0072.png (G4E6→crash) |
| one element coarser | 36 | rs_0005.jpg (G7E1→G6E6), rs_0009.png (G6E2→G6E1), rs_0028.png (G6E1→G5E6), rs_0056.jpg (G6E5→G6E4) |
| off by 2 groups (the self-similar nesting) | 19 | rs_0007.png (G5E5→G3E5), rs_0025.jpg (G4E6→G6E5), rs_0078.png (G6E3→G4E3), rs_0115.png (G4E6→G2E6) |
| no answer | 12 | rs_0002.png (G5E1→none), rs_0015.png (G6E3→none), rs_0029.png (G6E2→none), rs_0135.png (G7E1→none) |
| other small error (2–5 elements, or +1) | 9 | rs_0040.png (G7E4→G7E2), rs_0082.png (G3E6→G4E1), rs_0120.png (G6E2→G5E6), rs_0223.png (G7E5→G6E6) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 7 | rs_0048.png (G7E1→crash), rs_0204.png (G4E3→crash), rs_0244.jpg (G5E2→crash), rs_0269.jpg (G5E2→crash) |
| crash: Too few bar sets detected - is this a USAF target image? | 2 | rs_0039.png (G3E4→crash), rs_0121.png (G5E1→crash) |

