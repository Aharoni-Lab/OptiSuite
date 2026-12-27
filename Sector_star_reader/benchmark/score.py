"""
Score the sector-star readers against the exact truth of each benchmark image.

Per (image, method):
  curve_rms     RMS of (measured − true) mean MTF over the frequencies the star covers (from 1.15x its outer
                spoke frequency to its inner one or Nyquist), on the 0.005 cycles/px grid
  dir_rms       the same over the 8 directional curves
  coverage      share of those frequencies the method reported
  mtf50_err     (measured − true) / true MTF50 of the mean curve; a method that says "above the measured range"
                when the truth is above it too counts as right (error 0)
  mtf10_err     the same for MTF10
  dir50_err     median |relative error| of the 8 directional MTF50s
  center_err    px; cycles_ok
Writes results/<set>/scores.csv and results/<set>/summary.md.

Usage:
    python score.py images
    python score.py images_micro --runs runs/images_micro/results.jsonl
    python score.py images_scope --runs new.jsonl --merge      # images and methods not in new.jsonl keep their scores
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ORDER = ["fourier", "fourier_p", "fourier_x", "circle", "michelson", "edge", "hybrid"]
NAMES = {"fourier": "Fourier, windows (main)", "fourier_x": "Fourier, windows, extrapolated only", "fourier_p": "Fourier, windows, plateaus or extrapolated", "hybrid": "Hybrid", "circle": "Fourier, whole circles", "michelson": "Michelson + Coltman",
         "edge": "Spoke edges (e-SFR)"}


def arr(x):
    return np.array([np.nan if v is None else v for v in x], float)


def level_err(meas, flag, true, f_hi, f_lo):
    """Relative error of a crossing frequency, with 'beyond the range' answers handled."""
    if true is None or true > f_hi:                      # truth beyond what the star can show
        if meas is None and flag in ("above", "gap"):
            return 0.0
        if meas is None:
            return np.inf                                # said "below the range": wrong
        return (meas - f_hi) / f_hi if meas < f_hi * 0.95 else 0.0
    if true < f_lo * 1.15:                               # below the coarsest frequency the star shows
        if meas is None:
            return 0.0 if flag == "below" else np.inf
        return (meas - true) / true
    if meas is None:
        return np.inf                                    # truth in range, no answer
    return (meas - true) / true


def score_one(t, r):
    f = np.array(t["freq"])
    lo, hi = max(1.15 * t["f_lo"], 0.0075), t["f_hi"]
    rng = (f >= lo) & (f <= hi)
    if "center_xy" not in r:                             # the star wasn't found
        return {"center_err": np.nan, "cycles_ok": 0, "failed": 1}
    out = {"center_err": math.hypot(r["center_xy"][0] - t["center_xy"][0], r["center_xy"][1] - t["center_xy"][1]),
           "cycles_ok": int(r["cycles"] == t["cycles"])}
    if "error" in r:
        out.update(failed=1)
        return out
    mm = arr(r["mtf_mean"])
    tm = np.array(t["mtf_mean"])
    ok = rng & np.isfinite(mm)
    out["coverage"] = ok.sum() / max(1, rng.sum())
    out["curve_rms"] = float(np.sqrt(np.mean((mm[ok] - tm[ok]) ** 2))) if ok.sum() >= 3 else np.nan
    md = np.array([arr(c) for c in r["mtf_dir"]])
    td = np.array(t["mtf_dir"])
    okd = rng[None] & np.isfinite(md)
    out["dir_rms"] = float(np.sqrt(np.mean((md[okd] - td[okd]) ** 2))) if okd.sum() >= 10 else np.nan
    out["mtf50_err"] = level_err(r["mtf50"], r["mtf50_flag"], t["mtf50"], hi, t["f_lo"])
    out["mtf10_err"] = level_err(r["mtf10"], r["mtf10_flag"], t["mtf10"], hi, t["f_lo"])
    e = []
    for a, b in zip(r["mtf50_dir"], t["mtf50_dir"]):
        if a is not None and b is not None and t["f_lo"] * 1.15 < b < hi:
            e.append(abs(a - b) / b)
    out["dir50_err"] = float(np.median(e)) if len(e) >= 4 else np.nan
    out["seconds"] = r.get("seconds", np.nan)
    out["failed"] = 0
    return out


def factors_scope(p, t):
    """Breakdown keys for the physical-microscope set."""
    f50 = t["mtf50"]
    ob = p["objective"]
    ab = p["aberrations"]
    W, H = p["width"], p["height"]
    lo, hi = t.get("mtf50_field_range", [0, 0])
    spread = (hi - lo) / max(1e-6, (hi + lo) / 2)
    return {
        "Objective": f"{ob['magnification']}x",
        "NA": "< 0.3" if ob["NA"] < 0.3 else "0.3-0.8" if ob["NA"] < 0.8 else "≥ 0.8",
        "Objective class": "plan apo" if ob["plan_apo"] else "achromat",
        "Airy radius (px)": ("< 1 (undersampled)" if p["airy_radius_px"] < 1 else "1-2" if p["airy_radius_px"] < 2
                             else "2-4" if p["airy_radius_px"] < 4 else "4-8" if p["airy_radius_px"] < 8 else "≥ 8"),
        "Pixel at sample (µm)": ("< 0.1" if p["pixel_size_um"] < 0.1 else "0.1-0.5" if p["pixel_size_um"] < 0.5
                                 else "≥ 0.5"),
        "Star radius (px)": ("< 200" if t["radius_px"] < 200 else "200-500" if t["radius_px"] < 500
                             else "500-1000" if t["radius_px"] < 1000 else "≥ 1000"),
        "Cut by the frame": "yes" if p["cut"] else "no",
        "Field stop in view": "yes" if math.hypot(W, H) / 2 > 0.96 * p["field_stop_radius_px"] else "no",
        "MTF50 change across the star": "< 5 %" if spread < 0.05 else "5-20 %" if spread < 0.2 else "≥ 20 %",
        "Pupil vignetting": "yes" if ab["vignette_from"] is not None else "no",
        "Slide tilt": "yes" if any(ab["tilt"]) else "no",
        "Light": ("fluorescence, < 300 photons" if p["fluorescence"] and p["photons"] < 300 else
                  "fluorescence, ≥ 300 photons" if p["fluorescence"] else "brightfield, " + p["spectrum"].split()[0]),
        "Overexposed": "yes" if (p["photons"] + p["floor_e"]) / p["gain_e_per_dn"] + p["offset_dn"] > p["full_scale"] else "no",
        "Fabrication blur of the star": "yes" if p["fab_blur_um"] > 0 else "no",
        "Spoke pairs N": ("≤ 18" if p["cycles"] <= 18 else "24-48" if p["cycles"] <= 48 else "≥ 64"),
        "Pattern": p["pattern"],
        "True MTF50 (cycles/px)": ("beyond range" if f50 is None or f50 > t["f_hi"] else
                                   "< 0.05" if f50 < 0.05 else "0.05-0.15" if f50 < 0.15 else "≥ 0.15"),
        "Center disk": "yes" if p["center_disk"] > 0 else "no",
        "Border ring": "yes" if p["border_ring"] > 0 else "no",
        "Scale circles": "yes" if p["scale_rings"] else "no",
        "Dust on the target": "yes" if p["dust"] else "no",
        "Dust on the camera window": "yes" if p["window_dust"] else "no",
        "Bit depth": f"{p['bits']}-bit" + (" JPEG" if p.get("jpeg_quality") else ""),
    }


def factors_lab(p, t):
    """Breakdown keys for the wave-optics lab set."""
    f50 = t["mtf50"]
    ob, s = p["objective"], p["sigma"]
    peak = p["exposure"] * (1 + p["glare"]) + p["offset"]
    return {
        "Light": p["light"],
        "Condenser NA / objective NA": ("incoherent" if s is None else "< 0.6" if s < 0.6 else "0.6-0.8" if s < 0.8 else
                                        "0.8-1" if s <= 1 else "> 1"),
        "Objective": f"{ob['magnification']}x",
        "NA": "< 0.3" if ob["NA"] < 0.3 else "0.3-0.8" if ob["NA"] < 0.8 else "≥ 0.8",
        "Optics": "well corrected" if ob["well_corrected"] else "simple",
        "Airy radius (px)": ("< 1 (undersampled)" if p["airy_radius_px"] < 1 else "1-2" if p["airy_radius_px"] < 2
                             else "2-4" if p["airy_radius_px"] < 4 else "≥ 4"),
        "Star radius (px)": "< 150" if t["radius_px"] < 150 else "150-400" if t["radius_px"] < 400 else "≥ 400",
        "Cut by the frame": "yes" if p["cut"] else "no",
        "Exposure (clear level / full scale)": "overexposed" if peak > 1 else "0.5-1" if peak > 0.5 else "< 0.5",
        "Field around the star": "clear" if p["background"] else "chrome",
        "Features beside the star": "yes" if p["neighbors"] else "no",
        "Lamp spot": "steep" if p["spot_radius"] < 1.2 else "gentle",
        "Stray light": "≥ 8 %" if p["glare"] >= 0.08 else "< 8 %",
        "Halo": "yes" if p["halo"] else "no",
        "Spoke pairs N": "≤ 30" if p["cycles"] <= 30 else "32-48" if p["cycles"] <= 48 else "≥ 60",
        "True MTF50 (cycles/px)": ("beyond range" if f50 is None or f50 > t["f_hi"] else
                                   "< 0.05" if f50 < 0.05 else "0.05-0.15" if f50 < 0.15 else "≥ 0.15"),
        "Photons at the clear level": "< 300" if p["photons"] < 300 else "300-1500" if p["photons"] < 1500 else "≥ 1500",
        "Border ring": "yes" if p["border_ring"] > 0 else "no",
        "Color camera": "yes" if p["color_camera"] else "no",
        "Bit depth": f"{p['bits']}-bit" + (" JPEG" if p.get("jpeg_quality") else ""),
    }


def factors(p, t):
    if p["kind"] == "lab":
        return factors_lab(p, t)
    if p["kind"] == "scope":
        return factors_scope(p, t)
    ps = p["psf"]
    f50 = t["mtf50"]
    d = {
        "Spoke pairs N": ("≤ 18" if p["cycles"] <= 18 else "24-48" if p["cycles"] <= 48 else "≥ 64"),
        "Pattern": p["pattern"],
        "True MTF50 (cycles/px)": ("beyond range" if f50 is None or f50 > t["f_hi"] else
                                   "< 0.05" if f50 < 0.05 else "0.05-0.15" if f50 < 0.15 else "≥ 0.15"),
        "Star radius (px)": ("< 200" if t["radius_px"] < 200 else "200-500" if t["radius_px"] < 500 else "≥ 500"),
        "Cut by the frame": "yes" if p["cut"] else "no",
        "Center disk": "yes" if p["center_disk"] > 0 else "no",
        "Scale circles": "yes" if p["scale_rings"] else "no",
        "Border ring": "yes" if p["border_ring"] > 0 else "no",
        "Dust": "yes" if p["dust"] else "no",
        "Overexposed": "yes" if (p["signal"] + p["floor"]) > p["full_scale"] else "no",
        "JPEG": "yes" if p.get("jpeg_quality") else "no",
        "Bit depth": f"{p['bits']}-bit",
        "Signal (fraction of full scale)": ("< 0.4" if p["signal"] / p["full_scale"] < 0.4 else "≥ 0.4"),
    }
    if p["kind"] == "realistic":
        d["Tilt (aspect)"] = "none" if p["tilt_aspect"] == 1 else ("≤ 1.15" if p["tilt_aspect"] <= 1.15 else "> 1.15")
        d["PSF shape"] = ("defocus disk" if ps["defocus_radius_px"] > 0 else
                          "round Gaussian" if ps["sigma_major_px"] == ps["sigma_minor_px"] else "elliptical Gaussian")
        d["Lens distortion"] = "yes" if p["distortion_k1"] else "no"
        d["Sharpening"] = "yes" if p.get("sharpen") else "no"
    else:
        rms = (abs(ps["W020_defocus"]) + abs(ps["W040_spherical"]) + ps["W131_coma"] + ps["W222_astigmatism"]
               + abs(ps["W220_field_curvature"]) * (ps["field"][0] ** 2 + ps["field"][1] ** 2))
        d["Aberrations (sum of |W|, waves)"] = "< 0.25" if rms < 0.25 else "0.25-1" if rms < 1 else "≥ 1"
        d["Airy radius (px)"] = "< 2" if ps["airy_radius_px"] < 2 else "2-4" if ps["airy_radius_px"] < 4 else "≥ 4"
        d["Light"] = "white" if len(ps["wavelengths_um"]) > 1 else "one color"
        d["Cat's-eye pupil"] = "yes" if ps.get("stop_radius") else "no"
    return d


def pct(x, q):
    x = np.asarray(x, float)
    x = x[np.isfinite(x)]
    return float(np.percentile(x, q)) if len(x) else float("nan")


def p90(a):
    """90th percentile of |relative error|, a miss (no answer where there is one) counting as infinite."""
    a = np.where(np.isnan(a), np.inf, a)
    v = float(np.percentile(np.where(np.isfinite(a), a, 1e9), 90)) if len(a) else float("nan")
    return "miss" if v >= 1e8 else (f"{v * 100:.1f} %" if v < 1 else "> 100 %")


def within(x, tol):
    x = np.asarray(x, float)
    x = x[~np.isnan(x)]
    return 100.0 * np.mean(np.abs(x) <= tol) if len(x) else float("nan")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("set")
    ap.add_argument("--runs", type=Path)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--merge", action="store_true", help="keep the scores in scores.csv of what --runs doesn't have")
    a = ap.parse_args()
    runs = a.runs or HERE / "runs" / a.set / "results.jsonl"
    out = a.out or HERE / "results" / a.set
    out.mkdir(parents=True, exist_ok=True)
    truths = {}
    for j in sorted((HERE / a.set).glob("*.json")):
        d = json.loads(j.read_text())
        truths[d["image"]] = d
    rows = []
    for line in runs.read_text().splitlines():
        r = json.loads(line)
        d = truths.get(r["image"])
        if d is None:
            continue
        s = score_one(d["truth"], r)
        s.update(image=r["image"], method=r["method"], confidence=r.get("confidence", ""))
        s["_f"] = factors(d["params"], d["truth"])
        rows.append(s)
    if a.merge:
        new = {(r["image"], r["method"]) for r in rows}
        with open(out / "scores.csv", newline="") as fh:
            for q in csv.DictReader(fh):
                d = truths.get(q["image"])
                if d is None or (q["image"], q["method"]) in new:
                    continue
                s = {k: float(q[k]) for k in ("center_err", "coverage", "curve_rms", "dir_rms", "mtf50_err", "mtf10_err",
                                              "dir50_err", "seconds") if q[k] != ""}
                s.setdefault("center_err", np.nan)
                s.update(image=q["image"], method=q["method"], confidence=q["confidence"], failed=int(q["failed"]),
                         cycles_ok=int(q["cycles_ok"]), _f=factors(d["params"], d["truth"]))
                rows.append(s)
        rows.sort(key=lambda r: (r["image"], ORDER.index(r["method"])))
    methods = [m for m in ORDER if any(r["method"] == m for r in rows)]
    by = defaultdict(list)
    for r in rows:
        by[r["method"]].append(r)
    keys = ["image", "method", "failed", "center_err", "cycles_ok", "coverage", "curve_rms", "dir_rms", "mtf50_err",
            "mtf10_err", "dir50_err", "seconds", "confidence"]
    with open(out / "scores.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(keys + list(rows[0]["_f"].keys()))
        for r in rows:
            w.writerow([("" if r.get(k) is None else (f"{r[k]:.5g}" if isinstance(r.get(k), float) else r.get(k, "")))
                        for k in keys] + list(r["_f"].values()))
    L = [f"# Sector-star benchmark: `{a.set}` ({len(truths)} images)", ""]
    L += ["MTF50 and MTF10 errors are relative to the true value; the curve error is in MTF units (0-1). "
          "Shares are of all images: a failed image, or no answer where the true value is within the star's "
          "range, counts as a miss; \"beyond the range\" is right when the truth is beyond the star's finest (or "
          "coarsest) frequency. The 90th percentile reads \"miss\" when more than 10 % are misses. Curve RMS is "
          "over the star's frequency range; coverage is the share of that range the method gives a curve for.", ""]
    L += ["| Method | Failed | MTF50 within 5 % / 10 % | MTF50 error, median / 90th pct | MTF10 within 10 % | "
          "Curve RMS, median / 90th pct | Directional MTF50 error, median | Coverage, median | Time, median |",
          "|---|---|---|---|---|---|---|---|---|"]
    for m in methods:
        R = by[m]
        e50 = [r.get("mtf50_err", np.nan) for r in R if not r["failed"]] + [np.inf] * sum(r["failed"] for r in R)
        e10 = [r.get("mtf10_err", np.nan) for r in R if not r["failed"]] + [np.inf] * sum(r["failed"] for r in R)
        a50 = np.abs(np.array(e50, float))
        L.append(f"| {NAMES[m]} | {sum(r['failed'] for r in R)} | {within(e50, 0.05):.0f} % / {within(e50, 0.10):.0f} % | "
                 f"{pct(a50[np.isfinite(a50)], 50) * 100:.1f} % / {p90(a50)} | "
                 f"{within(e10, 0.10):.0f} % | {pct([r.get('curve_rms') for r in R], 50):.3f} / "
                 f"{pct([r.get('curve_rms') for r in R], 90):.3f} | "
                 f"{pct([r.get('dir50_err') for r in R], 50) * 100:.1f} % | {pct([r.get('coverage') for r in R], 50) * 100:.0f} % | "
                 f"{pct([r.get('seconds') for r in R], 50):.1f} s |")
    ce = [r["center_err"] for r in by[methods[0]]]
    co = [r["cycles_ok"] for r in by[methods[0]]]
    L += ["", f"Geometry (shared by all methods): spoke count right on {sum(co)} of {len(co)} images; center error median "
          f"{pct(ce, 50):.2f} px, 95th percentile {pct(ce, 95):.2f} px.", ""]
    # how often each confidence grade of the main method is right
    if any(r["confidence"] for r in by.get("fourier", [])):
        L += ["## Confidence", "", "The main method grades its own result. What each grade was worth:", "",
              "| Confidence | Images | MTF50 within 5 % / 10 % | MTF50 error, median | MTF10 within 10 % |", "|---|---|---|---|---|"]
        for c in ("high", "medium", "low"):
            R = [r for r in by["fourier"] if r["confidence"] == c]
            e50, e10 = [r["mtf50_err"] for r in R], [r["mtf10_err"] for r in R]
            if R:
                L.append(f"| {c} | {len(R)} | {within(e50, 0.05):.0f} % / {within(e50, 0.10):.0f} % | "
                         f"{pct(np.abs(e50), 50) * 100:.1f} % | {within(e10, 0.10):.0f} % |")
        L.append("")
    # breakdown
    L += ["## Where each method goes wrong", "",
          "Share of images with MTF50 within 10 % of the truth / median curve RMS, by property of the image.", ""]
    fac = list(rows[0]["_f"].keys())
    for fk in fac:
        vals = sorted({r["_f"][fk] for r in rows})
        L.append(f"**{fk}**")
        L.append("")
        L.append("| | Images | " + " | ".join(NAMES[m] for m in methods) + " |")
        L.append("|---|---|" + "---|" * len(methods))
        for v in vals:
            cells = []
            n = 0
            for m in methods:
                R = [r for r in by[m] if r["_f"][fk] == v]
                n = len(R)
                e = [r.get("mtf50_err", np.nan) if not r["failed"] else np.inf for r in R]
                cells.append(f"{within(e, 0.10):.0f} % / {pct([r.get('curve_rms') for r in R], 50):.3f}")
            L.append(f"| {v} | {n} | " + " | ".join(cells) + " |")
        L.append("")
    # worst cases of the main method
    if "fourier" in by:
        R = sorted([r for r in by["fourier"]], key=lambda r: -(r.get("curve_rms") or 9 if not r["failed"] else 99))
        L += ["## Largest curve errors of the main method", "", "| Image | Curve RMS | MTF50 error | Note |", "|---|---|---|---|"]
        for r in R[:15]:
            L.append(f"| {r['image']} | {r.get('curve_rms', float('nan')):.3f} | {r.get('mtf50_err', float('nan')) * 100:+.1f} % | "
                     f"{'failed' if r['failed'] else ''} |")
    (out / "summary.md").write_text("\n".join(L) + "\n")
    print("\n".join(L[:12 + len(methods)]))


if __name__ == "__main__":
    main()
