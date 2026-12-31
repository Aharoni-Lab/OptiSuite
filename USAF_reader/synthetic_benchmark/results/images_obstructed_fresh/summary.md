# Obstructed USAF benchmark

200 twins of the microscopy set from `obstruct.py`, each with a speck, fiber, smear, bubble or edge over a bar set, blurred with the bars. A bar set with over a quarter of its measured region covered can't be measured, so the true limit (`truth_limit`) steps over it. `truth_limit_clear` is the limit with nothing on the slide. A dimmed bar set can still be resolved, so the two can differ where a reader is right about the optics. Tables are against `truth_limit` unless they say otherwise. Both readers run with no hints. Error = reader − truth in elements (6 = one group; negative = reads coarser).

Read with (each image's hash is in `scores.csv`):

- Matched filter, 200 images: commit `d07cf5b352`; Python 3.14.10, numpy 2.5.5, scipy 1.18.1, matplotlib 3.11.2, Pillow 13.0.0, opencv-python-headless 5.1.0.95, Linux x86_64
- Registration, 200 images: commit `d07cf5b352`; Python 3.14.10, numpy 2.5.5, scipy 1.18.1, matplotlib 3.11.2, Pillow 13.0.0, opencv-python-headless 5.1.0.95, Linux x86_64

### All images, against `truth_limit`

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 200 | 115 (58 %) | 164 (82 %) | 18 (9 %) | 4 | 1.58 | +0.17 |
| Matched filter | 200 | 116 (58 %) | 154 (77 %) | 12 (6 %) | 21 | 1.17 | +0.70 |

### All images, against `truth_limit_clear`

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 200 | 107 (54 %) | 160 (80 %) | 19 (10 %) | 6 | 1.79 | -0.99 |
| Matched filter | 200 | 101 (50 %) | 147 (74 %) | 17 (8 %) | 23 | 1.59 | -0.25 |

### Exact against each limit

| Images | Number | Registration: `truth_limit` | Registration: `truth_limit_clear` | Matched filter: `truth_limit` | Matched filter: `truth_limit_clear` |
|---|---|---|---|---|---|
| hides the limit | 93 | 39 (42 %) | 31 (33 %) | 41 (44 %) | 26 (28 %) |
| not the limit | 107 | 76 (71 %) | 76 (71 %) | 75 (70 %) | 75 (70 %) |
| bubble | 41 | 22 (54 %) | 29 (71 %) | 24 (59 %) | 29 (71 %) |
| edge | 36 | 20 (56 %) | 9 (25 %) | 19 (53 %) | 6 (17 %) |
| fibre | 49 | 31 (63 %) | 24 (49 %) | 32 (65 %) | 24 (49 %) |
| smear | 35 | 18 (51 %) | 24 (69 %) | 19 (54 %) | 22 (63 %) |
| speck | 39 | 24 (62 %) | 21 (54 %) | 22 (56 %) | 20 (51 %) |

### Images whose limit is bounded (the next finer element is in view)

| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | Mean abs. error | Mean signed error |
|---|---|---|---|---|---|---|---|
| Registration | 171 | 99 (58 %) | 141 (82 %) | 12 (7 %) | 4 | 1.44 | +0.23 |
| Matched filter | 171 | 102 (60 %) | 136 (80 %) | 10 (6 %) | 12 | 1.20 | +0.67 |

### The two readers together (within 1 element counts as right)

| | Images |
|---|---|
| Both right | 147 |
| Only registration right | 17 |
| Only matched filter right | 7 |
| Both wrong | 29 |
| Same answer from both | 161, of which exactly right 104 (65 %) |

### Contrast and pixel size (images where the reader numbers the groups right)

| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | Pixel size error: median abs. | Median time per read |
|---|---|---|---|---|---|---|---|
| Registration | 6754 | +0.14 % | 0.34 % | 2.14 % | 3.47 % | 1.35 % | 19 s |
| Matched filter | 6452 | +0.26 % | 0.27 % | 1.83 % | 3.17 % | 0.54 % | 32 s |

Times are wall time per read with many reads running at once, so slower than on an idle machine; they don't compare between sets run on different machines.

## Where each reader goes wrong

Share of images read exactly right / within 1 element, by property of the image.

**Airy radius (diffraction)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 1.5–4 px | 91 | 54 % / 79 % / 13 % | 51 % / 73 % / 8 % |
| < 1.5 px | 45 | 51 % / 82 % / 4 % | 56 % / 80 % / 2 % |
| ≥ 4 px | 64 | 67 % / 86 % / 6 % | 70 % / 81 % / 6 % |

**Line width at the limit**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 2–4 px | 44 | 55 % / 84 % / 5 % | 59 % / 86 % / 5 % |
| < 2 px | 26 | 58 % / 100 % / 0 % | 58 % / 96 % / 0 % |
| no limit left | 6 | 67 % / 67 % / 0 % | 50 % / 50 % / 0 % |
| ≥ 4 px | 124 | 58 % / 78 % / 13 % | 58 % / 71 % / 8 % |

**Largest aberration**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| astigmatism | 29 | 59 % / 90 % / 3 % | 62 % / 86 % / 3 % |
| coma | 14 | 57 % / 79 % / 14 % | 71 % / 93 % / 0 % |
| defocus | 4 | 75 % / 100 % / 0 % | 75 % / 100 % / 0 % |
| field curvature | 69 | 55 % / 81 % / 10 % | 51 % / 74 % / 4 % |
| none ≥ ¼ wave | 9 | 89 % / 89 % / 0 % | 78 % / 78 % / 0 % |
| spherical | 75 | 55 % / 79 % / 11 % | 57 % / 72 % / 11 % |

**Field curvature (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 117 | 59 % / 81 % / 10 % | 62 % / 79 % / 9 % |
| ½–1 | 36 | 58 % / 89 % / 3 % | 61 % / 83 % / 3 % |
| ≥ 1 | 47 | 53 % / 79 % / 11 % | 47 % / 68 % / 2 % |

**Astigmatism (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 142 | 58 % / 81 % / 10 % | 61 % / 78 % / 8 % |
| ≥ ½ | 58 | 55 % / 84 % / 7 % | 52 % / 74 % / 2 % |

**Coma (edge, waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 162 | 57 % / 82 % / 9 % | 57 % / 76 % / 7 % |
| ≥ ½ | 38 | 58 % / 82 % / 11 % | 61 % / 82 % / 0 % |

**Spherical (waves)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| < ½ | 103 | 62 % / 85 % / 7 % | 63 % / 83 % / 4 % |
| ≥ ½ | 97 | 53 % / 78 % / 11 % | 53 % / 71 % / 8 % |

**Mechanical vignetting**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 53 | 53 % / 70 % / 15 % | 62 % / 77 % / 6 % |
| yes | 147 | 59 % / 86 % / 7 % | 56 % / 77 % / 6 % |

**Light**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| one color | 87 | 56 % / 83 % / 8 % | 52 % / 77 % / 6 % |
| white | 113 | 58 % / 81 % / 10 % | 63 % / 77 % / 6 % |

**Rotation**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| oblique | 77 | 61 % / 88 % / 8 % | 60 % / 79 % / 6 % |
| within 10° of square | 123 | 55 % / 78 % / 10 % | 57 % / 76 % / 6 % |

**Mirrored**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 103 | 49 % / 81 % / 11 % | 49 % / 76 % / 3 % |
| yes | 97 | 67 % / 84 % / 7 % | 68 % / 78 % / 9 % |

**Polarity**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bright-bars | 105 | 47 % / 80 % / 11 % | 46 % / 74 % / 6 % |
| dark-bars | 95 | 69 % / 84 % / 6 % | 72 % / 80 % / 6 % |

**Bit depth / format**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12-bit PNG | 47 | 49 % / 79 % / 9 % | 47 % / 68 % / 9 % |
| 16-bit PNG | 52 | 63 % / 85 % / 6 % | 63 % / 83 % / 0 % |
| 8-bit PNG | 83 | 59 % / 84 % / 11 % | 61 % / 80 % / 6 % |
| JPEG | 18 | 56 % / 72 % / 11 % | 56 % / 72 % / 17 % |

**Elements in frame (G2–G7)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| 12–23 | 84 | 54 % / 76 % / 13 % | 57 % / 74 % / 7 % |
| < 12 | 14 | 64 % / 79 % / 14 % | 36 % / 43 % / 0 % |
| ≥ 24 | 102 | 60 % / 87 % / 5 % | 62 % / 84 % / 6 % |

**Limit bounded (next element in view)**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| no | 29 | 55 % / 79 % / 21 % | 48 % / 62 % / 7 % |
| yes | 171 | 58 % / 82 % / 7 % | 60 % / 80 % / 6 % |

**Obstruction**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| bubble | 41 | 54 % / 90 % / 7 % | 59 % / 85 % / 5 % |
| edge | 36 | 56 % / 61 % / 25 % | 53 % / 53 % / 8 % |
| fibre | 49 | 63 % / 78 % / 6 % | 65 % / 78 % / 4 % |
| smear | 35 | 51 % / 89 % / 3 % | 54 % / 86 % / 3 % |
| speck | 39 | 62 % / 92 % / 5 % | 56 % / 82 % / 10 % |

**What it changes**

| Value | Images | Registration: exact / within 1 / group off | Matched filter: exact / within 1 / group off |
|---|---|---|---|
| hides the limit | 93 | 42 % / 72 % / 12 % | 44 % / 69 % / 8 % |
| not the limit | 107 | 71 % / 91 % / 7 % | 70 % / 84 % / 5 % |

## Blocked bars

Registration notes failing bar sets as blocked on 67 of the 148 images that have any, and on 5 of the 52 that don't. It recognizes a straight edge on 13 of the 36 images with one, and on 0 others.

## Failures by kind

**Registration**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 55 | ro_1003.png (G7E2→G7E3), ro_1011.png (G7E1→G7E2), ro_1019.png (G4E6→G5E2), ro_1021.png (G5E3→G5E4) |
| off by another whole group or more | 11 | ro_1001.jpg (G5E5→G4E1), ro_1007.png (G7E4→G4E6), ro_1055.png (G3E6→G2E6), ro_1068.png (G7E6→G4E6) |
| one element coarser | 8 | ro_1018.jpg (G7E1→G6E6), ro_1061.png (G3E2→G3E1), ro_1082.png (G7E3→G7E2), ro_1130.png (G7E2→G7E1) |
| off by 2 groups (the self-similar nesting) | 7 | ro_1102.png (G7E6→G5E6), ro_1106.png (G2E6→G4E5), ro_1122.png (G2E1→G4E1), ro_1126.png (G7E2→G5E2) |
| no answer: no element of the template lands inside the image | 1 | ro_1013.png (G7E1→none) |
| no answer | 1 | ro_1020.png (none→G6E2) |
| no answer: the coarsest element in view already fails | 1 | ro_1104.jpg (G4E3→none) |
| no answer: not located | 1 | ro_1137.png (none→G3E2) |

Its warning that another pose fits almost as well flags 7 of the 18 group-level errors, and fires on 7 of the 164 reads within one element.

**Matched filter**

| Kind | Images | Examples |
|---|---|---|
| other small error (2–5 elements, or +1) | 48 | ro_1003.png (G7E2→G7E3), ro_1007.png (G7E4→G6E6), ro_1011.png (G7E1→G7E2), ro_1019.png (G4E6→G5E2) |
| crash: Could not identify groups from the layout; please pass --pixel | 14 | ro_1006.png (none→crash), ro_1035.png (G4E3→crash), ro_1040.png (G6E1→crash), ro_1044.png (G4E6→crash) |
| off by another whole group or more | 8 | ro_1001.jpg (G5E5→G4E1), ro_1075.jpg (G5E5→G6E6), ro_1083.png (G3E4→G7E5), ro_1108.png (G4E5→G6E1) |
| crash: Could not pair horizontal/vertical bar sets into elements. | 4 | ro_1013.png (G7E1→crash), ro_1030.png (G6E1→crash), ro_1055.png (G3E6→crash), ro_1178.png (G4E4→crash) |
| off by 2 groups (the self-similar nesting) | 4 | ro_1100.png (G3E5→G5E5), ro_1153.jpg (G4E1→G6E1), ro_1156.png (G3E3→G5E2), ro_1159.png (G3E1→G5E1) |
| one element coarser | 3 | ro_1018.jpg (G7E1→G6E6), ro_1082.png (G7E3→G7E2), ro_1150.png (G7E2→G7E1) |
| no answer | 3 | ro_1020.png (none→G6E2), ro_1027.png (G7E1→none), ro_1068.png (G7E6→none) |

