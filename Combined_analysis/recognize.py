"""
Which test target is in an image: a USAF 1951 slide, a sector star or a grid distortion target? For analyze.py, so that
images can be given in any order and combination without saying what they are.

Each reader finds its own target from the image alone and refuses anything else, so they are asked in turn. The star and
the grid reader take seconds; what they recognize is kept, and not read a second time. An image that both refuse goes to
the USAF reader, which refuses it too when there is no slide in it. The USAF reader also has the first word on a star read
with low confidence: in 3 of 130 images the star reader took the bars of a USAF slide for spokes, always with low
confidence, and the USAF reader refused every true star.
"""
from __future__ import annotations

from pathlib import Path

import grid_reader as GR
import read_usaf as U1
import star_reader as SR
from PIL import Image

NAMES = {"star": "sector star", "usaf": "USAF slide", "grid": "grid"}
SUFFIXES = {".png", ".bmp", ".jpg", ".jpeg", ".tif", ".tiff"}
_RANK = {"low": 0, "medium": 1, "high": 2}


class Unclear(ValueError):
    """The images can't be told apart, or there are two of one kind."""


def look(path, light="auto", cycles=None, pattern=None):
    """(kind, reading) of the star or grid in an image, or (None, None) if it is neither."""
    star = grid = None
    try:
        star = SR.read(Path(path), light=light, cycles=cycles)
    except (RuntimeError, ValueError):
        pass
    try:
        grid = GR.read_grid(Path(path), pattern=pattern)
    except ValueError:
        pass
    if star and grid:                                 # (the surer one; a grid's nodes in rows are hard to mistake)
        return ("star", star) if _RANK[star[2]["confidence"]] > _RANK[grid[0]["confidence"]] else ("grid", grid)
    return ("star", star) if star else ("grid", grid) if grid else (None, None)


def expand(images):
    """The image files, with folders replaced by the images in them."""
    out = []
    for p in map(Path, images):
        if p.is_dir():
            out += sorted(q for q in p.iterdir() if q.suffix.lower() in SUFFIXES and not q.name.startswith("."))
        elif p.is_file():
            out.append(p)
        else:
            raise Unclear(f"{p}: no such file")
    return out


def sort_images(images, given=None, light="auto", cycles=None, pattern=None, contrast=0.2, say=lambda m: None):
    """What each image shows. given: {kind: path} the user named. Returns ({kind: path}, {kind: reading already made},
    the name of an image taken for a USAF slide only because it is neither of the others, or None)."""
    paths, readings, rest = dict(given or {}), {}, []

    def put(kind, p):
        if kind in paths:
            raise Unclear(f"{Path(paths[kind]).name} and {p.name} are both a {NAMES[kind]}: give one image of each target")
        paths[kind] = p
        say(f"{p.name}: {NAMES[kind]}")

    files = expand(images)
    if len(files) + len(paths) > 3:
        raise Unclear(f"{len(files) + len(paths)} images: give one image of each target, three at most")
    for p in files:
        try:
            with Image.open(p) as im:
                im.load()
        except (OSError, SyntaxError):
            raise Unclear(f"{p.name} is not an image that can be read") from None
        kind, r = look(p, light, cycles, pattern)
        if kind == "star" and r[2]["confidence"] == "low" and U1.read(p, contrast, plots=False, mtf=False)["confidence"] != "none":
            kind = None
        if kind:
            put(kind, p)
            readings[kind] = r
        else:
            rest.append(p)
    guess = None
    if len(rest) == 1 and "usaf" not in paths:        # (the analysis reads it, and finds out)
        guess, paths["usaf"] = rest[0].name, rest[0]
        say(f"{guess}: no star or grid, so read as a USAF slide")
    else:
        for p in rest:
            if U1.read(p, contrast, plots=False, mtf=False)["confidence"] == "none":
                raise Unclear(f"{p.name}: {neither()}")
            put("usaf", p)
    return paths, readings, guess


def neither():
    return "no USAF slide, sector star or grid was recognized in it. If it shows one, say which: --usaf, --star or --grid"
