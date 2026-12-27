# Sector-star benchmark: `images_lab` (500 images)

MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). Shares are of all images: a failed image, or no answer where the true value is within the star's range, counts as a miss; "beyond the range" is right when the truth is beyond the star's finest (or coarsest) frequency. The 90th percentile reads "miss" when more than 10 % are misses. Curve RMS is over the star's frequency range; coverage is the share of that range the method gives a curve for.

| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |
|---|---|---|---|---|---|---|---|---|
| Fourier, windows (main) | 1 | 77 % / 90 % | 1.8 % / 9.8 % | 93 % | 0.010 / 0.049 | 2.4 % | 99 % | 7.2 s |
| Fourier, windows, plateaus or extrapolated | 1 | 28 % / 46 % | 11.1 % / 32.3 % | 85 % | 0.046 / 0.107 | 12.2 % | 99 % | 4.9 s |
| Fourier, windows, extrapolated only | 1 | 29 % / 46 % | 10.6 % / 32.3 % | 86 % | 0.043 / 0.099 | 11.8 % | 99 % | 4.8 s |
| Fourier, whole circles | 1 | 27 % / 44 % | 10.6 % / 61.9 % | 77 % | 0.048 / 0.116 | 14.0 % | 85 % | 2.5 s |
| Michelson + Coltman | 1 | 34 % / 48 % | 6.4 % / miss | 45 % | 0.060 / 0.128 | 7.9 % | 53 % | 5.6 s |
| Spoke edges (e-SFR) | 1 | 12 % / 19 % | 7.3 % / miss | 24 % | 0.044 / 0.132 | 9.1 % | 0 % | 8.3 s |

Geometry (shared by all methods): spoke count right on 494 of 500 images; center error median 0.22 px, 95th percentile 2.24 px.

## Confidence

The main method grades its own result. What each grade was worth:

| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |
|---|---|---|---|---|
| high | 327 | 87 % / 97 % | 1.5 % | 100 % |
| medium | 65 | 71 % / 94 % | 2.8 % | 98 % |
| low | 107 | 50 % / 69 % | 3.9 % | 71 % |

## Where each method goes wrong

Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.

**Light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| fluorescence | 101 | 100 % / 0.007 | 61 % / 0.030 | 58 % / 0.031 | 52 % / 0.036 | 66 % / 0.044 | 23 % / 0.035 |
| reflected | 56 | 77 % / 0.017 | 29 % / 0.076 | 29 % / 0.070 | 25 % / 0.072 | 23 % / 0.074 | 14 % / 0.076 |
| transmitted, condenser | 217 | 90 % / 0.011 | 41 % / 0.048 | 43 % / 0.045 | 45 % / 0.049 | 41 % / 0.072 | 17 % / 0.047 |
| transmitted, diffuse LED | 126 | 89 % / 0.012 | 48 % / 0.044 | 49 % / 0.042 | 44 % / 0.048 | 55 % / 0.054 | 23 % / 0.039 |

**Condenser NA / objective NA**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.6-0.8 | 148 | 89 % / 0.011 | 39 % / 0.052 | 41 % / 0.048 | 44 % / 0.050 | 41 % / 0.072 | 16 % / 0.054 |
| 0.8-1 | 68 | 82 % / 0.013 | 22 % / 0.076 | 22 % / 0.063 | 21 % / 0.069 | 24 % / 0.072 | 19 % / 0.044 |
| < 0.6 | 57 | 91 % / 0.014 | 58 % / 0.044 | 60 % / 0.042 | 56 % / 0.040 | 44 % / 0.071 | 14 % / 0.074 |
| > 1 | 64 | 81 % / 0.018 | 23 % / 0.062 | 27 % / 0.063 | 27 % / 0.062 | 42 % / 0.062 | 23 % / 0.041 |
| incoherent | 163 | 99 % / 0.007 | 66 % / 0.027 | 64 % / 0.027 | 56 % / 0.033 | 67 % / 0.043 | 23 % / 0.034 |

**Objective**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 100x | 34 | 91 % / 0.011 | 35 % / 0.044 | 35 % / 0.040 | 38 % / 0.043 | 32 % / 0.063 | 15 % / 0.042 |
| 10x | 94 | 87 % / 0.012 | 48 % / 0.046 | 49 % / 0.043 | 46 % / 0.051 | 53 % / 0.069 | 20 % / 0.069 |
| 16x | 7 | 86 % / 0.010 | 43 % / 0.057 | 43 % / 0.057 | 29 % / 0.092 | 57 % / 0.084 | 0 % / 0.084 |
| 20x | 108 | 94 % / 0.010 | 54 % / 0.047 | 53 % / 0.045 | 44 % / 0.052 | 48 % / 0.061 | 23 % / 0.041 |
| 2x | 20 | 80 % / 0.005 | 65 % / 0.040 | 60 % / 0.041 | 60 % / 0.038 | 50 % / 0.064 | 30 % / 0.033 |
| 40x | 73 | 93 % / 0.012 | 36 % / 0.046 | 33 % / 0.045 | 42 % / 0.050 | 42 % / 0.057 | 14 % / 0.045 |
| 4x | 89 | 89 % / 0.010 | 43 % / 0.045 | 44 % / 0.042 | 40 % / 0.047 | 48 % / 0.054 | 24 % / 0.035 |
| 5x | 23 | 91 % / 0.010 | 48 % / 0.027 | 57 % / 0.027 | 39 % / 0.035 | 43 % / 0.058 | 13 % / 0.030 |
| 60x | 52 | 90 % / 0.009 | 42 % / 0.053 | 48 % / 0.052 | 50 % / 0.045 | 52 % / 0.059 | 15 % / 0.049 |

**NA**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.3-0.8 | 219 | 92 % / 0.010 | 50 % / 0.048 | 49 % / 0.047 | 44 % / 0.052 | 48 % / 0.062 | 19 % / 0.047 |
| < 0.3 | 161 | 89 % / 0.010 | 45 % / 0.040 | 47 % / 0.039 | 43 % / 0.044 | 49 % / 0.058 | 22 % / 0.035 |
| ≥ 0.8 | 120 | 90 % / 0.010 | 39 % / 0.048 | 41 % / 0.047 | 44 % / 0.046 | 45 % / 0.061 | 16 % / 0.047 |

**Optics**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| simple | 185 | 92 % / 0.010 | 49 % / 0.038 | 50 % / 0.035 | 50 % / 0.041 | 51 % / 0.054 | 16 % / 0.039 |
| well corrected | 315 | 90 % / 0.011 | 44 % / 0.048 | 44 % / 0.048 | 40 % / 0.053 | 45 % / 0.064 | 21 % / 0.045 |

**Airy radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 1-2 | 100 | 93 % / 0.012 | 60 % / 0.048 | 61 % / 0.046 | 53 % / 0.043 | 43 % / 0.077 | 34 % / 0.044 |
| 2-4 | 276 | 90 % / 0.010 | 45 % / 0.046 | 46 % / 0.042 | 43 % / 0.050 | 53 % / 0.056 | 18 % / 0.043 |
| < 1 (undersampled) | 17 | 82 % / 0.020 | 82 % / 0.031 | 76 % / 0.031 | 82 % / 0.024 | 47 % / 0.070 | 41 % / 0.034 |
| ≥ 4 | 107 | 90 % / 0.011 | 28 % / 0.047 | 28 % / 0.045 | 32 % / 0.054 | 37 % / 0.058 | 5 % / 0.049 |

**Star radius (px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 150-400 | 233 | 89 % / 0.010 | 45 % / 0.042 | 46 % / 0.040 | 47 % / 0.043 | 46 % / 0.062 | 16 % / 0.043 |
| < 150 | 64 | 88 % / 0.010 | 30 % / 0.054 | 31 % / 0.054 | 25 % / 0.056 | 30 % / 0.079 | 2 % / 0.025 |
| ≥ 400 | 203 | 93 % / 0.012 | 51 % / 0.048 | 51 % / 0.047 | 47 % / 0.052 | 55 % / 0.058 | 29 % / 0.045 |

**Cut by the frame**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 424 | 90 % / 0.010 | 44 % / 0.045 | 45 % / 0.043 | 43 % / 0.046 | 47 % / 0.061 | 18 % / 0.042 |
| yes | 76 | 92 % / 0.019 | 53 % / 0.050 | 51 % / 0.051 | 49 % / 0.061 | 50 % / 0.059 | 29 % / 0.048 |

**Exposure (clear level / full scale)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.5-1 | 294 | 96 % / 0.009 | 46 % / 0.044 | 46 % / 0.042 | 42 % / 0.049 | 47 % / 0.059 | 21 % / 0.040 |
| < 0.5 | 112 | 97 % / 0.009 | 53 % / 0.040 | 53 % / 0.035 | 54 % / 0.038 | 60 % / 0.052 | 22 % / 0.038 |
| overexposed | 94 | 66 % / 0.029 | 37 % / 0.062 | 38 % / 0.062 | 37 % / 0.055 | 35 % / 0.072 | 11 % / 0.105 |

**Field around the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| chrome | 277 | 91 % / 0.010 | 48 % / 0.044 | 49 % / 0.042 | 49 % / 0.045 | 49 % / 0.059 | 18 % / 0.046 |
| clear | 223 | 90 % / 0.012 | 42 % / 0.048 | 43 % / 0.045 | 37 % / 0.051 | 45 % / 0.061 | 21 % / 0.042 |

**Features beside the star**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 215 | 90 % / 0.010 | 46 % / 0.047 | 45 % / 0.046 | 45 % / 0.049 | 49 % / 0.061 | 17 % / 0.044 |
| yes | 285 | 91 % / 0.010 | 45 % / 0.044 | 47 % / 0.043 | 44 % / 0.047 | 47 % / 0.060 | 21 % / 0.044 |

**Lamp spot**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| gentle | 421 | 90 % / 0.010 | 44 % / 0.047 | 45 % / 0.044 | 45 % / 0.046 | 47 % / 0.061 | 19 % / 0.046 |
| steep | 79 | 91 % / 0.012 | 53 % / 0.042 | 53 % / 0.039 | 39 % / 0.066 | 53 % / 0.058 | 22 % / 0.039 |

**Stray light**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| < 8 % | 343 | 90 % / 0.011 | 45 % / 0.047 | 46 % / 0.043 | 43 % / 0.050 | 45 % / 0.064 | 19 % / 0.047 |
| ≥ 8 % | 157 | 92 % / 0.010 | 47 % / 0.044 | 46 % / 0.045 | 45 % / 0.044 | 54 % / 0.054 | 20 % / 0.042 |

**Halo**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 398 | 91 % / 0.010 | 49 % / 0.041 | 50 % / 0.038 | 48 % / 0.043 | 48 % / 0.061 | 20 % / 0.040 |
| yes | 102 | 88 % / 0.013 | 33 % / 0.070 | 30 % / 0.069 | 29 % / 0.068 | 45 % / 0.057 | 17 % / 0.062 |

**Spoke pairs N**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 32-48 | 263 | 91 % / 0.010 | 49 % / 0.044 | 50 % / 0.042 | 47 % / 0.044 | 51 % / 0.062 | 25 % / 0.047 |
| ≤ 30 | 50 | 90 % / 0.010 | 56 % / 0.042 | 62 % / 0.034 | 58 % / 0.040 | 40 % / 0.065 | 36 % / 0.030 |
| ≥ 60 | 187 | 89 % / 0.011 | 38 % / 0.048 | 36 % / 0.048 | 36 % / 0.054 | 45 % / 0.058 | 6 % / 0.047 |

**True MTF50 (cycles/px)**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 0.05-0.15 | 295 | 91 % / 0.010 | 37 % / 0.043 | 37 % / 0.042 | 37 % / 0.046 | 52 % / 0.052 | 14 % / 0.044 |
| < 0.05 | 48 | 88 % / 0.007 | 46 % / 0.033 | 48 % / 0.024 | 54 % / 0.042 | 40 % / 0.048 | 0 % / nan |
| beyond range | 45 | 100 % / 0.017 | 100 % / 0.053 | 100 % / 0.054 | 84 % / 0.065 | 100 % / 0.115 | 58 % / 0.043 |
| ≥ 0.15 | 112 | 86 % / 0.012 | 46 % / 0.055 | 47 % / 0.052 | 41 % / 0.053 | 20 % / 0.083 | 28 % / 0.047 |

**Photons at the clear level**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 300-1500 | 40 | 100 % / 0.009 | 55 % / 0.034 | 52 % / 0.036 | 55 % / 0.035 | 60 % / 0.046 | 22 % / 0.040 |
| < 300 | 15 | 100 % / 0.013 | 53 % / 0.033 | 47 % / 0.032 | 47 % / 0.038 | 67 % / 0.033 | 13 % / 0.037 |
| ≥ 1500 | 445 | 89 % / 0.011 | 44 % / 0.047 | 46 % / 0.045 | 43 % / 0.050 | 46 % / 0.062 | 19 % / 0.046 |

**Border ring**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 426 | 90 % / 0.011 | 46 % / 0.047 | 47 % / 0.045 | 45 % / 0.048 | 48 % / 0.061 | 20 % / 0.044 |
| yes | 74 | 92 % / 0.009 | 43 % / 0.041 | 43 % / 0.041 | 39 % / 0.048 | 45 % / 0.055 | 18 % / 0.046 |

**Color camera**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| no | 457 | 90 % / 0.010 | 45 % / 0.047 | 46 % / 0.044 | 43 % / 0.050 | 48 % / 0.061 | 19 % / 0.044 |
| yes | 43 | 91 % / 0.015 | 53 % / 0.038 | 51 % / 0.037 | 51 % / 0.044 | 47 % / 0.053 | 19 % / 0.044 |

**Bit depth**

| | Images | Fourier, windows (main) | Fourier, windows, plateaus or extrapolated | Fourier, windows, extrapolated only | Fourier, whole circles | Michelson + Coltman | Spoke edges (e-SFR) |
|---|---|---|---|---|---|---|---|
| 12-bit | 189 | 90 % / 0.010 | 41 % / 0.046 | 43 % / 0.042 | 41 % / 0.054 | 45 % / 0.061 | 18 % / 0.045 |
| 16-bit | 113 | 95 % / 0.010 | 51 % / 0.044 | 52 % / 0.043 | 47 % / 0.044 | 50 % / 0.055 | 22 % / 0.042 |
| 8-bit | 182 | 88 % / 0.012 | 45 % / 0.047 | 45 % / 0.047 | 45 % / 0.047 | 49 % / 0.063 | 18 % / 0.044 |
| 8-bit JPEG | 16 | 81 % / 0.011 | 62 % / 0.045 | 62 % / 0.042 | 56 % / 0.040 | 50 % / 0.056 | 31 % / 0.048 |

## Largest curve errors of the main method

| Image | Curve RMS | MTF50 error | Note |
|---|---|---|---|
| sl_0312.png | nan | +nan % | failed |
| sl_0052.png | 0.294 | +inf % |  |
| sl_0239.png | 0.207 | +53.1 % |  |
| sl_0008.jpg | 0.177 | +37.2 % |  |
| sl_0087.png | 0.123 | +12.1 % |  |
| sl_0058.png | 0.119 | -28.2 % |  |
| sl_0055.png | 0.106 | -13.1 % |  |
| sl_0098.png | 0.091 | +17.0 % |  |
| sl_0111.png | 0.083 | +8.9 % |  |
| sl_0069.png | 0.082 | +2.3 % |  |
| sl_0107.png | 0.075 | -8.4 % |  |
| sl_0091.png | 0.068 | +0.0 % |  |
| sl_0065.png | 0.052 | +8.9 % |  |
| sl_0103.jpg | 0.052 | -9.8 % |  |
| sl_0023.png | 0.052 | +10.1 % |  |
