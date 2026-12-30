# Frontend

A static site: the USAF image is read in the browser, and nothing is uploaded unless a signed-in user saves a
report (to Supabase).

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server. |
| `npm run build` | Builds the static site into `dist/`. |
| `npm run preview` | Serves the built `dist/` locally. |
| `npm run lint` | Lints the source with oxlint. |

## The page

The page starts empty. Opening or dropping an image starts the measurement.

- `src/App.jsx` holds the state: the open image, the reading, the cutoff, saving and exporting.
- `src/Viewer.jsx` is the image with its overlay: pan, zoom, straighten, pick a bar set, draw a measuring line.
- `src/Ladder.jsx` shows the contrast of every element above a crop of its bars, coarse to fine.
- `src/ResultPanel.jsx` shows the limit, the selected bar set and the measuring line.
- `src/analysis.js` has what they share. It does not decide a limit: for every cutoff the slider can take, the limits come
  from the reader (`limits_by_cutoff` in `web_adapter.py`), so moving it needs no new run.

**Too blurred to measure.** Far past the limit the contrast is noise. Each direction ends at the first two elements in a row
that read under 5 %, unless a later one reads 20 % or more (then the two were under dirt), and never before a limit. Beyond
that, no curve or scan line is drawn and the page says "too blurred"; the crops stay. The exported JSON keeps every number and
marks them with `measurable_horizontal_lines` and `measurable_vertical_lines`. The two values come from the known contrasts
of `USAF_synthetic_benchmark` (see `measurable_count` in `web_adapter.py`). The limit itself is not affected.

## How the analysis runs

- `src/reader/worker.js` is a Web Worker that starts [Pyodide](https://pyodide.org) (Python compiled to WebAssembly,
  loaded from the jsDelivr CDN) with NumPy, SciPy, OpenCV and Pillow. That is about 35 MB on the first visit; the
  browser caches it.
- It runs the repository's own `USAF_registration_method/usaf_registration_reader.py`, with `usaf_exposure.py` for
  overexposed bars (the results panel then also shows the uncorrected limit), bundled at build time. There is
  no second copy: a change to the reader reaches the site with the next build.
- `src/reader/web_adapter.py` turns the reader's output into the JSON the site shows and saves, and decides when to
  warn about a reading. The pixels come back as recorded (16-bit), so the measuring line reads the camera's values.
- The result is the finest element whose horizontal **and** vertical lines reach the cutoff. The panel also shows how far
  each direction gets alone, and says so when they are more than one element apart: a microscope is often blurrier in
  one direction, and a by-eye reading may follow the sharper one. "Horizontal" and "vertical" are as seen in the image,
  also when the slide is turned.
- `src/overlay.js` draws the overlay.

An analysis needs about 1 GB of memory, so it is meant for a computer, not a phone. The reader's MTF and aberration
fits are not run here; use the command line for those.
