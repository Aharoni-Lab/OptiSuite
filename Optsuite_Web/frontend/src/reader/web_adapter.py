"""Runs the registration reader (USAF_registration_method/usaf_registration_reader.py) inside the browser.

worker.js loads this in Pyodide next to the reader itself and calls analyze() and preview(). It only turns the
reader's output into the JSON the site shows and saves; everything measured comes from the reader."""
import json
import math
import re

import cv2
import numpy as np
import usaf_registration_reader as reader

# How far to trust a fit, from 1508 reads of USAF_synthetic_benchmark with known answers: with fewer than 4 bar sets
# matched no reading was right (images without a target match 0 or 1), with 4 to 11 fewer than half were within one
# element, with 40 or more 98 % were. When the group numbering is ambiguous, half were.
MIN_BAR_SETS = 4
FEW_BAR_SETS = 12
# Dark bars on an almost white frame (reader.WHITE_FRAME): of 169 such simulated reads the group was right in all 130
# where a printed number decided it, and wrong in 19 of the 39 where none was legible.
AMBIGUOUS_NUMBERING = "group numbering may be off by 2"       # (in the reader's note)

_template = None


def _get_template():
    global _template
    if _template is None:
        _template = reader.Template()
    return _template


def _clean(v):
    """JSON has no NaN: numbers that weren't measured become null."""
    if isinstance(v, dict):
        return {str(k): _clean(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_clean(x) for x in v]
    if isinstance(v, np.generic):
        v = v.item()
    return None if isinstance(v, float) and not math.isfinite(v) else v


def _gray8(raw):
    """The image as the reader sees it, as 8-bit gray, stretched so that 12- and 16-bit captures aren't black."""
    lo, hi = np.percentile(raw, [0.1, 99.9])
    return cv2.convertScaleAbs(np.clip(raw - lo, 0, None), alpha=255.0 / max(float(hi - lo), 1e-6))


def preview(path):
    """(width, height, 8-bit gray pixels) of an image the browser can't show itself (TIFF)."""
    g = _gray8(reader.load_capture(path))
    return g.shape[1], g.shape[0], g.tobytes()


def analyze(path, contrast=0.2, pixel_size=None):
    """(result as JSON, width, height, 8-bit gray pixels)."""
    r, pf, raw = reader.read_usaf(path, _get_template(), contrast=contrast, pixel_size=pixel_size, verbose=False,
                                  mtf=False, return_fit=True)
    if r["bar_sets_matched"] < MIN_BAR_SETS:
        raise ValueError("no USAF 1951 target was recognized in this image")
    warnings = []
    if any(AMBIGUOUS_NUMBERING in n for n in r["notes"]):
        warnings.append("The group numbers could not be confirmed, so the group may be off by 2. Enter the pixel size "
                        "to settle it.")
    elif r["polarity"] == "dark-bars" and r["clipped_pixels"] >= reader.WHITE_FRAME and not pixel_size \
            and (r["printed_group_numbers"] or {}).get("shift_groups") is None:
        warnings.append("Almost the whole image is overexposed and no printed group number could be read, so the group may "
                        "be wrong. Enter the pixel size to settle it.")
    if r["bar_sets_matched"] < FEW_BAR_SETS:
        warnings.append(f"Only {r['bar_sets_matched']} bar sets were matched, so this reading may be wrong. Check the "
                        "overlay" + ("." if pixel_size else ", or enter the pixel size."))
    H, W = raw.shape
    ends = lambda scan: {"pt_a": [int(x) for x in scan["pixels_xy"][0]], "pt_b": [int(x) for x in scan["pixels_xy"][-1]]}
    # The reader names the lines as they lie on the slide. With the slide turned by about 90 degrees its horizontal lines
    # stand upright in the image; here "horizontal" and "vertical" are always as seen in the image.
    horizontal, vertical = ("V", "H") if abs(math.sin(math.radians(r["rotation_deg"]))) > math.sqrt(0.5) else ("H", "V")
    notes = [n for n in r["notes"] if AMBIGUOUS_NUMBERING not in n]
    if horizontal == "V":
        notes = [re.sub(r"contrast H (\S+ %), V (\S+ %)", r"contrast H \2, V \1", n) for n in notes]
    alone = {"H": r["result_horizontal_lines"], "V": r["result_vertical_lines"]}
    elements, best = [], None
    for e in r["elements"]:
        name = f"G{e['group']}E{e['element']}"
        h, v = pf.scans.get((name, horizontal)), pf.scans.get((name, vertical))
        if not (e["in_image"] and e["located"]) or e["above_nyquist"] or h is None or v is None:
            continue
        item = {
            "group": e["group"], "element": e["element"], "lp_per_mm": e["lp_per_mm"],
            "resolution_mm": e["line_width_um"] / 1000,
            # an element counts as resolved only if both line directions reach the cutoff
            "contrast_score": min(e["contrast_H"], e["contrast_V"]),
            "contrast_horizontal_lines": e[f"contrast_{horizontal}"],
            "contrast_vertical_lines": e[f"contrast_{vertical}"],
            # as it appears in the image: lower where the bars are overexposed
            "contrast_measured": min(e["contrast_measured_H"], e["contrast_measured_V"]),
            "passes": e["passes"], "selected": name == r["result"],
            "horizontal": ends(h), "vertical": ends(v),
        }
        elements.append(item)
        if item["selected"]:
            best = {k: item[k] for k in ("group", "element", "lp_per_mm", "resolution_mm")}
    out = {
        "best": best, "image": {"width": W, "height": H}, "elements": elements,
        "contrast_threshold": contrast,
        "exposure_corrected_bar_sets": r["exposure_corrected_bar_sets"],
        "limit_without_exposure_correction": r["result_uncorrected"],
        # each line direction alone: they differ when the image is blurrier in one direction
        "limit_horizontal_lines": alone[horizontal], "limit_vertical_lines": alone[vertical],
        "pixel_size_um": r["pixel_size_um_given"] or r["pixel_size_um_from_bars"] or r["pixel_size_um_from_fit"],
        "pixel_size_given": pixel_size is not None,
        "mirrored": bool(r["mirrored"]), "rotation_deg": r["rotation_deg"], "polarity": r["polarity"],
        "bar_sets_matched": r["bar_sets_matched"], "warnings": warnings,
        "notes": notes, "seconds": r["seconds"],
    }
    return json.dumps(_clean(out)), W, H, _gray8(raw).tobytes()
