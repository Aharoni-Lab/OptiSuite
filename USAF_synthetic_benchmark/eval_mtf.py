"""
Score the registration reader's MTF (USAF_registration_method/usaf_mtf.py) against the true MTF of each
synthetic image, which the generators know exactly.

The true MTF here is the pre-sampling MTF the estimate stands for, across each kind of bar at the patch the
reader used, in cycles per camera pixel:

  images/        (make_realistic.py)   the blur kernel's transform (elliptical Gaussian, defocus disk)
  images_micro/  (make_microscopy.py)  the Fourier-optics PSF at the patch center (Optics.kernel_at)

times, for both, the object raster's Gaussian (r_o / 2) and the camera pixel's area (the 2 x 2 sub-pixel mean),
the way the generators render. The reader runs with no hints, as it would for a user.

The slanted-edge MTF (from the largest suitable bar edges) is scored the same way, against the truth at the
place of the bar sets it used.

Writes results/mtf_<set>.csv (one row per image and direction: errors, MTF50s) and results/mtf_<set>.png (a
sample of curves against the truth), and prints a summary. Resumes from runs/<set>/mtf.jsonl.

Usage:
    python eval_mtf.py                       # images/, all
    python eval_mtf.py --images images_micro --limit 100 --workers 8
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
_tpl = None


def _init():
    global _tpl
    warnings.filterwarnings("ignore")
    for p in (ROOT / "USAF_registration_method", HERE, ROOT / "USAF_matched_filter_reader"):
        sys.path.insert(0, str(p))
    import usaf_registration_reader as R
    _tpl = R.Template()


def true_mtf(params, xy, n, f):
    """The image's pre-sampling MTF along unit direction n (camera px) at camera point xy; f in cycles/px."""
    import make_realistic as MR
    OS = MR.OS
    if "optics" in params:
        import make_microscopy as MM
        k = MM.Optics(params).kernel_at(xy)
    else:
        k = MR.psf_kernel(params).astype(float)
    h = k.shape[0] // 2
    iy, ix = np.mgrid[-h:h + 1, -h:h + 1] / OS
    d = (ix * n[0] + iy * n[1]).ravel()
    G = np.abs(np.exp(-2j * np.pi * np.outer(f, d)) @ k.ravel()) / k.sum()
    G *= np.exp(-2 * math.pi ** 2 * (0.5 / OS) ** 2 * f ** 2)          # object raster (r_o / 2, camera px)
    offs = [((i + 0.5) / OS - 0.5, (j + 0.5) / OS - 0.5) for i in range(OS) for j in range(OS)]
    pr = np.array([ox * n[0] + oy * n[1] for ox, oy in offs])
    G *= np.abs(np.exp(2j * np.pi * np.outer(f, pr)).mean(1))         # pixel area (2 x 2 sub-pixel mean)
    return G


def crossing(f, m, level=0.5):
    i = np.nonzero(m < level)[0]
    if not len(i) or i[0] == 0:
        return None
    j = i[0]
    return float(f[j - 1] + (m[j - 1] - level) / (m[j - 1] - m[j]) * (f[j] - f[j - 1]))


def job(path: Path) -> dict:
    import usaf_registration_reader as R
    d = json.loads(path.with_suffix(".json").read_text())
    try:
        r = R.read_usaf(path, _tpl, 0.2, None, out_dir=None, plots=False, verbose=False, scanline_csv=False)
    except Exception as e:
        return {"image": path.name, "error": repr(e)[:200]}
    m = r.get("mtf")
    se = r.get("mtf_slanted_edge") or {}
    out = {"image": path.name, "result": r["result"]}
    for tag in "HV":                 # the slanted edge, at its own place (the large bar sets it used)
        if se.get(f"mtf_{tag}") is None:
            out[f"se_why_not_{tag}"] = se.get(f"why_not_{tag}")
            continue
        f = np.array(se["freq_cyc_per_px"])
        a = math.radians(se[f"direction_{tag}_deg"])
        n = np.array([math.cos(a), math.sin(a)])
        tr = true_mtf(d["params"], se[f"center_{tag}_px"], n, f)
        est = np.array(se[f"mtf_{tag}"])
        sel = f <= 0.5
        out[f"se_est_{tag}"], out[f"se_true_{tag}"] = est.round(4).tolist(), tr.round(4).tolist()
        out[f"se_rms_to_nyquist_{tag}"] = round(float(np.sqrt(np.mean((est[sel] - tr[sel]) ** 2))), 4)
        out[f"se_mtf50_est_{tag}"], out[f"se_mtf50_true_{tag}"] = crossing(f, est), crossing(f, tr)
        out[f"se_edges_{tag}"] = se[f"edges_used_{tag}"]
    if m is None:
        out["error"] = "no MTF"
        return out
    f = np.array(m["freq_cyc_per_px"])
    out.update({"around": m["around_element"], "kernel_radius_px": m["kernel_radius_px"],
                "subpixel": m["subpixel"], "f": f.tolist()})
    for tag in "HV":
        a = math.radians(m[f"direction_{tag}_deg"])
        n = np.array([math.cos(a), math.sin(a)])
        tr = true_mtf(d["params"], m["patch_center_px"], n, f)
        est = np.array(m[f"mtf_{tag}"])
        sel = f <= 0.5
        out[f"est_{tag}"], out[f"true_{tag}"] = est.round(4).tolist(), tr.round(4).tolist()
        out[f"rms_to_nyquist_{tag}"] = round(float(np.sqrt(np.mean((est[sel] - tr[sel]) ** 2))), 4)
        out[f"max_to_nyquist_{tag}"] = round(float(np.abs(est[sel] - tr[sel]).max()), 4)
        out[f"mtf50_est_{tag}"], out[f"mtf50_true_{tag}"] = crossing(f, est), crossing(f, tr)
    return out


def _se_summary(rs):
    v = [(r[f"se_rms_to_nyquist_{t}"], r[f"se_mtf50_est_{t}"], r[f"se_mtf50_true_{t}"]) for r in rs for t in "HV"
         if f"se_rms_to_nyquist_{t}" in r]
    imgs = sum(1 for r in rs if any(f"se_rms_to_nyquist_{t}" in r for t in "HV"))
    why = [r.get(f"se_why_not_{t}") or "" for r in rs for t in "HV" if f"se_rms_to_nyquist_{t}" not in r]
    if not v:
        return "  slanted edge: none"
    rms = np.array([x[0] for x in v])
    e = np.array([x[1] / x[2] - 1 for x in v if x[1] and x[2]])
    # where both exist: how far apart the two methods' MTF50s are (they measure at different places)
    ag = np.array([r[f"se_mtf50_est_{t}"] / r[f"mtf50_est_{t}"] - 1 for r in rs for t in "HV"
                   if r.get(f"se_mtf50_est_{t}") and r.get(f"mtf50_est_{t}")])
    return "\n".join([
        f"  slanted edge: {imgs} of {len(rs)} images, {len(v)} directions "
        f"(none: {sum('clipped' in w for w in why)} directions with clipped edges, "
        f"{sum('lines >=' in w for w in why)} with no bars wide enough, {len(why) - sum('clipped' in w for w in why) - sum('lines >=' in w for w in why)} other)",
        f"    RMS error 0..Nyquist: median {np.median(rms):.3f}, 90th percentile {np.percentile(rms, 90):.3f}",
        f"    MTF50: median error {100 * np.median(e):+.1f} %, median |error| {100 * np.median(np.abs(e)):.1f} %; "
        f"within 5 % for {100 * np.mean(np.abs(e) < 0.05):.0f} %, within 10 % for {100 * np.mean(np.abs(e) < 0.10):.0f} %",
        f"    against the PSF method's MTF50: median {100 * np.median(ag):+.1f} %, median |difference| "
        f"{100 * np.median(np.abs(ag)):.1f} %" if len(ag) else "    (no image with both)"])


def summary(rs, name):
    se_lines = _se_summary(rs)
    ok = [r for r in rs if "error" not in r]
    lines = [f"{name}: {len(ok)} of {len(rs)} images with an MTF"]
    v = np.array([r[f"rms_to_nyquist_{t}"] for r in ok for t in "HV"])
    lines.append(f"  RMS error 0..Nyquist: median {np.median(v):.3f}, 90th percentile {np.percentile(v, 90):.3f}; "
                 f"under 0.03 for {100 * np.mean(v < 0.03):.0f} %, under 0.05 for {100 * np.mean(v < 0.05):.0f} %")
    e = np.array([r[f"mtf50_est_{t}"] / r[f"mtf50_true_{t}"] - 1 for r in ok for t in "HV"
                  if r[f"mtf50_est_{t}"] and r[f"mtf50_true_{t}"]])
    lines.append(f"  MTF50: median error {100 * np.median(e):+.1f} %, median |error| {100 * np.median(np.abs(e)):.1f} %; "
                 f"within 5 % for {100 * np.mean(np.abs(e) < 0.05):.0f} %, within 10 % for "
                 f"{100 * np.mean(np.abs(e) < 0.10):.0f} %")
    lines.append(se_lines)
    return "\n".join(lines)


def plot(rs, path, n=24):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    ok = [r for r in rs if "error" not in r]
    ok = ok[:: max(1, len(ok) // n)][:n]
    cols = 6
    fig, axs = plt.subplots(math.ceil(len(ok) / cols), cols, figsize=(3.0 * cols, 2.4 * math.ceil(len(ok) / cols)),
                            squeeze=False)
    for ax in axs.ravel()[len(ok):]:
        ax.axis("off")
    for ax, r in zip(axs.ravel(), ok):
        f = np.array(r["f"])
        for tag, c, c2 in (("H", "tab:blue", "navy"), ("V", "tab:orange", "saddlebrown")):
            ax.plot(f, r[f"true_{tag}"], color=c, lw=2.5, alpha=0.4)
            ax.plot(f, r[f"est_{tag}"], "--", color=c, lw=1.2)
            if f"se_est_{tag}" in r:
                ax.plot(f, r[f"se_est_{tag}"], ":", color=c2, lw=1.2)
        ax.axvline(0.5, color="k", lw=0.5)
        ax.set_xlim(0, 0.75)
        ax.set_ylim(-0.03, 1.05)
        ax.set_title(f"{r['image']}  rms {max(r['rms_to_nyquist_H'], r['rms_to_nyquist_V']):.3f}", fontsize=8)
        ax.tick_params(labelsize=7)
    fig.suptitle("MTF from the registration reader's PSF (dashed) and slanted edges (dotted, dark) against the truth "
                 "at the PSF patch (thick); blue: across horizontal lines, orange: across vertical lines; x: cycles/px, "
                 "Nyquist at 0.5", fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=90)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--images", default="images")
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--workers", type=int, default=10)
    a = ap.parse_args()
    files = sorted(p for p in (HERE / a.images).iterdir() if p.suffix in (".png", ".jpg") and
                   p.with_suffix(".json").exists())[: a.limit]
    name = "realistic" if a.images == "images" else ("microscopy" if a.images == "images_micro" else a.images)
    res_dir = HERE / "results"
    res_dir.mkdir(exist_ok=True)
    (HERE / "runs" / a.images).mkdir(parents=True, exist_ok=True)
    jl = HERE / "runs" / a.images / "mtf.jsonl"            # every curve (not in git)
    done = {json.loads(l)["image"]: json.loads(l) for l in jl.open()} if jl.exists() else {}
    todo = [p for p in files if p.name not in done]
    print(f"{len(files)} images, {len(todo)} to run")
    with ProcessPoolExecutor(a.workers, initializer=_init) as ex:
        for r in ex.map(job, todo):
            done[r["image"]] = r
            with jl.open("a") as fh:
                fh.write(json.dumps(r) + "\n")
    rs = [done[p.name] for p in files if p.name in done]
    with open(res_dir / f"mtf_{name}.csv", "w", newline="") as fh:
        wr = csv.writer(fh)
        wr.writerow(["image", "direction", "around_element", "rms_error_to_nyquist", "max_error_to_nyquist",
                     "mtf50_estimated_cyc_per_px", "mtf50_true_cyc_per_px", "error", "slanted_edge_rms_error",
                     "slanted_edge_mtf50_estimated", "slanted_edge_mtf50_true", "slanted_edge_why_not"])
        for r in rs:
            rd = lambda x: None if x is None else round(x, 4)
            for t in "HV":
                se_cols = [r.get(f"se_rms_to_nyquist_{t}"), rd(r.get(f"se_mtf50_est_{t}")),
                           rd(r.get(f"se_mtf50_true_{t}")), r.get(f"se_why_not_{t}") or ""]
                if "error" in r:
                    wr.writerow([r["image"], t, "", "", "", "", "", r["error"]] + se_cols)
                    continue
                wr.writerow([r["image"], t, r["around"], r[f"rms_to_nyquist_{t}"], r[f"max_to_nyquist_{t}"],
                             rd(r[f"mtf50_est_{t}"]), rd(r[f"mtf50_true_{t}"]), ""] + se_cols)
    plot(rs, res_dir / f"mtf_{name}.png")
    s = summary(rs, name)
    (res_dir / f"mtf_{name}_summary.txt").write_text(s + "\n")
    print(s)


if __name__ == "__main__":
    main()
