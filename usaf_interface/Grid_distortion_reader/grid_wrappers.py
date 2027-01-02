"""Thin wrapper around the grid distortion reader.

    from grid_wrappers import read_distortion

    result, nodes, details = read_distortion("my_grid.png", pitch_um=50)

    result["distortion"]["max_percent"]                             # one measurement
    plt.plot(nodes["x_px"], nodes["y_px"], ".")                     # the nodes on the image
    plt.plot(nodes["field_height_percent"], nodes["distortion_percent"], ".")

Nothing is written to disk. Raises grid_reader.NoGrid when the image has no readable grid, and
FileNotFoundError when the image cannot be read.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import grid_reader as G


# Defaults match read_grid. image comes from the caller, not the JSON.
_READ_GRID_DEFAULTS: dict[str, Any] = {
    "pitch_um": None,
    "magnification": None,
    "camera_pixel_um": None,
    "pattern": None,
}


def _config_parser(config_path: Path | None) -> dict[str, Any]:
    full_config = dict(_READ_GRID_DEFAULTS)
    grid_target: dict[str, Any] = {}
    if config_path is not None and Path(config_path).is_file():
        with open(config_path, "r") as file:
            config = json.load(file)
        if isinstance(config, dict):
            resolution = config.get("resolution")
            if isinstance(resolution, dict) and isinstance(resolution.get("grid_target"), dict):
                grid_target = resolution["grid_target"]
    for key in full_config:
        if key in grid_target:
            full_config[key] = grid_target[key]
    return full_config


def read_distortion(image, config_path=None):
    """Read one grid target image (a path or a 2-D array). Returns (result, nodes, details).

    result   every measurement, as read_grid returns it. "_u" holds the parts that make up the two
             distortion uncertainties, which the reader leaves out of its JSON file. The pixel size
             keys are there only when the pitch is given or recognized.
    nodes    one array per column, all in the same node order (see node_data).
    details  the reader's own objects: "img" (the gray image), "nodes" (the node finder's output),
             "fit" (the fit, its residuals and covariance), "model" (the lens model) and "left"
             (the smooth distortion that is not radial).

    config_path is a JSON file with a "resolution" / "grid_target" section. Its keys are the
    arguments above. An argument given here overrides the file.
    """
    config = _config_parser(config_path)
    result, details = G.read_grid(image, config["pitch_um"], config["magnification"], config["camera_pixel_um"], config["pattern"])
    return result, node_data(details), details


def node_data(details):
    """The nodes as a dictionary of arrays: the columns of the reader's CSV file, unrounded, and a few more."""
    r, fit, model = details["nodes"], details["fit"], details["model"]
    xy = r["xy"]
    ideal = model.mid + model.R * model.ideal(r["ij"])
    return {
        "column": r["ij"][:, 0],
        "row": r["ij"][:, 1],
        "x_px": xy[:, 0],                                       # where the node is in the image
        "y_px": xy[:, 1],
        "ideal_x_px": ideal[:, 0],                              # where it would be without distortion
        "ideal_y_px": ideal[:, 1],
        "distortion_percent": 100 * model.distortion_at(xy),    # the fitted model's value at the node
        "residual_x_px": fit["residual"][:, 0],                 # measured minus model
        "residual_y_px": fit["residual"][:, 1],
        "error_px": r["se"],                                    # standard error of the position
        "used": fit["keep"],                                    # False: left out of the fit
        # not in the CSV file
        "field_height_percent": 100 * model.ideal_radius(xy),   # from the distortion center, % of the half diagonal
        "correlation": r["corr"],                               # likeness to the average node, 1 is the same
        "amplitude": r["amp"],                                  # strength of the pattern at the node
        "snr": r["snr"],
        "view_fraction": r["view"],                             # share of the node's window inside the image
        "border": r["border"],                                  # True: a neighbor that should be in view is missing
    }
