#!/usr/bin/env python3
"""Draw the scan lines returned by usaf_wrappers.read_scanlines and save the picture.

Each line in that list is two image points. This script draws exactly those segments
(it does not recompute them) so the picture is a check of the wrapper.

    python test_draw_scanlines.py my_image.png
    python test_draw_scanlines.py my_image.png --out scanlines.png

Horizontal-bar lines (lines == "H") are yellow, vertical-bar lines are magenta, and
each endpoint is a dot. The detected limit is printed on the image.
"""
from __future__ import annotations

import argparse
from pathlib import Path

import cv2

import usaf_registration_reader as R
from usaf_wrappers import read_group_element, read_scanlines

# BGR. H crosses the horizontal bars, V the vertical bars.
COLORS = {"H": (0, 255, 255), "V": (255, 0, 255)}


def draw_scanlines(image_path, out_path=None, contrast=0.2, pixel_size=None, polarity="auto"):
    """Draw wrapper scan lines on image_path and save the picture. Returns the output path."""
    image_path = Path(image_path)
    limit = read_group_element(image_path, contrast, pixel_size, polarity)
    lines = read_scanlines(image_path, contrast, pixel_size, polarity)

    raw = R.load_capture(image_path)
    vis = cv2.cvtColor(R._to8(raw), cv2.COLOR_GRAY2BGR)
    thickness = max(1, round(vis.shape[1] / 1300))
    radius = max(2, thickness + 1)

    for line in lines:
        (x0, y0), (x1, y1) = line["points"]
        color = COLORS.get(line["lines"], (0, 255, 255))
        cv2.line(vis, (x0, y0), (x1, y1), color, thickness, cv2.LINE_AA)
        cv2.circle(vis, (x0, y0), radius, color, -1, cv2.LINE_AA)
        cv2.circle(vis, (x1, y1), radius, color, -1, cv2.LINE_AA)

    name = limit["name"] or "none"
    cv2.putText(vis, f"limit: {name}   {len(lines)} scan lines (H yellow, V magenta)",
                (20, 40 + 30 * (thickness - 1)), cv2.FONT_HERSHEY_SIMPLEX,
                0.9 * thickness, (0, 255, 255), thickness + 1, cv2.LINE_AA)

    if out_path is None:
        out_path = image_path.with_name(image_path.stem + "_wrapper_scanlines.png")
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), vis)
    return out_path, limit, len(lines)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("image")
    ap.add_argument("--out", default=None, help="output image (default: <image>_wrapper_scanlines.png)")
    ap.add_argument("--contrast", type=float, default=0.2)
    ap.add_argument("--pixel-size", type=float, default=None, help="µm per pixel at the sample (within x/÷2)")
    ap.add_argument("--polarity", choices=["auto", "bright", "dark"], default="auto")
    a = ap.parse_args()
    path, limit, n = draw_scanlines(a.image, a.out, a.contrast, a.pixel_size, a.polarity)
    print(f"limit {limit['name']}, {n} scan lines -> {path}")


if __name__ == "__main__":
    main()
