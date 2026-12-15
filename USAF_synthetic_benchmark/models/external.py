"""
Readers that live on other branches of this repo.

Two of the readers the benchmark scores were never merged to `main`. Rather than vendor a copy that then
rots, `setup_models.py` exports the few files each one needs out of its branch into
`USAF_synthetic_benchmark/external/<key>/`, which is not committed. This module says where those live and,
when they are missing, what to run.

Set `USAF_BENCH_OMNI` / `USAF_BENCH_SIFT` to use a checkout of your own instead.
"""
from __future__ import annotations

import os
from pathlib import Path

from .base import BENCH

CACHE = BENCH / "external"

#: key -> (branch, the paths to export from it, what it is)
BRANCHES = {
    "omni": ("origin/OmniTargetReader", ("usaf_algo.py", "yolo_model.py", "models"),
             "the YOLO reader (OmniTargetReader)"),
    "sift": ("origin/usaf_target", ("usaf_interface/usaf_registration",),
             "the SIFT + YOLO-classifier reader (usaf_target)"),
}


def path(key: str) -> Path | None:
    """Where that branch's files are, or None if they have not been exported yet."""
    env = os.environ.get(f"USAF_BENCH_{key.upper()}")
    if env:
        p = Path(env).expanduser().resolve()
        return p if p.exists() else None
    p = CACHE / key
    return p if p.exists() else None


def missing(key: str) -> str:
    branch, _, what = BRANCHES[key]
    return (f"{what} is not exported yet: run `python setup_models.py {key}` "
            f"(exports {branch}), or point USAF_BENCH_{key.upper()} at a checkout")
