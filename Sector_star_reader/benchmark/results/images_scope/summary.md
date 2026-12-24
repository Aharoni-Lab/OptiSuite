# Sector-star benchmark: `images_scope` (1000 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 22 | 85 % / 92 % | 0.8 % / 7.2 % | 91 % | 0.007 / 0.028 | 1.2 % | 99 % | 7.3 s |
| Fourier, windows, plateaus or extrapolated | 22 | 51 % / 77 % | 4.6 % / 25.4 % | 86 % | 0.022 / 0.061 | 5.0 % | 99 % | 7.6 s |
| Fourier, windows, extrapolated only | 22 | 58 % / 79 % | 3.7 % / 22.3 % | 86 % | 0.018 / 0.052 | 4.2 % | 99 % | 7.3 s |
| Fourier, whole circles | 22 | 52 % / 71 % | 4.3 % / 37.5 % | 81 % | 0.021 / 0.061 | 4.7 % | 88 % | 3.8 s |
| Michelson + Coltman | 22 | 42 % / 61 % | 4.7 % / miss | 57 % | 0.039 / 0.107 | 5.8 % | 53 % | 8.2 s |
| Spoke edges (e-SFR) | 23 | 17 % / 26 % | 4.7 % / miss | 28 % | 0.029 / 0.078 | 5.6 % | 0 % | 9.4 s |

Geometry (shared by all methods): spoke count right on 977 of 1000 images; center error median 0.04 px, 95th percentile 0.39 px.

## Confidence

The main method grades its own result. What each grade was worth:

| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |
|---|---|---|---|---|
| high | 543 | 94 % / 99 % | 0.6 % | 96 % |
| medium | 213 | 84 % / 93 % | 1.7 % | 95 % |
| low | 222 | 73 % / 84 % | 0.5 % | 86 % |

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Objective**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 100x | 149 | 89 % / 0.009 | 68 % / 0.020 | 71 % / 0.018 | 60 % / 0.021 | 55 % / 0.037 | 14 % / 0.036 |
| 10x | 138 | 93 % / 0.008 | 85 % / 0.021 | 86 % / 0.018 | 79 % / 0.020 | 64 % / 0.045 | 33 % / 0.028 |
| 20x | 151 | 95 % / 0.007 | 79 % / 0.022 | 81 % / 0.018 | 77 % / 0.020 | 67 % / 0.040 | 34 % / 0.027 |
| 40x | 219 | 92 % / 0.007 | 79 % / 0.021 | 83 % / 0.016 | 71 % / 0.019 | 63 % / 0.039 | 30 % / 0.029 |
| 4x | 167 | 92 % / 0.007 | 77 % / 0.026 | 78 % / 0.023 | 74 % / 0.022 | 54 % / 0.042 | 17 % / 0.031 |
| 60x | 176 | 93 % / 0.006 | 72 % / 0.022 | 73 % / 0.017 | 65 % / 0.022 | 64 % / 0.034 | 28 % / 0.027 |

**NA**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.3-0.8 | 370 | 93 % / 0.007 | 79 % / 0.021 | 82 % / 0.017 | 75 % / 0.020 | 65 % / 0.041 | 33 % / 0.029 |
| < 0.3 | 213 | 92 % / 0.007 | 78 % / 0.025 | 80 % / 0.022 | 75 % / 0.022 | 56 % / 0.042 | 18 % / 0.031 |
| ≥ 0.8 | 417 | 92 % / 0.007 | 73 % / 0.021 | 75 % / 0.017 | 65 % / 0.021 | 60 % / 0.037 | 24 % / 0.030 |

**Objective class**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| achromat | 456 | 91 % / 0.008 | 75 % / 0.018 | 77 % / 0.016 | 68 % / 0.019 | 57 % / 0.040 | 18 % / 0.030 |
| plan apo | 544 | 94 % / 0.007 | 78 % / 0.025 | 80 % / 0.021 | 73 % / 0.022 | 65 % / 0.039 | 33 % / 0.029 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 1-2 | 219 | 92 % / 0.007 | 83 % / 0.022 | 83 % / 0.019 | 79 % / 0.020 | 54 % / 0.052 | 28 % / 0.031 |
| 2-4 | 376 | 95 % / 0.006 | 80 % / 0.021 | 81 % / 0.017 | 72 % / 0.020 | 68 % / 0.037 | 30 % / 0.028 |
| 4-8 | 262 | 92 % / 0.007 | 68 % / 0.024 | 71 % / 0.020 | 63 % / 0.024 | 65 % / 0.033 | 19 % / 0.025 |
| < 1 (undersampled) | 78 | 91 % / 0.011 | 91 % / 0.021 | 91 % / 0.019 | 85 % / 0.018 | 41 % / 0.077 | 31 % / 0.029 |
| ≥ 8 | 65 | 80 % / 0.012 | 57 % / 0.019 | 65 % / 0.017 | 51 % / 0.020 | 55 % / 0.030 | 14 % / 0.041 |

**Pixel at sample (µm)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.1-0.5 | 405 | 95 % / 0.006 | 84 % / 0.021 | 85 % / 0.017 | 75 % / 0.020 | 66 % / 0.038 | 30 % / 0.029 |
| < 0.1 | 333 | 90 % / 0.008 | 65 % / 0.022 | 69 % / 0.018 | 61 % / 0.022 | 60 % / 0.033 | 23 % / 0.030 |
| ≥ 0.5 | 262 | 91 % / 0.008 | 79 % / 0.023 | 81 % / 0.021 | 77 % / 0.021 | 55 % / 0.050 | 24 % / 0.031 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 277 | 94 % / 0.005 | 73 % / 0.022 | 76 % / 0.018 | 72 % / 0.018 | 61 % / 0.034 | 22 % / 0.028 |
| 500-1000 | 218 | 94 % / 0.006 | 89 % / 0.017 | 91 % / 0.013 | 84 % / 0.014 | 76 % / 0.035 | 40 % / 0.031 |
| < 200 | 266 | 90 % / 0.007 | 65 % / 0.029 | 65 % / 0.028 | 61 % / 0.030 | 44 % / 0.053 | 6 % / 0.029 |
| ≥ 1000 | 239 | 91 % / 0.012 | 82 % / 0.018 | 85 % / 0.014 | 67 % / 0.021 | 68 % / 0.040 | 40 % / 0.029 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 599 | 92 % / 0.006 | 72 % / 0.024 | 74 % / 0.022 | 69 % / 0.022 | 56 % / 0.040 | 16 % / 0.029 |
| yes | 401 | 92 % / 0.010 | 83 % / 0.018 | 86 % / 0.014 | 73 % / 0.018 | 69 % / 0.039 | 41 % / 0.030 |

**Field stop in view**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 845 | 93 % / 0.007 | 76 % / 0.022 | 78 % / 0.018 | 71 % / 0.021 | 63 % / 0.037 | 27 % / 0.029 |
| yes | 155 | 90 % / 0.011 | 80 % / 0.022 | 80 % / 0.021 | 68 % / 0.021 | 51 % / 0.058 | 23 % / 0.031 |

**MTF50 change across the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 5-20 % | 232 | 90 % / 0.007 | 77 % / 0.018 | 79 % / 0.016 | 72 % / 0.018 | 61 % / 0.034 | 25 % / 0.025 |
| < 5 % | 423 | 92 % / 0.007 | 73 % / 0.026 | 75 % / 0.021 | 67 % / 0.023 | 60 % / 0.039 | 26 % / 0.030 |
| ≥ 20 % | 345 | 94 % / 0.008 | 81 % / 0.019 | 82 % / 0.016 | 74 % / 0.020 | 63 % / 0.042 | 26 % / 0.031 |

**Pupil vignetting**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 467 | 91 % / 0.007 | 74 % / 0.023 | 76 % / 0.019 | 66 % / 0.022 | 61 % / 0.039 | 25 % / 0.034 |
| yes | 533 | 94 % / 0.007 | 79 % / 0.021 | 81 % / 0.018 | 74 % / 0.020 | 61 % / 0.040 | 27 % / 0.028 |

**Slide tilt**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 716 | 91 % / 0.007 | 76 % / 0.022 | 78 % / 0.018 | 71 % / 0.020 | 61 % / 0.040 | 28 % / 0.029 |
| yes | 284 | 94 % / 0.007 | 78 % / 0.022 | 80 % / 0.019 | 71 % / 0.022 | 61 % / 0.036 | 21 % / 0.030 |

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| brightfield, blue | 113 | 95 % / 0.006 | 84 % / 0.019 | 86 % / 0.015 | 73 % / 0.018 | 64 % / 0.034 | 22 % / 0.027 |
| brightfield, green | 110 | 95 % / 0.007 | 77 % / 0.023 | 79 % / 0.019 | 75 % / 0.022 | 64 % / 0.038 | 27 % / 0.034 |
| brightfield, red | 133 | 89 % / 0.007 | 73 % / 0.021 | 76 % / 0.017 | 69 % / 0.020 | 63 % / 0.031 | 22 % / 0.028 |
| brightfield, white | 346 | 95 % / 0.006 | 76 % / 0.020 | 77 % / 0.016 | 72 % / 0.020 | 61 % / 0.040 | 29 % / 0.026 |
| fluorescence, < 300 photons | 125 | 78 % / 0.021 | 65 % / 0.032 | 66 % / 0.030 | 53 % / 0.029 | 44 % / 0.061 | 23 % / 0.041 |
| fluorescence, ≥ 300 photons | 173 | 95 % / 0.007 | 83 % / 0.021 | 87 % / 0.017 | 77 % / 0.019 | 69 % / 0.035 | 27 % / 0.029 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 956 | 93 % / 0.007 | 77 % / 0.022 | 79 % / 0.018 | 71 % / 0.021 | 61 % / 0.040 | 26 % / 0.029 |
| yes | 44 | 77 % / 0.017 | 73 % / 0.019 | 75 % / 0.019 | 61 % / 0.023 | 68 % / 0.030 | 18 % / 0.040 |

**Fabrication blur of the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 758 | 92 % / 0.007 | 77 % / 0.023 | 79 % / 0.019 | 70 % / 0.021 | 61 % / 0.040 | 27 % / 0.030 |
| yes | 242 | 91 % / 0.009 | 76 % / 0.019 | 77 % / 0.016 | 72 % / 0.019 | 61 % / 0.039 | 21 % / 0.028 |

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 471 | 93 % / 0.008 | 82 % / 0.020 | 84 % / 0.016 | 75 % / 0.017 | 56 % / 0.048 | 35 % / 0.029 |
| ≤ 18 | 77 | 97 % / 0.007 | 90 % / 0.015 | 91 % / 0.013 | 81 % / 0.017 | 62 % / 0.063 | 49 % / 0.023 |
| ≥ 64 | 452 | 90 % / 0.007 | 69 % / 0.026 | 71 % / 0.022 | 64 % / 0.025 | 67 % / 0.031 | 12 % / 0.039 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 947 | 93 % / 0.007 | 77 % / 0.022 | 79 % / 0.018 | 71 % / 0.020 | 61 % / 0.040 | 27 % / 0.029 |
| sinusoidal | 53 | 85 % / 0.007 | 68 % / 0.022 | 68 % / 0.022 | 58 % / 0.022 | 57 % / 0.030 | 0 % / 0.320 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 439 | 94 % / 0.007 | 76 % / 0.021 | 77 % / 0.018 | 69 % / 0.020 | 67 % / 0.033 | 23 % / 0.028 |
| < 0.05 | 260 | 85 % / 0.008 | 63 % / 0.017 | 68 % / 0.016 | 57 % / 0.022 | 56 % / 0.031 | 8 % / 0.026 |
| beyond range | 79 | 100 % / 0.013 | 100 % / 0.024 | 100 % / 0.013 | 100 % / 0.018 | 100 % / 0.113 | 81 % / 0.039 |
| ≥ 0.15 | 222 | 94 % / 0.007 | 85 % / 0.025 | 86 % / 0.022 | 79 % / 0.022 | 42 % / 0.057 | 33 % / 0.029 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 487 | 92 % / 0.006 | 78 % / 0.018 | 80 % / 0.015 | 74 % / 0.016 | 64 % / 0.031 | 29 % / 0.026 |
| yes | 513 | 92 % / 0.008 | 75 % / 0.025 | 78 % / 0.022 | 68 % / 0.026 | 58 % / 0.050 | 23 % / 0.036 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 699 | 92 % / 0.007 | 77 % / 0.022 | 79 % / 0.018 | 71 % / 0.020 | 60 % / 0.039 | 26 % / 0.029 |
| yes | 301 | 92 % / 0.008 | 76 % / 0.022 | 78 % / 0.018 | 71 % / 0.022 | 65 % / 0.040 | 26 % / 0.030 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 719 | 93 % / 0.006 | 77 % / 0.021 | 79 % / 0.017 | 70 % / 0.020 | 61 % / 0.039 | 25 % / 0.029 |
| yes | 281 | 90 % / 0.010 | 75 % / 0.023 | 77 % / 0.020 | 72 % / 0.022 | 62 % / 0.041 | 28 % / 0.030 |

**Dust on the target**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 644 | 92 % / 0.007 | 78 % / 0.022 | 81 % / 0.018 | 72 % / 0.021 | 62 % / 0.039 | 27 % / 0.030 |
| yes | 356 | 92 % / 0.007 | 73 % / 0.022 | 75 % / 0.019 | 69 % / 0.020 | 60 % / 0.041 | 24 % / 0.029 |

**Dust on the camera window**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 657 | 92 % / 0.007 | 75 % / 0.022 | 77 % / 0.019 | 70 % / 0.021 | 62 % / 0.039 | 26 % / 0.029 |
| yes | 343 | 93 % / 0.007 | 80 % / 0.021 | 81 % / 0.017 | 72 % / 0.020 | 60 % / 0.040 | 27 % / 0.029 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 519 | 94 % / 0.007 | 77 % / 0.020 | 79 % / 0.016 | 72 % / 0.019 | 65 % / 0.036 | 25 % / 0.029 |
| 16-bit | 233 | 91 % / 0.008 | 79 % / 0.022 | 80 % / 0.020 | 71 % / 0.021 | 52 % / 0.050 | 27 % / 0.029 |
| 8-bit | 203 | 91 % / 0.007 | 76 % / 0.023 | 78 % / 0.019 | 70 % / 0.022 | 62 % / 0.040 | 26 % / 0.030 |
| 8-bit JPEG | 45 | 87 % / 0.010 | 60 % / 0.027 | 62 % / 0.026 | 56 % / 0.031 | 64 % / 0.032 | 27 % / 0.024 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sc_0007.png | nan | +nan % | failed |
| sc_0117.png | nan | +nan % | failed |
| sc_0205.png | nan | +nan % | failed |
| sc_0040.png | 0.250 | +74.2 % |  |
| sc_0231.jpg | 0.194 | -19.2 % |  |
| sc_0056.png | 0.164 | -55.9 % |  |
| sc_0295.png | 0.131 | -16.3 % |  |
| sc_0032.png | 0.107 | -17.7 % |  |
| sc_0047.png | 0.097 | -26.7 % |  |
| sc_0008.png | 0.084 | +19.9 % |  |
| sc_0194.png | 0.076 | +19.5 % |  |
| sc_0145.png | 0.074 | +0.0 % |  |
| sc_0088.png | 0.073 | +62.5 % |  |
| sc_0310.png | 0.071 | +24.3 % |  |
| sc_0026.png | 0.064 | +7.5 % |  |
