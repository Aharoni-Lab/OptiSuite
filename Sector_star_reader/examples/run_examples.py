"""
Worked examples: six synthetic star images (regenerated from their seeds, so they are not stored), read with
star_reader.py, and compared with the true MTF the generators compute exactly.

    python examples/run_examples.py

Writes the images to examples/images/ (git-ignored), the reader's outputs to examples/results/, and
examples/results/examples_vs_truth.png plus examples/results/examples.md.
"""
from __future__ import annotations

import json
import sys
import warnings
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import generate_scope as GS  # noqa: E402
import generate_star as G  # noqa: E402
import star_reader as R  # noqa: E402

EXAMPLES = [  # (name, seed, kind, what it shows) — seeds of benchmark images
    ("tilted", 4, "realistic", "camera photo, star tilted (aspect 1.28) and cut by the frame, 144 spoke pairs"),
    ("astigmatic", 100104, "microscopy", "microscope off axis: astigmatism, coma, vignetted pupil; MTF50 varies with direction"),
    ("sinusoidal", 100045, "microscopy", "sinusoidal star, microscope with coma (a PSF halo)"),
    ("cut", 11, "realistic", "star larger than the frame, slight defocus, 48 spoke pairs"),
    ("fluorescence", 200043, "scope", "40x/0.65 achromat, GFP fluorescence: field stop in view, vignetting, field-varying PSF"),
    ("oil_100x", 200036, "scope", "100x/1.40 oil, 2.4 µm camera: a 40 µm star 2,000 px across, read from partial arcs"),
]


def main():
    warnings.filterwarnings("ignore")
    img_dir, out = HERE / "images", HERE / "results"
    img_dir.mkdir(exist_ok=True)
    out.mkdir(exist_ok=True)
    rows, items = [], []
    for name, seed, kind, what in EXAMPLES:
        meta = img_dir / f"{name}.json"
        if not meta.exists():
            if kind == "scope":
                GS.make_one(name, img_dir, seed)
            else:
                G.make_one(name, img_dir, seed, kind)
        d = json.loads(meta.read_text())
        path = img_dir / d["image"]
        img, g, res = R.read(path)
        R.write(img, g, res, out, name)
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
    plot(items, out / "examples_vs_truth.png")
    (out / "examples.md").write_text(
        "| Example | What it shows | Spoke pairs found (true) | MTF50 measured / true | MTF10 measured / true | "
        "Mean-curve RMS error |\n|---|---|---|---|---|---|\n" + "\n".join(rows) + "\n")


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
