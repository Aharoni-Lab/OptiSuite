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
from typing import Any
import json
import usaf_registration_reader as R


_template = None


def _tpl() -> R.Template:
    global _template
    if _template is None:
        _template = R.Template()
    return _template




# Defaults match read_usaf. image_path comes from the caller, not the JSON.
_READ_USAF_DEFAULTS: dict[str, Any] = {
    "contrast": 0.2,
    "pixel_size": None,
    "polarity": "auto",
    "black_level": 0.0,
    "out_dir": None,
    "plots": True,
    "verbose": True,
    "plot_width": None,
    "plot_ext": ".png",
    "skip_isolated": 1,
    "return_fit": False,
    "scanline_csv": True,
    "mtf": True,
    "aberrations": False,
    "wavelengths_um": (0.47, 0.55, 0.63),
    "airy_radius_px": None,
    "na": None,
}


def _config_parser(config_path: Path | None, contrast: float = 0.2) -> dict[str, Any]:
    full_config = dict(_READ_USAF_DEFAULTS)
    usaf_target: dict[str, Any] = {}
    if config_path is not None and Path(config_path).is_file():
        with open(config_path, "r") as file:
            config = json.load(file)
        if isinstance(config, dict):
            resolution = config.get("resolution")
            if isinstance(resolution, dict) and isinstance(resolution.get("usaf_target"), dict):
                usaf_target = resolution["usaf_target"]
    for key in full_config:
        if key in usaf_target:
            full_config[key] = usaf_target[key]

        

    # the UI threshold overrides the file, including when the file omits contrast
    full_config["contrast"] = contrast
    if isinstance(full_config["wavelengths_um"], list):
        full_config["wavelengths_um"] = tuple(full_config["wavelengths_um"])
    return full_config




def _register(image_path, config_path: Path, contrast: float=0.2):
    """One registration. The last call is kept so the two wrappers share it."""
    image_path = Path(image_path)
    config = _config_parser(config_path, contrast)
    print(config)

    result, pf, raw = R.read_usaf(
        image_path, _tpl(), contrast=config["contrast"], pixel_size=config["pixel_size"], polarity=config["polarity"], 
        black_level=config["black_level"], out_dir=config["out_dir"], plots=config["plots"], verbose=config["verbose"],
        plot_width=config["plot_width"], plot_ext=config["plot_ext"], skip_isolated=config["skip_isolated"], 
        return_fit=config["return_fit"], scanline_csv=config["scanline_csv"], mtf=config["mtf"], 
        aberrations=config["aberrations"], wavelengths_um=config["wavelengths_um"], airy_radius_px=config["airy_radius_px"], 
        na=config["na"]
    )

    resolved_group_element = read_group_element(result)
    scanlines = read_scanlines(result, pf, raw)
    return resolved_group_element, scanlines, result, pf, raw


def read_group_element(result):
    """Detected resolution limit for one image.

    Returns {"group": int or None, "element": int or None, "name": "G3E6" or None}.
    group and element are None when no element in view reaches the contrast threshold.
    """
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


def read_scanlines(result, pf, raw):
    """Endpoints of every mapped scan line, in image pixels.

    Each entry is one bar set in one direction::

        {"group": 3, "element": 6, "lines": "H", "points": [[x0, y0], [x1, y1]]}

    ``points`` are the two ends of the line the overlay draws (the first and last pixel
    the reader reads along that line). ``lines`` is "H" or "V".
    """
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

