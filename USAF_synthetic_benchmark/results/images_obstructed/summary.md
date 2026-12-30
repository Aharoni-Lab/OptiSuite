# Obstructed USAF benchmark

400 twins of the microscopy set from `obstruct.py`, each with a speck, fiber, smear, bubble or edge over a bar set, blurred with the bars. A bar set with over a quarter of its measured region covered can't be measured, so the true limit (`truth_limit`) steps over it. `truth_limit_clear` is the limit with nothing on the slide. A dimmed bar set can still be resolved, so the two can differ where a reader is right about the optics. Tables are against `truth_limit` unless they say otherwise. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

Read with (each image's hash is in `scores.csv`):

- Matched filter, 400 images: commit `704feb30f0`; Python 3.14.10, numpy 2.5.5, scipy 1.18.1, matplotlib 3.11.2, Pillow 13.0.0, opencv-python-headless 5.1.0.95, Linux x86_64
- Registration, 400 images: commit `d07cf5b352`; Python 3.14.10, numpy 2.5.5, scipy 1.18.1, matplotlib 3.11.2, Pillow 13.0.0, opencv-python-headless 5.1.0.95, Linux x86_64

### All images, against `truth_limit`

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 400 | 252 (63 %) | 339 (85 %) | 28 (7 %) | 11 | 1.29 | -0.05 |
| Matched filter | 400 | 224 (56 %) | 299 (75 %) | 35 (9 %) | 43 | 1.46 | +0.49 |

### All images, against `truth_limit_clear`

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 400 | 227 (57 %) | 337 (84 %) | 29 (7 %) | 14 | 1.49 | -1.11 |
| Matched filter | 400 | 203 (51 %) | 303 (76 %) | 33 (8 %) | 42 | 1.63 | -0.43 |

### Exact against each limit

| Images | Number | Registration: `truth_limit` | Registration: `truth_limit_clear` | Matched filter: `truth_limit` | Matched filter: `truth_limit_clear` |
|---|---|---|---|---|---|
| hides the limit | 180 | 83 (46 %) | 58 (32 %) | 73 (41 %) | 52 (29 %) |
| not the limit | 220 | 169 (77 %) | 169 (77 %) | 151 (69 %) | 151 (69 %) |
| bubble | 83 | 58 (70 %) | 57 (69 %) | 56 (67 %) | 56 (67 %) |
| edge | 68 | 35 (51 %) | 19 (28 %) | 18 (26 %) | 13 (19 %) |
| fibre | 86 | 66 (77 %) | 50 (58 %) | 61 (71 %) | 41 (48 %) |
| smear | 83 | 40 (48 %) | 49 (59 %) | 39 (47 %) | 46 (55 %) |
| speck | 80 | 53 (66 %) | 52 (65 %) | 50 (62 %) | 47 (59 %) |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 342 | 217 (63 %) | 288 (84 %) | 24 (7 %) | 10 | 1.25 | +0.07 |
| Matched filter | 342 | 195 (57 %) | 257 (75 %) | 30 (9 %) | 33 | 1.45 | +0.33 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 284 |
| Only registration right | 55 |
| Only matched filter right | 15 |
| Both wrong | 46 |
| Same answer from both | 301, of which exactly right 206 (68 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 13450 | +0.16 % | 0.36 % | 1.95 % | 3.26 % | 1.48 % | 19 s |
| Matched filter | 12504 | +0.22 % | 0.29 % | 1.80 % | 3.05 % | 0.66 % | 31 s |

Times are wall time per read with many reads running at once, so slower than on an idle machine; they don't compare between sets run on different machines.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 164 | 62 % / 84 % / 6 % | 57 % / 75 % / 9 % |
| < 1.5 px | 91 | 64 % / 89 % / 8 % | 57 % / 80 % / 9 % |
| ≥ 4 px | 145 | 64 % / 83 % / 8 % | 54 % / 71 % / 9 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 106 | 64 % / 91 % / 5 % | 58 % / 86 % / 7 % |
| < 2 px | 49 | 67 % / 98 % / 2 % | 67 % / 96 % / 2 % |
| no limit left | 5 | 80 % / 80 % / 0 % | 20 % / 20 % / 0 % |
| ≥ 4 px | 240 | 61 % / 80 % / 9 % | 53 % / 67 % / 11 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 56 | 62 % / 88 % / 11 % | 59 % / 79 % / 5 % |
| coma | 37 | 62 % / 86 % / 5 % | 65 % / 86 % / 8 % |
| defocus | 5 | 60 % / 80 % / 0 % | 40 % / 60 % / 20 % |
| field curvature | 141 | 60 % / 85 % / 8 % | 55 % / 79 % / 9 % |
| none ≥ ¼ wave | 18 | 61 % / 94 % / 0 % | 61 % / 94 % / 0 % |
| spherical | 143 | 67 % / 82 % / 6 % | 53 % / 64 % / 11 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 236 | 64 % / 83 % / 8 % | 55 % / 72 % / 8 % |
| ½–1 | 92 | 60 % / 85 % / 8 % | 59 % / 80 % / 10 % |
| ≥ 1 | 72 | 62 % / 90 % / 3 % | 56 % / 76 % / 8 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 310 | 60 % / 83 % / 7 % | 55 % / 75 % / 9 % |
| ≥ ½ | 90 | 73 % / 91 % / 6 % | 60 % / 74 % / 9 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 335 | 62 % / 84 % / 7 % | 56 % / 74 % / 9 % |
| ≥ ½ | 65 | 66 % / 89 % / 5 % | 57 % / 77 % / 9 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 212 | 61 % / 86 % / 8 % | 58 % / 81 % / 7 % |
| ≥ ½ | 188 | 65 % / 83 % / 5 % | 54 % / 68 % / 11 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 117 | 58 % / 85 % / 5 % | 55 % / 75 % / 8 % |
| yes | 283 | 65 % / 85 % / 8 % | 57 % / 75 % / 9 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one color | 173 | 62 % / 83 % / 8 % | 54 % / 72 % / 12 % |
| white | 227 | 64 % / 86 % / 6 % | 58 % / 77 % / 7 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 148 | 60 % / 83 % / 7 % | 54 % / 74 % / 10 % |
| within 10° of square | 252 | 65 % / 86 % / 7 % | 57 % / 75 % / 8 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 215 | 64 % / 84 % / 7 % | 59 % / 75 % / 8 % |
| yes | 185 | 62 % / 85 % / 7 % | 53 % / 75 % / 10 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 205 | 54 % / 81 % / 7 % | 47 % / 71 % / 9 % |
| dark-bars | 195 | 73 % / 89 % / 7 % | 65 % / 78 % / 9 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 66 | 61 % / 83 % / 11 % | 62 % / 85 % / 6 % |
| 16-bit PNG | 68 | 63 % / 88 % / 3 % | 50 % / 72 % / 10 % |
| 8-bit PNG | 195 | 63 % / 85 % / 8 % | 57 % / 74 % / 8 % |
| JPEG | 71 | 65 % / 82 % / 6 % | 54 % / 69 % / 11 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 133 | 60 % / 81 % / 8 % | 55 % / 70 % / 8 % |
| < 12 | 43 | 53 % / 65 % / 21 % | 42 % / 53 % / 7 % |
| ≥ 24 | 224 | 67 % / 91 % / 4 % | 59 % / 82 % / 9 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 58 | 60 % / 88 % / 7 % | 50 % / 72 % / 9 % |
| yes | 342 | 63 % / 84 % / 7 % | 57 % / 75 % / 9 % |

**Obstruction**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bubble | 83 | 70 % / 90 % / 4 % | 67 % / 87 % / 2 % |
| edge | 68 | 51 % / 63 % / 22 % | 26 % / 32 % / 28 % |
| fibre | 86 | 77 % / 94 % / 1 % | 71 % / 84 % / 3 % |
| smear | 83 | 48 % / 82 % / 6 % | 47 % / 80 % / 5 % |
| speck | 80 | 66 % / 90 % / 5 % | 62 % / 84 % / 9 % |

**What it changes**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| hides the limit | 180 | 46 % / 79 % / 9 % | 41 % / 68 % / 9 % |
| not the limit | 220 | 77 % / 89 % / 5 % | 69 % / 80 % / 9 % |

## Blocked bars

Registration notes failing bar sets as blocked on 141 of the 305 images that have any, and on 12 of the 95 that don't. It recognizes a straight edge on 28 of the 68 images with one, and on 0 others.

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 95 | ro_0000.png (G6E5→G7E1), ro_0001.png (G6E4→G6E5), ro_0010.png (G7E1→G7E2), ro_0019.png (G6E5→G7E2) |
| off by another whole group or more | 18 | ro_0004.jpg (G5E1→G6E2), ro_0014.png (G5E6→G2E3), ro_0060.png (G4E4→G6E2), ro_0101.png (G7E6→G3E6) |
| one element coarser | 14 | ro_0012.png (G7E5→G7E4), ro_0064.png (G4E5→G4E4), ro_0074.png (G7E5→G7E4), ro_0107.png (G6E5→G6E4) |
| off by 2 groups (the self-similar nesting) | 10 | ro_0013.png (G7E2→G5E2), ro_0081.png (G2E4→G0E4), ro_0125.png (G4E6→G2E6), ro_0152.jpg (G5E4→G3E4) |
| no answer: not located | 6 | ro_0050.png (none→G4E3), ro_0086.png (G3E5→none), ro_0133.png (G7E1→none), ro_0199.png (G4E4→none) |
| no answer: no element of the template lands inside the image | 3 | ro_0092.png (G4E5→none), ro_0279.png (G3E6→none), ro_0368.jpg (G7E5→none) |
| no answer: the coarsest element in view already fails | 2 | ro_0205.png (G6E1→none), ro_0247.png (G6E1→none) |

Its warning that another pose fits almost as well flags 10 of the 28 group-level errors, and fires on 15 of the 339 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 87 | ro_0000.png (G6E5→G7E1), ro_0001.png (G6E4→G6E5), ro_0010.png (G7E1→G7E2), ro_0019.png (G6E5→G7E2) |
| off by another whole group or more | 24 | ro_0004.jpg (G5E1→G6E2), ro_0060.png (G4E4→G6E2), ro_0080.png (G4E2→G5E6), ro_0134.png (G6E6→G7E6) |
| crash: Could not identify groups from the layout; please pass --pixel | 23 | ro_0013.png (G7E2→crash), ro_0015.png (G6E4→crash), ro_0049.jpg (G6E6→crash), ro_0089.png (G6E3→crash) |
| off by 2 groups (the self-similar nesting) | 11 | ro_0014.png (G5E6→G7E6), ro_0021.jpg (G6E2→G4E1), ro_0073.jpg (G2E1→G4E1), ro_0110.png (G4E6→G6E6) |
| one element coarser | 11 | ro_0053.png (G6E3→G6E2), ro_0064.png (G4E5→G4E4), ro_0074.png (G7E5→G7E4), ro_0107.png (G6E5→G6E4) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 10 | ro_0011.png (G6E1→crash), ro_0040.png (G6E1→crash), ro_0065.png (G6E2→crash), ro_0069.png (G6E1→crash) |
| no answer | 10 | ro_0018.jpg (G4E3→none), ro_0050.png (none→G5E1), ro_0057.png (none→G6E2), ro_0076.jpg (G7E6→none) |

