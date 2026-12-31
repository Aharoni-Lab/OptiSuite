40 sets, seed 16180339, with the current version.

Median / 90th percentile of the error.

| Images given | Sets | Wavefront over the field (waves) | at the corners | MTF, center | MTF, corners | MTF50, center (%) | MTF50, corners (%) | Pixel size (%) | Distortion (%) |
|---|---|---|---|---|---|---|---|---|---|
| usaf | 40 of 40 | 0.099 / 0.147 | 0.110 / 0.177 | 0.035 / 0.124 | 0.048 / 0.186 | 6.8 / 22.9 | 12.6 / 42.7 | 0.417 / 1.601 | - |
| star | 40 of 40 | 0.054 / 0.121 | 0.073 / 0.162 | 0.014 / 0.083 | 0.041 / 0.174 | 3.3 / 14.6 | 12.0 / 42.8 | - | - |
| grid | 40 of 40 | 0.070 / 0.125 | 0.070 / 0.124 | 0.029 / 0.060 | 0.022 / 0.065 | 6.8 / 15.7 | 6.5 / 16.3 | 0.009 / 0.036 | 0.005 / 0.017 |
| star + usaf | 40 of 40 | 0.050 / 0.111 | 0.060 / 0.156 | 0.032 / 0.108 | 0.051 / 0.186 | 6.5 / 19.7 | 13.3 / 43.2 | 0.417 / 1.601 | - |
| usaf + grid | 40 of 40 | 0.070 / 0.119 | 0.074 / 0.125 | 0.027 / 0.064 | 0.025 / 0.071 | 6.3 / 14.5 | 6.9 / 18.0 | 0.011 / 0.036 | 0.005 / 0.017 |
| star + grid | 40 of 40 | 0.048 / 0.090 | 0.052 / 0.094 | 0.028 / 0.062 | 0.021 / 0.059 | 7.6 / 14.9 | 6.9 / 14.5 | 0.009 / 0.036 | 0.005 / 0.017 |
| star + usaf + grid | 40 of 40 | 0.046 / 0.094 | 0.055 / 0.095 | 0.024 / 0.063 | 0.023 / 0.064 | 6.6 / 14.2 | 6.7 / 15.9 | 0.011 / 0.036 | 0.005 / 0.017 |

True wavefront over the field: median 0.105 waves RMS.
- star -> star+usaf: wavefront error 0.054 -> 0.050, better in 21 of 40 sets
- star -> star+grid: wavefront error 0.054 -> 0.048, better in 27 of 40 sets
- usaf -> usaf+grid: wavefront error 0.099 -> 0.070, better in 29 of 40 sets
- star+usaf -> star+usaf+grid: wavefront error 0.050 -> 0.046, better in 25 of 40 sets
- star+grid -> star+usaf+grid: wavefront error 0.048 -> 0.046, better in 15 of 40 sets
- usaf+grid -> star+usaf+grid: wavefront error 0.070 -> 0.046, better in 33 of 40 sets
