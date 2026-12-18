# Sector-star benchmark: `images_micro` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 1 | 89 % / 95 % | 0.4 % / 5.4 % | 95 % | 0.006 / 0.025 | 0.7 % | 99 % | 10.3 s |
| Fourier, windows, plateaus or extrapolated | 1 | 59 % / 81 % | 3.9 % / 20.5 % | 88 % | 0.017 / 0.051 | 4.3 % | 99 % | 9.9 s |
| Fourier, windows, extrapolated only | 1 | 66 % / 84 % | 3.0 % / 16.7 % | 89 % | 0.014 / 0.041 | 3.7 % | 99 % | 9.7 s |
| Fourier, whole circles | 1 | 60 % / 78 % | 3.4 % / 40.8 % | 80 % | 0.016 / 0.050 | 7.9 % | 84 % | 7.0 s |
| Michelson + Coltman | 1 | 47 % / 64 % | 4.2 % / miss | 63 % | 0.038 / 0.122 | 5.3 % | 60 % | 8.1 s |
| Spoke edges (e-SFR) | 1 | 31 % / 39 % | 2.6 % / miss | 40 % | 0.023 / 0.054 | 3.7 % | 0 % | 11.5 s |

Geometry (shared by all methods): spoke count right on 495 of 500 images; center error median 0.16 px, 95th percentile 2.51 px.

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 155 | 97 % / 0.005 | 90 % / 0.015 | 92 % / 0.013 | 88 % / 0.014 | 67 % / 0.042 | 46 % / 0.024 |
| ≤ 18 | 98 | 97 % / 0.011 | 96 % / 0.013 | 97 % / 0.010 | 85 % / 0.010 | 67 % / 0.079 | 88 % / 0.018 |
| ≥ 64 | 247 | 92 % / 0.004 | 70 % / 0.021 | 73 % / 0.019 | 70 % / 0.022 | 62 % / 0.029 | 16 % / 0.026 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 424 | 97 % / 0.005 | 85 % / 0.016 | 88 % / 0.013 | 82 % / 0.015 | 66 % / 0.041 | 46 % / 0.022 |
| sinusoidal | 76 | 83 % / 0.007 | 61 % / 0.022 | 62 % / 0.022 | 58 % / 0.025 | 55 % / 0.030 | 0 % / 0.320 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 242 | 95 % / 0.005 | 82 % / 0.015 | 83 % / 0.014 | 79 % / 0.017 | 67 % / 0.030 | 32 % / 0.018 |
| < 0.05 | 118 | 88 % / 0.006 | 62 % / 0.018 | 67 % / 0.016 | 60 % / 0.021 | 53 % / 0.035 | 13 % / 0.018 |
| beyond range | 64 | 100 % / 0.011 | 100 % / 0.020 | 100 % / 0.015 | 100 % / 0.013 | 100 % / 0.125 | 78 % / 0.034 |
| ≥ 0.15 | 76 | 97 % / 0.004 | 95 % / 0.018 | 96 % / 0.014 | 84 % / 0.015 | 42 % / 0.060 | 70 % / 0.024 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 299 | 94 % / 0.005 | 77 % / 0.019 | 79 % / 0.015 | 75 % / 0.018 | 61 % / 0.043 | 32 % / 0.024 |
| < 200 | 8 | 100 % / 0.004 | 88 % / 0.026 | 88 % / 0.021 | 50 % / 0.036 | 25 % / 0.072 | 25 % / 0.032 |
| ≥ 500 | 193 | 95 % / 0.006 | 88 % / 0.014 | 90 % / 0.011 | 84 % / 0.014 | 72 % / 0.030 | 51 % / 0.020 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 413 | 95 % / 0.005 | 80 % / 0.018 | 82 % / 0.015 | 78 % / 0.017 | 62 % / 0.040 | 37 % / 0.023 |
| yes | 87 | 92 % / 0.009 | 90 % / 0.013 | 92 % / 0.011 | 79 % / 0.015 | 75 % / 0.027 | 49 % / 0.019 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 258 | 93 % / 0.005 | 82 % / 0.014 | 84 % / 0.012 | 79 % / 0.014 | 59 % / 0.030 | 40 % / 0.020 |
| yes | 242 | 96 % / 0.006 | 81 % / 0.021 | 83 % / 0.017 | 78 % / 0.021 | 70 % / 0.047 | 38 % / 0.028 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 380 | 95 % / 0.004 | 80 % / 0.017 | 83 % / 0.014 | 77 % / 0.016 | 65 % / 0.038 | 41 % / 0.023 |
| yes | 120 | 94 % / 0.007 | 85 % / 0.019 | 86 % / 0.015 | 81 % / 0.020 | 63 % / 0.037 | 34 % / 0.020 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 338 | 94 % / 0.005 | 80 % / 0.016 | 83 % / 0.014 | 78 % / 0.016 | 66 % / 0.039 | 38 % / 0.022 |
| yes | 162 | 95 % / 0.006 | 84 % / 0.018 | 86 % / 0.015 | 78 % / 0.017 | 61 % / 0.036 | 43 % / 0.024 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 297 | 95 % / 0.005 | 81 % / 0.017 | 84 % / 0.014 | 78 % / 0.017 | 65 % / 0.037 | 40 % / 0.022 |
| yes | 203 | 95 % / 0.006 | 82 % / 0.016 | 83 % / 0.015 | 78 % / 0.016 | 64 % / 0.038 | 37 % / 0.023 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 453 | 96 % / 0.005 | 83 % / 0.017 | 84 % / 0.014 | 78 % / 0.016 | 64 % / 0.039 | 42 % / 0.021 |
| yes | 47 | 79 % / 0.013 | 70 % / 0.017 | 77 % / 0.015 | 77 % / 0.016 | 66 % / 0.033 | 15 % / 0.072 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 483 | 95 % / 0.005 | 82 % / 0.017 | 84 % / 0.014 | 78 % / 0.016 | 64 % / 0.038 | 39 % / 0.022 |
| yes | 17 | 82 % / 0.007 | 76 % / 0.021 | 76 % / 0.017 | 71 % / 0.014 | 65 % / 0.032 | 35 % / 0.036 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 210 | 97 % / 0.005 | 83 % / 0.018 | 85 % / 0.014 | 79 % / 0.016 | 64 % / 0.039 | 45 % / 0.023 |
| 16-bit | 148 | 93 % / 0.006 | 79 % / 0.016 | 81 % / 0.014 | 78 % / 0.016 | 64 % / 0.037 | 34 % / 0.018 |
| 8-bit | 142 | 94 % / 0.006 | 82 % / 0.017 | 84 % / 0.014 | 77 % / 0.017 | 65 % / 0.040 | 35 % / 0.025 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 123 | 97 % / 0.006 | 81 % / 0.017 | 83 % / 0.015 | 77 % / 0.019 | 63 % / 0.037 | 45 % / 0.020 |
| ≥ 0.4 | 377 | 94 % / 0.006 | 81 % / 0.016 | 84 % / 0.014 | 79 % / 0.016 | 65 % / 0.038 | 37 % / 0.023 |

**Aberrations (sum of |W|, waves)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.25-1 | 135 | 96 % / 0.006 | 81 % / 0.019 | 86 % / 0.015 | 78 % / 0.016 | 75 % / 0.033 | 46 % / 0.028 |
| < 0.25 | 28 | 100 % / 0.005 | 96 % / 0.024 | 96 % / 0.019 | 89 % / 0.019 | 71 % / 0.056 | 64 % / 0.027 |
| ≥ 1 | 337 | 94 % / 0.005 | 80 % / 0.015 | 82 % / 0.013 | 77 % / 0.016 | 60 % / 0.038 | 34 % / 0.018 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 2-4 | 160 | 92 % / 0.006 | 77 % / 0.020 | 78 % / 0.017 | 73 % / 0.019 | 64 % / 0.034 | 35 % / 0.027 |
| < 2 | 240 | 97 % / 0.005 | 92 % / 0.014 | 92 % / 0.011 | 88 % / 0.012 | 61 % / 0.049 | 48 % / 0.021 |
| ≥ 4 | 100 | 92 % / 0.006 | 64 % / 0.024 | 72 % / 0.018 | 64 % / 0.022 | 72 % / 0.030 | 24 % / 0.023 |

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| one color | 196 | 96 % / 0.005 | 82 % / 0.016 | 84 % / 0.014 | 78 % / 0.017 | 63 % / 0.038 | 38 % / 0.023 |
| white | 304 | 94 % / 0.006 | 81 % / 0.017 | 83 % / 0.015 | 78 % / 0.016 | 65 % / 0.038 | 40 % / 0.023 |

**Cat's-eye pupil**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 300 | 95 % / 0.005 | 80 % / 0.017 | 81 % / 0.014 | 77 % / 0.017 | 62 % / 0.040 | 36 % / 0.024 |
| yes | 200 | 94 % / 0.006 | 84 % / 0.017 | 87 % / 0.014 | 80 % / 0.016 | 68 % / 0.035 | 44 % / 0.022 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sm_0183.png | nan | +nan % | failed |
| sm_0241.png | 0.362 | +0.0 % |  |
| sm_0218.png | 0.185 | +159.3 % |  |
| sm_0146.jpg | 0.098 | +118.8 % |  |
| sm_0149.png | 0.076 | +87.7 % |  |
| sm_0158.png | 0.064 | +83.3 % |  |
| sm_0014.png | 0.064 | +14.1 % |  |
| sm_0129.png | 0.053 | +11.3 % |  |
| sm_0017.png | 0.052 | +14.5 % |  |
| sm_0233.png | 0.050 | +0.0 % |  |
| sm_0156.png | 0.039 | +12.6 % |  |
| sm_0032.png | 0.035 | +0.0 % |  |
| sm_0132.png | 0.034 | +4.8 % |  |
| sm_0221.png | 0.034 | +8.0 % |  |
| sm_0196.png | 0.033 | +0.0 % |  |
