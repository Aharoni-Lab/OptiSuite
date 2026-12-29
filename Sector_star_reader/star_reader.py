"""
Automatic reading of a sector star (Siemens star) image: the MTF in 8 directions, MTF50 and MTF10, and where on
the star they fall. No input but the image is needed.

    python star_reader.py image.png                         # results in star_results/ next to the image
    python star_reader.py *.png --pixel-size 0.65           # µm per pixel at the sample: adds lp/mm
    python star_reader.py image.png --camera-pixel 3.45 --magnification 10
    python star_reader.py image.png --method edge           # another method (see star_mtf.py)
    python star_reader.py image.png --light incoherent      # fluorescence: no correction for a condenser

Outputs per image (<name> = image file name without extension):
    <name>_star.json      everything: MTF curves (mean and per direction), MTF50/MTF10, center, spoke count,
                          tilt, normalization, confidence (high, medium, low) with its reasons, notes
    <name>_star_mtf.csv   frequency (cycles/px, and lp/mm with a pixel size), mean MTF, the 8 directions
    <name>_star_mtf.png   the MTF curves, MTF50 per direction as a polar plot
    <name>_star_overlay.png  the image with the spoke region (blue), the contour where the spokes fall to 50 %
                          modulation in each direction (orange) and the ring of the mean MTF10 (red)

How it works: star_geometry.py finds the star (center from the spoke edges, number of spoke pairs, rotation,
mirror and tilt); star_mtf.py measures the modulation of the spokes' fundamental frequency in 16 angular
windows and every radius, corrects for light from a condenser, and normalizes it to zero frequency. See README.md.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import sys
import time
import warnings
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import star_aberrations as SA  # noqa: E402
import star_geometry as SG  # noqa: E402
import star_mtf as SM  # noqa: E402

DIRS = [f"{d:g}°" for d in np.arange(8) * 22.5]


def lpmm(f_cpx, px_um):
    return None if f_cpx is None or not px_um else 1000.0 * f_cpx / px_um


def read(path: Path, method="fourier", pixel_size=None, cycles=None, light="auto"):
    img = SG.load_gray(path)
    t0 = time.time()
    g = SG.detect(img, cycles=cycles)
    res = SM.analyze(img, method, g=g, pixel_size_um=pixel_size, light=light)
    if "_points" in res:
        res["_points"]["color_camera"] = SG.is_color(path)
    res["image"] = str(path)
    res["seconds"] = round(time.time() - t0, 2)
    res["B"] = g.B.tolist()
    if pixel_size:
        res["pixel_size_um"] = pixel_size
        for k in ("mtf50", "mtf10"):
            res[k + "_lp_per_mm"] = lpmm(res[k], pixel_size)
    return img, g, res


def write(img, g, res, out: Path, stem: str, plots=True, ab=None):
    out.mkdir(parents=True, exist_ok=True)
    if ab is not None:
        res["aberrations"] = {k: v for k, v in ab.items() if not k.startswith("_")}
        if plots:
            SA.draw_aberrations(img, g, res, ab, stem, out / f"{stem}_star_aberrations.png")
    js = {k: v for k, v in res.items() if k != "lp_per_mm" and not k.startswith("_")}
    js["region"] = [[float(a), float(b)] for a, b in res["region"]]
    js["directions_deg"] = (np.arange(8) * 22.5).tolist()
    js["direction_note"] = ("direction = the spokes' wave vector (the line across the spokes), image x axis = 0°, "
                            "counter-clockwise on screen is negative because image y points down")
    (out / f"{stem}_star.json").write_text(json.dumps(js, indent=1, default=float))
    f = np.array(res["freq"])
    px = res.get("pixel_size_um")
    with open(out / f"{stem}_star_mtf.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["cycles_per_px"] + (["lp_per_mm"] if px else []) + ["mtf_mean"] + [f"mtf_{d}" for d in DIRS])
        for i, fi in enumerate(f):
            row = [f"{fi:.4f}"] + ([f"{1000 * fi / px:.2f}"] if px else [])
            row += ["" if res["mtf_mean"][i] is None else f"{res['mtf_mean'][i]:.4f}"]
            row += ["" if c[i] is None else f"{c[i]:.4f}" for c in res["mtf_dir"]]
            w.writerow(row)
    if plots:
        plot_mtf(res, out / f"{stem}_star_mtf.png", stem)
        plot_overlay(img, g, res, out / f"{stem}_star_overlay.png", stem)


def _arr(x):
    return np.array([np.nan if v is None else v for v in x], float)


def plot_mtf(res, path, title):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    f = np.array(res["freq"])
    fig = plt.figure(figsize=(11, 4.4))
    ax = fig.add_subplot(1, 2, 1)
    cmap = plt.get_cmap("tab10")
    for i, c in enumerate(res["mtf_dir"]):
        ax.plot(f, _arr(c), lw=1, color=cmap(i), label=DIRS[i])
    ax.plot(f, _arr(res["mtf_mean"]), "k", lw=2.2, label="mean")
    for lev, key in ((0.5, "mtf50"), (0.1, "mtf10")):
        ax.axhline(lev, color="0.7", lw=0.6, ls=":")
        if res[key]:
            ax.plot([res[key]], [lev], "o", color="crimson", ms=5)
            ax.annotate(f"MTF{int(lev * 100)} {res[key]:.3f}", (res[key], lev), textcoords="offset points",
                        xytext=(6, 6), fontsize=8, color="crimson")
    ax.set_xlim(0, 0.5)
    ax.set_ylim(-0.02, max(1.05, np.nanmax(_arr(res["mtf_mean"])) + 0.05))
    ax.set_xlabel("spatial frequency (cycles / pixel)")
    ax.set_ylabel("MTF")
    ax.grid(alpha=0.25)
    ax.legend(fontsize=7, ncol=3, loc="upper right")
    px = res.get("pixel_size_um")
    if px:
        sec = ax.secondary_xaxis("top", functions=(lambda x: x * 1000 / px, lambda y: y * px / 1000))
        sec.set_xlabel("lp/mm at the sample")
    ax.set_title(title, fontsize=9)
    # MTF50 by direction (both ends of each direction)
    axp = fig.add_subplot(1, 2, 2, projection="polar")
    d = np.radians(np.arange(16) * 22.5)
    v = np.array([np.nan if x is None else x for x in res["mtf50_dir"]] * 2)
    if np.isfinite(v).any():
        axp.plot(np.r_[d, d[0]], np.r_[v, v[0]], "o-", color="navy")
        top = 1.1 * np.nanmax(v)
        axp.set_ylim(0, top)
        axp.set_rticks(np.round(np.linspace(0, top, 5)[1:-1], 3))
        axp.tick_params(axis="y", labelsize=7)
        axp.set_rlabel_position(-67.5)
        axp.set_title("MTF50 by direction (cycles/px)\nround = isotropic; elongated = astigmatism", fontsize=9)
        axp.set_theta_direction(-1)            # image y points down
    else:
        axp.set_title("MTF50 beyond the measured range in every direction", fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


def plot_overlay(img, g, res, path, title):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    H, W = img.shape
    r_hi = max(b for _, b in res["region"])
    pad = 1.15 * r_hi
    x0, x1 = max(0, g.cx - pad), min(W, g.cx + pad)
    y0, y1 = max(0, g.cy - pad), min(H, g.cy + pad)
    fig, ax = plt.subplots(figsize=(6.4, 6.4 * (y1 - y0) / max(1, x1 - x0)))
    lo, hi = np.percentile(img, [0.5, 99.5])
    ax.imshow(img, cmap="gray", vmin=lo, vmax=hi, interpolation="nearest")
    phi = np.linspace(0, 2 * np.pi, 721)
    Bn = g.B / math.sqrt(abs(np.linalg.det(g.B)))
    scale = 1.0 / np.hypot(Bn[0, 0] * np.cos(phi) + Bn[0, 1] * np.sin(phi), Bn[1, 0] * np.cos(phi) + Bn[1, 1] * np.sin(phi))
    for a, b in res["region"]:
        for r in (a, b):
            ax.plot(g.cx + r * scale * np.cos(phi), g.cy + r * scale * np.sin(phi), color="deepskyblue", lw=0.8, alpha=0.8)
    dth = np.abs(g.dtheta(phi))
    # where the spokes fall to 50 % (per direction: the spokes at polar angle φ vary along φ + 90°) and to 10 %
    d50 = np.array([np.nan if v is None else v for v in res["mtf50_dir"]])
    if np.isfinite(d50).sum() >= 6 and res["mtf50"]:
        d50 = np.where(np.isfinite(d50), d50, res["mtf50"])
        b = np.mod(np.degrees(phi) + 90, 180) / 22.5
        f50 = np.interp(b, np.arange(9), np.r_[d50, d50[0]])
        rho = g.cycles * dth / (2 * np.pi * f50)
        ax.plot(g.cx + rho * np.cos(phi), g.cy + rho * np.sin(phi), color="orange", lw=1.4,
                label=f"MTF50 by direction (mean {res['mtf50']:.3f} cycles/px)")
    elif res["mtf50"]:
        rho = g.cycles * dth / (2 * np.pi * res["mtf50"])
        ax.plot(g.cx + rho * np.cos(phi), g.cy + rho * np.sin(phi), color="orange", lw=1.4,
                label=f"MTF50 = {res['mtf50']:.3f} cycles/px")
    if res["mtf10"]:
        rho = g.cycles * dth / (2 * np.pi * res["mtf10"])
        ax.plot(g.cx + rho * np.cos(phi), g.cy + rho * np.sin(phi), color="crimson", lw=1.4,
                label=f"MTF10 = {res['mtf10']:.3f} cycles/px")
    ax.plot([g.cx], [g.cy], "+", color="yellow", ms=10, mew=1.5)
    ax.set_xlim(x0, x1)
    ax.set_ylim(y1, y0)
    ax.set_title(f"{title}: N = {g.cycles} spoke pairs, center ({g.cx:.1f}, {g.cy:.1f}), aspect {g.aspect():.3f}",
                 fontsize=8)
    if res["mtf50"] or res["mtf10"]:
        ax.legend(fontsize=7, loc="lower right")
    ax.axis("off")
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("images", nargs="+", type=Path)
    ap.add_argument("--method", default="fourier", choices=list(SM.METHODS))
    ap.add_argument("--pixel-size", type=float, help="µm per pixel at the sample (camera pixel / magnification)")
    ap.add_argument("--camera-pixel", type=float, help="camera pixel, µm (with --magnification)")
    ap.add_argument("--magnification", type=float)
    ap.add_argument("--cycles", type=int, help="number of spoke pairs, if the automatic count should be overridden")
    ap.add_argument("--light", default="auto", choices=["auto", "incoherent"],
                    help="incoherent: fluorescence, where nothing needs correcting for the condenser (default: told from the image)")
    ap.add_argument("--aberrations", action="store_true",
                    help="fit a wavefront (defocus, spherical, coma, astigmatism, field curvature) to the star (about 10 s)")
    ap.add_argument("--na", type=float, help="the objective's NA: with the pixel size it fixes the diffraction limit (for --aberrations)")
    ap.add_argument("--airy-radius", type=float, help="0.61 λ / NA in camera px at 0.55 µm, if known, instead of --na")
    ap.add_argument("--condenser-na", type=float, help="the condenser's NA as set, if known (needs --na)")
    ap.add_argument("--wavelengths", type=float, nargs="+", default=[0.47, 0.55, 0.63], help="of the light, µm (default: white)")
    ap.add_argument("--out", type=Path, help="output folder (default: star_results/ next to each image)")
    ap.add_argument("--no-plots", action="store_true")
    a = ap.parse_args()
    warnings.filterwarnings("ignore")
    px = a.pixel_size
    if px is None and a.camera_pixel and a.magnification:
        px = a.camera_pixel / a.magnification
    bad = 0
    for path in a.images:
        try:
            img, g, res = read(path, a.method, px, a.cycles, a.light)
        except Exception as e:
            print(f"{path.name}: {e}")
            bad += 1
            continue
        out = a.out or path.parent / "star_results"
        ab = None
        if a.aberrations:
            try:
                ab = SA.measure_aberrations(img, g, res, a.airy_radius, a.na, px, a.wavelengths, a.condenser_na, a.light)
            except RuntimeError as e:
                print(f"{path.name}: no aberrations: {e}")
        write(img, g, res, out, path.stem, plots=not a.no_plots, ab=ab)

        def fmt(k):
            v = res[k]
            if v is None:
                return {"above": "beyond the measured range", "below": "below the coarsest spokes",
                        "gap": "not measured"}.get(res[k + "_flag"], "n/a")
            s = f"{v:.4f} cycles/px"
            return s + (f" = {lpmm(v, px):.1f} lp/mm" if px else "")
        print(f"{path.name}: N = {g.cycles}, center ({g.cx:.1f}, {g.cy:.1f}), aspect {g.aspect():.3f}; "
              f"MTF50 {fmt('mtf50')}, MTF10 {fmt('mtf10')}  [{res['seconds']} s]")
        print(f"    confidence: {res['confidence']}" + "".join(f"\n      - {w}" for w in res["confidence_reasons"]))
        for n in res["notes"]:
            print("   ", n)
        if ab:
            w = ab["wavefront_at_star"]
            print(f"    wavefront at the star: RMS {w['rms_waves']:.3f} waves (Strehl {w['strehl']:.2f}): "
                  + ", ".join(f"{n} {v:+.3f}" for n, v in w["zernike_rms_waves"].items()))
            for n in ab["notes"]:
                print("      -", n)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
