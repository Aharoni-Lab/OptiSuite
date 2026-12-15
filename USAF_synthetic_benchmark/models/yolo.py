"""
The OmniTargetReader YOLO reader, from `origin/OmniTargetReader` (see `setup_models.py`).

It names the limit and nothing else: no contrast curve and no pixel size, so it is absent from those
tables in the summary. It takes no hints.
"""
from __future__ import annotations

from pathlib import Path

from .base import Model, helper, python, run_json
from .external import missing, path


def available():
    if path("omni") is None:
        return missing("omni")
    try:
        import ultralytics  # noqa: F401
    except Exception as e:
        return f"ultralytics is not installed ({type(e).__name__})"
    return None


def run(img: Path, out: Path, hints: dict) -> dict:
    d = run_json([python(), helper("run_yolo.py"), path("omni"), img, out], timeout=900)
    if "result" not in d:
        raise RuntimeError(d.get("error", "no result"))
    return {"result": d["result"], "notes": [f"flipped={d.get('flipped')}"]}


MODELS = [Model(name="yolo", label="YOLO (OmniTargetReader)", run=run, color="tab:green",
                available=available)]
