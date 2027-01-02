# Grid distortion reader

Reads an image of a **grid distortion target** (dots, crossing lines or a checkerboard) and measures the
**distortion** across the field, from the image alone. Give the grid's pitch and it also gives the **pixel size at
the sample** and the true magnification. It finds the grid by itself: the kind of pattern, dark or bright, the pitch in
pixels, any rotation, a tilted slide, and a grid that fills only part of the image. When there is no readable grid, it
says so instead of giving a number. Images are only read, never changed.

```bash
pip install -r requirements.txt
python grid_reader.py my_grid.png                                        # distortion: needs nothing else
python grid_reader.py my_grid.png --pitch 50                             # and the pixel size (pitch in µm)
python grid_reader.py my_grid.png --magnification 10 --camera-pixel 3.45 # works out the pitch, then the pixel size
python grid_reader.py folder/ --out results                              # every image in a folder
```

<p align="center">
  <img src="examples/results/dots_grid.png" width="900" alt="Reader output: the nodes found on a dot grid with their shift from the ideal grid, the distortion against field height, and what the model leaves">
</p>

*A simulated dot target ([`examples/`](examples)). Read: +3.101 ± 0.012 % at the outermost node. True: +3.108 %.*

## What you need to give

| Input | Needed for | If you leave it out |
|---|---|---|
| `--pitch` (µm) | Pixel size, magnification | Distortion only. For a checkerboard, the pitch is the side of one square |
| `--magnification` and `--camera-pixel` (µm) | Recognizing the pitch when you don't know it: nominal values are enough, if the pitch is one that targets are sold with | Give `--pitch` instead |
| `--pattern` | Only an image so blurred that dots, lines and a checkerboard look the same | Told from the image |

**For a good reading:** fill the field with the grid, focus on the center, avoid clipped (fully white) pixels, and
have at least 40 nodes in view, a few pixels or more apart. The slide need not be straight or perfectly level.

## What it gives

In `grid_results/` (or `--out`), for each image:

- `<name>_grid.json`: everything below, with uncertainties, a confidence grade (high, medium, low) and its reasons.
- `<name>_nodes.csv`: every node: where it is, where the ideal grid puts it, the distortion there, and the residual.
- `<name>_grid.png`: the figure above.

| Result | Meaning |
|---|---|
| `distortion.max_percent` | The largest distortion at any node: (actual height − ideal height) ÷ ideal height from the center of distortion. **Negative is barrel, positive is pincushion** (the sign convention of ISO 17850) |
| `distortion.corner_percent` | The same at the image's corner. Marked `corner_extrapolated` when there are no nodes near it |
| `distortion.tv_…_percent` | TV distortion: how much a straight line along the image's edge bends |
| `distortion.center_px`, `coefficients` | The center of distortion, and k1–k3 with the radius in units of the half diagonal |
| `geometry` | Unequal x and y scale, skew, and the change of scale across the image caused by a tilted slide. They are kept apart from the lens's distortion |
| `pixel_size_um`, `magnification`, `field_of_view_um` | With the pitch: at the center of distortion |
| `opencv` | The camera matrix and coefficients to undistort images with `cv2.undistort` |

Each uncertainty is meant to hold for at least 95 % of images. For the distortion it is usually many times the typical error, on purpose: coma that grows toward the
edge of the field moves every line or dot outward a little, which looks exactly like distortion, and a grid alone cannot tell the two apart. The more blurred the image, the more is allowed for this. To correct an image (the original stays as it is):

```python
import cv2, json, numpy as np
r = json.load(open("grid_results/my_grid_grid.json"))["opencv"]
flat = cv2.undistort(cv2.imread("my_image.png"), np.array(r["camera_matrix"]), np.array(r["dist_coeffs"]))
```

## How it works

1. **Find the grid** (`grid_nodes.py`). The image's autocorrelation, in tiles, gives the two steps from node to node. From
   where that is strongest, the grid is followed outward, each node predicted from its neighbors, so distortion doesn't lose it.
2. **Place every node.** All nodes are averaged into one picture of what a node looks like in this image, blur
   included. That picture is fitted to each node to a small fraction of a pixel. It is made symmetric, so it cannot pull nodes to
   one side; the uneven light is taken out, and the node's own bend from the distortion is put in.
3. **Fit the lens** (`grid_model.py`). A plane seen in perspective (which takes up rotation, tilt, unequal scales) followed by radial
   distortion around a free center. One to three terms are used, as many as the data support. Nodes that are off (dirt, damage)
   are left out.
4. **Check.** What the fit leaves is searched for smooth distortion that is not radial. It is reported, and
   it lowers the confidence.

## Accuracy

Tested on simulated camera images whose distortion is known exactly (`generate_grid.py`, which shares no code with the
reader): all three patterns, dark and bright, pitches of 5 to 400 px, −33 to +16 % distortion at the corner, any rotation,
tilt, blur, vignetting, noise, 8 and 12 bit, JPEG, dirt, partial grids and two grids in one view. The reader was developed on 500 of
them. The other 200 were made afterward, and the reader was not changed to suit them.

| | 200 unseen images | the 500 of the development |
|---|---|---|
| Grids found, kind of pattern right | 200 of 200 | 500 of 500 (in one, the blur leaves the kind open, and the reader says so) |
| Position of a node, RMS | 0.013 px median | 0.012 px |
| Distortion, worst error anywhere the grid reaches | 0.0016 % median, 0.034 % on 95 %, 0.49 % at worst | 0.0014 %, 0.027 %, 0.35 % |
| Pixel size (pitch known) | 0.0006 % median, 0.015 % on 95 %, 0.36 % at worst | 0.0005 %, 0.012 %, 0.61 % |

(Distortion errors are in percent of the field height, like the distortion itself: 3.10 % read as 3.11 % is an error of 0.01 %.)

At a corner the grid doesn't reach, the value is the curve carried on. It is off by 0.005 % (median) and 0.2 % (95 % of images), but by
up to 18 % in the worst, strongly distorted cases. Fill the field with the grid if you need the corner.

By confidence, on the 200 unseen images: high confidence (136 images) means within 0.014 % on 95 % of
them and 0.04 % at worst; medium (53) 0.040 % and 0.49 %; low (11) 0.14 % at worst.

**New images, with the current version** ([results](benchmark/results)): 200 more like these, and 120 made harsh with `benchmark/harsh.py` (dirt over the grid, a lamp spot, little light, overexposure).

| | 200 new | 120 harsh |
|---|---|---|
| Read | 198 (2 heavily damaged ones refused) | 117 |
| Distortion, worst error anywhere the grid reaches | 0.0015 % median, 0.026 % on 95 %, 0.52 % at worst | 0.0042 %, 0.047 %, 0.24 % |
| The same, high confidence only | 0.006 % on 95 %, 0.021 % at worst (127 images) | 0.010 %, 0.045 % (74) |
| Largest distortion within the stated uncertainty | 100 % | 100 % |
| The corner within its stated uncertainty | 99.5 % | 98.3 % |

In two, thin lines were taken for dots; the distortion was right all the same. These images have no coma. On the 40 microscopes of [`Combined_analysis`](../Combined_analysis),
which do, the corner was within the stated uncertainty in all 40, with errors of 0.005 % (median) and 0.16 % at worst.

**Images that are not grids:** 239 images of USAF targets, sector stars, noise, stripes and hexagonal arrays were all refused.

Run it again with:

```bash
python generate_grid.py --n 200 --seed 4242 --out benchmark/images
python benchmark/run_benchmark.py benchmark/images benchmark/results.jsonl --workers 6
```

## Limits

- **Its accuracy has not been tested on a photo of a real target yet**: it reads grid panels from two papers
  ([`Combined_analysis/examples/real`](../Combined_analysis/examples/real)), but their true
  distortion is not known. Simulated images can't cover everything that a real slide and microscope do. Check your first real images by
  eye in the figure: the blue points must sit on the nodes.
- The pixel size is as good as the pitch: makers give the pitch's tolerance, and it adds directly.
- A slide that is not flat, or a node pattern printed inaccurately, shows up as distortion.
- With several grids in view (multi-frequency slides), the one that covers the largest area is read, and the others are listed.
- Distortion that is not radial (a decentered lens) is reported in the check but is not in the fitted curve.
