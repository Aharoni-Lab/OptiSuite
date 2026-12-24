"""
Run the OmniTargetReader YOLO pipeline on one image, in a process of its own. Prints `@@{...}`.

    python run_yolo.py <omni dir> <image> [<out dir>]

The reader keeps its state in module globals and looks its weights up by a path relative to the working
directory, so it gets a fresh process per image and an absolute weights path. Its default is a flipped
target; an unflipped retry follows if the flipped pass finds nothing, and `flipped` says which answered.
"""
import contextlib
import io
import json
import os
import re
import sys
import time
from pathlib import Path

os.environ.setdefault("YOLO_OFFLINE", "1")
omni = Path(sys.argv[1]).resolve()
img = Path(sys.argv[2]).resolve()
if len(sys.argv) > 3:                       # its crops and debug pictures land here, not in the cwd
    out = Path(sys.argv[3]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    os.chdir(out)

sys.path.insert(0, str(omni))
import usaf_algo as ua                      # noqa: E402

weights = omni / "models" / "best12.pt"     # MODEL_PATH is "./models/best12.pt", relative to the cwd
if weights.exists():
    ua.MODEL_PATH = weights

# The reader says why it gave up on stdout and returns nothing, so a bare "no result" hides the
# reason. Its chatter is captured and the last line that is not YOLO's own banner is kept.
NOISE = re.compile(r"^(image \d|Speed:|\d+: |WARNING|YOLO|Ultralytics|$)")


def reason(chatter: str) -> str:
    lines = [l.strip() for l in chatter.splitlines() if l.strip() and not NOISE.match(l.strip())]
    if not lines:
        return "no result"
    # it names the image in the message, which would make every failure read as its own kind
    return lines[-1].replace(str(img), "this image").replace(str(img).replace("\\", "/"),
                                                             "this image")[:200]


rec = {"image": str(img)}
t = time.time()
for flip in (True, False):
    ua.FLIPED_TARGET = flip
    ua.valid_squares.clear()
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
            r = ua.find_usaf_score(str(img), ua.MODEL_PATH)
        if r:
            rec.update(result=[int(r[0]), int(r[1])], flipped=flip)
            rec.pop("error", None)
            break
        rec["error"] = reason(buf.getvalue())
    except Exception as e:
        rec["error"] = f"{type(e).__name__}: {e}"[:300]
rec["seconds"] = round(time.time() - t, 1)
print("@@" + json.dumps(rec))
