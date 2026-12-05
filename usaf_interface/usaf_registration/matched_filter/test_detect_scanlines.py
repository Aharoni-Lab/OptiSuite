#!/usr/bin/env python3
"""Overlay the scan lines from detect_scanlines on an image and save it."""

import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from usaf_reader import detect_scanlines, load_gray


def main() -> None:
    here = Path(__file__).resolve().parent
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("image", type=Path, nargs="?", default=here / "output" / "USAF-Test-1.png")
    args = ap.parse_args()

    img = load_gray(args.image)
    lines = detect_scanlines(img)

    fig, ax = plt.subplots(figsize=(10, 8))
    ax.imshow(img, cmap="gray")
    for (x1, y1), (x2, y2) in lines:
        ax.plot([x1, x2], [y1, y2], color="yellow", lw=1.2)
    ax.set_title(f"{args.image.name}: {len(lines)} scan lines")
    ax.set_axis_off()
    fig.tight_layout()
    out = args.image.with_name(f"{args.image.stem}_scanline_overlay.png")
    fig.savefig(out, dpi=130)
    print(out)


if __name__ == "__main__":
    main()
