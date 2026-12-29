"""
What a grid distortion target says about the blur.

../Grid_distortion_reader finds every node of the grid and the picture (with distortion) that fits them, so the slide is
a known object everywhere in the image: a dot, a line crossing or a corner of a checkerboard has edges in every
direction. A patch around one is the ideal slide blurred by the local PSF, just as a patch of USAF bars is, and can be
used the same way. A grid has them all over the field, out to the corners, which no other target does.

One thing the image has to tell first is the size of the dots or the width of the lines, which the user is not asked for:
it is measured with the blur, from the patches together, and stays a parameter of the wavefront fit (one for the image).
"""
from __future__ import annotations

import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.optimize import minimize

HERE = Path(__file__).resolve().parent
for d in ("USAF_registration_method", "Grid_distortion_reader"):
    if str(HERE.parent / d) not in sys.path:
        sys.path.insert(0, str(HERE.parent / d))
import usaf_aberrations as UA  # noqa: E402
import usaf_mtf as UM  # noqa: E402


class OneThread:
    """scipy.fft with one thread per transform: they are small, and the patches run side by side instead."""

    def __init__(self, m):
        self.m = m

    def __getattr__(self, n):
        f = getattr(self.m, n)
        return (lambda *a, workers=None, **k: f(*a, **k)) if n.endswith(("fft2", "fft")) else f


if not isinstance(UM.sfft, OneThread):
    UM.sfft, UA.sfft = OneThread(UM.sfft), OneThread(UA.sfft)

MAX_HALF = 64                 # a patch's largest half side, px
SPOTS = [(x, y) for y in (0.06, 0.5, 0.94) for x in (0.06, 0.5, 0.94)] + [(x, y) for y in (0.28, 0.72) for x in (0.28, 0.72)]
START_WIDTH = {"dots": 0.5, "lines": 0.1, "checkerboard": 1.0}


class Slide:
    """The ideal grid as a function of image position. kind: dots, lines or checkerboard; model: grid_model.Model."""

    def __init__(self, det, kind):
        self.m, self.kind, self.have = det["model"], kind, det["nodes"]["have"]
        self.shape = det["img"].shape

    def at(self, X, Y):
        """Grid positions (cells) of image positions: a few Newton steps from the middle one's own linear picture."""
        c = np.array([X.mean(), Y.mean()])
        r = self.m
        ij = np.array(sorted(self.have), float)
        g = ij[int(np.argmin(np.hypot(*(r.image(ij) - c).T)))]
        for _ in range(4):
            g = g + np.linalg.solve(r.local(g[None])[0][0], c - r.image(g[None])[0])
        A, Q = (v[0] for v in r.local(g[None]))
        Ai = np.linalg.inv(A)
        P = np.stack([X - c[0], Y - c[1]], -1).reshape(-1, 2)
        q = np.einsum("ij,nj->ni", Ai, P)
        for _ in range(3):
            q2 = np.stack([q[:, 0] ** 2, q[:, 0] * q[:, 1], q[:, 1] ** 2], 1)
            q = np.einsum("ij,nj->ni", Ai, P - np.einsum("ij,nj->ni", Q, q2))
        return (q + g).reshape(*X.shape, 2), math.sqrt(abs(np.linalg.det(A)))

    def draw(self, g, cell_px, width, s):
        """Share of the pattern at grid positions g; its edges are ramps 1 / s px wide. width: of a dot or a line, cells."""
        if self.kind == "checkerboard":                      # (the reader's cell is the diagonal one: sides (i + j, j - i))
            p = np.stack([g[..., 0] + g[..., 1], g[..., 1] - g[..., 0]], -1)
            side = cell_px / math.sqrt(2)
            f = p - np.round(p)
            e = 2 * np.clip((0.5 - np.abs(f)) * side * s + 0.5, 0.5, 1) - 1
            sg = np.where(np.round(p).sum(-1) % 2 == 0, 1.0, -1.0)
            return 0.5 + 0.5 * sg * e[..., 0] * e[..., 1]
        f = g - np.round(g)
        k = cell_px * s
        if self.kind == "dots":
            return np.clip((width / 2 - np.hypot(f[..., 0], f[..., 1])) * k + 0.5, 0, 1)
        a = np.clip((width / 2 - np.abs(f)) * k + 0.5, 0, 1)
        return 1 - (1 - a[..., 0]) * (1 - a[..., 1])

    def present(self, g):
        """Where the grid is known to be: next to a node the reader found (or beyond the image, where nobody can look)."""
        n = np.round(g).astype(int)
        ok = np.zeros(g.shape[:2], bool)
        for t in {tuple(v) for v in n.reshape(-1, 2).tolist()}:
            x = self.m.image(np.array([t], float))[0]
            out = not (0 <= x[0] <= self.shape[1] - 1 and 0 <= x[1] <= self.shape[0] - 1)
            if t in self.have or (out and any((t[0] + a, t[1] + b) in self.have for a in (-1, 0, 1) for b in (-1, 0, 1))):
                ok |= (n[..., 0] == t[0]) & (n[..., 1] == t[1])
        return ok


def _centers(sl, width, half):
    """Where the patches go: features near SPOTS that have edges in both directions."""
    H, W = sl.shape
    ij = np.array(sorted(sl.have), float)
    xy = sl.m.image(ij)
    cell = math.sqrt(abs(np.linalg.det(sl.m.local(ij[len(ij) // 2][None])[0][0])))
    if sl.kind == "checkerboard":
        ij = np.concatenate([ij + [0.5, 0], ij + [0, 0.5]])                                   # the squares' corners
        xy = sl.m.image(ij)
    elif sl.kind == "dots" and width * cell / 2 > 0.7 * half:                                 # a dot larger than the patch: its rim
        ij = np.concatenate([ij + width / 2 * np.array([math.cos(a), math.sin(a)]) for a in np.arange(8) * math.pi / 4])
        xy = sl.m.image(ij)
    m = min(half * 0.6, 0.12 * min(H, W))
    ok = (xy[:, 0] > m) & (xy[:, 0] < W - 1 - m) & (xy[:, 1] > m) & (xy[:, 1] < H - 1 - m)
    xy = xy[ok]
    out = []
    for fx, fy in SPOTS:
        if not len(xy):
            break
        d = np.hypot(xy[:, 0] - fx * (W - 1), xy[:, 1] - fy * (H - 1))
        i = int(np.argmin(d))
        if d[i] < 0.2 * min(H, W) and all(np.hypot(*(xy[i] - o)) > 1.2 * half for o in out):
            out.append(xy[i])
    return out


def _cut(sl, img, c, half, R, s, sat, low):
    H, W = img.shape
    X0, Y0 = int(max(0, round(c[0] - half))), int(max(0, round(c[1] - half)))
    X1, Y1 = int(min(W, round(c[0] + half))), int(min(H, round(c[1] + half)))
    Wp, Hp = X1 - X0, Y1 - Y0
    if Wp < 4 * R or Hp < 4 * R:
        return None
    X, Y = np.meshgrid(X0 - R - 0.5 + (np.arange((Wp + 2 * R) * s) + 0.5) / s, Y0 - R - 0.5 + (np.arange((Hp + 2 * R) * s) + 0.5) / s)
    g, cell = sl.at(X, Y)
    y = img[Y0:Y1, X0:X1].astype(float)
    w = np.ones_like(y)
    if sat is not None:
        w[y >= sat] = 0
    if low is not None:
        w[y <= low] = 0
    miss = ~sl.present(g[(s - 1) // 2::s, (s - 1) // 2::s])
    if miss.any():
        miss = ndimage.binary_dilation(miss, iterations=min(R, 6))[R:R + Hp, R:R + Wp]
        w[miss] = 0
    if w.sum() < 0.4 * w.size:
        return None
    lo, hi = np.percentile(y[w > 0], (2, 98))
    return {"X": (X0, Y0, X1, Y1), "g": g, "cell": cell, "y": (y - lo) / max(hi - lo, 1e-9), "w": w, "c": c, "Wp": Wp, "Hp": Hp}


def _gauss(R, s, sig):
    j = (np.arange(2 * R * s + 1) - R * s) / s
    k = np.exp(-0.5 * (j / max(sig, 0.2)) ** 2)
    k = np.outer(k, k)
    return k / k.sum()


def _size_and_blur(sl, cuts, R, s, w0, sig0):
    """Width of the dots or lines (cells) and the blur (Gaussian sigma, px), from a few patches together."""
    def bad(q, full=False):
        width, sig = math.exp(q[0]) if sl.kind != "checkerboard" else 1.0, math.exp(q[-1])
        if not 0.01 < width < 0.95 and sl.kind != "checkerboard" or not 0.25 < sig < R / 1.5:
            return 9.0
        g = _gauss(R, s, sig)
        e = 0.0
        for t in cuts:
            m = UM._Op(sl.draw(t["g"], t["cell"], width, s), R, s, t["Hp"], t["Wp"]).fwd(g).ravel()
            k = t["w"].ravel() > 0
            u = np.arange(len(m))
            A = np.stack([m, np.ones_like(m), u % t["Wp"] / t["Wp"], u // t["Wp"] / t["Hp"]], 1)[k]
            v = t["y"].ravel()[k]
            c = np.linalg.lstsq(A, v, rcond=None)[0]
            r = np.abs(v - np.einsum("ij,j->i", A, c))
            e += float(np.mean(np.minimum(r, 0.3) ** 2))
        return math.sqrt(e / len(cuts))
    starts = [[math.log(w0 * f), math.log(sig0)] for f in (0.5, 1.0, 1.8)] if sl.kind != "checkerboard" else [[math.log(sig0)]]
    starts = sorted(starts, key=bad)[:2]
    best = min((minimize(bad, q, method="Nelder-Mead", options={"maxfev": 45, "xatol": 0.01, "fatol": 1e-5}) for q in starts), key=lambda r: r.fun)
    return (math.exp(best.x[0]) if sl.kind != "checkerboard" else 1.0), math.exp(best.x[-1]), float(best.fun)


def measure(det, kind, airy_px=None, bands=UA.WHITE, width=None, max_pixels=4000, threads=None):
    """Patches of the grid for the wavefront fit, each also with a free PSF of its own (the local MTF without any model of
    the lens). width: of the dots or lines, in cells, if known. Returns a dict (patches, core_px, width, ...) or
    (None, reason)."""
    if kind == "unresolved":
        return None, "the grid is too blurred to tell dots from lines, so its blur can't be measured"
    img = det["img"]
    sl = Slide(det, kind)
    H, W = img.shape
    ctr, rn = np.array([(W - 1) / 2, (H - 1) / 2]), math.hypot(W, H) / 2
    top, bot = float(img.max()), float(img.min())
    sat = top if float(np.mean(img >= top)) > 1e-3 else None
    low = bot if float(np.mean(img <= bot)) > 0.02 else None
    if low is not None and sat is not None and float(np.mean((img >= top) | (img <= bot))) > 0.6:
        low = None
    cell = det["nodes"]["pitch"]
    # a rough look first: size and blur from three patches on a coarse sub-pixel grid
    a0 = airy_px or 1.5
    w0 = width or START_WIDTH[kind]
    sig, wd = max(0.6, 0.45 * a0), w0
    for turn in range(2):
        R = int(np.clip(math.ceil(3.5 * sig + 2), 4, 14))
        half = int(np.clip(0.62 * cell * (0.7 if kind == "checkerboard" else 1.0) + 2 * R, 4 * R, 48))
        cs = _centers(sl, wd, half)
        o = sorted(cs, key=lambda c: np.hypot(*(c - ctr)))[:3]
        cuts = [t for t in (_cut(sl, img, c, half, R, 3, sat, low) for c in o) if t]
        if not cuts:
            return None, "no complete part of the grid to measure the blur with"
        wd, sig, left = _size_and_blur(sl, cuts, R, 3, wd, sig)
        if width:
            wd = width
        if sig < 0.8 * R / 3.5 + 1:
            break
    if left > 0.12:
        return None, f"the pattern does not look like plain {kind} ({100 * left:.0f} % of its contrast is left over)"
    a_est = airy_px or max(0.6, sig / 0.344)
    R = int(np.clip(max(math.ceil(3.5 * max(sig, 0.5) + 2), math.ceil(3 * a_est * max(bands) + 1)), 3, UM.R_MAX))
    s = 5 if R <= 5 else 3 if sig < 3 else 1
    if s > 1:
        R = min(R, 14)
    half = int(np.clip(0.75 * cell * (0.7 if kind == "checkerboard" else 1.0) + 2 * R, 4 * R + 8, MAX_HALF))

    def one(c):
        t = _cut(sl, img, c, half, R, s, sat, low)
        if t is None:
            return None
        op = UM._Op(sl.draw(t["g"], t["cell"], wd, s), R, s, t["Hp"], t["Wp"])
        n = float(t["w"].sum())
        y = t["y"]
        # the pattern is what T is 1 on: turned over if that is dark
        cor = np.corrcoef(op.fwd(_gauss(R, s, sig))[t["w"] > 0], y[t["w"] > 0])[0, 1]
        if not np.isfinite(cor) or abs(cor) < 0.5:
            return None
        if cor < 0:
            y = 1 - y
        g, res, sd = UM.solve_psf(y, t["w"].copy(), op, UM.LAM * n * (s / 3.0) ** 6, g0=_gauss(R, s, sig), iters=25, outer=2)
        if not np.isfinite(g).all() or g.sum() <= 0 or sd > 0.35:
            return None
        g = g / g.sum()
        # dirt the free kernel can't explain either is left out
        rr = y - (op.fwd(g) * 1.0)
        A = np.stack([op.fwd(g).ravel(), np.ones(y.size), np.arange(y.size) % t["Wp"] / t["Wp"], np.arange(y.size) // t["Wp"] / t["Hp"]], 1)
        k = t["w"].ravel() > 0
        q = np.linalg.lstsq(A[k], y.ravel()[k], rcond=None)[0]
        rr = (y.ravel() - np.einsum("ij,j->i", A, q)).reshape(y.shape)
        far = np.abs(rr) > max(6 * sd, 0.03)
        w = t["w"] * ~ndimage.binary_dilation(ndimage.binary_opening(far, np.ones((2, 2))), iterations=2)
        K = op.K
        jj = np.mgrid[0:K, 0:K] - (K - 1) / 2
        rad = np.hypot(*jj).ravel() / s
        oo = np.argsort(rad)
        core = float(rad[oo][np.searchsorted(np.cumsum(g.ravel()[oo]), 0.5)]) / 1.1774
        X0, Y0, X1, Y1 = t["X"]
        F = {"y": y, "wts": w, "op": op, "s": s, "R": R, "X0": X0, "Y0": Y0, "sigma": sd}
        cc = np.array([0.5 * (X0 + X1 - 1), 0.5 * (Y0 + Y1 - 1)])
        sel = np.flatnonzero(w.ravel() > 0)
        if len(sel) < 200:
            return None
        if len(sel) > max_pixels:
            sel = np.random.default_rng(0).choice(sel, max_pixels, replace=False)
        f = np.round(np.arange(0, 0.5001, 0.01), 4)
        mtf = np.mean([UM.mtf_along(g, s, np.array([math.cos(a), math.sin(a)]), f) for a in np.arange(8) * math.pi / 8], 0)
        return {"m": {"core_sigma_px": core, "_psf": g, "around_element": f"{kind} at ({cc[0]:.0f}, {cc[1]:.0f})", "patch_px": [X0, Y0, X1, Y1]},
                    "F": F, "sel": sel, "h": (cc - ctr) / rn, "center": cc, "corners": corners(X0, Y0, X1, Y1, ctr, rn),
                    "noise": max(sd, 1e-3), "warp": UA._warp_ops(F), "mtf": mtf, "freq": f}
    with ThreadPoolExecutor(threads or min(4, os.cpu_count() or 1)) as ex:
        out = [p for p in ex.map(one, _centers(sl, wd, half)) if p]
    if len(out) < 2:
        return None, "too few parts of the grid could be fitted to measure the blur with"
    return {"patches": out, "core_px": float(np.median([p["m"]["core_sigma_px"] for p in out])), "width_cells": wd,
            "width_px": wd * cell if kind != "checkerboard" else None, "cell_px": cell}, None


def corners(X0, Y0, X1, Y1, ctr, rn):
    """As usaf_aberrations does it: the PSF at a patch's corners, blended in between."""
    Wp, Hp = X1 - X0, Y1 - Y0
    if max(Wp, Hp) / rn <= 0.12:
        return None
    u, v = (np.arange(Wp) + 0.5) / Wp, (np.arange(Hp) + 0.5) / Hp
    return [((np.array([cx, cy], float) - ctr) / rn, np.outer(wy, wx))
            for cy, wy in ((Y0, 1 - v), (Y1, v)) for cx, wx in ((X0, 1 - u), (X1, u))]
