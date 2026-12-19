"""
The registration reader with its contrasts taken from the forward model
(`USAF_registration_method/usaf_model_fit.py`) instead of from each bar set on its own.

Two readings come out of one fit, so they are two models here:

    regfm    the limit read off the fitted curve alone
    regfmb   the limit read off the fitted curve and the per-set measurement combined by inverse variance

Running either through `run_models.py` does a full read for each. `run_forward_model.py` does one read per
image and writes both, which is half the work and the same rows.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from .base import ROOT, Model, contrast_rows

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
    if not (DIR / "usaf_model_fit.py").exists():
        return f"not found: {DIR / 'usaf_model_fit.py'}"
    return None


def read(img: Path, out: Path, hints: dict, limit_from: str) -> dict:
    init()
    import usaf_registration_reader as R
    return R.read_usaf(img, _tpl, 0.2, hints.get("pixel_size"), out_dir=out, plots=True, verbose=False,
                       scanline_csv=False, plot_width=1600, plot_ext=".jpg", mtf=False,
                       forward_model=True, limit_from=limit_from)


def ingredients(r: dict) -> dict:
    """Everything the blend is made of, per element, so it can be re-weighted without reading again.

    A blend is a choice of how far to trust the model against the measurement, and that choice wants
    tuning. Tuning it by re-reading 500 images takes two hours a try; from these five numbers per element
    it is a moment, and the same rows serve a calibration half and a held-out half.
    `[line width px, measured H, measured V, model H, model V, model sigma H, model sigma V]`.
    """
    out = {}
    for e in r["elements"]:
        if not (e["in_image"] and e["located"]):
            continue
        # the reader's own measurement stays under contrast_H/V; the model's keys are merged in beside it
        v = ([e.get("line_width_px")] + [e.get(f"contrast_{t}") for t in "HV"]
             + [e.get(f"{k}_{t}") for k in ("model_contrast", "model_sigma") for t in "HV"])
        if any(x is not None for x in v[1:]):
            out[f"{e['group']}:{e['element']}"] = [None if x is None else round(float(x), 5) for x in v]
    return out


def record(r: dict, which: str) -> dict:
    """One benchmark row from a read. `which` picks whose contrasts go in the table."""
    res = r["result"]
    key = {"measured": "contrast", "model": "model_contrast", "blend": "blend_contrast"}[which]
    return {"result": [int(res[1:].split("E")[0]), int(res.split("E")[1])] if res else None,
            "pixel_size": r["pixel_size_um_from_fit"], "rotation_deg": r["rotation_deg"],
            "mirrored": r["mirrored"], "polarity": r["polarity"], "notes": r["notes"],
            "contrast": contrast_rows([{**e, "contrast_H": e.get(f"{key}_H"),
                                        "contrast_V": e.get(f"{key}_V")} for e in r["elements"]],
                                      lambda e: e["in_image"] and e["located"]),
            "blend_parts": ingredients(r) if which == "blend" else None}


def run_model(img: Path, out: Path, hints: dict) -> dict:
    return record(read(img, out, hints, "model"), "model")


def run_blend(img: Path, out: Path, hints: dict) -> dict:
    return record(read(img, out, hints, "blend"), "blend")


def overlay(out: Path, stem: str):
    p = out / f"{stem}_registration_overlay.jpg"
    return p if p.exists() else None


def run_measured(img: Path, out: Path, hints: dict) -> dict:
    return record(read(img, out, hints, "measured"), "measured")


MODELS = [
    Model(name="regm", label="Registration (as it stands)", run=run_measured, color="tab:cyan",
          axes="slide", accepts=("pixel_size",), init=init, available=available, overlay=overlay),
    Model(name="regfm", label="Registration + forward model", run=run_model, color="tab:green",
          axes="slide", accepts=("pixel_size",), init=init, available=available, overlay=overlay),
    Model(name="regfmb", label="Registration + forward model, blended", run=run_blend, color="tab:purple",
          axes="slide", accepts=("pixel_size",), init=init, available=available, overlay=overlay),
]
