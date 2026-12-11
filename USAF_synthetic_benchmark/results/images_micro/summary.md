# Synthetic microscopy USAF benchmark (aberrated optics)

500 images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, natural (cos⁴) and mechanical (cat's-eye) vignetting, white or one-colour light, plus the camera, framing, noise, dust, distortion and JPEG of the first set. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 345 (69 %) | 419 (84 %) | 39 (8 %) | 18 | 1.31 | -0.52 |
| Matched filter | 500 | 318 (64 %) | 383 (77 %) | 63 (13 %) | 28 | 2.39 | -0.86 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 426 | 294 (69 %) | 364 (85 %) | 30 (7 %) | 12 | 1.20 | -0.31 |
| Matched filter | 426 | 271 (64 %) | 332 (78 %) | 47 (11 %) | 23 | 2.22 | -0.99 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 348 |
| Only registration right | 71 |
| Only matched filter right | 35 |
| Both wrong | 46 |
| Same answer from both | 340, of which exactly right 274 (81 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 18430 | +0.01 % | 0.47 % | 1.97 % | 3.63 % | 1.14 % | 16 s |
| Matched filter | 16358 | +0.18 % | 0.44 % | 1.86 % | 3.06 % | 0.71 % | 23 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 207 | 68 % / 85 % / 5 % | 57 % / 74 % / 12 % |
| < 1.5 px | 114 | 63 % / 77 % / 11 % | 70 % / 82 % / 10 % |
| ≥ 4 px | 179 | 74 % / 87 % / 8 % | 67 % / 75 % / 15 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 144 | 72 % / 87 % / 7 % | 73 % / 88 % / 7 % |
| < 2 px | 78 | 65 % / 87 % / 10 % | 68 % / 88 % / 8 % |
| ≥ 4 px | 278 | 69 % / 81 % / 8 % | 58 % / 68 % / 17 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 71 | 72 % / 86 % / 10 % | 68 % / 83 % / 14 % |
| coma | 49 | 84 % / 94 % / 2 % | 59 % / 73 % / 16 % |
| defocus | 7 | 100 % / 100 % / 0 % | 86 % / 86 % / 14 % |
| field curvature | 183 | 69 % / 81 % / 9 % | 69 % / 78 % / 10 % |
| none ≥ ¼ wave | 21 | 81 % / 90 % / 5 % | 81 % / 90 % / 5 % |
| spherical | 169 | 60 % / 81 % / 8 % | 54 % / 71 % / 15 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 290 | 71 % / 85 % / 8 % | 64 % / 77 % / 15 % |
| ½–1 | 113 | 65 % / 86 % / 6 % | 58 % / 75 % / 12 % |
| ≥ 1 | 97 | 67 % / 78 % / 9 % | 68 % / 77 % / 6 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 385 | 69 % / 83 % / 9 % | 65 % / 76 % / 12 % |
| ≥ ½ | 115 | 68 % / 87 % / 4 % | 59 % / 77 % / 13 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 414 | 68 % / 83 % / 8 % | 64 % / 77 % / 13 % |
| ≥ ½ | 86 | 72 % / 87 % / 5 % | 62 % / 77 % / 10 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 272 | 77 % / 87 % / 8 % | 73 % / 83 % / 11 % |
| ≥ ½ | 228 | 60 % / 80 % / 8 % | 53 % / 69 % / 14 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 143 | 66 % / 80 % / 10 % | 59 % / 73 % / 15 % |
| yes | 357 | 70 % / 85 % / 7 % | 66 % / 78 % / 12 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one colour | 222 | 68 % / 82 % / 8 % | 62 % / 74 % / 15 % |
| white | 278 | 69 % / 85 % / 8 % | 65 % / 78 % / 11 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 182 | 69 % / 83 % / 6 % | 64 % / 75 % / 15 % |
| within 10° of square | 318 | 69 % / 84 % / 9 % | 63 % / 78 % / 11 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 270 | 70 % / 83 % / 7 % | 63 % / 77 % / 13 % |
| yes | 230 | 68 % / 85 % / 8 % | 65 % / 77 % / 12 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 257 | 70 % / 86 % / 5 % | 62 % / 77 % / 11 % |
| dark-bars | 243 | 68 % / 82 % / 11 % | 65 % / 77 % / 14 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 85 | 71 % / 84 % / 8 % | 72 % / 82 % / 11 % |
| 16-bit PNG | 95 | 68 % / 83 % / 9 % | 62 % / 75 % / 15 % |
| 8-bit PNG | 235 | 69 % / 83 % / 8 % | 63 % / 76 % / 12 % |
| JPEG | 85 | 67 % / 86 % / 5 % | 58 % / 75 % / 13 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 180 | 73 % / 88 % / 5 % | 67 % / 80 % / 12 % |
| < 12 | 55 | 47 % / 51 % / 25 % | 49 % / 53 % / 24 % |
| ≥ 24 | 265 | 71 % / 88 % / 6 % | 65 % / 79 % / 11 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 74 | 69 % / 74 % / 12 % | 64 % / 69 % / 22 % |
| yes | 426 | 69 % / 85 % / 7 % | 64 % / 78 % / 11 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 52 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G6E3), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| one element coarser | 46 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0026.png (G4E6→G4E5), rm_0040.png (G7E1→G6E6) |
| off by 2 groups (the self-similar nesting) | 28 | rm_0038.png (G6E6→G4E6), rm_0081.png (G2E4→G4E4), rm_0124.png (G4E6→G2E5), rm_0131.png (G6E3→G4E3) |
| off by another whole group or more | 11 | rm_0014.png (G5E6→G2E3), rm_0039.png (G7E1→G4E3), rm_0109.png (G6E2→G3E5), rm_0127.png (G7E4→G6E1) |
| no answer: the coarsest element in view already fails | 9 | rm_0013.png (G7E2→none), rm_0101.png (G7E6→none), rm_0141.png (G6E3→none), rm_0201.png (G5E3→none) |
| no answer: not located | 7 | rm_0065.png (G6E2→none), rm_0133.png (G7E1→none), rm_0205.png (G6E2→none), rm_0236.png (G4E4→none) |
| no answer: no element of the template lands inside the image | 2 | rm_0343.png (G5E5→none), rm_0395.jpg (G6E1→none) |

Its warning that another pose fits almost as well flags 23 of the 39 group-level errors, and fires on 12 of the 419 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 63 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G5E6), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| off by another whole group or more | 34 | rm_0026.png (G4E6→G0E6), rm_0038.png (G6E6→G2E6), rm_0039.png (G7E1→G3E3), rm_0045.png (G7E3→G6E1) |
| off by 2 groups (the self-similar nesting) | 29 | rm_0005.png (G3E1→G1E1), rm_0014.png (G5E6→G7E6), rm_0041.png (G4E5→G6E5), rm_0066.jpg (G3E4→G1E4) |
| one element coarser | 28 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0053.png (G6E3→G6E2), rm_0055.jpg (G6E3→G6E2) |
| crash: Could not identify groups from the layout; please pass --pixel | 13 | rm_0013.png (G7E2→crash), rm_0015.png (G6E4→crash), rm_0049.jpg (G6E6→crash), rm_0112.png (G7E3→crash) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 8 | rm_0017.png (G5E2→crash), rm_0174.png (G5E1→crash), rm_0260.jpg (G4E2→crash), rm_0338.jpg (G7E5→crash) |
| no answer | 7 | rm_0048.png (G7E4→none), rm_0093.jpg (G4E5→none), rm_0148.png (G4E5→none), rm_0354.png (G3E4→none) |

