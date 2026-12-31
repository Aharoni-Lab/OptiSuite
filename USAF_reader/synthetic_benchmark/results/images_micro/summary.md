# Synthetic microscopy USAF benchmark (aberrated optics)

500 images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, natural (cos⁴) and mechanical (cat's-eye) vignetting, white or one-color light, plus the camera, framing, noise, dust, distortion and JPEG of the first set. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

### All images

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 500 | 421 (84 %) | 474 (95 %) | 10 (2 %) | 7 | 0.42 | -0.07 |
| Matched filter | 500 | 407 (81 %) | 458 (92 %) | 15 (3 %) | 22 | 0.53 | +0.43 |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 426 | 358 (84 %) | 409 (96 %) | 6 (1 %) | 4 | 0.35 | +0.02 |
| Matched filter | 426 | 345 (81 %) | 394 (92 %) | 10 (2 %) | 17 | 0.47 | +0.37 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 445 |
| Only registration right | 29 |
| Only matched filter right | 13 |
| Both wrong | 13 |
| Same answer from both | 444, of which exactly right 392 (88 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 20314 | +0.22 % | 0.33 % | 1.78 % | 3.10 % | 1.07 % | 18 s |
| Matched filter | 19626 | +0.24 % | 0.28 % | 1.72 % | 2.98 % | 0.64 % | 24 s |

Times are wall time per read with 10 reads running at once on a 14-core laptop, so slower than on an idle machine.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 207 | 82 % / 94 % / 2 % | 78 % / 91 % / 2 % |
| < 1.5 px | 114 | 81 % / 96 % / 2 % | 79 % / 94 % / 4 % |
| ≥ 4 px | 179 | 89 % / 95 % / 2 % | 87 % / 91 % / 3 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 144 | 87 % / 98 % / 1 % | 88 % / 97 % / 1 % |
| < 2 px | 78 | 77 % / 99 % / 0 % | 76 % / 97 % / 0 % |
| ≥ 4 px | 278 | 85 % / 92 % / 3 % | 80 % / 87 % / 5 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 71 | 89 % / 99 % / 1 % | 86 % / 97 % / 0 % |
| coma | 49 | 86 % / 96 % / 0 % | 88 % / 94 % / 0 % |
| defocus | 7 | 100 % / 100 % / 0 % | 100 % / 100 % / 0 % |
| field curvature | 183 | 85 % / 95 % / 3 % | 84 % / 92 % / 3 % |
| none ≥ ¼ wave | 21 | 90 % / 100 % / 0 % | 90 % / 100 % / 0 % |
| spherical | 169 | 80 % / 92 % / 2 % | 73 % / 87 % / 6 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 290 | 84 % / 94 % / 2 % | 83 % / 91 % / 3 % |
| ½–1 | 113 | 85 % / 97 % / 0 % | 79 % / 93 % / 3 % |
| ≥ 1 | 97 | 82 % / 94 % / 3 % | 80 % / 91 % / 2 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 385 | 84 % / 95 % / 2 % | 82 % / 92 % / 2 % |
| ≥ ½ | 115 | 85 % / 96 % / 2 % | 78 % / 89 % / 5 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 414 | 84 % / 95 % / 2 % | 81 % / 92 % / 3 % |
| ≥ ½ | 86 | 86 % / 95 % / 1 % | 85 % / 92 % / 3 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 272 | 89 % / 97 % / 1 % | 89 % / 96 % / 1 % |
| ≥ ½ | 228 | 79 % / 93 % / 3 % | 73 % / 87 % / 6 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 143 | 83 % / 94 % / 2 % | 77 % / 89 % / 3 % |
| yes | 357 | 85 % / 95 % / 2 % | 83 % / 93 % / 3 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one color | 222 | 83 % / 93 % / 4 % | 82 % / 93 % / 4 % |
| white | 278 | 85 % / 96 % / 1 % | 81 % / 90 % / 3 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 182 | 87 % / 96 % / 1 % | 81 % / 90 % / 5 % |
| within 10° of square | 318 | 82 % / 94 % / 3 % | 82 % / 92 % / 2 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 270 | 84 % / 94 % / 2 % | 83 % / 92 % / 4 % |
| yes | 230 | 84 % / 95 % / 2 % | 80 % / 91 % / 2 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 257 | 81 % / 93 % / 2 % | 79 % / 91 % / 4 % |
| dark-bars | 243 | 87 % / 97 % / 2 % | 84 % / 93 % / 2 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 85 | 87 % / 95 % / 4 % | 88 % / 96 % / 2 % |
| 16-bit PNG | 95 | 81 % / 94 % / 4 % | 74 % / 86 % / 6 % |
| 8-bit PNG | 235 | 85 % / 94 % / 1 % | 84 % / 93 % / 2 % |
| JPEG | 85 | 82 % / 96 % / 0 % | 76 % / 89 % / 2 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 180 | 86 % / 96 % / 1 % | 86 % / 95 % / 3 % |
| < 12 | 55 | 75 % / 80 % / 13 % | 71 % / 75 % / 7 % |
| ≥ 24 | 265 | 85 % / 97 % / 0 % | 80 % / 93 % / 2 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 74 | 85 % / 88 % / 5 % | 84 % / 86 % / 7 % |
| yes | 426 | 84 % / 96 % / 1 % | 81 % / 92 % / 2 % |

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 41 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G6E3), rm_0010.png (G7E1→G7E2), rm_0022.jpg (G6E4→G6E5) |
| one element coarser | 21 | rm_0004.jpg (G7E1→G6E6), rm_0055.jpg (G6E3→G6E2), rm_0064.png (G4E5→G4E4), rm_0074.png (G7E5→G7E4) |
| off by another whole group or more | 5 | rm_0014.png (G5E6→G2E3), rm_0109.png (G6E2→G7E6), rm_0143.png (G7E4→G3E5), rm_0189.png (G7E4→G6E1) |
| no answer: not located | 5 | rm_0065.png (G6E2→none), rm_0133.png (G7E1→none), rm_0236.png (G4E4→none), rm_0429.png (G4E1→none) |
| off by 2 groups (the self-similar nesting) | 5 | rm_0124.png (G4E6→G2E5), rm_0205.png (G6E2→G4E2), rm_0396.png (G4E3→G6E3), rm_0463.png (G3E3→G5E3) |
| no answer: no element of the template lands inside the image | 1 | rm_0395.jpg (G6E1→none) |
| no answer: the coarsest element in view already fails | 1 | rm_0456.png (G5E5→none) |

Its warning that another pose fits almost as well flags 5 of the 10 group-level errors, and fires on 7 of the 474 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 37 | rm_0000.png (G6E6→G7E1), rm_0009.png (G6E2→G6E3), rm_0010.png (G7E1→G7E2), rm_0022.jpg (G6E4→G6E5) |
| one element coarser | 19 | rm_0004.jpg (G7E1→G6E6), rm_0055.jpg (G6E3→G6E2), rm_0064.png (G4E5→G4E4), rm_0074.png (G7E5→G7E4) |
| crash: Could not identify groups from the layout; please pass --pixel | 13 | rm_0013.png (G7E2→crash), rm_0015.png (G6E4→crash), rm_0049.jpg (G6E6→crash), rm_0112.png (G7E3→crash) |
| off by 2 groups (the self-similar nesting) | 10 | rm_0073.jpg (G2E1→G4E1), rm_0146.png (G4E1→G6E1), rm_0201.png (G5E3→G7E3), rm_0220.png (G5E4→G7E4) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 8 | rm_0017.png (G5E2→crash), rm_0174.png (G5E1→crash), rm_0260.jpg (G4E2→crash), rm_0338.jpg (G7E5→crash) |
| off by another whole group or more | 5 | rm_0141.png (G6E3→G7E6), rm_0252.jpg (G3E5→G6E1), rm_0263.png (G3E3→G7E3), rm_0348.png (G2E1→G3E1) |
| no answer | 1 | rm_0205.png (G6E2→none) |

