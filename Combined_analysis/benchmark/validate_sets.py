"""
Test ../analyze.py on sets of images with known truth (make_sets.py), with every choice of targets: each alone, each two, all
three. Every row is judged against the truth of the images it was given.

  aberrations   RMS over the pupil of the fitted minus the true wavefront (waves), averaged over a 5 x 5 grid of field
                points, at the focus the result is for. The even terms' common sign, which an image can't tell, as it fits best
  MTF           fitted minus true MTF, RMS over 0.02-0.5 cycles/px, and the error of MTF50: center, edges and corners
  pixel size    relative error;    distortion   error at the corner, in percent of the field height

    python3 validate_sets.py images --workers 8 --out results
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import warnings
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

for v in ("OMP_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ.setdefault(v, "1")
import numpy as np  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
CHOICES = ["usaf", "star", "grid", "star+usaf", "usaf+grid", "star+grid", "star+usaf+grid"]


def bands_of(p):
    """Three wavelengths (one for a narrow filter) with the light's mean and spread, as a user would give them."""
    w, lam = np.array(p["spectrum_weights"]), np.array(p["wavelengths_um"])
    m = float(np.average(lam, weights=w))
    s = float(np.sqrt(1.5 * np.average((lam - m) ** 2, weights=w)))
    return [round(m, 3)] if s < 0.02 else [round(m - s, 3), round(m, 3), round(m + s, 3)]


def true_terms(rec, kind):
    a = rec["params"]["aberrations"]["high_order"]
    return np.column_stack([np.array(rec["wavefront_" + kind]), np.tile([a[2], a[3], a[4], -a[5], 0.0], (len(rec["grid_px"]), 1))])


def job(a):
    path, choices, na_known, scale_known = a
    warnings.filterwarnings("ignore")
    np.seterr(all="ignore")
    import cv2
    cv2.setNumThreads(1)
    import analyze as A
    SA = A.SA
    for m in list(sys.modules.values()):                    # (one thread per worker: the sets run side by side)
        for n in ("sfft", "fft"):
            f = getattr(m, n, None)
            if getattr(f, "__name__", "") == "scipy.fft" and str(getattr(m, "__file__", "")).startswith(str(HERE.parents[1])):
                setattr(m, n, A.GP.OneThread(f))
    rec = json.loads(path.read_text())
    p, g = rec["params"], rec["grid_view"]
    light = "incoherent" if p["light"] == "fluorescence" else "auto"
    R = A.Readings(*(path.parent / rec[k] for k in ("usaf", "star", "grid")), light=light)
    W, H = p["width"], p["height"]
    h = (np.array(rec["grid_px"]) - [(W - 1) / 2, (H - 1) / 2]) / (np.hypot(W, H) / 2)
    f = np.array(rec["freq"])
    out = []
    for c in choices:
        use = c.split("+")
        q = {"set": path.stem, "use": c, "light": p["light"], "well_corrected": p["objective"]["well_corrected"]}
        t = time.time()
        try:
            kw = dict(pitch=g["pitch_um"]) if "grid" in use else {}
            if scale_known or use == ["star"]:
                kw.update(camera_pixel=p["camera_pixel_um"], magnification=p["camera_pixel_um"] / p["pixel_size_um"])
            r = A.analyze(readings=R, use=use, na=p["objective"]["NA"] if na_known else None, wavelengths_um=bands_of(p), threads=1, **kw)
            q["confidence"], q["checks"], q["reasons"] = r["confidence"], r["checks"], r["reasons"]
            q["used"] = r.get("images_in_the_mtf_and_wavefront")
            if r["pixel_size_um"] and "given" not in r["pixel_size_from"]:
                q["pixel_error"] = r["pixel_size_um"] / p["pixel_size_um"] - 1
                q["pixel_claimed"] = r["pixel_size_uncertainty_um"] / r["pixel_size_um"]
            if r["distortion"]:
                rr = 1.0
                for _ in range(8):                                  # the corner's ideal field height
                    rr = 1 / (1 + p["distortion_k1"] * rr ** 2)
                q["distortion_error"] = r["distortion"]["corner_percent"] - 100 * p["distortion_k1"] * rr ** 2
                q["distortion_claimed"] = r["distortion"]["corner_uncertainty_percent"]
            X = r["_"]
            if X["fit"] is not None:
                ref = r["reference_image"]
                z = true_terms(rec, ref)
                e = np.array([SA.zernike(m @ X["W"]) for m in SA.local_matrix(h)])
                d = [np.linalg.norm(v - z, axis=1) for v in (e, e * SA.FLIP)]
                d = min(d, key=np.mean)
                q["wavefront"], q["wavefront_center"] = float(d.mean()), float(d[12])
                q["wavefront_corners"] = float(d[[0, 4, 20, 24]].mean())
                q["rms_true"] = float(np.linalg.norm(z, axis=1).mean())
                q["rms_error"] = float(np.mean(np.abs(np.linalg.norm(e, axis=1) - np.linalg.norm(z, axis=1))))
                m = np.array(rec["mtf_" + ref])
                for n, tm in (("center", m[0]), ("edges", m[1:5].mean(0)), ("corners", m[5:].mean(0))):
                    y = np.interp(f, r["mtf"]["frequency_cycles_per_px"], r["mtf"][n]["mtf"])
                    q["mtf_" + n] = float(np.sqrt(np.mean((y - tm)[2:] ** 2)))
                    a_, b_ = A.crossing(f, y, 0.5), A.crossing(f, tm, 0.5)
                    if a_ and b_:
                        q["mtf50_" + n] = a_ / b_ - 1
                        u = r["mtf"][n]["mtf50_uncertainty_percent"]
                        q["mtf50_claimed_" + n] = u / 100 if u else None
                q["own"] = {k: v["difference_from_the_common_mtf_rms"] for k, v in r["own_mtf_of_each_image"].items()}
                q["x"] = [round(float(v), 4) for v in X["x"][:X["fit"].i_nu]]
        except Exception as e:
            import traceback
            q["error"], q["trace"] = repr(e)[:200], traceback.format_exc()[-700:]
        q["seconds"] = round(time.time() - t, 1)
        out.append(q)
    return out


def table(rows) -> str:
    v = lambda c, k: np.array([abs(r[k]) for r in rows if r["use"] == c and r.get(k) is not None])  # noqa: E731
    f = lambda a, s, n: "-" if not len(a) else f"{s * np.median(a):.{n}f} / {s * np.percentile(a, 90):.{n}f}"  # noqa: E731
    L = ["Median / 90th percentile of the error.", "",
         "| Images given | Sets | Wavefront over the field (waves) | at the corners | MTF, center | MTF, corners | MTF50, center (%) | MTF50, corners (%) | Pixel size (%) | Distortion (%) |",
         "|---|---|---|---|---|---|---|---|---|---|"]
    for c in CHOICES:
        q = [r for r in rows if r["use"] == c]
        if not q:
            continue
        n = sum("wavefront" in r for r in q)
        L.append(f"| {c.replace('+', ' + ')} | {n} of {len(q)} | {f(v(c, 'wavefront'), 1, 3)} | {f(v(c, 'wavefront_corners'), 1, 3)} | {f(v(c, 'mtf_center'), 1, 3)} | "
                 f"{f(v(c, 'mtf_corners'), 1, 3)} | {f(v(c, 'mtf50_center'), 100, 1)} | {f(v(c, 'mtf50_corners'), 100, 1)} | {f(v(c, 'pixel_error'), 100, 3)} | "
                 f"{f(v(c, 'distortion_error'), 1, 3)} |")
    t = [r["rms_true"] for r in rows if "rms_true" in r]
    L += ["", f"True wavefront over the field: median {np.median(t):.3f} waves RMS." if t else ""]
    # does another image help?
    by = {(r["set"], r["use"]): r for r in rows}
    for less, more in (("star", "star+usaf"), ("star", "star+grid"), ("usaf", "usaf+grid"), ("star+usaf", "star+usaf+grid"), ("star+grid", "star+usaf+grid"), ("usaf+grid", "star+usaf+grid")):
        d = [(by[s, less]["wavefront"], by[s, more]["wavefront"]) for s in sorted({r["set"] for r in rows})
             if "wavefront" in by.get((s, less), {}) and "wavefront" in by.get((s, more), {})]
        if d:
            d = np.array(d)
            L.append(f"- {less} -> {more}: wavefront error {np.median(d[:, 0]):.3f} -> {np.median(d[:, 1]):.3f}, better in {int((d[:, 1] < d[:, 0]).sum())} of {len(d)} sets")
    bad = [r for r in rows if "error" in r]
    if bad:
        L += ["", f"{len(bad)} analyses failed: " + "; ".join(f"{r['set']} {r['use']}: {r['error']}" for r in bad[:6])]
    return "\n".join(L)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("images", type=Path, nargs="?", default=HERE / "images")
    ap.add_argument("--use", nargs="+", default=CHOICES, choices=CHOICES)
    ap.add_argument("--only", nargs="+", help="names of sets")
    ap.add_argument("--no-na", action="store_true", help="without telling the NA")
    ap.add_argument("--no-scale", action="store_true", help="without a rough scale (magnification and camera pixel)")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--out", type=Path, default=HERE / "results")
    ap.add_argument("--name", default="sets")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    F = [f for f in sorted(a.images.glob("set_*.json")) if not a.only or f.stem in a.only]
    rows = []
    with ProcessPoolExecutor(a.workers) as ex, open(a.out / f"{a.name}.jsonl", "w") as fh:
        for q in as_completed([ex.submit(job, (f, a.use, not a.no_na, not a.no_scale)) for f in F]):
            q = q.result()
            rows += q
            for r in q:
                fh.write(json.dumps(r, default=float) + "\n")
            fh.flush()
    t = table(rows)
    (a.out / f"{a.name}.md").write_text(t + "\n")
    print(t)


if __name__ == "__main__":
    main()
