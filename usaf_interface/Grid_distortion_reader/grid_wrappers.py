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

import grid_reader as G


def read_distortion(image, pitch_um=None, magnification=None, camera_pixel_um=None, pattern=None):
    """Read one grid target image (a path or a 2-D array). Returns (result, nodes, details).

    result   every measurement, as read_grid returns it. "_u" holds the parts that make up the two
             distortion uncertainties, which the reader leaves out of its JSON file. The pixel size
             keys are there only when the pitch is given or recognized.
    nodes    one array per column, all in the same node order (see node_data).
    details  the reader's own objects: "img" (the gray image), "nodes" (the node finder's output),
             "fit" (the fit, its residuals and covariance), "model" (the lens model) and "left"
             (the smooth distortion that is not radial).
    """
    result, details = G.read_grid(image, pitch_um, magnification, camera_pixel_um, pattern)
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
