"""
Run both USAF readers on every image of a set (images/, images_micro/ or images_obstructed/), with no hints (as a deployed tool would:
no pixel size, no group), and append one JSON line per (image, reader) to runs/<set>/results.jsonl. Pairs already
there are skipped, so a run can be resumed. Each line also has the commit, the library versions and the image's hash
(provenance.py): commit the readers before a run whose results will be committed.

Each reader also saves its pictures in runs/<set>/<reader>/<image>/: the overlay with every bar set's box and its
scan line, the scan-line plots, the registration reader's pixel-level close-up of the limit and the matched
filter's CTF curve. make_report_images.py puts them together with the truth per image.

  reg = template registration (USAF_registration_method/usaf_registration_reader.py), run in-process
  mf  = matched filter (USAF_matched_filter_reader/usaf_reader.py), run as its command line with --workers 1

Both run in a pool of worker processes; each record's `seconds` is the wall time of that one read while the
others run alongside, so it is slower than a read on an idle machine (see time_readers.py for that).

Usage:
    python run_readers.py                              # images/, both readers, 10 workers
    python run_readers.py --images images_micro
    python run_readers.py --readers reg --workers 6 --limit 50
"""
from __future__ import annotations

import argparse
import json
import os

import cv2
import subprocess
import sys
import time
import traceback
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import provenance

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
# USAF_REG_DIR / USAF_MF_DIR: run another copy of a reader (e.g. a snapshot, to compare before and after a change)
REG_DIR = Path(os.environ.get("USAF_REG_DIR", ROOT / "USAF_registration_method"))
MF = Path(os.environ.get("USAF_MF_DIR", ROOT / "USAF_matched_filter_reader")) / "usaf_reader.py"
_tpl = None


def _init():
    global _tpl
    sys.path.insert(0, str(REG_DIR))
    import warnings
    warnings.filterwarnings("ignore")
    import usaf_registration_reader as R
    _tpl = R.Template()


def elem_rows(elements, key_ok):
    out = {}
    for e in elements:
        if key_ok(e):
            out[f"{e['group']}:{e['element']}"] = [e.get("contrast_H"), e.get("contrast_V")]
    return out


def run_reg(img: Path, out: Path) -> dict:
    import usaf_registration_reader as R
    r = R.read_usaf(img, _tpl, 0.2, None, out_dir=out, plots=True, verbose=False, scanline_csv=False,
                    plot_width=1600, plot_ext=".jpg", mtf=False)       # the MTF has its own run: eval_mtf.py
    res = r["result"]
    return {"result": [int(res[1:].split("E")[0]), int(res.split("E")[1])] if res else None,
            "pixel_size": r["pixel_size_um_from_fit"], "rotation_deg": r["rotation_deg"], "mirrored": r["mirrored"],
            "polarity": r["polarity"], "notes": r["notes"],
            "contrast": elem_rows(r["elements"], lambda e: e["in_image"] and e["located"])}


def run_mf(img: Path, out: Path) -> dict:
    p = subprocess.run([sys.executable, str(MF), str(img), "--out-dir", str(out), "--workers", "1"],
                       capture_output=True, text=True, timeout=900)
    for png in out.glob("*.png"):               # full-size PNG overlays are ~10 MB: keep a JPEG
        im = cv2.imread(str(png))
        if im is not None:
            if max(im.shape[:2]) > 1600:
                f = 1600 / max(im.shape[:2])
                im = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
            cv2.imwrite(str(png.with_suffix(".jpg")), im, [cv2.IMWRITE_JPEG_QUALITY, 85])
            png.unlink()
    for c in out.glob("*_scanlines.csv"):
        c.unlink()
    js = list(out.glob("*_usaf.json"))
    if not js:
        tail = (p.stdout + p.stderr).strip().splitlines()
        raise RuntimeError(tail[-1][:300] if tail else "no output")
    d = json.loads(js[0].read_text())
    r = d["result"]
    return {"result": [r["group"], r["element"]] if r else None, "pixel_size": d.get("pixel_size_um_fitted"),
            "polarity": d.get("polarity"), "notes": d.get("notes", []),
            "contrast": elem_rows(d["elements"], lambda e: not e.get("cut_off"))}


def job(img: str, reader: str, runs: str, commit: str) -> dict:
    img = Path(img)
    out = Path(runs) / reader / img.stem
    out.mkdir(parents=True, exist_ok=True)
    t = time.time()
    rec = {"image": img.name, "reader": reader, **provenance.stamp(img, commit)}
    try:
        rec.update(run_reg(img, out) if reader == "reg" else run_mf(img, out))
    except Exception as e:                       # a crash is a result too: no answer
        rec["error"] = f"{type(e).__name__}: {e}"[:300]
        rec["trace"] = traceback.format_exc()[-800:]
    rec["seconds"] = round(time.time() - t, 1)
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", type=Path, default=HERE / "images")
    ap.add_argument("--readers", nargs="+", default=["reg", "mf"])
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--results", type=Path, default=None, help="default runs/<set>/results.jsonl")
    a = ap.parse_args()
    a.images = a.images.resolve()
    runs = HERE / "runs" / a.images.name
    a.results = a.results or runs / "results.jsonl"
    a.results.parent.mkdir(parents=True, exist_ok=True)
    imgs = sorted(p for p in a.images.iterdir() if p.suffix in (".png", ".jpg"))[: a.limit]
    done = set()
    if a.results.exists():
        done = {(d["image"], d["reader"]) for d in map(json.loads, a.results.read_text().splitlines()) if d}
    commit = provenance.code()                   # the one the run starts from
    jobs = [(str(p), r, str(runs), commit) for p in imgs for r in a.readers if (p.name, r) not in done]
    print(f"{len(jobs)} reads to do ({len(done)} done)", flush=True)
    t0 = time.time()
    with ProcessPoolExecutor(a.workers, initializer=_init) as ex, open(a.results, "a") as fh:
        futs = [ex.submit(job, *j) for j in jobs]
        for n, f in enumerate(as_completed(futs), 1):
            rec = f.result()
            fh.write(json.dumps(rec) + "\n")
            fh.flush()
            if n % 25 == 0 or n == len(futs):
                print(f"{n}/{len(futs)}  {time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    main()
