"""
Read the printed group numbers of a USAF 1951 slide to settle which groups are in view.

The bar sets alone fix the group numbers only up to steps of 2 groups: every group pair is
an exact 1/4-scale copy of the pair around it, so groups (g, g+1) and (g-2, g-1) look the
same apart from the digits printed next to them. Usually the finest visible pair is taken
as the slide's finest, but slides end at different groups (7 on the standard slide, 9 on
high-resolution ones), so the printed numbers are the only way to tell.

Method, for every group pair with enough detected elements:
  1. Map the slide layout (generate_usaf_target.pair_block) onto the image with affine fits
     to the detected bar-set centers. The map includes rotation and mirroring, so everything
     sampled through it comes out upright and unmirrored. On an image turned by 90 degrees
     the bars that look horizontal are the slide's vertical ones; which way round the bar
     sets correspond is decided once per image, by which assignment the layout fits better.
     The layout is exact only locally, so each printed number gets its own fit to its
     nearest bar sets.
  2. Reference digits: the pair's element numbers (1-6, known from the layout). Real slides
     place and size the numbers a little differently from the layout, so each number is
     searched for as a digit-shaped blob (not a bar, not the square, not touching the edge
     of the search box) near its layout position, and only blobs that sit at the same
     offset from their layout position as most other numbers of the same column are kept.
     They share the group numbers' font, blur, exposure and sampling.
  3. Each group number is found the same way: the blob near its layout position that is
     taller than every element number of its column and is not one of them. It is compared
     with the reference digit each hypothesis predicts, scaled to the same height. Because
     of the self-similarity the search box is the same under every hypothesis; only the
     digit looked for differs.

Only digits 1-6 have references, so a group number is used only when at least two
hypotheses predict a digit in 1-6 for it.
"""
from __future__ import annotations

import math
from functools import lru_cache

import numpy as np
from scipy import ndimage, signal

import generate_usaf_target as gen

MIN_REF_PX = 9.0           # smallest element-number height (px) usable as a reference digit
MIN_GROUP_PX = 9.0         # smallest group-number height (px) worth searching for
SAMPLES_PER_H = 28         # samples per layout element-number height
MAX_FIT_ERR = 0.8          # local layout-fit error allowed, in line widths
NEAREST_ELEMENTS = 3       # elements (H + V bar sets each) a number's local map is fitted to
MIN_TRANSPOSE_RATIO = 1.5  # one bar-set assignment must fit this much better than the other
DIGIT_SIZE = (0.5, 1.7)    # real / layout element-number height accepted
MAX_FILL = 0.85            # blobs filling more of their box than this are bars or squares
MAX_ELONGATION = 3.0       # ... and so are blobs longer than this times their width
OFFSET_TOL = 0.3           # column offset agreement, in layout number heights
MIN_COLUMN_AGREE = 3       # element numbers that must agree on their column's offset
GROUP_MIN_TALLER = 0.85    # a group number is at least this tall relative to its column's largest number
SIZES = (0.92, 1.0, 1.08)  # reference height / group-number height, searched
MIN_SCORE = 0.75           # a printed number votes only if its best match scores this ...
MIN_LEAD = 0.10            # ... and leads the next hypothesis by this much
MIN_VOTES = 2              # votes the winning hypothesis needs
# With one group pair in view nothing else can test the group number, so a single printed
# number decides, but only when it reads very clearly:
SINGLE_SCORE = 0.85        # best match at least this ...
SINGLE_LEAD = 0.18         # ... and this far ahead of every other digit


@lru_cache(maxsize=64)
def _pair_layout(g: int):
    """Bar-set centers and printed numbers of pair (g, g+1), in slide µm."""
    blk = gen.pair_block(g, True, None)
    centers = {}
    for e in blk.elements:
        hr, vr = e.h_lines, e.v_lines
        centers[(e.group, e.element)] = (((hr.x0 + hr.x1) / 2, (hr.y0 + hr.y1) / 2),
                                         ((vr.x0 + vr.x1) / 2, (vr.y0 + vr.y1) / 2))
    # construction order in gen._pair_layout: left label g, elements g:2-6, right label g+1,
    # elements (g+1):1-6, corner label g, corner element g:1
    roles = ([("group", 0, "L")] + [("elem", e, "L") for e in range(2, 7)] + [("group", 1, "R")]
             + [("elem", e, "R") for e in range(1, 7)] + [("group", 0, "C"), ("elem", 1, "C")])
    if len(blk.texts) != len(roles):
        raise RuntimeError("unexpected slide layout from generate_usaf_target")
    texts = []
    for t, (kind, val, col) in zip(blk.texts, roles):
        if kind == "elem" and t.text != str(val):
            raise RuntimeError("unexpected element-number order in the slide layout")
        texts.append((kind, val, col, t))   # group: val = offset (0 -> g, 1 -> g+1)
    return centers, texts


def _fit_affine(src: np.ndarray, dst: np.ndarray, weights: np.ndarray) -> np.ndarray:
    P = np.hstack([src, np.ones((len(src), 1))])
    sw = np.sqrt(weights)[:, None]
    A, *_ = np.linalg.lstsq(P * sw, dst * sw, rcond=None)
    return A                                        # (3, 2): [x, y, 1] @ A -> (x_px, y_px)


def _fit_err(src, dst, A) -> float:
    return float(np.sqrt(np.mean(np.sum((np.hstack([src, np.ones((len(src), 1))]) @ A - dst) ** 2, 1))))


def _sample(img: np.ndarray, A: np.ndarray, u0, u1, v0, v1, step):
    """
    Image sampled through map A on a grid over slide coordinates [u0,u1]x[v0,v1], and the
    image coordinates of every sample with a mask of those off the image; or (None, None).
    """
    nx, ny = int((u1 - u0) / step) + 1, int((v1 - v0) / step) + 1
    if nx < 4 or ny < 4 or nx * ny > 400_000:
        return None, None
    U, V = np.meshgrid(u0 + step * np.arange(nx), v0 + step * np.arange(ny))
    with np.errstate(all="ignore"):
        xy = np.stack([U.ravel(), V.ravel(), np.ones(U.size)], 1) @ A
    if not np.all(np.isfinite(xy)):
        return None, None
    x, y = xy[:, 0], xy[:, 1]
    outside = (x < 0) | (y < 0) | (x > img.shape[1] - 1) | (y > img.shape[0] - 1)
    if outside.mean() > 0.6:
        return None, None
    a = ndimage.map_coordinates(img, [y, x], order=1, mode="nearest").reshape(ny, nx)
    return a, (x.reshape(ny, nx), y.reshape(ny, nx), outside.reshape(ny, nx))


def _clean(a: np.ndarray, xy, bar_sets: np.ndarray, h_samples: float) -> tuple[np.ndarray, np.ndarray]:
    """
    Background-free box (uneven illumination removed by a gray opening wider than a digit)
    and a mask of the detected bar sets (each a 5w square, axis-aligned in the image, with a
    small margin), which must not take part in the digit search.
    """
    size = max(5, int(1.6 * h_samples)) | 1
    a = a - ndimage.grey_opening(a, size=(size, size))
    x, y, outside = xy
    bars = outside.copy()                           # off the image: treated like a bar set
    for bx, by, bw in bar_sets:
        r = 2.8 * bw
        bars |= (np.abs(x - bx) < r) & (np.abs(y - by) < r)
    return a, bars


def _blobs(a: np.ndarray, bars: np.ndarray, u0: float, v0: float, step: float,
           h_min: float, h_max: float) -> list[dict]:
    """
    Digit-shaped blobs in a cleaned box: bright (after polarity) connected regions off the
    bar sets that do not touch the box edge, are not solid (squares, leftover bar ends) or
    long and thin, and are of a plausible digit height. Positions in slide µm.
    """
    free = a[~bars]
    if free.size < 16:
        return []
    lo, top = np.percentile(free, 10), np.percentile(free, 99.5)
    if top - lo <= 0:
        return []
    mask = (a > lo + 0.5 * (top - lo)) & ~bars
    lab, n = ndimage.label(mask)
    ny, nx = a.shape
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        if sl[0].start == 0 or sl[1].start == 0 or sl[0].stop >= ny or sl[1].stop >= nx:
            continue
        # a blob that touches the bar mask may be a cut-off bar end, or a digit cut by it
        grown = ndimage.binary_dilation(lab[sl] == i)
        if np.any(grown & bars[sl]):
            continue
        m = lab[sl] == i
        bh, bw = m.shape
        if not h_min <= bh * step <= h_max:
            continue
        if m.sum() / float(bh * bw) > MAX_FILL or max(bh, bw) > MAX_ELONGATION * min(bh, bw):
            continue
        r0, r1, c0, c1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        out.append({"u": u0 + step * (c0 + c1 - 1) / 2, "v": v0 + step * (r0 + r1 - 1) / 2,
                    "top": v0 + step * r0, "bottom": v0 + step * r1, "h": bh * step,
                    "box": (r0, r1, c0, c1)})
    return out


def _crop(a: np.ndarray, box) -> np.ndarray:
    r0, r1, c0, c1 = box
    m = max(1, (r1 - r0) // 10)                     # keep a little background around it
    c = a[max(0, r0 - m):r1 + m, max(0, c0 - m):c1 + m]
    return np.clip(c, 0, None)


def _ncc_max(window: np.ndarray, tmpl: np.ndarray) -> float:
    """Best normalized cross-correlation of tmpl anywhere inside window."""
    th, tw = tmpl.shape
    if th > window.shape[0] or tw > window.shape[1]:
        return -1.0
    t = tmpl - tmpl.mean()
    tn = math.sqrt(float(np.sum(t * t)))
    if tn == 0:
        return -1.0
    num = signal.correlate(window, t, mode="valid", method="fft")
    c1 = np.cumsum(np.cumsum(np.pad(window, ((1, 0), (1, 0))), 0), 1)
    c2 = np.cumsum(np.cumsum(np.pad(window * window, ((1, 0), (1, 0))), 0), 1)
    def box(c):
        return c[th:, tw:] - c[:-th, tw:] - c[th:, :-tw] + c[:-th, :-tw]
    n = th * tw
    var = box(c2) - box(c1) ** 2 / n
    den = np.sqrt(np.maximum(var, 1e-9)) * tn
    return float(np.max(num / den))


def _binary_glyph(crop: np.ndarray, height: float) -> tuple[np.ndarray, float]:
    """Glyph scaled to `height` samples (digit height; crops carry ~10 % margin top and
    bottom), thresholded at half its peak, and its stroke half-width in samples."""
    z = 1.2 * height / crop.shape[0]
    g = ndimage.zoom(crop, z, order=1)
    m = g > 0.5 * g.max()
    dt = ndimage.distance_transform_edt(m)
    return m, float(np.percentile(dt[m], 95)) if m.any() else 0.0


def _glyph_score(win: np.ndarray, ref: np.ndarray, target_h: float) -> float:
    """
    Best match of a reference digit to a group number, at equal height and equal stroke
    weight: slides print group numbers in a bolder weight than element numbers, so both
    are binarized and the bolder one is thinned to the other's stroke width first.
    """
    H = 40.0
    gm, gs = _binary_glyph(win, H)
    if not gm.any():
        return -1.0
    best = -1.0
    for s in SIZES:
        rm, rs = _binary_glyph(ref, H * s)
        if not rm.any():
            continue
        a, b = gm, rm
        if gs > rs + 0.5:
            a = ndimage.distance_transform_edt(gm) > gs - rs
        elif rs > gs + 0.5:
            b = ndimage.distance_transform_edt(rm) > rs - gs
        a = ndimage.gaussian_filter(a.astype(float), 1.0)
        b = ndimage.gaussian_filter(b.astype(float), 1.0)
        pad = int(0.25 * H)
        best = max(best, _ncc_max(np.pad(a, pad), b))
    return best


def _pair_fits(pairs: dict, swap: bool):
    """Per pair: layout and image points of the non-corner bar sets, and their line widths."""
    out = {}
    for g, items in pairs.items():
        centers, _ = _pair_layout(g)
        src, dst, ws = [], [], []
        for gg, el, e in items:
            hc, vc = centers[(gg, el)]
            a, b = (e.v, e.h) if swap else (e.h, e.v)
            src += [hc, vc]
            dst += [(a.x, a.y), (b.x, b.y)]
            ws += [e.h.w, e.h.w]
        out[g] = (np.array(src), np.array(dst), np.array(ws))
    return out


def read_group_numbers(img: np.ndarray, elements, K0: int, polarity: float,
                       candidates: list[int], single: bool = False, turned: bool | None = None) -> dict:
    """
    Score each candidate K0 (group/element index offset: k = K0 + r) by the printed group
    numbers. `elements` carry relative indices r and detected H/V bar-set centers (.h/.v
    with .x, .y, .w in image px). Candidates must differ from K0 by multiples of 12.
    Returns {"best": K0 or None, "readable": n, "votes": {...}, ...}.
    single=True (only one group pair in view, so nothing else can test the group number):
    one very clear reading (SINGLE_SCORE, SINGLE_LEAD) with none against decides. Every other
    hypothesis must then be ruled out or predict a digit the slide offers no reference for.
    turned: whether the image's H and V sets are swapped, if the caller knows (used when the fits here can't tell).
    """
    img = np.asarray(img, dtype=np.float64)
    empty = {"best": None, "readable": 0, "votes": {f"{(K - K0) // 6:+d} groups": 0 for K in candidates},
             "references": {}, "readings": [], "transposed": None}

    def k_to_ge(k: int) -> tuple[int, int]:        # same index convention as usaf_reader
        return k // 6, k % 6 + 1

    pairs: dict[int, list] = {}
    bar_sets = []
    for e in elements:
        for s in (e.h, e.v):
            if s is not None:
                bar_sets.append((s.x, s.y, s.w))
        if not e.detected or e.h is None or e.v is None:
            continue
        g, el = k_to_ge(K0 + e.r)
        if el == 1 and g % 2 == 0:
            continue                                # corner element: placed differently on real slides
        pairs.setdefault(g - (g % 2), []).append((g, el, e))
    pairs = {g: it for g, it in pairs.items() if len(it) >= NEAREST_ELEMENTS}
    bar_sets = np.array(bar_sets) if bar_sets else np.zeros((0, 3))
    if not pairs:
        return empty

    # which image bar set is the slide's horizontal-line set (differs on 90-degree turns):
    # the assignment the layout fits better, summed over all pairs in line widths
    cost = {}
    for swap in (False, True):
        tot = 0.0
        for src, dst, ws in _pair_fits(pairs, swap).values():
            tot += _fit_err(src, dst, _fit_affine(src, dst, np.ones(len(src)))) / float(np.median(ws))
        cost[swap] = tot
    lo_, hi_ = sorted(cost.values())
    if hi_ < MIN_TRANSPOSE_RATIO * lo_ and turned is None:
        out = dict(empty)
        out["transposed"] = "undecided"
        return out
    swap = cost[True] < cost[False] if hi_ >= MIN_TRANSPOSE_RATIO * lo_ else turned
    fits = _pair_fits(pairs, swap)

    refs: dict[int, list[np.ndarray]] = {}
    groups = []                    # (pair g under K0, offset, glyph crop, glyph height in samples)
    for g in sorted(pairs):
        src, dst, ws = fits[g]
        centers, texts = _pair_layout(g)

        def local_map(t):
            width = gen.LABEL_WIDTH / gen.LABEL_HEIGHT * t.height * len(t.text)
            at = np.array([t.x + width / 2, t.y + t.height / 2])
            near = np.argsort(np.sum((src - at) ** 2, 1))[:2 * NEAREST_ELEMENTS]
            A = _fit_affine(src[near], dst[near], np.ones(len(near)))
            err = _fit_err(src[near], dst[near], A)
            if not np.isfinite(err) or err > MAX_FIT_ERR * float(np.median(ws[near])):
                return None, width, at
            return A, width, at

        # element numbers: digit-shaped blobs near the layout position, per column
        cols: dict[str, list] = {}
        for kind, val, col, t in texts:
            if kind != "elem" or col == "C":
                continue
            A, width, at = local_map(t)
            if A is None:
                continue
            h = t.height
            if h * math.sqrt(abs(np.linalg.det(A[:2]))) < MIN_REF_PX:
                continue
            step = h / SAMPLES_PER_H
            u0, v0 = t.x - 1.2 * h, t.y - 0.6 * h
            a, xy = _sample(img, A, u0, t.x + width + 1.2 * h, v0, t.y + 1.6 * h, step)
            if a is None:
                continue
            a, bars = _clean(polarity * a, xy, bar_sets, SAMPLES_PER_H)
            for b in _blobs(a, bars, u0, v0, step, DIGIT_SIZE[0] * h, DIGIT_SIZE[1] * h):
                cols.setdefault(col, []).append(
                    {"digit": val, "du": b["u"] - at[0], "dv": b["v"] - at[1], "D": b["h"], "h": h,
                     "hr": b["h"] / h, "crop": _crop(a, b["box"]), "u": b["u"], "v": b["v"]})
        col_height = {}            # tallest accepted element number, per column (µm)
        used = []                  # positions of accepted element numbers (slide µm)
        for col, cands in cols.items():
            best = []
            for c in cands:        # the placement most numbers of this column agree on
                agree = {}
                for o in cands:
                    # sizes: printed numbers either shrink with the elements (as in the layout)
                    # or stay one size down the column (as on some real slides), or in between
                    L = o["h"] / c["h"]
                    ratio = o["D"] / c["D"]
                    tol = OFFSET_TOL * max(o["D"], c["D"]) / 0.6
                    if (0.8 * min(1.0, L) <= ratio <= 1.25 * max(1.0, L)
                            and abs(o["du"] - c["du"]) < tol and abs(o["dv"] - c["dv"]) < tol):
                        d = abs(o["du"] - c["du"]) + abs(o["dv"] - c["dv"])
                        if o["digit"] not in agree or d < agree[o["digit"]][0]:
                            agree[o["digit"]] = (d, o)
                if len(agree) > len(best):
                    best = [o for _, o in agree.values()]
            if len(best) < MIN_COLUMN_AGREE:
                continue
            col_height[col] = max(o["D"] for o in best)      # tallest element number (µm)
            for o in best:
                refs.setdefault(o["digit"], []).append(o["crop"])
                used.append((o["u"], o["v"]))

        # group numbers: the digit-shaped blob nearest the layout position that lies wholly
        # above its column's first element (so it can't be an element number), is about as
        # tall as the column's largest element number or taller, and is not one of them
        for kind, val, col, t in texts:
            if kind != "group" or col == "C" or col not in col_height:
                continue
            A, width, at = local_map(t)
            if A is None:
                continue
            H = t.height
            if H * math.sqrt(abs(np.linalg.det(A[:2]))) < MIN_GROUP_PX:
                continue
            gcol = g if col == "L" else g + 1
            first = 2 if col == "L" else 1
            col_top = min(c[1] for c in centers[(gcol, first)]) - 2.5 * gen.line_width_um(gcol, first)
            min_h = GROUP_MIN_TALLER * col_height[col]
            step = H / SAMPLES_PER_H
            u0, v0 = t.x - 1.5 * H, t.y - 1.5 * H
            a, xy = _sample(img, A, u0, t.x + width + 1.5 * H, v0, t.y + 2.0 * H, step)
            if a is None:
                continue
            a, bars = _clean(polarity * a, xy, bar_sets, SAMPLES_PER_H)
            ok = []
            for b in _blobs(a, bars, u0, v0, step, min_h, 3.0 * min_h):
                if b["bottom"] > col_top + 0.15 * H:
                    continue
                if any(abs(b["u"] - uu) < 0.5 * H and abs(b["v"] - vv) < 0.5 * H for uu, vv in used):
                    continue
                ok.append((math.hypot(b["u"] - at[0], b["v"] - at[1]), b))
            if not ok:
                continue
            b = min(ok, key=lambda x: x[0])[1]
            groups.append((g, val, _crop(a, b["box"]), b["h"] / step))

    def digit_score(digit: int, crop: np.ndarray, gh: float) -> float | None:
        rs = refs.get(digit, [])
        if not rs:
            return None
        return max(_glyph_score(crop, r, gh) for r in rs)

    # every group number is read against every reference digit found on the slide, not only
    # the digits the hypotheses predict: it counts only when it reads clearly as one digit
    # (good score, clearly ahead of every other digit). A blurred number that half-matches
    # several digits therefore never votes.
    readings = []
    for g, off, crop, gh in groups:
        pred = {K: g + off + (K - K0) // 6 for K in candidates}   # digit each hypothesis predicts
        if not any(d in refs for d in pred.values()):
            continue
        sc = {d: digit_score(d, crop, gh) for d in sorted(refs)}
        order = sorted(sc, key=sc.get, reverse=True)
        r = {"label": g + off, "digit_scores": sc, "pred": pred, "vote": None, "read": None,
             "nine": max((_glyph_score(crop, np.rot90(c, 2), gh) for c in refs.get(6, [])), default=None)}
        if len(order) >= 2 and sc[order[0]] >= MIN_SCORE and sc[order[0]] - sc[order[1]] >= MIN_LEAD:
            r["read"] = order[0]
            r["very_clear"] = bool(sc[order[0]] >= SINGLE_SCORE and sc[order[0]] - sc[order[1]] >= SINGLE_LEAD)
        readings.append(r)

    # a clear reading votes for the hypothesis that predicts that digit, and rules out every
    # hypothesis that predicts another digit we have references for. A clear reading that no
    # hypothesis predicts counts against all of them. A hypothesis wins with at least
    # MIN_VOTES votes, none against it, and every other hypothesis ruled out at least once.
    votes = []
    for r in readings:
        if r["read"] is None:
            continue
        win = [K for K, d in r["pred"].items() if d == r["read"]]
        lost = {K for K, d in r["pred"].items() if d != r["read"] and d in refs}
        r["vote"] = win[0] if win else "none"
        votes.append((r["vote"], lost))
    best = None
    for c in candidates:
        mine = [lost for win, lost in votes if win == c]
        against = [win for win, _ in votes if win != c]
        ruled_out = set().union(*mine) if mine else set()
        if len(mine) >= MIN_VOTES and not against and ruled_out >= set(candidates) - {c}:
            best = c
    decided_by = "votes" if best is not None else None
    if best is None and single:
        clear = [r for r in readings if r["read"] is not None]
        if len(clear) == 1 and clear[0].get("very_clear") and clear[0]["vote"] not in (None, "none"):
            r = clear[0]
            c = r["vote"]
            untestable = {K for K, d in r["pred"].items() if d not in refs}
            lost = {K for K, d in r["pred"].items() if d != r["read"] and d in refs}
            if lost | untestable >= set(candidates) - {c} and lost:
                best, decided_by = c, "one very clear reading"

    def hyp(K):
        return f"{(K - K0) // 6:+d} groups"
    out_read = [{"group_under_K0": r["label"],
                 "predicted": {hyp(K): d for K, d in r["pred"].items()},
                 "digit_scores": {str(d): round(v, 3) for d, v in r["digit_scores"].items()},
                 "nine_score": None if r["nine"] is None else round(r["nine"], 3),   # a 9 is a 6 upside down
                 "read_as": r["read"],
                 "very_clear": bool(r.get("very_clear")),
                 "vote": None if r["vote"] is None else ("none of them" if r["vote"] == "none" else hyp(r["vote"]))}
                for r in readings]
    return {"best": best, "decided_by": decided_by,
            "readable": sum(1 for r in readings if r["read"] is not None),
            "votes": {hyp(K): sum(1 for w, _ in votes if w == K) for K in candidates},
            "references": {str(k): len(v) for k, v in sorted(refs.items())}, "readings": out_read,
            "transposed": bool(swap)}


# --------------------------------------------------------------------------------------------------
# when the votes don't decide: clear readings plus clear mismatches (used by both readers)
# --------------------------------------------------------------------------------------------------

DIGIT_MISMATCH = 0.60       # a group number scoring below this against a predicted digit is not that digit
DIGIT_SURE = (0.95, 0.10)   # a reading this good, this far ahead, also rules out digits with no reference


# What a score says about a digit: ln(how often the right digit scores this / how often a wrong one does), from 5,150
# scores on the two benchmark sets of 500 images. The right digit scores above 0.95 nine times in ten, a wrong one
# once in 1,500. (The slope below 0.7 is flat, and the top is capped: no single number decides against two others.)
EVIDENCE_SCORE = (0.72, 0.775, 0.825, 0.875, 0.925, 0.96)
EVIDENCE = (-3.3, -0.9, 0.3, 0.6, 1.5, 5.0)
EVIDENCE_LEAD = 1.2         # the numbering must lead every other by this much
EVIDENCE_CLEAR = 0.03       # a number whose two best predicted digits score within this says nothing: it looks like both
BY_EVIDENCE = "all digit scores together"


def shift_by_evidence(dg: dict) -> tuple:
    """Weigh every score of a digit that a numbering predicts. The layout already fixes whether a group is odd or even, so
    a 6 that looks a little like a 5 is no doubt: only the 4 and the 2 compete with it. Returns (shift, how) or (None, None)."""
    total = {}
    for r in dg["readings"]:
        top = sorted((r["digit_scores"][str(d)] for d in r["predicted"].values() if str(d) in r["digit_scores"]), reverse=True)
        if len(top) >= 2 and top[0] >= EVIDENCE_SCORE[1] and top[0] - top[1] < EVIDENCE_CLEAR:
            continue
        for key in dg["votes"]:
            d = str(r["predicted"].get(key))
            if d in r["digit_scores"]:
                total[key] = total.get(key, 0.0) + float(np.interp(r["digit_scores"][d], EVIDENCE_SCORE, EVIDENCE))
    if not total:
        return None, None
    best = max(total, key=total.get)
    others = [total.get(key, 0.0) for key in dg["votes"] if key != best]
    if total[best] < EVIDENCE_LEAD or (others and total[best] - max(others) < EVIDENCE_LEAD):
        return None, None
    return int(best.split()[0]), BY_EVIDENCE


def shift_with_mismatches(dg: dict) -> tuple:
    """The digit reader needs two clear readings. Past group 6 that is often impossible: the slide prints
    element numbers 1-6 only, so a 7, 8 or 9 has no reference digit and never reads clearly. But it is still
    clearly not the 5 (or 3) another numbering predicts there: legible group numbers score 0.85 or more
    against their own digit, and below DIGIT_MISMATCH against a wrong one. And a reading that is all but
    certain (DIGIT_SURE) rules out a numbering that predicts any other digit there, 7-9 included. So a numbering is also ruled out
    by a group number that clearly isn't the digit it predicts. A shift wins with at least one clear reading
    for it and none for any other, every other shift ruled out, and two pieces of evidence in all."""
    sh = lambda key: int(key.split()[0])
    shifts = [sh(k) for k in dg["votes"]]
    pos, ruled, evidence = {}, {}, 0
    for r in dg["readings"]:
        sc = {int(k): v for k, v in r["digit_scores"].items()}
        top = sorted(sc.values(), reverse=True)
        sure = r["read_as"] is not None and len(top) >= 2 and top[0] >= DIGIT_SURE[0] \
            and top[0] - top[1] >= DIGIT_SURE[1]
        used = False
        for key, d in r["predicted"].items():
            if r["read_as"] is not None:
                if d == r["read_as"]:
                    pos[sh(key)] = pos.get(sh(key), 0) + 1
                    used = True
                elif d in sc or sure:
                    ruled.setdefault(sh(key), 0)
                    ruled[sh(key)] += 1
            elif d in sc and sc[d] < DIGIT_MISMATCH:
                ruled.setdefault(sh(key), 0)
                ruled[sh(key)] += 1
                used = True
        evidence += used
    winners = [x for x in shifts if pos.get(x) and not ruled.get(x)]
    if len(winners) != 1 or evidence < 2:
        return shift_by_evidence(dg)
    w = winners[0]
    if any(pos.get(x) for x in shifts if x != w) or not all(ruled.get(x) for x in shifts if x != w):
        return shift_by_evidence(dg)
    return w, "clear readings and clear mismatches"


BY_CLEAR = "every clear reading agrees"


def shift_by_clear(dg: dict) -> tuple:
    """The numbering that every clearly read number votes for, even if it is only one. For images where nothing but the
    numbers can tell the numberings apart (an almost white frame, see usaf_registration_reader.py). Returns (shift, how)
    or (None, None)."""
    votes = {r["vote"] for r in dg["readings"] if r["read_as"] is not None}
    if len(votes) != 1 or "none of them" in votes:
        return None, None
    return int(votes.pop().split()[0]), BY_CLEAR


SEVEN_MAX = (0.50, 0.60)    # a 7 scores below these against the digit the assumed numbering and any other predicts there
NINE_MAX = 0.80             # ... and below this against an upside-down 6, or it may be a 9
BY_SEVEN = "a number that is none of the digits 1-6, so a 7"


def shift_by_seven(dg: dict) -> tuple:
    """When only a 7 is legible: the slide has no element number 7 to compare it with, so it never reads as anything. But
    a legible number that is clearly neither the 5 the assumed numbering expects, nor a 3 or 1, nor a 9, is the 7. For
    the registration reader when nothing else decides. On 1,200 test images with known numbering, none of the 1,110
    legible 3s and 5s scored this low; half of the 7s did. Only ever moves the numbering, never confirms it.
    Returns (shift, how) or (None, None)."""
    found = set()
    for r in dg["readings"]:
        pred = {int(key.split()[0]): d for key, d in r["predicted"].items()}
        score = {shift: r["digit_scores"].get(str(d)) for shift, d in pred.items() if 1 <= d <= 6}
        if 7 not in pred.values():
            if any(v is not None and v >= EVIDENCE_SCORE[0] for v in score.values()):
                return None, None                   # another number in view says something: not a lone 7
            continue
        if 0 not in score or None in score.values():
            continue                                # already taken for a 7, or a candidate that can't be tested
        if score[0] >= SEVEN_MAX[0] or max(score.values()) >= SEVEN_MAX[1]:
            continue
        if 9 in pred.values() and (r["nine_score"] is None or r["nine_score"] >= NINE_MAX):
            continue
        found.add(next(shift for shift, d in pred.items() if d == 7))
    return (found.pop(), BY_SEVEN) if len(found) == 1 else (None, None)
