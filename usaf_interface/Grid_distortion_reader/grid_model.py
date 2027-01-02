"""
Distortion from the nodes of a grid.

A perfect lens images a flat square grid as a square grid, turned, scaled, and (if the slide is tilted) in perspective.
So the nodes are fitted with that ideal picture and, on top, a displacement along the radius from a center of
distortion:

    d = c + (u - c) * (1 + k1 r^2 + k2 r^4 + k3 r^6),    r = |u - c| in half diagonals of the image

u: ideal position, d: position in the image. D(r) = k1 r^2 + ... is the distortion, as a fraction: negative for barrel,
positive for pincushion. The ideal grid has the magnification of the center, as in ISO 17850. Terms are added only while the nodes ask for
them. Whatever smooth displacement remains is measured without a model, and counts as uncertainty.
"""
from __future__ import annotations

import math

import numpy as np
from scipy.optimize import least_squares


def homography(H, g):
    w = H[2, 0] * g[..., 0] + H[2, 1] * g[..., 1] + 1.0
    return np.stack([(H[0, 0] * g[..., 0] + H[0, 1] * g[..., 1] + H[0, 2]) / w,
                     (H[1, 0] * g[..., 0] + H[1, 1] * g[..., 1] + H[1, 2]) / w], -1)


class Model:
    """q: 8 numbers of the ideal picture, 2 of the center, then k1, k2, ... (positions in half diagonals from the
    image's middle, grid positions in units of `span` from `g0`)."""

    def __init__(self, q, mid, R, g0, span):
        self.q, self.mid, self.R, self.g0, self.span = np.asarray(q, float), mid, R, g0, span
        self.H = np.append(self.q[:8], 1.0).reshape(3, 3)
        self.c, self.k = self.q[8:10], self.q[10:]

    def D(self, r):
        r2 = np.asarray(r, float) ** 2
        s = np.zeros_like(r2)
        for k in self.k[::-1]:
            s = (s + k) * r2
        return s

    def ideal(self, ij):
        """Ideal positions (half diagonals from the middle)."""
        return homography(self.H, (np.asarray(ij, float) - self.g0) / self.span)

    def image(self, ij):
        """Grid position -> px in the image."""
        u = self.ideal(ij)
        v = u - self.c
        return self.mid + self.R * (self.c + v * (1 + self.D(np.hypot(v[..., 0], v[..., 1])))[..., None])

    def center_px(self):
        return self.mid + self.R * self.c

    def ideal_radius(self, xy):
        """Ideal field height (half diagonals) of image positions."""
        v = (np.asarray(xy, float) - self.mid) / self.R - self.c
        rd = np.hypot(v[..., 0], v[..., 1])
        r = np.linspace(0, 2.2, 6001)
        f = r * (1 + self.D(r))
        turn = np.flatnonzero(np.diff(f) <= 0)
        n = turn[0] + 1 if len(turn) else len(r)
        return np.interp(rd, f[:n], r[:n])

    def distortion_at(self, xy):
        return self.D(self.ideal_radius(xy))

    def undistort(self, xy):
        """Image position -> ideal position, px."""
        v = np.asarray(xy, float) - self.center_px()
        return self.center_px() + v / (1 + self.distortion_at(xy))[..., None]

    def local(self, ij, h=0.25):
        """First and second derivatives of the picture by grid position: A (N, 2, 2), Q (N, 2, 3) (see grid_nodes)."""
        ij = np.asarray(ij, float)
        e1, e2 = np.array([h, 0.0]), np.array([0.0, h])
        f = self.image
        f0, a, b, c, d = f(ij), f(ij + e1), f(ij - e1), f(ij + e2), f(ij - e2)
        A = np.stack([(a - b) / (2 * h), (c - d) / (2 * h)], 2)
        uu, vv = (a + b - 2 * f0) / h ** 2, (c + d - 2 * f0) / h ** 2
        uv = (f(ij + e1 + e2) - f(ij + e1 - e2) - f(ij - e1 + e2) + f(ij - e1 - e2)) / (4 * h ** 2)
        return A, np.stack([0.5 * uu, uv, 0.5 * vv], 2)

    def jacobian_center(self):
        """d(px)/d(cell) of the ideal picture at the center of distortion."""
        g = np.linalg.solve(self.H, np.append(self.c, 1.0))
        g = g[:2] / g[2]
        h = 1e-4
        return np.stack([(homography(self.H, g + np.array(e) * h) - homography(self.H, g - np.array(e) * h)) / (2 * h)
                         for e in ((1.0, 0.0), (0.0, 1.0))], 1) * self.R / self.span


#: the center of distortion is near the middle of the image, give or take this much (half diagonals). It counts as one
#: measurement among all the nodes, so it decides only when there is too little distortion to show where the center is.
CENTER_PRIOR = 0.08
#: likewise the usual size of k1, k2, k3: lenses with 30 % distortion are rare, and the higher terms are smaller
TERM_PRIOR = np.array([0.3, 0.06, 0.03])


def usable(r):
    """The nodes the fit may use: line crossings with an arm missing are left out when 16 others remain."""
    b = r["border"] & (r["kind"] == "lines")
    return ~b if (~b).sum() >= 16 else np.ones(len(b), bool)


def fit(ij, xy, se, shape, terms=None, max_terms=3, use=None):
    """The model for nodes ij at xy (px) with standard errors se. Returns a dict with the model, the nodes kept, the
    residuals and the covariance of the parameters; None with too few nodes. use: which nodes may count at all."""
    H, W = shape
    mid = np.array([(W - 1) / 2, (H - 1) / 2])
    R = 0.5 * math.hypot(W, H)
    ij, xy = np.asarray(ij, float), np.asarray(xy, float)
    if len(ij) < 9:
        return None
    g0 = ij.mean(0)
    span = max(float(np.abs(ij - g0).max()), 1.0)
    p, x = (ij - g0) / span, (xy - mid) / R
    floor = max(0.004, float(np.median(se)))
    w0 = 1 / np.sqrt(np.asarray(se) ** 2 + floor ** 2)
    n = len(ij)

    def predict(q):
        u = homography(np.append(q[:8], 1.0).reshape(3, 3), p)
        v = u - q[8:10]
        r2 = (v ** 2).sum(1)
        s = np.zeros(n)
        for k in q[10:][::-1]:
            s = (s + k) * r2
        return q[8:10] + v * (1 + s)[:, None]

    def solve(q, keep, w):
        def f(q):
            e = ((predict(q) - x)[keep] * w[keep, None]).ravel() * R
            return np.concatenate([e, q[8:10] / CENTER_PRIOR, q[10:] / TERM_PRIOR[:len(q) - 10]])
        return least_squares(f, q, method="lm", x_scale=np.concatenate([np.ones(8), [0.1, 0.1], np.full(len(q) - 10, 0.05)]), max_nfev=400)

    # start: a plain grid through the central nodes
    d = np.hypot(*x.T)
    c = d <= np.sort(d)[min(n - 1, max(12, n // 4))]
    M = np.column_stack([np.ones(n), p])
    a = np.linalg.lstsq(M[c], x[c], rcond=None)[0]
    q = np.array([a[1, 0], a[2, 0], a[0, 0], a[1, 1], a[2, 1], a[0, 1], 0, 0, 0, 0, 0.0])
    use = np.ones(n, bool) if use is None else np.asarray(use, bool)
    keep = use.copy()
    fits = []

    def settle(q, keep):
        """Fit, and leave out nodes far from the rest (on dirt or damage)."""
        s = None
        for it in range(12):
            s = solve(q, keep, w0 * weight(q, keep) if it < 6 else w0)
            q = s.x
            r = np.hypot(*((predict(q) - x) * R).T)
            sc = 1.4826 * float(np.median(np.abs(r[keep] * w0[keep]))) / 1.25      # (a 2-D distance: median 1.18 sigma)
            px = 1.4826 * float(np.median(r[keep])) / 1.25
            new = (r * w0 < max(6 * sc, 5.0)) & (r < max(10 * px, 0.05))
            new &= use
            if new.sum() < max(9, 0.4 * use.sum()):
                new = use & (r * w0 <= np.sort((r * w0)[use])[int(max(9, 0.6 * use.sum())) - 1])
            if it >= 6 and (new == keep).all():
                break
            keep = new
        return q, keep, s

    def weight(q, keep):
        r = np.hypot(*((predict(q) - x) * R).T) * w0
        sc = 1.4826 * float(np.median(r[keep])) + 1e-9
        return 1 / np.sqrt(1 + (r / (2 * sc)) ** 2)

    top = terms if terms is not None else max_terms
    q, keep, s = settle(q, keep)
    for t in range(1, top + 1):
        if t > 1:
            q2, keep2, s2 = settle(np.append(q, 0.0), keep)
            fits.append((q2, keep2, s2))
        else:
            fits.append((q, keep, s))
        q, keep, s = fits[-1]
    # the number of terms: the smallest that does as well as more, on the nodes all of them keep
    common = np.logical_and.reduce([f[1] for f in fits])
    m = 2 * int(common.sum())
    best, choice = None, None
    for f in fits:
        e = ((predict(f[0]) - x)[common] * w0[common, None] * R).ravel()
        bic = m * math.log(float(np.mean(e ** 2)) + 1e-12) + 2.5 * len(f[0]) * math.log(m)
        if best is None or bic < best - 2:
            best, choice = bic, f
    if terms is not None:
        choice = fits[-1]
    q, keep, s = choice
    res = (x - predict(q)) * R
    dof = max(2 * int(keep.sum()) - len(q), 1)
    s2 = float(np.sum((res[keep] * w0[keep, None]) ** 2) / dof)
    J = s.jac
    cov = np.linalg.pinv(J.T @ J) * max(s2, 0.25)
    return {"model": Model(q, mid, R, g0, span), "keep": keep, "residual": res, "cov": cov, "chi2": s2,
            "rms_px": float(np.sqrt(np.mean(np.sum(res[keep] ** 2, 1)))), "terms": len(q) - 10}


def spread(f, value, h=1e-5):
    """Standard error of value(model) from the fit's covariance."""
    m = f["model"]
    base = np.atleast_1d(value(m))
    G = []
    for i in range(len(m.q)):
        q = m.q.copy()
        q[i] += h
        G.append((np.atleast_1d(value(Model(q, m.mid, m.R, m.g0, m.span))) - base) / h)
    G = np.array(G)
    return np.sqrt(np.maximum(np.einsum("ik,ij,jk->k", G, f["cov"], G), 0))


def leftover(f, ij, xy):
    """The smooth part of what the radial model leaves, from a fifth-order surface (no lens model behind it): its size
    at the nodes and whether it is more than noise. Returns dict(rms_px, max_px, at, significant, surface)."""
    k = f["keep"]
    n = int(k.sum())
    deg = 5 if n >= 150 else 4 if n >= 80 else 3 if n >= 40 else 0
    if deg == 0:
        return {"rms_px": 0.0, "max_px": 0.0, "significant": False, "degree": 0}
    m = f["model"]
    x = (np.asarray(xy) - m.mid) / m.R
    e = [(a, b) for a in range(deg + 1) for b in range(deg + 1 - a)]
    M = np.stack([x[:, 0] ** a * x[:, 1] ** b for a, b in e], 1)
    r = f["residual"]
    q = np.linalg.lstsq(M[k], r[k], rcond=None)[0]
    s = np.einsum("ij,jk->ik", M, q)
    sse0, sse1 = float(np.sum(r[k] ** 2)), float(np.sum((r - s)[k] ** 2))
    dof = max(2 * (n - len(e)), 1)
    F = (sse0 - sse1) / (2 * len(e)) / max(sse1 / dof, 1e-18)
    mag = np.hypot(*s[k].T)
    i = int(np.argmax(mag))
    # the part above what noise alone would put into a surface with this many terms
    real = max(0.0, float(np.mean(mag ** 2)) - 2 * len(e) * sse1 / dof / n)
    return {"rms_px": math.sqrt(real), "max_px": float(mag[i]) if F > 2.5 else 0.0, "at": np.asarray(xy)[k][i].round(1).tolist(),
            "significant": bool(F > 2.5), "F": round(F, 2), "degree": deg}


def measure(r, img):
    """Nodes and model, each improved with the other: (nodes, fit). The light level is taken both ways (mean over a
    cell, smooth surface) and the one whose nodes fit better is kept."""
    from grid_nodes import refine
    f = fit(r["ij"], r["xy"], r["se"], img.shape)
    if f is None:
        return r, None
    best = None
    for surface in ((False, True) if len(r["xy"]) <= 1500 else (False,)):
        a, g = r, f
        for _ in range(2):
            a = refine(dict(r, xy=a["xy"], se=a["se"]), g["model"], img, surface)
            g = fit(a["ij"], a["xy"], a["se"], img.shape, use=usable(a))
        n = max(int(g["keep"].sum()), 1)
        # (fewer nodes kept must not win by leaving out the difficult ones)
        s = g["rms_px"] * (len(r["xy"]) / n) ** 0.5
        if best is None or s < best[0]:
            best = (s, a, g)
    return best[1], best[2]
