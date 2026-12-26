"""
Test the star's aberrations (star_aberrations.py) on simulated star images whose wavefront is known.

Three sets, from three generators with different optics: images_micro (Seidel terms that grow with the field), images_scope
(those plus focus tilt and axial color) and images_lab (terms of the lens alone too, trefoil, higher orders, condenser
light, color cameras). For each image the wavefront at the star is fitted, once with the diffraction limit given (as from
--na and --pixel-size) and once without, and compared with the true one term by term. The even terms' common sign, which an
image can't tell, is taken as it fits best.

    python eval_aberrations.py --n 30 --workers 8         # writes results/aberrations.csv, .md and .png
"""
from __future__ import annotations

import argparse
import csv
import json
import math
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
sys.path.insert(0, str(HERE.parent))
SETS = {"images_micro": "field aberrations", "images_scope": "microscope, focus tilt, axial color", "images_lab": "lab images"}


def truth(p):
    """(Zernike RMS terms at the star, waves; Airy radius in px at 0.55 µm; wavelengths to give; vignetted at the star)."""
    import star_aberrations as SA
    W = np.zeros(SA.NW)
    if p["kind"] == "microscopy":
        q = p["psf"]
        W[:5] = [q[t] for t in SA.TERMS]
        return SA.zernike(SA.local_matrix([q["field"]])[0] @ W), q["airy_radius_px"], q["wavelengths_um"], bool(q["stop_radius"])
    lam, w = np.array(p["wavelengths_um"]), np.array(p["spectrum_weights"])
    m = float(np.average(lam, weights=w))
    s = math.sqrt(1.5 * np.average((lam - m) ** 2, weights=w))
    wl = [m - s, m, m + s] if s > 0.02 else [m]                                    # as a user would give the light
    ab = p["aberrations"]
    r = p["field_stop_radius_px"] if p["kind"] == "scope" else p["field_radius_px"]
    h = [(p["center_px"][i] - p["optical_axis_px"][i]) / r for i in (0, 1)]
    if p["kind"] == "scope":
        W[:5], W[5:7] = [ab[t] for t in SA.TERMS], ab["tilt"]
        W[0] += ab["axial_color"] * (m - 0.55) / 0.1
        return (SA.zernike(SA.local_matrix([h])[0] @ W), p["airy_radius_px"] * 0.55 / m, wl,
                ab["vignette_from"] is not None and math.hypot(*h) > ab["vignette_from"])
    import generate_lab as GL
    P = GL.Pupil(p, h)                                                          # (its odd terms have the opposite sign)
    z = [P.focus + P.color * (m - 0.55) / 0.1, P.sph, -P.cx, -P.cy, P.a0, P.a45, -P.ho[0], -P.ho[1], P.ho[2], P.ho[3], P.ho[4], -P.ho[5], 0.0]
    return np.array(z), p["airy_radius_px"] * 0.55 / m, wl, P.clip > 0.1


def job(path):
    import star_aberrations as SA
    import star_reader as SR
    warnings.filterwarnings("ignore")
    np.seterr(all="ignore")
    rec = json.loads(path.read_text())
    p = rec["params"]
    out = {"set": path.parent.name, "image": path.stem, "light": p.get("light")}
    light = "incoherent" if p.get("fluorescence") or p.get("light") == "fluorescence" else "auto"
    try:
        z, airy, wl, vig = truth(p)
        img, g, res = SR.read(next(q for q in (path.with_suffix(e) for e in (".png", ".tif", ".jpg")) if q.exists()), light=light)
        out.update(true=[float(v) for v in z], true_rms=float(np.linalg.norm(z)), vignetted=bool(vig), confidence=res["confidence"], true_airy_px=airy)
        for k, a in (("given", airy), ("free", None)):
            t = time.time()
            r = SA.measure_aberrations(img, g, res, airy_px=a, wavelengths_um=wl, light=light)
            w = r["wavefront_at_star"]
            e = np.array(list(w["zernike_rms_waves"].values()))
            e = min((e, e * SA.FLIP), key=lambda q: float(np.sum((q - z) ** 2)))
            out[k] = {"est": [float(v) for v in e], "unc": list(w["uncertainty_rms_waves"].values()), "error": float(np.linalg.norm(e - z)),
                      "rms": float(np.linalg.norm(e)), "airy_px": r["airy_radius_px"], "misfit": r["misfit"], "seconds": time.time() - t}
    except Exception as e:
        out["failed"] = repr(e)[:200]
    return out


def table(rs) -> str:
    L = ["| Images | Diffraction limit | n | Wavefront error, median (waves RMS) | 90th percentile | True RMS, median | Error of the RMS, median | "
         "Error within the stated ± (2σ) |", "|---|---|---|---|---|---|---|---|"]
    for s, name in SETS.items():
        for k in ("given", "free"):
            q = [r for r in rs if r["set"] == s and k in r]
            if not q:
                continue
            e = np.array([r[k]["error"] for r in q])
            d = np.array([abs(r[k]["rms"] - r["true_rms"]) for r in q])
            c = np.mean([[abs(a - b) <= 2 * u for a, b, u in zip(r[k]["est"], r["true"], r[k]["unc"])] for r in q])
            L.append(f"| {name} | {'given' if k == 'given' else 'fitted'} | {len(q)} | {np.median(e):.3f} | {np.percentile(e, 90):.3f} | "
                     f"{np.median([r['true_rms'] for r in q]):.3f} | {np.median(d):.3f} | {100 * c:.0f} % |")
    a = [abs(r["free"]["airy_px"] / r["true_airy_px"] - 1) for r in rs if "free" in r]
    L += ["", f"Airy radius, where it is fitted: median error {100 * np.median(a):.0f} %, 90th percentile {100 * np.percentile(a, 90):.0f} %. "
          f"Seconds per fit: median {np.median([r['given']['seconds'] for r in rs if 'given' in r]):.0f}."]
    v = [r for r in rs if "given" in r]
    for lab, q in (("not vignetted at the star", [r for r in v if not r["vignetted"]]), ("vignetted there", [r for r in v if r["vignetted"]])):
        if q:
            L.append(f"With the limit given, {lab} ({len(q)}): median {np.median([r['given']['error'] for r in q]):.3f}, "
                     f"90th percentile {np.percentile([r['given']['error'] for r in q], 90):.3f}.")
    bad = [r for r in rs if "failed" in r]
    if bad:
        L.append(f"No wavefront for {len(bad)}: " + "; ".join(f"{r['image']} ({r['failed']})" for r in bad[:8]))
    return "\n".join(L)


def plot(rs, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    C = ("#257de0", "#f47230", "#00b894")
    from star_aberrations import LOCAL
    fig, ax = plt.subplots(2, 4, figsize=(15, 7.4), layout="constrained")
    for i, a in enumerate(ax.flat):
        lim = 0.02
        for c, s in zip(C, SETS):
            q = [r for r in rs if r["set"] == s and "given" in r]
            x, y = [r["true"][i] for r in q], [r["given"]["est"][i] for r in q]
            a.plot(x, y, "o", ms=5, color=c, mec="w", mew=0.6, label=SETS[s])
            lim = max([lim, *np.abs(x), *np.abs(y)])
        a.plot([-lim, lim], [-lim, lim], color="#666666", lw=0.8, zorder=0)
        a.set_title(LOCAL[i], fontsize=10, color="#191919")
        a.grid(alpha=0.2)
        a.spines[["top", "right"]].set_visible(False)
    ax[0, 0].legend(fontsize=8)
    fig.supxlabel("true, waves RMS at the star", color="#666666", fontsize=10)
    fig.supylabel("fitted", color="#666666", fontsize=10)
    fig.savefig(path, dpi=100)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=30, help="images of each set, evenly spread over it")
    ap.add_argument("--sets", nargs="+", default=list(SETS))
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--out", type=Path, default=HERE / "results")
    a = ap.parse_args()
    fs = []
    for s in a.sets:
        q = sorted((HERE / s).glob("*.json"))
        fs += [q[i] for i in np.unique(np.linspace(0, len(q) - 1, min(a.n, len(q))).round().astype(int))]
    rs = []
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(job, fs):
            rs.append(r)
            print(r["set"], r["image"], r.get("failed") or f"error {r['given']['error']:.3f} given, {r['free']['error']:.3f} free, true {r['true_rms']:.3f}",
                  flush=True)
    a.out.mkdir(exist_ok=True)
    from star_aberrations import LOCAL as TERM
    with open(a.out / "aberrations.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["set", "image", "limit", "error", "rms", "true_rms", "airy_px", "true_airy_px", "misfit", "vignetted", "confidence",
                    *[f"{t}" for t in TERM], *[f"true {t}" for t in TERM], "failed"])
        for r in rs:
            for k in ("given", "free"):
                if k in r:
                    q = r[k]
                    w.writerow([r["set"], r["image"], k, *[round(v, 4) for v in (q["error"], q["rms"], r["true_rms"], q["airy_px"], r["true_airy_px"],
                                q["misfit"])], r["vignetted"], r["confidence"], *[round(v, 4) for v in q["est"]], *[round(v, 4) for v in r["true"]], ""])
            if "failed" in r:
                w.writerow([r["set"], r["image"]] + [""] * (9 + 2 * len(TERM)) + [r["failed"]])
    s = table(rs)
    (a.out / "aberrations.md").write_text(s + "\n")
    print(s)
    plot(rs, a.out / "aberrations.png")


if __name__ == "__main__":
    main()
