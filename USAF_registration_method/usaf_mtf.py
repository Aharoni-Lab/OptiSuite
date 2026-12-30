"""
MTF from a registered USAF 1951 image: the system's point spread function is estimated from the bars, whose
exact positions the registration gives, and its Fourier transform is the MTF.

Why not from the bar contrasts? Each element gives one contrast, at one frequency, of a 3-bar square wave,
not a sine: that is the CTF, and turning it into an MTF (Coltman's series) needs the CTF at 3x, 5x, 7x the
frequency and assumes an endless square wave. Here every pixel near the bars is used instead:

    image(x) = B(x) + (T * h)(x)

T is the ideal slide (1 on a bar, 0 off it), rendered from the fitted pose at a fraction of a pixel, and h is
the system's pre-sampling PSF: optics, defocus, aberrations and the pixel's own area, all in one kernel. It is
solved for directly (non-parametric, on a grid s times finer than the pixels) by regularized least squares.
The bars' edges fall at all sub-pixel phases (the slide's scale is not a whole number of pixels, and the
target is usually turned a little), which is what lets h be finer than a pixel, as in the ISO 12233
slanted-edge method. h is 2D, so astigmatism and coma come out, and the MTF is |FT(h)| along any direction:
here across each kind of bar (the H sets' and the V sets' bar normal).

Only the bar sets are modeled (each with its own fitted transform). The numbers and squares are not, as real
slides draw them differently from the template: the pixels they light are left out, and an iteratively
reweighted fit takes care of dust and the like. A PSF is not negative, and that constraint is most of what
keeps noise out of the kernel. The PSF is estimated in one patch, around the limit where it matters, since
an aberrated objective's PSF changes across the field: the MTF is that of this patch.

What it can't see: PSF energy beyond the kernel radius (diffraction rings and aberration halos tens of pixels
out). That light lowers the true MTF at low frequencies by about as much as it holds, so for such optics the
curve reads a few percent high there.

Frequencies are in cycles per pixel and, with the pixel size from the fit, in line pairs per mm at the slide.
"""
from __future__ import annotations

import math

import cv2
import numpy as np
import scipy.fft as sfft

LAM = 20.0 / 729         # kernel smoothness weight, per pixel used (tuned on the synthetic benchmarks)
R_MAX = 24               # kernel radius cap, px (14 on a sub-pixel grid)
MIN_HALF = 80            # smallest patch half-side, px
MAX_PATCH = 360          # largest patch side, px
AT_HALF = 64             # largest patch half-side at a given place (at=), px
MAX_SUB = 760            # largest patch side on the sub-pixel grid (else a 1-px grid, for time)
SUPER = 4                # render supersampling within each sub-pixel (area coverage)


def _bars_template(bs):
    """The three bars of bar set bs as rectangles in template px."""
    x0, y0, x1, y1 = bs.box
    w = bs.w_t
    if bs.tag == "H":
        return [(x0, y0 + 2 * k * w, x1, y0 + 2 * k * w + w) for k in range(3)]
    return [(x0 + 2 * k * w, y0, x0 + 2 * k * w + w, y1) for k in range(3)]


def _apply(M, pts):
    pts = np.asarray(pts, float)
    return pts @ M[:2, :2].T + M[:2, 2]


def _expand(r, m):
    return (r[0] - m, r[1] - m, r[2] + m, r[3] + m)


def _corners(r):
    x0, y0, x1, y1 = r
    return np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)


def render_ideal(polys, X0, Y0, W, H, s):
    """Area coverage of the polygons (camera px) on a grid s times finer than the pixels, over camera px
    [X0, X0 + W) x [Y0, Y0 + H). Sub-pixel j's center is at camera X0 - 0.5 + (j + 0.5) / s, so pixel i's
    center is sub-pixel s i + (s - 1) / 2 (s odd)."""
    k = SUPER
    shift = 4
    canvas = np.zeros((H * s * k, W * s * k), np.uint8)
    f = s * k
    for P in polys:
        q = (np.asarray(P) - [X0 - 0.5, Y0 - 0.5]) * f - 0.5
        cv2.fillConvexPoly(canvas, np.round(q * (1 << shift)).astype(np.int32), 255, cv2.LINE_8, shift)
    T = cv2.resize(canvas.astype(np.float32) / 255.0, (W * s, H * s), interpolation=cv2.INTER_AREA)
    return T


class _Op:
    """y = sample(T conv g): T on the padded sub-pixel grid, g the kernel (2 R s + 1 square), samples at pixel
    centers of the patch. T's transform is computed once; each product is then one FFT and one inverse. Only every
    s-th sample is wanted, so the spectrum is folded s times first and the inverse is s times shorter each way."""

    def __init__(self, T, R, s, Hp, Wp):
        self.T, self.R, self.s, self.Hp, self.Wp = T, R, s, Hp, Wp
        K = self.K = 2 * R * s + 1
        self.c = (s - 1) // 2
        self.Ht, self.Wt = T.shape
        self.a, self.b = (sfft.next_fast_len(-(-(n + K - 1) // s), True) for n in (self.Ht, self.Wt))
        A, B = self.shape = (self.a * s, self.b * s)
        o = K - 1 + self.c                                          # the first sample, in the full convolution
        n = B // 2 + 1
        turn = np.exp(2j * np.pi * o / A * np.arange(A))[:, None] * np.exp(2j * np.pi * o / B * np.arange(n))
        self.FT = sfft.rfft2(T, self.shape, workers=-1) * turn      # (moved so that the first sample is at 0)
        # columns that fold onto each of the short transform's; past the middle, the mirrored one's conjugate
        k = np.arange(self.b // 2 + 1) + self.b * np.arange(s)[:, None]
        self.mirror = k >= n
        self.fold = np.where(self.mirror, B - k, k)
        # and for the adjoint: which of the short transform's columns each long one repeats
        q = np.arange(n) % self.b
        self.over = q > self.b // 2
        self.rep = np.where(self.over, self.b - q, q)

    def fwd(self, g):
        A, B = self.shape
        P = self.FT * sfft.fft(sfft.rfft(g, B, axis=1), A, axis=0, workers=-1)
        P = sfft.ifft(P.reshape(self.s, self.a, -1).sum(0), axis=0, workers=-1)[: self.Hp]
        Q = 0.0
        for i, m in zip(self.fold, self.mirror):
            c = P[:, i]
            Q = Q + np.where(m, np.conj(c), c)
        return sfft.irfft(Q, self.b, axis=1)[:, : self.Wp] / self.s ** 2

    def adj(self, r):
        A, B = self.shape
        U = sfft.fft(sfft.rfft(r, self.b, axis=1), self.a, axis=0, workers=-1)
        # (the mirrored column of a real image's transform: conjugate, with the rows mirrored too)
        V = U[:, self.rep]
        o = self.over
        V[:, o] = np.conj(U[(-np.arange(self.a)) % self.a][:, self.rep[o]])
        P = self.FT.reshape(self.s, self.a, -1) * np.conj(V)
        # P is the transform of the correlation turned back by the first sample's offset K - 1 + c: out[n], n < K, lies at
        # n - (K - 1), so the kernel comes out reversed, as wanted, from the last place back
        cor = sfft.ifft(P.reshape(A, -1), axis=0, workers=-1)
        K = self.K
        i = (np.arange(K) - (K - 1)) % A
        cor = sfft.irfft(cor[i], B, axis=1)[:, (np.arange(K) - (K - 1)) % B]
        return cor[::-1, ::-1]


def _lap(g):
    """Discrete Laplacian (zero outside), its own adjoint."""
    p = np.pad(g, 1)
    return 4 * g - p[:-2, 1:-1] - p[2:, 1:-1] - p[1:-1, :-2] - p[1:-1, 2:]


def _cg(A, rhs, g, iters):
    r = rhs - A(g)
    p = r.copy()
    rr = float(np.sum(r * r))
    r0 = rr
    for _ in range(iters):
        Ap = A(p)
        a = rr / max(float(np.sum(p * Ap)), 1e-30)
        g = g + a * p
        r = r - a * Ap
        rn = float(np.sum(r * r))
        if rn < 1e-12 * r0:
            break
        p = r + (rn / rr) * p
        rr = rn
    return g


def solve_psf(y, wts, op: _Op, lam, iters=150, g0=None, outer=3, log=None):
    """Weighted least squares for kernel g >= 0 and a background plane B:  y = B + T * g.

    Penalty lam ||L g||^2 (smoothness; L the Laplacian). g and B by conjugate gradients, jointly (solved in
    turn, a wide flat tail of g and the background trade off and drift). A PSF is not negative: after each
    solve, cells that came out negative are fixed at 0 and the rest solved again (an active set), which
    removes most of the ripple noise puts into an unconstrained kernel. IRLS: residuals beyond 3 robust
    sigmas are weighted down (dust, fibers, hot pixels, anything else the model doesn't have)."""
    Hp, Wp = y.shape
    yy, xx = np.mgrid[0:Hp, 0:Wp]
    P = np.stack([np.ones(Hp * Wp), (xx.ravel() - Wp / 2) / Wp, (yy.ravel() - Hp / 2) / Hp], 1)
    K = op.K
    n = K * K
    g = np.zeros((K, K)) if g0 is None else g0.copy()
    bcoef = np.zeros(3)
    w = wts.copy()
    for it in range(outer):
        act = np.ones(n + 3, bool)
        nn = np.concatenate([np.ones(n, bool), np.zeros(3, bool)])
        x = np.concatenate([g.ravel(), bcoef])
        rhs = np.concatenate([op.adj(w * y).ravel(), P.T @ (w * y).ravel()])
        for _ in range(4):                      # active set: negative cells held at 0
            m_ = act.astype(float)

            def A(v):
                v = v * m_
                gv, bv = v[:n].reshape(K, K), v[n:]
                r = w * (op.fwd(gv) + (P @ bv).reshape(Hp, Wp))
                return np.concatenate([(op.adj(r) + lam * _lap(_lap(gv))).ravel(), P.T @ r.ravel()]) * m_
            x = _cg(A, rhs * m_, x * m_, iters) * m_
            neg = nn & (x < 0)
            if not neg.any():
                break
            act &= ~neg
            x[neg] = 0.0
        x[nn & (x < 0)] = 0.0
        g, bcoef = x[:n].reshape(K, K).copy(), x[n:].copy()
        res = y - op.fwd(g) - (P @ bcoef).reshape(Hp, Wp)
        sig = 1.4826 * float(np.median(np.abs(res[wts > 0]))) + 1e-9
        w = wts * np.where(np.abs(res) > 3 * sig, (3 * sig / np.maximum(np.abs(res), 1e-12)) ** 2, 1.0)
        if log:
            log(f"    PSF fit pass {it + 1}: robust residual {sig:.4g} of the bar amplitude, "
                f"{100 * np.mean(w[wts > 0] < 0.5):.1f} % of pixels weighted down")
    return g, res, sig


def mtf_along(g, s, n, f):
    """|FT(PSF)| along unit direction n (camera px), normalized at 0. f in cycles per pixel.

    The model blurs the ideal slide by the sub-pixel render's own area (a 1/s box in x and y) as well as by g,
    so the fitted g is the PSF with that box taken out: the PSF's transform is G times the box's."""
    K = g.shape[0]
    c = (K - 1) / 2
    yy, xx = np.mgrid[0:K, 0:K]
    d = ((xx - c) * n[0] + (yy - c) * n[1]).ravel() / s
    v = g.ravel()
    sel = v != 0
    G = np.exp(-2j * np.pi * np.outer(f, d[sel])) @ v[sel]
    box = np.sinc(f * n[0] / s) * np.sinc(f * n[1] / s)
    return np.abs(G * box) / abs(float(v.sum()))


def measure_mtf(raw, pf, rows, limit, sigma_px, clip, pixel_um, polarity, log=None, sat_level=None, tpl=None,
                _refined=False, at=None, keep_fit=False, R_min=None):
    """MTF around the limit (or the finest located element). Returns a dict, or None if there is too little.

    `at` = (x, y, line width px): a patch centered there instead, sized for bars of that width (for PSFs across
    the field). `keep_fit`: also return the patch's data, weights and forward operator under "_fit"."""
    H, W = raw.shape
    sets = []                       # (bs, M) of located bar sets
    byname = {f"G{r['group']}E{r['element']}": r for r in rows}
    goff = getattr(pf, "goff", 0)
    for v in pf.fits.values():
        r = byname.get(f"G{v.bs.group + goff}E{v.bs.element}")
        if v.how in ("matched", "predicted") and r is not None and ((r["in_image"] and r["located"]) or (
                v.how == "matched" and r.get("partly_in_view") and r.get(f"in_image_{v.bs.tag}"))):
            sets.append((v, r))
    matched = [(v, r) for v, r in sets if v.how == "matched"]
    if len(matched) < 4:
        return None
    # where: the patch is centered on a matched bar set as close in frequency to the limit (else the finest
    # matched element) as can be, among those with at least four bar sets around them
    ref = limit
    if ref is None:
        ref = max((r for _, r in matched), key=lambda r: r["lp_per_mm"])
    w_lim = ref["line_width_px"]
    # kernel radius from the blur estimate
    R = int(np.clip(math.ceil(3.5 * max(sigma_px, 0.5) + 2.0), 3, R_MAX))
    if R_min:
        R = int(min(max(R, R_min), R_MAX))
    # sub-pixel grid: finer where the MTF reaches the pixel scale; a wide blur has none left there
    s = 5 if R <= 5 else (3 if sigma_px < 3.0 else 1)
    if s > 1:
        R = min(R, 14)
    at_req = at
    if at_req is not None:
        w_lim = at_req[2]
    half = int(np.clip(12 * w_lim + 2 * R, MIN_HALF, MAX_PATCH / 2))
    if at_req is not None:          # a small patch: the PSF there, wherever it falls on the bars
        half = int(np.clip(6 * w_lim + 2 * R, 4 * R + 8, AT_HALF))
    if s > 1 and 2 * half * s > MAX_SUB:     # a large patch (a coarse limit): no finer grid, for time
        s = 1
    boxes = [(v, r, _apply(v.M, _corners(v.bs.box))) for v, r in sets]

    def patch_at(c):
        X0, Y0 = int(max(0, round(c[0] - half))), int(max(0, round(c[1] - half)))
        X1, Y1 = int(min(W, round(c[0] + half))), int(min(H, round(c[1] + half)))
        near = [(v, r, b) for v, r, b in boxes if not (b[:, 0].max() < X0 - R - 1 or b[:, 0].min() > X1 + R
                                                      or b[:, 1].max() < Y0 - R - 1 or b[:, 1].min() > Y1 + R)]
        inside = sum(1 for _, _, b in near if b[:, 0].min() >= X0 and b[:, 0].max() <= X1
                     and b[:, 1].min() >= Y0 and b[:, 1].max() <= Y1)
        return (X0, Y0, X1, Y1), near, inside
    order = sorted(matched, key=lambda t: abs(math.log(t[1]["lp_per_mm"] / ref["lp_per_mm"])))
    best = None
    if at_req is not None:
        c_at = np.array(at_req[:2], float)
        _, r_at = min(matched, key=lambda t: np.linalg.norm(
            _apply(t[0].M, [[(t[0].bs.box[0] + t[0].bs.box[2]) / 2, (t[0].bs.box[1] + t[0].bs.box[3]) / 2]])[0] - c_at))
        pt = patch_at(c_at)
        if not pt[1]:
            return None
        best = (c_at, r_at) + pt
    while best is None:             # a larger patch if no place has four bar sets (few in view, as near the limit)
        for v, r in order:
            c = _apply(v.M, [[(v.bs.box[0] + v.bs.box[2]) / 2, (v.bs.box[1] + v.bs.box[3]) / 2]])[0]
            pt = patch_at(c)
            if pt[2] >= 4:
                best = (c, r) + pt
                break
            if best is None or pt[2] > best[4]:
                best = (c, r) + pt
        if best[4] >= 4 or half >= MAX_PATCH // 2:
            break
        half = min(int(half * 1.5), MAX_PATCH // 2)
        best = None
    if s > 1 and 2 * half * s > MAX_SUB:
        s = 1
    (cx, cy), at, (X0, Y0, X1, Y1), near_sets, _ = best
    name = f"G{at['group']}E{at['element']}"
    Wp, Hp = X1 - X0, Y1 - Y0
    if Wp < 4 * R or Hp < 4 * R:
        return None
    # the ideal slide over the patch plus R px around it: every located bar set near it
    polys = [_apply(v.M, _corners(bb)) for v, _, _ in near_sets for bb in _bars_template(v.bs)]
    holes = [_apply(v.M, _corners(v.bs.box)) for v in pf.fits.values() if v.how == "unlocated"]
    if len(polys) < (3 if at_req is not None else 12):
        return None
    T = render_ideal(polys, X0 - R, Y0 - R, Wp + 2 * R, Hp + 2 * R, s).astype(np.float64)
    y = raw[Y0:Y1, X0:X1].astype(np.float64)
    wts = np.ones_like(y)
    clipped = 0.0
    if sat_level is not None:
        sat = y >= sat_level
        wts[sat] = 0.0
    if holes:
        m = np.zeros((Hp, Wp), np.uint8)
        for P in holes:
            cv2.fillConvexPoly(m, np.round(P - [X0, Y0] + 0).astype(np.int32), 1)
        m = cv2.dilate(m, np.ones((2 * R + 1, 2 * R + 1), np.uint8))
        wts[m > 0] = 0.0
    # only pixels within reach of a modeled bar: elsewhere is unmodeled slide (digits, squares) or empty
    near = cv2.dilate((T[(s - 1) // 2::s, (s - 1) // 2::s] > 0).astype(np.uint8),
                      np.ones((2 * R + 1, 2 * R + 1), np.uint8))[R:R + Hp, R:R + Wp]
    wts *= near[:Hp, :Wp]
    # element numbers: not in the model (a real slide's font differs from the template's), so the pixels
    # they can reach are left out. Left in, the kernel grows a faint far lobe to explain them. The number
    # sits beside the H set, on the side away from the V set, 1.5 line widths off, 3.4 wide (one digit).
    fitsd = pf.fits
    lab = np.zeros((Hp, Wp), np.uint8)
    for v, r in sets:
        if v.bs.tag != "H":
            continue
        vv = fitsd.get(v.bs.key[:-1] + "V")
        x0, y0, x1, y1 = v.bs.box
        w = v.bs.w_t
        if vv is not None and vv.bs.box[0] < x0:
            lb = (x1 + 1.0 * w, y0 - 0.5 * w, x1 + 5.5 * w, y1 + 0.5 * w)
        else:
            lb = (x0 - 5.5 * w, y0 - 0.5 * w, x0 - 1.0 * w, y1 + 0.5 * w)
        P = _apply(v.M, _corners(lb)) - [X0, Y0]
        cv2.fillConvexPoly(lab, np.round(P).astype(np.int32), 1)
    # (reach: the PSF core's, not the kernel's: the core carries nearly all of their light, and pixels
    # further off are good data on the kernel's tail)
    reach = int(min(R, math.ceil(2.5 * max(sigma_px, 0.5)) + 1))
    disk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * reach + 1, 2 * reach + 1))
    if lab.any():
        lab = cv2.dilate(lab, disk)
        wts[lab > 0] = 0.0
    if tpl is not None:
        # the rest of the slide near the patch (reference squares, group numbers, element numbers), drawn from
        # the template under each nearby bar set's own fit (the global pose is not accurate enough at this
        # scale), within a few line widths of that set: not in the model, so the pixels it can reach are
        # left out. Left in, the kernel grows a spurious ring to explain them.
        ink = np.zeros((Hp, Wp), bool)
        mfo = 2 * R
        for v, r, b in boxes:
            if b[:, 0].max() < X0 - mfo or b[:, 0].min() > X1 + mfo or b[:, 1].max() < Y0 - mfo \
                    or b[:, 1].min() > Y1 + mfo:
                continue
            Mp = np.array(v.M, float).copy()
            Mp[0, 2] -= X0
            Mp[1, 2] -= Y0
            win = np.zeros((Hp, Wp), np.uint8)
            cv2.fillConvexPoly(win, np.round(_apply(Mp, _corners(_expand(v.bs.box, 10 * v.bs.w_t)))).astype(np.int32), 1)
            ink |= (tpl.render(Mp, (Wp, Hp)) > 0.2) & (win > 0)
            gp = v.bs.group - v.bs.group % 2
            if gp in tpl.squares:
                sq = np.zeros((Hp, Wp), np.uint8)
                cv2.fillConvexPoly(sq, np.round(_apply(Mp, _corners(tpl.squares[gp]))).astype(np.int32), 1)
                ink |= sq > 0
        bars = cv2.dilate((T[(s - 1) // 2::s, (s - 1) // 2::s] > 0.02).astype(np.uint8),
                          np.ones((5, 5), np.uint8))[R:R + Hp, R:R + Wp]
        other = (ink & (bars == 0)).astype(np.uint8)
        if other.any():
            other = cv2.dilate(other, disk)
            wts[other > 0] = 0.0
    if wts.sum() < 200:
        return None
    if sat_level is not None:        # share of the bar pixels that are clipped (and left out)
        onbar = T[(s - 1) // 2::s, (s - 1) // 2::s][R:R + Hp, R:R + Wp] > 0.5
        clipped = float(sat[onbar].mean()) if onbar.any() else 0.0
    op = _Op(T, R, s, Hp, Wp)
    # scale: the data in units of the bar amplitude, so lam means the same on every image
    amp = float(np.percentile(y[wts > 0], 98) - np.percentile(y[wts > 0], 2)) or 1.0
    yn = (y - float(np.percentile(y[wts > 0], 2))) / amp
    if polarity < 0:                 # dark bars: flip, so the kernel is positive
        yn = 1.0 - yn
    # start: a Gaussian of the estimated blur
    K = op.K
    c = (K - 1) / 2
    gy, gx = np.mgrid[0:K, 0:K]
    sg = max(sigma_px, 0.5) * s
    g0 = np.exp(-((gx - c) ** 2 + (gy - c) ** 2) / (2 * sg * sg))
    g0 /= g0.sum()
    # ||L g||^2 of a kernel sampled s times per pixel (cell values ~ 1/s^2, second differences ~ 1/s^2 more,
    # s^2 cells per pixel) is ~ s^-6 of the same physical curvature: lam ~ s^6 keeps the smoothing the same
    # in camera pixels, whichever grid is used (LAM is set for s = 3)
    lam = LAM * float(wts.sum()) * (s / 3.0) ** 6
    g, res, sig = solve_psf(yn, wts, op, lam, g0=g0, log=log)
    # the blur estimate behind R, s and the masks' reach comes from the reader's Gaussian fit, which can be
    # well off (2-3x, on a poor fit); a support much wider than the PSF lets a faint pedestal grow in it,
    # and over-wide masks drop whole bar sets. So: the core's width from this kernel (a Gaussian's 50 %
    # energy radius is 1.18 sigma), and if it is much narrower, all of it again with that.
    if not _refined and np.isfinite(g).all() and g.sum() > 0:
        rr = np.hypot(gx - c, gy - c) / s
        o = np.argsort(rr.ravel())
        cum = np.cumsum(g.ravel()[o]) / g.sum()
        sig_core = float(rr.ravel()[o][np.searchsorted(cum, 0.5)]) / 1.1774
        if sig_core < 0.7 * sigma_px:
            if log:
                log(f"    the kernel's core is {sig_core:.2f} px (sigma), not {sigma_px:.2f}: again with that")
            again = measure_mtf(raw, pf, rows, limit, max(sig_core, 0.5), clip, pixel_um, polarity, log=log,
                                sat_level=sat_level, tpl=tpl, _refined=True, at=at_req, keep_fit=keep_fit,
                                R_min=R_min)
            if again is not None:
                return again
    if not np.isfinite(g).all() or g.sum() <= 0:
        return None
    g = g / g.sum()
    rr = np.hypot(gx - c, gy - c) / s
    o = np.argsort(rr.ravel())
    core_sigma = float(rr.ravel()[o][np.searchsorted(np.cumsum(g.ravel()[o]), 0.5)]) / 1.1774
    # directions: across the H bars (the template's y) and across the V bars (its x), in camera px
    vH = [v for v, _ in matched if v.bs.tag == "H"]
    M0 = (vH[0] if vH else matched[0][0]).M
    nH = M0[:2, :2] @ np.array([0.0, 1.0])
    nV = M0[:2, :2] @ np.array([1.0, 0.0])
    nH, nV = nH / np.linalg.norm(nH), nV / np.linalg.norm(nV)
    f = np.round(np.arange(0, 1.0001, 0.01), 4)
    mH, mV = mtf_along(g, s, nH, f), mtf_along(g, s, nV, f)
    # radial average (all directions)
    angs = np.linspace(0, math.pi, 12, endpoint=False)
    mR = np.mean([mtf_along(g, s, np.array([math.cos(a), math.sin(a)]), f) for a in angs], 0)

    def crossing(m, level):
        i = np.nonzero(m < level)[0]
        if not len(i) or i[0] == 0:
            return None
        j = i[0]
        return float(f[j - 1] + (m[j - 1] - level) / (m[j - 1] - m[j]) * (f[j] - f[j - 1]))

    to_lpmm = 1000.0 / pixel_um if pixel_um else None
    out = {
        "method": "known-target PSF estimate (registered bar sets, sub-pixel kernel, regularized least squares)",
        "patch_px": [X0, Y0, X1, Y1], "patch_center_px": [round(float(cx), 1), round(float(cy), 1)],
        "around_element": name, "kernel_radius_px": R, "subpixel": s,
        "residual_rms_rel": round(sig, 5), "pixels_used": int((wts > 0).sum()),
        "clipped_bar_pixels": round(clipped, 4),
        "core_sigma_px": round(core_sigma, 3),
        "direction_H_deg": round(math.degrees(math.atan2(nH[1], nH[0])) % 180, 2),
        "direction_V_deg": round(math.degrees(math.atan2(nV[1], nV[0])) % 180, 2),
        "freq_cyc_per_px": f.tolist(),
        "freq_lp_per_mm": (f * to_lpmm).round(3).tolist() if to_lpmm else None,
        "mtf_H": mH.round(4).tolist(), "mtf_V": mV.round(4).tolist(), "mtf_radial": mR.round(4).tolist(),
        "nyquist_cyc_per_px": 0.5,
    }
    for tag, m in (("H", mH), ("V", mV), ("radial", mR)):
        for lvl in (0.5, 0.2, 0.1):
            c_ = crossing(m, lvl)
            out[f"mtf{int(lvl * 100)}_{tag}_cyc_per_px"] = None if c_ is None else round(c_, 4)
            out[f"mtf{int(lvl * 100)}_{tag}_lp_per_mm"] = None if c_ is None or not to_lpmm else round(c_ * to_lpmm, 2)
        out[f"mtf_at_nyquist_{tag}"] = round(float(np.interp(0.5, f, m)), 4)
    out["_psf"] = g
    if keep_fit:
        out["_fit"] = {"y": yn, "wts": wts, "op": op, "s": s, "R": R, "X0": X0, "Y0": Y0, "sigma": sig}
    return out


# --------------------------------------------------------------------------------------------------
# slanted edge: an independent measurement from the largest bar edges
# --------------------------------------------------------------------------------------------------

SE_BIN = 0.25            # ESF bin, px (ISO 12233's 4x oversampling)
SE_MAX_SETS = 8          # largest suitable bar sets used per direction
SE_MAX_WINDOW = 32.0     # largest ESF half-window, px
SE_MAX_SHIFT = 3.0       # an edge may sit this far (px) from where the registration puts it
SE_SEG = 20.0            # segment along an edge for its levels and center, px


def _crossing(f, m, level):
    i = np.nonzero(m < level)[0]
    if not len(i) or i[0] == 0:
        return None
    j = i[0]
    return float(f[j - 1] + (m[j - 1] - level) / (m[j - 1] - m[j]) * (f[j] - f[j - 1]))


def _edge_samples(raw, v, h, polarity, sat_level):
    """Every pixel within h px of each long bar edge of bar set v (away from the bar ends): its signed
    distance across the edge in camera px (positive into the bar), its value and its position along the edge,
    and where the used stretch of the edge runs in the image. One dict per edge; `clipped` marks an edge with
    saturated pixels (its top is flat, not blurred)."""
    H, W = raw.shape
    M = np.array(v.M, float)
    Minv = np.linalg.inv(M)
    bs = v.bs
    x0, y0, x1, y1 = bs.box
    w = bs.w_t
    a_ax, c_ax = (0, 1) if bs.tag == "H" else (1, 0)        # template axis along the bars, and across them
    g_across = np.linalg.norm(Minv[c_ax, :2])                 # template px per camera px, across
    g_along = np.linalg.norm(Minv[a_ax, :2])
    lo_a, hi_a = (x0, x1) if bs.tag == "H" else (y0, y1)
    base = y0 if bs.tag == "H" else x0
    trim = (h + 1.0) * g_along                                # keep clear of the bar ends' own edges
    box = _apply(M, _corners(_expand(bs.box, (h + 2) * g_across)))
    X0, Y0 = int(max(0, np.floor(box[:, 0].min()))), int(max(0, np.floor(box[:, 1].min())))
    X1, Y1 = int(min(W, np.ceil(box[:, 0].max()) + 1)), int(min(H, np.ceil(box[:, 1].max()) + 1))
    if X1 - X0 < 4 or Y1 - Y0 < 4:
        return []
    yy, xx = np.mgrid[Y0:Y1, X0:X1]
    t = np.stack([xx.ravel(), yy.ravel()], 1).astype(np.float64) @ Minv[:2, :2].T + Minv[:2, 2]
    vals = raw[Y0:Y1, X0:X1].ravel().astype(np.float64)
    along, across = t[:, a_ax], t[:, c_ax]
    keep_a = (along >= lo_a + trim) & (along <= hi_a - trim)
    out = []
    for k in range(6):
        e = base + k * w
        d = (across - e) / g_across * (1.0 if k % 2 == 0 else -1.0)       # camera px, + into the bar
        sel = keep_a & (np.abs(d) <= h + SE_MAX_SHIFT)
        if sel.sum() < 20:
            continue
        ends = [[lo_a + trim, e], [hi_a - trim, e]] if bs.tag == "H" else [[e, lo_a + trim], [e, hi_a - trim]]
        p0, p1 = _apply(M, ends)
        val = vals[sel]
        out.append({"k": k, "from": p0, "to": p1, "d": d[sel], "val": val * (1.0 if polarity > 0 else -1.0),
                    "al": along[sel] / g_along,
                    "clipped": bool(sat_level is not None and np.mean(val >= sat_level) > 0.005)})
    return out


def slanted_edge_mtf(raw, pf, rows, sigma_px, pixel_um, polarity, sat_level=None, log=None, sets=None):
    """ISO 12233-style slanted-edge MTF from the long edges of the largest suitable matched bar sets, across
    each kind of bar. Independent of the PSF fit: only the registration (where the edges are) is shared.

    An edge is suitable when the bars are wide enough that the edge's whole spread fits between it and the
    next edge: line width >= 2 h, h = 4 core sigmas (and >= 4 px). Each edge's pixels are placed by their
    exact distance across it; the edge is normalized by its own dark and bright levels, centered on its own
    line spread function (registration leaves a fraction of a pixel), and the edges are pooled. The pooled
    ESF is binned at 1/4 px, differentiated, tapered at its ends, and Fourier-transformed; the bin and the
    derivative's own transfer are divided out. Because the slide is turned against the pixels and its scale
    is not a whole number of pixels, the pooled edges fill the sub-pixel bins (reported as
    `bins_filled`).

    `sets` (names such as "G2E1H") limits it to those bar sets, e.g. one at a time for a map across the field."""
    goff = getattr(pf, "goff", 0)
    byname = {f"G{r['group']}E{r['element']}": r for r in rows}
    f = np.round(np.arange(0, 1.0001, 0.01), 4)
    h_req = max(4.0, 4.0 * max(sigma_px, 0.25))
    to_lpmm = 1000.0 / pixel_um if pixel_um else None
    out = {"method": "slanted edge (ISO 12233 style) on the long edges of the largest bar sets",
           "freq_cyc_per_px": f.tolist(), "freq_lp_per_mm": (f * to_lpmm).round(3).tolist() if to_lpmm else None,
           "min_window_px": round(h_req, 2)}
    for tag in "HV":
        cand = []
        for v in pf.fits.values():
            r = byname.get(f"G{v.bs.group + goff}E{v.bs.element}")
            if v.bs.tag != tag or v.how != "matched" or r is None or not r.get(f"in_image_{tag}", r["in_image"]):
                continue
            if sets is not None and out_name_(v, goff) not in sets:
                continue
            Minv = np.linalg.inv(np.array(v.M, float))
            w_px = v.bs.w_t / np.linalg.norm(Minv[1 if tag == "H" else 0, :2])
            cand.append((w_px, v, r))
        cand.sort(key=lambda t: -t[0])
        suit, skipped = [], []
        for c in cand:
            if c[0] < 2 * h_req or len(suit) >= SE_MAX_SETS:
                continue
            # a set with every edge clipped adds nothing: don't let it take one of the places
            es = _edge_samples(raw, c[1], h_req, polarity, sat_level)
            if es and all(e["clipped"] for e in es):
                skipped.append(c)
                continue
            suit.append(c)
        if not suit and skipped:
            suit = skipped[:SE_MAX_SETS]          # all clipped: kept, so the figure and the reason show them
        if not suit:
            # none wide enough: a window cut short of the edge's spread loses its tails and reads far too
            # high (tested: MTF50 +15 % to +90 %), so there is no slanted-edge MTF this way
            out[f"mtf_{tag}"] = None
            out[f"why_not_{tag}"] = (f"no matched bar set with lines >= {2 * h_req:.0f} px (the widest: "
                                     f"{cand[0][0]:.1f} px)" if cand else "no matched bar sets")
            continue
        # the widest window the chosen bars allow (half a line), for an aberrated PSF's tails, up to 32 px
        h = float(min(max(h_req, 0.5 * suit[-1][0] - 0.5), SE_MAX_WINDOW))
        edges, n_clip, recs = [], 0, []
        for w_px, v, r in suit:
            for e in _edge_samples(raw, v, h, polarity, sat_level):
                rec = {"bar_set": out_name_(v, goff), "edge": e["k"] + 1,
                       "rising_into_bar": e["k"] % 2 == 0,
                       "from_px": [round(float(e["from"][0]), 1), round(float(e["from"][1]), 1)],
                       "to_px": [round(float(e["to"][0]), 1), round(float(e["to"][1]), 1)], "status": "used"}
                recs.append(rec)
                if e["clipped"]:
                    n_clip += 1
                    rec["status"] = "clipped"
                else:
                    edges.append((e["d"], e["val"], e["al"], rec))
        # per edge: its own levels, center and contrast
        nb = int(round(2 * h / SE_BIN))
        bins = -h + (np.arange(nb) + 0.5) * SE_BIN
        norm, amps = [], []
        cb = np.arange(-h - SE_MAX_SHIFT, h + SE_MAX_SHIFT + 1e-9, 0.5)

        def centroid(d, vn):
            """Center of an edge: the centroid of the LSF of a coarse (1/2 px) binned ESF, near its peak only
            (far out the LSF is noise, which would drag it)."""
            idx = np.digitize(d, cb) - 1
            ok = (idx >= 0) & (idx < len(cb) - 1)
            cnt = np.bincount(idx[ok], minlength=len(cb) - 1)
            if (cnt > 0).sum() < 4:
                return None
            esf = np.bincount(idx[ok], vn[ok], minlength=len(cb) - 1) / np.maximum(cnt, 1)
            if np.any(cnt == 0):
                good = cnt > 0
                esf = np.interp(np.arange(len(esf)), np.nonzero(good)[0], esf[good])
            lsf = np.diff(esf)
            mid = cb[1:-1]                            # the difference of bins i, i+1 sits on their border
            ip = int(np.argmax(lsf))
            wl = np.clip(lsf, 0, None) * (np.abs(mid - mid[ip]) <= max(2.0, 3.0 * sigma_px))
            return float(np.sum(wl * mid) / wl.sum()) if wl.sum() > 0 else None

        def levels(d, val, al, segs):
            """Dark and bright levels of an edge in each segment along it (light can change along a bar, and
            with the edge nearly parallel to the pixel rows, position along it is sub-pixel phase), and the
            normalized values. None if a segment has no clear levels."""
            vn = np.empty_like(val)
            amp = []
            for lo_s, hi_s in segs:
                m_ = (al >= lo_s) & (al <= hi_s)
                dk, br = m_ & (d < -0.6 * h) & (d >= -h), m_ & (d > 0.6 * h) & (d <= h)
                if dk.sum() < 3 or br.sum() < 3:
                    return None, None
                lo, hi = np.median(val[dk]), np.median(val[br])
                if hi <= lo:
                    return None, None
                vn[m_] = (val[m_] - lo) / (hi - lo)
                amp.append(hi - lo)
            return vn, float(np.median(amp))

        for d, val, al, rec in edges:
            nseg = int(np.clip((al.max() - al.min()) / SE_SEG, 1, 12))
            qs = np.quantile(al, np.linspace(0, 1, nseg + 1))
            qs[0] -= 1e-6; qs[-1] += 1e-6
            segs = list(zip(qs[:-1], qs[1:]))
            vn, amp = levels(d, val, al, segs)
            if vn is None:
                rec["status"] = "no contrast"
                continue
            # where the edge is, along its length: the registration can be a few px off on a real slide, and
            # its angle a little off, which on a long edge is a fraction of a pixel end to end. So, as in
            # ISO 12233, the center is found in segments along the edge and fitted with a line.
            pts = []
            for lo_s, hi_s in segs:
                m_ = (al >= lo_s) & (al <= hi_s)
                c_ = centroid(d[m_], vn[m_]) if m_.sum() > 20 else None
                if c_ is not None:
                    pts.append((0.5 * (lo_s + hi_s), c_))
            if not pts:
                rec["status"] = "no contrast"
                continue
            pts = np.array(pts)
            if len(pts) >= 3:
                b, a = np.polyfit(pts[:, 0] - al.mean(), pts[:, 1], 1)
            else:
                b, a = 0.0, float(np.mean(pts[:, 1]))
            shift = a + b * (al - al.mean())
            rec["offset_px"] = round(float(a), 3)
            rec["offset_slope_px_per_100px"] = round(float(100 * b), 3)
            if np.abs(shift).max() > SE_MAX_SHIFT:
                rec["status"] = f"off by > {SE_MAX_SHIFT:g} px"
                continue
            d = d - shift
            vn, amp = levels(d, val, al, segs)           # again, about the edge where it really is
            if vn is None:
                rec["status"] = "no contrast"
                continue
            rec["contrast"] = round(amp, 3)
            norm.append((d, vn, rec))
            amps.append(amp)
        if len(norm) < 3:
            out[f"mtf_{tag}"] = None
            out[f"edges_{tag}"] = recs
            out[f"why_not_{tag}"] = (f"{n_clip} of the edges of {', '.join(out_name_(v, goff) for _, v, _ in suit)} "
                                     f"are clipped" if n_clip else "too few usable edges")
            continue
        amps = np.array(amps)
        keep = amps >= 0.5 * np.median(amps)                   # dust, a damaged bar
        for (_, _, rec), k in zip(norm, keep):
            if not k:
                rec["status"] = "dim"
        D = np.concatenate([d for (d, _, _), k in zip(norm, keep) if k])
        V = np.concatenate([v_ for (_, v_, _), k in zip(norm, keep) if k])
        sel = np.abs(D) < h
        D, V = D[sel], V[sel]
        idx = np.clip(((D + h) / SE_BIN).astype(int), 0, nb - 1)
        cnt = np.bincount(idx, minlength=nb)
        esf = np.bincount(idx, V, minlength=nb) / np.maximum(cnt, 1)
        filled = float(np.mean(cnt > 0))
        if filled < 1.0:
            good = cnt > 0
            esf = np.interp(np.arange(nb), np.nonzero(good)[0], esf[good])
        lsf = np.gradient(esf, SE_BIN)
        # taper: flat over the middle, a cosine over the outer quarter on each side
        u = np.abs(bins) / h
        taper = np.where(u < 0.75, 1.0, 0.5 * (1 + np.cos(np.pi * (u - 0.75) / 0.25)))
        lsf_raw = lsf.copy()
        lsf = lsf * taper
        G = np.abs(np.exp(-2j * np.pi * np.outer(f, bins)) @ lsf)
        G /= G[0]
        corr = np.sinc(f * SE_BIN) * np.sinc(2 * f * SE_BIN)         # bin width; central difference
        m = G / np.maximum(corr, 0.2)
        n_used = int(keep.sum())
        cx = np.mean([_apply(np.array(v.M, float), [[(v.bs.box[0] + v.bs.box[2]) / 2,
                                                       (v.bs.box[1] + v.bs.box[3]) / 2]])[0] for _, v, _ in suit], 0)
        Minv = np.linalg.inv(np.array(suit[0][1].M, float))
        nrm = Minv[1 if tag == "H" else 0, :2]
        nrm = nrm / np.linalg.norm(nrm)
        ang = math.degrees(math.atan2(nrm[1], nrm[0])) % 90
        out[f"mtf_{tag}"] = m.round(4).tolist()
        out[f"esf_{tag}"] = {"d_px": bins.round(3).tolist(), "value": esf.round(4).tolist(),
                             "lsf": lsf_raw.round(4).tolist(), "taper": taper.round(4).tolist()}
        out[f"edges_{tag}"] = recs
        # a sample of the pooled pixels, for the picture of how it was measured (not written to the JSON)
        rs_ = np.random.default_rng(0)
        pick = rs_.choice(len(D), min(len(D), 6000), replace=False)
        out[f"_samples_{tag}"] = (D[pick], V[pick])
        out[f"direction_{tag}_deg"] = round(math.degrees(math.atan2(nrm[1], nrm[0])) % 180, 2)
        out[f"edge_tilt_to_pixel_grid_{tag}_deg"] = round(min(ang, 90 - ang), 2)
        out[f"bar_sets_{tag}"] = [out_name_(v, goff) for _, v, _ in suit]
        out[f"line_width_px_{tag}"] = [round(float(w_), 2) for w_, _, _ in suit]
        out[f"edges_used_{tag}"] = n_used
        out[f"edges_clipped_{tag}"] = n_clip
        out[f"bins_filled_{tag}"] = round(filled, 3)
        out[f"window_{tag}_px"] = round(float(h), 2)
        out[f"center_{tag}_px"] = [round(float(cx[0]), 1), round(float(cx[1]), 1)]
        for lvl in (0.5, 0.2, 0.1):
            c_ = _crossing(f, m, lvl)
            out[f"mtf{int(lvl * 100)}_{tag}_cyc_per_px"] = None if c_ is None else round(c_, 4)
            out[f"mtf{int(lvl * 100)}_{tag}_lp_per_mm"] = None if c_ is None or not to_lpmm else round(c_ * to_lpmm, 2)
        out[f"mtf_at_nyquist_{tag}"] = round(float(np.interp(0.5, f, m)), 4)
        # the LSF should have died away before the taper: if not, the window cuts its tails and the MTF reads high
        ls_ = np.convolve(lsf_raw, np.ones(5) / 5, mode="same")         # over 1.25 px, against bin noise
        pk = float(np.max(ls_)) or 1.0
        tail = float(np.max(np.abs(ls_[(u >= 0.75) & (u <= 0.85)]))) / pk
        out[f"lsf_at_window_edge_{tag}"] = round(tail, 3)
        if tail > 0.1:
            out[f"window_note_{tag}"] = (f"the blur nearly fills the window (the LSF is still {100 * tail:.0f} % of its "
                                         f"peak where the taper starts, ±{0.75 * h:.0f} px): its tails are cut, so this "
                                         "MTF reads somewhat high; larger bars would measure it fully")
        if n_used < 12:
            out[f"few_edges_note_{tag}"] = (f"only {n_used} usable edges (the rest clipped or left out): less certain "
                                            "than a measurement from a dozen or more; a shorter exposure that keeps "
                                            "the bars below saturation gives more")
        if out[f"edge_tilt_to_pixel_grid_{tag}_deg"] < 1.0:
            out[f"note_{tag}"] = (f"the edges are only {out[f'edge_tilt_to_pixel_grid_{tag}_deg']}° off the pixel grid "
                                  "(ISO 12233 asks for about 5°): the sub-pixel phases come from the bars' spacing "
                                  "and the slight tilt, and uneven light along a bar shows as ripple in the LSF; "
                                  "turning the target a few degrees gives a cleaner measurement")
        if log:
            log(f"    slanted edge {tag}: {n_used} edges of {', '.join(out[f'bar_sets_{tag}'])} "
                f"(lines {suit[-1][0]:.1f}-{suit[0][0]:.1f} px, window ±{h:.1f} px), {n_clip} clipped edges left out, "
                f"{100 * filled:.0f} % of the 1/4-px bins filled")
    return out


def out_name_(v, goff):
    return f"G{v.bs.group + goff}E{v.bs.element}{v.bs.tag}"


SE_STATUS_STYLE = {"used": dict(ls="-", lw=1.6, alpha=0.95),
                   "clipped": dict(color="red", ls="--", lw=1.2, alpha=0.9),
                   "off by > 3 px": dict(color="gray", ls=":", lw=1.4, alpha=0.9),
                   "dim": dict(color="magenta", ls=":", lw=1.4, alpha=0.9),
                   "no contrast": dict(color="gray", ls="-.", lw=1.0, alpha=0.8)}


def draw_slanted_edge(raw, se, title, path):
    """How the slanted-edge MTF was measured: which edges were used (and which left out, and why) on the
    image, the pooled edge spread function with its pixels, the line spread function, and the MTF."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.lines import Line2D

    cols = {"H": "tab:blue", "V": "tab:orange"}
    names = {"H": "across the horizontal lines", "V": "across the vertical lines"}
    fig = plt.figure(figsize=(16, 9.6))
    gs = fig.add_gridspec(3, 3, width_ratios=[1.35, 1, 1], height_ratios=[1, 1, 0.42])
    ai = fig.add_subplot(gs[0:2, 0])
    img = raw.astype(np.float64)
    lo, hi = np.percentile(img, [0.5, 99.5])
    ai.imshow(np.clip((img - lo) / max(hi - lo, 1e-9), 0, 1), cmap="gray", interpolation="nearest")
    pts = [p for t in "HV" for e in se.get(f"edges_{t}") or [] for p in (e["from_px"], e["to_px"])]
    labeled = set()
    for tag in "HV":
        for e in se.get(f"edges_{tag}") or []:
            st = dict(SE_STATUS_STYLE.get(e["status"], SE_STATUS_STYLE["no contrast"]))
            if e["status"] == "used":
                st["color"] = cols[tag]
            (x0, y0), (x1, y1) = e["from_px"], e["to_px"]
            ai.plot([x0, x1], [y0, y1], **st)
            if e["bar_set"] not in labeled:
                labeled.add(e["bar_set"])
                ai.annotate(e["bar_set"][:-1], ((x0 + x1) / 2, (y0 + y1) / 2), xytext=(4, 4),
                            textcoords="offset points", fontsize=7, color="yellow",
                            bbox=dict(boxstyle="round,pad=0.15", fc="black", alpha=0.5, lw=0))
    if pts:
        P = np.array(pts)
        pad = 0.08 * max(np.ptp(P[:, 0]), np.ptp(P[:, 1]), 60)
        ai.set_xlim(max(P[:, 0].min() - pad, -0.5), min(P[:, 0].max() + pad, img.shape[1] - 0.5))
        ai.set_ylim(min(P[:, 1].max() + pad, img.shape[0] - 0.5), max(P[:, 1].min() - pad, -0.5))
    leg = [Line2D([], [], color=cols["H"], lw=2, label="used: edge of a horizontal bar (MTF across H lines)"),
           Line2D([], [], color=cols["V"], lw=2, label="used: edge of a vertical bar (MTF across V lines)")]
    seen = {e["status"] for t in "HV" for e in se.get(f"edges_{t}") or []}
    why = {"clipped": "left out: clipped pixels", "off by > 3 px": "left out: > 3 px from where the fit puts it",
           "dim": "left out: under half the median contrast", "no contrast": "left out: no clear dark/bright levels"}
    for k_, lbl in why.items():
        if k_ in seen:
            leg.append(Line2D([], [], label=lbl, **SE_STATUS_STYLE[k_]))
    ai.legend(handles=leg, fontsize=7, loc="lower left", framealpha=0.85)
    ai.set_title("Which edges: the long edges of the largest bar sets, used stretch only", fontsize=10)
    ai.set_xticks([]); ai.set_yticks([])

    for j, tag in enumerate("HV"):
        a = fig.add_subplot(gs[0, 1 + j])
        e = se.get(f"esf_{tag}")
        if e is None:
            a.text(0.5, 0.5, f"no slanted-edge MTF {names[tag]}:\n{se.get(f'why_not_{tag}')}", ha="center",
                   va="center", wrap=True, fontsize=8, transform=a.transAxes)
            a.set_axis_off()
            continue
        smp = se.get(f"_samples_{tag}")
        if smp is not None:
            a.plot(smp[0], smp[1], ".", ms=1.2, color=cols[tag], alpha=0.25, label="pixels (a sample), by distance")
        a.plot(e["d_px"], e["value"], "k-", lw=1.3, label=f"binned at {SE_BIN} px (ESF)")
        a.axvline(0, color="gray", lw=0.6)
        a.set_xlabel("distance across the edge (camera px, + into the bar)")
        a.set_ylabel("normalized value (dark 0, bright 1)")
        a.set_ylim(-0.25, 1.25)
        a.set_title(f"Edge spread {names[tag]}: {se[f'edges_used_{tag}']} edges pooled\n"
                    f"edges {se[f'edge_tilt_to_pixel_grid_{tag}_deg']}° off the pixel grid, "
                    f"{100 * se[f'bins_filled_{tag}']:.0f} % of bins filled", fontsize=9,
                    color="firebrick" if se[f"edge_tilt_to_pixel_grid_{tag}_deg"] < 1.0 else "black")
        a.legend(fontsize=7, loc="upper left"); a.grid(alpha=0.3)

    a = fig.add_subplot(gs[1, 1])
    for tag in "HV":
        e = se.get(f"esf_{tag}")
        if e is None:
            continue
        l_ = np.array(e["lsf"]); t_ = np.array(e["taper"])
        mx = l_.max() if l_.max() > 0 else 1
        a.plot(e["d_px"], l_ / mx, color=cols[tag], lw=1.3, label=f"LSF {names[tag]}")
        if tag == "H" or se.get("esf_H") is None:
            a.plot(e["d_px"], t_, "--", color="gray", lw=0.9, label="taper applied before the FT")
    a.set_xlabel("distance across the edge (camera px)"); a.set_ylabel("LSF (peak = 1)")
    a.set_title("Line spread: the derivative of the ESF", fontsize=9)
    a.legend(fontsize=7); a.grid(alpha=0.3)

    a = fig.add_subplot(gs[1, 2])
    f = np.array(se["freq_cyc_per_px"])
    sel = f <= 0.75
    for tag in "HV":
        if se.get(f"mtf_{tag}") is None:
            continue
        a.plot(f[sel], np.array(se[f"mtf_{tag}"])[sel], color=cols[tag], lw=1.6,
               label=f"{names[tag]}: MTF50 {se.get(f'mtf50_{tag}_cyc_per_px')} cyc/px"
                     + (f" ({se.get(f'mtf50_{tag}_lp_per_mm')} lp/mm)" if se.get(f"mtf50_{tag}_lp_per_mm") else ""))
        m50 = se.get(f"mtf50_{tag}_cyc_per_px")
        if m50:
            a.plot([m50], [0.5], "v", color=cols[tag], ms=7)
    a.axvline(0.5, color="k", lw=0.8, ls=":", label="Nyquist")
    a.axhline(0.5, color="gray", lw=0.6, ls="--")
    a.set_ylim(-0.02, 1.05); a.set_xlim(0, 0.75)
    a.set_xlabel("cycles per pixel"); a.set_ylabel("MTF")
    a.set_title("MTF: |Fourier transform of the LSF|, bin and derivative divided out", fontsize=9)
    a.legend(fontsize=7); a.grid(alpha=0.3)

    at = fig.add_subplot(gs[2, :])
    at.set_axis_off()
    lines = ["How it was measured (ISO 12233 style):"]
    lines.append(f"1. Bar sets: the largest matched ones whose lines are at least 2 x the window wide, so an edge's whole "
                 f"blur fits before the next edge (window >= {se.get('min_window_px')} px = 4 x the PSF core width); up to "
                 f"{SE_MAX_SETS} per direction, all six long edges of each, the bar ends trimmed off.")
    for tag in "HV":
        if se.get(f"mtf_{tag}") is not None:
            bsets = se[f"bar_sets_{tag}"]
            st = [e["status"] for e in se[f"edges_{tag}"]]
            lines.append(f"     {names[tag]}: {', '.join(b[:-1] for b in bsets)} (lines "
                         f"{min(se[f'line_width_px_{tag}']):.1f}-{max(se[f'line_width_px_{tag}']):.1f} px), window "
                         f"±{se[f'window_{tag}_px']} px; {st.count('used')} of {len(st)} edges used"
                         + "".join(f", {st.count(k_)} {k_}" for k_ in why if st.count(k_)))
        else:
            lines.append(f"     {names[tag]}: none ({se.get(f'why_not_{tag}')})")
    lines.append("2. Each pixel near an edge is placed by its exact distance across it (from the registration); each edge is "
                 "scaled by its own dark and bright levels (in 20-px segments along it, for uneven light) and centered on its "
                 f"own LSF (centroids along the edge, fitted with a line; up to {SE_MAX_SHIFT:g} px from where the registration puts it).")
    lines.append(f"3. The edges are pooled and binned at {SE_BIN} px: the edges are tilted to the pixel grid, so the pixels "
                 "fall at every sub-pixel distance. ESF -> derivative (LSF) -> taper -> Fourier transform -> divide out the "
                 "bin and the derivative's own transfer -> MTF, normalized to 1 at 0.")
    import textwrap
    txt = "\n".join(textwrap.fill(l_, 175, subsequent_indent="     ") for l_ in lines)
    at.text(0.0, 1.0, txt, va="top", ha="left", fontsize=8, family="monospace", transform=at.transAxes)
    fig.suptitle(f"{title}: slanted-edge MTF, which edges and how", fontsize=12)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)
