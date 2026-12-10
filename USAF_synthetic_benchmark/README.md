# Realistic synthetic USAF benchmark

500 randomised USAF 1951 images with exact ground truth. They cover the variety a deployed tool will see,
and both readers are scored on them with no hints (no pixel size, no group).

![16 of the 500 images, with the truth and both readers' answers](results/sample_sheet.jpg)

## What varies

Every image is drawn from its own seed (`20261210 + index`), so the set regenerates exactly.

| Property | Range |
|---|---|
| Camera | 640×480 to 3088×2064, 12 sensor sizes; 8-bit (60 %), 12-bit or 16-bit |
| Magnification | 0.4–5 µm per pixel at the slide (log-uniform), so the limit falls anywhere from G3 to G7 |
| Framing | centred near the limit ± 35 % of the view (85 %) or anywhere on the slide; G0/G1 and the digits appear when in view; crops that cut through groups |
| Orientation | half within ±4° of 0/90/180/270°, half at any angle; mirrored 50 % |
| Polarity | bright bars on dark (65 %) or dark bars on bright |
| Optics | Gaussian PSF σ 0.6–4 px, elliptical up to 1.7:1 at any angle; a defocus disk on 30 %; radial lens distortion on 50 % (up to 4 % at the corner) |
| Light | signal 25–125 % of full scale (so ~45 % of images clip), stray-light floor, vignetting up to 45 %, a gradient of up to ±20 % |
| Sensor | shot noise (4k–30k e⁻ full well), read noise, hot pixels |
| Slide | dust specks and fibres (dark, or bright on a dark field) |
| File | PNG, or JPEG quality 70–95 on a quarter of the 8-bit images |

Not modelled: a PSF that changes across the field, laser speckle, and slides whose layout differs from the
standard one.

## How the truth is made

The slide is rasterised with exact area coverage at half the camera pixel. It is mapped through the camera
geometry and lens distortion onto a 2×2 sub-pixel grid, then blurred, binned to pixels, lit, given noise and
quantised.

Each bar set's contrast is computed from the same model in 1D:

1. The three bars are blurred by the PSF projected on the bar normal, plus the defocus disk's line spread
   and the raster's own blur.
2. The profile is sampled at the four sub-pixel offsets.
3. The gain, floor and clipping at that place in the frame are applied.

An element passes when both directions reach 20 % Michelson contrast and a line spans at least 1 px. The
limit is the last passing element before the first failure, coarse to fine, over the elements fully in the
frame.

**Check:** the truth was compared with noise-free renders, reading the rendered pixels along the same bars.
Where a line is wider than 4 px, the two agree to within 0.1 % on average (95th percentile 0.5–0.7 %). At
1.5–4 px the remaining 1–2 % comes from the check's own interpolation, not the truth.

## Results

| Reader | Exact | Within 1 element | Off by ≥ 1 group | No answer / crash | Contrast error, 95th pct | Median time per read* |
|---|---|---|---|---|---|---|
| Registration | **399 (80 %)** | **453 (91 %)** | 29 (6 %) | 15 | **1.9 %** | **14 s** |
| Matched filter | 299 (60 %) | 337 (67 %) | 90 (18 %) | 66 (54 crashes) | 8.7 % | 24 s |

\* 10 reads at a time on a 14-core laptop.

The two readers agree on 298 images; 90 % of those agreements are exactly right. Only registration is right
on 143 images, only the matched filter on 27, and both are wrong on 20.

The full tables are in [results/summary.md](results/summary.md), and [results/scores.csv](results/scores.csv)
has one row per image.

### Registration's weak spots

- **One element coarser (52 images)**, mostly where the limit line is under 2 px wide: there it is exact 64 %
  of the time but within one element 91 %.
- **Off by a whole group (29 images)**. Sixteen of them are the two-group jump that the nested layout allows.
  Its warning that "another pose fits almost as well" flags 11 of the 29, and fires on only 8 of the 453
  right reads.
- **Too little of the target (12 images with fewer than 12 elements in view)**: right on only 4. Six images
  give "no element of the template lands inside the image", and five more give "not located" when slide
  damage hides elements.

### Matched filter's weak spots

- **Dark bars**: exact on only 28 %, and off by at least one group on 50 %, mostly reading four groups
  coarser (a −24-element error on 51 images). On bright bars it is exact on 75 %.
- **Crashes (54)**: "Could not identify groups from the layout" (45); 36 of the 54 crashes are on views with fewer than 24 elements, which are only 19 % of the set;
  "Could not pair horizontal/vertical bar sets" (7).
- **Contrast near the limit** is less steady (95th percentile error 8.7 % against 1.9 %).
- Lens distortion, small images and oblique views each cost it 8–23 points of exact reads. Registration's
  results barely change with any of them.

## Running it

```bash
python3 make_realistic.py --n 500 --workers 8
```

```bash
python3 run_readers.py --workers 10
```

```bash
python3 score.py
```

- `make_realistic.py` writes `images/rs_NNNN.{png,jpg}`, plus a `.json` sidecar with every parameter and the
  per-element truth. This takes about 2 minutes and 1.1 GB.
- `run_readers.py` writes `runs/results.jsonl` and resumes where it stopped. This takes about 35 minutes.
- `score.py` writes `results/summary.md`, `results/scores.csv` and the breakdown by image property.

`images/` and `runs/` are not committed; the seeds regenerate them exactly.
