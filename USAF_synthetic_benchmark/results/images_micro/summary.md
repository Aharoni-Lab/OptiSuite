# Synthetic microscopy USAF benchmark (aberrated optics)

500 images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, natural (cos⁴) and mechanical (cat's-eye) vignetting, white or one-colour light, plus the camera, framing, noise, dust, distortion and JPEG of the first set. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 368 (74 %) | 444 (89 %) | 22 (4 %) | 8 | 0.86 | -0.26 |
| Matched filter | 500 | 318 (64 %) | 383 (77 %) | 63 (13 %) | 28 | 2.39 | -0.86 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 426 | 312 (73 %) | 383 (90 %) | 16 (4 %) | 5 | 0.78 | -0.11 |
| Matched filter | 426 | 271 (64 %) | 332 (78 %) | 47 (11 %) | 23 | 2.22 | -0.99 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 362 |
| Only registration right | 82 |
| Only matched filter right | 21 |
| Both wrong | 35 |
| Same answer from both | 352, of which exactly right 287 (82 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 19264 | -0.02 % | 0.47 % | 1.97 % | 3.51 % | 1.11 % | 14 s |
| Matched filter | 16358 | +0.18 % | 0.44 % | 1.86 % | 3.06 % | 0.71 % | 23 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 207 | 71 % / 89 % / 3 % | 57 % / 74 % / 12 % |
| < 1.5 px | 114 | 71 % / 85 % / 6 % | 70 % / 82 % / 10 % |
| ≥ 4 px | 179 | 79 % / 91 % / 4 % | 67 % / 75 % / 15 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 144 | 77 % / 93 % / 3 % | 73 % / 88 % / 7 % |
| < 2 px | 78 | 71 % / 92 % / 4 % | 68 % / 88 % / 8 % |
| ≥ 4 px | 278 | 73 % / 86 % / 5 % | 58 % / 68 % / 17 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 71 | 79 % / 94 % / 3 % | 68 % / 83 % / 14 % |
| coma | 49 | 84 % / 94 % / 2 % | 59 % / 73 % / 16 % |
| defocus | 7 | 100 % / 100 % / 0 % | 86 % / 86 % / 14 % |
| field curvature | 183 | 74 % / 87 % / 6 % | 69 % / 78 % / 10 % |
| none ≥ ¼ wave | 21 | 81 % / 90 % / 0 % | 81 % / 90 % / 5 % |
| spherical | 169 | 66 % / 86 % / 5 % | 54 % / 71 % / 15 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 290 | 76 % / 90 % / 4 % | 64 % / 77 % / 15 % |
| ½–1 | 113 | 68 % / 90 % / 4 % | 58 % / 75 % / 12 % |
| ≥ 1 | 97 | 73 % / 85 % / 5 % | 68 % / 77 % / 6 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 385 | 74 % / 88 % / 5 % | 65 % / 76 % / 12 % |
| ≥ ½ | 115 | 72 % / 92 % / 3 % | 59 % / 77 % / 13 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 414 | 73 % / 88 % / 5 % | 64 % / 77 % / 13 % |
| ≥ ½ | 86 | 77 % / 92 % / 1 % | 62 % / 77 % / 10 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 272 | 81 % / 92 % / 4 % | 73 % / 83 % / 11 % |
| ≥ ½ | 228 | 64 % / 85 % / 5 % | 53 % / 69 % / 14 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 143 | 72 % / 87 % / 6 % | 59 % / 73 % / 15 % |
| yes | 357 | 74 % / 90 % / 4 % | 66 % / 78 % / 12 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one colour | 222 | 73 % / 88 % / 5 % | 62 % / 74 % / 15 % |
| white | 278 | 74 % / 90 % / 4 % | 65 % / 78 % / 11 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 182 | 76 % / 91 % / 2 % | 64 % / 75 % / 15 % |
| within 10° of square | 318 | 72 % / 87 % / 6 % | 63 % / 78 % / 11 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 270 | 73 % / 87 % / 5 % | 63 % / 77 % / 13 % |
| yes | 230 | 74 % / 91 % / 3 % | 65 % / 77 % / 12 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 257 | 72 % / 88 % / 4 % | 62 % / 77 % / 11 % |
| dark-bars | 243 | 75 % / 90 % / 5 % | 65 % / 77 % / 14 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 85 | 73 % / 87 % / 7 % | 72 % / 82 % / 11 % |
| 16-bit PNG | 95 | 75 % / 91 % / 4 % | 62 % / 75 % / 15 % |
| 8-bit PNG | 235 | 75 % / 89 % / 4 % | 63 % / 76 % / 12 % |
| JPEG | 85 | 69 % / 88 % / 4 % | 58 % / 75 % / 13 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 180 | 78 % / 93 % / 1 % | 67 % / 80 % / 12 % |
| < 12 | 55 | 56 % / 62 % / 24 % | 49 % / 53 % / 24 % |
| ≥ 24 | 265 | 74 % / 91 % / 3 % | 65 % / 79 % / 11 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 74 | 76 % / 82 % / 8 % | 64 % / 69 % / 22 % |
| yes | 426 | 73 % / 90 % / 4 % | 64 % / 78 % / 11 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 54 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G6E3), rm_0010.png (G7E1→G7E2), rm_0019.png (G6E5→G7E2) |
| one element coarser | 48 | rm_0004.jpg (G7E1→G6E6), rm_0012.png (G7E5→G7E4), rm_0026.png (G4E6→G4E5), rm_0038.png (G6E6→G6E5) |
| off by 2 groups (the self-similar nesting) | 14 | rm_0013.png (G7E2→G5E2), rm_0124.png (G4E6→G2E5), rm_0138.png (G5E6→G3E6), rm_0196.png (G7E6→G5E6) |
| off by another whole group or more | 8 | rm_0014.png (G5E6→G2E3), rm_0109.png (G6E2→G3E5), rm_0127.png (G7E4→G6E1), rm_0143.png (G7E4→G3E5) |
| no answer: not located | 6 | rm_0065.png (G6E2→none), rm_0133.png (G7E1→none), rm_0205.png (G6E2→none), rm_0236.png (G4E4→none) |
| no answer: no element of the template lands inside the image | 1 | rm_0395.jpg (G6E1→none) |
| no answer: the coarsest element in view already fails | 1 | rm_0456.png (G5E5→none) |

Its warning that another pose fits almost as well flags 11 of the 22 group-level errors, and fires on 28 of the 444 reads within one element.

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

