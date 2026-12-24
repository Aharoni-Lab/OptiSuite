"""
MTF from a sector star, four ways (and two variants of the main one). All use the geometry of
star_geometry.py and the pixels themselves (no resampling, so no interpolation blur): every pixel near the star
gets its image angle φ, its pattern phase ψ = N θ(φ), its local spoke frequency f = N |θ'(φ)| / (2πρ) and its
target radius.

  fourier   (the main method) The pixels are grouped by local frequency, in 16 angular windows; in each group
            a least-squares fit of  a0 + a1·(φ − φc) + Σ_k [b_k cos kψ + c_k sin kψ]  (k = 1, 2, 3) gives the
            modulation of the fundamental, |b1, c1| / a0, at that frequency and direction, and, on a binary star,
            of the third harmonic at 3f (3·|b3, c3| / a0, the same scale). The noise bias of a magnitude is
            removed, dust is down-weighted (Huber). Opposite windows measure the same direction: 8 directions,
            0-157.5°. The zero-frequency modulation m0 that the curve is divided by comes, in this order of
            preference, from
              1. the background around the star, which is printed at one of the two spoke levels: with the
                 star's mean level a0 = (Lw + Lb)/2, m0 = (4/π)|b − a0|/a0 (binary; without 4/π on a sinusoidal
                 star), with the light falloff between the spokes and the background fitted. A PSF halo or
                 flare that lowers the MTF at low frequencies is then measured, not normalized away;
              2. the star's solid center disk, where no background is in view, in the same way;
              3. the spokes' own plateau levels, where the spokes are wide enough to have a flat middle;
              4. extrapolation of ln m to f = 0 in powers of f² (the form of any PSF with a finite width).
            Binary or sinusoidal is told from the third harmonic (m3(f) = m1(3f) on a binary star); where the MTF
            at 3f is too low for that, the star is taken to be binary.
  fourier_p The same with normalization 3, else 4 (no background or disk).
  fourier_x The same with normalization 4 only.
  circle    The textbook version: whole circles (no angular windows), image radius instead of local frequency
            (so a tilted star is not corrected), the fundamental only, plain least squares.
  michelson The spokes' visible contrast, (max − min) / (max + min) of the profile folded over one period,
            per window and frequency. On a binary star this is the square-wave response (CTF); it is converted
            to the MTF with Coltman's series, MTF(f) = π/4 [C(f) + C(3f)/3 − C(5f)/5 + C(7f)/7 + ...].
  edge      Each spoke edge as a slanted edge (ISO 12233 e-SFR): pixels near an edge, at radii where the next
            edge is far enough away, are binned by signed distance to the edge line at 1/4 px, the edge
            profile is differentiated to a line spread, windowed and Fourier transformed. Self-normalized.

Common to all: the region that holds spokes is found from the rings' mean level (a center disk, the outer
border, the background and thin scale circles show up as steps or dips) and kept clear of by the blur width.
"""
from __future__ import annotations

import math

import numpy as np
from scipy import ndimage as ndi

import star_geometry as SG

FGRID = np.round(np.arange(0, 0.5001, 0.005), 4)
NDIR = 8
DISK_GAP = 6.0                        # how far inside the center disk its level is read, in blur sigmas
DARKER = ("the background is darker than the spokes' dark level: a wide blur halo, or the shadow of the field stop "
          "next to the star")
METHODS = ("fourier", "fourier_p", "fourier_x", "circle", "michelson", "edge")


# --------------------------------------------------------------------------------------------------
# pixels in polar form
# --------------------------------------------------------------------------------------------------

class Pixels:
    def __init__(self, img, g: SG.Geometry, r_max=None):
        H, W = img.shape
        if r_max is None:
            r_max = max(math.hypot(g.cx - x, g.cy - y) for x in (0, W - 1) for y in (0, H - 1))
        x0, x1 = max(0, int(g.cx - r_max)), min(W, int(g.cx + r_max) + 2)
        y0, y1 = max(0, int(g.cy - r_max)), min(H, int(g.cy + r_max) + 2)
        yy, xx = np.mgrid[y0:y1, x0:x1]
        dx, dy = (xx - g.cx).ravel(), (yy - g.cy).ravel()
        rho = np.hypot(dx, dy)
        keep = (rho >= 2.5) & (rho <= r_max)
        self.x, self.y = xx.ravel()[keep], yy.ravel()[keep]
        self.v = img[self.y, self.x].astype(float)
        dx, dy, rho = dx[keep], dy[keep], rho[keep]
        self.rho = rho
        # share of pixels at the camera's full scale (or at zero). They stay in the fits: leaving them out was tried
        # and made as many overexposed images worse as better
        vmax, vmin = float(img.max()), float(img.min())
        self.vmax = vmax
        self.ok = np.ones(len(self.v), bool)
        self.clipped = 0.0
        self.shade = 0.0                                  # share of the star in the dark (leave_out_shade)
        for lvl, side in ((vmax, 1), (vmin, -1)):
            at = (self.v >= lvl - 0.5) if side > 0 else (self.v <= lvl + 0.5)
            if at.mean() > 0.002:
                self.clipped += float(at.mean())
        self.phi = np.mod(np.arctan2(dy, dx), 2 * np.pi)
        self.psi = g.phase(self.phi)
        dth = np.abs(g.dtheta(self.phi))
        self.f = g.cycles * dth / (2 * np.pi * rho)
        # target radius in units where the area is preserved (r = ρ for an untilted star)
        c, s = np.cos(self.phi), np.sin(self.phi)
        B = g.B / math.sqrt(abs(np.linalg.det(g.B)))
        self.r = rho * np.hypot(B[0, 0] * c + B[0, 1] * s, B[1, 0] * c + B[1, 1] * s)
        self.g = g


def _bins(sorted_key, nmin, ratio, lo=None, hi=None):
    """Consecutive groups of a sorted array: each spans at least `ratio` in value and holds >= nmin items."""
    n = len(sorted_key)
    out = []
    i = 0
    if lo is not None:
        i = int(np.searchsorted(sorted_key, lo))
    end = n if hi is None else int(np.searchsorted(sorted_key, hi, side="right"))
    while i < end:
        target = sorted_key[i] * ratio
        j = int(np.searchsorted(sorted_key, target, side="right"))
        j = max(j, i + nmin)
        if j > end:
            break
        out.append((i, j))
        i = j
    return out


def _cycles(psi, N):
    """Number of pattern periods spanned by phases psi (ψ = Nθ wraps by 2πN where θ wraps)."""
    th = np.sort(np.mod(psi / N, 2 * np.pi))
    if len(th) < 2:
        return 0.0
    gaps = np.diff(np.r_[th, th[0] + 2 * np.pi])
    span = 2 * np.pi - gaps.max()                       # the arc covered, in target angle
    return float(span * N / (2 * np.pi))


def _fit(v, cols, robust=True):
    """Least squares (optionally Huber-reweighted). Returns coefficients, residual sigma, covariance scale."""
    X = np.column_stack(cols)
    w = np.ones(len(v))
    for it in range(3 if robust else 1):
        sw = np.sqrt(w)
        coef, *_ = np.linalg.lstsq(X * sw[:, None], v * sw, rcond=None)
        res = v - X @ coef
        s = 1.4826 * np.median(np.abs(res)) + 1e-12
        if not robust:
            break
        k = 2.5 * s
        w = np.where(np.abs(res) <= k, 1.0, k / np.maximum(np.abs(res), 1e-12))
    sig = float(np.sqrt(np.sum(w * res * res) / max(1, np.sum(w) - X.shape[1])))
    try:
        cov = np.linalg.inv((X * w[:, None]).T @ X)
    except np.linalg.LinAlgError:
        cov = np.full((X.shape[1], X.shape[1]), np.inf)
    return coef, sig, cov


def _mag(b, c, sig, cov_bb, cov_cc):
    """Magnitude of (b, c) with the noise's share of its square removed; negative where noise alone would give more
    (kept, so that averages of the squares over many points are unbiased: smooth_curve)."""
    m2 = b * b + c * c - sig * sig * (cov_bb + cov_cc)
    return math.copysign(math.sqrt(abs(m2)), m2)


# --------------------------------------------------------------------------------------------------
# rings: where the spokes are
# --------------------------------------------------------------------------------------------------

def ring_profile(P: Pixels, nmin=80, ratio=1.02):
    o = np.nonzero(P.ok)[0]
    o = o[np.argsort(P.r[o])]
    rs = P.r[o]
    rows = []
    for i, j in _bins(rs, nmin, ratio, lo=3.0):
        k = o[i:j]
        ps, ph = P.psi[k], P.phi[k]
        cols = [np.ones(len(k)), np.cos(ph), np.sin(ph), np.cos(ps), np.sin(ps), np.cos(3 * ps), np.sin(3 * ps)]
        coef, sig, cov = _fit(P.v[k], cols, robust=False)
        a0 = coef[0]
        m1 = _mag(coef[3], coef[4], sig, cov[3, 3], cov[4, 4]) / a0 if a0 > 0 else 0
        m3 = 3 * _mag(coef[5], coef[6], sig, cov[5, 5], cov[6, 6]) / a0 if a0 > 0 else 0
        th = np.sort(ph)
        cover = 1 - np.max(np.diff(np.r_[th, th[0] + 2 * np.pi])) / (2 * np.pi)
        amp = math.hypot(coef[3], coef[4])
        rows.append((float(np.mean(rs[i:j])), float(rs[i]), float(rs[j - 1]), float(np.mean(P.f[k])), a0, m1, m3,
                     coef[3] / a0 if a0 > 0 else 0, len(k), float(np.percentile(P.v[k], 95) - np.percentile(P.v[k], 5)),
                     cover, amp))
    return np.array(rows)       # r, r0, r1, f, a0, m1, m3, b1/a0 (signed), n, range, coverage, |c1|


def spoke_region(rows, margin):
    """Target-radius intervals that hold spokes, clear of disks, borders and scale circles by `margin` px."""
    r, r0, r1, a0 = rows[:, 0], rows[:, 1], rows[:, 2], rows[:, 4]
    rng = rows[:, 9]
    n = len(r)
    if n < 5:
        return [], {}
    cover, amp = rows[:, 10], rows[:, 11]
    # reference: the strongest spoke amplitude (absolute, so a dark background can't fake it) on a ring that is
    # mostly inside the frame; a running median over 5 rings, so one narrow ring with hot pixels can't be it
    amp_s = ndi.median_filter(amp, size=5, mode="nearest")
    score = amp_s * (cover > 0.6) * (r > np.percentile(r, 3))
    if not np.any(score > 0):
        score = amp_s * (r > np.percentile(r, 3))
    i_ref = int(np.argmax(score))
    near = np.abs(np.log(r / r[i_ref])) < 0.15
    L = float(np.median(rng[near]))                  # bright - dark, about
    lev = np.median(a0[near])
    tol = 0.22 * L
    # grow outward and inward while the mean level stays at the spokes' mid level (follows slow vignetting)
    ok = np.zeros(n, bool)
    ok[i_ref] = True
    for direction in (1, -1):
        ref = lev
        i = i_ref + direction
        miss = 0
        amax = amp[i_ref]
        while 0 <= i < n:
            # outward the spokes get coarser, so their amplitude can't collapse inside the star
            amp_ok = direction < 0 or amp[i] > 0.35 * amax
            if direction > 0:
                amax = max(amax, amp[i]) if amp_ok else amax
            if abs(a0[i] - ref) < tol and amp_ok:
                ok[i] = True
                ref = 0.9 * ref + 0.1 * a0[i]
                miss = 0
            else:
                miss += 1
                if miss * (r1[i] - r0[i]) > max(6.0, 0.08 * r[i]) and miss >= 3:
                    break
            i += direction
    idx = np.nonzero(ok)[0]
    lo_i, hi_i = idx[0], idx[-1]
    r_in, r_out = r0[lo_i], r1[hi_i]
    # thin rings inside: dips/bumps of the mean level against a running median
    bad = ~ok
    seg = np.arange(lo_i, hi_i + 1)
    a = a0[seg]
    med = ndi.median_filter(a, size=9, mode="nearest")
    dev = np.abs(a - med)
    s = 1.4826 * np.median(dev) + 1e-9
    bad_seg = dev > np.maximum(6 * s, 0.03 * L)
    bad[seg] = bad[seg] | bad_seg
    # intervals of good rings, shrunk by the margin around every bad stretch and the ends
    intervals = []
    cur = None
    for i in range(lo_i, hi_i + 1):
        if not bad[i]:
            if cur is None:
                cur = [r0[i], r1[i]]
            else:
                cur[1] = r1[i]
        elif cur is not None:
            intervals.append(cur)
            cur = None
    if cur is not None:
        intervals.append(cur)
    out = []
    for k, (a_, b_) in enumerate(intervals):
        a2 = a_ + margin
        b2 = b_ - margin
        if b2 - a2 > max(4.0, 0.04 * b2):
            out.append((a2, b2))
    info = {"r_in": float(r_in), "r_out": float(r_out), "level": float(lev), "range": L,
            "thin_rings": int(bad_seg.sum())}
    return out, info


def leave_out_shade(P: Pixels, intervals):
    """Pixels in the dark (beyond the image of the field stop) are left out: cells of up to 32 sectors (each
    at least one spoke pair wide, or a dark spoke would pass for shade) x thin rings whose
    level is less than half the star's, and their neighbors, since the shadow's edge is soft."""
    r_lo, r_hi = min(a for a, _ in intervals), max(b for _, b in intervals)
    k = np.nonzero(P.ok & (P.r >= max(r_lo, 0.1 * r_hi)) & (P.r <= r_hi))[0]
    nr, ns = 24, int(np.clip(P.g.cycles / 1.2, 6, 32))
    i = np.minimum((np.log(P.r[k] / P.r[k].min()) / max(1e-6, math.log(P.r[k].max() / P.r[k].min())) * nr).astype(int), nr - 1)
    j = np.minimum((P.phi[k] / (2 * np.pi) * ns).astype(int), ns - 1)
    c = i * ns + j
    n = np.bincount(c, minlength=nr * ns).reshape(nr, ns)
    lv = np.bincount(c, weights=P.v[k], minlength=nr * ns).reshape(nr, ns) / np.maximum(n, 1)
    seen = n >= 12
    if seen.sum() < 2 * ns:
        return 0.0
    dark = seen & (lv < 0.5 * np.percentile(lv[seen], 75))
    # single dark cells are half-seen spokes near the frame or dust: a shadow is an area
    dark = ndi.binary_opening(np.hstack([dark, dark, dark]), np.ones((2, 2)))[:, ns:2 * ns]
    if not dark.any():
        return 0.0
    dark = ndi.binary_dilation(np.hstack([dark, dark, dark]), np.ones((3, 3)))[:, ns:2 * ns]
    out = dark[i, j]
    P.ok[k[out]] = False
    return float(out.mean())


def in_region(r, intervals):
    m = np.zeros(len(r), bool)
    for a, b in intervals:
        m |= (r >= a) & (r <= b)
    return m


# --------------------------------------------------------------------------------------------------
# curve tools
# --------------------------------------------------------------------------------------------------

def smooth_curve(f, m, w, grid=FGRID, rel=0.06, floor=0.004, min_pts=3):
    """Local weighted regression of points (f, m) onto the grid; NaN where there is no support. Squares are averaged
    (the noise adds to a magnitude but averages out of its corrected square), and the bandwidth grows with the
    scatter of the points."""
    out = np.full(len(grid), np.nan)
    if len(f) < min_pts:
        return out
    o = np.argsort(f)
    f, m, w = f[o], m[o], w[o]
    if len(f) > 30:
        # scatter between neighbors, against how many points the window averages
        d2 = np.abs(m[2:] - 2 * m[1:-1] + m[:-2])
        se = 1.4826 * float(np.median(d2)) / math.sqrt(6) / math.sqrt(max(1.0, len(f) * rel))
        rel = rel * float(np.clip(se / 0.01, 1.0, 2.2))
    m = m * np.abs(m)
    for i, fg in enumerate(grid):
        if fg < f[0] or fg > f[-1]:
            continue
        h = max(floor, rel * fg)
        sel = np.abs(f - fg) < 2.5 * h
        if sel.sum() < min_pts:
            continue
        w0 = w[sel] * np.exp(-0.5 * ((f[sel] - fg) / h) ** 2)
        if w0.sum() <= 0:
            continue
        # a local line only where points lie on both sides (else its slope extrapolates): a local mean there
        fs_ = f[sel] - fg
        both = np.sum(w0[fs_ < -0.2 * h]) > 0.1 * w0.sum() and np.sum(w0[fs_ > 0.2 * h]) > 0.1 * w0.sum()
        cols = [np.ones(sel.sum()), fs_ / h if both else np.zeros(sel.sum())]
        if both and np.sum(w0) ** 2 > 8 * np.sum(w0 ** 2):      # and a parabola with enough points: a line alone
            cols.append((fs_ / h) ** 2)                         # reads a curve that bends upward (MTF10) high
        X = np.column_stack(cols)
        eye = 1e-9 * w0.sum() * np.eye(X.shape[1])
        ww = w0.copy()
        for _ in range(3):                               # Huber: dust and odd windows don't pull the curve
            try:
                coef = np.linalg.solve((X * ww[:, None]).T @ X + eye, (X * ww[:, None]).T @ m[sel])
            except np.linalg.LinAlgError:
                coef = np.r_[np.sum(ww * m[sel]) / ww.sum(), np.zeros(X.shape[1] - 1)]
                break
            res = m[sel] - X @ coef
            s = 1.4826 * np.median(np.abs(res)) + 1e-4
            ww = w0 * np.where(np.abs(res) <= 2.5 * s, 1.0, 2.5 * s / np.abs(res))
        out[i] = math.sqrt(max(0.0, coef[0]))
    return out


def zero_freq(f, m, w=None):
    """Modulation extrapolated to f = 0 from the lowest-frequency points, when nothing else gives it.

    Any PSF with a finite second moment has MTF(f) = 1 − 2π²σ²f² + O(f⁴), but with a halo (a wide, faint part
    of the PSF: aberrations, scatter) the quadratic part ends at frequencies too low to see, and beyond it the
    curve falls more like exp(−a f^p) with p between 1 and 2. The f² fit then reads m0 low and the shape-free
    fit reads it about right on average but scatters more; the geometric mean of the two was the best on
    images of all three benchmark sets where this fallback was needed."""
    q = _zero_freq_quadratic(f, m, w)
    s = _zero_freq_shape(f, m, w)
    if not (np.isfinite(q) and np.isfinite(s)) or q <= 0 or s <= 0:
        return q
    return float(np.sqrt(q * s))


def _zero_freq_shape(f, m, w=None):
    """ln m = ln m0 − a f^p − b f^2p over the points down to 20 % of the low end, with the exponent p in 1..2
    that fits best."""
    f, m = np.asarray(f, float), np.asarray(m, float)
    w = np.ones(len(f)) if w is None else np.asarray(w, float)
    good = np.isfinite(m) & (m > 0)
    f, m, w = f[good], m[good], w[good]
    if len(f) < 6:
        return float("nan")
    w = np.minimum(w, 4 * np.median(w))
    o = np.argsort(f)
    f, m, w = f[o], m[o], w[o]
    top = np.median(m[: max(5, len(m) // 25)])
    sel = m >= 0.2 * top
    sel[: min(len(f), 6)] = True
    fs, ys, ws = f[sel], np.log(m[sel]), w[sel]
    best = None
    for p in np.linspace(1.0, 2.0, 11):
        X = np.column_stack([np.ones(len(fs)), fs ** p, fs ** (2 * p)])
        rw = ws.copy()
        for _ in range(5):
            coef, *_ = np.linalg.lstsq(X * np.sqrt(rw)[:, None], ys * np.sqrt(rw), rcond=None)
            res = ys - X @ coef
            s = 1.4826 * np.median(np.abs(res)) + 1e-4
            rw = ws * np.where(np.abs(res) < 2.0 * s, 1, 2.0 * s / np.abs(res))
        score = float(np.sum(ws * np.minimum(res ** 2, (3 * 1.4826 * np.median(np.abs(res))) ** 2)))
        if best is None or score < best[0]:
            best = (score, float(coef[0]))
    # points over a narrow span of frequencies leave the fit free to run off
    return float(np.clip(math.exp(min(best[1], 50.0)), 0.98 * top, 2.5 * top))


def _zero_freq_quadratic(f, m, w=None):
    """ln m fitted as ln m0 − a f² (− b f⁴ when the points span enough), robustly, over the points down to ~55 %
    of the low end."""
    f, m = np.asarray(f, float), np.asarray(m, float)
    w = np.ones(len(f)) if w is None else np.asarray(w, float)
    good = np.isfinite(m) & (m > 0)
    f, m, w = f[good], m[good], w[good]
    if len(f) < 3:
        return float(np.max(m)) if len(m) else float("nan")
    w = np.minimum(w, 4 * np.median(w))                    # no single group dominates
    o = np.argsort(f)
    f, m, w = f[o], m[o], w[o]
    top = np.median(m[: max(5, len(m) // 25)])
    sel = (m >= 0.55 * top) & (f <= max(6 * f[0], f[0] + 0.03))
    sel[: min(len(f), 6)] = True
    fs, ms, ws = f[sel], np.log(m[sel]), w[sel]
    deg = 2 if len(fs) >= 12 and fs.max() > 2.0 * fs.min() else 1
    X = np.column_stack([fs ** (2 * k) for k in range(deg + 1)])
    rw = ws.copy()
    for _ in range(5):
        coef, *_ = np.linalg.lstsq(X * np.sqrt(rw)[:, None], ms * np.sqrt(rw), rcond=None)
        res = ms - X @ coef
        s = 1.4826 * np.median(np.abs(res)) + 1e-4
        rw = ws * np.where(np.abs(res) < 2.0 * s, 1, 2.0 * s / np.abs(res))
    if deg == 2 and coef[1] > 0:                            # curving up near zero is not physical: drop f⁴
        X = X[:, :2]
        coef, *_ = np.linalg.lstsq(X * np.sqrt(rw)[:, None], ms * np.sqrt(rw), rcond=None)
    m0 = float(np.exp(coef[0]))
    lo_val = float(np.exp(X[0] @ coef))
    return float(np.clip(m0, 0.98 * lo_val, 2.0 * lo_val))


def crossing(f, m, level):
    ok = np.isfinite(m)
    if not ok.any():
        return None, "none"
    fi, mi = f[ok], m[ok]
    if mi[0] < level:
        return None, "below"
    below = np.nonzero(mi < level)[0]
    if not len(below):
        return None, "above"
    i = below[0]
    if fi[i] - fi[i - 1] > max(0.0151, 0.35 * fi[i - 1]):    # a masked scale circle is bridged, a wide gap is not
        return None, "gap"
    return float(fi[i - 1] + (mi[i - 1] - level) / (mi[i - 1] - mi[i]) * (fi[i] - fi[i - 1])), "ok"


def windows(N):
    hw = max(11.25, min(45.0, 1.25 * 360.0 / N))
    centers = np.arange(16) * 22.5
    return centers, hw


def dir_of_window(j):
    """Grating direction bin (0..7, 22.5° each) of window j: the spokes vary across the radius."""
    return (j + 4) % 8


# --------------------------------------------------------------------------------------------------
# methods
# --------------------------------------------------------------------------------------------------

def fourier_points(P: Pixels, sel, binary_hint=None, harmonics=True, drift=True):
    """Points per window and frequency group: f, modulation, weight, direction bin, harmonic (1 or 3), signed
    in-phase part, mean image radius, window center angle (radians)."""
    centers, hw = windows(P.g.cycles)
    full_cyc = 2 * hw / 360 * P.g.cycles
    pts = []
    for j, c in enumerate(centers):
        d = np.angle(np.exp(1j * (P.phi - math.radians(c))))
        k = np.nonzero(sel & (np.abs(d) <= math.radians(hw)))[0]
        if len(k) < 40:
            continue
        o = k[np.argsort(P.f[k])]
        fs = P.f[o]
        for a, b in _bins(fs, 40, 1.025):
            kk = o[a:b]
            ps = P.psi[kk]
            dd = d[kk]
            if _cycles(ps, P.g.cycles) < min(1.5, 0.8 * full_cyc):
                continue
            cols = [np.ones(len(kk)), dd, np.cos(ps), np.sin(ps), np.cos(2 * ps), np.sin(2 * ps),
                    np.cos(3 * ps), np.sin(3 * ps)]
            if drift:                                    # a phase drift (distortion) or amplitude slope across the window
                cols += [dd * np.cos(ps), dd * np.sin(ps)]
            coef, sig, cov = _fit(P.v[kk], cols, robust=True)
            a0 = coef[0]
            if a0 <= 0:
                continue
            fm = float(np.mean(P.f[kk]))
            m1 = _mag(coef[2], coef[3], sig, cov[2, 2], cov[3, 3]) / a0
            sm = sig * math.sqrt(0.5 * (cov[2, 2] + cov[3, 3])) / a0
            w = 1.0 / (sm * sm + 1e-6)
            rm = float(np.mean(P.rho[kk]))
            pc = math.radians(c)
            pts.append((fm, m1, w, dir_of_window(j), 1, coef[2] / a0, rm, pc))
            if harmonics:
                m3 = 3 * _mag(coef[6], coef[7], sig, cov[6, 6], cov[7, 7]) / a0
                pts.append((3 * fm, m3, w / 9, dir_of_window(j), 3, 3 * coef[6] / a0, rm, pc))
    return np.array(pts) if pts else np.zeros((0, 8))


def michelson_points(P: Pixels, sel):
    centers, hw = windows(P.g.cycles)
    pts = []
    nb = 12
    for j, c in enumerate(centers):
        d = np.angle(np.exp(1j * (P.phi - math.radians(c))))
        k = np.nonzero(sel & (np.abs(d) <= math.radians(hw)))[0]
        if len(k) < 120:
            continue
        o = k[np.argsort(P.f[k])]
        fs = P.f[o]
        for a, b in _bins(fs, 120, 1.025):
            kk = o[a:b]
            ps = P.psi[kk]
            if _cycles(ps, P.g.cycles) < 0.8:
                continue
            # remove the window's slow trend, then fold over one period
            v = P.v[kk]
            X = np.column_stack([np.ones(len(kk)), d[kk]])
            tr, *_ = np.linalg.lstsq(X, v, rcond=None)
            v = v - X[:, 1] * tr[1]
            bi = (np.mod(ps, 2 * np.pi) / (2 * np.pi) * nb).astype(int) % nb
            cnt = np.bincount(bi, minlength=nb)
            if (cnt < 2).any():
                continue
            mean = np.bincount(bi, weights=v, minlength=nb) / cnt
            mx, mn = mean.max(), mean.min()
            if mx + mn <= 0:
                continue
            C = (mx - mn) / (mx + mn)
            pts.append((float(np.mean(P.f[kk])), C, float(len(kk)), dir_of_window(j), 1, C))
    return np.array(pts) if pts else np.zeros((0, 6))


def coltman(grid, C):
    """MTF from the square-wave response C(f) on a uniform grid starting at 0 (C beyond the grid = 0)."""
    terms = [(1, 1), (3, 1), (5, -1), (7, 1), (11, 1), (13, -1), (15, -1), (17, -1), (19, 1)]
    out = np.zeros_like(C)
    Cf = np.nan_to_num(C)
    for k, s in terms:
        out += s / k * np.interp(k * grid, grid, Cf, right=0.0)
    out = np.pi / 4 * out
    out[~np.isfinite(C)] = np.nan
    return out


def edge_distance(P: Pixels):
    """Signed distance (px) of each pixel to its nearest spoke edge, + on the bright side; spoke width (px)."""
    g = P.g
    N = g.cycles
    m = np.round((P.psi - np.pi / 2) / np.pi)
    psi_e = np.pi / 2 + m * np.pi                          # phase of the nearest edge
    sign = np.where(m % 2 == 0, -1.0, 1.0)                 # bright side (cos ψ > 0)
    dth = g.dtheta(P.phi)
    phi_e = P.phi - (P.psi - psi_e) / (N * dth)            # image angle of that edge (dψ/dφ = N θ')
    dist = P.rho * np.sin(P.phi - phi_e) * np.sign(dth) * sign
    half_px = np.pi * P.rho / (N * np.abs(dth))
    return dist, half_px


def level_m0(P: Pixels, sel, sigma_est):
    """Zero-frequency modulation of a binary star from its plateau levels: (4/π)(Lw − Lb)/(Lw + Lb), measured in
    the middle of the spokes where they are wide enough that the blur doesn't reach."""
    dist, half_px = edge_distance(P)
    reach = max(3.0, 5.0 * sigma_est)
    use = sel & (np.abs(dist) > reach)
    k = np.nonzero(use)[0]
    if len(k) < 800:
        return None, 0
    o = k[np.argsort(P.f[k])]
    vals, ws = [], []
    for a, b in _bins(P.f[o], 800, 1.05):
        kk = o[a:b]
        br = dist[kk] > 0
        if br.sum() < 200 or (~br).sum() < 200:
            continue
        Lw, Lb = _trimmed_mean(P.v[kk][br]), _trimmed_mean(P.v[kk][~br])
        if Lw + Lb <= 0:
            continue
        vals.append(4 / np.pi * (Lw - Lb) / (Lw + Lb))
        ws.append(len(kk))
    if len(vals) < 2:
        return None, 0
    o = np.argsort(vals)
    c = np.cumsum(np.array(ws)[o])
    return float(np.array(vals)[o][np.searchsorted(c, c[-1] / 2)]), len(vals)


def _trimmed_mean(v, cut=0.1):
    """Mean of the middle 80 %: robust to dust and hot pixels, and, unlike the median, not snapped to whole DN
    in a dim, quantized image."""
    v = np.sort(v)
    k = int(cut * len(v))
    return float(np.mean(v[k:len(v) - k])) if len(v) > 2 * k else float(np.mean(v))


def _sector_levels(P: Pixels, r_lo, r_hi, nsec=16):
    """Background level of rings between target radii r_lo and r_hi: per ring, the median of the (trimmed mean)
    levels of 16 angular sectors, so that a part of the ring that is darker or brighter than the rest (the image of the field
    stop, dust, a scratch, the frame) does not move it. Returns radius, level, share of sectors seen."""
    k = np.nonzero(P.ok & (P.r >= r_lo) & (P.r <= r_hi))[0]
    if len(k) < 200:
        return np.zeros((0, 3))
    o = k[np.argsort(P.r[k])]
    rs = P.r[o]
    out = []
    for i, j in _bins(rs, 160, 1.012):
        kk = o[i:j]
        sec = np.minimum((P.phi[kk] / (2 * np.pi) * nsec).astype(int), nsec - 1)
        cnt = np.bincount(sec, minlength=nsec)
        lv = [_trimmed_mean(P.v[kk][sec == s]) for s in range(nsec) if cnt[s] >= 12]
        if len(lv) >= 5:
            out.append((float(np.mean(rs[i:j])), float(np.median(lv)), len(lv) / nsec))
    return np.array(out) if out else np.zeros((0, 3))


def background_m0(P: Pixels, rows, intervals, rinfo, gap, clip_level=None):
    """Zero-frequency modulation of a binary star from the plain area around it, which is printed in the same
    chrome or clear as one set of spokes. Returns m0(ρ, φ) (image radius and polar angle; φ omitted: the mean
    around the circle), or None.

    Inside the star the blur keeps the local mean, (Lw + Lb)/2, so the background, equal to Lw or Lb, fixes the
    contrast: m0 = (4/π)(Lw − Lb)/(Lw + Lb). This is immune to PSF halos, as long as the background is read
    farther out than the halo reaches.

    The background lies elsewhere than the spokes, so the light falloff between them matters (vignetting, a
    decentered lamp, a gradient). The light is modeled over the image as a 2-D quadratic G(x, y), and the dark
    level as a constant (camera offset, stray light) plus a share c of the light (autofluorescence, light
    through the chrome): Lb = o + c·G, Lw = o + (c + 1)·G. The data are local levels in 16 angular sectors: on
    rings of spokes the mean level, o + (c + ½)G, from a Fourier fit per sector; on rings of background the
    trimmed mean, o + c·G (dark) or o + (c + 1)·G (bright). For each c in 0..1 the rest is linear; sectors
    that don't fit (dust, the shadow of the field stop, a window speck) are dropped, and the best c is kept (it
    only matters where the light falls off). Refused when the best c is at its upper limit or most sectors don't fit."""
    r, a0, cover = rows[:, 0], rows[:, 4], rows[:, 10]
    if not intervals:
        return None, "no spokes"
    r_hi = max(b for _, b in intervals)
    spokes = in_region(r, intervals) & (r > 0.2 * r_hi) & (r < 0.9 * r_hi) & (cover > 0.6)
    if spokes.sum() < 3:
        return None, "too few rings for the star's mean level"
    a_in = float(np.median(a0[spokes]))
    # visible bright - dark, from the fitted amplitude (the pixels' range would add the noise): a lower bound of
    # the true one, since a square wave's fundamental is 2/π of its range
    L = 0.5 * math.pi * float(np.max(ndi.median_filter(rows[:, 11], size=3, mode="nearest")[in_region(r, intervals)]))
    lo = rinfo["r_out"] + gap
    B = _sector_levels(P, lo, lo + 0.6 * rinfo["r_out"] + 40)
    if len(B) < 5:
        return None, "no background visible around the star"
    rb_all, lv_all = B[:, 0], B[:, 1]
    # the first flat stretch beyond the halo (a border ring or the frame edge makes steps), then as far out as
    # it stays smooth
    d2 = lv_all[2:] - 2 * lv_all[1:-1] + lv_all[:-2]
    lv_noise = 1.4826 * float(np.median(np.abs(d2))) / math.sqrt(6)            # of one ring's level
    # the star's mean level carried out to the background along its own falloff (and its contrast scaled with it)
    out_fit = np.polyfit(r[spokes] ** 2, a0[spokes], 1)
    start = None
    for s in range(0, len(B) - 4):
        if rb_all[s + 4] - rb_all[s] > 0.3 * rinfo["r_out"] + 20:
            break
        b = lv_all[s:s + 5]
        a_far = float(np.clip(np.polyval(out_fit, rb_all[s + 2] ** 2), 0.5 * a_in, 1.5 * a_in))
        # smooth: a slow slope (light falloff, fitted below) is fine, a step or a halo's bend is not
        line = np.polyval(np.polyfit(rb_all[s:s + 5], b, 1), rb_all[s:s + 5])
        if np.ptp(b) > 0.08 * L + 4 * lv_noise or np.max(np.abs(b - line)) > 0.015 * L + 3 * lv_noise or abs(np.median(b) - a_far) < 0.4 * L * a_far / a_in:
            continue
        start = s
        break
    if start is None:
        return None, "no flat background at a spoke level"
    end = start
    for k in range(start + 1, len(B)):
        if abs(lv_all[k] - lv_all[end]) > 0.05 * L + 5 * lv_noise:
            break
        end = k
    bright = np.median(lv_all[start:end + 1]) > a_in
    if clip_level is not None and bright and np.max(lv_all[start:end + 1]) >= 0.98 * clip_level:
        return None, "the background is clipped"
    g = P.g
    S = max(rinfo["r_out"], 20.0)

    def sectors(k, ratio, nmin, fit, nsec=16):
        o = k[np.argsort(P.r[k])]
        out = []
        for i, j in _bins(P.r[o], nmin, ratio):
            kk = o[i:j]
            sec = np.minimum((P.phi[kk] / (2 * np.pi) * nsec).astype(int), nsec - 1)
            for s in range(nsec):
                q = kk[sec == s]
                if len(q) < 40:
                    continue
                if fit:
                    if _cycles(P.psi[q], g.cycles) < 1.0:
                        continue
                    ps = P.psi[q]
                    cols = [np.ones(len(q)), np.cos(ps), np.sin(ps), np.cos(3 * ps), np.sin(3 * ps)]
                    lv = _fit(P.v[q], cols, robust=True)[0][0]
                else:
                    lv = _trimmed_mean(P.v[q])
                out.append((float(np.mean(P.x[q]) - g.cx) / S, float(np.mean(P.y[q]) - g.cy) / S, lv))
        return np.array(out) if out else np.zeros((0, 3))

    ks = np.nonzero(P.ok & in_region(P.r, intervals) & (P.r > 0.2 * r_hi) & (P.r < 0.9 * r_hi))[0]
    n_star = int(np.clip(g.cycles / 1.3, 6, 16))                     # a sector must hold a whole spoke pair
    star = sectors(ks, 1.08, 600, True, n_star)
    if len(star) < 16:                                               # a small star: thinner rings, wider sectors
        n_star = min(n_star, 8)
        star = sectors(ks, 1.05, 45 * n_star, True, n_star)
    kb = np.nonzero(P.ok & (P.r >= rb_all[start] * 0.995) & (P.r <= rb_all[end] * 1.005))[0]
    bgs = sectors(kb, 1.03, 300, False)
    if len(star) < 4 or len(bgs) < 6:
        return None, "too few sectors for the light falloff"
    # too few sectors for the falloff: a star that small needs none
    flat = len(star) < 12 or len(bgs) < 8

    def rest(D):
        u, v = D[:, 0], D[:, 1]
        return np.column_stack([u, v, u * u, u * v, v * v]) * (0.0 if flat else 1.0)

    Rs, Rb = rest(star), rest(bgs)
    ws, wb = 1 / math.sqrt(len(star)), 1 / math.sqrt(len(bgs))       # both sets count about equally

    def design(c):
        Xs = np.column_stack([np.ones(len(star)), 0.5 * np.ones(len(star)), (c + 0.5) * Rs])
        if bright:
            Xb = np.column_stack([np.ones(len(bgs)), np.ones(len(bgs)), (c + 1) * Rb])
        else:
            Xb = np.column_stack([np.ones(len(bgs)), np.zeros(len(bgs)), c * Rb])
        return np.vstack([Xs * ws, Xb * wb]), np.r_[star[:, 2] * ws, bgs[:, 2] * wb]

    # sectors that don't fit (at c = ½), dropped for the whole scan
    keep = np.ones(len(star) + len(bgs), bool)
    for _ in range(3):
        X, y = design(0.5)
        coef, *_ = np.linalg.lstsq(X[keep], y[keep], rcond=None)
        res = (X @ coef - y) / np.r_[np.full(len(star), ws), np.full(len(bgs), wb)]
        sc = 1.4826 * np.median(np.abs(res[keep])) + 0.002 * L
        keep = np.abs(res) < 3.5 * sc
    best = None
    for c in np.linspace(0, 1, 21):
        X, y = design(c)
        coef, *_ = np.linalg.lstsq(X[keep], y[keep], rcond=None)
        rss = float(np.sum((X[keep] @ coef - y[keep]) ** 2))
        if best is None or rss < best[0] - 1e-12 * abs(rss):
            best = (rss, c, coef)
    _, c, coef = best
    F, q0, q = coef[0], coef[1], coef[2:]
    if q0 <= 0:
        return None, "inconsistent levels"
    phis = np.linspace(0, 2 * np.pi, 16, endpoint=False)

    def m0(rho, phi=None):
        rho = np.asarray(rho, float)
        if phi is None:                                           # mean around the circle
            return np.mean([m0(rho, np.full(rho.shape, p_)) for p_ in phis], axis=0)
        u, v = rho * np.cos(phi) / S, rho * np.sin(phi) / S
        rr = np.stack([u, v, u * u, u * v, v * v], -1) @ q
        G = q0 + rr
        return 4 / np.pi * (0.5 * G) / np.maximum(F + 0.5 * q0 + (c + 0.5) * rr, 1e-9)

    # the fitted light must be plausible over the whole star (a few sectors on one side can't fix a parabola)
    rim = 0.9 * r_hi
    ring_m0 = np.array([m0(np.array([rh]), np.array([p_]))[0] for rh in (0.5 * rim, rim) for p_ in phis])
    mid = float(m0(np.array([0.0]), np.array([0.0]))[0])
    if not (0 < mid < 1.6) or ring_m0.min() < 0.4 * mid or ring_m0.max() > 2.5 * mid:
        return None, "no plausible light falloff"
    nd = int((~keep).sum())
    # the model must describe this background: not with its dark share at the limit, nor by leaving most of it out
    if c > 0.99:
        return None, "the background does not follow the light on the star"
    if nd > 0.5 * len(bgs):
        return None, "the background is too uneven"
    return m0, (f"background level ({'clear' if bright else 'chrome'}, {len(bgs)} sectors, floor share {c:.2f}"
                + (f", {nd} sectors left out" if nd else "") + ")")


def disk_m0(P: Pixels, rows, intervals, gap):
    """Zero-frequency modulation of a binary star from its solid center disk, which like the background is printed
    at one of the two spoke levels. For a star that fills the frame it is the only plain area in view. It is read
    at least `gap` px inside its edge. Returns m0 or None, and a note."""
    if not intervals:
        return None, ""
    r, a0 = rows[:, 0], rows[:, 4]
    L = 0.5 * math.pi * float(np.max(ndi.median_filter(rows[:, 11], size=3, mode="nearest")[in_region(r, intervals)]))
    lev = float(np.median(a0[in_region(r, intervals) & (rows[:, 10] > 0.6)])) if np.any(rows[:, 10] > 0.6) else 0.0
    core = P.v[P.ok & (P.r <= 5.0)]
    if len(core) < 20 or lev <= 0:
        return None, ""
    d0 = _trimmed_mean(core)
    if abs(d0 - lev) < 0.3 * L:
        return None, ""
    # the disk's edge: where the ring level is halfway from the disk's to the spokes'
    out = np.nonzero(np.abs(a0 - d0) > 0.5 * abs(lev - d0))[0]
    if not len(out) or out[0] < 2:
        return None, ""
    r_disk = float(r[out[0]])
    q = P.ok & (P.r <= r_disk - gap)
    if r_disk - gap < 4 or q.sum() < 30:
        return None, ""
    lv = _trimmed_mean(P.v[q])
    # the spokes' mean level just outside, clear of the disk's blur, carried in to the disk along a line
    near = (r > r_disk + gap) & (r < 1.5 * (r_disk + gap) + 10) & (rows[:, 10] > 0.6)
    if near.sum() < 4:
        return None, ""
    k = np.polyfit(r[near] ** 2, a0[near], 1)
    a_c = float(np.polyval(k, 0.0))
    if abs(a_c - np.median(a0[near])) > 0.1 * L:
        a_c = float(np.median(a0[near]))
    if a_c <= 0 or abs(lv - a_c) < 0.4 * L:
        return None, ""
    return 4 / np.pi * abs(lv - a_c) / a_c, f"center disk level ({'clear' if lv > a_c else 'chrome'}, radius {r_disk:.0f} px)"


def edge_curves(P: Pixels, sel, sigma_est):
    """Per-direction MTF from the spoke edges as slanted edges."""
    g = P.g
    N = g.cycles
    centers, hw = windows(N)
    curves = [[] for _ in range(NDIR)]
    dist, half_px = edge_distance(P)
    reach = max(5.0, 7 * sigma_est)                         # the edge profile must be clean to here
    use = sel & (half_px >= 2 * reach + 2)
    step = 0.25
    nb = int(2 * reach / step)
    for j, c in enumerate(centers):
        d = np.angle(np.exp(1j * (P.phi - math.radians(c))))
        k = np.nonzero(use & (np.abs(d) <= math.radians(hw)) & (np.abs(dist) <= reach))[0]
        if len(k) < 200:
            continue
        # normalize by the local mean level and modulation (illumination varies along the edge)
        bi = ((dist[k] + reach) / step).astype(int)
        okb = (bi >= 0) & (bi < nb)
        k, bi = k[okb], bi[okb]
        v = P.v[k]
        cnt = np.bincount(bi, minlength=nb)
        if (cnt == 0).sum() > nb * 0.1:
            continue
        esf = np.bincount(bi, weights=v, minlength=nb) / np.maximum(cnt, 1)
        z = cnt == 0
        if z.any():
            esf[z] = np.interp(np.nonzero(z)[0], np.nonzero(~z)[0], esf[~z])
        lsf = np.gradient(esf)
        n = len(lsf)
        # Tukey window (flat over the middle half) centered on the LSF: tapers only the far tails
        cen = np.sum(np.arange(n) * np.abs(lsf)) / (np.sum(np.abs(lsf)) + 1e-12)
        x = (np.arange(n) - cen) / (n / 2)
        win = np.where(np.abs(x) < 0.5, 1.0, np.where(np.abs(x) < 1, 0.5 * (1 + np.cos(np.pi * (np.abs(x) - 0.5) / 0.5)), 0.0))
        lsf = lsf * win
        if abs(lsf.sum()) < 1e-12:
            continue
        nf = 4096
        F = np.abs(np.fft.rfft(lsf, nf))
        F = F / F[0]
        freqs = np.fft.rfftfreq(nf, d=step)
        # the 3-point derivative and the 1/4-px bins have known responses: divide them out
        corr = np.sinc(freqs * step) * np.sinc(2 * freqs * step)
        corr = np.where(corr > 0.2, corr, np.nan)
        mtf = F / corr
        curves[dir_of_window(j)].append(np.interp(FGRID, freqs, mtf))
    out = np.full((NDIR, len(FGRID)), np.nan)
    for b in range(NDIR):
        if curves[b]:
            out[b] = np.nanmean(np.array(curves[b]), 0)
    return out


# --------------------------------------------------------------------------------------------------
# the analysis
# --------------------------------------------------------------------------------------------------

def analyze(img, method="fourier", g: SG.Geometry | None = None, noise=None, pixel_size_um=None):
    if noise is None:
        noise = SG.estimate_noise(img)
    if g is None:
        g = SG.detect(img, noise)
    if method == "circle":
        g = SG.Geometry(g.cx, g.cy, g.cycles, np.eye(2) * (1 if g.flip > 0 else 1), 1, 0.0, g.edge_rms)
    P = Pixels(img, g)
    rows = ring_profile(P)
    # first pass: rough margin; second pass: margin from the blur that the first pass measured
    _, rinfo0 = spoke_region(rows, 0.0)
    margin = 3.0 + 0.01 * rinfo0.get("r_out", 100.0)
    res = None
    for it in range(2):
        intervals, rinfo = spoke_region(rows, margin)
        while not intervals and margin > 2.0:            # thin bands between scale circles: a smaller margin
            margin = max(2.0, margin / 2)
            intervals, rinfo = spoke_region(rows, margin)
        if not intervals:
            raise RuntimeError("no ring of spokes left after masking the center, the border and scale circles")
        if it == 0:
            P.shade = leave_out_shade(P, intervals)
        sel = in_region(P.r, intervals) & P.ok
        res = _measure(P, sel, method, rows, intervals, rinfo, margin)
        f50 = res["mtf50"] if res["mtf50"] else None
        sig = 0.187 / f50 if f50 else (2.0 if res["mtf50_flag"] == "above" else 6.0)
        margin = float(np.clip(3.0 * sig + 1.0, 2.5, 40.0))
        res["sigma_equiv_px"] = sig
    if P.shade > 0.01:
        res["notes"].append(f"{100 * P.shade:.0f} % of the star is in the dark (outside the field stop?) and is left out")
    if P.clipped > 0.005:
        res["notes"].append(f"{100 * P.clipped:.1f} % of the pixels near the star are at full scale or zero: clipping "
                            "flattens the spokes and makes the MTF read too high; lower the exposure if possible")
    res.update({
        "clipped_fraction": P.clipped,
        "center_xy": [g.cx, g.cy], "cycles": g.cycles, "aspect": g.aspect(), "edge_rms_rad": g.edge_rms,
        "noise_dn": noise, "method": method, "region": intervals, "region_info": rinfo, "margin_px": margin,
    })
    res["confidence"], res["confidence_reasons"] = confidence(res, g)
    if pixel_size_um:
        res["pixel_size_um"] = pixel_size_um
        res["lp_per_mm"] = (FGRID * 1000 / pixel_size_um).tolist()
    return res


def confidence(res, g):
    """How far to trust the result: high, medium or low, and why. The grades follow what the misses on the benchmark
    images have in common (see the README for how often each grade is right)."""
    why = []
    norm = next((n for n in res["notes"] if n.startswith("normalization")), "")
    if "extrapolated" in norm:
        why.append((2, "no plain area and no wide spokes to normalize by: the curve's level is extrapolated"))
    elif "plateau" in norm:
        why.append((1, "no usable background: normalized by the spokes' own levels, which a wide blur halo lowers"))
    if DARKER in res["notes"]:
        why.append((1, DARKER))
    c = res["clipped_fraction"]
    if c > 0.005:
        why.append((2 if c > 0.05 else 1, f"{100 * c:.1f} % of the pixels near the star are clipped"))
    if g.coherence < 0.97:
        why.append((2 if g.coherence < 0.9 else 1, f"the spokes fit the found geometry only partly (coherence {g.coherence:.2f})"))
    m = np.array([np.nan if v is None else v for v in res["mtf_mean"]], float)
    seen = np.nonzero(np.isfinite(m))[0]
    if res["mtf50_flag"] in ("below", "none", "gap"):
        why.append((2, "MTF50 is outside what the star shows"))
    elif res["mtf50"] and len(seen) and res["mtf50"] < 1.3 * FGRID[seen[0]]:
        why.append((1, "MTF50 is close to the coarsest spokes: a larger star or fewer spokes would pin it down"))
    if any(n.startswith("pattern") for n in res["notes"]):
        why.append((1, "the spokes are too blurred to tell a binary star from a sinusoidal one"))
    if len(seen) > 8:
        rough = 1.4826 * float(np.nanmedian(np.abs(np.diff(m[seen], 2)))) / math.sqrt(6)
        if rough > 0.004:
            why.append((2 if rough > 0.012 else 1, "noisy curve: average frames or expose longer"))
    worst = max((s for s, _ in why), default=0)
    return ("high", "medium", "low")[min(2, worst + (1 if worst == 1 and len(why) > 2 else 0))], [t for _, t in why]


def third_harmonic(pts):
    """Strength of the spokes' third harmonic relative to a binary star's, and its uncertainty: about 1 on a binary
    (square-wave) star, 0 on a sinusoidal one. On a binary star the third harmonic at frequency f is minus the
    fundamental at 3f, on the same scale; the two are compared with their signs, so noise averages out, by least
    squares over all windows and frequencies whose 3f the star shows too. (0, inf) where none does."""
    fund, third = pts[pts[:, 4] == 1], pts[pts[:, 4] == 3]
    if len(fund) < 6 or len(third) < 6:
        return 0.0, float("inf")
    o = np.argsort(fund[:, 0])
    f, m, w = fund[o, 0], fund[o, 5], fund[o, 2]
    # the signed fundamental, averaged over neighbors in frequency
    n = max(5, len(f) // 25)
    box = lambda x: np.convolve(x, np.ones(n), "valid")  # noqa: E731
    W = box(w)
    fs, ms = box(w * f) / W, box(w * m) / W
    q = third[(third[:, 0] >= fs[0]) & (third[:, 0] <= fs[-1])]
    if len(q) < 6:
        return 0.0, float("inf")
    ref = np.interp(q[:, 0], fs, ms)
    S = float(np.sum(q[:, 2] * ref * ref))
    if S <= 0:
        return 0.0, float("inf")
    k = float(np.sum(q[:, 2] * -q[:, 5] * ref)) / S
    chi = float(np.sum(q[:, 2] * (-q[:, 5] - k * ref) ** 2)) / max(1, len(q) - 1)
    return k, math.sqrt(max(1.0, chi) / S)


def is_binary(harmonic, ratio=None):
    """Binary star or sinusoidal one, from its third harmonic (k, sigma: third_harmonic) and, where given, the
    modulation the background gives over the extrapolated one. Log-odds: 9 to 1 for binary beforehand; the harmonic
    (with 0.2 of its own for clipping, sharpening and coma); and a ratio near 1, which a sinusoidal star, whose
    background would give 4/π, does not show. A high ratio says nothing: a halo, or spokes that are blurred even at
    the rim, make the extrapolation fall short on a binary star too."""
    k, s = harmonic
    odds = 2.2 + (2 * k - 1) / (2 * (s * s + 0.04))
    if ratio is not None and ratio < 1.13:
        odds += 3.0
    return bool(odds > 0)


def _measure(P, sel, method, rows, intervals, rinfo, margin, norm_mode="auto"):
    binary = True
    curves = np.full((NDIR, len(FGRID)), np.nan)
    notes = []
    if method in ("fourier", "fourier_x", "fourier_p", "circle"):
        if method in ("fourier", "fourier_x", "fourier_p"):
            if method == "fourier_x":
                norm_mode = "extrapolate"
            elif method == "fourier_p":
                norm_mode = "plateaus"
            pts = fourier_points(P, sel)
            if len(pts):
                pts = pts[pts[:, 0] <= 0.5]
            harmonic = third_harmonic(pts)
            binary = is_binary(harmonic)
            fund = pts[pts[:, 4] == 1] if len(pts) else pts
            # zero-frequency normalization: from the spokes' plateau levels on a binary star, where the spokes are
            # wide enough; otherwise extrapolated from the lowest frequencies
            m0 = zero_freq(fund[:, 0], fund[:, 1], np.sqrt(fund[:, 2])) if len(fund) else float("nan")
            norm = "extrapolated"
            if len(fund) and norm_mode != "extrapolate":
                order = np.argsort(fund[:, 0])
                raw = smooth_curve(fund[order, 0], fund[order, 1] / m0, fund[order, 2])
                f50, _ = crossing(FGRID, raw, 0.5)
                sig = 0.187 / f50 if f50 else 1.0
                m0_bg, why = background_m0(P, rows, intervals, rinfo, gap=max(15.0, 8 * sig),
                                           clip_level=P.vmax if P.clipped > 0.005 else None) \
                    if norm_mode == "auto" else (None, "")
                m0_dk, dk = disk_m0(P, rows, intervals, DISK_GAP * sig + 3) if norm_mode == "auto" and m0_bg is None \
                    else (None, "")
                if m0_bg is None and m0_dk:
                    m0_bg, why = (lambda rho, phi=None, c=m0_dk: np.full(np.shape(rho), c)), dk
                ratio = float(np.median(m0_bg(fund[:, 6], fund[:, 7])) / m0) if m0_bg is not None and m0 > 0 else None
                binary = is_binary(harmonic, ratio)
                # an MTF can't exceed 1: a level that puts the coarsest spokes well above it is the wrong level
                low = fund[order[:max(8, len(order) // 20)]]
                fits = m0_bg is not None and np.median(low[:, 1] / m0_bg(low[:, 6], low[:, 7])) < (1.06 if binary else 1.35)
                if binary:
                    m0_lv, nb = level_m0(P, sel, sig)
                    # a dark background well below the spokes' own dark level: a wide halo that fills the spokes in, or
                    # not the star's background at all but the dark beyond the field stop
                    darker = bool(fits and m0_lv and "(chrome" in why and why != dk
                                  and np.median(m0_bg(fund[:, 6], fund[:, 7])) > 1.15 * m0_lv)
                    if darker and P.shade > 0.01:
                        fits = False
                        notes.append("the dark around the star is taken for the shadow of the field stop, not its background")
                    elif darker:
                        notes.append(DARKER)
                    if fits and not (why == dk and m0_lv and m0_dk < m0_lv):
                        # (a halo that reaches into a center disk makes it read low: no better than the plateaus)
                        m0, norm = m0_bg, why
                    elif m0_lv:
                        m0, norm = m0_lv, f"plateau levels ({nb} rings)"
                elif fits and 0.9 < ratio * np.pi / 4 < 2.6:
                    # (the extrapolation can only fall short, from halos and from a coarsest frequency where the
                    # MTF has dropped already; it is a check on the background being at one extreme)
                    # a sinusoidal star's background at one extreme: m0 = |b − a0| / a0, without the 4/π
                    m0 = (lambda rho, phi=None, fn=m0_bg: np.pi / 4 * fn(rho, phi))
                    norm = why.replace(" level", " level, sinusoidal", 1)
            if not binary:
                pts = fund
            if harmonic[1] > 0.25:
                notes.append(f"pattern: taken to be {'binary' if binary else 'sinusoidal'} (the spokes are too blurred to tell)")
            notes.append(f"normalization: {norm}")
            m0fn = m0 if callable(m0) else (lambda rho, phi=None, c=m0: np.full(np.shape(rho), c))
            for b in range(NDIR):
                q = pts[pts[:, 3] == b]
                if len(q):
                    curves[b] = smooth_curve(q[:, 0], q[:, 1] / m0fn(q[:, 6], q[:, 7]), q[:, 2])
            # where a direction lacks data (near the center, few pixels per window): whole rings
            ring = _ring_points(P, sel, harmonics=bool(binary))
            ring_curve = smooth_curve(ring[:, 0], ring[:, 1] / m0fn(ring[:, 3]), ring[:, 2]) if len(ring) else \
                np.full(len(FGRID), np.nan)
            m0 = float(np.median(m0fn(pts[:, 6], pts[:, 7]))) if len(pts) else float("nan")
        else:
            ring = _ring_points(P, sel, harmonics=False, use_rho=True)
            m0 = zero_freq(ring[:, 0], ring[:, 1])
            ring_curve = smooth_curve(ring[:, 0], ring[:, 1] / m0, ring[:, 2])
            curves[:] = ring_curve[None]
        mean = _mean_curve(curves, ring_curve)
    elif method == "michelson":
        pts = fourier_points(P, sel)
        binary = is_binary(third_harmonic(pts[pts[:, 0] <= 0.5] if len(pts) else pts))
        pts = michelson_points(P, sel)
        pts = pts[pts[:, 0] <= 0.5] if len(pts) else pts
        c0 = zero_freq(pts[:, 0], pts[:, 1]) if len(pts) else float("nan")
        for b in range(NDIR):
            q = pts[pts[:, 3] == b]
            if len(q):
                C = smooth_curve(q[:, 0], q[:, 1] / c0, q[:, 2])
                curves[b] = coltman(FGRID, C) if binary else C
        mean = _mean_curve(curves, None)
        m0 = c0
    elif method == "edge":
        # the edge method needs a blur estimate for its reach: take it from a quick Fourier pass
        pre = _measure(P, sel, "fourier", rows, intervals, rinfo, margin)
        sig = 0.187 / pre["mtf50"] if pre["mtf50"] else 6.0
        curves = edge_curves(P, sel, sig)
        mean = _mean_curve(curves, None)
        m0 = 1.0
        if not np.isfinite(mean).any():
            notes.append("no edge far enough from its neighbors for the blur: no edge MTF")
    else:
        raise ValueError(method)
    f50, fl50 = crossing(FGRID, mean, 0.5)
    f10, fl10 = crossing(FGRID, mean, 0.1)
    dir50 = [crossing(FGRID, c, 0.5)[0] for c in curves]
    return {"freq": FGRID.tolist(), "mtf_mean": _r(mean), "mtf_dir": [_r(c) for c in curves],
            "mtf50": f50, "mtf50_flag": fl50, "mtf10": f10, "mtf10_flag": fl10, "mtf50_dir": dir50,
            "binary": binary, "m0": float(m0), "notes": notes}


def _r(a):
    return [None if not np.isfinite(x) else round(float(x), 5) for x in a]


def _ring_points(P, sel, harmonics=True, use_rho=False):
    key = P.rho if use_rho else P.f
    k = np.nonzero(sel)[0]
    o = k[np.argsort(key[k])]
    ks = key[o]
    pts = []
    for a, b in _bins(ks, 60, 1.02):
        kk = o[a:b]
        ps, ph = P.psi[kk], P.phi[kk]
        if _cycles(ps, P.g.cycles) < 0.8:
            continue
        # a whole-ring fit needs most of the ring: on a short arc the shading terms swallow the spokes
        if len(np.unique(np.minimum((ph / (2 * np.pi) * 32).astype(int), 31))) < 16:
            continue
        cols = [np.ones(len(kk)), np.cos(ph), np.sin(ph), np.cos(ps), np.sin(ps)]
        if harmonics:
            cols += [np.cos(3 * ps), np.sin(3 * ps)]
        coef, sig, cov = _fit(P.v[kk], cols, robust=not use_rho)
        a0 = coef[0]
        if a0 <= 0:
            continue
        f = float(np.mean(P.f[kk])) if not use_rho else float(P.g.cycles / (2 * np.pi * np.mean(P.rho[kk])))
        m1 = _mag(coef[3], coef[4], sig, cov[3, 3], cov[4, 4]) / a0
        sm = sig * math.sqrt(0.5 * (cov[3, 3] + cov[4, 4])) / a0
        rm = float(np.mean(P.rho[kk]))
        pts.append((f, m1, 1 / (sm * sm + 1e-6), rm))
        if harmonics:
            m3 = 3 * _mag(coef[5], coef[6], sig, cov[5, 5], cov[6, 6]) / a0
            pts.append((3 * f, m3, 1 / (9 * sm * sm + 1e-6), rm))
    pts = np.array(pts) if pts else np.zeros((0, 4))
    return pts[pts[:, 0] <= 0.5] if len(pts) else pts


def _ring_curve(P, sel, binary):
    ring = _ring_points(P, sel, harmonics=binary)
    if not len(ring):
        return np.full(len(FGRID), np.nan)
    return smooth_curve(ring[:, 0], ring[:, 1], ring[:, 2])


def _mean_curve(curves, ring_curve):
    n_ok = np.isfinite(curves).sum(0)
    mean = np.where(n_ok >= 6, np.nanmean(np.where(np.isfinite(curves), curves, np.nan), 0) if n_ok.any() else np.nan, np.nan)
    if ring_curve is not None:
        fill = ~np.isfinite(mean) & np.isfinite(ring_curve)
        mean = np.where(fill, ring_curve, mean)
    return mean
