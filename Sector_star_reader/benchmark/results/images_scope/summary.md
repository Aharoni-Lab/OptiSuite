# Sector-star benchmark: `images_scope` (1000 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 22 | 89 % / 93 % | 0.6 % / 6.0 % | 94 % | 0.005 / 0.025 | 0.9 % | 99 % | 10.0 s |
| Fourier, windows, plateaus or extrapolated | 22 | 57 % / 77 % | 3.6 % / 24.3 % | 88 % | 0.016 / 0.055 | 3.9 % | 99 % | 7.5 s |
| Fourier, windows, extrapolated only | 22 | 57 % / 78 % | 3.9 % / 22.3 % | 88 % | 0.018 / 0.049 | 4.2 % | 99 % | 7.3 s |
| Fourier, whole circles | 22 | 52 % / 71 % | 4.3 % / 35.0 % | 83 % | 0.020 / 0.061 | 4.8 % | 88 % | 3.7 s |
| Michelson + Coltman | 22 | 42 % / 61 % | 4.6 % / miss | 56 % | 0.039 / 0.106 | 5.9 % | 53 % | 8.6 s |
| Spoke edges (e-SFR) | 22 | 17 % / 26 % | 4.7 % / miss | 28 % | 0.029 / 0.079 | 5.6 % | 0 % | 11.8 s |

Geometry (shared by all methods): spoke count right on 977 of 1000 images; center error median 0.04 px, 95th percentile 0.39 px.

## Confidence

The main method grades its own result. What each grade was worth:

| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |
|---|---|---|---|---|
| high | 523 | 97 % / 98 % | 0.6 % | 97 % |
| medium | 240 | 90 % / 95 % | 0.9 % | 97 % |
| low | 215 | 78 % / 85 % | 0.3 % | 92 % |

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Objective**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 100x | 149 | 90 % / 0.007 | 70 % / 0.017 | 72 % / 0.017 | 60 % / 0.020 | 55 % / 0.037 | 14 % / 0.036 |
| 10x | 138 | 93 % / 0.005 | 86 % / 0.014 | 86 % / 0.018 | 80 % / 0.019 | 61 % / 0.047 | 33 % / 0.028 |
| 20x | 151 | 94 % / 0.005 | 79 % / 0.014 | 79 % / 0.017 | 76 % / 0.020 | 66 % / 0.041 | 33 % / 0.027 |
| 40x | 219 | 94 % / 0.005 | 80 % / 0.014 | 82 % / 0.016 | 72 % / 0.018 | 64 % / 0.038 | 29 % / 0.029 |
| 4x | 167 | 92 % / 0.004 | 77 % / 0.022 | 79 % / 0.022 | 75 % / 0.021 | 54 % / 0.042 | 17 % / 0.031 |
| 60x | 176 | 92 % / 0.005 | 72 % / 0.015 | 73 % / 0.017 | 66 % / 0.021 | 65 % / 0.033 | 28 % / 0.029 |

**NA**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.3-0.8 | 370 | 94 % / 0.005 | 80 % / 0.014 | 81 % / 0.017 | 75 % / 0.019 | 65 % / 0.040 | 32 % / 0.028 |
| < 0.3 | 213 | 92 % / 0.004 | 79 % / 0.020 | 80 % / 0.022 | 76 % / 0.021 | 56 % / 0.042 | 18 % / 0.031 |
| ≥ 0.8 | 417 | 92 % / 0.005 | 74 % / 0.015 | 75 % / 0.016 | 65 % / 0.020 | 61 % / 0.036 | 24 % / 0.030 |

**Objective class**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| achromat | 456 | 91 % / 0.005 | 75 % / 0.014 | 77 % / 0.015 | 69 % / 0.018 | 56 % / 0.038 | 17 % / 0.031 |
| plan apo | 544 | 94 % / 0.005 | 80 % / 0.018 | 80 % / 0.020 | 73 % / 0.021 | 65 % / 0.039 | 33 % / 0.029 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 1-2 | 219 | 92 % / 0.005 | 82 % / 0.018 | 82 % / 0.018 | 80 % / 0.020 | 54 % / 0.052 | 28 % / 0.031 |
| 2-4 | 376 | 95 % / 0.005 | 80 % / 0.014 | 81 % / 0.017 | 72 % / 0.020 | 67 % / 0.037 | 30 % / 0.028 |
| 4-8 | 262 | 92 % / 0.005 | 69 % / 0.016 | 71 % / 0.018 | 63 % / 0.023 | 66 % / 0.031 | 19 % / 0.024 |
| < 1 (undersampled) | 78 | 91 % / 0.007 | 94 % / 0.018 | 94 % / 0.018 | 85 % / 0.017 | 35 % / 0.076 | 31 % / 0.029 |
| ≥ 8 | 65 | 86 % / 0.008 | 62 % / 0.017 | 66 % / 0.016 | 54 % / 0.019 | 62 % / 0.029 | 12 % / 0.043 |

**Pixel at sample (µm)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.1-0.5 | 405 | 95 % / 0.005 | 84 % / 0.014 | 84 % / 0.017 | 75 % / 0.020 | 65 % / 0.038 | 30 % / 0.029 |
| < 0.1 | 333 | 91 % / 0.006 | 68 % / 0.016 | 70 % / 0.017 | 61 % / 0.020 | 62 % / 0.032 | 22 % / 0.029 |
| ≥ 0.5 | 262 | 91 % / 0.005 | 80 % / 0.020 | 81 % / 0.020 | 77 % / 0.020 | 53 % / 0.050 | 24 % / 0.031 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 277 | 95 % / 0.004 | 76 % / 0.016 | 77 % / 0.018 | 72 % / 0.018 | 61 % / 0.033 | 22 % / 0.028 |
| 500-1000 | 218 | 95 % / 0.004 | 89 % / 0.010 | 92 % / 0.012 | 84 % / 0.013 | 75 % / 0.034 | 40 % / 0.031 |
| < 200 | 266 | 90 % / 0.006 | 63 % / 0.029 | 63 % / 0.029 | 63 % / 0.030 | 42 % / 0.051 | 6 % / 0.030 |
| ≥ 1000 | 239 | 91 % / 0.007 | 85 % / 0.009 | 85 % / 0.013 | 67 % / 0.021 | 69 % / 0.039 | 39 % / 0.029 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 599 | 93 % / 0.005 | 72 % / 0.021 | 73 % / 0.021 | 70 % / 0.021 | 55 % / 0.039 | 16 % / 0.029 |
| yes | 401 | 93 % / 0.005 | 85 % / 0.010 | 87 % / 0.013 | 73 % / 0.018 | 70 % / 0.038 | 40 % / 0.031 |

**Field stop in view**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 845 | 93 % / 0.005 | 77 % / 0.016 | 78 % / 0.018 | 72 % / 0.020 | 64 % / 0.037 | 26 % / 0.029 |
| yes | 155 | 90 % / 0.008 | 81 % / 0.018 | 81 % / 0.018 | 69 % / 0.021 | 46 % / 0.054 | 23 % / 0.032 |

**MTF50 change across the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 5-20 % | 232 | 90 % / 0.004 | 77 % / 0.014 | 78 % / 0.015 | 74 % / 0.017 | 61 % / 0.034 | 25 % / 0.025 |
| < 5 % | 423 | 92 % / 0.005 | 74 % / 0.020 | 75 % / 0.021 | 67 % / 0.022 | 60 % / 0.040 | 26 % / 0.030 |
| ≥ 20 % | 345 | 95 % / 0.006 | 82 % / 0.014 | 83 % / 0.016 | 74 % / 0.020 | 62 % / 0.042 | 26 % / 0.031 |

**Pupil vignetting**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 467 | 91 % / 0.005 | 75 % / 0.017 | 76 % / 0.018 | 67 % / 0.021 | 62 % / 0.039 | 24 % / 0.034 |
| yes | 533 | 94 % / 0.005 | 79 % / 0.015 | 80 % / 0.017 | 74 % / 0.019 | 60 % / 0.039 | 27 % / 0.028 |

**Slide tilt**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 716 | 92 % / 0.005 | 77 % / 0.016 | 78 % / 0.018 | 71 % / 0.020 | 61 % / 0.040 | 28 % / 0.029 |
| yes | 284 | 95 % / 0.005 | 79 % / 0.016 | 80 % / 0.018 | 72 % / 0.021 | 62 % / 0.036 | 21 % / 0.031 |

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| brightfield, blue | 113 | 96 % / 0.004 | 83 % / 0.014 | 85 % / 0.014 | 75 % / 0.016 | 64 % / 0.035 | 22 % / 0.027 |
| brightfield, green | 110 | 95 % / 0.004 | 81 % / 0.015 | 81 % / 0.018 | 73 % / 0.022 | 62 % / 0.036 | 27 % / 0.034 |
| brightfield, red | 133 | 92 % / 0.004 | 72 % / 0.015 | 74 % / 0.017 | 70 % / 0.020 | 65 % / 0.030 | 20 % / 0.028 |
| brightfield, white | 346 | 95 % / 0.004 | 78 % / 0.013 | 78 % / 0.016 | 74 % / 0.019 | 61 % / 0.040 | 28 % / 0.026 |
| fluorescence, < 300 photons | 125 | 80 % / 0.018 | 66 % / 0.032 | 66 % / 0.031 | 54 % / 0.028 | 45 % / 0.059 | 24 % / 0.040 |
| fluorescence, ≥ 300 photons | 173 | 94 % / 0.006 | 82 % / 0.015 | 85 % / 0.018 | 76 % / 0.018 | 68 % / 0.035 | 27 % / 0.029 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 956 | 93 % / 0.005 | 78 % / 0.016 | 79 % / 0.018 | 72 % / 0.020 | 61 % / 0.040 | 26 % / 0.029 |
| yes | 44 | 80 % / 0.009 | 73 % / 0.018 | 75 % / 0.019 | 64 % / 0.021 | 68 % / 0.030 | 18 % / 0.040 |

**Fabrication blur of the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 758 | 93 % / 0.005 | 77 % / 0.017 | 79 % / 0.018 | 71 % / 0.021 | 61 % / 0.039 | 27 % / 0.030 |
| yes | 242 | 93 % / 0.006 | 77 % / 0.015 | 78 % / 0.016 | 73 % / 0.019 | 61 % / 0.038 | 21 % / 0.028 |

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 471 | 94 % / 0.005 | 84 % / 0.014 | 85 % / 0.015 | 75 % / 0.017 | 55 % / 0.047 | 34 % / 0.029 |
| ≤ 18 | 77 | 97 % / 0.006 | 92 % / 0.012 | 92 % / 0.011 | 83 % / 0.015 | 64 % / 0.067 | 51 % / 0.024 |
| ≥ 64 | 452 | 90 % / 0.004 | 68 % / 0.021 | 69 % / 0.022 | 65 % / 0.024 | 67 % / 0.030 | 12 % / 0.038 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 947 | 93 % / 0.005 | 78 % / 0.016 | 79 % / 0.018 | 72 % / 0.020 | 61 % / 0.040 | 27 % / 0.029 |
| sinusoidal | 53 | 87 % / 0.004 | 64 % / 0.022 | 64 % / 0.021 | 58 % / 0.022 | 55 % / 0.030 | 0 % / 0.340 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 439 | 94 % / 0.005 | 76 % / 0.016 | 76 % / 0.018 | 70 % / 0.020 | 68 % / 0.032 | 23 % / 0.027 |
| < 0.05 | 260 | 87 % / 0.005 | 65 % / 0.015 | 69 % / 0.015 | 57 % / 0.020 | 57 % / 0.030 | 6 % / 0.021 |
| beyond range | 79 | 100 % / 0.006 | 100 % / 0.006 | 100 % / 0.011 | 100 % / 0.018 | 100 % / 0.114 | 82 % / 0.039 |
| ≥ 0.15 | 222 | 94 % / 0.005 | 86 % / 0.021 | 86 % / 0.021 | 80 % / 0.021 | 39 % / 0.056 | 33 % / 0.029 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 487 | 92 % / 0.005 | 79 % / 0.014 | 80 % / 0.015 | 74 % / 0.016 | 64 % / 0.031 | 29 % / 0.026 |
| yes | 513 | 93 % / 0.005 | 76 % / 0.018 | 77 % / 0.020 | 69 % / 0.026 | 59 % / 0.049 | 23 % / 0.036 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 699 | 92 % / 0.005 | 77 % / 0.016 | 78 % / 0.018 | 71 % / 0.020 | 60 % / 0.039 | 26 % / 0.029 |
| yes | 301 | 93 % / 0.006 | 78 % / 0.015 | 79 % / 0.017 | 71 % / 0.021 | 63 % / 0.040 | 25 % / 0.031 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 719 | 93 % / 0.005 | 77 % / 0.016 | 78 % / 0.017 | 71 % / 0.020 | 60 % / 0.039 | 25 % / 0.029 |
| yes | 281 | 93 % / 0.006 | 78 % / 0.016 | 79 % / 0.018 | 73 % / 0.021 | 63 % / 0.040 | 27 % / 0.031 |

**Dust on the target**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 644 | 93 % / 0.005 | 79 % / 0.015 | 80 % / 0.017 | 73 % / 0.020 | 63 % / 0.038 | 27 % / 0.030 |
| yes | 356 | 93 % / 0.005 | 74 % / 0.017 | 75 % / 0.018 | 69 % / 0.020 | 58 % / 0.039 | 24 % / 0.029 |

**Dust on the camera window**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 657 | 92 % / 0.005 | 75 % / 0.017 | 77 % / 0.018 | 71 % / 0.020 | 61 % / 0.039 | 26 % / 0.030 |
| yes | 343 | 93 % / 0.005 | 83 % / 0.015 | 82 % / 0.017 | 72 % / 0.020 | 61 % / 0.040 | 26 % / 0.029 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 519 | 94 % / 0.005 | 78 % / 0.015 | 79 % / 0.016 | 72 % / 0.018 | 66 % / 0.035 | 25 % / 0.029 |
| 16-bit | 233 | 93 % / 0.005 | 81 % / 0.016 | 80 % / 0.018 | 71 % / 0.020 | 50 % / 0.049 | 27 % / 0.030 |
| 8-bit | 203 | 91 % / 0.005 | 76 % / 0.018 | 78 % / 0.020 | 72 % / 0.022 | 61 % / 0.038 | 26 % / 0.031 |
| 8-bit JPEG | 45 | 82 % / 0.007 | 64 % / 0.025 | 64 % / 0.028 | 58 % / 0.031 | 67 % / 0.031 | 27 % / 0.023 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sc_0007.png | nan | +nan % | failed |
| sc_0117.png | nan | +nan % | failed |
| sc_0205.png | nan | +nan % | failed |
| sc_0040.png | 0.250 | +71.9 % |  |
| sc_0231.jpg | 0.216 | -23.6 % |  |
| sc_0056.png | 0.163 | -55.9 % |  |
| sc_0295.png | 0.142 | -17.4 % |  |
| sc_0032.png | 0.098 | -17.1 % |  |
| sc_0047.png | 0.098 | -26.8 % |  |
| sc_0171.png | 0.095 | +0.0 % |  |
| sc_0140.png | 0.091 | +77.2 % |  |
| sc_0194.png | 0.057 | +10.6 % |  |
| sc_0310.png | 0.057 | +21.0 % |  |
| sc_0088.png | 0.054 | +49.2 % |  |
| sc_0128.png | 0.051 | -6.6 % |  |
