# Sector-star benchmark: `images_micro` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 9 | 89 % / 92 % | 0.3 % / 6.7 % | 95 % | 0.004 / 0.025 | 0.6 % | 99 % | 5.4 s |
| Fourier, windows, plateaus or extrapolated | 9 | 48 % / 69 % | 5.1 % / 39.7 % | 85 % | 0.020 / 0.060 | 5.8 % | 99 % | 5.5 s |
| Fourier, windows, extrapolated only | 9 | 47 % / 68 % | 5.5 % / 38.4 % | 85 % | 0.021 / 0.060 | 6.1 % | 99 % | 5.4 s |
| Fourier, whole circles | 9 | 47 % / 66 % | 4.9 % / 67.6 % | 79 % | 0.023 / 0.059 | 9.6 % | 85 % | 2.4 s |
| Michelson + Coltman | 9 | 48 % / 67 % | 4.1 % / miss | 61 % | 0.037 / 0.120 | 4.6 % | 60 % | 3.7 s |
| Spoke edges (e-SFR) | 9 | 32 % / 39 % | 2.0 % / miss | 39 % | 0.022 / 0.052 | 3.4 % | 0 % | 6.8 s |

Geometry (shared by all methods): spoke count right on 492 of 500 images; centre error median 0.27 px, 95th percentile 2.06 px.

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 155 | 97 % / 0.004 | 82 % / 0.017 | 80 % / 0.018 | 79 % / 0.020 | 77 % / 0.034 | 45 % / 0.025 |
| ≤ 18 | 98 | 98 % / 0.006 | 96 % / 0.013 | 96 % / 0.013 | 85 % / 0.014 | 72 % / 0.082 | 86 % / 0.019 |
| ≥ 64 | 247 | 85 % / 0.003 | 50 % / 0.031 | 49 % / 0.032 | 51 % / 0.031 | 58 % / 0.030 | 16 % / 0.025 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 424 | 95 % / 0.004 | 75 % / 0.019 | 74 % / 0.019 | 71 % / 0.020 | 73 % / 0.036 | 46 % / 0.021 |
| sinusoidal | 76 | 75 % / 0.003 | 34 % / 0.034 | 34 % / 0.034 | 37 % / 0.033 | 32 % / 0.040 | 0 % / 0.286 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 242 | 93 % / 0.003 | 67 % / 0.021 | 65 % / 0.022 | 64 % / 0.025 | 71 % / 0.029 | 32 % / 0.018 |
| < 0.05 | 118 | 82 % / 0.004 | 44 % / 0.025 | 45 % / 0.024 | 50 % / 0.024 | 55 % / 0.027 | 13 % / 0.016 |
| beyond range | 64 | 100 % / 0.006 | 100 % / 0.018 | 100 % / 0.017 | 100 % / 0.015 | 100 % / 0.123 | 73 % / 0.033 |
| ≥ 0.15 | 76 | 93 % / 0.004 | 87 % / 0.019 | 86 % / 0.019 | 70 % / 0.020 | 43 % / 0.059 | 70 % / 0.024 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 299 | 92 % / 0.003 | 62 % / 0.024 | 61 % / 0.025 | 63 % / 0.026 | 62 % / 0.040 | 31 % / 0.024 |
| < 200 | 8 | 88 % / 0.004 | 25 % / 0.051 | 25 % / 0.051 | 12 % / 0.052 | 38 % / 0.082 | 25 % / 0.032 |
| ≥ 500 | 193 | 91 % / 0.005 | 81 % / 0.016 | 80 % / 0.016 | 74 % / 0.019 | 75 % / 0.030 | 51 % / 0.019 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 413 | 93 % / 0.003 | 66 % / 0.022 | 65 % / 0.023 | 65 % / 0.024 | 65 % / 0.038 | 36 % / 0.022 |
| yes | 87 | 86 % / 0.009 | 82 % / 0.016 | 80 % / 0.017 | 70 % / 0.019 | 74 % / 0.029 | 49 % / 0.018 |

**Centre disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 258 | 91 % / 0.004 | 67 % / 0.017 | 66 % / 0.018 | 67 % / 0.020 | 62 % / 0.028 | 40 % / 0.020 |
| yes | 242 | 93 % / 0.003 | 71 % / 0.025 | 70 % / 0.025 | 65 % / 0.027 | 72 % / 0.052 | 37 % / 0.028 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 380 | 92 % / 0.004 | 69 % / 0.021 | 68 % / 0.021 | 65 % / 0.023 | 67 % / 0.038 | 40 % / 0.023 |
| yes | 120 | 90 % / 0.004 | 69 % / 0.020 | 68 % / 0.019 | 69 % / 0.021 | 67 % / 0.033 | 34 % / 0.019 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 338 | 91 % / 0.003 | 68 % / 0.020 | 67 % / 0.021 | 67 % / 0.022 | 70 % / 0.036 | 37 % / 0.021 |
| yes | 162 | 93 % / 0.005 | 72 % / 0.021 | 70 % / 0.021 | 65 % / 0.024 | 60 % / 0.039 | 43 % / 0.024 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 297 | 91 % / 0.004 | 68 % / 0.020 | 67 % / 0.021 | 65 % / 0.024 | 68 % / 0.035 | 40 % / 0.021 |
| yes | 203 | 93 % / 0.004 | 71 % / 0.020 | 69 % / 0.021 | 67 % / 0.021 | 65 % / 0.039 | 37 % / 0.023 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 453 | 93 % / 0.004 | 71 % / 0.020 | 70 % / 0.020 | 68 % / 0.022 | 66 % / 0.038 | 41 % / 0.020 |
| yes | 47 | 74 % / 0.012 | 51 % / 0.024 | 45 % / 0.029 | 51 % / 0.027 | 77 % / 0.030 | 15 % / 0.067 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 483 | 92 % / 0.004 | 69 % / 0.020 | 68 % / 0.021 | 66 % / 0.022 | 67 % / 0.037 | 39 % / 0.021 |
| yes | 17 | 76 % / 0.009 | 59 % / 0.020 | 59 % / 0.025 | 65 % / 0.026 | 53 % / 0.035 | 35 % / 0.035 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 210 | 94 % / 0.004 | 69 % / 0.020 | 68 % / 0.021 | 64 % / 0.022 | 67 % / 0.038 | 45 % / 0.023 |
| 16-bit | 148 | 89 % / 0.004 | 68 % / 0.019 | 67 % / 0.020 | 66 % / 0.022 | 68 % / 0.035 | 34 % / 0.017 |
| 8-bit | 142 | 91 % / 0.004 | 71 % / 0.021 | 69 % / 0.022 | 69 % / 0.024 | 65 % / 0.037 | 34 % / 0.024 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 123 | 93 % / 0.005 | 74 % / 0.021 | 72 % / 0.020 | 69 % / 0.020 | 65 % / 0.039 | 44 % / 0.019 |
| ≥ 0.4 | 377 | 91 % / 0.004 | 67 % / 0.020 | 66 % / 0.021 | 65 % / 0.024 | 67 % / 0.036 | 37 % / 0.023 |

**Aberrations (sum of |W|, waves)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.25-1 | 135 | 93 % / 0.004 | 66 % / 0.022 | 65 % / 0.024 | 60 % / 0.024 | 70 % / 0.038 | 44 % / 0.027 |
| < 0.25 | 28 | 100 % / 0.003 | 93 % / 0.023 | 86 % / 0.027 | 82 % / 0.025 | 71 % / 0.058 | 64 % / 0.026 |
| ≥ 1 | 337 | 91 % / 0.004 | 68 % / 0.020 | 67 % / 0.019 | 67 % / 0.021 | 65 % / 0.035 | 34 % / 0.018 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 2-4 | 160 | 89 % / 0.004 | 65 % / 0.025 | 64 % / 0.025 | 61 % / 0.029 | 66 % / 0.035 | 35 % / 0.026 |
| < 2 | 240 | 95 % / 0.004 | 82 % / 0.016 | 82 % / 0.015 | 81 % / 0.017 | 68 % / 0.045 | 47 % / 0.020 |
| ≥ 4 | 100 | 87 % / 0.004 | 43 % / 0.029 | 41 % / 0.031 | 39 % / 0.032 | 66 % / 0.028 | 24 % / 0.023 |

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| one colour | 196 | 92 % / 0.004 | 67 % / 0.021 | 65 % / 0.022 | 65 % / 0.024 | 65 % / 0.039 | 38 % / 0.022 |
| white | 304 | 91 % / 0.004 | 70 % / 0.020 | 69 % / 0.020 | 67 % / 0.022 | 68 % / 0.036 | 39 % / 0.022 |

**Cat's-eye pupil**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 300 | 92 % / 0.004 | 67 % / 0.020 | 66 % / 0.020 | 65 % / 0.022 | 68 % / 0.039 | 35 % / 0.023 |
| yes | 200 | 92 % / 0.005 | 72 % / 0.021 | 70 % / 0.022 | 68 % / 0.024 | 65 % / 0.035 | 44 % / 0.020 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sm_0149.png | nan | +nan % | failed |
| sm_0183.png | nan | +nan % | failed |
| sm_0241.png | nan | +nan % | failed |
| sm_0251.png | nan | +nan % | failed |
| sm_0218.png | 0.209 | +175.9 % |  |
| sm_0146.jpg | 0.109 | +130.7 % |  |
| sm_0158.png | 0.083 | +107.9 % |  |
| sm_0129.png | 0.063 | +13.0 % |  |
| sm_0014.png | 0.063 | +14.1 % |  |
| sm_0204.png | 0.054 | +12.1 % |  |
| sm_0208.png | 0.048 | +38.0 % |  |
| sm_0017.png | 0.046 | +14.4 % |  |
| sm_0247.jpg | 0.041 | +0.0 % |  |
| sm_0188.png | 0.040 | +27.8 % |  |
| sm_0156.png | 0.039 | +12.0 % |  |
