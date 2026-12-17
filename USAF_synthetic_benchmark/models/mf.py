"""
Matched filter (`USAF_matched_filter_reader/usaf_reader.py`), run as its own command line.

It is run with `--workers 1` because the benchmark already runs many images at once. Its full-size PNG
overlays are ~10 MB each, so they are re-saved as JPEGs and the scan-line CSVs dropped: 1,000 images times
several readers otherwise fills a disk.
"""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

from .base import ROOT, Model, contrast_rows, hint_args, python

# USAF_MF_DIR: run another copy of the reader (e.g. a snapshot, to compare before and after a change)
SCRIPT = Path(os.environ.get("USAF_MF_DIR", ROOT / "USAF_matched_filter_reader")) / "usaf_reader.py"
ACCEPTS = ("pixel_size", "coarsest_group")


def available():
    return None if SCRIPT.exists() else f"not found: {SCRIPT}"


def _shrink(out: Path):
    import cv2
    for png in out.glob("*.png"):
        im = cv2.imread(str(png))
        if im is None:
            continue
        if max(im.shape[:2]) > 1600:
            f = 1600 / max(im.shape[:2])
            im = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(png.with_suffix(".jpg")), im, [cv2.IMWRITE_JPEG_QUALITY, 85])
        png.unlink()
    for c in out.glob("*_scanlines.csv"):
        c.unlink()


def run(img: Path, out: Path, hints: dict) -> dict:
    cmd = [python(), str(SCRIPT), str(img), "--out-dir", str(out), "--workers", "1"]
    p = subprocess.run(cmd + hint_args(hints, ACCEPTS), capture_output=True, text=True, timeout=900)
    _shrink(out)
    js = list(out.glob("*_usaf.json"))
    if not js:
        tail = [l for l in (p.stdout + p.stderr).strip().splitlines() if l.strip()]
        raise RuntimeError(tail[-1][:300] if tail else f"no output (exit {p.returncode})")
    d = json.loads(js[0].read_text())
    r = d["result"]
    return {"result": [r["group"], r["element"]] if r else None,
            "pixel_size": d.get("pixel_size_um_fitted"), "polarity": d.get("polarity"),
            "notes": d.get("notes", []),
            "contrast": contrast_rows(d["elements"], lambda e: not e.get("cut_off"))}


def overlay(out: Path, stem: str):
    p = out / f"{stem}_overlay.jpg"
    return p if p.exists() else None


MODELS = [Model(name="mf", label="Matched filter", run=run, color="tab:orange", axes="image",
                accepts=ACCEPTS, available=available, overlay=overlay)]
