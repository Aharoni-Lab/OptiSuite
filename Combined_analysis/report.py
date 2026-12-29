"""What analyze.py found, as text and as a figure."""
from __future__ import annotations

import math
import textwrap

import numpy as np

import star_aberrations as SA

NAMES = {"star": "sector star", "usaf": "USAF slide", "grid": "grid"}
COLOR = {"star": SA.COLORS[0], "usaf": SA.COLORS[1], "grid": SA.COLORS[2]}      # an image has the same color everywhere
TERMS = [("defocus", "W020_defocus"), ("spherical", "W040_spherical"), ("coma", "W131_coma"), ("astigmatism", "W222_astigmatism"),
         ("field curvature", "W220_field_curvature")]


def terms_of(r):
    """The report's name of each Seidel term, with where it stands in the fit."""
    return [(n, t) for (n, _), t in zip(TERMS, SA.TERMS)]


def describe(r) -> str:
    L = []
    add = L.append
    add("images       " + ", ".join(f"{NAMES[k]} ({v})" for k, v in r["images"].items()))
    if r["pixel_size_um"]:
        s = f"{r['pixel_size_um']:.5g} um"
        if r["pixel_size_uncertainty_um"]:
            s += f" +- {r['pixel_size_uncertainty_um']:.2g}"
        src = r["pixel_size_from"]
        s += "  (" + ", ".join(f"{n} {q['pixel_size_um']:.5g}" + (f", weight {q['weight']:.2f}" if len(src) > 1 else "") for n, q in src.items()) + ")"
        add("pixel size   " + s)
    m = r.get("mtf")
    if m:
        u = "lp/mm" if r["pixel_size_um"] else "cycles/px"
        q = "_lp_per_mm" if r["pixel_size_um"] else "_cycles_per_px"

        def val(e, lv):
            v, d = e[f"mtf{lv}{q}"], e[f"mtf{lv}_uncertainty_percent"]
            return f"{'beyond the camera':>18s}" if v is None else f"{v:9.4g} +- {v * (d or 0) / 100:<5.2g}"
        add(f"MTF          {'':10s}{'50 %':>18s}{'20 %':>18s}{'10 %':>18s}  ({u})")
        for n in ("center", "edges", "corners"):
            add(f"             {n:10s}" + "".join(val(m[n], lv) for lv in (50, 20, 10)) + ("  extrapolated" if n == "corners" and r["measured_out_to"]["corners_extrapolated"] else ""))
        z = m["resolution_limit"]
        v = z["lp_per_mm"] if r["pixel_size_um"] else z["cycles_per_px"]
        add(f"resolution   bars at {100 * z['bars_at_contrast']:.0f} % contrast, center of the field: " + (f"{v:.4g} {u}" if v else "beyond the camera's pixels"))
    a = r.get("aberrations")
    if a:
        w = r["_"]["W"]
        unc, sh, used = a["uncertainty_waves"], r["share_of_information"], r["images_in_the_mtf_and_wavefront"]
        add("aberrations  waves at 0.55 um, focus of the " + NAMES[r["reference_image"]] + (" " * 7 + "known from" if len(used) > 1 else ""))
        for i, (n, t) in enumerate(terms_of(r)):
            s = f"             {n:16s}{w[i]:+7.3f} +- {unc.get(t, 0):<6.3f}"
            if len(used) > 1:
                s += "  " + ", ".join(f"{NAMES[k]} {100 * sh[t][k]:.0f} %" for k in used) + (f", assumed {100 * sh[t]['assumed']:.0f} %" if sh[t]["assumed"] > 0.05 else "")
            add(s)
    d = r["distortion"]
    if d:
        add(f"             {'distortion':16s}{d['max_percent']:+7.3f} % +- {d['max_uncertainty_percent']:.3f} ({d['type']}), corner {d['corner_percent']:+.3f} %"
            + (f", W311 {d['W311_distortion_waves']:+.2f} waves" if d.get("W311_distortion_waves") is not None else ""))
    if a:
        h = [np.linalg.norm(SA.zernike(SA.local_matrix([p])[0] @ r["_"]["W"])) for p in ((0.0, 0.0), (math.sqrt(.5), math.sqrt(.5)))]
        add(f"             RMS wavefront {h[0]:.3f} waves at the center ({a['rms_wavefront_at_center_in_best_focus_waves']:.3f} in best focus), {h[1]:.3f} in a corner")
    for c in r["checks"]:
        add("check        " + c)
    add(f"confidence   {r['confidence']}" + (": " + "; ".join(r["reasons"]) if r["reasons"] else ""))
    for n in r["notes"]:
        L += textwrap.wrap(n, 118, initial_indent="note         ", subsequent_indent=" " * 13)
    return "\n".join(L)


def draw(r, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.gridspec import GridSpec

    import analyze as A
    X = r["_"]
    fit, x, W, px = X["fit"], X["x"], X["W"], X["px"]
    INK, MUTED = SA.INK, SA.MUTED
    plt.rcParams.update({"axes.edgecolor": "#c9c9c9", "xtick.color": MUTED, "ytick.color": MUTED, "font.size": 9})
    imgs = {}
    if X["star"]:
        imgs["star"] = X["star"][0]
    if X["usaf"] and X["usaf"][1] is not None:
        imgs["usaf"] = X["usaf"][1][2]
    if X["grid"]:
        imgs["grid"] = X["grid"][1]["img"]
    if not imgs:
        return
    fig = plt.figure(figsize=(17, 14))
    gs = GridSpec(3, 12, figure=fig, height_ratios=[1.12, 1, 0.92], hspace=0.36, wspace=1.3, left=0.05, right=0.97, top=0.92, bottom=0.05)
    fig.suptitle("One analysis from " + " + ".join(NAMES[k] for k in imgs), fontsize=15, color=INK, x=0.05, ha="left", weight="bold")
    parts = {im.kind: im for im in fit.im} if fit is not None else {}
    n = len(imgs)
    for j, (k, im) in enumerate(imgs.items()):
        ax = fig.add_subplot(gs[0, 4 * j:4 * j + 4] if n == 3 else gs[0, 6 * j:6 * j + 6] if n == 2 else gs[0, 2:10])
        st = max(1, max(im.shape) // 1200)
        lo, hi = np.percentile(im[::4, ::4], (0.5, 99.5))
        ax.imshow(im[::st, ::st], cmap="gray", vmin=lo, vmax=hi, extent=[0, im.shape[1], im.shape[0], 0])
        if k == "star":
            if k in parts:
                D = parts[k].data
                ax.plot(D.xy[:, 0], D.xy[:, 1], ".", ms=2, color=COLOR[k])
            t = f"{X['star'][1].cycles} spoke pairs"
        elif k == "usaf":
            t = f"limit {X['usaf'][0]['result']} read from the bars"
        else:
            g = X["grid"][0]
            t = f"{g['pattern']}, {g['nodes_used']} nodes, distortion {g['distortion']['max_percent']:+.2f} %"
        if k in parts and k != "star":
            for p in parts[k].data:
                x0, y0, x1, y1 = p["m"]["patch_px"]
                ax.add_patch(plt.Rectangle((x0, y0), x1 - x0, y1 - y0, fill=False, ec=COLOR[k], lw=1.4))
        ax.set(xlim=(0, im.shape[1]), ylim=(im.shape[0], 0), xticks=[], yticks=[])
        ax.set_title(f"{NAMES[k]}: {t}" + ("" if k in parts else "\nnot used for the MTF"), fontsize=10.5, color=INK)
    if fit is None:
        fig.savefig(path, dpi=110, facecolor="w")
        plt.close(fig)
        return

    def tidy(ax, title, xl, yl):
        ax.set_title(title, fontsize=10.5, color=INK)
        ax.set_xlabel(xl, color=MUTED)
        ax.set_ylabel(yl, color=MUTED)
        ax.grid(alpha=0.18)
        ax.spines[["top", "right"]].set_visible(False)
    unit = 1000 / px if px else 1.0
    xl = "lp/mm" if px else "cycles per pixel"
    # the result
    ax = fig.add_subplot(gs[1, 0:4])
    ur = unit * X["k"]                                          # (the result is in pixels of the image it is for)
    f = np.array(r["mtf"]["frequency_cycles_per_px"]) * ur
    for name, ls in (("center", "-"), ("edges", "--"), ("corners", ":")):
        m, u = np.array(r["mtf"][name]["mtf"]), np.array(r["mtf"][name]["uncertainty"])
        ax.plot(f, m, ls, lw=2, color=INK, label=name)
        ax.fill_between(f, m - u, m + u, color=INK, alpha=0.09, lw=0)
    if r["measured_out_to"]["corners_extrapolated"]:
        ax.get_lines()[-1].set_label("corners (extrapolated)")
    v = r["mtf"]["resolution_limit"]["cycles_per_px"]
    if v:
        ax.axvline(v * ur, color=MUTED, lw=1)
        ax.text(v * ur, 0.99, f" bars at {100 * r['mtf']['resolution_limit']['bars_at_contrast']:.0f} %: {v * ur:.3g} {xl}", fontsize=8, color=MUTED, va="top")
    ax.set(xlim=(0, f[-1]), ylim=(0, 1.02))
    ax.legend(frameon=False, loc="lower left" if r["mtf"]["center"]["mtf"][-1] > 0.4 else "upper right", bbox_to_anchor=(1, 0.93) if r["mtf"]["center"]["mtf"][-1] <= 0.4 else None)
    tidy(ax, "Result: MTF of the microscope, all images together", xl, "MTF")
    # the check
    ax = fig.add_subplot(gs[1, 4:8])
    for k, q in r["own_mtf_of_each_image"].items():
        h, ff, m, mm = q["_nearest"]
        s = unit * next(i.k for i in fit.im if i.kind == k)
        ax.plot(ff * s, mm, "-", lw=2, color=COLOR[k])
        st = max(1, len(ff) // 22)
        ax.plot(ff[::st] * s, m[::st], "o", ms=5, color=COLOR[k], mec="w", mew=0.8, label=f"{NAMES[k]}: differs by {q['difference_from_the_common_mtf_rms']:.3f} (RMS)")
    ax.set(xlim=(0, f[-1]), ylim=(0, 1.02))
    ax.legend(frameon=False, fontsize=8, loc="upper right")
    tidy(ax, "Check: each image's own MTF (dots) and the common model\nat its place and focus (lines)", xl, "MTF")
    # shares
    ax = fig.add_subplot(gs[1, 9:12])
    T = terms_of(r)
    y = np.arange(len(T))[::-1]
    left = np.zeros(len(T))
    for k in [i.kind for i in fit.im] + ["assumed"]:
        v = np.array([r["share_of_information"][t][k] for _, t in T])
        ax.barh(y, v, left=left, height=0.62, color=COLOR.get(k, "#d4d4d4"), ec="w", lw=2, label=NAMES.get(k, "assumed"))
        left += v
    if r["distortion"]:
        ax.barh([-1], [1], height=0.62, color=COLOR["grid"], ec="w", lw=2)
    else:
        ax.text(0.02, -1, "needs a grid", va="center", color=MUTED, fontsize=9)
    ax.set_yticks([*y, -1], [n for n, _ in T] + ["distortion"])
    ax.set(xlim=(0, 1), xticks=[0, 0.5, 1])
    ax.set_xticklabels(["0", "50 %", "100 %"])
    ax.legend(frameon=False, fontsize=8, ncol=2, loc="upper center", bbox_to_anchor=(0.45, -0.1))
    ax.spines[["top", "right", "left"]].set_visible(False)
    ax.tick_params(axis="y", length=0)
    ax.set_title("Which image the aberrations are known from", fontsize=10.5, color=INK)
    # wavefront
    c = math.sqrt(0.5)
    SA.draw_maps(fig, [gs[2, 0:3], gs[2, 3:6]], W, [("center of the field", (0, 0)), ("corner", (c, c))])
    shape = imgs[r["reference_image"]].shape
    H, Wd = shape
    X_, Y_ = np.meshgrid(np.linspace(0, Wd, 41), np.linspace(0, H, 41))
    h = (np.stack([X_.ravel(), Y_.ravel()], 1) - [Wd / 2, H / 2]) / (math.hypot(H, Wd) / 2)
    ax = fig.add_subplot(gs[2, 6:9])
    R = np.array([np.linalg.norm(SA.zernike(m @ W)) for m in SA.local_matrix(h)]).reshape(X_.shape)
    im = ax.imshow(R, cmap="Blues", vmin=0, extent=[0, Wd, H, 0], interpolation="bilinear")
    if R.max() > 0.0716 > R.min():
        ax.contour(X_, Y_, R, [0.0716], colors=[INK], linewidths=1.3)
    ax.set(xticks=[], yticks=[])
    ax.set_title("RMS wavefront over the field (waves)\nline: 0.072, the diffraction limit (Strehl 0.8)", fontsize=9, color=INK)
    fig.colorbar(im, ax=ax, fraction=0.046)
    ax = fig.add_subplot(gs[2, 9:12])
    if X["grid"]:
        det = X["grid"][1]
        g = det["model"]
        gh, gw = det["img"].shape
        xy = np.stack(np.meshgrid(np.linspace(0, gw, 41), np.linspace(0, gh, 41)), -1)
        d = 100 * np.asarray(g.distortion_at(xy))
        v = max(0.02, float(np.abs(d).max()))
        im = ax.imshow(d, cmap="RdBu_r", vmin=-v, vmax=v, extent=[0, gw, gh, 0], interpolation="bilinear")
        ax.set(xticks=[], yticks=[])
        ax.set_title(f"distortion over the field (%)\n{r['distortion']['type']}, {r['distortion']['max_percent']:+.3f} ± {r['distortion']['max_uncertainty_percent']:.3f} %", fontsize=9, color=INK)
        fig.colorbar(im, ax=ax, fraction=0.046)
    else:
        ax.axis("off")
        ax.text(0.5, 0.5, "distortion: not measured,\nonly a grid shows it", ha="center", va="center", color=MUTED)
    fig.savefig(path, dpi=110, facecolor="w")
    plt.close(fig)


def clean(o):
    """Without the working data, for JSON."""
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items() if not str(k).startswith("_")}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, (np.floating, float)):
        return float(o) if math.isfinite(o) else None
    if isinstance(o, np.integer):
        return int(o)
    if isinstance(o, np.bool_):
        return bool(o)
    if isinstance(o, np.ndarray):
        return clean(o.tolist())
    return o
