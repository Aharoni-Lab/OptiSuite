"""Thin wrapper around the sector star reader.

    from star_wrappers import read_star

    result, curves, details = read_star("my_star.png")

    result["mtf50"]                                   # one measurement, cycles/px
    plt.plot(curves["freq"], curves["mtf_mean"])      # the mean MTF curve

Nothing is written to disk. Raises ValueError when the image cannot be read, and RuntimeError when no star is found.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np

import star_aberrations as SA
import star_reader as R


# Defaults match star_reader.main. image comes from the caller, not the JSON.
_READ_STAR_DEFAULTS: dict[str, Any] = {
    "method": "fourier",
    "pixel_size": None,
    "camera_pixel": None,
    "magnification": None,
    "cycles": None,
    "light": "auto",
    "aberrations": False,
    "na": None,
    "airy_radius": None,
    "condenser_na": None,
    "wavelengths": (0.47, 0.55, 0.63),
}


def _config_parser(config_path: Path | None) -> dict[str, Any]:
    full_config = dict(_READ_STAR_DEFAULTS)
    star_target: dict[str, Any] = {}
    if config_path is not None and Path(config_path).is_file():
        with open(config_path, "r") as file:
            config = json.load(file)
        if isinstance(config, dict):
            resolution = config.get("resolution")
            if isinstance(resolution, dict) and isinstance(resolution.get("star_target"), dict):
                star_target = resolution["star_target"]
    for key in full_config:
        if key in star_target:
            full_config[key] = star_target[key]
    if isinstance(full_config["wavelengths"], list):
        full_config["wavelengths"] = tuple(full_config["wavelengths"])
    return full_config


def read_star(image, config_path=None):
    """Read one sector star image (a path). Returns (result, curves, details).

    result   every measurement the reader writes to its JSON file: MTF50 and MTF10, the center,
             the spoke count, the confidence and its reasons, and the notes. The lp/mm values are
             there only when a pixel size is given or worked out from the camera pixel and the
             magnification. Aberrations are there only when the config asks for them.
    curves   the MTF table as arrays: the frequency, the mean curve, the 8 directions, and MTF50
             in each direction.
    details  the reader's own objects: "img" (the gray image), "geometry" (the star that was found)
             and "result" (the full result, including the points the aberration fit uses).

    config_path is a JSON file with a "resolution" / "star_target" section. Its keys are the
    reader settings above.
    """
    config = _config_parser(config_path)
    pixel_size = config["pixel_size"]
    if pixel_size is None and config["camera_pixel"] and config["magnification"]:
        pixel_size = config["camera_pixel"] / config["magnification"]

    img, geometry, res = R.read(
        Path(image), config["method"], pixel_size, config["cycles"], config["light"]
    )
    if pixel_size:
        res["pixel_size_um"] = pixel_size
        for key in ("mtf50", "mtf10"):
            res[key + "_lp_per_mm"] = R.lpmm(res[key], pixel_size)

    if config["aberrations"]:
        try:
            ab = SA.measure_aberrations(
                img, geometry, res, config["airy_radius"], config["na"], pixel_size,
                config["wavelengths"], config["condenser_na"], config["light"],
            )
            res["aberrations"] = {k: v for k, v in ab.items() if not k.startswith("_")}
        except RuntimeError as exc:
            res["notes"] = list(res["notes"]) + [f"no aberrations: {exc}"]

    result = {k: v for k, v in res.items() if k != "lp_per_mm" and not k.startswith("_")}
    result["region"] = [[float(a), float(b)] for a, b in res["region"]]

    return result, curve_data(res), {"img": img, "geometry": geometry, "result": res}


def curve_data(res):
    """The MTF curves as arrays. A frequency the star cannot show is NaN."""
    def arr(values):
        return np.array([np.nan if v is None else v for v in values], float)

    return {
        "freq": np.array(res["freq"], float),
        "mtf_mean": arr(res["mtf_mean"]),
        "mtf_dir": [arr(curve) for curve in res["mtf_dir"]],
        "mtf50_dir": arr(res["mtf50_dir"]),
        "directions_deg": np.arange(8) * 22.5,
    }
