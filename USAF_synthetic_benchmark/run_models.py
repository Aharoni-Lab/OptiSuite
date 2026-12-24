"""
Run models (USAF readers) on every image of a set, and append one JSON line per (image, model) to
runs/<set>/results.jsonl. Pairs already there are skipped, so a run can be resumed.

Which models exist, and what each needs, is `models/` — one adapter per reader. `--list` shows them.
The two merged readers run by default; the YOLO and SIFT readers live on other branches and need
`setup_models.py` first.

By default every model is run with no hints, as a deployed tool gets none. `--hint` passes one from the
image's own truth to the models that accept it, which is how much knowing the pixel size or the coarsest
group in view is worth; those runs are kept apart, under runs/<set>/hints-<name>/. The exact truth is
more than a user ever has: `--hint-error F` scales each pixel-size hint by a factor drawn log-uniformly
within x/÷(1+F) -- a nominal magnification with the wrong tube lens or adapter -- the same factor for an
image on every run (it is seeded by the image's name), and each record keeps the hint it was given.

Each model also saves its pictures in runs/<set>/<model>/<image>/ — the overlays, scan lines and curves
that make_report_images.py puts together with the truth.

Both run in a pool of worker processes; each record's `seconds` is the wall time of that one read while
the others run alongside, so it is slower than a read on an idle machine.

Usage:
    python run_models.py --list
    python run_models.py                                     # images/, reg + mf, 10 workers
    python run_models.py --images images_micro
    python run_models.py --models all --workers 8
    python run_models.py --models yolo sift:auto --limit 50
    python run_models.py --models reg mf --hint pixel-size
    python run_models.py --models reg --hint pixel-size --hint-error 0.3    # nominal, up to 30 % off
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
import traceback
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import models as M                                           # noqa: E402

HINT_NAMES = {"pixel-size": "pixel_size", "coarsest-group": "coarsest_group"}


def slug(name: str) -> str:
    """A model name as a folder name (`sift:auto` is not a legal path on Windows)."""
    return name.replace(":", "_")


def hint_factor(name: str, err: float) -> float:
    """The factor a pixel-size hint is off by: log-uniform within x/÷(1+err), fixed for each image name."""
    if not err:
        return 1.0
    u = int.from_bytes(hashlib.sha256(f"pixel-size-hint:{name}".encode()).digest()[:8], "big") / 2 ** 64
    return (1.0 + err) ** (2.0 * u - 1.0)


def hints_for(img: Path, kinds: list[str], err: float = 0.0) -> dict:
    """The requested hints, taken from the image's truth sidecar (the pixel size off by up to `err`)."""
    if not kinds:
        return {}
    d = json.loads(img.with_suffix(".json").read_text(encoding="utf-8"))
    out = {}
    if "pixel_size" in kinds:
        out["pixel_size"] = round(d["params"]["pixel_um"] * hint_factor(img.name, err), 6)
    if "coarsest_group" in kinds:
        groups = [e["group"] for e in d["elements"] if e.get("in_frame")]
        out["coarsest_group"] = min(groups) if groups else None
    return out


def _init_worker(names: list[str]):
    for m in M.resolve(names):
        if m.init is not None:
            m.init()


def job(img: str, name: str, runs: str, kinds: list[str], err: float = 0.0) -> dict:
    img = Path(img)
    model = M.get(name)
    out = Path(runs) / slug(name) / img.stem
    out.mkdir(parents=True, exist_ok=True)
    rec = {"image": img.name, "reader": name}
    t = time.time()
    try:
        hints = hints_for(img, kinds, err)
        if hints:
            rec["hints"] = {k: v for k, v in hints.items() if k in model.accepts}
        rec.update(model.run(img, out, hints))
    except Exception as e:                       # a crash is a result too: no answer
        rec["error"] = f"{type(e).__name__}: {e}"[:300]
        rec["trace"] = traceback.format_exc()[-800:]
    rec["seconds"] = round(time.time() - t, 1)
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", type=Path, default=HERE / "images")
    ap.add_argument("--models", "--readers", nargs="+", default=list(M.DEFAULT), dest="models",
                    help='model names, or "all" (see --list)')
    ap.add_argument("--hint", nargs="+", choices=sorted(HINT_NAMES), default=[],
                    help="hints to pass, from the image's own truth (kept in a separate results file)")
    ap.add_argument("--hint-error", type=float, default=0.0,
                    help="scale each pixel-size hint by a fixed per-image factor within x/÷(1+F), e.g. 0.3")
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--results", type=Path, default=None, help="default runs/<set>/results.jsonl")
    ap.add_argument("--list", action="store_true", help="show the models and whether each can run here")
    a = ap.parse_args()

    if a.list:
        print(M.table())
        return

    try:
        chosen = M.resolve(a.models)
    except KeyError as e:
        raise SystemExit(e.args[0])
    blocked = [(m.name, why) for m in chosen if (why := m.available())]
    for name, why in blocked:
        print(f"skipping {name}: {why}", file=sys.stderr)
    chosen = [m for m in chosen if m.name not in {n for n, _ in blocked}]
    if not chosen:
        raise SystemExit("no runnable models")

    kinds = [HINT_NAMES[h] for h in a.hint]
    if a.hint_error and "pixel_size" not in kinds:
        raise SystemExit("--hint-error needs --hint pixel-size")
    if a.hint_error < 0:
        raise SystemExit("--hint-error must be >= 0")
    for m in chosen:                             # a hint a model cannot take is simply not passed to it
        ignored = set(kinds) - set(m.accepts)
        if ignored:
            print(f"note: {m.name} takes no {', '.join(sorted(ignored))} hint", file=sys.stderr)

    a.images = a.images.resolve()
    if not a.images.is_dir():
        raise SystemExit(f"{a.images} does not exist: generate the set first "
                         "(make_realistic.py / make_microscopy.py)")
    runs = HERE / "runs" / a.images.name
    if kinds:
        runs = runs / ("hints-" + "-".join(sorted(a.hint))
                       + (f"-err{round(100 * a.hint_error)}" if a.hint_error else ""))
    results = a.results or runs / "results.jsonl"
    results.parent.mkdir(parents=True, exist_ok=True)

    imgs = sorted(p for p in a.images.iterdir() if p.suffix in (".png", ".jpg"))[: a.limit]
    done = set()
    if results.exists():
        done = {(d["image"], d["reader"])
                for d in map(json.loads, results.read_text(encoding="utf-8").splitlines()) if d}
    jobs = [(str(p), m.name, str(runs), kinds, a.hint_error) for p in imgs for m in chosen
            if (p.name, m.name) not in done]
    print(f"{len(imgs)} images x {len(chosen)} models ({', '.join(m.name for m in chosen)})"
          f"{' with hints: ' + ', '.join(a.hint) if a.hint else ''}"
          f"{f' (pixel size off by up to x/÷{1 + a.hint_error:g})' if a.hint_error else ''}\n"
          f"{len(jobs)} reads to do ({len(done)} already in {results})", flush=True)
    if not jobs:
        return

    t0 = time.time()
    names = [m.name for m in chosen]
    with ProcessPoolExecutor(a.workers, initializer=_init_worker, initargs=(names,)) as ex, \
            open(results, "a", encoding="utf-8") as fh:
        futs = [ex.submit(job, *j) for j in jobs]
        for n, f in enumerate(as_completed(futs), 1):
            rec = f.result()
            fh.write(json.dumps(rec) + "\n")
            fh.flush()
            if n % 25 == 0 or n == len(futs):
                print(f"{n}/{len(futs)}  {time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    main()
