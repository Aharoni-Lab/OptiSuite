"""
The usaf_target reader — SIFT registration of a reference image, then a YOLO classifier per bar set —
from `origin/usaf_target` (see `setup_models.py`).

Two variants, its `PT_TRANSFORM` setting:

  sift:auto  its own default, which picks a warp per image
  sift:sift  forced onto the SIFT warp

Like the YOLO reader it names only the limit, so the contrast and pixel-size tables skip it.
"""
from __future__ import annotations

from pathlib import Path

from .base import Model, helper, python, run_json
from .external import missing, path

PKG = "usaf_interface"


def _dir():
    p = path("sift")
    return None if p is None else (p / PKG if (p / PKG).exists() else p)


def available():
    if _dir() is None:
        return missing("sift")
    try:
        import ultralytics  # noqa: F401
    except Exception as e:
        return f"ultralytics is not installed ({type(e).__name__})"
    return None


def _run(mode: str):
    def run(img: Path, out: Path, hints: dict) -> dict:
        d = run_json([python(), helper("run_sift.py"), _dir(), img, mode, out], timeout=900)
        if "result" not in d:
            raise RuntimeError(d.get("error", "no result"))
        return {"result": d["result"], "notes": [f"mode={mode}"]}
    return run


MODELS = [
    Model(name="sift:auto", label="SIFT (auto warp)", run=_run("auto"), color="tab:red",
          available=available),
    Model(name="sift:sift", label="SIFT (forced)", run=_run("sift"), color="tab:purple",
          available=available),
]
