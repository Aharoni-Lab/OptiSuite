# Synthetic microscopy USAF benchmark (aberrated optics)

500 images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, natural (cos⁴) and mechanical (cat's-eye) vignetting, white or one-colour light, plus the camera, framing, noise, dust, distortion and JPEG of the first set. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 378 (76 %) | 450 (90 %) | 15 (3 %) | 8 | 0.71 | -0.18 |
| Matched filter | 500 | 334 (67 %) | 401 (80 %) | 45 (9 %) | 28 | 1.43 | +0.00 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 426 | 321 (75 %) | 389 (91 %) | 9 (2 %) | 5 | 0.60 | -0.02 |
| Matched filter | 426 | 285 (67 %) | 348 (82 %) | 31 (7 %) | 23 | 1.20 | -0.09 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 387 |
| Only registration right | 63 |
| Only matched filter right | 14 |
| Both wrong | 36 |
| Same answer from both | 396, of which exactly right 317 (80 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 19512 | +0.09 % | 0.46 % | 1.81 % | 3.02 % | 1.09 % | 16 s |
| Matched filter | 17214 | +0.18 % | 0.44 % | 1.85 % | 2.98 % | 0.66 % | 22 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 207 | 71 % / 89 % / 2 % | 60 % / 78 % / 8 % |
| < 1.5 px | 114 | 75 % / 88 % / 4 % | 71 % / 83 % / 9 % |
| ≥ 4 px | 179 | 82 % / 93 % / 3 % | 72 % / 80 % / 10 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 144 | 78 % / 93 % / 1 % | 75 % / 90 % / 4 % |
| < 2 px | 78 | 73 % / 96 % / 1 % | 69 % / 90 % / 6 % |
| ≥ 4 px | 278 | 75 % / 87 % / 4 % | 62 % / 72 % / 12 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 71 | 82 % / 96 % / 3 % | 70 % / 87 % / 10 % |
| coma | 49 | 80 % / 96 % / 0 % | 63 % / 78 % / 12 % |
| defocus | 7 | 100 % / 100 % / 0 % | 86 % / 86 % / 14 % |
| field curvature | 183 | 77 % / 87 % / 4 % | 72 % / 81 % / 7 % |
| none ≥ ¼ wave | 21 | 81 % / 90 % / 0 % | 81 % / 90 % / 5 % |
| spherical | 169 | 69 % / 88 % / 3 % | 58 % / 76 % / 10 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 290 | 78 % / 91 % / 3 % | 68 % / 81 % / 11 % |
| ½–1 | 113 | 70 % / 90 % / 3 % | 63 % / 80 % / 8 % |
| ≥ 1 | 97 | 76 % / 86 % / 3 % | 69 % / 78 % / 5 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 385 | 76 % / 89 % / 3 % | 68 % / 79 % / 9 % |
| ≥ ½ | 115 | 73 % / 92 % / 3 % | 63 % / 83 % / 8 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 414 | 75 % / 89 % / 4 % | 67 % / 80 % / 10 % |
| ≥ ½ | 86 | 77 % / 93 % / 0 % | 66 % / 81 % / 6 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 272 | 83 % / 93 % / 3 % | 76 % / 86 % / 8 % |
| ≥ ½ | 228 | 67 % / 86 % / 4 % | 56 % / 74 % / 10 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 143 | 71 % / 89 % / 5 % | 64 % / 79 % / 9 % |
| yes | 357 | 77 % / 90 % / 2 % | 68 % / 81 % / 9 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one colour | 222 | 75 % / 88 % / 5 % | 65 % / 78 % / 11 % |
| white | 278 | 76 % / 92 % / 2 % | 68 % / 82 % / 7 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 182 | 77 % / 91 % / 2 % | 67 % / 79 % / 11 % |
| within 10° of square | 318 | 75 % / 89 % / 4 % | 67 % / 81 % / 8 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 270 | 74 % / 88 % / 3 % | 65 % / 79 % / 10 % |
| yes | 230 | 77 % / 92 % / 3 % | 69 % / 81 % / 7 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 257 | 73 % / 88 % / 3 % | 64 % / 79 % / 9 % |
| dark-bars | 243 | 79 % / 92 % / 3 % | 70 % / 81 % / 9 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 85 | 81 % / 89 % / 5 % | 75 % / 86 % / 7 % |
| 16-bit PNG | 95 | 75 % / 91 % / 4 % | 64 % / 77 % / 13 % |
| 8-bit PNG | 235 | 76 % / 90 % / 3 % | 66 % / 80 % / 9 % |
| JPEG | 85 | 71 % / 91 % / 1 % | 62 % / 80 % / 8 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 180 | 78 % / 93 % / 1 % | 69 % / 83 % / 9 % |
| < 12 | 55 | 58 % / 64 % / 22 % | 49 % / 53 % / 24 % |
| ≥ 24 | 265 | 78 % / 93 % / 0 % | 69 % / 84 % / 6 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 74 | 77 % / 82 % / 8 % | 66 % / 72 % / 19 % |
| yes | 426 | 75 % / 91 % / 2 % | 67 % / 82 % / 7 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 65 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G6E3), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| one element coarser | 34 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0035.jpg (G6E5→G6E4), rm_0053.png (G6E3→G6E2) |
| off by 2 groups (the self-similar nesting) | 10 | rm_0013.png (G7E2→G5E2), rm_0124.png (G4E6→G2E5), rm_0138.png (G5E6→G3E6), rm_0196.png (G7E6→G5E6) |
| no answer: not located | 6 | rm_0065.png (G6E2→none), rm_0133.png (G7E1→none), rm_0205.png (G6E2→none), rm_0236.png (G4E4→none) |
| off by another whole group or more | 5 | rm_0014.png (G5E6→G2E3), rm_0109.png (G6E2→G3E5), rm_0143.png (G7E4→G3E5), rm_0189.png (G7E4→G6E1) |
| no answer: no element of the template lands inside the image | 1 | rm_0395.jpg (G6E1→none) |
| no answer: the coarsest element in view already fails | 1 | rm_0456.png (G5E5→none) |

Its warning that another pose fits almost as well flags 10 of the 15 group-level errors, and fires on 18 of the 450 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 63 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G5E6), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| one element coarser | 30 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0053.png (G6E3→G6E2), rm_0055.jpg (G6E3→G6E2) |
| off by 2 groups (the self-similar nesting) | 25 | rm_0014.png (G5E6→G7E6), rm_0038.png (G6E6→G4E6), rm_0041.png (G4E5→G6E5), rm_0073.jpg (G2E1→G4E1) |
| off by another whole group or more | 20 | rm_0039.png (G7E1→G3E3), rm_0045.png (G7E3→G6E1), rm_0088.png (G3E5→G7E5), rm_0106.jpg (G5E4→G4E2) |
| crash: Could not identify groups from the layout; please pass --pixel | 13 | rm_0013.png (G7E2→crash), rm_0015.png (G6E4→crash), rm_0049.jpg (G6E6→crash), rm_0112.png (G7E3→crash) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 8 | rm_0017.png (G5E2→crash), rm_0174.png (G5E1→crash), rm_0260.jpg (G4E2→crash), rm_0338.jpg (G7E5→crash) |
| no answer | 7 | rm_0048.png (G7E4→none), rm_0093.jpg (G4E5→none), rm_0148.png (G4E5→none), rm_0354.png (G3E4→none) |

