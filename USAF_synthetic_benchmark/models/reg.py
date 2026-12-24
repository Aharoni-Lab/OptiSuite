"""
Template registration (`USAF_registration_method/usaf_registration_reader.py`), run in this process.

Building the template costs a second or two, so each worker process builds one in `init()` and keeps it.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from .base import BENCH, ROOT, Model, contrast_rows

# USAF_REG_DIR: run another copy of the reader (e.g. a snapshot, to compare before and after a change)
DIR = Path(os.environ.get("USAF_REG_DIR", ROOT / "USAF_registration_method"))
_tpl = None


def init():
    global _tpl
    if _tpl is not None:
        return
    sys.path.insert(0, str(DIR))
    import warnings
    warnings.filterwarnings("ignore")
    import usaf_registration_reader as R
    _tpl = R.Template()


def available():
    if not (DIR / "usaf_registration_reader.py").exists():
        return f"not found: {DIR / 'usaf_registration_reader.py'}"
    return None


def run(img: Path, out: Path, hints: dict) -> dict:
    init()
    import usaf_registration_reader as R
    r = R.read_usaf(img, _tpl, 0.2, hints.get("pixel_size"), out_dir=out, plots=True, verbose=False,
                    scanline_csv=False, plot_width=1600, plot_ext=".jpg",
                    mtf=False)                          # the MTF has its own run: eval_mtf.py
    res = r["result"]
    return {"result": [int(res[1:].split("E")[0]), int(res.split("E")[1])] if res else None,
            "pixel_size": r["pixel_size_um_from_fit"], "rotation_deg": r["rotation_deg"],
            "mirrored": r["mirrored"], "polarity": r["polarity"], "notes": r["notes"],
            "contrast": contrast_rows(r["elements"], lambda e: e["in_image"] and e["located"])}


def overlay(out: Path, stem: str):
    p = out / f"{stem}_registration_overlay.jpg"
    return p if p.exists() else None


MODELS = [Model(name="reg", label="Registration", run=run, color="tab:blue", axes="slide",
                accepts=("pixel_size",), init=init, available=available, overlay=overlay)]
