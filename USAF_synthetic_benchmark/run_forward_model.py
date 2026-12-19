"""
Run the registration reader once per image with the forward model on, and write every reading it yields.

One read gives three answers -- the limit off each bar set's own measurement (`reg`), off the fitted model
(`regfm`), and off the two combined (`regfmb`) -- so running them separately through `run_models.py` would
do the same work three times. The rows are the ordinary ones, appended to runs/<set>/results.jsonl, and
`score.py` tabulates them like any other reader.

Usage:
    python run_forward_model.py --images images_micro --workers 8
    python run_forward_model.py --images images_micro --limit 50 --readers regfm regfmb
"""
from __future__ import annotations

import os

# One thread per worker. Each read is already a whole core's work, and with a worker per core the threaded
# BLAS underneath numpy would otherwise run several threads inside each of them and spend the machine on
# contention: measured at 2.5 images a minute with 7 workers, against 7 the same way.
for _v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS",
           "VECLIB_MAXIMUM_THREADS"):
    os.environ.setdefault(_v, "1")

import argparse
import json
import sys
import time
import traceback
from concurrent.futures import ProcessPoolExecutor, as_completed
from concurrent.futures.process import BrokenProcessPool
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from models import regfm                                     # noqa: E402

# `reg` is the committed reader's run already in results.jsonl; `regm` is the same reading from the code in
# the working tree, so the three readings compared here all come from one pass of one reader.
WHICH = {"reg": "measured", "regm": "measured", "regfm": "model", "regfmb": "blend"}


def one(args):
    img, out_root, readers = args
    t0 = time.time()
    try:
        # the read itself decides nothing: `limit_from` only picks which contrast the reported limit uses,
        # and every contrast is in the rows, so one read answers for all three readers
        r = regfm.read(img, out_root / "regfm" / img.stem, {}, "measured")
    except Exception as e:
        return img.name, {rd: {"result": None, "error": f"{type(e).__name__}: {e}",
                               "traceback": traceback.format_exc()[-1500:],
                               "seconds": round(time.time() - t0, 1)} for rd in readers}
    fm = r.get("forward_model") or {}
    out = {}
    for rd in readers:
        which = WHICH[rd]
        res = {"measured": r["result"], "model": fm.get("result_model"),
               "blend": fm.get("result_blended")}[which]
        rec = regfm.record({**r, "result": res}, which)
        rec["seconds"] = round(time.time() - t0, 1)
        rec["crossing"] = fm.get("crossing")
        rec["forward_model_lines"] = fm.get("lines")
        out[rd] = rec
    return img.name, out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--images", default="images_micro")
    ap.add_argument("--readers", nargs="+", default=["regm", "regfm", "regfmb"], choices=list(WHICH))
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--redo", action="store_true", help="re-run pairs already in results.jsonl")
    ap.add_argument("--threads", type=int, default=1, help="BLAS threads per worker (1 is fastest here)")
    ap.add_argument("--jsonl", default="results_forward_model.jsonl",
                    help="file under runs/<set>/ to append to; its own by default, so a run of this does "
                         "not touch the benchmark's shared results.jsonl")
    ap.add_argument("--recycle", type=int, default=0,
                    help="replace each worker after this many images; 0 (the default) never does. Recycling looks "
                         "tidier but deadlocks the pool when every worker reaches the limit at once")
    a = ap.parse_args()
    for v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
        os.environ[v] = str(a.threads)

    img_dir = HERE / a.images
    run_dir = HERE / "runs" / a.images
    run_dir.mkdir(parents=True, exist_ok=True)
    jl = run_dir / a.jsonl

    done = set()
    if jl.exists() and not a.redo:
        for line in jl.read_text(encoding="utf-8").splitlines():
            if line.strip():
                d = json.loads(line)
                done.add((d["image"], d["reader"]))

    imgs = []
    for j in sorted(img_dir.glob("*.json")):
        d = json.loads(j.read_text(encoding="utf-8"))
        p = img_dir / d["image"]
        if p.exists() and d.get("truth_limit"):
            imgs.append(p)
    imgs = imgs[a.start:]
    if a.limit:
        imgs = imgs[:a.limit]
    todo = [p for p in imgs if any((p.name, rd) not in done for rd in a.readers)]
    print(f"{len(imgs)} images in {a.images}, {len(todo)} to read "
          f"({', '.join(a.readers)}), {a.workers} workers", flush=True)

    t0 = time.time()
    n = 0
    left = list(todo)
    with open(jl, "a", encoding="utf-8") as fh:
        # A worker can die outright (a native crash somewhere under numpy or OpenCV, or the machine running
        # out of memory with a 5 MP image open in every worker), and that kills the whole pool. Every image
        # finished is already on disk, so the pool is simply rebuilt around what is left; workers are also
        # rebuilt around what is left. Workers are NOT recycled by default: max_tasks_per_child deadlocks
        # the pool outright when every worker reaches its limit on the same round.
        for attempt in range(1, 9):
            if not left:
                break
            if attempt > 1:
                print(f"  worker pool died; restarting on the {len(left)} images left "
                      f"(attempt {attempt})", flush=True)
            try:
                with ProcessPoolExecutor(max_workers=a.workers, initializer=regfm.init,
                                         max_tasks_per_child=a.recycle or None) as ex:
                    futs = {ex.submit(one, (p, run_dir, a.readers)): p for p in left}
                    for fut in as_completed(futs):
                        name, recs = fut.result()
                        for rd, rec in recs.items():
                            if (name, rd) in done:
                                continue
                            fh.write(json.dumps({"image": name, "reader": rd, **rec}, default=float) + "\n")
                            done.add((name, rd))
                        fh.flush()
                        n += 1
                        left = [q for q in left if q.name != name]
                        got = {rd: rec.get("result") for rd, rec in recs.items()}
                        el = time.time() - t0
                        print(f"[{n}/{len(todo)}] {name}: " +
                              ", ".join(f"{rd} {'-' if v is None else f'G{v[0]}E{v[1]}'}"
                                        for rd, v in got.items()) +
                              f"  ({el / n:.0f}s/img, {el / 60:.0f} min elapsed)", flush=True)
            except BrokenProcessPool:
                continue
        if left:
            print(f"  gave up with {len(left)} images unread: "
                  + ", ".join(q.name for q in left[:10]), flush=True)
    print(f"done in {(time.time() - t0) / 60:.1f} min -> {jl}")


if __name__ == "__main__":
    main()
