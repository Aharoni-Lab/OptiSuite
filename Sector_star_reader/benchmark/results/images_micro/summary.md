# Sector-star benchmark: `images_micro` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 4 | 94 % / 97 % | 0.3 % / 2.2 % | 98 % | 0.003 / 0.011 | 0.5 % | 99 % | 9.6 s |
| Fourier, windows, plateaus or extrapolated | 4 | 64 % / 82 % | 2.8 % / 21.6 % | 89 % | 0.012 / 0.043 | 3.2 % | 99 % | 6.5 s |
| Fourier, windows, extrapolated only | 4 | 66 % / 83 % | 3.0 % / 19.3 % | 90 % | 0.013 / 0.040 | 3.5 % | 99 % | 6.3 s |
| Fourier, whole circles | 4 | 62 % / 80 % | 3.4 % / 33.7 % | 81 % | 0.016 / 0.049 | 7.6 % | 84 % | 3.0 s |
| Michelson + Coltman | 4 | 44 % / 64 % | 4.5 % / miss | 62 % | 0.038 / 0.121 | 5.4 % | 61 % | 7.2 s |
| Spoke edges (e-SFR) | 4 | 31 % / 39 % | 2.5 % / miss | 40 % | 0.022 / 0.054 | 3.7 % | 0 % | 10.6 s |

Geometry (shared by all methods): spoke count right on 496 of 500 images; center error median 0.15 px, 95th percentile 1.81 px.

## Confidence

The main method grades its own result. What each grade was worth:

| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |
|---|---|---|---|---|
| high | 335 | 99 % / 100 % | 0.3 % | 99 % |
| medium | 68 | 94 % / 100 % | 0.2 % | 100 % |
| low | 93 | 83 % / 88 % | 0.0 % | 95 % |

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 155 | 99 % / 0.004 | 92 % / 0.011 | 92 % / 0.012 | 90 % / 0.013 | 66 % / 0.043 | 46 % / 0.025 |
| ≤ 18 | 98 | 99 % / 0.005 | 98 % / 0.008 | 98 % / 0.010 | 87 % / 0.009 | 66 % / 0.079 | 87 % / 0.018 |
| ≥ 64 | 247 | 94 % / 0.003 | 70 % / 0.017 | 71 % / 0.017 | 70 % / 0.021 | 61 % / 0.027 | 16 % / 0.027 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 424 | 98 % / 0.003 | 87 % / 0.011 | 88 % / 0.013 | 83 % / 0.014 | 65 % / 0.041 | 46 % / 0.022 |
| sinusoidal | 76 | 88 % / 0.003 | 58 % / 0.016 | 58 % / 0.016 | 59 % / 0.025 | 54 % / 0.029 | 0 % / 0.320 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 242 | 98 % / 0.003 | 84 % / 0.012 | 84 % / 0.013 | 82 % / 0.016 | 67 % / 0.029 | 32 % / 0.017 |
| < 0.05 | 118 | 92 % / 0.004 | 59 % / 0.015 | 63 % / 0.014 | 62 % / 0.018 | 51 % / 0.032 | 13 % / 0.018 |
| beyond range | 64 | 100 % / 0.004 | 100 % / 0.011 | 100 % / 0.015 | 100 % / 0.013 | 100 % / 0.126 | 80 % / 0.033 |
| ≥ 0.15 | 76 | 99 % / 0.003 | 97 % / 0.010 | 97 % / 0.013 | 83 % / 0.014 | 43 % / 0.061 | 68 % / 0.024 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 299 | 97 % / 0.003 | 78 % / 0.013 | 79 % / 0.014 | 79 % / 0.016 | 60 % / 0.042 | 32 % / 0.024 |
| < 200 | 8 | 88 % / 0.004 | 75 % / 0.016 | 75 % / 0.016 | 38 % / 0.037 | 38 % / 0.065 | 25 % / 0.032 |
| ≥ 500 | 193 | 97 % / 0.004 | 89 % / 0.010 | 89 % / 0.011 | 83 % / 0.014 | 71 % / 0.030 | 51 % / 0.019 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 413 | 97 % / 0.003 | 81 % / 0.013 | 82 % / 0.014 | 81 % / 0.015 | 61 % / 0.039 | 37 % / 0.023 |
| yes | 87 | 95 % / 0.005 | 90 % / 0.009 | 90 % / 0.011 | 76 % / 0.018 | 75 % / 0.028 | 49 % / 0.018 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 258 | 96 % / 0.003 | 82 % / 0.010 | 83 % / 0.012 | 81 % / 0.013 | 57 % / 0.030 | 40 % / 0.020 |
| yes | 242 | 98 % / 0.003 | 82 % / 0.014 | 83 % / 0.017 | 79 % / 0.019 | 70 % / 0.047 | 38 % / 0.029 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 380 | 97 % / 0.003 | 82 % / 0.012 | 83 % / 0.013 | 78 % / 0.015 | 63 % / 0.038 | 41 % / 0.023 |
| yes | 120 | 96 % / 0.004 | 84 % / 0.012 | 84 % / 0.014 | 85 % / 0.016 | 67 % / 0.036 | 33 % / 0.019 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 338 | 97 % / 0.003 | 81 % / 0.012 | 82 % / 0.013 | 81 % / 0.015 | 65 % / 0.039 | 38 % / 0.022 |
| yes | 162 | 96 % / 0.004 | 85 % / 0.012 | 85 % / 0.014 | 78 % / 0.016 | 60 % / 0.035 | 42 % / 0.024 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 297 | 98 % / 0.003 | 83 % / 0.012 | 84 % / 0.013 | 80 % / 0.016 | 64 % / 0.036 | 40 % / 0.022 |
| yes | 203 | 96 % / 0.003 | 81 % / 0.013 | 81 % / 0.014 | 79 % / 0.015 | 63 % / 0.040 | 37 % / 0.023 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 453 | 97 % / 0.003 | 82 % / 0.012 | 83 % / 0.013 | 79 % / 0.016 | 63 % / 0.039 | 42 % / 0.021 |
| yes | 47 | 91 % / 0.003 | 81 % / 0.013 | 81 % / 0.013 | 83 % / 0.015 | 68 % / 0.032 | 13 % / 0.071 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 483 | 97 % / 0.003 | 82 % / 0.012 | 83 % / 0.013 | 80 % / 0.016 | 64 % / 0.038 | 39 % / 0.022 |
| yes | 17 | 94 % / 0.007 | 82 % / 0.013 | 82 % / 0.015 | 76 % / 0.014 | 65 % / 0.035 | 35 % / 0.036 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 210 | 99 % / 0.003 | 84 % / 0.011 | 85 % / 0.013 | 79 % / 0.016 | 64 % / 0.039 | 45 % / 0.023 |
| 16-bit | 148 | 95 % / 0.003 | 78 % / 0.013 | 80 % / 0.013 | 81 % / 0.015 | 61 % / 0.038 | 35 % / 0.018 |
| 8-bit | 142 | 96 % / 0.004 | 84 % / 0.012 | 84 % / 0.013 | 80 % / 0.016 | 65 % / 0.036 | 35 % / 0.024 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 123 | 98 % / 0.004 | 79 % / 0.013 | 80 % / 0.015 | 80 % / 0.018 | 63 % / 0.038 | 45 % / 0.020 |
| ≥ 0.4 | 377 | 96 % / 0.003 | 83 % / 0.012 | 84 % / 0.013 | 80 % / 0.015 | 64 % / 0.038 | 37 % / 0.023 |

**Aberrations (sum of |W|, waves)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.25-1 | 135 | 98 % / 0.004 | 81 % / 0.014 | 83 % / 0.015 | 80 % / 0.015 | 73 % / 0.035 | 47 % / 0.027 |
| < 0.25 | 28 | 100 % / 0.004 | 96 % / 0.018 | 96 % / 0.020 | 89 % / 0.020 | 71 % / 0.050 | 64 % / 0.027 |
| ≥ 1 | 337 | 96 % / 0.003 | 81 % / 0.011 | 82 % / 0.012 | 79 % / 0.015 | 59 % / 0.037 | 34 % / 0.018 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 2-4 | 160 | 96 % / 0.003 | 78 % / 0.015 | 78 % / 0.017 | 76 % / 0.019 | 62 % / 0.035 | 36 % / 0.027 |
| < 2 | 240 | 98 % / 0.003 | 92 % / 0.009 | 92 % / 0.010 | 89 % / 0.011 | 62 % / 0.045 | 48 % / 0.020 |
| ≥ 4 | 100 | 96 % / 0.004 | 65 % / 0.019 | 69 % / 0.019 | 64 % / 0.022 | 69 % / 0.030 | 24 % / 0.023 |

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| one color | 196 | 98 % / 0.003 | 81 % / 0.012 | 82 % / 0.013 | 79 % / 0.017 | 63 % / 0.037 | 37 % / 0.023 |
| white | 304 | 96 % / 0.003 | 83 % / 0.012 | 84 % / 0.013 | 80 % / 0.015 | 64 % / 0.038 | 40 % / 0.022 |

**Cat's-eye pupil**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 300 | 96 % / 0.003 | 79 % / 0.012 | 80 % / 0.013 | 77 % / 0.016 | 59 % / 0.042 | 36 % / 0.024 |
| yes | 200 | 98 % / 0.004 | 86 % / 0.012 | 87 % / 0.014 | 84 % / 0.015 | 70 % / 0.034 | 44 % / 0.022 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sm_0014.png | 0.026 | +5.7 % |  |
| sm_0043.png | 0.014 | +6.9 % |  |
| sm_0023.jpg | 0.013 | +0.8 % |  |
| sm_0036.png | 0.013 | +3.2 % |  |
| sm_0032.png | 0.011 | +0.0 % |  |
| sm_0061.png | 0.009 | -0.3 % |  |
| sm_0053.png | 0.009 | +0.0 % |  |
| sm_0062.png | 0.009 | +1.3 % |  |
| sm_0017.png | 0.008 | +1.9 % |  |
| sm_0040.png | 0.008 | +1.2 % |  |
| sm_0044.png | 0.008 | +3.0 % |  |
| sm_0050.png | 0.007 | -0.8 % |  |
| sm_0039.png | 0.007 | -0.9 % |  |
| sm_0042.png | 0.006 | +0.0 % |  |
| sm_0038.png | 0.006 | +0.0 % |  |
