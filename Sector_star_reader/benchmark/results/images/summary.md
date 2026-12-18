# Sector-star benchmark: `images` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 12 | 93 % / 94 % | 0.1 % / 2.7 % | 93 % | 0.004 / 0.024 | 0.3 % | 99 % | 4.3 s |
| Fourier, windows, plateaus or extrapolated | 11 | 91 % / 94 % | 0.3 % / 3.8 % | 91 % | 0.005 / 0.033 | 0.6 % | 99 % | 4.3 s |
| Fourier, windows, extrapolated only | 11 | 91 % / 93 % | 0.3 % / 4.5 % | 91 % | 0.005 / 0.033 | 0.6 % | 99 % | 4.2 s |
| Fourier, whole circles | 18 | 75 % / 79 % | 0.3 % / miss | 81 % | 0.006 / 0.074 | 3.1 % | 85 % | 2.0 s |
| Michelson + Coltman | 10 | 53 % / 64 % | 2.8 % / miss | 66 % | 0.053 / 0.158 | 3.9 % | 55 % | 3.0 s |
| Spoke edges (e-SFR) | 14 | 37 % / 38 % | 0.1 % / miss | 39 % | 0.004 / 0.146 | 0.6 % | 0 % | 5.2 s |

Geometry (shared by all methods): spoke count right on 479 of 500 images; centre error median 0.09 px, 95th percentile 0.70 px.

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 159 | 96 % / 0.004 | 97 % / 0.005 | 97 % / 0.005 | 80 % / 0.006 | 61 % / 0.075 | 53 % / 0.003 |
| ≤ 18 | 106 | 96 % / 0.005 | 96 % / 0.005 | 96 % / 0.005 | 81 % / 0.005 | 63 % / 0.127 | 71 % / 0.003 |
| ≥ 64 | 235 | 92 % / 0.003 | 90 % / 0.005 | 90 % / 0.005 | 78 % / 0.008 | 67 % / 0.036 | 14 % / 0.012 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 443 | 95 % / 0.004 | 95 % / 0.005 | 95 % / 0.005 | 82 % / 0.006 | 63 % / 0.061 | 43 % / 0.003 |
| sinusoidal | 57 | 88 % / 0.003 | 84 % / 0.005 | 81 % / 0.005 | 60 % / 0.013 | 72 % / 0.013 | 0 % / 1.780 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 214 | 93 % / 0.004 | 92 % / 0.005 | 91 % / 0.005 | 78 % / 0.005 | 67 % / 0.037 | 26 % / 0.007 |
| < 0.05 | 26 | 96 % / 0.005 | 92 % / 0.006 | 96 % / 0.005 | 85 % / 0.006 | 65 % / 0.025 | 8 % / 25.294 |
| beyond range | 84 | 100 % / 0.003 | 100 % / 0.004 | 100 % / 0.005 | 96 % / 0.007 | 100 % / 0.152 | 69 % / 0.001 |
| ≥ 0.15 | 176 | 93 % / 0.003 | 93 % / 0.005 | 93 % / 0.004 | 72 % / 0.008 | 44 % / 0.074 | 44 % / 0.003 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 320 | 96 % / 0.003 | 95 % / 0.005 | 96 % / 0.004 | 85 % / 0.006 | 65 % / 0.051 | 38 % / 0.004 |
| < 200 | 76 | 83 % / 0.004 | 82 % / 0.007 | 79 % / 0.006 | 57 % / 0.009 | 37 % / 0.087 | 21 % / 0.023 |
| ≥ 500 | 104 | 97 % / 0.005 | 97 % / 0.005 | 97 % / 0.006 | 78 % / 0.012 | 83 % / 0.044 | 51 % / 0.004 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 423 | 94 % / 0.003 | 93 % / 0.005 | 93 % / 0.005 | 81 % / 0.005 | 61 % / 0.054 | 37 % / 0.003 |
| yes | 77 | 96 % / 0.005 | 96 % / 0.006 | 96 % / 0.006 | 73 % / 0.024 | 81 % / 0.042 | 44 % / 0.010 |

**Centre disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 245 | 94 % / 0.004 | 93 % / 0.005 | 92 % / 0.005 | 78 % / 0.006 | 54 % / 0.044 | 37 % / 0.007 |
| yes | 255 | 95 % / 0.003 | 95 % / 0.005 | 95 % / 0.004 | 81 % / 0.006 | 74 % / 0.071 | 40 % / 0.002 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 378 | 95 % / 0.004 | 94 % / 0.005 | 94 % / 0.005 | 81 % / 0.006 | 66 % / 0.052 | 39 % / 0.004 |
| yes | 122 | 93 % / 0.003 | 92 % / 0.005 | 91 % / 0.005 | 74 % / 0.009 | 58 % / 0.055 | 37 % / 0.004 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 295 | 94 % / 0.004 | 94 % / 0.005 | 94 % / 0.005 | 81 % / 0.006 | 67 % / 0.051 | 40 % / 0.003 |
| yes | 205 | 94 % / 0.004 | 94 % / 0.005 | 93 % / 0.005 | 77 % / 0.007 | 61 % / 0.056 | 36 % / 0.005 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 301 | 95 % / 0.004 | 95 % / 0.005 | 94 % / 0.005 | 78 % / 0.006 | 63 % / 0.055 | 41 % / 0.003 |
| yes | 199 | 93 % / 0.004 | 92 % / 0.006 | 92 % / 0.006 | 81 % / 0.007 | 66 % / 0.051 | 35 % / 0.005 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 454 | 96 % / 0.003 | 95 % / 0.005 | 95 % / 0.005 | 80 % / 0.006 | 65 % / 0.053 | 41 % / 0.003 |
| yes | 46 | 80 % / 0.026 | 80 % / 0.026 | 80 % / 0.027 | 74 % / 0.014 | 61 % / 0.056 | 9 % / 0.082 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 427 | 94 % / 0.003 | 94 % / 0.005 | 94 % / 0.005 | 79 % / 0.006 | 64 % / 0.054 | 39 % / 0.003 |
| yes | 73 | 95 % / 0.005 | 90 % / 0.006 | 92 % / 0.005 | 79 % / 0.006 | 64 % / 0.051 | 34 % / 0.017 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 115 | 95 % / 0.003 | 94 % / 0.005 | 92 % / 0.005 | 82 % / 0.006 | 68 % / 0.048 | 34 % / 0.005 |
| 16-bit | 114 | 94 % / 0.004 | 94 % / 0.005 | 94 % / 0.006 | 82 % / 0.006 | 72 % / 0.048 | 43 % / 0.003 |
| 8-bit | 271 | 94 % / 0.004 | 93 % / 0.005 | 94 % / 0.005 | 77 % / 0.007 | 60 % / 0.057 | 38 % / 0.005 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 120 | 97 % / 0.004 | 96 % / 0.006 | 96 % / 0.006 | 80 % / 0.007 | 68 % / 0.053 | 41 % / 0.003 |
| ≥ 0.4 | 380 | 93 % / 0.003 | 93 % / 0.005 | 93 % / 0.005 | 79 % / 0.006 | 63 % / 0.053 | 38 % / 0.005 |

**Tilt (aspect)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| > 1.15 | 88 | 94 % / 0.003 | 94 % / 0.005 | 94 % / 0.005 | 64 % / 0.025 | 58 % / 0.050 | 38 % / 0.002 |
| none | 306 | 94 % / 0.004 | 93 % / 0.005 | 93 % / 0.005 | 87 % / 0.004 | 66 % / 0.053 | 40 % / 0.005 |
| ≤ 1.15 | 106 | 93 % / 0.004 | 93 % / 0.005 | 92 % / 0.004 | 70 % / 0.011 | 64 % / 0.058 | 36 % / 0.005 |

**PSF shape**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| defocus disk | 151 | 95 % / 0.004 | 93 % / 0.005 | 93 % / 0.005 | 81 % / 0.006 | 67 % / 0.046 | 38 % / 0.004 |
| elliptical Gaussian | 177 | 93 % / 0.004 | 92 % / 0.006 | 92 % / 0.006 | 75 % / 0.007 | 65 % / 0.057 | 40 % / 0.005 |
| round Gaussian | 172 | 95 % / 0.003 | 95 % / 0.004 | 95 % / 0.004 | 83 % / 0.005 | 62 % / 0.054 | 37 % / 0.003 |

**Lens distortion**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 343 | 94 % / 0.004 | 93 % / 0.005 | 93 % / 0.005 | 78 % / 0.006 | 64 % / 0.053 | 42 % / 0.002 |
| yes | 157 | 95 % / 0.003 | 95 % / 0.005 | 95 % / 0.005 | 82 % / 0.007 | 64 % / 0.052 | 31 % / 0.020 |

**Sharpening**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 435 | 95 % / 0.003 | 94 % / 0.005 | 94 % / 0.004 | 80 % / 0.006 | 64 % / 0.051 | 39 % / 0.003 |
| yes | 65 | 91 % / 0.011 | 88 % / 0.015 | 88 % / 0.015 | 77 % / 0.017 | 68 % / 0.099 | 35 % / 0.047 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| ss_0025.png | nan | +nan % | failed |
| ss_0060.jpg | nan | +nan % | failed |
| ss_0092.png | nan | +nan % | failed |
| ss_0076.png | 1.963 | +inf % |  |
| ss_0071.png | 0.082 | +0.0 % |  |
| ss_0069.png | 0.057 | +0.0 % |  |
| ss_0068.png | 0.053 | +2.9 % |  |
| ss_0252.jpg | 0.046 | +0.2 % |  |
| ss_0294.png | 0.044 | -3.2 % |  |
| ss_0012.jpg | 0.043 | -0.6 % |  |
| ss_0047.png | 0.043 | +5.4 % |  |
| ss_0080.png | 0.041 | +inf % |  |
| ss_0279.png | 0.038 | +1.6 % |  |
| ss_0015.png | 0.033 | +3.1 % |  |
| ss_0006.png | 0.030 | +2.2 % |  |
