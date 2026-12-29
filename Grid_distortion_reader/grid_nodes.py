"""
Finds the grid in an image of a distortion target and locates its nodes to a small fraction of a pixel.

Dots, crossing lines and checkerboards have one thing in common: the pattern around each node (a dot's center, a line
crossing, a square's center) looks the same after half a turn. So the average node, made symmetric, is the reference,
and each node is placed where the image matches it. Blur, exposure, clipping and the sizes of the dots or lines change
the shape of a node but not its center of symmetry, so none of them moves the result.

  1. find_lattice   the grid's two basis vectors, from the autocorrelation of tiles of the image
  2. seed           one node near the best tile's center, what kind of pattern it is, and the average cell
  3. grow           node by node outward, each predicted from its neighbors, so strong distortion is followed
  4. polish         a better average node from all of them, and every node placed again

The input image is only read, never changed.
"""
from __future__ import annotations

import math
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage

HALF = 0.75            # a node's window reaches this many cells from its center


def load_gray(path) -> np.ndarray:
    """The image as floats. Of a color image the green channel, as ISO 17850 asks."""
    a = cv2.imread(str(Path(path)), cv2.IMREAD_UNCHANGED)
    if a is None:
        raise FileNotFoundError(f"cannot read {path}")
    if a.ndim == 3:
        a = a[:, :, 1] if a.shape[2] >= 3 else a[:, :, 0]
    return a.astype(np.float64)


def remove_hot_pixels(img):
    """A copy without single bright or dark pixels (they stand out from all 8 neighbors by far more than the noise)."""
    fp = np.ones((3, 3), bool)
    fp[1, 1] = False
    hi = ndimage.maximum_filter(img, footprint=fp)
    lo = ndimage.minimum_filter(img, footprint=fp)
    d = img - ndimage.uniform_filter(img, 3)
    noise = 1.4826 * np.median(np.abs(d - np.median(d))) + 1e-9
    span = np.percentile(img, 99) - np.percentile(img, 1)
    bad = (np.maximum(img - hi, lo - img) > max(8 * noise, 0.25 * span))
    if not bad.any() or bad.mean() > 0.01:
        return img
    out = img.copy()
    out[bad] = ndimage.median_filter(img, footprint=fp)[bad]
    return out


def smooth(img, s):
    """Gaussian blur of any width, on a smaller copy when it is wide."""
    f = max(1.0, s / 8)
    if f == 1:
        return cv2.GaussianBlur(img, (0, 0), s, borderType=cv2.BORDER_REFLECT)
    small = cv2.resize(img, None, fx=1 / f, fy=1 / f, interpolation=cv2.INTER_AREA)
    m = cv2.GaussianBlur(small, (0, 0), sigmaX=s * small.shape[1] / img.shape[1], sigmaY=s * small.shape[0] / img.shape[0],
                         borderType=cv2.BORDER_REFLECT)
    return cv2.resize(m, img.shape[::-1], interpolation=cv2.INTER_CUBIC)


# ---------------------------------------------------------------------------------------------------------------------
# 1. the lattice
# ---------------------------------------------------------------------------------------------------------------------
def _autocorrelation(t):
    s = max(4.0, 0.12 * min(t.shape))
    m = smooth(t, s)
    z = t / np.maximum(m, 1e-6 * abs(float(m.max())) + 1e-12) - 1
    lim = 4 * z.std()
    z = np.clip(z, -lim, lim)
    z -= z.mean()
    n = [cv2.getOptimalDFTSize(2 * q) for q in z.shape]
    F = np.fft.rfft2(z, n)
    ac = np.fft.irfft2(np.abs(F) ** 2, n)
    h, w = z.shape
    dy = np.minimum(np.arange(n[0]), n[0] - np.arange(n[0]))
    dx = np.minimum(np.arange(n[1]), n[1] - np.arange(n[1]))
    ov = np.maximum(h - dy, 1)[:, None] * np.maximum(w - dx, 1)[None, :]
    ac = np.fft.fftshift(ac / ov)
    cy, cx = n[0] // 2, n[1] // 2
    ry, rx = int(0.62 * h), int(0.62 * w)
    ac = ac[cy - ry:cy + ry + 1, cx - rx:cx + rx + 1]
    # the value at zero lag without the pixel noise: from the neighbors on a parabola through lags 1 and 2
    q = lambda k: 0.25 * (ac[ry + k, rx] + ac[ry - k, rx] + ac[ry, rx + k] + ac[ry, rx - k])
    # (at least a twentieth of the total, or a tile with nothing but noise would look like a strong pattern)
    zero = min(ac[ry, rx], max((4 * q(1) - q(2)) / 3, q(1), 0.05 * ac[ry, rx]))
    return ac / max(zero, 1e-12), ry, rx


def _local_peak(ac, ry, rx, v, r):
    """Highest value near lag v, and where (to a fraction of a pixel)."""
    x, y = v[0] + rx, v[1] + ry
    x0, x1 = int(max(1, math.floor(x - r))), int(min(ac.shape[1] - 2, math.ceil(x + r)))
    y0, y1 = int(max(1, math.floor(y - r))), int(min(ac.shape[0] - 2, math.ceil(y + r)))
    if x1 < x0 or y1 < y0:
        return None
    s = ac[y0:y1 + 1, x0:x1 + 1]
    i, j = np.unravel_index(int(np.argmax(s)), s.shape)
    i, j = i + y0, j + x0
    p = ac[i, j]

    def sub(a, b):
        d = a + b - 2 * p
        return 0.0 if d >= 0 else float(np.clip(0.5 * (a - b) / d, -0.5, 0.5))
    return float(p), np.array([j - rx + sub(ac[i, j - 1], ac[i, j + 1]), i - ry + sub(ac[i - 1, j], ac[i + 1, j])])


NEAR = [(1, 0), (0, 1), (1, 1), (-1, 1)]


def tile_lattice(t):
    """(score, a, b) of the square lattice in tile t, or None. score: how well the tile repeats itself, 0-1."""
    ac, ry, rx = _autocorrelation(t)
    mx = ndimage.maximum_filter(ac, 5)
    ys, xs = np.nonzero((ac == mx) & (ac > 0.12))
    v = np.stack([xs - rx, ys - ry], 1).astype(float)
    r = np.hypot(v[:, 0], v[:, 1])
    ok = (r >= 3.2) & (v[:, 0] > 0) & (v[:, 1] > -0.01 * r) & (r < 0.42 * min(t.shape))      # (one of the four quarter turns)
    v, val, r = v[ok], ac[ys, xs][ok], r[ok]
    if not len(v):
        return None
    keep = np.unique(np.concatenate([np.argsort(-val)[:40], np.argsort(r)[:40]]))
    best = []
    for q in v[keep]:
        n = float(np.hypot(*q))
        rad = max(1.5, 0.08 * n)
        a, b = q, np.array([-q[1], q[0]])
        got = []
        for i, j in NEAR:
            z = _local_peak(ac, ry, rx, i * a + j * b, rad)
            got.append(z if z is not None else (0.0, i * a + j * b))
        s = float(np.mean([g[0] for g in got])) * 0.5 + 0.5 * float(np.min([g[0] for g in got]))
        # the lattice points against the points between them: a flat or streaky autocorrelation has no contrast here
        mid = [_local_peak(ac, ry, rx, i * a + j * b, 0.6)[0] for i, j in ((0.5, 0.5), (-0.5, 0.5))]
        s -= max(0.0, float(np.max(mid)))
        P = np.array(NEAR, float)
        sol = np.linalg.lstsq(P, np.array([g[1] for g in got]), rcond=None)[0]
        best.append((s, n, sol[0], sol[1]))
    top = max(z[0] for z in best)
    if top <= 0:
        return None
    s, n, a, b = min((z for z in best if z[0] >= 0.8 * top), key=lambda z: z[1])
    if abs(math.log(np.hypot(*a) / np.hypot(*b))) > 0.12 or abs(a @ b) > 0.15 * n * n:
        return None
    return s, a, b


def find_lattice(img):
    """The best tile's lattice: dict with score, a, b (basis vectors, px) and the tile's center; None if there is no grid."""
    H, W = img.shape
    m = min(H, W)
    cands = []
    for div, n in ((1, 1), (2, 3), (4, 5), (8, 7)):
        s = m // div
        if s < 60 and div > 1:
            break
        c = lambda L: np.unique(np.linspace(s / 2, L - s / 2, n if L > s else 1).astype(int))
        cy, cx = c(H), c(W)
        if div == 1:
            cy, cx = np.array([H // 2]), np.unique(np.array([W // 2, s // 2, W - s // 2]))
        for y in cy:
            for x in cx:
                t = img[max(0, y - s // 2):y + s // 2, max(0, x - s // 2):x + s // 2]
                if t.std() < 1e-9:
                    continue
                r = tile_lattice(t)
                if r is None:
                    continue
                cells = s / float(np.hypot(*r[1]))
                off = math.hypot(x - W / 2, y - H / 2) / math.hypot(W, H)
                cands.append((r[0] * (1 - 0.3 * off) * min(1.0, cells / 5), r[0], r[1], r[2], np.array([x, y], float), s))
        if cands and max(q[1] for q in cands) > 0.6 and div >= 2:
            break
    if not cands:
        return None
    cands.sort(key=lambda q: -q[0])
    return [{"score": q[1], "a": q[2], "b": q[3], "at": q[4], "tile": q[5]} for q in cands]


# ---------------------------------------------------------------------------------------------------------------------
# sampling
# ---------------------------------------------------------------------------------------------------------------------
class Sampler:
    """The image, evened out over about a cell, read at any position with cubic splines (from a smaller copy when a
    cell is much larger than the samples taken from it)."""

    def __init__(self, img, pitch, level=None):
        # gray levels relative to the local mean over a cell: uneven light then hardly shifts a node
        m = smooth(img, 0.7 * pitch) if level is None else level
        self.level = m
        z = img / np.maximum(m, 1e-3 * float(m.max()) + 1e-12)
        # (many nodes: fewer samples each, the distortion rests on all of them)
        top = np.clip(math.sqrt(2.5e6 * pitch ** 2 / img.size), 21, 57)
        self.n = int(np.clip(math.ceil(2 * HALF * pitch * 0.9), 13, top)) | 1
        step = 2 * HALF * pitch / (self.n - 1)
        if step > 1.6:                      # several pixels per sample: average them first
            z = cv2.GaussianBlur(z, (0, 0), 0.42 * step)
        self.coef = ndimage.spline_filter(z, 3, mode="mirror")
        self.shape = img.shape
        u = np.linspace(-HALF, HALF, self.n)
        self.U, self.V = np.meshgrid(u, u)
        w = np.clip((HALF - np.abs(u)) / (HALF - 0.5) + 0.12, 0, 1)
        self.w = np.outer(w, w)

    def read(self, c, A, U=None, V=None, Q=None):
        """Samples at c + U a + V b for nodes c (N, 2) with basis A (N, 2, 2: columns a and b), and which are inside.
        Q (N, 2, 3): how the grid bends there, the second-order terms in U^2, UV and V^2."""
        U = self.U if U is None else U
        V = self.V if V is None else V
        x = c[:, 0, None, None] + A[:, 0, 0, None, None] * U + A[:, 0, 1, None, None] * V
        y = c[:, 1, None, None] + A[:, 1, 0, None, None] * U + A[:, 1, 1, None, None] * V
        if Q is not None:
            t = np.stack([U * U, U * V, V * V])
            x = x + np.einsum("nk,kij->nij", Q[:, 0], t)
            y = y + np.einsum("nk,kij->nij", Q[:, 1], t)
        z = ndimage.map_coordinates(self.coef, [y, x], order=3, prefilter=False, mode="mirror")
        H, W = self.shape
        return z, (x >= 0) & (y >= 0) & (x <= W - 1) & (y <= H - 1)


# ---------------------------------------------------------------------------------------------------------------------
# placing nodes against the average node
# ---------------------------------------------------------------------------------------------------------------------
class Reference:
    """The average node: symmetric under half a turn, with its slopes."""

    def __init__(self, T, S: Sampler):
        T = 0.5 * (T + T[::-1, ::-1])
        w = S.w / S.w.sum()
        T = T - float((w * T).sum())
        T = T / math.sqrt(float((w * T * T).sum()) + 1e-30)
        du = S.U[0, 1] - S.U[0, 0]
        self.T = T
        self.Tv, self.Tu = np.gradient(T, du)


def place(S: Sampler, R: Reference, c, A, iters=7, reach=0.3, Q=None, w=None):
    """Moves each node to where the image around it matches the reference. Returns positions, amplitude (how strong the
    pattern is there), its signal-to-noise, correlation, standard error (px) and the share of the window in view."""
    parts = [_place(S, R, c[i:i + 500], A[i:i + 500], iters, reach, None if Q is None else Q[i:i + 500], S.w if w is None else w) for i in range(0, len(c), 500)]
    return {k: np.concatenate([p[k] for p in parts]) for k in parts[0]}


def _place(S, R, c, A, iters, reach, Q, win):
    c = np.array(c, float)
    c0 = c.copy()
    N = len(c)
    Bf = np.stack([np.ones_like(S.U), S.U, S.V, R.T, R.Tu, R.Tv]).reshape(6, -1)
    BB = (Bf[:, None] * Bf[None]).reshape(36, -1)
    sw = win.ravel()
    Ai = np.linalg.inv(A)
    q, G, z, w = np.zeros((N, 6)), np.zeros((N, 6, 6)), np.zeros((N, sw.size)), np.zeros((N, sw.size))
    todo = np.arange(N)
    with np.errstate(all="ignore"):          # (numpy 2 on macOS flags matrix products that are fine)
        for it in range(iters):
            zz, ins = S.read(c[todo], A[todo], Q=None if Q is None else Q[todo])
            ins = ins & ins[:, ::-1, ::-1]                   # a sample counts only with its opposite: no pull at the edge
            ww = sw * ins.reshape(len(todo), -1)
            zz = zz.reshape(len(todo), -1)
            GG = (ww @ BB.T).reshape(-1, 6, 6)
            GG += np.eye(6) * (1e-6 * ww.sum(1)[:, None, None] + 1e-12)
            qq = np.linalg.solve(GG, ((ww * zz) @ Bf.T)[..., None])[..., 0]
            q[todo], G[todo], z[todo], w[todo] = qq, GG, zz, ww
            amp = np.where(np.abs(qq[:, 3]) < 1e-9, 1e-9, qq[:, 3])
            d = np.where((qq[:, 3] > 0)[:, None], np.clip(-qq[:, 4:6] / amp[:, None], -0.15, 0.15), 0)
            n = c[todo] + np.einsum("nij,nj->ni", A[todo], d)
            off = np.einsum("nij,nj->ni", Ai[todo], n - c0[todo])
            c[todo] = c0[todo] + np.einsum("nij,nj->ni", A[todo], np.clip(off, -reach, reach))
            todo = todo[(np.abs(d).max(1) > 3e-4) & (np.abs(off).max(1) <= reach)]
            if not len(todo):
                break
        amp = q[:, 3]
        far = np.abs(np.einsum("nij,nj->ni", Ai, c - c0)).max(1) > reach - 1e-6
        W_ = np.maximum(w.sum(1), 1e-9)
        res = np.sqrt(np.sum(w * (z - q @ Bf) ** 2, 1) / W_)
        mean = np.sum(w * z, 1) / W_
        tot = np.sqrt(np.sum(w * (z - mean[:, None]) ** 2, 1) / W_)
        neff = W_ ** 2 / np.maximum(np.sum(w ** 2, 1), 1e-9)
        # (the samples are about as dense as the pixels, so they count as independent)
        cov = np.linalg.inv(G)
        se = res[:, None] * np.sqrt(np.maximum(cov[:, [4, 5], [4, 5]] * (W_ / neff)[:, None], 0)) / np.maximum(np.abs(amp), 1e-9)[:, None]
    pitch = np.sqrt(np.abs(np.linalg.det(A)))
    corr = np.where(tot > 0, np.sqrt(np.clip(1 - (res / np.maximum(tot, 1e-12)) ** 2, 0, 1)), 0) * np.sign(amp)
    return {"xy": c, "amp": amp, "snr": amp / np.maximum(res, 1e-12) * np.sqrt(neff), "corr": corr,
            "se": np.sqrt((se ** 2).mean(1)) * pitch, "view": w.sum(1) / sw.sum(), "far": far}


def average_node(S: Sampler, c, A, robust=True, Q=None):
    if len(c) > 500:
        k = np.linspace(0, len(c) - 1, 500).astype(int)
        c, A, Q = c[k], A[k], None if Q is None else Q[k]
    z, ins = S.read(c, A, Q=Q)
    ok = ins.all((1, 2))
    if ok.sum() < 3:
        ok = ins.mean((1, 2)) > 0.8
    z = z[ok]
    return np.median(z, 0) if robust and len(z) >= 5 else z.mean(0)


# ---------------------------------------------------------------------------------------------------------------------
# 2. the first node and the kind of pattern
# ---------------------------------------------------------------------------------------------------------------------
def _cell(S: Sampler, o, A, reach, n=48):
    """The average cell around o (u, v from 0 to 1), over (2 reach)^2 cells, dirt left out by the median."""
    u = np.arange(n) / n
    U, V = np.meshgrid(u, u)
    k = np.arange(-reach, reach)
    I, J = np.meshgrid(k, k)
    ij = np.stack([I.ravel(), J.ravel()], 1).astype(float)
    c = o + ij @ A.T if len(ij) else o[None]
    z, ins = S.read(c, np.repeat(A[None], len(c), 0), U, V)
    ok = ins.all((1, 2))
    if ok.sum() < 1:
        return None
    return np.median(z[ok], 0) if ok.sum() >= 5 else z[ok].mean(0)


def seed(S: Sampler, at, A):
    """The node nearest to `at`, the kind of pattern and its polarity. Returns (position, info) or None."""
    pitch = math.sqrt(abs(np.linalg.det(A)))
    reach = 2 if pitch > 40 else 3 if pitch > 15 else 4
    o = np.array(at, float)
    for _ in range(3):
        C = _cell(S, o, A, reach) if reach > 0 else None
        while C is None and reach > 1:
            reach -= 1
            C = _cell(S, o, A, reach)
        if C is None:
            return None
        F = np.fft.fft2(C) / C.size          # F[row (v), col (u)]
        # shift the origin so that both fundamentals are real and positive there
        du, dv = -np.angle(F[0, 1]) / (2 * math.pi), -np.angle(F[1, 0]) / (2 * math.pi)
        o = o + A @ np.array([du, dv])
        if max(abs(du), abs(dv)) < 0.01:
            break
    C = _cell(S, o, A, reach)
    if C is None:
        return None
    node, info = classify(C)
    return o + A @ node, dict(info, cell=C)


def classify(C):
    """What the average cell C (its corner on one of the pattern's centers) shows: dots, lines or a checkerboard, dark
    or bright, and where its node is (in cells from the corner)."""
    F = np.abs(np.fft.fft2(C) / C.size)
    f1 = 0.5 * (F[0, 1] + F[1, 0])
    f11 = 0.5 * (F[1, 1] + F[1, -1])
    f21 = 0.25 * (F[1, 2] + F[2, 1] + F[-1, 2] + F[-2, 1])
    f20 = 0.5 * (F[0, 2] + F[2, 0])
    floor = float(np.median(F[8:20, 8:20])) if C.shape[0] >= 40 else 0.0
    lo, hi = np.percentile(C, [3, 97])
    s = np.clip((C - lo) / max(hi - lo, 1e-9), 0, 1)
    n = C.shape[0]
    h = n // 2

    def v(i, j, r=1):
        return float(np.mean([s[(i + a) % n, (j + b) % n] for a in range(-r, r + 1) for b in range(-r, r + 1)]))
    v0, v1, ve = v(0, 0), v(h, h), 0.5 * (v(0, h) + v(h, 0))
    # turned by half a cell along the diagonal, a checkerboard becomes its own negative; it has no even harmonics
    anti = -float(np.corrcoef(C.ravel(), np.roll(C, (h, h), (0, 1)).ravel())[0, 1])
    info = {"f11": f11 / max(f1, 1e-12), "f21": f21 / max(f1, 1e-12), "f20": f20 / max(f1, 1e-12), "floor": floor / max(f1, 1e-12),
            "anti": anti, "values": [round(v0, 3), round(v1, 3), round(ve, 3)], "bright_share": round(float(s.mean()), 3)}
    even = max(info["f11"], info["f20"])
    # Its strongest harmonic is then the (2, 1). In dots and lines that one is always below the (1, 1) or the (2, 0), and
    # blur lowers it further; overexposed checkerboards have a weak (1, 1) too
    checks = anti > 0.85 and info["f21"] > max(3 * info["floor"], 0.02, 1.3 * info["f20"], 0.5 * info["f11"])
    if checks or (anti > 0.97 and even < 0.08):
        info["kind"] = "checkerboard" if checks else "unresolved"
        # node: the dark square's center
        return (np.zeros(2) if v0 < v1 else np.array([0.5, 0.5])), dict(info, polarity="dark")
    net0 = abs(ve - v0) < abs(ve - v1)           # the edges between nodes look like the corner: that phase is connected
    net_bright = net0 == (v0 > v1)
    iso = float((s < 0.5).mean()) if net_bright else float((s >= 0.5).mean())      # share of the isolated phase
    here, there = np.zeros(2), np.array([0.5, 0.5])
    if iso < 0.45:
        info["kind"], info["polarity"] = "dots", "dark" if net_bright else "bright"
        node = there if net0 else here
    else:
        info["kind"], info["polarity"] = "lines", "bright" if net_bright else "dark"
        node = here if net0 else there
    info["isolated_share"] = round(iso, 3)
    # how wide: from the pattern's share of the area
    info["feature"] = round(2 * math.sqrt(iso / math.pi) if info["kind"] == "dots" else 1 - math.sqrt(iso), 3)
    return node, info


def strongest(img, q):
    """Where in the tile of candidate q both directions of its lattice are strongest over a few cells: the place to
    start, since a pattern may fill only part of the tile."""
    A = np.column_stack([q["a"], q["b"]])
    pitch = math.sqrt(abs(np.linalg.det(A)))
    h = q["tile"] // 2
    y0, x0 = max(0, int(q["at"][1]) - h), max(0, int(q["at"][0]) - h)
    t = img[y0:int(q["at"][1]) + h, x0:int(q["at"][0]) + h]
    z = t / np.maximum(smooth(t, 0.7 * pitch), 1e-3 * float(t.max()) + 1e-12) - 1
    sd = 1.4826 * float(np.median(np.abs(z))) + 1e-9
    z = np.clip(z, -6 * sd, 6 * sd) if (np.abs(z) > 6 * sd).mean() < 0.2 else z
    B = np.linalg.inv(A)                                     # rows: the two spatial frequencies
    y, x = np.arange(t.shape[0]), np.arange(t.shape[1])
    s = None
    for b in B:
        c = z * np.exp(-2j * math.pi * b[1] * y)[:, None] * np.exp(-2j * math.pi * b[0] * x)[None]
        m = np.hypot(smooth(c.real.copy(), 1.3 * pitch), smooth(c.imag.copy(), 1.3 * pitch))
        s = m if s is None else np.minimum(s, m)
    e = int(min(1.6 * pitch, 0.3 * min(t.shape)))             # (whole cells around it)
    s = s[e:t.shape[0] - e, e:t.shape[1] - e]
    yy, xx = np.ogrid[:s.shape[0], :s.shape[1]]
    s = s * (1 - 0.25 * np.hypot(yy - s.shape[0] / 2, xx - s.shape[1] / 2) / (0.5 * math.hypot(*s.shape)))
    i, j = np.unravel_index(int(np.argmax(s)), s.shape)
    return np.array([x0 + e + j, y0 + e + i], float)


# ---------------------------------------------------------------------------------------------------------------------
# 3. growing
# ---------------------------------------------------------------------------------------------------------------------
class Grid:
    """Nodes by (column, row)."""

    def __init__(self):
        self.k = {}
        self.xy, self.se, self.corr, self.amp = [], [], [], []

    def add(self, ij, p, i):
        self.k[ij] = len(self.xy)
        self.xy.append(p["xy"][i])
        self.se.append(float(p["se"][i]))
        self.corr.append(float(p["corr"][i]))
        self.amp.append(float(p["amp"][i]))

    def arrays(self):
        ij = np.array(list(self.k), int).reshape(-1, 2)
        return ij, np.array(self.xy).reshape(-1, 2)


RING = [(i, j) for i in range(-3, 4) for j in range(-3, 4) if (i or j) and i * i + j * j <= 10]
RING.sort(key=lambda q: q[0] ** 2 + q[1] ** 2)


def _predict(g: Grid, ij, A0):
    """Where node ij should be, and the local basis there, from the nodes around it (first or second order)."""
    d, p = [], []
    for a, b in RING:
        k = g.k.get((ij[0] + a, ij[1] + b))
        if k is not None:
            d.append((a, b))
            p.append(g.xy[k])
    d, p = np.array(d, float), np.array(p)
    w = 1.0 / (1 + (d ** 2).sum(1))
    # a basis that changes slowly: the global one is a weak prior
    base = (p - d @ A0.T)
    M = np.column_stack([np.ones(len(d)), d])
    quad = len(d) >= 14 and np.ptp(d[:, 0]) >= 3 and np.ptp(d[:, 1]) >= 3
    if quad:
        M = np.column_stack([M, d[:, 0] ** 2, d[:, 0] * d[:, 1], d[:, 1] ** 2])
    n = M.shape[1]
    L = np.diag([0.0] + [0.02] * 2 + [0.3] * (n - 3))
    q = np.linalg.solve((M * w[:, None]).T @ M + L, (M * w[:, None]).T @ base)
    return q[0], A0 + q[1:3].T


def grow(S: Sampler, R: Reference, start, A0, max_nodes=80000, g=None):
    """From one node outward; or, with g, on from the nodes already found."""
    H, W = S.shape
    if g is None:
        g = Grid()
        p = place(S, R, start[None], A0[None])
        if p["amp"][0] <= 0 or p["corr"][0] < 0.35:
            return None
        g.add((0, 0), p, 0)
    A = A0.copy()
    tried, lost = {}, 0
    front = {(i + a, j + b) for i, j in g.k for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))} - set(g.k)
    while front and len(g.xy) < max_nodes:
        ids, cs, As = [], [], []
        for ij in front:
            c, B = _predict(g, ij, A)
            if abs(np.linalg.det(B)) < 0.3 * abs(np.linalg.det(A0)) or abs(np.linalg.det(B)) > 3 * abs(np.linalg.det(A0)):
                continue
            if -0.1 <= c[0] <= W - 0.9 and -0.1 <= c[1] <= H - 0.9:
                ids.append(ij)
                cs.append(c)
                As.append(B)
        front = set()
        if not ids:
            break
        acc = 0
        ref_amp = float(np.median(g.amp[-200:]))
        p = place(S, R, np.array(cs), np.array(As), iters=4, reach=0.22 if len(g.xy) > 12 else 0.3)
        new = []
        for i, ij in enumerate(ids):
            tried[ij] = tried.get(ij, 0) + 1
            near = [g.amp[g.k[q]] for q in ((ij[0] + a, ij[1] + b) for a, b in RING[:12]) if q in g.k]
            ref = float(np.median(near)) if len(near) >= 3 else ref_amp
            if (p["snr"][i] > 7 and p["corr"][i] > 0.45 and not p["far"][i] and 0.35 * ref < p["amp"][i] < 2.5 * ref
                    and p["view"][i] > 0.42):
                new.append((ij, i))
        for ij, i in new:
            g.add(ij, p, i)
            acc += 1
        # not a grid: what was followed so far hardly looks like the reference, or most steps lead nowhere
        if len(g.xy) >= 40 and float(np.median(g.corr)) < 0.65:
            return None
        lost += len(ids) - len(new)
        if lost > 400 and lost > 3 * len(g.xy):
            return None
        # the unfound neighbors of every node found, and those tried once with more neighbors now
        for ij in ids:
            if ij in g.k:
                for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                    q = (ij[0] + a, ij[1] + b)
                    if q not in g.k and tried.get(q, 0) < 3:
                        front.add(q)
        if acc and len(g.xy) >= 9 and len(g.xy) < 60:
            ij_, xy_ = g.arrays()                     # a better basis from the first nodes
            M = np.column_stack([np.ones(len(ij_)), ij_])
            A = np.linalg.lstsq(M, xy_, rcond=None)[0][1:3].T
    return g


MOST = 12000            # nodes placed finely and fitted; more add nothing


def _mean_cell(S, ij, xy, As, n=48):
    """The average cell of nodes with all their neighbors, from (0, 0) at the node to (1, 1)."""
    have = {tuple(t) for t in ij.tolist()}
    full = np.array([all((i + a, j + b) in have for a in (0, 1) for b in (0, 1)) for i, j in ij.tolist()])
    k = np.flatnonzero(full if full.sum() >= 3 else np.ones(len(ij), bool))
    k = k[np.linspace(0, len(k) - 1, min(len(k), 300)).astype(int)]
    u = np.arange(n) / n
    U, V = np.meshgrid(u, u)
    z, ins = S.read(xy[k], As[k], U, V)
    ok = ins.all((1, 2))
    z = z[ok] if ok.sum() >= 3 else z
    return np.median(z, 0) if len(z) >= 5 else z.mean(0)


def _bases(g: Grid, A0):
    if len(g.k) < 30:
        return np.array([_predict(g, ij, A0)[1] if len(g.k) > 3 else A0 for ij in g.k])
    # smooth over the field: the slopes of a fifth-order surface (fewer terms with few nodes)
    ij, xy = g.arrays()
    m, s = ij.mean(0), max(np.ptp(ij, 0).max() / 2, 1)
    deg = 5 if len(ij) > 120 else 3 if len(ij) > 40 else 2
    e = [(a, b) for a in range(deg + 1) for b in range(deg + 1 - a)]
    u, v = ((ij - m) / s).T
    M = np.stack([u ** a * v ** b for a, b in e], 1)
    w = np.ones(len(ij))
    for _ in range(4):
        q = np.linalg.lstsq(M * w[:, None], xy * w[:, None], rcond=None)[0]
        r = np.hypot(*(xy - np.einsum("ij,jk->ik", M, q)).T)
        w = 1 / (1 + (r / (3 * np.median(r) + 1e-6)) ** 2)
    Mu = np.stack([(a * u ** (a - 1) if a else 0 * u) * v ** b for a, b in e], 1) / s
    Mv = np.stack([u ** a * (b * v ** (b - 1) if b else 0 * v) for a, b in e], 1) / s
    return np.stack([np.einsum("ij,jk->ik", Mu, q), np.einsum("ij,jk->ik", Mv, q)], 2)


# ---------------------------------------------------------------------------------------------------------------------
# all together
# ---------------------------------------------------------------------------------------------------------------------
def find_nodes(img, log=None):
    """The nodes of the grid in img. Returns a dict: ij (columns, rows), xy (px), se (px), kind, polarity, basis A (px
    per cell, near the first node), pitch (px); or None with a reason in log."""
    say = log.append if log is not None else (lambda s: None)
    img = remove_hot_pixels(img)
    cands = find_lattice(img)
    if not cands:
        say("no repeating square pattern")
        return None
    grids = []
    tried = []
    for q in cands[:14]:
        if q["score"] < 0.12:
            continue
        A = np.column_stack([q["a"], q["b"]])
        pitch = math.sqrt(abs(np.linalg.det(A)))
        if any(abs(math.log(pitch / t[0])) < 0.05 and np.hypot(*(q["at"] - t[1])) < q["tile"] for t in tried) or len(tried) >= 5:
            continue
        tried.append((pitch, q["at"]))
        S = Sampler(img, pitch)
        s = seed(S, strongest(img, q), A)
        if s is None:
            continue
        o, info = s
        # the average cell, repeated, is the first reference
        n = info["cell"].shape[0]
        C = _cell(S, o, A, 2 if pitch > 40 else 3)
        if C is None:
            C = _cell(S, o, A, 1)
        if C is None:
            continue
        T = ndimage.map_coordinates(C, [(S.V * n) % n, (S.U * n) % n], order=1, mode="grid-wrap")
        R = Reference(T, S)
        g = grow(S, R, o, A)
        if g is None or len(g.xy) < 9:
            continue
        # 4. a sharper reference from the nodes found, on from them with it, and every node placed again
        ij, xy = g.arrays()
        As = _bases(g, A)
        node, kind = classify(_mean_cell(S, ij, xy, As))      # what it is, judged on all the nodes this time
        R = Reference(average_node(S, xy, As), S)
        if np.abs(node).max() > 0:                             # (these were the gaps between the nodes: start there again)
            k = int(np.argmin(np.hypot(*(xy - np.median(xy, 0)).T)))
            o = xy[k] + As[k] @ (0.5 * np.sign(As[k].T @ (np.array(img.shape[::-1]) / 2 - xy[k]) + 1e-9))
            C = _cell(S, o, As[k], 1)
            g2 = None if C is None else grow(S, Reference(ndimage.map_coordinates(
                C, [(S.V * n) % n, (S.U * n) % n], order=1, mode="grid-wrap"), S), o, As[k])
            if g2 is not None and len(g2.xy) > 0.6 * len(xy):
                g = g2
                ij, xy = g.arrays()
                R = Reference(average_node(S, xy, _bases(g, A)), S)
        g = grow(S, R, None, A, g=g) or g
        ij, xy = g.arrays()
        As = _bases(g, A)
        have = {tuple(t) for t in ij.tolist()}
        if len(xy) > MOST:
            # plenty: a regular part of them, spread over the field, is as good
            m = int(math.ceil(math.sqrt(len(xy) / MOST)))
            pick = ((ij - ij.min(0)) % m == 0).all(1)
            ij, xy, As = ij[pick], xy[pick], As[pick]
        p = place(S, R, xy, As)
        r = {"ij": ij, "xy": p["xy"], "se": p["se"], "corr": p["corr"], "amp": p["amp"], "snr": p["snr"], "view": p["view"], "A": A,
             "pitch": pitch, "lattice_score": q["score"], "sampler": S, "reference": R, "border": np.zeros(len(xy), bool),
             "have": have, "found": len(have), **kind}
        area = len(have) * pitch ** 2
        c = np.array([t for t in g.xy])
        say(f"cell {pitch:.2f} px, {kind['kind']}, {len(have)} nodes around ({c[:, 0].mean():.0f}, {c[:, 1].mean():.0f}), "
            f"median correlation {np.median(p['corr']):.3f}")
        grids.append((area * float(np.median(p["corr"])), r, c))
        if area > 0.6 * img.size:
            break
    if not grids:
        say("no grid could be followed from node to node")
        return None
    grids.sort(key=lambda t: -t[0])
    # every second node of a grid, or every node along its diagonals, is a grid too: of two on the same spot take the finer
    for t in grids[1:]:
        lo, hi = grids[0][2].min(0) - 2 * t[1]["pitch"], grids[0][2].max(0) + 2 * t[1]["pitch"]
        inside = ((t[2] > lo) & (t[2] < hi)).all(1).mean() > 0.9
        if inside and t[1]["pitch"] < 0.8 * grids[0][1]["pitch"] and t[0] > 0.6 * grids[0][0]:
            grids.remove(t)
            grids.insert(0, t)
            break
    r = grids[0][1]
    # other grids in view (slides often carry several side by side): not on top of this one, another pitch
    box = np.concatenate([grids[0][2].min(0), grids[0][2].max(0)])
    r["others"] = []
    for _, t, c in grids[1:]:
        m = c.mean(0)
        if not (box[0] < m[0] < box[2] and box[1] < m[1] < box[3]) and len(c) >= 16 and float(np.median(t["corr"])) > 0.8:
            r["others"].append({"kind": t["kind"], "cell_px": round(t["pitch"], 2), "nodes": len(c), "center": m.round(0).tolist()})
    return r


def light_surface(level, xy, shape):
    """A smooth surface through the light level at the nodes given: the level at the border of a pattern, where the mean
    over a cell would be half pattern and half empty glass."""
    H, W = shape
    v = ndimage.map_coordinates(level, [xy[:, 1], xy[:, 0]], order=1, mode="nearest")
    deg = 3 if len(xy) > 60 else 2 if len(xy) > 15 else 1
    e = [(a, b) for a in range(deg + 1) for b in range(deg + 1 - a)]
    f = lambda x, y: np.stack([(2 * x / W - 1) ** a * (2 * y / H - 1) ** b for a, b in e], -1)
    M = f(xy[:, 0], xy[:, 1])
    w = np.ones(len(v))
    for _ in range(5):
        q = np.linalg.lstsq(M * w[:, None], v * w, rcond=None)[0]
        r = np.abs(v - np.einsum("ij,j->i", M, q))
        w = 1 / (1 + (r / (3 * np.median(r) + 1e-9 + 1e-4 * abs(float(np.median(v))))) ** 2)
    n = (max(2, H // 8), max(2, W // 8))
    y, x = np.meshgrid((np.arange(n[0]) + 0.5) * H / n[0] - 0.5, (np.arange(n[1]) + 0.5) * W / n[1] - 0.5, indexing="ij")
    s = np.einsum("ijk,k->ij", f(x, y), q)
    s = np.clip(s, 0.3 * v.min(), 2 * v.max())
    return cv2.resize(s, (W, H), interpolation=cv2.INTER_LINEAR)


def refine(r, model, img, surface=False):
    """Every node placed again with the reference bent the way the fitted model bends the grid there. Within a large
    cell distortion is not the same on both sides of the node, which would otherwise pull it. Nodes with a neighbor
    missing (the border of the pattern, or damage) are placed by their own dot or square alone; line crossings there
    lack an arm, so they are marked and left out of the fit when there are enough others. surface: with the light level
    of a smooth surface everywhere, instead of the mean over a cell."""
    S = r["sampler"]
    ij = r["ij"]
    A, Q = model.local(ij)
    if surface:
        full = np.array([all((i + a, j + b) in r["have"] for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))) for i, j in ij.tolist()])
        S = Sampler(img, r["pitch"], light_surface(S.level, r["xy"][full if full.sum() >= 9 else slice(None)], S.shape))
    ref = Reference(average_node(S, r["xy"], A, Q=Q), S)
    p = place(S, ref, r["xy"], A, Q=Q)
    H, W = S.shape
    have = r["have"]
    border = np.zeros(len(ij), bool)
    for d in ((1, 0), (0, 1), (-1, 0), (0, -1)):
        q = ij + np.array(d)
        x = model.image(q)
        seen = (x > 0).all(1) & (x[:, 0] < W - 1) & (x[:, 1] < H - 1)
        border |= seen & np.array([tuple(t) not in have for t in q.tolist()])
    inner = ~border
    if border.any() and inner.sum() >= 9 and r["kind"] != "lines":
        S2 = Sampler(img, r["pitch"], light_surface(r["sampler"].level, p["xy"][inner], S.shape))
        ref2 = Reference(average_node(S2, p["xy"][inner], A[inner], Q=Q[inner]), S2)
        half = 0.5 if r["kind"] == "dots" else 0.45
        m = np.clip((half - np.abs(S2.U[0])) / 0.1 + 0.5, 0, 1)
        p2 = place(S2, ref2, r["xy"][border], A[border], Q=Q[border], w=np.outer(m, m))
        for k in p:
            p[k][border] = p2[k]
    return dict(r, reference=ref, border=border, **{k: p[k] for k in ("xy", "se", "corr", "amp", "snr", "view")})
