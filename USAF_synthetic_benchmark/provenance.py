"""
What a benchmark row was read with: the commit, the library versions, and the image itself.

`run_readers.py` puts `stamp()` in every record it writes, and `score.py` prints the distinct ones in the summary's header and each image's hash in scores.csv. Two machines whose scores differ can
then tell a different code version from different libraries from a different rendering of the images.
"""
from __future__ import annotations

import hashlib
import platform
import subprocess
from functools import lru_cache
from importlib import metadata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
#: the code a reading depends on: a change here that isn't committed marks the commit "+changes"
CODE = ("USAF_registration_method/*.py", "USAF_matched_filter_reader/*.py", "USAF_synthetic_benchmark/*.py")
LIBS = ("numpy", "scipy", "matplotlib", "Pillow")
OPENCV = ("opencv-python-headless", "opencv-python", "opencv-contrib-python", "opencv-contrib-python-headless")


def _git(*args) -> str | None:
    try:
        p = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)
    except OSError:
        return None
    return p.stdout.strip() if p.returncode == 0 else None


def _version(pkg: str) -> str | None:
    try:
        return metadata.version(pkg)
    except metadata.PackageNotFoundError:
        return None


@lru_cache(maxsize=None)
def code() -> str:
    head = _git("rev-parse", "--short=10", "HEAD")
    if head is None:
        return "unknown"
    return head + ("+changes" if _git("status", "--porcelain", "--", *CODE) else "")


@lru_cache(maxsize=None)
def libraries() -> str:
    cv = next((f"{p} {v}" for p in OPENCV if (v := _version(p))), "opencv ?")
    return ", ".join([f"Python {platform.python_version()}", *(f"{p} {_version(p) or '?'}" for p in LIBS), cv,
                      f"{platform.system()} {platform.machine()}"])


def image_hash(img: Path) -> str:
    return hashlib.sha256(Path(img).read_bytes()).hexdigest()[:12]


def stamp(img: Path, commit: str | None = None) -> dict:
    """`commit`: the one the run started from, so a commit made while it runs doesn't relabel its later rows."""
    return {"commit": commit or code(), "libraries": libraries(), "image_sha": image_hash(img)}
