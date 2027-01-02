# OptiSuite

**An open-source platform for characterizing optical microscopes.**

OptiSuite measures how well a microscope performs (resolution, point-spread function, spectrum,
light power, and the illumination at the sample plane) using one 3D-printed characterization plate
and software that moves the plate under the microscope, takes the images and analyzes them. Instead
of swapping test slides and instruments by hand, every test target sits in a fixed position on the
plate, so a whole characterization can run as one routine.

The analysis also works on its own: if you already have an image of a test target, start at [Quick start](#quick-start).
You don't need the plate or the stage.

**Contents:** [Quick start](#quick-start) · [What you need to give](#what-you-need-to-give) ·
[The plate](#the-characterization-plate) · [How it works](#how-it-works) · [USAF](#usaf-resolution-analysis) ·
[Sector star](#sector-star) · [Grid](#grid-distortion-target) · [All targets together](#one-analysis-from-all-your-targets) ·
[Web apps](#web-apps) · [Repository layout](#repository-layout) · [Hardware](#hardware) ·
[Related tools](#related-tools) · [Status](#status)

<p align="center">
  <img src="Images/characterization_plate_neuron_display.png" width="700" alt="CAD rendering of the OptiSuite characterization plate with the light kit and the neuron display in a box under the plate">
</p>

## Quick start

You need Python 3.9 or newer. Get the code and install what the readers use:

```bash
git clone https://github.com/Aharoni-Lab/OptiSuite.git
cd OptiSuite/Combined_analysis
pip install -r requirements.txt
```

This installs what all the readers need. Then give your images, **one, two or three of them, in any order**:

```bash
python analyze.py image1.png                                  # one target
python analyze.py image1.png image2.png image3.png            # two or three, from the same microscope
```

It **recognizes by itself which target each image shows** (USAF 1951 slide, sector star or grid) and uses all of them for one result:
pixel size, MTF, aberrations, and with a grid the distortion.

For everything about one target, use its own reader:

| Target | Folder | Run there |
|---|---|---|
| USAF 1951 slide | [`USAF_reader/`](USAF_reader) | `python read_usaf.py my_image.png` |
| Sector (Siemens) star | [`Sector_star_reader/`](Sector_star_reader) | `python star_reader.py my_star.png` |
| Grid distortion target | [`Grid_distortion_reader/`](Grid_distortion_reader) | `python grid_reader.py my_grid.png` |

Each command writes its numbers (JSON) and figures to a results folder, and says how far its answer can be trusted (high, medium or
low confidence, and why). **Your images are only read, never changed.**

### What you need to give

Only the image. A few numbers about your microscope add results or make them more certain:

| Input | Option | What it adds | If you leave it out |
|---|---|---|---|
| Nominal magnification and camera pixel (µm) | `--magnification`, `--camera-pixel` | **USAF:** certain group numbers, since the slide looks the same every two groups. **Star:** results in lp/mm. **Grid:** recognizes the pitch | **USAF:** the printed numbers and the layout decide; when they can't, the confidence is low. **Star:** cycles per pixel only |
| NA of the objective | `--na` | More certain aberrations | The aberrations are less certain. Resolution and distortion don't need it |
| Pitch of the grid (µm) | `--pitch` | **Grid:** pixel size and true magnification | Distortion only |
| Wavelengths (µm) | `--wavelengths` | Aberrations for your light | White light (0.47, 0.55, 0.63 µm) is assumed |

Nominal values are enough for the magnification and the camera pixel: within about ±40 % for the USAF slide.

## The characterization plate

The plate holds every test target and sensor in a known position, so the motorized stage can move
from one test to the next. It is the size of a well plate, so it fits a stage with a well-plate holder.

<p align="center">
  <img src="Images/characterization_plate_stations.png" width="900" alt="The plate with its stations labeled: image sensor, fluorescence slide, resolution target, two slides, transmission window, alignment pin, spectrometer or color sensor, power meter or MCU">
</p>

| Station | What it measures |
|---|---|
| **Resolution target** (USAF 1951) | Finest resolved line pair and the contrast at each spatial frequency |
| **Fluorescence slide** | How even the excitation light is across the field |
| **PSF slide** (in a slide opening) | Point-spread function: the image of a sub-resolution point, showing blur and aberrations |
| **Spectrometer** | Spectrum of the illumination or the projected light |
| **Power meter** | Light power at the sample plane |
| **Image sensor** (at the sample plane) | The illumination itself, imaged directly: its intensity and uniformity across the field, the excitation PSF (the focused spot), and the shape of patterned illumination (e.g. structured or projected patterns) |

An optional light kit made from ready-made boards goes in the two round openings, in place of the spectrometer and the power
meter: a color sensor and a small controller (MCU). It shows the color and the relative level of the light, not the power in mW.

An optional **neuron display** goes in the right slide opening, for labs without an active neural sample. A small display under the
plate, shrunk about 10 times by a webcam lens, shows up to 250 cell-sized dots that fire and fade like neurons with a calcium indicator.
The software saves which one fired when, so you can check your cell detection against the truth. It makes its own light, so it does not
test the excitation light. It plugs into the light kit, hangs 46 mm below the plate, and its bought parts cost about $37.

<p align="center">
  <img src="Build_package/figures/Neuron_display_section.png" width="700" alt="Cut through the neuron display: the display at the bottom, a light shade, the upside-down webcam lens, and the tiny picture at the sample height">
</p>

**To build the plate,** see [`Build_package/`](Build_package): the [build guide](Build_package/Build_guide.pdf), parts list, print files,
CAD and software. The pictures here are CAD renderings; this version has not been printed or tested on hardware yet.
Pictures of earlier designs are in [`Images/`](Images).

## How it works

```
 PyQt control app  ──ZeroMQ──▶  SC3U stage controller  ──serial──▶  motorized XYZ stage
 (cameras, routines,                (C#, Windows)
  autofocus, analysis)
        │
        ▼
 camera images  ──▶  analysis (USAF resolution, focus)  ──▶  results, plots, logs
```

1. **Camera and stage control.** A PyQt desktop app runs one or more DaHeng cameras (live view,
   exposure, gain, screenshots and recording). It sends move commands over ZeroMQ to the stage
   controller.
   **Micro-Manager:** the app can also use [Micro-Manager](https://micro-manager.org) through
   [Pycro-Manager](https://pycro-manager.readthedocs.io) as its camera and stage backend
   (Backend = Pycro-Manager), so OptiSuite works with hardware Micro-Manager already supports.
   Micro-Manager can run with its GUI or headless (no GUI). This backend is currently on the
   `usaf_target` branch.
2. **Stage routines.** A routine is a list of plate positions. The app moves to each station in turn,
   with soft travel limits, and can pause and resume between steps.
3. **Autofocus.** Focus is found by scoring image sharpness (Laplacian variance, Tenengrad or
   Brenner) through a Z sweep.
4. **Analysis.** Images are analyzed automatically, one reader per target:

   | Target | Reader | What it measures |
   |---|---|---|
   | USAF 1951 | [`USAF_reader/`](USAF_reader) | Resolution limit, contrast, pixel size, PSF, MTF, aberrations |
   | Grid distortion target | [`Grid_distortion_reader/`](Grid_distortion_reader) | Distortion across the field, pixel size |
   | Sector star | [`Sector_star_reader/`](Sector_star_reader) | MTF in every direction, aberrations |
   | **Any one, two or all three** | [`Combined_analysis/`](Combined_analysis) | One result from all of them: pixel size, MTF over the field, aberrations, distortion |

   These readers are run from the command line, on saved images.

## USAF resolution analysis

Give the [USAF reader](USAF_reader) one image of the USAF 1951 target:

```bash
cd USAF_reader
pip install -r requirements.txt
python read_usaf.py my_image.png                                         # 20 % contrast threshold
python read_usaf.py my_image.png --magnification 10 --camera-pixel 3.45  # recommended: settles the group numbers
python read_usaf.py my_image.png --aberrations --na 0.25                 # also the lens's aberrations
```

It gives **one answer with a confidence grade**. Inside, the slide is found in two unrelated ways: the
[registration method](USAF_reader/registration) measures, and the [matched filter](USAF_reader/matched_filter) checks it, bar set
by bar set, and corrects it where it is shown to be off. How that works, and how accurate it is:
[USAF_reader](USAF_reader/README.md).

The pixel size is measured from the slide itself. The resolution limit, the contrast, the PSF, the MTF and the field map need no
optical parameters. `--contrast` changes the threshold from 20 %.

The [registration reader](USAF_reader/registration) fits the ideal slide to the image, so it knows where every
bar set is, and reads the printed group numbers to tell apart nested groups that look alike.

**Dirt on the slide.** A bar set that fails the contrast test and has lost more than a quarter of its light, under a speck,
a fiber or the edge of a mount, is left out of the limit, because the failure may be the dirt's and not the lens's. One that is dimmed but still
resolved counts like any other. The notes name what was left out.

The reader reports:

- **The resolution limit**: the finest element that still reaches the contrast threshold, in lp/mm and µm.
- **Contrast per element**: of the horizontal and the vertical lines (Michelson, and a lock-in
  modulation), checked by a single raw scan line through each bar set.
- **The pixel size at the sample** the fit implies, and the slide's rotation and mirroring.
- **The MTF** (modulation transfer function): two independent measurements.
  - **From the PSF.** The system's point-spread function is estimated from the registered bars near
    the limit, and the MTF is its Fourier transform, across the horizontal and the vertical lines.
  - **Slanted edge.** ISO 12233 style, from the long edges of the largest bar sets. A figure shows which edges
    were used, which were left out and why (clipped, misplaced, dim), and each step from the edge profile to
    the MTF.

  Both give MTF50, MTF20, MTF10 and the MTF at Nyquist, in cycles/px and lp/mm. When they agree, both are
  probably right. When they differ, the usual reasons are a PSF that changes across the field, or clipping.
  `--no-mtf` skips both.
- **The aberrations** (`--aberrations`, a few minutes): the PSF measured all over the field, and the classic
  (Seidel) wavefront fitted to it: defocus, spherical, coma, astigmatism and field curvature in waves, the RMS
  wavefront error and Strehl ratio across the field. Give the objective's NA (`--na`) when it's known.
- **A field map** (`usaf_field_map.py`): blur along x and y per bar set and across the field, the distortion,
  and the slanted-edge MTF, pooled and for each large bar set on its own (a sharpness map across the field).

The field map is a separate command:

```bash
cd registration
python usaf_field_map.py my_image.png   # field_map_results/: <stem>_field.json/.csv, _field_map.png, _field_slanted_edge.png
```

**What the output looks like.** An image taken with one of the microscopes (`Image0001`), read with the defaults:

<p align="center">
  <img src="Images/usaf_example_output.png" width="900" alt="Reader output on a microscope image: the registered target with every matched bar set outlined, the contrast per element against frequency, and the MTF">
</p>

(a) The ideal slide fitted to the image: 72 bar sets matched (green passes, red fails, orange the limit) and
a pixel size of 1.99 µm at the sample. The limit at 20 % contrast is **group 5 element 5, 50.8 lp/mm** (9.8 µm
lines). (b) The contrast of every element, horizontal and vertical lines, falling through 20 % at the limit.
(c) The MTF from the PSF (solid) and from the slanted edge (dash-dot), with the bar contrasts on it: MTF50
36–40 lp/mm from the PSF, 45–46 from the edges. With `--aberrations` (NA 0.3) the same image gives
[this figure](USAF_reader/registration/aberration_examples/na0.3/Image0001%20%281%29_aberrations.png).

**PSF and aberrations.** The same image, with `--aberrations --na 0.3` and the field map (`usaf_field_map.py`):

<p align="center">
  <img src="Images/usaf_psf_aberrations.png" width="900" alt="PSF and aberrations of a microscope image: the measured PSF, its profiles, the blur of every bar set across the field, and the RMS wavefront error across the field">
</p>

(a) The PSF measured from the registered bars near the limit, at the sample's scale. (b) Its profiles across
both line directions: a sharper core than a Gaussian of the same width, and wider tails. (c) The field map: the
blur of each bar set where it sits in the field (σ about 5 µm, larger on the big bars toward the edges; part of
that trend is bar size, as the field map's notes say). (d) The aberration fit: the RMS wavefront error grows
from near diffraction-limited at the center (Strehl 0.98) to about 0.9 waves at the last measured bar set,
mostly as astigmatism and a focus tilt (the slide or sensor slightly tilted). At NA 0.3 the Airy disc is
smaller than a pixel here, so these coefficients describe the blur rather than the lens alone; see
[Aberrations](USAF_reader/registration/README.md#aberrations).

<details>
<summary>The full aberration figure: the data against the fitted model at each field point, and the wavefront maps</summary>

<p align="center">
  <img src="USAF_reader/registration/aberration_examples/na0.3/Image0001%20(1)_aberrations.png" width="900" alt="Aberration fit of a microscope image: field points, data and model patches, wavefront maps and RMS wavefront across the field">
</p>
</details>

<details>
<summary>Output files of the reader (in <code>usaf_results/</code>, or <code>--out</code>)</summary>

| File | What it shows |
|---|---|
| `<stem>_usaf.json` | **The answer**: the limit, its range, pixel size, confidence and reasons, and every element's contrast |
| `<stem>_registration.json` / `.csv` | The details of the fit: every element's contrast and pass/fail, the limit, pixel size, pose; the JSON also has the `mtf` and `mtf_slanted_edge` results (and `aberrations`, with `--aberrations`) |
| `<stem>_registration_overlay.png` | Every fitted bar set outlined (green passes, red fails, orange the limit), with the scan lines |
| `<stem>_registration_check.png` | The capture (green) against the fitted model (magenta): the quickest check that the fit worked |
| `<stem>_registration_scan_zoom.png` | Close-up of the elements around the limit, pixel by pixel |
| `<stem>_registration_ctf.png` | Contrast against frequency, both line directions |
| `<stem>_registration_mtf.png` / `.csv` | The MTF from the PSF (solid) and the slanted edge (dash-dot), against lp/mm and cycles/px, with MTF50 and the bar contrasts marked |
| `<stem>_registration_slanted_edge.png` | The slanted-edge MTF: the edges used (and left out, and why) on the image, the edge and line spread, the MTF, and the steps |
| `<stem>_registration_aberrations.png` | With `--aberrations`: the field points, data against the fitted model at each, the wavefront at the center, edge and corner, and the RMS wavefront across the field |
| `<stem>_registration_scanlines.png` / `.csv` | One raw scan line through each bar set, against the reader's profile |

</details>

**Accuracy** on [simulated images](USAF_reader/synthetic_benchmark) with exact truth:

- **Resolution limit:** on 200 clean images it had not seen before, with no input, within one element of the truth on 99 % and exact on 93 %.
- **High confidence is nearly always right, but no guarantee.** On 250 newer images, with a rough scale given, the high-confidence
  answers were within one element on 127 of 129 clean slides and 68 of 70 dirty ones. The [USAF reader](USAF_reader/README.md) has the details.
- **Dirt over the bars is the hard case.** On 200 other images with something over the bars, and a rough scale given, the limit was
  exactly the lens's on 113. See [the obstructed set](USAF_reader/synthetic_benchmark/README.md#the-obstructed-set).
- **MTF50 from the PSF:** median error 1.5 % (realistic), 6.7 % (aberrated microscopy).
- **MTF50 from the slanted edge:** median error 0.1 % (realistic), 8.9 % (microscopy), where there are
  unclipped bars wide enough for the blur. Overexposed images, with the large bars clipped, get none.
- **Aberrations** (60 microscopy images, NA given): the RMS wavefront error within 5 % where the optics
  don't vignette (8 % where they do); coma within 0.03 waves and spherical within 0.04 (median), defocus 0.04,
  astigmatism 0.07 and field curvature 0.19. Vignetting makes coma and astigmatism much less reliable.

The details are in each folder's README.

## Sector star

[`Sector_star_reader/`](Sector_star_reader) reads an image of a sector (Siemens) star:

```bash
cd Sector_star_reader
pip install -r requirements.txt
python star_reader.py my_star.png                                              # the MTF, from the image alone
python star_reader.py my_star.png --aberrations --pixel-size 0.65 --na 0.3     # also the lens's aberrations
```

It gives the MTF in 8 directions with MTF50 and MTF10, corrected for the light of a condenser, and grades its confidence in each
result. With `--aberrations` it also fits the wavefront at the star: defocus, spherical, coma, astigmatism, trefoil and the next
order, with the RMS wavefront error and Strehl ratio.

On simulated microscope images with a known wavefront, the wavefront at the star is off by 0.007 to 0.035 waves RMS (median, by image
set) when the NA is given.

## Grid distortion target

[`Grid_distortion_reader/`](Grid_distortion_reader) reads an image of a grid distortion target: dots, crossing lines or a checkerboard,
dark or bright, at any angle:

```bash
cd Grid_distortion_reader
pip install -r requirements.txt
python grid_reader.py my_grid.png               # the distortion, from the image alone
python grid_reader.py my_grid.png --pitch 50    # and the pixel size (the grid's pitch in µm)
```

It gives the distortion across the field (barrel or pincushion) with its uncertainty, the center of distortion, the pixel size and
true magnification, any tilt of the slide, and the coefficients to correct images with OpenCV.

<p align="center">
  <img src="Grid_distortion_reader/examples/results/dots_grid.png" width="900" alt="Grid reader output: the nodes of a dot grid with their shift from the ideal grid, the distortion against field height, and what the model leaves">
</p>

On 200 simulated images it had not seen before (198 were read), with strong and weak distortion, the distortion anywhere in the field is off by
0.0015 % (median) and within 0.026 % on 95 % of them; with dirt and bad light, 0.004 % and 0.047 %. On real targets it has only been tried on a few small figure panels from papers,
where the true distortion isn't known.

## One analysis from all your targets

[`Combined_analysis/`](Combined_analysis) takes an image of a USAF slide, a sector star, a grid, or any one or two of them, from the same
microscope, and gives **one result that uses every image**:

```bash
cd Combined_analysis
pip install -r requirements.txt
python analyze.py image1.png image2.png image3.png --na 0.3 --pitch 50
```

The order doesn't matter: which target each image shows is recognized.

One model of the lens is fitted to all images at once. The star measures it best at one place, the grid shows how it changes across the field and gives the
distortion, and the USAF slide and the grid give the pixel size. The report says which image each number comes from and whether the images agree.

<p align="center">
  <img src="Combined_analysis/examples/results/usaf_star_grid_combined.png" width="900" alt="Combined analysis of a sector star, a USAF slide and a dot grid: the images with the places measured, the MTF from all of them, each image's own MTF against the common model, which image each aberration is known from, the wavefront, and the distortion">
</p>

On 40 simulated microscopes that were not used for tuning, the median error of the wavefront over the field fell from 0.10 waves with the USAF slide alone, 0.07 with the
grid alone and 0.054 with the sector star alone to **0.046 with all three**, and was below 0.1 in 9 of 10. The star and the grid bring nearly all of that gain; the USAF slide
adds an independent check, the resolution limit read from real bars, and the scale if the grid's pitch isn't known. It also reads real panels from published papers, but their true values aren't known.

## Web apps

**Optical Aberration Playground** ([`optical_aberration_playground/`](optical_aberration_playground)): an interactive textbook and
lab for learning imaging optics, from wavefronts and aberrations to the PSF, the MTF and the image on a sensor. It is for learning, and measures nothing. It needs
Node.js 20 or newer:

```bash
cd optical_aberration_playground
npm install
npm run dev
```

**OptiSuite Web** ([`Optsuite_Web/`](Optsuite_Web)): upload an image of a USAF 1951 slide in the browser and get the finest resolved element, in lp/mm, with
an overlay. Microscope profiles and saved reports need an account (Supabase). It needs Python 3.11 or newer, Node.js and GNU Make (on Windows, `.\dev.cmd` instead of `make`):

```bash
cd Optsuite_Web
make
```

OptiSuite Web has its own reading method, based on trained neural networks, and doesn't use the [USAF reader](USAF_reader) yet. The two can give different
answers. The accuracy figures on this page are for the USAF reader only.

## Repository layout

One folder per test target, and one that combines them. Each has its simulator and its accuracy tests inside.

| Folder | Contents |
|---|---|
| [`USAF_reader/`](USAF_reader) | Reads a **USAF 1951 slide**: resolution limit, contrast per element, pixel size, MTF, aberrations. Inside are its two methods ([`registration/`](USAF_reader/registration) measures, [`matched_filter/`](USAF_reader/matched_filter) checks) and its [test on 1,600 simulated images](USAF_reader/synthetic_benchmark). See its [README](USAF_reader/README.md). |
| [`Sector_star_reader/`](Sector_star_reader) | Reads a **sector (Siemens) star**: MTF in 8 directions, MTF50 and MTF10, aberrations. See its [README](Sector_star_reader/README.md). |
| [`Grid_distortion_reader/`](Grid_distortion_reader) | Reads a **grid distortion target** (dots, lines or checkerboard): distortion, pixel size, lens-correction coefficients. See its [README](Grid_distortion_reader/README.md). |
| [`Combined_analysis/`](Combined_analysis) | **One result from any of these images, alone or together**: recognizes the targets and combines them into pixel size, MTF over the field, aberrations and distortion. See its [README](Combined_analysis/README.md). |
| [`optical_aberration_playground/`](optical_aberration_playground) | Interactive web app for learning optical aberrations: Seidel and Zernike wavefronts, ray fans, diffraction PSF and MTF, aperture effects and simulated imaging, with guided experiments. Separate from the USAF readers. See its [README](optical_aberration_playground/README.md). |
| [`Optsuite_Web/`](Optsuite_Web) | Web app that reads the resolution limit from an uploaded USAF image, with its own method. See its [README](Optsuite_Web/README.md). |
| [`Python versions/OCS_current_workspace_052825/archive/SC3U_control/`](Python%20versions/OCS_current_workspace_052825/archive/SC3U_control) | Windows program (C#) for the SC3U stage controller, already built. Receives move commands over ZeroMQ and publishes stage events. Its source code is in an [earlier version of this repository](https://github.com/Aharoni-Lab/OptiSuite/tree/589d33d/SC3U_stage_control). |
| [`Python versions/OCS_current_workspace_052825/`](Python%20versions/OCS_current_workspace_052825) | Current Python workspace: camera and stage control app, stage routines, autofocus and ZeroMQ workers. |
| [`Python versions/archive/SC3U_Headless_C++_Library_093025/`](Python%20versions/archive/SC3U_Headless_C++_Library_093025) | Headless C++ stage-control library (no GUI) with build instructions. |
| [`Build_package/`](Build_package) | Everything needed to build the characterization plate: build guide, parts list, print files, CAD and software. |
| [`Images/`](Images) | Pictures of the plate, current and earlier designs. |
| `Python versions/` (other folders) | Older and obsolete versions, kept for reference. |

## Hardware

- Motorized XYZ stage with an SC3U controller
- DaHeng industrial cameras (`gxipy` SDK)
- Or any camera and stage that Micro-Manager supports, through the Pycro-Manager backend
- 3D-printed characterization plate with a USAF 1951 target, a PSF slide, a spectrometer, a power meter and an
  image sensor at the sample plane

## Related tools

Other free or open tools that measure, model or teach the same things. None of them is part of OptiSuite.

**Interactive optics apps**

- [Optics and Lasers: interactive apps](https://goncalofigueira.github.io/optics-lasers-apps/) (Gonçalo
  Figueira, Técnico Lisboa): browser simulations with worksheets on dispersion, ultrashort pulses, laser gain,
  oscillators and resonator modes.
- [Ray Optics Simulation](https://phydemo.app/ray-optics/): build lenses, mirrors and prisms in the browser
  and trace rays through them.
- [Nikon MicroscopyU](https://www.microscopyu.com/): microscopy articles and interactive tutorials on
  objectives, resolution, contrast methods and fluorescence.
- [PhET simulations](https://phet.colorado.edu/): free interactive physics simulations, including
  geometric optics and the bending of light.

**Resolution and MTF measurement**

- [MTF Mapper](https://sourceforge.net/p/mtfmapper/home): slanted-edge MTF (similar to ISO 12233) and
  MTF50 maps from test-chart photos.
- [Imatest](https://www.imatest.com/): commercial image-quality testing (SFR, MTF, star charts, distortion,
  noise) for cameras and lenses.
- [ImDecorr](https://github.com/Ades91/ImDecorr): resolution of a single image by decorrelation analysis,
  without a test target.
- [NanoJ-SQUIRREL](https://github.com/superresolusian/NanoJ-SQUIRREL): Fiji plugin for quality and
  resolution maps of super-resolution images.

**Microscope quality control**

- [MetroloJ_QC](https://github.com/MontpellierRessourcesImagerie/MetroloJ_QC): Fiji plugin for routine
  microscope checks: PSF from beads, field illumination, co-registration, detector noise.
- [PSFj](https://focalplane.biologists.com/resources/psfj): resolution across the field from images of
  fluorescent beads ([paper](https://www.nature.com/articles/nmeth.3102)).
- [QUAREP-LiMi](https://quarep.org/): community effort on quality assessment and reproducibility in light
  microscopy, with shared protocols.

**Lens design**

- [MapleRay Lens Generator](https://github.com/XekBao/MapleRay-LensGenerator) (Xiangjiang Bao, MIT license):
  Windows desktop app that searches for lens prescriptions that meet targets such as focal length, f-number
  and field, then shows ray paths, spot diagrams and distortion. Also covers macro, telecentric, periscope
  and anamorphic systems, and exports batches as datasets.

**PSF and wavefront modeling**

- [PSF Generator](https://bigwww.epfl.ch/algorithms/psfgenerator/) (EPFL): 3D microscope PSFs from
  physical models (Born and Wolf, Gibson and Lanni, Richards and Wolf, and others).
- [prysm](https://github.com/brandondube/prysm): Python physical optics: wavefronts, Zernike polynomials,
  PSF and MTF.
- [POPPY](https://github.com/spacetelescope/poppy): Physical Optics Propagation in Python, from the Space
  Telescope Science Institute.
- [pyotf](https://github.com/david-hoffman/pyotf): Python simulation of microscope PSFs and OTFs, and
  phase retrieval.

## Status

OptiSuite is under active development at UCLA. The stage controller app runs on Windows. The
analysis readers are plain Python and run on any platform. They have been tested mostly on simulated images, where the truth is
known. The USAF reader has also been run on photos from the lab's microscopes. The star and grid readers haven't been tested on photos from the lab yet.
