"""
Export the readers that live on other branches into `external/`, so the benchmark can run them.

The YOLO reader (`origin/OmniTargetReader`) and the SIFT reader (`origin/usaf_target`) were never merged
to `main`. This exports just the files each needs — the reader, its helpers and its YOLO weights — out of
the branch with `git archive`, into `external/<key>/`, which is not committed. Re-running overwrites.

    python setup_models.py              # both
    python setup_models.py sift
    python setup_models.py --list       # what is exported now

Both readers need `ultralytics` (and so torch) in the environment you run the benchmark with.
"""
from __future__ import annotations

import argparse
import io
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from models.external import BRANCHES, CACHE, path       # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def have_branch(branch: str) -> bool:
    return subprocess.run(["git", "rev-parse", "--verify", "--quiet", branch + "^{commit}"],
                          cwd=ROOT, capture_output=True).returncode == 0


def export(key: str) -> Path:
    branch, paths, what = BRANCHES[key]
    if not have_branch(branch):
        raise SystemExit(f"{branch} is not in this clone. `git fetch origin` first.")
    dest = CACHE / key
    print(f"{key}: exporting {branch} ({', '.join(paths)}) -> {dest}")
    p = subprocess.run(["git", "archive", "--format=zip", branch, *paths],
                       cwd=ROOT, capture_output=True)
    if p.returncode:
        raise SystemExit(f"git archive failed: {p.stderr.decode(errors='replace').strip()[:300]}")
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    with zipfile.ZipFile(io.BytesIO(p.stdout)) as z:
        z.extractall(dest)
    n = sum(1 for _ in dest.rglob("*") if _.is_file())
    mb = sum(f.stat().st_size for f in dest.rglob("*") if f.is_file()) / 1e6
    print(f"{key}: {n} files, {mb:.0f} MB")
    return dest


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("keys", nargs="*", choices=[*BRANCHES, []], default=list(BRANCHES))
    ap.add_argument("--list", action="store_true", help="show what is exported, and exit")
    a = ap.parse_args()
    if a.list:
        for k, (branch, _, what) in BRANCHES.items():
            p = path(k)
            print(f"{k:6} {branch:32} {p if p else 'not exported'}")
        return
    for k in a.keys or list(BRANCHES):
        export(k)
    print("\nCheck with:  python run_models.py --list")


if __name__ == "__main__":
    main()
