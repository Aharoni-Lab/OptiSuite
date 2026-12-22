"""
Run the sector-star readers on a benchmark set and store one JSON line per (image, method) in
runs/<set>/results.jsonl. Pairs already there are skipped, so a run can be resumed.

Usage:
    python run_benchmark.py --set images --methods fourier circle michelson edge
    python run_benchmark.py --set images_micro --workers 12
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import traceback
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
# STAR_READER_DIR: run another copy of the reader (e.g. a frozen snapshot, to keep editing during a run)
CODE = Path(os.environ.get("STAR_READER_DIR", HERE.parent))
sys.path.insert(0, str(CODE))


def job(args):
    path, methods = args
    warnings.filterwarnings("ignore")
    import star_geometry as SG
    import star_mtf as SM
    img = SG.load_gray(path)
    out = []
    t0 = time.time()
    try:
        g = SG.detect(img)
        tg = time.time() - t0
        geo = {"center_xy": [g.cx, g.cy], "cycles": g.cycles, "aspect": g.aspect()}
    except Exception as e:
        return [{"image": Path(path).name, "method": m, "error": f"geometry: {e}"} for m in methods]
    for m in methods:
        t1 = time.time()
        try:
            r = SM.analyze(img, m, g=g)
            r = {k: r[k] for k in ("mtf_mean", "mtf_dir", "mtf50", "mtf50_flag", "mtf10", "mtf10_flag", "mtf50_dir",
                                   "binary", "m0", "notes", "region", "margin_px", "clipped_fraction", "confidence",
                                   "confidence_reasons") if k in r}
            r.update(geo)
            r["seconds"] = round(time.time() - t1 + tg, 2)
            out.append({"image": Path(path).name, "method": m, **r})
        except Exception as e:
            out.append({"image": Path(path).name, "method": m, "error": f"{type(e).__name__}: {e}",
                        "trace": traceback.format_exc()[-600:], **geo})
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--set", default="images")
    ap.add_argument("--methods", nargs="+", default=["fourier", "circle", "michelson", "edge"])
    ap.add_argument("--workers", type=int, default=12)
    ap.add_argument("--results", type=Path)
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    imgs = sorted(p for p in (HERE / a.set).iterdir() if p.suffix in (".png", ".jpg"))[: a.limit]
    res = a.results or HERE / "runs" / a.set / "results.jsonl"
    res.parent.mkdir(parents=True, exist_ok=True)
    done = set()
    if res.exists():
        done = {(d["image"], d["method"]) for d in map(json.loads, res.read_text().splitlines())}
    jobs = []
    for p in imgs:
        ms = [m for m in a.methods if (p.name, m) not in done]
        if ms:
            jobs.append((str(p), ms))
    t0 = time.time()
    with open(res, "a") as fh, ProcessPoolExecutor(a.workers) as ex:
        for k, rows in enumerate(ex.map(job, jobs, chunksize=1)):
            for r in rows:
                fh.write(json.dumps(r) + "\n")
            fh.flush()
            if k % 25 == 0:
                print(f"{k}/{len(jobs)} {time.time() - t0:.0f}s", flush=True)
    print("done", len(jobs), f"{time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
