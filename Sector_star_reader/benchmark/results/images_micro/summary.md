# Sector-star benchmark: `images_micro` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 4 | 92 % / 95 % | 0.3 % / 3.9 % | 97 % | 0.004 / 0.014 | 0.5 % | 99 % | 7.1 s |
| Fourier, windows, plateaus or extrapolated | 4 | 59 % / 80 % | 3.9 % / 20.6 % | 89 % | 0.016 / 0.047 | 4.2 % | 99 % | 6.7 s |
| Fourier, windows, extrapolated only | 4 | 65 % / 83 % | 3.2 % / 19.3 % | 90 % | 0.014 / 0.041 | 3.6 % | 99 % | 6.4 s |
| Fourier, whole circles | 4 | 62 % / 79 % | 3.4 % / 33.6 % | 81 % | 0.016 / 0.049 | 7.6 % | 85 % | 3.2 s |
| Michelson + Coltman | 4 | 47 % / 66 % | 4.0 % / miss | 64 % | 0.037 / 0.120 | 5.1 % | 60 % | 7.7 s |
| Spoke edges (e-SFR) | 4 | 31 % / 39 % | 2.6 % / miss | 40 % | 0.023 / 0.055 | 3.7 % | 0 % | 9.1 s |

Geometry (shared by all methods): spoke count right on 496 of 500 images; center error median 0.15 px, 95th percentile 1.81 px.

## Confidence

The main method grades its own result. What each grade was worth:

| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |
|---|---|---|---|---|
| high | 336 | 97 % / 99 % | 0.3 % | 99 % |
| medium | 66 | 92 % / 97 % | 0.2 % | 100 % |
| low | 94 | 76 % / 82 % | 0.1 % | 90 % |

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 155 | 97 % / 0.004 | 88 % / 0.016 | 91 % / 0.012 | 88 % / 0.014 | 68 % / 0.040 | 46 % / 0.025 |
| ≤ 18 | 98 | 98 % / 0.005 | 97 % / 0.013 | 98 % / 0.011 | 86 % / 0.010 | 69 % / 0.079 | 88 % / 0.018 |
| ≥ 64 | 247 | 92 % / 0.004 | 69 % / 0.020 | 72 % / 0.018 | 71 % / 0.021 | 63 % / 0.028 | 16 % / 0.028 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 424 | 97 % / 0.004 | 84 % / 0.016 | 87 % / 0.013 | 83 % / 0.015 | 68 % / 0.039 | 46 % / 0.022 |
| sinusoidal | 76 | 86 % / 0.004 | 59 % / 0.018 | 59 % / 0.018 | 61 % / 0.025 | 57 % / 0.030 | 0 % / 0.320 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 242 | 97 % / 0.004 | 81 % / 0.015 | 84 % / 0.014 | 81 % / 0.017 | 69 % / 0.030 | 32 % / 0.017 |
| < 0.05 | 118 | 88 % / 0.004 | 58 % / 0.016 | 63 % / 0.014 | 61 % / 0.020 | 53 % / 0.031 | 13 % / 0.018 |
| beyond range | 64 | 100 % / 0.006 | 100 % / 0.020 | 100 % / 0.016 | 100 % / 0.014 | 100 % / 0.125 | 80 % / 0.033 |
| ≥ 0.15 | 76 | 96 % / 0.004 | 95 % / 0.018 | 96 % / 0.014 | 83 % / 0.015 | 49 % / 0.059 | 70 % / 0.024 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 299 | 95 % / 0.004 | 76 % / 0.018 | 79 % / 0.015 | 77 % / 0.017 | 63 % / 0.041 | 32 % / 0.024 |
| < 200 | 8 | 88 % / 0.003 | 75 % / 0.019 | 75 % / 0.016 | 50 % / 0.030 | 25 % / 0.071 | 25 % / 0.032 |
| ≥ 500 | 193 | 95 % / 0.004 | 88 % / 0.014 | 90 % / 0.011 | 84 % / 0.015 | 73 % / 0.029 | 51 % / 0.019 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 413 | 96 % / 0.004 | 79 % / 0.017 | 81 % / 0.014 | 79 % / 0.016 | 64 % / 0.038 | 37 % / 0.023 |
| yes | 87 | 91 % / 0.007 | 89 % / 0.013 | 91 % / 0.011 | 78 % / 0.017 | 75 % / 0.028 | 49 % / 0.018 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 258 | 94 % / 0.004 | 80 % / 0.014 | 82 % / 0.011 | 80 % / 0.014 | 61 % / 0.030 | 40 % / 0.020 |
| yes | 242 | 96 % / 0.004 | 81 % / 0.021 | 83 % / 0.017 | 79 % / 0.020 | 71 % / 0.047 | 39 % / 0.029 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 380 | 96 % / 0.004 | 80 % / 0.016 | 83 % / 0.013 | 78 % / 0.016 | 66 % / 0.038 | 41 % / 0.023 |
| yes | 120 | 92 % / 0.006 | 82 % / 0.017 | 83 % / 0.015 | 82 % / 0.018 | 68 % / 0.036 | 34 % / 0.020 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 338 | 95 % / 0.004 | 79 % / 0.016 | 82 % / 0.014 | 79 % / 0.016 | 67 % / 0.038 | 38 % / 0.022 |
| yes | 162 | 96 % / 0.004 | 83 % / 0.017 | 85 % / 0.015 | 80 % / 0.017 | 64 % / 0.035 | 43 % / 0.024 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 297 | 95 % / 0.004 | 80 % / 0.016 | 84 % / 0.014 | 79 % / 0.017 | 67 % / 0.037 | 40 % / 0.022 |
| yes | 203 | 95 % / 0.004 | 81 % / 0.017 | 81 % / 0.014 | 79 % / 0.015 | 65 % / 0.038 | 38 % / 0.023 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 453 | 96 % / 0.004 | 81 % / 0.016 | 83 % / 0.014 | 79 % / 0.017 | 66 % / 0.038 | 42 % / 0.021 |
| yes | 47 | 81 % / 0.011 | 70 % / 0.017 | 77 % / 0.015 | 81 % / 0.016 | 68 % / 0.033 | 15 % / 0.072 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 483 | 95 % / 0.004 | 80 % / 0.016 | 83 % / 0.014 | 79 % / 0.016 | 66 % / 0.037 | 40 % / 0.022 |
| yes | 17 | 94 % / 0.008 | 82 % / 0.017 | 82 % / 0.015 | 76 % / 0.016 | 76 % / 0.033 | 35 % / 0.036 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 210 | 97 % / 0.004 | 81 % / 0.017 | 84 % / 0.014 | 78 % / 0.016 | 66 % / 0.038 | 45 % / 0.023 |
| 16-bit | 148 | 93 % / 0.004 | 78 % / 0.016 | 80 % / 0.014 | 80 % / 0.016 | 64 % / 0.037 | 35 % / 0.018 |
| 8-bit | 142 | 94 % / 0.005 | 82 % / 0.016 | 84 % / 0.014 | 80 % / 0.017 | 68 % / 0.037 | 35 % / 0.025 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 123 | 98 % / 0.005 | 77 % / 0.017 | 80 % / 0.015 | 79 % / 0.019 | 65 % / 0.037 | 45 % / 0.020 |
| ≥ 0.4 | 377 | 94 % / 0.004 | 81 % / 0.016 | 84 % / 0.014 | 79 % / 0.016 | 66 % / 0.037 | 38 % / 0.023 |

**Aberrations (sum of |W|, waves)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.25-1 | 135 | 96 % / 0.005 | 78 % / 0.019 | 84 % / 0.016 | 79 % / 0.016 | 75 % / 0.035 | 47 % / 0.027 |
| < 0.25 | 28 | 100 % / 0.004 | 96 % / 0.024 | 96 % / 0.019 | 89 % / 0.020 | 75 % / 0.051 | 64 % / 0.027 |
| ≥ 1 | 337 | 94 % / 0.004 | 80 % / 0.014 | 81 % / 0.012 | 78 % / 0.016 | 62 % / 0.037 | 34 % / 0.018 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 2-4 | 160 | 93 % / 0.004 | 76 % / 0.020 | 77 % / 0.017 | 74 % / 0.019 | 63 % / 0.035 | 36 % / 0.028 |
| < 2 | 240 | 97 % / 0.004 | 92 % / 0.013 | 92 % / 0.011 | 88 % / 0.012 | 65 % / 0.046 | 48 % / 0.021 |
| ≥ 4 | 100 | 94 % / 0.004 | 58 % / 0.024 | 69 % / 0.019 | 65 % / 0.021 | 73 % / 0.031 | 24 % / 0.023 |

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| one color | 196 | 96 % / 0.004 | 80 % / 0.016 | 82 % / 0.013 | 79 % / 0.017 | 65 % / 0.037 | 38 % / 0.023 |
| white | 304 | 94 % / 0.004 | 81 % / 0.017 | 83 % / 0.014 | 79 % / 0.016 | 66 % / 0.037 | 40 % / 0.023 |

**Cat's-eye pupil**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 300 | 94 % / 0.004 | 77 % / 0.017 | 80 % / 0.014 | 78 % / 0.016 | 63 % / 0.040 | 36 % / 0.023 |
| yes | 200 | 96 % / 0.005 | 85 % / 0.016 | 88 % / 0.014 | 82 % / 0.017 | 70 % / 0.034 | 44 % / 0.022 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sm_0274.png | nan | +nan % | failed |
| sm_0032.png | 0.066 | +0.0 % |  |
| sm_0014.png | 0.065 | +14.5 % |  |
| sm_0017.png | 0.035 | +13.2 % |  |
| sm_0043.png | 0.018 | +14.5 % |  |
| sm_0054.png | 0.017 | +4.0 % |  |
| sm_0009.png | 0.016 | +2.1 % |  |
| sm_0053.png | 0.013 | +0.0 % |  |
| sm_0036.png | 0.012 | +3.2 % |  |
| sm_0023.jpg | 0.011 | +0.3 % |  |
| sm_0046.png | 0.011 | +2.2 % |  |
| sm_0044.png | 0.010 | +3.8 % |  |
| sm_0060.png | 0.009 | +0.0 % |  |
| sm_0047.png | 0.008 | +0.5 % |  |
| sm_0041.png | 0.008 | +0.0 % |  |
