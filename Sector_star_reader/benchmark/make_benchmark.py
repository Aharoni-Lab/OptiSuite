"""
Make the two 500-image sector-star sets (see ../generate_star.py for what is in each image):

    images/       500 camera-like images (ss_0000 ...): Gaussian-type blur of any shape, tilt, lens distortion,
                  in-camera sharpening, JPEG
    images_micro/ 500 microscope-like images (sm_0000 ...): pupil PSF with Seidel aberrations, white or one-colour
                  light, cat's-eye vignetting

Each image has a .json beside it with its parameters and its exact MTF. Image i of a set is drawn from seed
(set offset + i), so the sets can be regenerated exactly.

Usage:
    python make_benchmark.py                   # both sets
    python make_benchmark.py --n 20 --workers 4
"""
from __future__ import annotations

import argparse
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import generate_star as G  # noqa: E402

SETS = {"images": ("realistic", "ss", 0), "images_micro": ("microscopy", "sm", 100000)}


def job(args):
    name, out, seed, kind = args
    return G.make_one(name, Path(out), seed, kind)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=500)
    ap.add_argument("--sets", nargs="+", default=list(SETS))
    ap.add_argument("--workers", type=int, default=10)
    a = ap.parse_args()
    for s in a.sets:
        kind, pre, off = SETS[s]
        out = HERE / s
        out.mkdir(exist_ok=True)
        jobs = [(f"{pre}_{i:04d}", str(out), off + i, kind) for i in range(a.n)
                if not (out / f"{pre}_{i:04d}.json").exists()]
        t0 = time.time()
        with ProcessPoolExecutor(a.workers) as ex:
            for k, r in enumerate(ex.map(job, jobs, chunksize=2)):
                if k % 50 == 0:
                    print(s, k, r, f"{time.time() - t0:.0f}s", flush=True)
        print(s, "done", len(jobs), f"{time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
