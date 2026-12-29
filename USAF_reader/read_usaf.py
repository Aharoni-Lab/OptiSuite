"""
The USAF 1951 reader: one image in, one answer out, with how far to trust it.

    python3 read_usaf.py image.png                                         no input needed
    python3 read_usaf.py image.png --magnification 10 --camera-pixel 3.45  the surest: settles the group numbers
    python3 read_usaf.py folder/ --out results                             every image in a folder

Inside, the target is found in two unrelated ways: the ideal slide fitted to the image (USAF_registration_method) and
a matched filter for three-bar patterns (USAF_matched_filter_reader). They are not two answers. The first one measures;
the second one checks it, set by set, and corrects it where it can be shown to be off:

  * the same bar sets, the same numbers     confirmed
  * the same bar sets, other numbers        the slide looks the same every two groups (at a quarter of the size). A
                                            rough scale or the printed numbers decide. Without either, the likelier one
                                            is given with low confidence, and the other one is named
  * other bar sets                          the fit starts again from where the matched filter found the bars
  * one set measured differently            a box off its bars can only lose contrast: the higher value counts

Images are only read, never changed.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
import tempfile
import time
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "USAF_registration_method"), str(ROOT / "USAF_matched_filter_reader")]
import usaf_reader as mf                       # noqa: E402
import usaf_registration_reader as reg         # noqa: E402

IMAGES = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"}
SMALL = 450            # px: an image with a shorter side is read from a copy enlarged twice
SAME = 0.05            # two pixel sizes agree within this (natural log)
_template = None


def template():
    global _template
    if _template is None:
        _template = reg.Template()
    return _template


def _fit(path, contrast, scale, kw):
    warnings.filterwarnings("ignore")
    try:
        return reg.read_usaf(path, template(), contrast, verbose=False, return_fit=True, scale_guess=scale, **kw)
    except Exception as e:                      # an odd image must not end a batch
        return e


def _filter(path, contrast, black_level=0.0, workers=1):
    warnings.filterwarnings("ignore")
    try:
        return mf.analyze(mf.load_gray(Path(path)), contrast, verbose=False, workers=workers, black_level=black_level or "none")
    except Exception as e:                      # it raises when it finds no target, or cannot number it
        return e


# ---------------------------------------------------------------------------------------------------------------------
# comparing the two
# ---------------------------------------------------------------------------------------------------------------------
def k_of(name):
    m = re.fullmatch(r"G(-?\d+)E([1-6])", name or "")
    return 6 * int(m.group(1)) + int(m.group(2)) - 1 if m else None


def name_of(k):
    return None if k is None else f"G{k // 6}E{k % 6 + 1}"


def _px(r):
    return r["pixel_size_um_from_bars"] or r["pixel_size_um_from_fit"]


def _filter_sets(m):
    """{(k, "H" or "V"): (center px, contrast or None)}"""
    out = {}
    for e in m["elements"]:
        for t in "HV":
            p, c = e.get(f"polygon_{t}_px"), e.get(f"contrast_{t}")
            if p:
                out[(e["k"], t)] = (np.mean(p, 0), None if e.get("cut_off") or c is None or c != c else float(c))
    return out


def _fit_sets(pf):
    out = {}
    for q in pf.fits.values():
        if q.how in ("matched", "predicted", "unlocated"):
            out[(6 * (q.bs.group + getattr(pf, "goff", 0)) + q.bs.element - 1, q.bs.tag)] = reg.apply(q.M, [reg.center(q.bs.box)])[0]
    return out


def compare(r, pf, m):
    """How the matched filter's reading relates to the fit's: None when they are on different bar sets, else a dict:
    shift (groups to add to the matched filter's numbers to get the fit's) and the contrasts in the fit's terms."""
    if not r["pixel_size_um_from_fit"] or not m.get("pixel_size_um_fitted"):
        return None
    d = math.log(_px(r) / m["pixel_size_um_fitted"]) / math.log(4)
    n = round(d)
    if abs(d - n) * math.log(4) > 1.6 * SAME or abs(n) > 2:
        return None
    # a pixel n pairs larger: the same bars are 2n groups coarser
    A, B = _fit_sets(pf), {(k - 12 * n, t): v for (k, t), v in _filter_sets(m).items()}
    if not A or not B:
        return None
    w = {k: 500.0 / 2 ** (k / 6) / _px(r) for k in {k for k, _ in A}}
    apart = {}
    for swap in (False, True):                  # (lines across in one can be lines along in the other: a quarter turn)
        T = {"H": "V", "V": "H"} if swap else {"H": "H", "V": "V"}
        apart[swap] = [float(np.hypot(*(A[(k, t)] - B[(k, T[t])][0]))) / w[k] for k, t in A if (k, T[t]) in B]
    if not apart[False]:
        return None
    swap = float(np.mean(np.array(apart[True]) < 1.5)) > float(np.mean(np.array(apart[False]) < 1.5))
    near = np.array(apart[swap]) < 1.5
    if near.sum() < 4 or near.mean() < 0.35:
        return None
    T = {"H": "V", "V": "H"} if swap else {"H": "H", "V": "V"}
    return {"shift": -2 * n, "together": float(near.mean()), "sets": int(near.sum()),
            "second": {(k // 6, k % 6 + 1, T[t]): c for (k, t), (_, c) in B.items()}}


def poses(m, pairs):
    """Poses for the fit to start from, that put the template's bar sets on the matched filter's. pairs: how many
    pairs of groups to add to its numbers, one pose for each."""
    tpl = template()
    E = {}
    for (k, t), (c, _) in _filter_sets(m).items():
        E.setdefault(k, {})[t] = c
    E = {k: v for k, v in E.items() if len(v) == 2}
    at = {(6 * s.group + s.element - 1, s.tag): reg.center(s.box) for s in tpl.sets}
    pol = 1 if m["polarity"].startswith("bright") else -1
    out = []
    for n in pairs:
        ks = [k for k in E if (k + 12 * n, "H") in at]
        if len(ks) < 2:
            continue
        best = None
        for swap in (False, True):
            for mirror in (False, True):
                a = np.array([at[(k + 12 * n, t)] for k in ks for t in "HV"])
                b = np.array([E[k][("V" if t == "H" else "H") if swap else t] for k in ks for t in "HV"])
                M = reg.fit_layout(a, b, mirror, np.eye(2))
                e = float(np.median(np.hypot(*(reg.apply(M, a) - b).T)))
                if best is None or e < best[0]:
                    best = (e, M, mirror)
        e, M, mirror = best
        s = reg.scale_of(M)
        A = M[:2, :2] / s @ (np.diag([-1.0, 1.0]) if mirror else np.eye(2))
        # (the slides differ a little in layout; bar sets are searched within a few line widths)
        w = np.median([500.0 / 2 ** (k / 6) for k in ks]) / m["pixel_size_um_fitted"]
        if e > 6 * w:
            continue
        out.append(reg.Pose(1.0, s, math.atan2(A[1, 0], A[0, 0]), mirror, pol, M))
    return out


def numbered(m):
    """The matched filter knows the group numbers (from the printed ones, or the light of finer groups) and does not only
    assume that the finest groups in view are the slide's finest."""
    return "assumption" not in m["identification"] or "confirmed" in m["identification"]


def printed(r):
    """The fit read the slide's printed group numbers."""
    return bool((r.get("printed_group_numbers") or {}).get("shift_groups") is not None)


# ---------------------------------------------------------------------------------------------------------------------
# one answer
# ---------------------------------------------------------------------------------------------------------------------
def read(image, contrast=0.2, scale=None, pool=None, out_dir=None, plots=True, mtf=True, aberrations=False, na=None,
         wavelengths_um=(0.47, 0.55, 0.63), black_level=0.0, return_fit=False, cached=None):
    """Reads one image. scale: um per pixel at the sample, roughly (camera pixel / nominal magnification is plenty).
    pool: a ProcessPoolExecutor to run the two halves side by side. Returns a dict; with return_fit, also what
    usaf_registration_reader.read_usaf(return_fit=True) returns for the answer given (None if the fit failed)."""
    a = (contrast, pool, out_dir, plots, mtf, aberrations, na, wavelengths_um, black_level, cached)
    small = None
    if not cached:
        with Image.open(image) as im:
            small = min(im.size) < SMALL and im.size
    if small:
        # both methods look for bars at least a few pixels wide: a small image is read from an enlarged copy (in a temporary folder)
        with tempfile.TemporaryDirectory() as d:
            q = Path(d) / (Path(image).stem + ".png")
            y = mf.load_gray(Path(image))
            top = max(float(y.max()), 255.0 if y.max() <= 255 else 65535.0)
            y = np.clip(ndimage.zoom(y, 2, order=3, mode="nearest", grid_mode=True) * 65535 / top, 0, 65535)
            Image.fromarray(np.round(y).astype(np.uint16)).save(q)
            o, fit = _read(q, contrast, scale / 2 if scale else None, *a[1:-2], black_level * 65535 / top, None)
        o["image"], o["rough_scale_given"], o["read_at_twice_the_size"] = Path(image).name, scale, True
        if o["pixel_size_um"]:
            o["pixel_size_um"] *= 2
            for e in o["elements"]:
                if e.get("line_width_px"):
                    e["line_width_px"] /= 2
            o["notes"] = list(o["notes"]) + [f"a small image ({small[0]} x {small[1]}): read from a copy enlarged twice. Sizes in pixels under \"fit\" and in the "
                                             "plots are the copy's; the pixel size and line widths here are the image's own"]
    else:
        o, fit = _read(image, contrast, scale, *a[1:])
    return (o, fit) if return_fit else o


def _read(image, contrast, scale, pool, out_dir, plots, mtf, aberrations, na, wavelengths_um, black_level, cached):
    t0 = time.time()
    path = str(image)
    fast = dict(plots=False, mtf=False, black_level=black_level)
    if cached:                                  # (for tests: both halves already run)
        a, b = cached
    elif pool is not None:
        fa, fb = pool.submit(_fit, path, contrast, scale, fast), pool.submit(_filter, path, contrast, black_level, 6)
        a, b = fa.result(), fb.result()
    else:
        a, b = _fit(path, contrast, scale, fast), _filter(path, contrast, black_level)
    r, pf, raw = (None, None, None) if isinstance(a, Exception) else a
    m = None if isinstance(b, Exception) else b
    if r is not None and (r["bar_sets_matched"] < 6 or r["coverage"] < 0.01) and m is None:     # (something else that has a few edges)
        r = pf = None
    why, other = [], None
    grade = "high"
    kw = {}                                     # what the final fit is to do differently
    how = "both agree"
    if r is None and m is None:
        if isinstance(a, FileNotFoundError) or isinstance(b, FileNotFoundError):
            raise FileNotFoundError(path)
        return {"image": Path(path).name, "result": None, "contrast_threshold": contrast, "limit_lp_per_mm": None, "limit_line_width_um": None,
                "contrast_crossing_lp_per_mm": None, "contrast_crossing_uncertainty": None, "limit_range": [None, None], "at_least": False, "pixel_size_um": None,
                "confidence": "none", "reasons": ["no USAF target found"], "checked": "neither found a target", "other_numbering": None,
                "sets_corrected_by_the_check": [], "rough_scale_given": scale, "notes": [], "seconds": round(time.time() - t0, 1), "elements": [], "fit": None}, None
    m_sure = m is not None and numbered(m)
    c = compare(r, pf, m) if r is not None and m is not None else None
    if m is None:
        how = "fit only"
        n_ok = r["bar_sets_matched"]
        grade = "high" if (scale or printed(r)) and n_ok >= 25 else "medium" if scale or printed(r) or (n_ok >= 25 and r["runner_up_score_ratio"] < 0.7) else "low"
        why.append("the matched filter found no numbered bar sets to check it with")
        if not scale and not printed(r):
            why.append("the group numbers rest on the layout alone")
    elif c is not None:
        if not scale and not c["shift"] and not printed(r) and not m_sure:
            grade = "medium"
            why.append("no printed group number could be read, so the numbers rest on the layout: --magnification and --camera-pixel settle them")
        if c["shift"] and not scale:
            sure = printed(r)
            if m_sure and not sure or (c["shift"] > 0 and not sure):
                # numbers read by the matched filter; or it reads coarser than the fit, though it leans to the finest
                kw["start"] = poses(m, (0,))
                how = "renumbered from the matched filter"
                grade = "medium" if m_sure else "low"
                if not kw["start"]:
                    kw = {}
            else:
                how = "same bar sets, other numbers"
                grade = "medium" if sure else "low"
            other = 12                          # (either way the answer kept is the coarser of the two)
    else:
        # different bar sets (or none from the fit): start the fit from the matched filter's
        pairs = (0,) if m_sure else (0, -1)
        if scale:
            d = math.log(m["pixel_size_um_fitted"] / scale) / math.log(4)
            n = round(d)
            # (px * 4 ** -n is the one near the scale given; n pairs finer numbers)
            pairs = (n,) if abs(d - n) * math.log(4) < math.log(1.45) else ()
        kw["start"] = poses(m, pairs) if pairs else []
        how = "started from the matched filter"
        grade = "medium" if scale or m_sure else "low"
        if not kw["start"]:
            if r is None:
                return _filter_only(path, m, scale, contrast, t0, out_dir if plots else None), None
            kw, how, grade = {}, "fit only", "low"
            why.append("the two methods found different bar sets")
        else:
            why.append("the first fit was on other bar sets")
            if grade == "low":
                other = -12

    # with a new start: fit, and compare again
    if kw.get("start"):
        a2 = _fit(path, contrast, scale, dict(fast, start=kw["start"]))
        ok = not isinstance(a2, Exception) and a2[0]["bar_sets_matched"] >= 4
        c2 = compare(a2[0], a2[1], m) if ok else None
        if c2 is None:
            if r is None or how == "started from the matched filter":
                return _filter_only(path, m, scale, contrast, t0, out_dir if plots else None), None
            kw = {}
            how, grade = "same bar sets, other numbers", "low"
        else:
            (r, pf, raw), c = a2, c2
            if other == -12 and c2["shift"] < 0:
                other = 12                      # (it took the coarser one)
            if printed(r) and grade == "low" and c2["shift"] == 0:
                grade = "medium"
            kw["start"] = [pf.pose]
    second = {}
    if c is not None:
        second = c["second"]
        rows = {(e["group"], e["element"]): e for e in r["elements"]}
        differ = [q for q, v in second.items() if v is not None and q[:2] in rows and rows[q[:2]][f"in_image_{q[2]}"]
                  and not v <= rows[q[:2]][f"contrast_{q[2]}"] + reg.SECOND_GAP]
        absent = any(e["in_image"] and not e["passes"] and all((e["group"], e["element"], t) not in second for t in "HV") for e in r["elements"])
        if differ or absent:
            kw["second"] = second
            kw.setdefault("start", [pf.pose])
    if kw or out_dir is not None or mtf or aberrations:
        final = _fit(path, contrast, scale, dict(kw, black_level=black_level, out_dir=out_dir, plots=plots and out_dir is not None, mtf=mtf, aberrations=aberrations, na=na,
                                                 wavelengths_um=wavelengths_um, scanline_csv=False))
        if not isinstance(final, Exception) and final[0]["bar_sets_matched"] >= 0.8 * r["bar_sets_matched"] \
                and abs(math.log(_px(final[0]) / _px(r))) < SAME:
            r, pf, raw = final
        elif isinstance(final, Exception):
            r["notes"].append(f"the last step failed: {final!r}")
    return _report(r, how, grade, why, other, contrast, scale, t0), (r, pf, raw)


def _crossing(r, contrast):
    """Where the contrast (the worse of the two directions) crosses the threshold, in lp/mm: between the limit element
    and the next one measured, on a straight line in log frequency. And how much that can move."""
    k = k_of(r["result"])
    v = {6 * e["group"] + e["element"] - 1: min(e["contrast_H"], e["contrast_V"]) for e in r["elements"]
         if e["in_image"] and e["located"] and not e["above_nyquist"] and not e.get("obscured") and not e.get("not_measurable")}
    if k is None:
        return None, None, v
    nxt = [q for q in sorted(v) if q > k and v[q] == v[q]]
    if k not in v or not nxt or nxt[0] > k + 2 or v[nxt[0]] >= contrast:
        return None, None, v
    n = nxt[0]
    slope = max((v[k] - v[n]) / (n - k), 1e-3)
    x = k + (v[k] - contrast) / slope
    w = 500.0 / 2 ** (k / 6) / _px(r)
    return 2 ** (x / 6), _tolerance(w) / slope / 6 * math.log(2) * 2 ** (x / 6), v


def _tolerance(w):
    """Twice the scatter of a measured contrast, for lines w px wide (from simulated images)."""
    return 0.01 if w > 3 else 0.024 if w > 1.6 else 0.05


def _range(r, contrast, v):
    """The coarsest and the finest element the limit could be, given how well a contrast is measured."""
    k = k_of(r["result"])
    if not v:
        return None
    out = []
    for sign in (1, -1):
        last = None
        for q in sorted(q for q in v if v[q] == v[q]):
            w = 500.0 / 2 ** (q / 6) / _px(r)
            if v[q] < contrast + sign * _tolerance(w) and (sign > 0 or k is None or q > k):
                break
            last = q
        out.append(last)
    lo, hi = out
    lo = k if lo is None or (k is not None and lo > k) else lo
    hi = k if hi is None or (k is not None and hi < k) else hi
    return lo, hi


def _covered(r, k, v, contrast):
    """Is the element that ends the limit hidden rather than unresolved? Blur lowers the contrast smoothly toward finer lines, so one that
    reads far below a finer one is covered (dirt, a scratch, an edge). Returns (that element, the finest the limit could be), or None."""
    fails = [q for q in sorted(v) if k is not None and q > k and v[q] == v[q]]
    if not fails:
        return None
    n = fails[0]
    finer = [q for q in fails if n < q <= n + 6]
    if not finer:
        return None
    b = max(finer, key=lambda q: v[q])
    if v[b] < 0.08 or v[b] - v[n] < max(0.06, 3 * _tolerance(500.0 / 2 ** (b / 6) / _px(r))):
        return None
    return n, b if v[b] >= contrast else b - 1


CLIFF = 0.12                            # a fall this much beyond the trend, from one element to the next, isn't blur (6 of 961 clean slides)


def _cliff(k, v, contrast):
    """The finest element the limit could be if the contrast had gone on falling as before, when it drops off a cliff right after the
    limit instead: neighbors differ by 12 % in line width, so blur can't do that, but a speck or an edge over the next one can."""
    if k is None or any(q not in v or v[q] != v[q] for q in (k - 2, k, k + 1)):
        return None
    slope = (v[k - 2] - v[k]) / 2
    if v[k] - v[k + 1] - slope <= CLIFF:
        return None
    return k + min(6, math.ceil((v[k] - contrast) / max(slope, 0.03)))


def _veiled(k, v):
    """Is the limit set by shade or stray light rather than by blur? Blur takes most of the contrast within an octave of the limit;
    a veil lowers it for wide and fine bars alike, so that it hardly falls there."""
    octave = [v[q] for q in (k + 5, k + 6, k + 7) if q in v and v[q] == v[q]] if k is not None else []
    return bool(octave) and k in v and v[k] == v[k] and v[k] > 0 and sum(octave) / len(octave) > 0.6 * v[k]


def _report(r, how, grade, why, other, contrast, scale, t0):
    k = k_of(r["result"])
    lp, dlp, v = _crossing(r, contrast)
    lo, hi = _range(r, contrast, v) or (k, k)
    if k is None:
        grade = "low"
        why.append("no element clearly reaches the contrast threshold" if hi is not None else "no element reaches the contrast threshold")
    elif len(again := [q for q in v if q > k and v[q] >= contrast]) >= 2:      # stray light, or a halo: the contrast fades slowly
        hi = max(hi, *again)
        grade = "medium" if grade == "high" else grade
        why.append(f"no sharp limit: after the first element that fails, finer ones pass again, up to {name_of(max(again))}")
    elif lo is not None and hi - lo >= 3:
        grade = "medium" if grade == "high" else grade
        why.append(f"the contrast stays close to the threshold from {name_of(lo)} to {name_of(hi)}")
    hidden = _covered(r, k, v, contrast)
    if hidden:
        hi = max(hi, hidden[1])
        grade = "medium" if grade == "high" else grade
        why.append(f"{name_of(hidden[0])}, where the limit ends, reads far less than finer elements: something may cover it, and the limit may be finer")
    far = _cliff(k, v, contrast)
    if far is not None:
        hi = max(hi, far)
        grade = "medium" if grade == "high" else grade
        if not hidden:
            m = next((float(x.group(1)) for x in (re.match(r"([\d.]+) % of pixels are at full scale", n) for n in r["notes"]) if x), 0)
            why.append(f"the contrast drops at once from {name_of(k)} to {name_of(k + 1)}, faster than blur can: "
                       + (f"the image is overexposed ({m:.0f} % of the pixels are fully white), so the bars run together; with less light" if m >= 2 else
                          "something may cover the finer elements, and") + " the limit may be finer")
    fails = [q for q in sorted(v) if k is not None and q > k and v[q] == v[q]]
    if fails and fails[0] > k + 1:                      # cut by the frame, or hidden: the limit can be any of those between
        hi = max(hi, fails[0] - 1)
        if fails[0] > k + 2:
            grade = "medium" if grade == "high" else grade
            why.append(f"nothing between {name_of(k)}, which passes, and {name_of(fails[0])}, which fails, could be measured: the limit is somewhere from {name_of(k)} to {name_of(fails[0] - 1)}")
    if _veiled(k, v):
        grade = "medium" if grade == "high" else grade
        why.append("the contrast hardly falls past the limit: shade or stray light lowers it, not only blur, so the optics may resolve finer lines")
    # nothing finer was measured: the slide ends, the frame cuts it off, or the pixels are too large
    at_least = k is not None and not any(q > k for q in v)
    if other and grade == "low":
        why.append("the group numbers could be 2 off (the slide looks the same every two groups): give --magnification and --camera-pixel to settle it")
    changed = [f"G{e['group']}E{e['element']} {t}" for e in r["elements"] for t in "HV" if e.get(f"from_second_{t}")]
    out = {
        "image": r["image"], "result": r["result"], "contrast_threshold": contrast,
        "limit_lp_per_mm": r["limit_lp_per_mm"], "limit_line_width_um": round(500.0 / r["limit_lp_per_mm"], 4) if r["limit_lp_per_mm"] else None,
        "contrast_crossing_lp_per_mm": round(lp, 3) if lp else None, "contrast_crossing_uncertainty": round(dlp, 3) if dlp else None,
        "limit_range": [name_of(lo), name_of(hi)], "at_least": at_least, "pixel_size_um": _px(r), "confidence": grade, "reasons": why, "checked": how,
        "other_numbering": name_of(k + other) if other and grade == "low" and k is not None else None,
        "sets_corrected_by_the_check": changed, "rough_scale_given": scale, "notes": r["notes"], "seconds": round(time.time() - t0, 1),
        "elements": [{x: e.get(x) for x in ("group", "element", "lp_per_mm", "line_width_um", "line_width_px", "contrast_H", "contrast_V", "in_image", "passes")}
                     for e in r["elements"]],
        "fit": {x: v_ for x, v_ in r.items() if x not in ("elements", "log", "notes", "image")},
    }
    return out


def _filter_only(path, m, scale, contrast, t0, out_dir=None):
    """The fit fails where a slide's layout differs from the template: the matched filter's own reading, renumbered to
    the scale if there is one."""
    n = 0
    if scale:
        n = round(math.log(m["pixel_size_um_fitted"] / scale) / math.log(4))
    q = m["result"]
    k = 6 * q["group"] + q["element"] - 1 + 12 * n if q else None
    px = m["pixel_size_um_fitted"] / 4.0 ** n
    sure = bool(scale) or numbered(m)
    E = [{"group": (e["k"] + 12 * n) // 6, "element": e["k"] % 6 + 1, "lp_per_mm": round(2 ** ((e["k"] + 12 * n) / 6), 4),
          "line_width_um": round(500 / 2 ** ((e["k"] + 12 * n) / 6), 4), "line_width_px": e["line_width_px"], "contrast_H": e["contrast_H"],
          "contrast_V": e["contrast_V"], "in_image": not e.get("cut_off"), "located": True, "above_nyquist": e["line_width_px"] < 1.0,
          "obscured": bool(e.get("obscured")), "passes": e["passes"]} for e in m["elements"]]
    r = {"image": Path(path).name, "result": name_of(k), "limit_lp_per_mm": round(2.0 ** (k / 6), 4) if k is not None else None,
         "pixel_size_um_from_bars": round(px, 5), "notes": m["notes"], "elements": E}
    o = _report(r, "matched filter only", "medium" if sure else "low", ["the ideal slide could not be fitted (its layout may differ, or part of it is damaged)"],
                None if sure else -12, contrast, scale, t0)
    if out_dir is not None and n == 0:              # (its figures carry its own numbers)
        stem = str(Path(out_dir) / Path(path).stem)
        mf.save_overlay(mf.load_gray(Path(path)), m, Path(stem + "_overlay.png"))
        mf.save_ctf_plot(m, Path(stem + "_ctf.png"), f"{Path(path).name} - CTF")
    return dict(o, fit=None)


# ---------------------------------------------------------------------------------------------------------------------
# command line
# ---------------------------------------------------------------------------------------------------------------------
def describe(o):
    L = []
    if o["result"]:
        L.append(f"  limit        {o['result']}{' or finer' if o['at_least'] else ''}: {o['limit_lp_per_mm']:.4g} lp/mm, lines of {o['limit_line_width_um']:.4g} um (at {100 * o['contrast_threshold']:.0f} % contrast)")
        if o["at_least"]:
            L.append("               (the finest element that could be measured passes: the real limit may be finer)")
        if o["contrast_crossing_lp_per_mm"]:
            L.append(f"  crossing     {o['contrast_crossing_lp_per_mm']:.4g} +/- {o['contrast_crossing_uncertainty']:.2g} lp/mm, between elements")
        lo, hi = o["limit_range"]
        if lo != hi:
            L.append(f"  range        {lo} to {hi}: elements this close to the threshold can fall on either side")
    else:
        L.append("  limit        none")
    if o["pixel_size_um"]:
        L.append(f"  pixel size   {o['pixel_size_um']:.5g} um")
    L.append(f"  confidence   {o['confidence']} ({o['checked']})" + "".join(f"\n               - {t}" for t in o["reasons"]))
    if o["other_numbering"]:
        L.append(f"  otherwise    {o['other_numbering']}")
    if o["sets_corrected_by_the_check"]:
        L.append(f"  corrected    {len(o['sets_corrected_by_the_check'])} bar sets by the check")
    return "\n".join(L)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Reads the resolution limit from an image of a USAF 1951 target.")
    ap.add_argument("images", nargs="+", help="image files or folders")
    ap.add_argument("--magnification", type=float, help="nominal magnification, with --camera-pixel (both roughly): settles the group numbers")
    ap.add_argument("--camera-pixel", type=float, help="the camera's pixel size in um")
    ap.add_argument("--pixel-size", type=float, help="instead of those two: um per pixel at the sample, roughly")
    ap.add_argument("--contrast", type=float, default=0.2, help="contrast threshold (default 0.2)")
    ap.add_argument("--out", default="usaf_results", help="folder for the results (default: usaf_results)")
    ap.add_argument("--no-plots", action="store_true")
    ap.add_argument("--no-mtf", action="store_true", help="skip the PSF and MTF")
    ap.add_argument("--aberrations", action="store_true", help="fit the lens's aberrations too (a few minutes)")
    ap.add_argument("--na", type=float, help="the objective's numerical aperture, for the aberrations")
    ap.add_argument("--wavelengths", type=float, nargs="+", default=[0.47, 0.55, 0.63], help="for the aberrations, in um")
    a = ap.parse_args(argv)
    if bool(a.magnification) != bool(a.camera_pixel):
        ap.error("--magnification and --camera-pixel go together")
    scale = a.camera_pixel / a.magnification if a.magnification else a.pixel_size
    files = []
    for p in map(Path, a.images):
        files += sorted(q for q in p.iterdir() if q.suffix.lower() in IMAGES) if p.is_dir() else [p]
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    bad = 0
    with ProcessPoolExecutor(2) as pool:
        for p in files:
            print(p.name, flush=True)
            if not p.exists():
                print("  no such file")
                bad += 1
                continue
            try:
                mf.load_gray(p)
            except Exception:
                print("  not an image that can be read")
                bad += 1
                continue
            o = read(p, a.contrast, scale, pool, out, not a.no_plots, not a.no_mtf, a.aberrations, a.na, tuple(a.wavelengths))
            (out / f"{p.stem}_usaf.json").write_text(json.dumps(o, indent=1, default=float))
            print(describe(o), flush=True)
            bad += o["result"] is None
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
