# Sector-star benchmark: `images` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 14 | 92 % / 95 % | 0.1 % / 2.2 % | 92 % | 0.004 / 0.025 | 0.3 % | 99 % | 5.4 s |
| Fourier, windows, plateaus or extrapolated | 14 | 90 % / 94 % | 0.3 % / 5.0 % | 91 % | 0.006 / 0.030 | 0.7 % | 99 % | 4.7 s |
| Fourier, windows, extrapolated only | 14 | 90 % / 94 % | 0.4 % / 4.9 % | 91 % | 0.007 / 0.034 | 0.8 % | 99 % | 4.5 s |
| Fourier, whole circles | 16 | 77 % / 81 % | 0.5 % / miss | 82 % | 0.009 / 0.067 | 3.8 % | 87 % | 2.4 s |
| Michelson + Coltman | 14 | 61 % / 66 % | 1.9 % / miss | 67 % | 0.046 / 0.155 | 2.6 % | 57 % | 5.8 s |
| Spoke edges (e-SFR) | 14 | 38 % / 40 % | 0.1 % / miss | 40 % | 0.003 / 0.093 | 0.6 % | 0 % | 6.8 s |

Geometry (shared by all methods): spoke count right on 486 of 500 images; center error median 0.01 px, 95th percentile 0.20 px.

## Confidence

The main method grades its own result. What each grade was worth:

| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |
|---|---|---|---|---|
| high | 345 | 99 % / 100 % | 0.1 % | 97 % |
| medium | 68 | 96 % / 97 % | 0.1 % | 96 % |
| low | 73 | 78 % / 88 % | 0.0 % | 79 % |

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 159 | 97 % / 0.005 | 97 % / 0.006 | 97 % / 0.006 | 82 % / 0.008 | 63 % / 0.072 | 54 % / 0.003 |
| ≤ 18 | 106 | 97 % / 0.005 | 97 % / 0.006 | 97 % / 0.007 | 82 % / 0.007 | 63 % / 0.125 | 75 % / 0.003 |
| ≥ 64 | 235 | 92 % / 0.004 | 90 % / 0.007 | 90 % / 0.008 | 80 % / 0.011 | 70 % / 0.030 | 14 % / 0.003 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 443 | 96 % / 0.004 | 95 % / 0.006 | 96 % / 0.007 | 84 % / 0.008 | 65 % / 0.058 | 45 % / 0.003 |
| sinusoidal | 57 | 82 % / 0.005 | 79 % / 0.012 | 79 % / 0.012 | 63 % / 0.019 | 81 % / 0.015 | 0 % / 0.374 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 214 | 94 % / 0.004 | 93 % / 0.006 | 93 % / 0.007 | 79 % / 0.009 | 71 % / 0.029 | 25 % / 0.006 |
| < 0.05 | 26 | 92 % / 0.004 | 85 % / 0.007 | 92 % / 0.007 | 73 % / 0.009 | 73 % / 0.024 | 8 % / 0.006 |
| beyond range | 84 | 100 % / 0.005 | 100 % / 0.007 | 100 % / 0.009 | 96 % / 0.011 | 100 % / 0.148 | 75 % / 0.001 |
| ≥ 0.15 | 176 | 94 % / 0.005 | 93 % / 0.006 | 93 % / 0.007 | 78 % / 0.009 | 44 % / 0.070 | 46 % / 0.003 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 320 | 97 % / 0.004 | 96 % / 0.006 | 97 % / 0.007 | 86 % / 0.008 | 69 % / 0.043 | 40 % / 0.003 |
| < 200 | 76 | 82 % / 0.005 | 79 % / 0.007 | 79 % / 0.007 | 64 % / 0.009 | 33 % / 0.086 | 24 % / 0.003 |
| ≥ 500 | 104 | 97 % / 0.005 | 96 % / 0.006 | 97 % / 0.007 | 80 % / 0.013 | 82 % / 0.040 | 51 % / 0.003 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 423 | 94 % / 0.004 | 93 % / 0.006 | 93 % / 0.007 | 82 % / 0.008 | 64 % / 0.048 | 39 % / 0.003 |
| yes | 77 | 97 % / 0.006 | 96 % / 0.007 | 97 % / 0.009 | 77 % / 0.021 | 82 % / 0.039 | 44 % / 0.007 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 245 | 94 % / 0.005 | 93 % / 0.006 | 94 % / 0.007 | 82 % / 0.008 | 58 % / 0.037 | 38 % / 0.005 |
| yes | 255 | 95 % / 0.004 | 94 % / 0.007 | 94 % / 0.007 | 81 % / 0.011 | 75 % / 0.063 | 42 % / 0.001 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 378 | 94 % / 0.004 | 94 % / 0.006 | 94 % / 0.006 | 82 % / 0.007 | 68 % / 0.046 | 40 % / 0.003 |
| yes | 122 | 96 % / 0.007 | 93 % / 0.008 | 93 % / 0.009 | 80 % / 0.014 | 62 % / 0.047 | 41 % / 0.003 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 295 | 96 % / 0.005 | 95 % / 0.006 | 96 % / 0.007 | 83 % / 0.009 | 70 % / 0.044 | 41 % / 0.003 |
| yes | 205 | 93 % / 0.004 | 91 % / 0.007 | 92 % / 0.007 | 80 % / 0.010 | 61 % / 0.052 | 38 % / 0.003 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 301 | 95 % / 0.004 | 94 % / 0.006 | 94 % / 0.007 | 81 % / 0.009 | 66 % / 0.047 | 42 % / 0.003 |
| yes | 199 | 95 % / 0.005 | 93 % / 0.007 | 93 % / 0.007 | 81 % / 0.010 | 67 % / 0.045 | 37 % / 0.003 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 454 | 96 % / 0.004 | 95 % / 0.006 | 95 % / 0.006 | 83 % / 0.008 | 67 % / 0.045 | 43 % / 0.003 |
| yes | 46 | 83 % / 0.027 | 78 % / 0.028 | 80 % / 0.030 | 67 % / 0.016 | 63 % / 0.063 | 15 % / 0.077 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 427 | 95 % / 0.004 | 94 % / 0.006 | 94 % / 0.007 | 81 % / 0.010 | 67 % / 0.048 | 41 % / 0.003 |
| yes | 73 | 92 % / 0.006 | 90 % / 0.008 | 92 % / 0.009 | 84 % / 0.008 | 63 % / 0.042 | 33 % / 0.009 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 115 | 94 % / 0.004 | 92 % / 0.006 | 93 % / 0.006 | 83 % / 0.007 | 68 % / 0.038 | 36 % / 0.003 |
| 16-bit | 114 | 96 % / 0.005 | 96 % / 0.007 | 96 % / 0.008 | 82 % / 0.010 | 75 % / 0.045 | 46 % / 0.002 |
| 8-bit | 271 | 94 % / 0.004 | 93 % / 0.006 | 94 % / 0.007 | 80 % / 0.010 | 62 % / 0.052 | 39 % / 0.004 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 120 | 97 % / 0.004 | 96 % / 0.007 | 97 % / 0.007 | 86 % / 0.009 | 69 % / 0.050 | 41 % / 0.002 |
| ≥ 0.4 | 380 | 94 % / 0.005 | 93 % / 0.006 | 93 % / 0.007 | 80 % / 0.009 | 66 % / 0.044 | 40 % / 0.004 |

**Tilt (aspect)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| > 1.15 | 88 | 94 % / 0.004 | 92 % / 0.007 | 92 % / 0.007 | 62 % / 0.032 | 65 % / 0.049 | 39 % / 0.001 |
| none | 306 | 96 % / 0.005 | 95 % / 0.007 | 95 % / 0.007 | 92 % / 0.006 | 67 % / 0.045 | 41 % / 0.004 |
| ≤ 1.15 | 106 | 92 % / 0.004 | 92 % / 0.006 | 92 % / 0.006 | 66 % / 0.011 | 65 % / 0.046 | 38 % / 0.003 |

**PSF shape**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| defocus disk | 151 | 94 % / 0.004 | 92 % / 0.006 | 93 % / 0.007 | 78 % / 0.009 | 68 % / 0.036 | 39 % / 0.003 |
| elliptical Gaussian | 177 | 94 % / 0.004 | 93 % / 0.007 | 93 % / 0.009 | 79 % / 0.009 | 65 % / 0.059 | 41 % / 0.004 |
| round Gaussian | 172 | 96 % / 0.005 | 95 % / 0.006 | 95 % / 0.006 | 87 % / 0.009 | 66 % / 0.044 | 40 % / 0.003 |

**Lens distortion**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 343 | 94 % / 0.005 | 94 % / 0.006 | 94 % / 0.007 | 81 % / 0.009 | 66 % / 0.046 | 43 % / 0.001 |
| yes | 157 | 96 % / 0.004 | 94 % / 0.006 | 94 % / 0.007 | 82 % / 0.010 | 67 % / 0.047 | 34 % / 0.015 |

**Sharpening**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 435 | 95 % / 0.004 | 94 % / 0.006 | 94 % / 0.006 | 81 % / 0.008 | 66 % / 0.044 | 41 % / 0.002 |
| yes | 65 | 91 % / 0.008 | 89 % / 0.013 | 91 % / 0.015 | 82 % / 0.021 | 72 % / 0.088 | 35 % / 0.038 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| ss_0092.png | nan | +nan % | failed |
| ss_0123.png | nan | +nan % | failed |
| ss_0076.png | 0.139 | +inf % |  |
| ss_0071.png | 0.059 | +0.0 % |  |
| ss_0068.png | 0.055 | +1.1 % |  |
| ss_0069.png | 0.043 | +0.0 % |  |
| ss_0015.png | 0.038 | +3.2 % |  |
| ss_0012.jpg | 0.037 | -0.3 % |  |
| ss_0006.png | 0.032 | +2.1 % |  |
| ss_0047.png | 0.030 | -2.9 % |  |
| ss_0049.png | 0.025 | +7.8 % |  |
| ss_0018.jpg | 0.025 | +14.3 % |  |
| ss_0064.png | 0.020 | -0.1 % |  |
| ss_0108.png | 0.019 | +0.7 % |  |
| ss_0077.png | 0.019 | -0.4 % |  |
