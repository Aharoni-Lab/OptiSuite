"""
Run the usaf_target reader (SIFT registration + a YOLO classifier) on one image. Prints `@@{...}`.

    python run_sift.py <usaf_interface dir> <image> [<mode>] [<out dir>]

`mode` is its PT_TRANSFORM: "auto" (its default) or "sift". It writes its pattern crops to a directory
relative to the working directory, so the working directory is set to the per-image output folder.
"""
import json
import os
import sys
import tempfile
import time
from pathlib import Path

os.environ.setdefault("YOLO_OFFLINE", "1")
pkg_parent = Path(sys.argv[1]).resolve()
img = Path(sys.argv[2]).resolve()
mode = sys.argv[3] if len(sys.argv) > 3 else "auto"
out = Path(sys.argv[4]).resolve() if len(sys.argv) > 4 else Path(tempfile.mkdtemp())
out.mkdir(parents=True, exist_ok=True)
os.chdir(out)

sys.path.insert(0, str(pkg_parent))
import matplotlib                           # noqa: E402
matplotlib.use("Agg")
from usaf_registration import UsafRegistration   # noqa: E402

u = UsafRegistration()
u.C.PT_TRANSFORM = mode
u.C.USE_SIFT_REF_CALIBRATION = mode in ("classic with sift", "sift", "elastix", "auto")

rec = {"image": str(img), "mode": mode}
t = time.time()
try:
    r = u.score_image_routine(str(img))
    if r:
        rec["result"] = [int(r[0][0]), int(r[0][1])]
    else:
        rec["error"] = "no result"
except Exception as e:
    rec["error"] = f"{type(e).__name__}: {e}"[:300]
rec["seconds"] = round(time.time() - t, 1)
print("@@" + json.dumps(rec))
