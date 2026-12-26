"""
Worked examples: nine synthetic star images (regenerated from their seeds, so they are not stored), read with
star_reader.py, and compared with the true MTF the generators compute exactly.

    python examples/run_examples.py

Writes the images to examples/images/ (git-ignored), the reader's outputs to examples/results/, and
examples/results/examples_vs_truth.png, examples/results/examples.md and examples/results/condenser_effect.png (what
light from a condenser does to a star, and to its MTF if it isn't corrected for). For two of them the aberrations are
fitted as well (<name>_star_aberrations.png, and aberrations.md: the fitted terms against the true ones).
"""
from __future__ import annotations

import json
import sys
import warnings
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE.parent / "benchmark")]
import eval_aberrations as EA  # noqa: E402
import generate_lab as GL  # noqa: E402
import generate_scope as GS  # noqa: E402
import generate_star as G  # noqa: E402
import star_aberrations as SA  # noqa: E402
import star_reader as R  # noqa: E402

ABERRATIONS = ("condenser", "astigmatic")

EXAMPLES = [  # (name, seed, kind, what it shows) — seeds of benchmark images
    ("tilted", 4, "realistic", "camera photo, star tilted (aspect 1.28) and cut by the frame, 144 spoke pairs"),
    ("astigmatic", 100104, "microscopy", "microscope off axis: astigmatism, coma, vignetted pupil; MTF50 varies with direction"),
    ("sinusoidal", 100045, "microscopy", "sinusoidal star, microscope with coma (a PSF halo)"),
    ("cut", 11, "realistic", "star larger than the frame, slight defocus, 48 spoke pairs"),
    ("fluorescence", 200043, "scope", "40x/0.65 achromat, GFP fluorescence: field stop in view, vignetting, field-varying PSF"),
    ("oil_100x", 200036, "scope", "100x/1.40 oil, 2.4 µm camera: a 40 µm star 2,000 px across, read from partial arcs"),
    ("condenser", 300169, "lab", "40x/1.3 oil, chrome star lit through a condenser (NA 0.64 of the objective's), uneven lamp"),
    ("reflected", 300280, "lab", "60x/1.2 water, reflected light, strong astigmatism: MTF50 varies 2.4-fold with direction"),
    ("overexposed", 300382, "lab", "a miss: clear areas far beyond the camera's full scale; graded low"),
]


def main():
    warnings.filterwarnings("ignore")
    img_dir, out = HERE / "images", HERE / "results"
    img_dir.mkdir(exist_ok=True)
    out.mkdir(exist_ok=True)
    rows, items, terms = [], [], []
    for name, seed, kind, what in EXAMPLES:
        meta = img_dir / f"{name}.json"
        if not meta.exists():
            if kind == "scope":
                GS.make_one(name, img_dir, seed)
            elif kind == "lab":
                GL.make_one(name, img_dir, seed)
            else:
                G.make_one(name, img_dir, seed, kind)
        d = json.loads(meta.read_text())
        path = img_dir / d["image"]
        img, g, res = R.read(path)
        ab = None
        if name in ABERRATIONS:
            z, airy, wl, _ = EA.truth(d["params"])
            ab = SA.measure_aberrations(img, g, res, airy_px=airy, wavelengths_um=wl)
            w = ab["wavefront_at_star"]
            e = np.array(list(w["zernike_rms_waves"].values()))
            z = np.r_[z, np.zeros(SA.NL - len(z))]
            z = min((z, z * SA.FLIP), key=lambda q: float(np.sum((q - e) ** 2)))        # (in the reader's sign convention)
            terms += [f"**{name}**: RMS wavefront at the star {w['rms_waves']:.3f} waves (true {np.linalg.norm(z):.3f})", "",
                      "| Term, waves RMS | " + " | ".join(SA.LOCAL) + " |", "|---" * (SA.NL + 1) + "|",
                      "| fitted | " + " | ".join(f"{v:+.3f}" for v in e) + " |", "| true | " + " | ".join(f"{v:+.3f}" for v in z) + " |", ""]
        R.write(img, g, res, out, name, ab=ab)
        t = d["truth"]
        items.append((name, what, res, t))

        def pct(m, tv):
            return "—" if m is None or tv is None else f"{100 * (m - tv) / tv:+.1f} %"
        tm = np.array(t["mtf_mean"])
        mm = np.array([np.nan if v is None else v for v in res["mtf_mean"]])
        f = np.array(res["freq"])
        k = (f >= 1.15 * t["f_lo"]) & (f <= t["f_hi"]) & np.isfinite(mm)
        rms = float(np.sqrt(np.mean((mm[k] - np.interp(f[k], t["freq"], tm)) ** 2))) if k.any() else float("nan")
        fmt = lambda v: "beyond range" if v is None else f"{v:.4f}"  # noqa: E731
        rows.append(f"| {name} | {what} | {g.cycles} ({d['params']['cycles']}) | "
                    f"{fmt(res['mtf50'])} / {fmt(t['mtf50'])} ({pct(res['mtf50'], t['mtf50'])}) | "
                    f"{fmt(res['mtf10'])} / {fmt(t['mtf10'])} ({pct(res['mtf10'], t['mtf10'])}) | {rms:.4f} |")
        print(rows[-1])
        if name == "condenser":
            condenser_plot(path, img, g, res, t, out / "condenser_effect.png")
    plot(items, out / "examples_vs_truth.png")
    (out / "aberrations.md").write_text("\n".join(terms))
    (out / "examples.md").write_text(
        "| Example | What it shows | Spoke pairs found (true) | MTF50 measured / true | MTF10 measured / true | "
        "Mean-curve RMS error |\n|---|---|---|---|---|---|\n" + "\n".join(rows) + "\n")


def condenser_plot(path, img, g, res, t, out):
    """What light from a condenser does: the star's mean level sinks toward its center, and an MTF taken from the local
    contrast, (bright - dark) / (bright + dark), reads too high."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    _, _, raw = R.read(path, light="incoherent")          # the same reader without the correction
    ink, soft, blue, orange = "#191919", "#666666", "#257de0", "#f47230"
    fig, axs = plt.subplots(1, 3, figsize=(13, 4.2), gridspec_kw={"width_ratios": [1, 1.15, 1.15]})
    H, W = img.shape
    r = min(t["radius_px"] * 1.12, W / 2, H / 2)
    x0, x1 = max(0, int(g.cx - r)), min(W, int(g.cx + r))
    y0, y1 = max(0, int(g.cy - r)), min(H, int(g.cy + r))
    axs[0].imshow(img[y0:y1, x0:x1], cmap="gray")
    axs[0].set_axis_off()
    axs[0].set_title("The image (condenser-lit chrome star)", fontsize=10, color=ink)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    rho = np.hypot(xx - g.cx, yy - g.cy)
    rings = np.geomspace(g.cycles / (2 * np.pi * 0.45), t["radius_px"] * 0.95, 40)
    lev = np.array([img[y0:y1, x0:x1][(rho >= a) & (rho < b)].mean() for a, b in zip(rings[:-1], rings[1:])])
    fr = g.cycles / (2 * np.pi * np.sqrt(rings[:-1] * rings[1:]))
    axs[1].plot(fr, lev / lev[-6:].mean(), color=blue, lw=2)
    axs[1].axhline(1, color=soft, lw=1, ls=":")
    axs[1].set_ylim(0, 1.25)
    axs[1].set_ylabel("mean level of the ring / that of coarse spokes", color=soft)
    axs[1].set_title("Its rings get darker as the spokes get finer", fontsize=10, color=ink)
    f = np.array(res["freq"])
    nan = lambda c: np.array([np.nan if v is None else v for v in c])  # noqa: E731
    axs[2].plot(t["freq"], t["mtf_mean"], color="0.7", lw=5, label="truth")
    axs[2].plot(f, nan(res["mtf_mean"]), color=blue, lw=2, label="measured")
    axs[2].plot(f, nan(raw["mtf_mean"]), color=orange, lw=2, ls="--", label="measured, not corrected for the condenser")
    axs[2].axvspan(0, t["f_lo"], color="0.94")
    axs[2].set_ylim(0, 1.05)
    axs[2].set_ylabel("MTF", color=soft)
    axs[2].set_title("The MTF, with and without correcting for it", fontsize=10, color=ink)
    axs[2].legend(fontsize=8, frameon=False)
    for ax in axs[1:]:
        ax.set_xlim(0, 0.45)
        ax.set_xlabel("spoke frequency (cycles / pixel)", color=soft)
        ax.grid(alpha=0.25)
        ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    fig.savefig(out, dpi=110)
    plt.close(fig)


def plot(items, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    ncol = 3
    nrow = int(np.ceil(len(items) / ncol))
    fig, axs = plt.subplots(nrow, ncol, figsize=(4.4 * ncol, 4.1 * nrow), squeeze=False)
    axs = axs.ravel()
    import textwrap
    cols = ["tab:blue", "tab:orange", "tab:green", "tab:purple"]
    for ax, (name, what, res, t) in zip(axs, items):
        f = np.array(res["freq"])
        for j in (0, 2, 4, 6):   # four of the eight directions, to keep it readable
            m = np.array([np.nan if v is None else v for v in res["mtf_dir"][j]])
            ax.plot(t["freq"], t["mtf_dir"][j], color=cols[j // 2], lw=1, alpha=0.6)
            ax.plot(f, m, ".", color=cols[j // 2], ms=2.5, label=f"{j * 22.5:g}°")
        ax.plot(t["freq"], t["mtf_mean"], color="0.55", lw=3.5, alpha=0.6, label="true mean")
        mm = np.array([np.nan if v is None else v for v in res["mtf_mean"]])
        ax.plot(f, mm, "--", color="k", lw=1.3, label="measured mean")
        ax.axvspan(0, t["f_lo"], color="0.92")
        ax.set_xlim(0, 0.5)
        ax.set_ylim(-0.02, 1.05)
        ax.set_title(textwrap.fill(f"{name}: {what}", 50), fontsize=8.5)
        ax.set_xlabel("cycles / pixel")
        ax.grid(alpha=0.25)
    for ax in axs[::ncol]:
        ax.set_ylabel("MTF (lines: truth, dots: measured)")
    for ax in axs[len(items):]:
        ax.axis("off")
    axs[0].legend(fontsize=7)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


if __name__ == "__main__":
    main()
