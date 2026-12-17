"""
Score the registration reader's aberration fit (USAF_registration_method/usaf_aberrations.py) against the
Seidel coefficients make_microscopy.py drew each image with.

Each image runs through read_usaf(..., aberrations=True) with the image's own wavelengths, and either with the
Airy radius given (as when the objective's NA is known: --given-airy) or fitted. The even terms (defocus,
spherical, astigmatism, field curvature) are found up to one common sign (a single in-focus image can't tell
W from -W(-rho)), so they are compared with the sign that fits the truth best; coma's sign is compared as is.
The RMS wavefront (piston and tilt removed) at the measured field points, which doesn't depend on that sign,
is compared too.

Images whose optics have an off-axis stop (vignetting: a pupil clipped more towards the edge of the field) are
reported apart: the model has no vignetting (fitting a stop of its own made coma worse: a clipped pupil and
coma both make the PSF lopsided, and they trade off).

Writes results/aberrations_<mode>.csv and .png (estimated against true, per term) and _summary.txt.
Resumes from runs/images_micro/aberrations_<mode>.jsonl.

Usage:
    python eval_aberrations.py --given-airy --limit 60 --workers 8
    python eval_aberrations.py --limit 60 --workers 8
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
TERMS = ("W020_defocus", "W040_spherical", "W131_coma", "W222_astigmatism", "W220_field_curvature")
EVEN = [0, 1, 3, 4]
_tpl = None
_given = False


def _init(given):
    global _tpl, _given
    warnings.filterwarnings("ignore")
    np.seterr(all="ignore")
    for p in (ROOT / "USAF_registration_method", HERE, ROOT / "USAF_matched_filter_reader"):
        sys.path.insert(0, str(p))
    import usaf_registration_reader as R
    _tpl = R.Template()
    _given = given


def job(path: Path) -> dict:
    import usaf_registration_reader as R
    import usaf_aberrations as A
    o = json.loads(path.with_suffix(".json").read_text())["params"]["optics"]
    try:
        r = R.read_usaf(path, _tpl, 0.2, None, out_dir=None, plots=False, verbose=False, scanline_csv=False,
                        aberrations=True, wavelengths_um=o["wavelengths_um"],
                        airy_radius_px=o["airy_radius_px"] if _given else None)
    except Exception as e:
        return {"image": path.name, "error": repr(e)[:200]}
    ab = r.get("aberrations")
    if not ab:
        return {"image": path.name, "error": "no aberration fit"}
    est = np.array([ab["coefficients_waves"][t] for t in TERMS])
    tru = np.array([o[t] for t in TERMS])
    alt = est.copy()
    alt[EVEN] *= -1
    if np.sum((alt - tru) ** 2) < np.sum((est - tru) ** 2):
        est = alt
    hs = [fp["h"] for fp in ab["field_points"]]
    return {"image": path.name, "est": est.round(4).tolist(), "true": tru.round(4).tolist(),
            "airy_est": ab["airy_radius_px"], "airy_true": round(o["airy_radius_px"], 4),
            "stop": bool(o["stop_radius"]), "field_covered_h": ab["field_covered_h"],
            "rms_est": [round(A.rms_wavefront(est, h), 4) for h in hs],
            "rms_true": [round(A.rms_wavefront(tru, h), 4) for h in hs], "seconds": r["seconds"]}


def summary(rs, mode):
    ok = [r for r in rs if "error" not in r]
    lines = [f"aberrations, microscopy set, Airy radius {mode}: {len(rs)} images, {len(ok)} fitted"]
    for lab, sub in (("no vignetting stop", [r for r in ok if not r["stop"]]),
                     ("with a vignetting stop (not modelled)", [r for r in ok if r["stop"]]), ("all", ok)):
        if not sub:
            continue
        E = np.array([r["est"] for r in sub])
        T = np.array([r["true"] for r in sub])
        lines.append(f"  {lab} ({len(sub)} images): error in waves, median / 90th percentile; correlation")
        for i, t in enumerate(TERMS):
            e = np.abs(E[:, i] - T[:, i])
            lines.append(f"    {t:22s} {np.median(e):.3f} / {np.percentile(e, 90):.3f};  r = "
                         f"{np.corrcoef(E[:, i], T[:, i])[0, 1]:.2f}  (true values spread {np.std(T[:, i]):.2f})")
        re = np.array([x for r in sub for x in r["rms_est"]])
        rt = np.array([x for r in sub for x in r["rms_true"]])
        lines.append(f"    RMS wavefront at the field points: median error {np.median(np.abs(re - rt)):.3f} waves "
                     f"({100 * np.median(np.abs(re - rt) / np.maximum(rt, 0.03)):.0f} %), r = {np.corrcoef(re, rt)[0, 1]:.2f}")
        if mode == "fitted":
            ae = np.array([r["airy_est"] / r["airy_true"] - 1 for r in sub])
            lines.append(f"    Airy radius: median error {100 * np.median(np.abs(ae)):.0f} %, more than 30 % off on "
                         f"{100 * np.mean(np.abs(ae) > 0.3):.0f} % of images")
    lines.append(f"  seconds per image: median {np.median([r['seconds'] for r in ok]):.0f}")
    return "\n".join(lines)


def plot(rs, path, mode):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    ok = [r for r in rs if "error" not in r]
    fig, axs = plt.subplots(1, 6, figsize=(22, 4))
    for i, t in enumerate(TERMS):
        ax = axs[i]
        for stop, mk, lab in ((False, "o", "no stop"), (True, "x", "vignetting stop")):
            sub = [r for r in ok if r["stop"] == stop]
            ax.plot([r["true"][i] for r in sub], [r["est"][i] for r in sub], mk, ms=4, alpha=0.7, label=lab)
        lim = max(1.0, max(abs(v) for r in ok for v in (r["true"][i], r["est"][i])))
        ax.plot([-lim, lim], [-lim, lim], "k-", lw=0.6)
        ax.set_xlim(-lim, lim); ax.set_ylim(-lim, lim)
        ax.set_title(t, fontsize=10); ax.set_xlabel("true (waves)")
        ax.grid(alpha=0.3)
    axs[0].set_ylabel("estimated (waves)")
    axs[0].legend(fontsize=8)
    ax = axs[5]
    for stop, mk in ((False, "o"), (True, "x")):
        sub = [r for r in ok if r["stop"] == stop]
        ax.plot([x for r in sub for x in r["rms_true"]], [x for r in sub for x in r["rms_est"]], mk, ms=3, alpha=0.6)
    lim = max(x for r in ok for x in r["rms_true"] + r["rms_est"])
    ax.plot([0, lim], [0, lim], "k-", lw=0.6)
    ax.set_title("RMS wavefront at each field point", fontsize=10); ax.set_xlabel("true (waves)")
    ax.grid(alpha=0.3)
    fig.suptitle(f"Seidel aberrations from one USAF image, against the truth (microscopy set; Airy radius {mode})")
    fig.tight_layout()
    fig.savefig(path, dpi=90)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--images", default="images_micro")
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--given-airy", action="store_true", help="give the true Airy radius (as from a known NA)")
    a = ap.parse_args()
    mode = "given" if a.given_airy else "fitted"
    files = sorted(p for p in (HERE / a.images).iterdir() if p.suffix == ".png" and
                   p.with_suffix(".json").exists())[: a.limit]
    res_dir = HERE / "results"
    res_dir.mkdir(exist_ok=True)
    (HERE / "runs" / a.images).mkdir(parents=True, exist_ok=True)
    jl = HERE / "runs" / a.images / f"aberrations_{mode}.jsonl"
    done = {json.loads(l)["image"]: json.loads(l) for l in jl.open()} if jl.exists() else {}
    todo = [p for p in files if p.name not in done]
    print(f"{len(files)} images, {len(todo)} to run")
    with ProcessPoolExecutor(a.workers, initializer=_init, initargs=(a.given_airy,)) as ex:
        for r in ex.map(job, todo):
            done[r["image"]] = r
            with jl.open("a") as fh:
                fh.write(json.dumps(r) + "\n")
    rs = [done[p.name] for p in files if p.name in done]
    with open(res_dir / f"aberrations_{mode}.csv", "w", newline="") as fh:
        wr = csv.writer(fh)
        wr.writerow(["image", "vignetting_stop", "airy_true_px", "airy_est_px", "field_covered_h"]
                    + [f"{t}_true" for t in TERMS] + [f"{t}_est" for t in TERMS] + ["error"])
        for r in rs:
            if "error" in r:
                wr.writerow([r["image"]] + [""] * (4 + 2 * len(TERMS)) + [r["error"]])
                continue
            wr.writerow([r["image"], r["stop"], r["airy_true"], r["airy_est"], r["field_covered_h"]]
                        + r["true"] + r["est"] + [""])
    plot(rs, res_dir / f"aberrations_{mode}.png", mode)
    s = summary(rs, mode)
    (res_dir / f"aberrations_{mode}_summary.txt").write_text(s + "\n")
    print(s)


if __name__ == "__main__":
    main()
