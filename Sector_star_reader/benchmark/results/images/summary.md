# Sector-star benchmark: `images` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 10 | 95 % / 96 % | 0.1 % / 1.3 % | 95 % | 0.003 / 0.014 | 0.3 % | 99 % | 7.1 s |
| Fourier, windows, plateaus or extrapolated | 10 | 91 % / 96 % | 0.4 % / 3.9 % | 92 % | 0.006 / 0.032 | 0.8 % | 99 % | 5.1 s |
| Fourier, windows, extrapolated only | 10 | 91 % / 96 % | 0.5 % / 3.7 % | 92 % | 0.006 / 0.034 | 0.8 % | 99 % | 5.0 s |
| Fourier, whole circles | 12 | 77 % / 82 % | 0.5 % / miss | 83 % | 0.008 / 0.072 | 3.3 % | 87 % | 2.5 s |
| Michelson + Coltman | 10 | 60 % / 67 % | 2.1 % / miss | 67 % | 0.046 / 0.156 | 2.8 % | 57 % | 5.8 s |
| Spoke edges (e-SFR) | 10 | 39 % / 41 % | 0.1 % / miss | 41 % | 0.003 / 0.090 | 0.6 % | 0 % | 8.6 s |

Geometry (shared by all methods): spoke count right on 488 of 500 images; center error median 0.01 px, 95th percentile 0.22 px.

## Confidence

The main method grades its own result. What each grade was worth:

| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |
|---|---|---|---|---|
| high | 374 | 99 % / 99 % | 0.1 % | 98 % |
| medium | 37 | 97 % / 97 % | 0.1 % | 100 % |
| low | 79 | 87 % / 92 % | 0.0 % | 91 % |

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 24-48 | 159 | 97 % / 0.004 | 99 % / 0.005 | 99 % / 0.006 | 84 % / 0.007 | 63 % / 0.073 | 54 % / 0.003 |
| ≤ 18 | 106 | 99 % / 0.004 | 98 % / 0.006 | 98 % / 0.007 | 83 % / 0.007 | 62 % / 0.127 | 77 % / 0.002 |
| ≥ 64 | 235 | 94 % / 0.002 | 93 % / 0.006 | 93 % / 0.006 | 81 % / 0.010 | 71 % / 0.031 | 15 % / 0.003 |

**Pattern**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| binary | 443 | 98 % / 0.003 | 97 % / 0.005 | 97 % / 0.006 | 85 % / 0.008 | 65 % / 0.058 | 46 % / 0.003 |
| sinusoidal | 57 | 86 % / 0.003 | 84 % / 0.009 | 84 % / 0.009 | 63 % / 0.018 | 81 % / 0.014 | 0 % / 0.375 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 214 | 95 % / 0.003 | 93 % / 0.006 | 93 % / 0.006 | 81 % / 0.008 | 71 % / 0.031 | 26 % / 0.006 |
| < 0.05 | 26 | 100 % / 0.003 | 100 % / 0.006 | 100 % / 0.006 | 81 % / 0.008 | 81 % / 0.024 | 8 % / 0.006 |
| beyond range | 84 | 100 % / 0.002 | 100 % / 0.005 | 100 % / 0.007 | 96 % / 0.008 | 100 % / 0.149 | 76 % / 0.001 |
| ≥ 0.15 | 176 | 95 % / 0.004 | 96 % / 0.006 | 96 % / 0.006 | 77 % / 0.007 | 43 % / 0.071 | 47 % / 0.003 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 200-500 | 320 | 98 % / 0.003 | 98 % / 0.005 | 98 % / 0.006 | 86 % / 0.007 | 69 % / 0.043 | 41 % / 0.003 |
| < 200 | 76 | 84 % / 0.005 | 83 % / 0.007 | 83 % / 0.007 | 68 % / 0.009 | 34 % / 0.093 | 24 % / 0.003 |
| ≥ 500 | 104 | 98 % / 0.003 | 98 % / 0.006 | 98 % / 0.006 | 81 % / 0.012 | 82 % / 0.040 | 52 % / 0.004 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 423 | 96 % / 0.003 | 95 % / 0.005 | 95 % / 0.006 | 83 % / 0.007 | 64 % / 0.048 | 40 % / 0.003 |
| yes | 77 | 99 % / 0.004 | 99 % / 0.008 | 99 % / 0.009 | 77 % / 0.023 | 82 % / 0.040 | 45 % / 0.009 |

**Center disk**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 245 | 95 % / 0.004 | 95 % / 0.006 | 95 % / 0.006 | 82 % / 0.007 | 58 % / 0.039 | 38 % / 0.006 |
| yes | 255 | 97 % / 0.002 | 97 % / 0.006 | 97 % / 0.006 | 83 % / 0.008 | 75 % / 0.063 | 43 % / 0.001 |

**Scale circles**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 378 | 96 % / 0.003 | 95 % / 0.006 | 95 % / 0.006 | 83 % / 0.007 | 68 % / 0.047 | 40 % / 0.003 |
| yes | 122 | 98 % / 0.004 | 98 % / 0.006 | 98 % / 0.006 | 81 % / 0.010 | 63 % / 0.044 | 41 % / 0.003 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 295 | 97 % / 0.003 | 97 % / 0.005 | 97 % / 0.006 | 83 % / 0.008 | 69 % / 0.044 | 42 % / 0.003 |
| yes | 205 | 96 % / 0.003 | 94 % / 0.006 | 94 % / 0.006 | 80 % / 0.008 | 62 % / 0.053 | 38 % / 0.003 |

**Dust**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 301 | 97 % / 0.003 | 96 % / 0.005 | 96 % / 0.006 | 83 % / 0.008 | 67 % / 0.049 | 43 % / 0.003 |
| yes | 199 | 95 % / 0.003 | 95 % / 0.006 | 95 % / 0.007 | 81 % / 0.008 | 66 % / 0.045 | 37 % / 0.003 |

**Overexposed**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 454 | 96 % / 0.003 | 96 % / 0.005 | 96 % / 0.006 | 84 % / 0.007 | 67 % / 0.045 | 43 % / 0.002 |
| yes | 46 | 93 % / 0.005 | 91 % / 0.028 | 91 % / 0.028 | 67 % / 0.015 | 61 % / 0.063 | 15 % / 0.078 |

**JPEG**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 427 | 96 % / 0.003 | 96 % / 0.005 | 96 % / 0.006 | 82 % / 0.008 | 67 % / 0.048 | 42 % / 0.003 |
| yes | 73 | 95 % / 0.004 | 95 % / 0.006 | 95 % / 0.008 | 82 % / 0.008 | 62 % / 0.043 | 33 % / 0.009 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 115 | 95 % / 0.003 | 96 % / 0.006 | 96 % / 0.006 | 85 % / 0.006 | 69 % / 0.036 | 37 % / 0.003 |
| 16-bit | 114 | 97 % / 0.003 | 96 % / 0.006 | 96 % / 0.006 | 82 % / 0.008 | 76 % / 0.044 | 46 % / 0.002 |
| 8-bit | 271 | 96 % / 0.003 | 96 % / 0.006 | 96 % / 0.006 | 81 % / 0.008 | 62 % / 0.050 | 40 % / 0.004 |

**Signal (fraction of full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 0.4 | 120 | 97 % / 0.004 | 97 % / 0.006 | 97 % / 0.006 | 88 % / 0.008 | 70 % / 0.050 | 42 % / 0.002 |
| ≥ 0.4 | 380 | 96 % / 0.003 | 96 % / 0.005 | 96 % / 0.006 | 81 % / 0.008 | 66 % / 0.044 | 40 % / 0.004 |

**Tilt (aspect)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| > 1.15 | 88 | 95 % / 0.003 | 94 % / 0.006 | 94 % / 0.006 | 64 % / 0.035 | 65 % / 0.050 | 39 % / 0.001 |
| none | 306 | 97 % / 0.003 | 97 % / 0.006 | 97 % / 0.006 | 93 % / 0.006 | 68 % / 0.045 | 42 % / 0.004 |
| ≤ 1.15 | 106 | 93 % / 0.003 | 93 % / 0.005 | 93 % / 0.005 | 66 % / 0.008 | 65 % / 0.046 | 39 % / 0.003 |

**PSF shape**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| defocus disk | 151 | 95 % / 0.003 | 95 % / 0.005 | 95 % / 0.006 | 79 % / 0.008 | 70 % / 0.035 | 40 % / 0.003 |
| elliptical Gaussian | 177 | 97 % / 0.003 | 95 % / 0.007 | 95 % / 0.008 | 80 % / 0.008 | 63 % / 0.062 | 43 % / 0.004 |
| round Gaussian | 172 | 97 % / 0.003 | 97 % / 0.005 | 97 % / 0.005 | 88 % / 0.008 | 68 % / 0.043 | 39 % / 0.003 |

**Lens distortion**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 343 | 95 % / 0.003 | 95 % / 0.006 | 95 % / 0.006 | 82 % / 0.008 | 67 % / 0.045 | 43 % / 0.001 |
| yes | 157 | 99 % / 0.003 | 97 % / 0.006 | 97 % / 0.006 | 83 % / 0.009 | 66 % / 0.046 | 35 % / 0.014 |

**Sharpening**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 435 | 97 % / 0.003 | 97 % / 0.005 | 97 % / 0.006 | 82 % / 0.007 | 66 % / 0.044 | 41 % / 0.002 |
| yes | 65 | 89 % / 0.008 | 91 % / 0.013 | 91 % / 0.014 | 83 % / 0.019 | 74 % / 0.086 | 37 % / 0.033 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| ss_0123.png | nan | +nan % | failed |
| ss_0076.png | 0.115 | +21.8 % |  |
| ss_0071.png | 0.055 | +0.0 % |  |
| ss_0069.png | 0.045 | +0.0 % |  |
| ss_0012.jpg | 0.042 | -1.2 % |  |
| ss_0023.png | 0.025 | +0.0 % |  |
| ss_0047.png | 0.022 | -1.7 % |  |
| ss_0018.jpg | 0.021 | +4.6 % |  |
| ss_0030.jpg | 0.019 | +5.2 % |  |
| ss_0083.jpg | 0.018 | -0.3 % |  |
| ss_0108.png | 0.017 | -0.2 % |  |
| ss_0036.png | 0.016 | +0.0 % |  |
| ss_0040.png | 0.015 | -1.9 % |  |
| ss_0025.png | 0.013 | +0.3 % |  |
| ss_0072.png | 0.013 | +5.7 % |  |
