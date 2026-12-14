# Realistic synthetic USAF benchmark

500 images from `make_realistic.py` (seed 20261210 + index): random camera, magnification, rotation, mirror, framing, polarity, PSF (elliptical Gaussian, sometimes with a defocus disk), illumination, saturation, noise, dust, lens distortion and JPEG. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 452 (90 %) | 487 (97 %) | 5 (1 %) | 5 | 0.20 | -0.09 |
| Matched filter | 500 | 408 (82 %) | 440 (88 %) | 22 (4 %) | 25 | 0.63 | -0.16 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 447 | 406 (91 %) | 439 (98 %) | 2 (0 %) | 3 | 0.15 | -0.08 |
| Matched filter | 447 | 370 (83 %) | 401 (90 %) | 16 (4 %) | 20 | 0.53 | -0.17 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 434 |
| Only registration right | 53 |
| Only matched filter right | 6 |
| Both wrong | 7 |
| Same answer from both | 419, of which exactly right 396 (95 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 24502 | -0.23 % | 0.23 % | 1.59 % | 2.57 % | 0.87 % | 20 s |
| Matched filter | 22386 | -0.04 % | 0.20 % | 2.03 % | 3.56 % | 0.40 % | 27 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Pixel size at sample**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2.5 µm/px | 201 | 91 % / 97 % / 1 % | 80 % / 85 % / 4 % |
| < 1 µm/px | 36 | 94 % / 94 % / 3 % | 89 % / 89 % / 3 % |
| ≥ 2.5 µm/px | 263 | 90 % / 98 % / 1 % | 82 % / 90 % / 5 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 186 | 92 % / 99 % / 0 % | 85 % / 92 % / 2 % |
| < 2 px | 129 | 85 % / 97 % / 0 % | 80 % / 89 % / 5 % |
| ≥ 4 px | 185 | 92 % / 96 % / 3 % | 79 % / 83 % / 6 % |

**Blur σ (major axis)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1–2 px | 196 | 93 % / 98 % / 1 % | 85 % / 90 % / 5 % |
| < 1 px | 131 | 85 % / 96 % / 1 % | 80 % / 89 % / 4 % |
| ≥ 2 px | 173 | 92 % / 98 % / 2 % | 79 % / 84 % / 5 % |

**Blur shape**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| defocus disk | 145 | 90 % / 98 % / 1 % | 78 % / 86 % / 3 % |
| elliptical | 149 | 93 % / 97 % / 1 % | 88 % / 92 % / 4 % |
| round | 206 | 89 % / 98 % / 1 % | 80 % / 86 % / 6 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 201 | 92 % / 97 % / 0 % | 82 % / 88 % / 5 % |
| within 10° of square | 299 | 90 % / 98 % / 1 % | 82 % / 88 % / 4 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 253 | 91 % / 96 % / 2 % | 79 % / 85 % / 6 % |
| yes | 247 | 90 % / 98 % / 0 % | 85 % / 91 % / 3 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 335 | 91 % / 98 % / 1 % | 84 % / 89 % / 4 % |
| dark-bars | 165 | 89 % / 97 % / 1 % | 78 % / 86 % / 6 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 82 | 96 % / 99 % / 0 % | 83 % / 88 % / 1 % |
| 16-bit PNG | 109 | 90 % / 96 % / 0 % | 83 % / 90 % / 4 % |
| 8-bit PNG | 224 | 90 % / 97 % / 2 % | 83 % / 88 % / 5 % |
| JPEG | 85 | 87 % / 99 % / 0 % | 75 % / 86 % / 6 % |

**Saturation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| clipped | 226 | 92 % / 98 % / 1 % | 83 % / 88 % / 4 % |
| not clipped | 274 | 89 % / 97 % / 1 % | 80 % / 88 % / 5 % |

**Lens distortion**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < 1 % | 314 | 91 % / 98 % / 1 % | 84 % / 92 % / 2 % |
| |k1| ≥ 1 % | 186 | 89 % / 96 % / 2 % | 77 % / 82 % / 9 % |

**Dust / fibres**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 152 | 86 % / 98 % / 1 % | 74 % / 83 % / 6 % |
| yes | 348 | 92 % / 97 % / 1 % | 85 % / 90 % / 4 % |

**Image size**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| > 2048 px wide | 160 | 95 % / 98 % / 1 % | 89 % / 92 % / 2 % |
| ≤ 1024 px wide | 56 | 86 % / 91 % / 4 % | 73 % / 73 % / 11 % |
| ≤ 2048 px wide | 284 | 89 % / 98 % / 0 % | 79 % / 89 % / 4 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 83 | 90 % / 95 % / 1 % | 72 % / 76 % / 7 % |
| < 12 | 12 | 42 % / 50 % / 25 % | 25 % / 25 % / 42 % |
| ≥ 24 | 405 | 92 % / 99 % / 0 % | 85 % / 92 % / 3 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 53 | 87 % / 91 % / 6 % | 72 % / 74 % / 11 % |
| yes | 447 | 91 % / 98 % / 0 % | 83 % / 90 % / 4 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 30 | rs_0005.jpg (G7E1→G6E6), rs_0025.jpg (G4E6→G4E5), rs_0028.png (G6E1→G5E6), rs_0056.jpg (G6E5→G6E4) |
| other small error (2–5 elements, or +1) | 8 | rs_0033.png (G7E3→G7E4), rs_0113.png (G7E1→G7E2), rs_0132.png (G7E1→G7E4), rs_0138.png (G7E1→G7E6) |
| no answer: no element of the template lands inside the image | 5 | rs_0039.png (G3E4→none), rs_0086.jpg (G5E5→none), rs_0121.png (G5E1→none), rs_0221.png (G7E5→none) |
| off by another whole group or more | 3 | rs_0195.png (G5E2→G2E5), rs_0384.png (G6E6→G5E6), rs_0412.png (G5E4→G4E1) |
| off by 2 groups (the self-similar nesting) | 2 | rs_0072.png (G4E6→G6E6), rs_0242.png (G6E6→G4E6) |

Its warning that another pose fits almost as well flags 2 of the 5 group-level errors, and fires on 9 of the 487 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| one element coarser | 29 | rs_0005.jpg (G7E1→G6E6), rs_0025.jpg (G4E6→G4E5), rs_0028.png (G6E1→G5E6), rs_0056.jpg (G6E5→G6E4) |
| other small error (2–5 elements, or +1) | 16 | rs_0033.png (G7E3→G7E5), rs_0040.png (G7E4→G7E2), rs_0072.png (G4E6→G4E4), rs_0082.png (G3E6→G4E1) |
| off by 2 groups (the self-similar nesting) | 13 | rs_0003.png (G6E6→G4E6), rs_0080.jpg (G6E6→G4E6), rs_0084.png (G4E4→G6E4), rs_0104.png (G6E6→G4E6) |
| off by another whole group or more | 9 | rs_0006.png (G6E3→G5E2), rs_0046.png (G6E6→G5E6), rs_0132.png (G7E1→G5E6), rs_0135.png (G7E1→G6E1) |
| no answer | 8 | rs_0002.png (G5E1→none), rs_0015.png (G6E3→none), rs_0029.png (G6E2→none), rs_0144.png (G6E6→none) |
| crash: Could not identify groups from the layout; please pass --pixel | 8 | rs_0079.png (G7E1→crash), rs_0086.jpg (G5E5→crash), rs_0099.png (G3E4→crash), rs_0166.jpg (G5E4→crash) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 7 | rs_0048.png (G7E1→crash), rs_0204.png (G4E3→crash), rs_0244.jpg (G5E2→crash), rs_0269.jpg (G5E2→crash) |
| crash: Too few bar sets detected - is this a USAF target image? | 2 | rs_0039.png (G3E4→crash), rs_0121.png (G5E1→crash) |

