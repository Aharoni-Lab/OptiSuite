"""
Runs the USAF reader on simulated images with known truth (USAF_synthetic_benchmark), each one twice: with no input, and
with a rough scale as a user would give it (the true pixel size, off by up to 25 % either way).

    python3 run_benchmark.py images_folder results.jsonl [--workers 4] [--limit N]
    python3 run_benchmark.py --summary results.jsonl [more.jsonl ...]

Images already in the results file are skipped, so a run can be stopped and resumed.
"""
import argparse
import json
import math
import os
import random
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

for v in ("OMP_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ.setdefault(v, "1")
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import read_usaf as U

KEEP = ("result", "limit_range", "contrast_crossing_lp_per_mm", "contrast_crossing_uncertainty", "pixel_size_um", "confidence", "reasons", "checked",
        "other_numbering", "sets_corrected_by_the_check")


def one(path):
    import cv2
    cv2.setNumThreads(1)
    t = json.loads(Path(path).read_text())
    img = str(Path(path).parent / t["image"])
    px = t["params"]["pixel_um"]
    guess = px * math.exp(random.Random(t["image"]).uniform(-1, 1) * math.log(1.25))
    out = {"image": t["image"], "truth": 6 * t["truth_limit"][0] + t["truth_limit"][1] - 1 if t["truth_limit"] else None, "pixel_um": px}
    b = U._filter(img, 0.2)                     # (takes no scale: the same for both)
    for mode, scale in (("blind", None), ("scale", guess)):
        t0 = time.time()
        try:
            a = U._fit(img, 0.2, scale, dict(plots=False, mtf=False))
            o = U.read(img, scale=scale, cached=(a, b), mtf=False)
            out[mode] = dict({k: o[k] for k in KEEP}, seconds=round(time.time() - t0, 1))
        except Exception as e:
            out[mode] = {"crash": repr(e)[:300]}
    return out


def summary(files):
    R = [json.loads(l) for f in files for l in open(f) if l.strip()]
    print(f"{len(R)} images")
    for mode in ("blind", "scale"):
        rows = []
        for r in R:
            o = r[mode]
            if "crash" in o:
                print("  CRASH", r["image"], o["crash"])
                o = dict(result=None, confidence="none", limit_range=[None, None], pixel_size_um=None, checked="crash", other_numbering=None)
            k, t = U.k_of(o["result"]), r["truth"]
            rows.append((r, o, k, t, "both none" if k is None and t is None else "none" if k is None or t is None else
                         "exact" if k == t else "1 off" if abs(k - t) == 1 else "2-5 off" if abs(k - t) < 6 else "a group or more"))
        print(f"\n{'no input' if mode == 'blind' else 'rough scale given'}")
        for c in ("all", "high", "medium", "low", "none"):
            S = [x for x in rows if c in ("all", x[1]["confidence"])]
            n = Counter(x[4] for x in S)
            if S:
                good = n["exact"] + n["1 off"] + n["both none"]
                print(f"  {c:7s} {len(S):5d}   exact {100 * (n['exact'] + n['both none']) / len(S):5.1f} %   within one element {100 * good / len(S):5.1f} %   "
                      f"2-5 off {n['2-5 off']}   a group or more off {n['a group or more']}   no answer {n['none']}")
        e = [abs(math.log(x[1]["pixel_size_um"] / x[0]["pixel_um"])) for x in rows if x[1]["pixel_size_um"] and x[4] in ("exact", "1 off")]
        inr = [U.k_of(x[1]["limit_range"][0]) <= x[3] <= U.k_of(x[1]["limit_range"][1]) for x in rows
               if x[3] is not None and x[1]["limit_range"][0]]
        if e and inr:
            print(f"  pixel size: median error {100 * np.median(e):.3f} %, 95 % within {100 * np.quantile(e, .95):.3f} %;   the true limit lies in the stated range in {100 * np.mean(inr):.1f} %")
        for x in rows:
            if x[4] in ("2-5 off", "a group or more", "none"):
                print(f"    {x[0]['image']} truth {U.name_of(x[3])} read {x[1]['result']} range {x[1]['limit_range']} {x[1]['confidence']}, {x[1]['checked']}, otherwise {x[1]['other_numbering']}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("images", nargs="*")
    ap.add_argument("--summary", nargs="+")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    if a.summary:
        return summary(a.summary)
    folder, res = Path(a.images[0]), Path(a.images[1])
    done = {json.loads(l)["image"] for l in open(res) if l.strip()} if res.exists() else set()
    J = [str(p) for p in sorted(folder.glob("r[sm]_*.json")) if json.loads(p.read_text())["image"] not in done][:a.limit]
    t0 = time.time()
    with ProcessPoolExecutor(a.workers) as ex, open(res, "a") as fh:
        for n, f in enumerate(as_completed([ex.submit(one, p) for p in J]), 1):
            fh.write(json.dumps(f.result(), default=float) + "\n")
            fh.flush()
            if n % 20 == 0 or n == len(J):
                print(f"{n}/{len(J)}  {time.time() - t0:.0f} s", flush=True)
    summary([res])


if __name__ == "__main__":
    main()
