#!/usr/bin/env python3
"""Thin wrappers around the template-registration USAF reader.

    from usaf_wrappers import read_group_element, read_scanlines

    read_group_element("my_image.png")
    # {"group": 3, "element": 6, "name": "G3E6"}

    read_scanlines("my_image.png")
    # [{"group": 2, "element": 1, "lines": "H",
    #   "points": [[x0, y0], [x1, y1]]}, ...]

`read_group_element` is the resolution limit: the last element, coarse to fine, whose
horizontal and vertical bars both reach the contrast threshold (20 % by default).

`read_scanlines` is every scan line the reader maps onto the image and samples. Each
line is the two endpoints of that segment, in image pixels: x to the right, y down,
origin at the top-left. "H" is the line across the horizontal bars, "V" across the
vertical bars. A bar set that is outside the frame or not located has no line.

Both functions run the registration (about 10 s) and skip the MTF and the plot files.
Calling one and then the other on the same image and the same options reuses that fit.
"""
from __future__ import annotations

from pathlib import Path

import usaf_registration_reader as R

_template = None
_last = None


def _tpl() -> R.Template:
    global _template
    if _template is None:
        _template = R.Template()
    return _template


def _register(image_path, contrast=0.2, pixel_size=None, polarity="auto", black_level=0.0,
              skip_isolated=1, verbose=False):
    """One registration. The last call is kept so the two wrappers share it."""
    global _last
    image_path = Path(image_path)
    key = (str(image_path.resolve()), float(contrast), None if pixel_size is None else float(pixel_size),
           polarity, float(black_level), int(skip_isolated))
    if _last is not None and _last[0] == key:
        return _last[1]
    result, pf, raw = R.read_usaf(
        image_path, _tpl(), contrast, pixel_size, polarity, black_level,
        out_dir=None, plots=False, verbose=verbose, skip_isolated=skip_isolated,
        return_fit=True, scanline_csv=False, mtf=False)
    _last = (key, (result, pf, raw))
    return result, pf, raw


def read_group_element(image_path, contrast=0.2, pixel_size=None, polarity="auto", black_level=0.0,
                       skip_isolated=1, verbose=False):
    """Detected resolution limit for one image.

    Returns {"group": int or None, "element": int or None, "name": "G3E6" or None}.
    group and element are None when no element in view reaches the contrast threshold.
    """
    result, _, _ = _register(image_path, contrast, pixel_size, polarity, black_level,
                             skip_isolated, verbose)
    name = result["result"]
    if not name:
        return {"group": None, "element": None, "name": None}
    group, element = name[1:].split("E")
    return {"group": int(group), "element": int(element), "name": name}


def _measured(row, tag, fit) -> bool:
    """Same rule as the reader: a scan line is drawn only where contrast is sampled."""
    if row["in_image"] and row["located"]:
        return True
    return bool(row.get("partly_in_view") and row.get(f"in_image_{tag}") and fit.how == "matched")


def read_scanlines(image_path, contrast=0.2, pixel_size=None, polarity="auto", black_level=0.0,
                   skip_isolated=1, verbose=False):
    """Endpoints of every mapped scan line, in image pixels.

    Each entry is one bar set in one direction::

        {"group": 3, "element": 6, "lines": "H", "points": [[x0, y0], [x1, y1]]}

    ``points`` are the two ends of the line the overlay draws (the first and last pixel
    the reader reads along that line). ``lines`` is "H" or "V".
    """
    result, pf, raw = _register(image_path, contrast, pixel_size, polarity, black_level,
                                skip_isolated, verbose)
    goff = int(getattr(pf, "goff", 0))
    lines = []
    for row in result["elements"]:
        g, e = row["group"] - goff, row["element"]
        for tag in ("H", "V"):
            fit = pf.fits.get(f"G{g}E{e}{tag}")
            if fit is None or not _measured(row, tag, fit):
                continue
            _, _, xy = R.scan_line(raw, fit.M, fit.bs)
            if len(xy) == 0:
                continue
            lines.append({
                "group": row["group"],
                "element": row["element"],
                "lines": tag,
                "points": [[int(xy[0, 0]), int(xy[0, 1])], [int(xy[-1, 0]), int(xy[-1, 1])]],
            })
    return lines


if __name__ == "__main__":
    import argparse
    import json

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("image")
    ap.add_argument("--contrast", type=float, default=0.2)
    ap.add_argument("--pixel-size", type=float, default=None, help="µm per pixel at the sample (within x/÷2)")
    ap.add_argument("--polarity", choices=["auto", "bright", "dark"], default="auto")
    a = ap.parse_args()
    print(json.dumps(read_group_element(a.image, a.contrast, a.pixel_size, a.polarity), indent=2))
    print(json.dumps(read_scanlines(a.image, a.contrast, a.pixel_size, a.polarity), indent=2))
