# Sector-star benchmark: `images_scope` (1000 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 30 | 75 % / 85 % | 1.1 % / 21.5 % | 89 % | 0.009 / 0.054 | 1.7 % | 99 % | 10.8 s |
| Fourier, windows, plateaus or extrapolated | 30 | 50 % / 76 % | 4.7 % / 27.4 % | 86 % | 0.022 / 0.061 | 5.0 % | 99 % | 10.5 s |
| Fourier, windows, extrapolated only | 30 | 57 % / 78 % | 3.8 % / 24.5 % | 87 % | 0.018 / 0.050 | 4.2 % | 99 % | 10.3 s |
| Fourier, whole circles | 29 | 50 % / 70 % | 4.2 % / > 100 % | 79 % | 0.020 / 0.061 | 4.8 % | 88 % | 7.2 s |
| Michelson + Coltman | 30 | 41 % / 59 % | 4.6 % / miss | 55 % | 0.039 / 0.103 | 5.8 % | 52 % | 8.5 s |
| Spoke edges (e-SFR) | 31 | 17 % / 26 % | 4.7 % / miss | 28 % | 0.029 / 0.078 | 5.5 % | 0 % | 12.4 s |

Geometry (shared by all methods): spoke count right on 966 of 1000 images; center error median 0.04 px, 95th percentile 0.76 px.

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Objective**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 100x | 149 | 81 % / 0.012 | 68 % / 0.022 | 70 % / 0.020 | 63 % / 0.023 | 54 % / 0.039 | 13 % / 0.042 |
| 10x | 138 | 88 % / 0.008 | 81 % / 0.020 | 82 % / 0.018 | 77 % / 0.019 | 59 % / 0.045 | 31 % / 0.028 |
| 20x | 151 | 88 % / 0.008 | 76 % / 0.022 | 77 % / 0.017 | 74 % / 0.020 | 66 % / 0.035 | 32 % / 0.026 |
| 40x | 219 | 87 % / 0.010 | 79 % / 0.020 | 84 % / 0.016 | 74 % / 0.018 | 59 % / 0.038 | 31 % / 0.029 |
| 4x | 167 | 84 % / 0.007 | 76 % / 0.024 | 77 % / 0.021 | 70 % / 0.022 | 53 % / 0.042 | 17 % / 0.031 |
| 60x | 176 | 84 % / 0.009 | 73 % / 0.021 | 74 % / 0.018 | 64 % / 0.020 | 65 % / 0.036 | 28 % / 0.029 |

**NA**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.3-0.8 | 370 | 87 % / 0.010 | 77 % / 0.021 | 81 % / 0.016 | 74 % / 0.019 | 62 % / 0.040 | 33 % / 0.028 |
| < 0.3 | 213 | 85 % / 0.007 | 77 % / 0.024 | 78 % / 0.021 | 72 % / 0.022 | 55 % / 0.042 | 18 % / 0.031 |
| ≥ 0.8 | 417 | 85 % / 0.010 | 74 % / 0.021 | 76 % / 0.018 | 66 % / 0.020 | 59 % / 0.037 | 24 % / 0.030 |

**Objective class**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| achromat | 456 | 84 % / 0.010 | 75 % / 0.017 | 77 % / 0.015 | 68 % / 0.018 | 54 % / 0.040 | 18 % / 0.030 |
| plan apo | 544 | 87 % / 0.009 | 76 % / 0.026 | 78 % / 0.020 | 72 % / 0.021 | 64 % / 0.039 | 33 % / 0.029 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 1-2 | 219 | 86 % / 0.008 | 81 % / 0.023 | 82 % / 0.019 | 75 % / 0.021 | 49 % / 0.056 | 28 % / 0.031 |
| 2-4 | 376 | 91 % / 0.009 | 80 % / 0.021 | 81 % / 0.016 | 73 % / 0.020 | 67 % / 0.035 | 30 % / 0.029 |
| 4-8 | 262 | 86 % / 0.010 | 70 % / 0.022 | 73 % / 0.019 | 66 % / 0.022 | 66 % / 0.031 | 21 % / 0.026 |
| < 1 (undersampled) | 78 | 72 % / 0.011 | 79 % / 0.022 | 79 % / 0.019 | 76 % / 0.018 | 33 % / 0.079 | 28 % / 0.029 |
| ≥ 8 | 65 | 65 % / 0.017 | 57 % / 0.025 | 66 % / 0.018 | 51 % / 0.024 | 54 % / 0.030 | 14 % / 0.041 |

**Pixel at sample (µm)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.1-0.5 | 405 | 90 % / 0.009 | 82 % / 0.021 | 83 % / 0.017 | 76 % / 0.019 | 64 % / 0.039 | 30 % / 0.029 |
| < 0.1 | 333 | 82 % / 0.011 | 68 % / 0.021 | 72 % / 0.018 | 63 % / 0.021 | 61 % / 0.032 | 23 % / 0.029 |
| ≥ 0.5 | 262 | 82 % / 0.008 | 76 % / 0.023 | 77 % / 0.021 | 71 % / 0.021 | 51 % / 0.050 | 23 % / 0.031 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 277 | 92 % / 0.006 | 74 % / 0.022 | 76 % / 0.018 | 72 % / 0.018 | 61 % / 0.034 | 22 % / 0.028 |
| 500-1000 | 218 | 91 % / 0.008 | 89 % / 0.017 | 92 % / 0.013 | 84 % / 0.014 | 74 % / 0.035 | 41 % / 0.031 |
| < 200 | 266 | 78 % / 0.008 | 61 % / 0.028 | 61 % / 0.027 | 58 % / 0.030 | 38 % / 0.047 | 5 % / 0.029 |
| ≥ 1000 | 239 | 82 % / 0.018 | 82 % / 0.019 | 86 % / 0.015 | 69 % / 0.020 | 68 % / 0.041 | 41 % / 0.029 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 599 | 85 % / 0.007 | 71 % / 0.023 | 72 % / 0.021 | 68 % / 0.022 | 53 % / 0.039 | 16 % / 0.029 |
| yes | 401 | 86 % / 0.015 | 84 % / 0.019 | 87 % / 0.014 | 74 % / 0.018 | 68 % / 0.040 | 41 % / 0.030 |

**Field stop in view**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 845 | 88 % / 0.009 | 77 % / 0.021 | 79 % / 0.018 | 72 % / 0.020 | 62 % / 0.036 | 27 % / 0.029 |
| yes | 155 | 69 % / 0.015 | 70 % / 0.024 | 71 % / 0.023 | 62 % / 0.022 | 43 % / 0.056 | 21 % / 0.031 |

**MTF50 change across the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 5-20 % | 234 | 85 % / 0.009 | 76 % / 0.019 | 79 % / 0.016 | 70 % / 0.018 | 59 % / 0.034 | 25 % / 0.024 |
| < 5 % | 424 | 85 % / 0.009 | 71 % / 0.026 | 74 % / 0.021 | 67 % / 0.022 | 59 % / 0.038 | 27 % / 0.030 |
| ≥ 20 % | 342 | 86 % / 0.011 | 81 % / 0.019 | 82 % / 0.016 | 74 % / 0.020 | 60 % / 0.043 | 25 % / 0.031 |

**Pupil vignetting**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 467 | 85 % / 0.009 | 73 % / 0.023 | 76 % / 0.019 | 67 % / 0.022 | 60 % / 0.038 | 24 % / 0.033 |
| yes | 533 | 86 % / 0.010 | 78 % / 0.021 | 80 % / 0.018 | 73 % / 0.019 | 59 % / 0.039 | 27 % / 0.028 |

**Slide tilt**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 716 | 85 % / 0.009 | 75 % / 0.022 | 77 % / 0.018 | 70 % / 0.019 | 60 % / 0.039 | 28 % / 0.029 |
| yes | 284 | 86 % / 0.010 | 79 % / 0.022 | 80 % / 0.019 | 71 % / 0.022 | 57 % / 0.039 | 21 % / 0.030 |

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| brightfield, blue | 113 | 91 % / 0.007 | 85 % / 0.018 | 86 % / 0.015 | 73 % / 0.018 | 62 % / 0.036 | 23 % / 0.028 |
| brightfield, green | 110 | 88 % / 0.009 | 77 % / 0.023 | 79 % / 0.019 | 74 % / 0.022 | 59 % / 0.036 | 25 % / 0.035 |
| brightfield, red | 133 | 82 % / 0.010 | 73 % / 0.020 | 77 % / 0.017 | 66 % / 0.022 | 61 % / 0.030 | 23 % / 0.028 |
| brightfield, white | 346 | 89 % / 0.007 | 76 % / 0.020 | 77 % / 0.016 | 72 % / 0.018 | 60 % / 0.039 | 29 % / 0.026 |
| fluorescence, < 300 photons | 125 | 70 % / 0.032 | 63 % / 0.037 | 64 % / 0.034 | 53 % / 0.028 | 42 % / 0.060 | 22 % / 0.045 |
| fluorescence, ≥ 300 photons | 173 | 87 % / 0.009 | 80 % / 0.021 | 84 % / 0.016 | 77 % / 0.019 | 68 % / 0.035 | 28 % / 0.029 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 956 | 86 % / 0.009 | 76 % / 0.022 | 78 % / 0.018 | 71 % / 0.020 | 59 % / 0.039 | 26 % / 0.029 |
| yes | 44 | 75 % / 0.017 | 70 % / 0.017 | 73 % / 0.016 | 64 % / 0.021 | 68 % / 0.029 | 18 % / 0.037 |

**Fabrication blur of the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 758 | 86 % / 0.009 | 76 % / 0.023 | 78 % / 0.019 | 70 % / 0.021 | 60 % / 0.039 | 27 % / 0.030 |
| yes | 242 | 85 % / 0.010 | 76 % / 0.018 | 77 % / 0.016 | 70 % / 0.019 | 57 % / 0.038 | 21 % / 0.028 |

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 471 | 86 % / 0.009 | 82 % / 0.019 | 84 % / 0.015 | 76 % / 0.017 | 54 % / 0.047 | 35 % / 0.029 |
| ≤ 18 | 77 | 94 % / 0.008 | 87 % / 0.015 | 88 % / 0.013 | 82 % / 0.017 | 62 % / 0.057 | 47 % / 0.022 |
| ≥ 64 | 452 | 83 % / 0.010 | 67 % / 0.026 | 70 % / 0.022 | 62 % / 0.025 | 65 % / 0.030 | 13 % / 0.036 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 947 | 86 % / 0.010 | 76 % / 0.022 | 78 % / 0.018 | 71 % / 0.020 | 60 % / 0.039 | 27 % / 0.029 |
| sinusoidal | 53 | 77 % / 0.008 | 66 % / 0.023 | 68 % / 0.023 | 58 % / 0.027 | 51 % / 0.034 | 0 % / 0.317 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 441 | 87 % / 0.008 | 75 % / 0.021 | 76 % / 0.018 | 69 % / 0.019 | 66 % / 0.033 | 24 % / 0.029 |
| < 0.05 | 260 | 78 % / 0.010 | 67 % / 0.017 | 71 % / 0.015 | 60 % / 0.021 | 55 % / 0.030 | 8 % / 0.024 |
| beyond range | 79 | 97 % / 0.025 | 97 % / 0.025 | 99 % / 0.014 | 97 % / 0.018 | 100 % / 0.112 | 78 % / 0.040 |
| ≥ 0.15 | 220 | 85 % / 0.007 | 81 % / 0.026 | 82 % / 0.023 | 75 % / 0.022 | 37 % / 0.056 | 31 % / 0.029 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 487 | 87 % / 0.008 | 79 % / 0.017 | 80 % / 0.015 | 74 % / 0.016 | 61 % / 0.031 | 29 % / 0.026 |
| yes | 513 | 83 % / 0.011 | 73 % / 0.026 | 76 % / 0.021 | 67 % / 0.027 | 58 % / 0.048 | 23 % / 0.036 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 699 | 85 % / 0.010 | 76 % / 0.022 | 77 % / 0.018 | 70 % / 0.020 | 58 % / 0.039 | 26 % / 0.029 |
| yes | 301 | 85 % / 0.009 | 76 % / 0.022 | 80 % / 0.018 | 71 % / 0.021 | 62 % / 0.039 | 26 % / 0.030 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 719 | 86 % / 0.008 | 76 % / 0.021 | 78 % / 0.017 | 70 % / 0.020 | 59 % / 0.039 | 25 % / 0.029 |
| yes | 281 | 84 % / 0.012 | 75 % / 0.023 | 77 % / 0.019 | 70 % / 0.021 | 61 % / 0.040 | 27 % / 0.030 |

**Dust on the target**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 644 | 85 % / 0.010 | 78 % / 0.021 | 80 % / 0.018 | 73 % / 0.020 | 61 % / 0.039 | 28 % / 0.030 |
| yes | 356 | 86 % / 0.008 | 72 % / 0.022 | 74 % / 0.018 | 65 % / 0.020 | 56 % / 0.040 | 23 % / 0.029 |

**Dust on the camera window**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 657 | 84 % / 0.009 | 74 % / 0.022 | 76 % / 0.018 | 69 % / 0.020 | 60 % / 0.038 | 25 % / 0.029 |
| yes | 343 | 89 % / 0.010 | 80 % / 0.022 | 81 % / 0.018 | 72 % / 0.020 | 58 % / 0.041 | 27 % / 0.029 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 519 | 86 % / 0.009 | 77 % / 0.020 | 79 % / 0.016 | 72 % / 0.019 | 64 % / 0.035 | 26 % / 0.029 |
| 16-bit | 233 | 81 % / 0.010 | 76 % / 0.022 | 78 % / 0.019 | 70 % / 0.021 | 48 % / 0.049 | 27 % / 0.029 |
| 8-bit | 203 | 89 % / 0.009 | 75 % / 0.024 | 77 % / 0.020 | 68 % / 0.022 | 59 % / 0.039 | 26 % / 0.030 |
| 8-bit JPEG | 45 | 84 % / 0.015 | 62 % / 0.027 | 64 % / 0.026 | 56 % / 0.029 | 62 % / 0.031 | 27 % / 0.024 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sc_0007.png | nan | +nan % | failed |
| sc_0100.png | nan | +nan % | failed |
| sc_0117.png | nan | +nan % | failed |
| sc_0128.png | nan | +nan % | failed |
| sc_0146.png | nan | +nan % | failed |
| sc_0150.png | nan | +nan % | failed |
| sc_0207.png | nan | +nan % | failed |
| sc_0298.png | nan | +nan % | failed |
| sc_0319.png | nan | +nan % | failed |
| sc_0325.png | nan | +nan % | failed |
| sc_0377.png | nan | +nan % | failed |
| sc_0535.jpg | nan | +nan % | failed |
| sc_0615.png | nan | +nan % | failed |
| sc_0626.png | nan | +nan % | failed |
| sc_0667.png | nan | +nan % | failed |
