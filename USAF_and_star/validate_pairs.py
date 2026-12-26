"""
Test the combined reader on pairs with known truth (make_pairs.py): the wavefront over the field from the star alone, from
the USAF slide alone, and from both together; the pixel size; and the star's MTF against the bars' contrast.

The error of a wavefront is the RMS over the pupil of estimated minus true (defocus, spherical, coma, astigmatism, trefoil),
averaged over a 5 x 5 grid of field points, in waves at 0.55 µm. The even terms' common sign, which an image can't tell, is
taken as it fits best.

    python validate_pairs.py --workers 6                  # writes results/pairs.csv, pairs.png, summary.md
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
import numpy as np  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
_tpl = None


def field_error(W, grid_h, true):
    """(mean RMS error over the grid, mean |error of the RMS wavefront|) of a fitted vector against the true terms."""
    import star_aberrations as SA
    true = np.asarray(true)
    est = np.array([SA.zernike(m @ W) for m in SA.local_matrix(grid_h)])
    e = min((float(np.mean(np.linalg.norm(q - true, axis=1))) for q in (est, est * SA.FLIP)))
    return e, float(np.mean(np.abs(np.linalg.norm(est, axis=1) - np.linalg.norm(true, axis=1))))


def truths(rec):
    """The true Zernike terms on the grid (star's image, USAF image), with the next order, the same over the field."""
    a = rec["params"]["aberrations"]["high_order"]
    ho = [a[2], a[3], a[4], -a[5], 0.0]                                       # (coma: the opposite sign, as for the others)
    return [np.column_stack([np.array(rec[k]), np.tile(ho, (len(rec[k]), 1))]) for k in ("wavefront_star", "wavefront_usaf")]


def bands_of(p):
    """Three wavelengths (one for a narrow filter) with the light's mean and spread, as a user would give them."""
    w, lam = np.array(p["spectrum_weights"]), np.array(p["wavelengths_um"])
    m = float(np.average(lam, weights=w))
    s = float(np.sqrt(1.5 * np.average((lam - m) ** 2, weights=w)))
    return [round(m, 3)] if s < 0.02 else [round(m - s, 3), round(m, 3), round(m + s, 3)]


def job(a):
    path, usaf_alone = a
    global _tpl
    warnings.filterwarnings("ignore")
    np.seterr(all="ignore")
    import cv2
    import scipy.fft as sfft
    cv2.setNumThreads(1)
    import combined_reader as C
    import usaf_aberrations as UA
    import usaf_registration_reader as UR
    if _tpl is None:
        _tpl = UR.Template()
        UA.sfft = UR_fft(sfft)
        import usaf_mtf
        usaf_mtf.sfft = UA.sfft
    rec = json.loads(path.read_text())
    p = rec["params"]
    out = {"pair": path.stem, "light": p["light"], "NA": p["objective"]["NA"], "pixel_um": p["pixel_size_um"],
           "airy_px": rec["airy_radius_px_550nm"], "refocus": p["refocus"]}
    try:
        t = time.time()
        r = C.analyze(path.parent / rec["usaf"], path.parent / rec["star"], _tpl, na=p["objective"]["NA"], wavelengths_um=bands_of(p),
                      light="incoherent" if p["light"] == "fluorescence" else "auto")
        out["seconds"] = round(time.time() - t, 1)
        out["pixel_found"], out["pixel_also_possible"] = r["pixel_size_um"], r["pixel_size_um_also_possible"]
        out["agreement_rms"] = r["cross_check"]["difference_rms"]
        out["usaf_limit"], out["star_limit"] = r["usaf"]["limit"], r["cross_check"]["limit_predicted"]
        W, H = p["width"], p["height"]
        h = (np.array(rec["grid_px"]) - [(W - 1) / 2, (H - 1) / 2]) / (np.hypot(W, H) / 2)
        ts, tu = truths(rec)
        out["rms_true"] = float(np.mean(np.linalg.norm(ts, axis=1)))
        out["star_alone"], out["star_alone_rms"] = field_error(r["_star_ab"]["_W"], h, ts)
        out["star_place"] = float(field_error(r["_star_ab"]["_W"], [r["_star_ab"]["_data"].h0], np.array(
            [ts[np.argmin(np.linalg.norm(h - r["_star_ab"]["_data"].h0, axis=1))]]))[0])
        if r["_joint"]:
            out["joint"], out["joint_rms"] = field_error(r["_joint"]["_W"], h, ts)
            out["joint_usaf_image"], out["joint_usaf_image_rms"] = field_error(r["_joint"]["_Wu"], h, tu)
        if usaf_alone:
            t = time.time()
            res, pf, raw = r["_usaf"]
            top = float(raw.max())
            ab = UA.measure_aberrations(raw, pf, res["elements"], res["mtf"]["core_sigma_px"] if res["mtf"] else res["blur_sigma_px"],
                                        res["saturation_clip"], r["pixel_size_um"], 1 if res["polarity"] == "bright-bars" else -1,
                                        sat_level=top if np.mean(raw >= top) > 1e-4 else None, tpl=_tpl, bands=r["_bands"],
                                        airy_px=0.61 * 0.55 / p["objective"]["NA"] / r["pixel_size_um"])
            if ab:
                Wu = np.zeros(C.NW)
                Wu[:5], Wu[5:7] = list(ab["coefficients_waves"].values()), list(ab["focus_tilt_waves"].values())
                out["usaf_alone"], out["usaf_alone_rms"] = field_error(Wu, h, tu)
            out["seconds_usaf_alone"] = round(time.time() - t, 1)
    except Exception as e:
        import traceback
        out["error"] = repr(e)[:200]
        out["trace"] = traceback.format_exc()[-600:]
    return out


class UR_fft:
    """scipy.fft on one thread each: the pairs run side by side."""

    def __init__(self, m):
        self.m = m

    def __getattr__(self, n):
        f = getattr(self.m, n)
        if not n.endswith(("fft2", "fft")):
            return f
        return lambda *a, workers=None, **k: f(*a, **k)


def summary(rs) -> str:
    ok = [r for r in rs if "error" not in r]
    med = lambda k, q=ok: np.median([r[k] for r in q if r.get(k) is not None]) if any(r.get(k) is not None for r in q) else float("nan")  # noqa: E731
    p90 = lambda k, q=ok: np.percentile([r[k] for r in q if r.get(k) is not None], 90) if any(r.get(k) is not None for r in q) else float("nan")  # noqa: E731
    both = [r for r in ok if all(r.get(k) is not None for k in ("star_alone", "joint"))]
    full = [r for r in both if r.get("usaf_alone") is not None]
    L = [f"{len(rs)} pairs, {len(ok)} analyzed, {len(both)} with a common wavefront, {len(full)} with the USAF slide's own.", "",
         "| Wavefront over the whole field from | Error, median (waves RMS) | 90th percentile | Error of the RMS wavefront itself, median |",
         "|---|---|---|---|"]
    for k, n in (("usaf_alone", "the USAF slide alone"), ("star_alone", "the star alone"), ("joint", "both together (star's image)"),
                 ("joint_usaf_image", "both together (USAF image)")):
        L.append(f"| {n} | {med(k, full):.3f} | {p90(k, full):.3f} | {med(k + '_rms', full):.3f} |")
    L += ["", f"True RMS wavefront over the field: median {med('rms_true', full):.3f} waves."]
    for lt in sorted({r["light"] for r in full}):
        q = [r for r in full if r["light"] == lt]
        L.append(f"- {lt} ({len(q)}): USAF {med('usaf_alone', q):.3f}, star {med('star_alone', q):.3f}, both {med('joint', q):.3f}")
    e = [abs(r["pixel_found"] / r["pixel_um"] - 1) for r in ok if r.get("pixel_found")]
    two = [r["pair"] for r in ok if r.get("pixel_also_possible")]
    L += ["", f"Pixel size from the slide: median error {100 * np.median(e):.2f} %, worst {100 * np.max(e):.2f} %.",
          f"The bars' contrast predicted from the star, against measured: RMS difference {med('agreement_rms'):.3f} (median over the pairs).",
          f"Pixel size flagged as uncertain (a second one fits too): {', '.join(two) or 'none'}.",
          f"Seconds per pair: median {med('seconds'):.0f}."]
    return "\n".join(L)


def plot(rs, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    q = [r for r in rs if all(r.get(k) is not None for k in ("usaf_alone", "star_alone", "joint"))]
    if not q:
        return
    C, INK, MUTED = ("#257de0", "#f47230", "#00b894"), "#191919", "#666666"
    fig, (a, b) = plt.subplots(1, 2, figsize=(12.5, 4.8), layout="constrained")
    for (k, n), c in zip((("usaf_alone", "USAF slide alone"), ("star_alone", "star alone"), ("joint", "both together")), C):
        v = np.sort([r[k] for r in q])
        a.step(np.r_[0, v], np.arange(len(v) + 1) / len(v), where="post", color=c, lw=2, label=f"{n} (median {np.median(v):.3f})")
    a.set_xlabel("wavefront error over the whole field, waves RMS", color=MUTED)
    a.set_ylabel("share of the pairs with less", color=MUTED)
    a.set_xlim(0, None)
    a.set_ylim(0, 1.02)
    a.legend(fontsize=9, loc="lower right")
    a.set_title("How far off the wavefront is", fontsize=11, color=INK)
    ok = [r for r in rs if r.get("pixel_found")]
    e = np.array([100 * (r["pixel_found"] / r["pixel_um"] - 1) for r in ok])
    b.plot([r["pixel_um"] for r in ok], e, "o", ms=7, color=C[0], mec="w")
    b.axhline(0, color=MUTED, lw=0.8)
    b.set_xscale("log")
    b.set_xticks([0.3, 0.5, 1, 2], ["0.3", "0.5", "1", "2"])
    b.set_xticks([], minor=True)
    b.set_xlabel("true pixel size, µm", color=MUTED)
    b.set_ylabel("error, %", color=MUTED)
    b.set_title("Pixel size from the slide", fontsize=11, color=INK)
    for x in (a, b):
        x.grid(alpha=0.2)
        x.spines[["top", "right"]].set_visible(False)
    fig.savefig(path, dpi=100)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--images", type=Path, default=HERE / "images")
    ap.add_argument("--out", type=Path, default=HERE / "results")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--only", nargs="+")
    ap.add_argument("--name", default="pairs", help="of the files in --out")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--no-usaf-alone", action="store_true", help="skip the USAF slide's own fit (minutes per pair)")
    a = ap.parse_args()
    fs = sorted(a.images.glob("pair_*.json"))[:a.limit]
    if a.only:
        fs = [f for f in fs if f.stem in a.only]
    a.out.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(a.workers) as ex:
        rs = []
        for r in ex.map(job, [(f, not a.no_usaf_alone) for f in fs]):
            print({k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()}, flush=True)
            rs.append(r)
    keys = ["pair", "light", "NA", "pixel_um", "pixel_found", "pixel_also_possible", "airy_px", "refocus", "rms_true", "usaf_alone", "star_alone", "star_place", "joint",
            "joint_usaf_image", "usaf_alone_rms", "star_alone_rms", "joint_rms", "agreement_rms", "usaf_limit", "star_limit", "seconds",
            "seconds_usaf_alone", "error"]
    with open(a.out / f"{a.name}.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, keys, extrasaction="ignore")
        w.writeheader()
        w.writerows([{k: (round(v, 5) if isinstance(v, float) else v) for k, v in r.items()} for r in rs])
    s = summary(rs)
    (a.out / f"{a.name}.md").write_text(s + "\n")
    plot(rs, a.out / f"{a.name}.png")
    print(s)


if __name__ == "__main__":
    main()
