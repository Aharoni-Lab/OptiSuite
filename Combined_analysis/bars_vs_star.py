"""
The bars of a USAF 1951 slide against a sector star, for analyze.py: the contrast that the star's MTF predicts for every
element, what was measured, and whether the two tell the same story; and which of two pixel sizes the star fits, where the
slide looks the same at both.
"""
from __future__ import annotations

import math

import numpy as np
import star_aberrations as SA

#: a pixel size that fits the star at most this much worse is as good as another
SCALE_COST = 1.4


def bar_contrast(mtf, f, freq):
    """Michelson contrast of the middle of a three-bar element of f cycles/px, over that of a very coarse one, through an
    MTF given on freq (NaN: not measured)."""
    w = 0.5 / f                                                        # a bar's width, px
    k = np.linspace(0, freq[-1], 1500)
    ok = np.isfinite(mtf)
    if not ok.any() or f > freq[ok][-1]:
        return float("nan")
    m = np.interp(k, freq[ok], mtf[ok])                                # (held at its last value beyond, which is about 0)
    spec = np.sinc(k * w) * w * (1 + 2 * np.cos(2 * np.pi * k * 2 * w)) * m
    prof = lambda x: 2 * np.trapz(spec * np.cos(2 * np.pi * k * x), k)  # noqa: E731
    bars, gaps = (2 * prof(2 * w) + prof(0.0)) / 3, prof(w)
    return float((bars - gaps) / max(bars + gaps, 1e-9))


def drop_misplaced(res, pf):
    """Bar sets that are not the size their element should be (placed on a neighbor) say nothing about it."""
    for n in res["bar_sets_of_another_size"]:
        pf.fits[n].how = "unlocated"
        for r in res["elements"]:
            if n[:-1] == f"G{r['group'] - getattr(pf, 'goff', 0)}E{r['element']}":
                r[f"contrast_{n[-1]}"] = float("nan")
                r["located"] = False


def compare(rows, pf, star, contrast=0.2):
    """The USAF elements' contrast as the star's MTF predicts it, against what was measured. The dark level of the bars
    (stray light, camera offset) lowers their contrast at every frequency: one factor, from the coarse elements."""
    freq = np.array(star["freq"])
    dirs = np.array([[np.nan if v is None else v for v in c] for c in star["mtf_dir"]])
    mean = np.array([np.nan if v is None else v for v in star["mtf_mean"]])
    goff = getattr(pf, "goff", 0)
    out = []
    for r in rows:
        f = 0.5 / r["line_width_px"]
        if f > 0.5:
            continue
        e = {"element": f"G{r['group']}E{r['element']}", "lp_per_mm": r["lp_per_mm"], "cycles_per_px": round(f, 4)}
        for tag in "HV":
            M = np.array(pf.fits[f"G{r['group'] - goff}E{r['element']}{tag}"].M, float)[:2, :2]
            across = M @ (np.array([0.0, 1.0]) if tag == "H" else np.array([1.0, 0.0]))
            b = (math.degrees(math.atan2(across[1], across[0])) % 180) / 22.5
            i = int(b)
            c = (1 - b + i) * dirs[i % 8] + (b - i) * dirs[(i + 1) % 8]
            c = np.where(np.isfinite(c), c, mean)
            e[f"direction_{tag}"] = round(b * 22.5, 1)
            e[f"predicted_{tag}"] = bar_contrast(c, f, freq)
            e[f"measured_{tag}"] = float(r[f"contrast_{tag}"])
        out.append(e)
    # the common factor, from elements both show well
    q = [(e[f"measured_{t}"] / e[f"predicted_{t}"], e["cycles_per_px"]) for e in out for t in "HV"
         if np.isfinite(e[f"measured_{t}"]) and e[f"predicted_{t}"] > 0.5]
    scale = float(np.median([v for v, _ in q])) if len(q) >= 2 else 1.0
    diff = []
    for e in out:
        for t in "HV":
            e[f"predicted_{t}"] = None if not np.isfinite(e[f"predicted_{t}"]) else round(float(e[f"predicted_{t}"]) * scale, 4)
            m = e[f"measured_{t}"]
            e[f"measured_{t}"] = None if not np.isfinite(m) else round(m, 4)
            if e[f"predicted_{t}"] is not None and e[f"measured_{t}"] is not None:
                diff.append(e[f"measured_{t}"] - e[f"predicted_{t}"])
    passes = [e for e in out if all(e[f"predicted_{t}"] is not None and e[f"predicted_{t}"] >= contrast for t in "HV")]
    lim = passes[-1] if passes else None
    return {"elements": out, "contrast_scale": round(scale, 3),
            "difference_rms": round(float(np.sqrt(np.mean(np.square(diff)))), 4) if diff else None,
            "difference_mean": round(float(np.mean(diff)), 4) if diff else None, "compared": len(diff),
            "limit_predicted": lim["element"] if lim else None, "limit_predicted_lp_per_mm": lim["lp_per_mm"] if lim else None}


def limit_from_star(star, px_um, scale=1.0, contrast=0.2):
    """The finest bars (lp/mm) that would keep this contrast, from the star's MTF: also beyond the slide's last element."""
    freq = np.array(star["freq"])
    m = np.array([np.nan if v is None else v for v in star["mtf_mean"]])
    fs = np.arange(0.01, 0.5, 0.0025)
    c = np.array([bar_contrast(m, f, freq) for f in fs]) * scale
    ok = np.flatnonzero(np.isfinite(c))
    below = [i for i in ok if c[i] < contrast]
    if not below or below[0] == ok[0]:
        return None
    i = below[0]
    f = np.interp(contrast, [c[i], c[i - 1]], [fs[i], fs[i - 1]])
    return float(f * 1000 / px_um)


def finer_scale(ab, star_img, g, star, px, na, wavelengths_um, condenser_na, light):
    """Would the star fit pixels of a quarter of the size too? The slide looks the same there (its groups repeat every two, at a
    quarter of the size), and a small diffraction blur with a lot of defocus resembles a large one with little. Returns the star's
    aberrations at that scale, or None if they don't explain it. ab: those at px."""
    airy, D = 4 * 0.61 * 0.55 / na / px, ab["_data"]
    beyond = D.f > 1.05 * 1.22 / airy * 0.55 / min(wavelengths_um)                       # no lens transfers these
    if beyond.sum() >= 10 and np.median(np.abs(D.z[beyond]) / D.box[beyond]) > 0.05:
        return None
    fine = SA.measure_aberrations(star_img, g, star, airy, wavelengths_um=wavelengths_um, light=light, condenser_na=condenser_na, na=na)
    return fine if fine["_cost"] < SCALE_COST * ab["_cost"] + 10 else None


def verdict(cross):
    """Do the two images tell the same story?"""
    d, b = cross["difference_rms"], cross["difference_mean"]
    if d is None or cross["compared"] < 6:
        return "too few elements to compare", []
    if d < 0.05:
        return "consistent", []
    side = "lower than the star predicts: the slide was less in focus, or its bars are printed too thin or thick" if b < 0 else \
        "higher than the star predicts: the star was less in focus, or the slide's image was sharpened"
    return ("roughly consistent" if d < 0.1 else "inconsistent"), [
        f"the bars' contrast differs from what the star's MTF predicts by {d:.2f} (RMS)" + (f", mostly {side}" if abs(b) > 0.4 * d else "")]
