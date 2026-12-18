# Sector-star benchmark: `images` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 15 | 91 % / 94 % | 0.1 % / 3.2 % | 92 % | 0.005 / 0.025 | 0.3 % | 99 % | 9.0 s |
| Fourier, windows, plateaus or extrapolated | 15 | 89 % / 93 % | 0.3 % / 5.6 % | 91 % | 0.006 / 0.028 | 0.7 % | 99 % | 8.6 s |
| Fourier, windows, extrapolated only | 15 | 89 % / 94 % | 0.4 % / 5.6 % | 91 % | 0.007 / 0.028 | 0.8 % | 99 % | 8.5 s |
| Fourier, whole circles | 16 | 77 % / 82 % | 0.5 % / miss | 82 % | 0.008 / 0.059 | 3.4 % | 86 % | 6.3 s |
| Michelson + Coltman | 15 | 60 % / 65 % | 1.2 % / miss | 66 % | 0.046 / 0.152 | 2.1 % | 57 % | 7.3 s |
| Spoke edges (e-SFR) | 15 | 39 % / 40 % | 0.1 % / miss | 41 % | 0.003 / 0.093 | 0.6 % | 0 % | 9.9 s |

Geometry (shared by all methods): spoke count right on 482 of 500 images; center error median 0.01 px, 95th percentile 0.27 px.

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 159 | 97 % / 0.005 | 97 % / 0.006 | 97 % / 0.006 | 84 % / 0.007 | 61 % / 0.071 | 55 % / 0.003 |
| ≤ 18 | 106 | 97 % / 0.006 | 97 % / 0.006 | 97 % / 0.006 | 82 % / 0.006 | 63 % / 0.125 | 75 % / 0.003 |
| ≥ 64 | 235 | 91 % / 0.004 | 89 % / 0.007 | 90 % / 0.007 | 81 % / 0.011 | 68 % / 0.029 | 14 % / 0.003 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 443 | 96 % / 0.005 | 95 % / 0.006 | 95 % / 0.006 | 84 % / 0.007 | 64 % / 0.053 | 45 % / 0.003 |
| sinusoidal | 57 | 81 % / 0.005 | 81 % / 0.012 | 81 % / 0.012 | 65 % / 0.018 | 72 % / 0.017 | 0 % / 0.374 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 214 | 93 % / 0.005 | 92 % / 0.007 | 92 % / 0.007 | 81 % / 0.007 | 68 % / 0.029 | 26 % / 0.006 |
| < 0.05 | 26 | 88 % / 0.005 | 85 % / 0.007 | 92 % / 0.007 | 77 % / 0.007 | 65 % / 0.021 | 8 % / 0.006 |
| beyond range | 84 | 100 % / 0.006 | 100 % / 0.006 | 100 % / 0.008 | 96 % / 0.010 | 100 % / 0.144 | 75 % / 0.001 |
| ≥ 0.15 | 176 | 94 % / 0.005 | 94 % / 0.006 | 94 % / 0.006 | 77 % / 0.009 | 44 % / 0.065 | 46 % / 0.003 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 320 | 97 % / 0.005 | 96 % / 0.006 | 97 % / 0.007 | 87 % / 0.007 | 68 % / 0.041 | 40 % / 0.003 |
| < 200 | 76 | 80 % / 0.005 | 78 % / 0.006 | 78 % / 0.006 | 66 % / 0.008 | 33 % / 0.088 | 24 % / 0.003 |
| ≥ 500 | 104 | 95 % / 0.005 | 96 % / 0.006 | 97 % / 0.008 | 80 % / 0.012 | 78 % / 0.044 | 52 % / 0.004 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 423 | 94 % / 0.005 | 93 % / 0.006 | 93 % / 0.007 | 83 % / 0.007 | 62 % / 0.047 | 39 % / 0.003 |
| yes | 77 | 95 % / 0.006 | 96 % / 0.007 | 97 % / 0.009 | 78 % / 0.019 | 79 % / 0.041 | 45 % / 0.008 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 245 | 93 % / 0.005 | 93 % / 0.006 | 93 % / 0.006 | 82 % / 0.007 | 56 % / 0.035 | 38 % / 0.005 |
| yes | 255 | 95 % / 0.004 | 94 % / 0.006 | 94 % / 0.007 | 82 % / 0.010 | 73 % / 0.060 | 42 % / 0.001 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 378 | 94 % / 0.004 | 94 % / 0.006 | 94 % / 0.006 | 84 % / 0.007 | 66 % / 0.042 | 40 % / 0.003 |
| yes | 122 | 94 % / 0.007 | 93 % / 0.008 | 93 % / 0.009 | 77 % / 0.013 | 60 % / 0.051 | 41 % / 0.003 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 295 | 95 % / 0.005 | 96 % / 0.006 | 96 % / 0.007 | 84 % / 0.008 | 68 % / 0.042 | 42 % / 0.003 |
| yes | 205 | 92 % / 0.005 | 90 % / 0.006 | 91 % / 0.007 | 79 % / 0.009 | 60 % / 0.051 | 38 % / 0.003 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 301 | 94 % / 0.005 | 93 % / 0.006 | 94 % / 0.007 | 82 % / 0.008 | 64 % / 0.046 | 42 % / 0.003 |
| yes | 199 | 94 % / 0.005 | 93 % / 0.007 | 93 % / 0.007 | 81 % / 0.008 | 65 % / 0.044 | 37 % / 0.003 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 454 | 95 % / 0.005 | 95 % / 0.006 | 95 % / 0.006 | 83 % / 0.007 | 66 % / 0.044 | 43 % / 0.002 |
| yes | 46 | 80 % / 0.025 | 78 % / 0.026 | 80 % / 0.027 | 72 % / 0.015 | 54 % / 0.057 | 15 % / 0.077 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 427 | 95 % / 0.005 | 94 % / 0.006 | 94 % / 0.007 | 81 % / 0.008 | 65 % / 0.046 | 41 % / 0.003 |
| yes | 73 | 90 % / 0.005 | 90 % / 0.007 | 92 % / 0.009 | 85 % / 0.007 | 62 % / 0.042 | 33 % / 0.009 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 115 | 93 % / 0.005 | 93 % / 0.006 | 94 % / 0.006 | 83 % / 0.007 | 67 % / 0.036 | 37 % / 0.003 |
| 16-bit | 114 | 96 % / 0.006 | 96 % / 0.007 | 96 % / 0.008 | 83 % / 0.008 | 73 % / 0.046 | 46 % / 0.002 |
| 8-bit | 271 | 93 % / 0.005 | 93 % / 0.006 | 93 % / 0.007 | 81 % / 0.009 | 60 % / 0.050 | 39 % / 0.004 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 120 | 96 % / 0.005 | 95 % / 0.007 | 96 % / 0.007 | 86 % / 0.009 | 69 % / 0.044 | 41 % / 0.002 |
| ≥ 0.4 | 380 | 93 % / 0.005 | 93 % / 0.006 | 93 % / 0.007 | 81 % / 0.008 | 63 % / 0.046 | 40 % / 0.004 |

**Tilt (aspect)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| > 1.15 | 88 | 94 % / 0.005 | 92 % / 0.006 | 92 % / 0.007 | 67 % / 0.027 | 61 % / 0.052 | 39 % / 0.001 |
| none | 306 | 95 % / 0.005 | 94 % / 0.007 | 95 % / 0.007 | 91 % / 0.006 | 66 % / 0.043 | 41 % / 0.004 |
| ≤ 1.15 | 106 | 91 % / 0.005 | 92 % / 0.005 | 92 % / 0.006 | 68 % / 0.010 | 64 % / 0.046 | 39 % / 0.003 |

**PSF shape**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| defocus disk | 151 | 93 % / 0.005 | 92 % / 0.006 | 93 % / 0.006 | 80 % / 0.008 | 66 % / 0.034 | 40 % / 0.003 |
| elliptical Gaussian | 177 | 93 % / 0.005 | 93 % / 0.007 | 93 % / 0.008 | 79 % / 0.008 | 63 % / 0.060 | 41 % / 0.004 |
| round Gaussian | 172 | 95 % / 0.005 | 95 % / 0.006 | 95 % / 0.006 | 87 % / 0.007 | 65 % / 0.041 | 40 % / 0.003 |

**Lens distortion**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 343 | 93 % / 0.005 | 93 % / 0.006 | 94 % / 0.007 | 82 % / 0.008 | 64 % / 0.046 | 43 % / 0.002 |
| yes | 157 | 96 % / 0.005 | 94 % / 0.006 | 94 % / 0.006 | 82 % / 0.009 | 66 % / 0.046 | 34 % / 0.015 |

**Sharpening**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 435 | 95 % / 0.005 | 94 % / 0.006 | 94 % / 0.006 | 82 % / 0.007 | 63 % / 0.043 | 41 % / 0.002 |
| yes | 65 | 89 % / 0.012 | 89 % / 0.014 | 91 % / 0.014 | 83 % / 0.022 | 72 % / 0.076 | 35 % / 0.038 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| ss_0092.png | nan | +nan % | failed |
| ss_0123.png | nan | +nan % | failed |
| ss_0142.png | nan | +nan % | failed |
| ss_0203.png | nan | +nan % | failed |
| ss_0284.png | nan | +nan % | failed |
| ss_0295.jpg | nan | +nan % | failed |
| ss_0325.png | nan | +nan % | failed |
| ss_0331.png | nan | +nan % | failed |
| ss_0389.png | nan | +nan % | failed |
| ss_0409.jpg | nan | +nan % | failed |
| ss_0421.png | nan | +nan % | failed |
| ss_0429.jpg | nan | +nan % | failed |
| ss_0440.png | nan | +nan % | failed |
| ss_0457.jpg | nan | +nan % | failed |
| ss_0482.png | nan | +nan % | failed |
