"""
MTF from a registered USAF 1951 image: the system's point spread function is estimated from the bars, whose
exact positions the registration gives, and its Fourier transform is the MTF.

Why not from the bar contrasts? Each element gives one contrast, at one frequency, of a 3-bar square wave,
not a sine: that is the CTF, and turning it into an MTF (Coltman's series) needs the CTF at 3x, 5x, 7x the
frequency and assumes an endless square wave. Here every pixel near the bars is used instead:

    image(x) = B(x) + (T * h)(x)

T is the ideal slide (1 on a bar, 0 off it), rendered from the fitted pose at a fraction of a pixel, and h is
the system's pre-sampling PSF: optics, defocus, aberrations and the pixel's own area, all in one kernel. It is
solved for directly (non-parametric, on a grid s times finer than the pixels) by regularised least squares.
The bars' edges fall at all sub-pixel phases (the slide's scale is not a whole number of pixels, and the
target is usually turned a little), which is what lets h be finer than a pixel, as in the ISO 12233
slanted-edge method. h is 2D, so astigmatism and coma come out, and the MTF is |FT(h)| along any direction:
here across each kind of bar (the H sets' and the V sets' bar normal).

Only the bar sets are modelled (each with its own fitted transform). The numbers and squares are not, as real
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
    [X0, X0 + W) x [Y0, Y0 + H). Sub-pixel j's centre is at camera X0 - 0.5 + (j + 0.5) / s, so pixel i's
    centre is sub-pixel s i + (s - 1) / 2 (s odd)."""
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
    centres of the patch. T's transform is computed once; each product is then one FFT and one inverse."""

    def __init__(self, T, R, s, Hp, Wp):
        self.T, self.R, self.s, self.Hp, self.Wp = T, R, s, Hp, Wp
        self.K = 2 * R * s + 1
        self.c = (s - 1) // 2
        self.Ht, self.Wt = T.shape
        self.shape = (sfft.next_fast_len(self.Ht + self.K - 1, True), sfft.next_fast_len(self.Wt + self.K - 1, True))
        self.FT = sfft.rfft2(T, self.shape, workers=-1)

    def fwd(self, g):
        full = sfft.irfft2(self.FT * sfft.rfft2(g, self.shape, workers=-1), self.shape, workers=-1)
        K = self.K
        full = full[K - 1:self.Ht, K - 1:self.Wt]                  # 'valid': (Hp s, Wp s)
        return full[self.c::self.s, self.c::self.s][: self.Hp, : self.Wp]

    def adj(self, r):
        up = np.zeros((self.Hp * self.s, self.Wp * self.s))
        up[self.c::self.s, self.c::self.s] = r
        # out[n] = sum_m T[n + m] up[m], n < K (a correlation: no wrap, the FFT is long enough)
        cor = sfft.irfft2(self.FT * np.conj(sfft.rfft2(up, self.shape, workers=-1)), self.shape, workers=-1)
        return cor[: self.K, : self.K][::-1, ::-1]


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
    sigmas are weighted down (dust, fibres, hot pixels, anything else the model doesn't have)."""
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
    """|FT(PSF)| along unit direction n (camera px), normalised at 0. f in cycles per pixel.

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
                _refined=False):
    """MTF around the limit (or the finest located element). Returns a dict, or None if there is too little."""
    H, W = raw.shape
    sets = []                       # (bs, M) of located bar sets
    byname = {f"G{r['group']}E{r['element']}": r for r in rows}
    goff = getattr(pf, "goff", 0)
    for v in pf.fits.values():
        r = byname.get(f"G{v.bs.group + goff}E{v.bs.element}")
        if v.how in ("matched", "predicted") and r is not None and r["in_image"] and r["located"]:
            sets.append((v, r))
    matched = [(v, r) for v, r in sets if v.how == "matched"]
    if len(matched) < 4:
        return None
    # where: the patch is centred on a matched bar set as close in frequency to the limit (else the finest
    # matched element) as can be, among those with at least four bar sets around them
    ref = limit
    if ref is None:
        ref = max((r for _, r in matched), key=lambda r: r["lp_per_mm"])
    w_lim = ref["line_width_px"]
    # kernel radius from the blur estimate
    R = int(np.clip(math.ceil(3.5 * max(sigma_px, 0.5) + 2.0), 3, R_MAX))
    # sub-pixel grid: finer where the MTF reaches the pixel scale; a wide blur has none left there
    s = 5 if R <= 5 else (3 if sigma_px < 3.0 else 1)
    if s > 1:
        R = min(R, 14)
    half = int(np.clip(12 * w_lim + 2 * R, MIN_HALF, MAX_PATCH / 2))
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
    while True:             # a larger patch if no place has four bar sets (few in view, as near the limit)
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
    if len(polys) < 12:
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
    # only pixels within reach of a modelled bar: elsewhere is unmodelled slide (digits, squares) or empty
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
                                sat_level=sat_level, tpl=tpl, _refined=True)
            if again is not None:
                return again
    if not np.isfinite(g).all() or g.sum() <= 0:
        return None
    g = g / g.sum()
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
        "method": "known-target PSF estimate (registered bar sets, sub-pixel kernel, regularised least squares)",
        "patch_px": [X0, Y0, X1, Y1], "patch_centre_px": [round(float(cx), 1), round(float(cy), 1)],
        "around_element": name, "kernel_radius_px": R, "subpixel": s,
        "residual_rms_rel": round(sig, 5), "pixels_used": int((wts > 0).sum()),
        "clipped_bar_pixels": round(clipped, 4),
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
    return out

