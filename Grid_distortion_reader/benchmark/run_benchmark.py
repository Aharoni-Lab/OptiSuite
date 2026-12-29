"""
Runs the grid reader on simulated images (generate_grid.py) and compares every answer with the truth.

    python3 run_benchmark.py images_folder results.jsonl [--workers 4]

The simulator and the reader share no code. Checked for each image: the largest distortion inside the covered field and at
the corner, whether the stated uncertainty covers the error, every node's position, the pixel size (given the pitch),
the center of distortion, tilt-free geometry, and the kind of pattern.
"""
import argparse
import json
import math
import sys
import time
import warnings
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import cv2
import generate_grid as gg
import grid_reader as gr

warnings.filterwarnings("ignore", category=RuntimeWarning)


def true_cell(p):
    """The true local cell (px) at the center of distortion."""
    c = gg.homography(np.linalg.inv(np.array(p["H"])), np.array(p["center"], float)[None])[0]
    h = 1e-4
    J = np.stack([(gg.to_ideal(p, c + h * np.array(e)) - gg.to_ideal(p, c - h * np.array(e))) / (2 * h) for e in ((1.0, 0.0), (0.0, 1.0))], 1)
    return math.sqrt(abs(np.linalg.det(J)))


def one(path):
    cv2.setNumThreads(1)
    path = Path(path)
    p = json.loads(path.read_text())
    out = {"image": p["image"], "true_kind": p["kind"], "feature": p["feature"], "true_pitch_px": p["pitch_px"], "partial": bool(p.get("extent"))}
    t = time.time()
    try:
        res, det = gr.read_grid(path.parent / p["image"], pitch_um=p["pitch_um"])
    except gr.NoGrid as e:
        return dict(out, status="not read", reason=str(e))
    except Exception as e:
        return dict(out, status="crash", reason=repr(e))
    keep = det["fit"]["keep"]
    xy = det["nodes"]["xy"][keep]
    if p.get("second"):                      # two grids in view: judge against the one that was read
        g = gg.image_to_grid(p, xy)
        if np.median(np.abs(g - np.clip(g, *p["extent"])).max(1)) > 0.5:
            p = dict(p, **p["second"])
    g = gg.image_to_grid(p, xy)
    q = np.round(g) if p["kind"] == "checkerboard" else np.round(2 * g) / 2          # (node or gap: both are centers)
    e = np.hypot(*(gg.grid_to_image(p, q) - xy).T)
    d = res["distortion"]
    H, W = p["height"], p["width"]
    c = gr._corners((H, W))
    Tc = 100 * gg.true_distortion(p, c)
    T = 100 * gg.true_distortion(p, xy)
    M = 100 * det["model"].distortion_at(xy)
    cell = true_cell(p)
    at = 100 * float(gg.true_distortion(p, np.array([d["max_at_px"]]))[0])
    u = res["_u"]
    kc = int(np.argmax(np.abs(det["model"].distortion_at(c))))
    return dict(out, status="read", kind=res["pattern"], confidence=res["confidence"], nodes=res["nodes_used"], covered=d["field_covered"],
                node_rms_px=float(np.sqrt(np.mean(e ** 2))), node_median_px=float(np.median(e)), true_max=float(T[np.argmax(np.abs(T))]), true_corner=float(Tc[kc]),
                max_error=d["max_percent"] - at, max_u95=d["max_uncertainty_percent"], field_error=float(np.abs(M - T).max()),
                corner_error=d["corner_percent"] - float(Tc[kc]), corner_u95=d["corner_uncertainty_percent"], extrapolated=d["corner_extrapolated"],
                pixel_size_error=100 * (res["pitch_px"] / cell - 1), center_error_px=float(np.hypot(*(np.array(d["center_px"]) - p["center"]))),
                center_u95=float(np.hypot(*d["center_uncertainty_px"])), u=u, seconds=round(time.time() - t, 2))


def summary(rows):
    n = len(rows)
    ok = [r for r in rows if r["status"] == "read"]
    print(f"{n} images: {len(ok)} read, {n - len(ok)} not" + (f" {dict(Counter(r['reason'][:60] for r in rows if r['status'] != 'read'))}" if n > len(ok) else ""))
    same = lambda r: r["kind"] == r["true_kind"] or (r["true_kind"] == "lines" and r["feature"] >= 0.45 and r["kind"] == "dots") or r["kind"] == "unresolved"
    print(f"kind of pattern wrong: {sum(not same(r) for r in ok)}, too blurred to tell: {sum(r['kind'] == 'unresolved' for r in ok)}")
    print(f"{'':34s}{'median':>9s}{'90 %':>9s}{'95 %':>9s}{'99 %':>9s}{'worst':>9s}")

    def line(name, v):
        v = np.abs(np.array(v, float))
        if len(v):
            print(f"{name:34s}" + "".join(f"{q:9.4f}" for q in [np.median(v), *np.percentile(v, [90, 95, 99]), v.max()]))
    A = lambda k, rs: [r[k] for r in rs]
    line("node position, RMS (px)", A("node_rms_px", ok))
    line("largest distortion, error (%)", A("max_error", ok))
    line("worst error over the field (%)", A("field_error", ok))
    line("corner, grid reaches it (%)", A("corner_error", [r for r in ok if not r["extrapolated"]]))
    line("corner, extrapolated (%)", A("corner_error", [r for r in ok if r["extrapolated"]]))
    line("pixel size error (%)", A("pixel_size_error", ok))
    line("center, distortion > 0.5 % (px)", A("center_error_px", [r for r in ok if abs(r["true_max"]) > 0.5]))
    c = lambda e, u, rs: 100 * np.mean([abs(r[e]) <= r[u] for r in rs]) if rs else float("nan")
    print(f"error within the stated uncertainty: largest {c('max_error', 'max_u95', ok):.1f} %, corner {c('corner_error', 'corner_u95', ok):.1f} %")
    for g in ("high", "medium", "low"):
        s = [r for r in ok if r["confidence"] == g]
        if s:
            v = np.abs(A("field_error", s))
            print(f"confidence {g:7s} {len(s):4d} images, field error: 95 % within {np.percentile(v, 95):.4f} %, worst {v.max():.4f} %")
    print(f"seconds per image: median {np.median(A('seconds', ok)):.1f}, most {max(A('seconds', ok)):.1f}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("results")
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args()
    files = sorted(Path(a.folder).glob("*.json"))
    with ProcessPoolExecutor(a.workers) as ex:
        rows = list(ex.map(one, files))
    Path(a.results).write_text("\n".join(map(json.dumps, rows)) + "\n")
    summary(rows)
