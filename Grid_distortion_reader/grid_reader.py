"""
Reads a grid distortion test target: dots, crossing lines or a checkerboard, dark or bright, at any angle.

    python3 grid_reader.py image.png                                     distortion (needs nothing else)
    python3 grid_reader.py image.png --pitch 50                          and the pixel size (pitch in um)
    python3 grid_reader.py image.png --magnification 10 --camera-pixel 3.45
                                                                         the pitch is worked out, then the pixel size
    python3 grid_reader.py folder/ --out results                         every image in a folder

For a checkerboard, the pitch is the side of one square. Images are only read, never changed.

How it works: grid_nodes.py finds and places the nodes, grid_model.py turns them into distortion.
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
from scipy.ndimage import gaussian_filter

import grid_model as gm
import grid_nodes as gn

#: pitches (um) that distortion targets are sold with, to recognize the one in view from a nominal magnification
PITCHES = [2, 5, 10, 20, 25, 40, 50, 62.5, 80, 100, 125, 200, 250, 400, 500, 1000, 2000, 2500, 5000]
IMAGES = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"}


class NoGrid(ValueError):
    """There is no readable grid in the image."""


def _corners(shape):
    H, W = shape
    return np.array([[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]], float)


def _tv(m, shape):
    """How much straight lines bend: along the image's edges, (height at the corners - height at the middle) / height at
    the middle, in percent (the SMIA "TV distortion"); vertical and horizontal."""
    H, W = shape
    c = _corners(shape)
    u = m.undistort(c)
    mid = m.center_px()

    def image(p):
        v = p - mid
        return mid + v * (1 + m.D(np.hypot(v[:, 0], v[:, 1]) / m.R))[:, None]
    out = []
    for ax in (1, 0):
        half = np.abs(c[:, ax] - mid[ax])
        q = u.copy()
        q[:, 1 - ax] = mid[1 - ax]
        out.append(100 * (half.sum() / np.abs(image(q)[:, ax] - mid[ax]).sum() - 1))
    return out


def _geometry(m, kind, shape):
    """Rotation, unequal scales, skew, and the change of scale across the image from a tilt."""
    J = m.jacobian_center()
    if kind == "checkerboard":                     # from the diagonal cell to the sides of the squares
        J = J @ np.array([[0.5, -0.5], [0.5, 0.5]])
    a, b = J.T
    pitch = math.sqrt(abs(np.linalg.det(J)))
    rot = (math.degrees(math.atan2(a[1], a[0])) + 45) % 90 - 45
    # which of the two runs more along the image's rows
    h, v = (a, b) if abs(a[0]) >= abs(b[0]) else (b, a)
    ang = math.degrees(math.acos(np.clip(a @ b / np.linalg.norm(a) / np.linalg.norm(b), -1, 1)))
    # scale at the image's edge against its center, along the steepest direction
    g = np.linalg.solve(m.H, np.append(m.c, 1.0))
    g = g[:2] / g[2]
    dw = np.linalg.inv((J if kind != "checkerboard" else m.jacobian_center()).T) @ (m.H[2, :2] / (m.H[2, :2] @ g + 1)) / m.span
    slope = 1.5 * np.linalg.norm(dw)               # relative change of sqrt(det) per px
    return {"pitch_px": pitch, "rotation_deg": rot, "aspect_ratio": float(np.linalg.norm(h) / np.linalg.norm(v)),
            "skew_deg": 90 - ang, "tilt_scale_change_percent": 100 * slope * 2 * m.R}


def read_grid(image, pitch_um=None, magnification=None, camera_pixel_um=None, pattern=None):
    """Reads one image (a path, or a 2-D array). Returns (result, details); raises NoGrid when there is no grid."""
    t0 = time.time()
    img = gn.load_gray(image) if not isinstance(image, np.ndarray) else np.asarray(image, float)
    if img.ndim != 2 or min(img.shape) < 60:
        raise NoGrid("the image is too small")
    log = []
    r = gn.find_nodes(img, log)
    if r is None:
        raise NoGrid(log[-1] if log else "no repeating square pattern")
    clean = gn.remove_hot_pixels(img)
    r, f = gm.measure(r, clean)
    if f is None:
        raise NoGrid(f"only {len(r['xy'])} nodes of a grid")
    m, keep = f["model"], f["keep"]
    n = int(keep.sum())
    corr = float(np.median(r["corr"][keep]))
    kind = r["kind"]
    notes = []
    # is it really a grid?
    ij = r["ij"][keep]
    fill = len(r["have"]) / float(np.prod(np.ptp(np.array(list(r["have"])), 0) + 1))
    problems = []
    if n < 9:
        problems.append(f"only {n} nodes")
    if n < 0.45 * int(gm.usable(r).sum()):           # (line crossings with an arm missing are left out on purpose)
        problems.append("most nodes are off any regular grid")
    if f["rms_px"] > 0.03 * r["pitch"]:
        problems.append(f"the nodes scatter by {100 * f['rms_px'] / r['pitch']:.0f} % of the pitch")
    if corr < 0.7:
        problems.append("the nodes do not look alike")
    if min(np.ptp(ij, 0)) < 2:
        problems.append("fewer than three rows or columns")
    g = _geometry(m, kind, img.shape)
    if abs(math.log(max(g["aspect_ratio"], 1e-3))) > 0.1 or abs(g["skew_deg"]) > 5:
        problems.append("the cells are not square")
    # a few bars or edges in rows can pass for a small grid, but not for one seen squarely and evenly spaced
    if g["tilt_scale_change_percent"] > (40 if n >= 40 else 5) or float(np.abs(m.D(np.linspace(0, 1, 50))).max()) > 0.6:
        problems.append("the spacing changes too much across the image")
    if n < 40 and f["rms_px"] > max(0.008 * r["pitch"], 0.1):
        problems.append(f"few nodes, and they scatter by {f['rms_px']:.1f} px")
    if problems:
        raise NoGrid("no regular grid: " + ", ".join(problems))
    if pattern:
        if pattern not in ("dots", "lines", "checkerboard"):
            raise ValueError("pattern: dots, lines or checkerboard")
        if kind != pattern and "checkerboard" in (kind, pattern):
            notes.append(f"The pattern looked like {kind}; read as {pattern}, as given.")
        kind = pattern
    geo = _geometry(m, kind, img.shape)

    # distortion where there are nodes, and at the corners
    xy = r["xy"][keep]
    Dn = m.distortion_at(xy)
    k = int(np.argmax(np.abs(Dn)))
    c = _corners(img.shape)
    Dc = m.distortion_at(c)
    kc = int(np.argmax(np.abs(Dc)))
    rad = np.hypot(*(xy - m.center_px()).T)
    reach = float(np.sort(rad)[max(0, n - 3)] / np.hypot(*(c - m.center_px()).T).max())
    left = gm.leftover(f, r["ij"], r["xy"])
    # uncertainty: noise, the choice of model, what no radial model explains, and the lens's blur: coma that grows toward the
    # edge pushes every node outward a little, which looks exactly like distortion
    more = gm.fit(r["ij"], r["xy"], r["se"], img.shape, terms=min(3, f["terms"] + 1), use=keep)["model"] if f["terms"] < 3 else \
        gm.fit(r["ij"], r["xy"], r["se"], img.shape, terms=2, use=keep)["model"]

    blur = _edge_blur(img, xy, r["pitch"])

    def spread(p, value):
        sd = gm.spread(f, lambda q: q.distortion_at(p))
        other = more.distortion_at(p) - value
        smooth = left["rms_px"] / max(float(np.median(rad)), 1.0)
        return {"sd": 100 * float(sd.max()), "model": 100 * float(np.abs(other).max()), "left": 100 * smooth, "blur": 100 * blur / (math.hypot(*img.shape) / 2)}
    un, uc = spread(xy[k:k + 1], Dn[k:k + 1]), spread(c[kc:kc + 1], Dc[kc:kc + 1])
    u95 = lambda u: math.sqrt((U_NOISE * u["sd"]) ** 2 + (U_MODEL * u["model"]) ** 2 + (U_LEFT * u["left"]) ** 2 + (U_BLUR * u["blur"]) ** 2 + U_FLOOR ** 2)
    center_sd = gm.spread(f, lambda q: q.center_px())
    tv = _tv(m, img.shape)

    out = {
        "pattern": kind, "polarity": r["polarity"], "nodes_used": n, "nodes_found": len(r["have"]),
        "pitch_px": round(geo["pitch_px"], 4), "rotation_deg": round(geo["rotation_deg"], 4),
        "distortion": {
            "type": "barrel" if Dn[k] < 0 else "pincushion",
            "max_percent": round(100 * float(Dn[k]), 4), "max_uncertainty_percent": round(u95(un), 4),
            "max_at_px": xy[k].round(1).tolist(),
            "corner_percent": round(100 * float(Dc[kc]), 4), "corner_uncertainty_percent": round(u95(uc), 4),
            "corner_extrapolated": reach < 0.93, "field_covered": round(min(reach, 1.0), 3),
            "tv_vertical_percent": round(tv[0], 4), "tv_horizontal_percent": round(tv[1], 4),
            "center_px": m.center_px().round(2).tolist(), "center_uncertainty_px": (2 * center_sd).round(2).tolist(),
            "coefficients": {f"k{i + 1}": round(float(v), 8) for i, v in enumerate(m.k)}, "radius_unit_px": round(m.R, 3),
        },
        "geometry": {"aspect_ratio": round(geo["aspect_ratio"], 6), "skew_deg": round(geo["skew_deg"], 4),
                     "tilt_scale_change_percent": round(geo["tilt_scale_change_percent"], 4)},
        "opencv": {"camera_matrix": [[round(m.R, 4), 0, round(float(m.center_px()[0]), 3)], [0, round(m.R, 4), round(float(m.center_px()[1]), 3)], [0, 0, 1]],
                   "dist_coeffs": [round(float(v), 8) for v in np.append(m.k, np.zeros(3))[[0, 1]]] + [0.0, 0.0, round(float(np.append(m.k, np.zeros(3))[2]), 8)]},
        "check": {"node_scatter_px": round(f["rms_px"], 4), "beyond_radial_px": round(left["rms_px"], 4),
                  "beyond_radial_max_px": round(left["max_px"], 4), "median_correlation": round(corr, 4), "filled": round(fill, 3)},
        "_u": {"near": un, "corner": uc},
    }
    if abs(out["distortion"]["max_percent"]) <= out["distortion"]["max_uncertainty_percent"]:
        out["distortion"]["type"] = "none measurable"

    # pixel size
    if pitch_um is None and magnification and camera_pixel_um:
        rough = geo["pitch_px"] * camera_pixel_um / magnification
        near = [p for p in PITCHES if abs(math.log(rough / p)) < 0.08]
        if len(near) == 1 and kind != "unresolved":
            pitch_um = near[0]
            notes.append(f"Pitch taken as {pitch_um:g} um: the nominal magnification gives {rough:.4g} um. Give --pitch if the target differs.")
        else:
            notes.append(f"The nominal magnification gives a pitch of {rough:.4g} um, not one of the usual ones; give --pitch for the pixel size.")
    if pitch_um and kind == "unresolved":
        notes.append("Dots, lines and a checkerboard look the same at this blur, so the pitch is ambiguous (by 1.41); give --pattern for the pixel size.")
    elif pitch_um:
        px = pitch_um / geo["pitch_px"]
        rel = float(gm.spread(f, lambda q: math.log(math.sqrt(abs(np.linalg.det(q.jacobian_center())))))[0])
        out["pitch_um"] = pitch_um
        out["pixel_size_um"] = float(f"{px:.6g}")
        out["pixel_size_uncertainty_um"] = float(f"{px * math.sqrt((3 * rel) ** 2 + (0.02 / geo['pitch_px']) ** 2):.2g}")
        if camera_pixel_um:
            out["magnification"] = float(f"{camera_pixel_um / px:.6g}")
        out["field_of_view_um"] = [round(img.shape[1] * px, 3), round(img.shape[0] * px, 3)]

    # how far to trust it
    d = out["distortion"]
    grade, why = "high", []

    def lower(g, text):
        nonlocal grade
        why.append(text)
        grade = "low" if "low" in (g, grade) else g
    if n < 40:
        lower("low" if n < 16 else "medium", f"only {n} nodes")
    if reach < 0.75:
        lower("low" if reach < 0.35 else "medium", f"the grid covers {100 * reach:.0f} % of the way to the corner")
    if left["max_px"] > max(0.15, 0.03 * abs(Dn[k]) * m.R):
        lower("medium", f"{left['max_px']:.2f} px of smooth distortion is not radial")
    if d["max_uncertainty_percent"] > max(0.1, 0.1 * abs(d["max_percent"])):
        lower("medium", f"the maximum is uncertain by {d['max_uncertainty_percent']:.2f} %")
    if kind == "unresolved":
        notes.append("The kind of pattern cannot be told at this blur. The distortion does not depend on it.")
    if r["others"]:
        notes.append("Another grid is in view: " + ", ".join(f"{q['kind']}, {q['cell_px']} px, around {q['center']}" for q in r["others"])
                     + ". The one covering the largest area was read; --pitch is that grid's pitch.")
    if d["corner_extrapolated"]:
        notes.append("There are no nodes near the corners; the value there is the model carried on.")
    out["confidence"], out["reasons"], out["notes"] = grade, why, notes
    out["seconds"] = round(time.time() - t0, 2)
    return out, {"img": img, "nodes": r, "fit": f, "model": m, "left": left}


# how the parts of the uncertainty add up to a 95 % range: set on simulated images, checked on others (README)
U_NOISE, U_MODEL, U_LEFT, U_FLOOR = 4.5, 1.6, 3.0, 0.0015
# ... and this share of the blur (its sigma), set on wave-optics images with coma (../Combined_analysis/make_sets.py), checked on others
U_BLUR = 0.3


def _edge_blur(img, xy, pitch):
    """How soft the pattern's edges are, as the sigma of a Gaussian (px): its contrast over its steepest slope, median over the nodes."""
    s = 0.7                                          # (smoothing against noise, taken off again)
    g = np.hypot(gaussian_filter(img, s, order=(0, 1)), gaussian_filter(img, s, order=(1, 0)))
    h = max(3, int(round(0.55 * pitch)))
    out = []
    for x, y in xy[::max(1, len(xy) // 150)]:
        i, j = int(round(y)), int(round(x))
        w = (slice(max(0, i - h), i + h + 1), slice(max(0, j - h), j + h + 1))
        if img[w].size < 20:
            continue
        lo, hi = np.percentile(img[w], [3, 97])
        steep = float(np.percentile(g[w], 99.5 if g[w].size > 400 else 98))
        if steep > 0:
            out.append((hi - lo) / steep / math.sqrt(2 * math.pi))
    return math.sqrt(max(float(np.median(out)) ** 2 - s ** 2, 0.04)) if out else 0.2


# ---------------------------------------------------------------------------------------------------------------------
# files
# ---------------------------------------------------------------------------------------------------------------------
def save_nodes(path, res, det):
    r, f, m = det["nodes"], det["fit"], det["model"]
    ideal = m.mid + m.R * m.ideal(r["ij"])
    D = m.distortion_at(r["xy"])
    with open(path, "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["column", "row", "x_px", "y_px", "ideal_x_px", "ideal_y_px", "distortion_percent", "residual_x_px", "residual_y_px", "error_px", "used"])
        for i in range(len(D)):
            w.writerow([*r["ij"][i].tolist(), *r["xy"][i].round(4).tolist(), *ideal[i].round(4).tolist(), round(100 * float(D[i]), 5),
                        *f["residual"][i].round(4).tolist(), round(float(r["se"][i]), 4), int(f["keep"][i])])


def save_figure(path, res, det, title=""):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    img, r, f, m = det["img"], det["nodes"], det["fit"], det["model"]
    H, W = img.shape
    ink, soft, blue, red = "#1f2328", "#6e7781", "#2a78d6", "#e34948"
    plt.rcParams.update({"font.size": 9, "text.color": ink, "axes.labelcolor": ink, "axes.edgecolor": "#c9ced4", "xtick.color": soft, "ytick.color": soft})
    fig = plt.figure(figsize=(12, 5.4), facecolor="white")
    gs = fig.add_gridspec(2, 2, width_ratios=[1.35, 1], hspace=0.42, wspace=0.16, left=0.03, right=0.98, top=0.86, bottom=0.1)
    ax = fig.add_subplot(gs[:, 0])
    lo, hi = np.percentile(img, [0.5, 99.5])
    ax.imshow(img, cmap="gray", vmin=lo, vmax=hi + 1e-9)
    k = f["keep"]
    xy = r["xy"][k]
    ideal = m.mid + m.R * m.ideal(r["ij"][k])
    s = np.linspace(0, len(xy) - 1, min(len(xy), 700)).astype(int) if len(xy) > 700 else np.arange(len(xy))
    if len(xy) > 700:                                  # a regular part of them
        ij = r["ij"][k]
        step = int(math.ceil(math.sqrt(len(xy) / 700)))
        s = np.flatnonzero((ij % step == 0).all(1))
    d = xy - ideal
    top = float(np.hypot(*d.T).max())
    gain = 1.0 if top < 1e-6 else 0.045 * math.hypot(W, H) / top
    gain = float(f"{min(gain, 1000):.1g}")
    ax.plot(*xy[s].T, ".", ms=3, color=blue)
    ax.quiver(ideal[s, 0], ideal[s, 1], gain * d[s, 0], gain * d[s, 1], angles="xy", scale_units="xy", scale=1, color=red, width=0.0022)
    if (~k).any():
        ax.plot(*r["xy"][~k].T, "x", ms=4, color="#eda100", mew=1)
    ax.plot(*m.center_px(), "+", ms=12, mew=1.6, color=red)
    ax.set_xlim(-0.5, W - 0.5)
    ax.set_ylim(H - 0.5, -0.5)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title(f"Nodes (blue) and their shift from the ideal grid (red, {gain:g}x)", fontsize=9.5, loc="left", color=ink)

    ax = fig.add_subplot(gs[0, 1])
    c = m.center_px()
    ri, rd = np.hypot(*(ideal - c).T), np.hypot(*(xy - c).T)
    ok = ri > 0.12 * m.R
    ax.plot(100 * ri[ok] / m.R, 100 * (np.einsum("ij,ij->i", xy - c, ideal - c)[ok] / ri[ok] ** 2 - 1), ".", ms=2.5, color="#86b6ef", zorder=3, rasterized=True)
    x = np.linspace(0, max(float(m.ideal_radius(_corners(img.shape)).max()), 0.05), 200)
    ax.plot(100 * x, 100 * m.D(x), "-", lw=2, color=blue)
    ax.axhline(0, color="#c9ced4", lw=0.8, zorder=0)
    ax.set_xlabel("Field height (% of the half diagonal)")
    ax.set_ylabel("Distortion (%)")
    ax.set_title("Distortion across the field: every node, and the model", fontsize=9.5, loc="left")
    ax.spines[["top", "right"]].set_visible(False)

    ax = fig.add_subplot(gs[1, 1])
    e = f["residual"][k]
    ax.plot(100 * rd / m.R, np.hypot(*e.T), ".", ms=2.5, color=blue, rasterized=True)
    ax.set_xlabel("Field height (% of the half diagonal)")
    ax.set_ylabel("Node to model (px)")
    ax.set_ylim(0, None)
    ax.set_title(f"What the model leaves: {f['rms_px']:.3f} px RMS over {int(k.sum())} nodes", fontsize=9.5, loc="left")
    ax.spines[["top", "right"]].set_visible(False)
    q = res["distortion"]
    head = f"{title}   {q['type']}, {q['max_percent']:+.3f} ± {q['max_uncertainty_percent']:.3f} % at the largest"
    if "pixel_size_um" in res:
        head += f"   ·   {res['pixel_size_um']:.5g} um/px"
    fig.suptitle(head + f"   ·   confidence {res['confidence']}", x=0.03, ha="left", fontsize=11.5, fontweight="bold")
    fig.savefig(path, dpi=130)
    plt.close(fig)


def describe(res):
    d, g = res["distortion"], res["geometry"]
    L = [f"  pattern            {res['pattern']} ({res['polarity']}), pitch {res['pitch_px']:.3f} px, turned {res['rotation_deg']:.2f} deg, {res['nodes_used']} nodes",
         f"  distortion         {d['max_percent']:+.4f} % +/- {d['max_uncertainty_percent']:.4f} at the outermost nodes ({d['type']})",
         f"  at the corner      {d['corner_percent']:+.4f} % +/- {d['corner_uncertainty_percent']:.4f}" + (" (extrapolated)" if d["corner_extrapolated"] else ""),
         f"  TV distortion      {d['tv_vertical_percent']:+.4f} % vertical, {d['tv_horizontal_percent']:+.4f} % horizontal",
         f"  center             ({d['center_px'][0]:.1f}, {d['center_px'][1]:.1f}) +/- ({d['center_uncertainty_px'][0]:.1f}, {d['center_uncertainty_px'][1]:.1f}) px",
         f"  geometry           x/y scale {g['aspect_ratio']:.5f}, skew {g['skew_deg']:.3f} deg, scale change by tilt {g['tilt_scale_change_percent']:.3f} %"]
    if "pixel_size_um" in res:
        L.append(f"  pixel size         {res['pixel_size_um']:.6g} um +/- {res['pixel_size_uncertainty_um']:.2g} (pitch {res['pitch_um']:g} um)"
                 + (f", magnification {res['magnification']:.5g}" if "magnification" in res else ""))
    L.append(f"  confidence         {res['confidence']}" + (": " + "; ".join(res["reasons"]) if res["reasons"] else ""))
    return "\n".join(L + [f"  note: {t}" for t in res["notes"]])


def main(argv=None):
    ap = argparse.ArgumentParser(description="Reads distortion (and pixel size) from an image of a grid distortion target.")
    ap.add_argument("images", nargs="+", help="image files or folders")
    ap.add_argument("--pitch", type=float, help="the grid's pitch in um (checkerboard: the side of a square)")
    ap.add_argument("--magnification", type=float, help="nominal magnification, with --camera-pixel: recognizes the pitch")
    ap.add_argument("--camera-pixel", type=float, help="the camera's pixel size in um")
    ap.add_argument("--pattern", choices=["dots", "lines", "checkerboard"], help="only needed when the image is too blurred to tell")
    ap.add_argument("--out", default="grid_results", help="folder for the results (default: grid_results)")
    ap.add_argument("--no-figure", action="store_true")
    a = ap.parse_args(argv)
    warnings.filterwarnings("ignore", category=RuntimeWarning)      # (numpy on a Mac reports divisions that never happen)
    files = []
    for p in map(Path, a.images):
        files += sorted(q for q in p.iterdir() if q.suffix.lower() in IMAGES) if p.is_dir() else [p]
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    bad = 0
    for p in files:
        print(p.name)
        try:
            res, det = read_grid(p, a.pitch, a.magnification, a.camera_pixel, a.pattern)
        except (NoGrid, FileNotFoundError) as e:
            bad += 1
            print(f"  not read: {e}")
            (out / f"{p.stem}_grid.json").write_text(json.dumps({"image": p.name, "error": str(e)}, indent=1))
            continue
        res.pop("_u")
        (out / f"{p.stem}_grid.json").write_text(json.dumps({"image": p.name, **res}, indent=1))
        save_nodes(out / f"{p.stem}_nodes.csv", res, det)
        if not a.no_figure:
            save_figure(out / f"{p.stem}_grid.png", res, det, p.stem)
        print(describe(res))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
