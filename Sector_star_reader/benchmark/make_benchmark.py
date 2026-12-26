"""
Make the sector-star benchmark sets (see ../generate_star.py and ../generate_scope.py for what is in each image):

    images/       500 camera-like images (ss_0000 ...): Gaussian-type blur of any shape, tilt, lens distortion,
                  in-camera sharpening, JPEG
    images_micro/ 500 microscope-like images (sm_0000 ...): pupil PSF with Seidel aberrations, white or one-color
                  light, cat's-eye vignetting
    images_scope/ 1,000 images through a physical microscope model (sc_0000 ...): objective magnification and NA,
                  camera adapter and pixel, field of view and field stop, a PSF that changes across the field
                  (coma, astigmatism, field curvature, slide tilt, axial color, pupil vignetting), brightfield or
                  fluorescence, dust on the camera window
    images_lab/   500 images by wave optics, made to look like real lab photos of a star target (sl_0000 ...; see
                  ../generate_lab.py): condenser-lit (partially coherent), reflected and fluorescent light, measured
                  aberrations, features beside the star, lamp spots, stray light, clipped exposures, color cameras

Each image has a .json beside it with its parameters and its exact MTF. Image i of a set is drawn from seed
(set offset + i), so the sets can be regenerated exactly.

Usage:
    python make_benchmark.py                   # all sets
    python make_benchmark.py --sets images_scope --n 20 --workers 4
"""
from __future__ import annotations

import argparse
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import generate_lab as GL  # noqa: E402
import generate_scope as GS  # noqa: E402
import generate_star as G  # noqa: E402

# set: (kind, prefix, seed offset, images)
SETS = {"images": ("realistic", "ss", 0, 500), "images_micro": ("microscopy", "sm", 100000, 500),
        "images_scope": ("scope", "sc", 200000, 1000), "images_lab": ("lab", "sl", 300000, 500)}


def job(args):
    name, out, seed, kind = args
    if kind == "lab":
        return GL.make_one(name, Path(out), seed)
    if kind == "scope":
        return GS.make_one(name, Path(out), seed)
    return G.make_one(name, Path(out), seed, kind)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=None, help="images per set (default: the set's own count)")
    ap.add_argument("--sets", nargs="+", default=list(SETS))
    ap.add_argument("--workers", type=int, default=10)
    a = ap.parse_args()
    for s in a.sets:
        kind, pre, off, n = SETS[s]
        out = HERE / s
        out.mkdir(exist_ok=True)
        jobs = [(f"{pre}_{i:04d}", str(out), off + i, kind) for i in range(a.n or n)
                if not (out / f"{pre}_{i:04d}.json").exists()]
        t0 = time.time()
        with ProcessPoolExecutor(a.workers) as ex:
            for k, r in enumerate(ex.map(job, jobs, chunksize=2)):
                if k % 50 == 0:
                    print(s, k, r, f"{time.time() - t0:.0f}s", flush=True)
        print(s, "done", len(jobs), f"{time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
