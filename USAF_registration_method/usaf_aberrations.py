#!/usr/bin/env python3
"""Aberrations of the microscope from one USAF image: a wavefront fitted to PSFs across the field.

The registration says where every bar is, so a patch of the image anywhere on the target is a known object
blurred by the local PSF (usaf_mtf.measure_mtf). Here the PSF is not a free kernel but the image of a point
through a pupil with the classic (Seidel / Hopkins) wavefront aberrations of a rotationally symmetric system:

    W(rho; h) = W020 rho^2  +  W040 rho^4  +  W131 (h.rho) rho^2  +  W222 (h.rho)^2  +  W220 |h|^2 rho^2
                defocus        spherical      coma                   astigmatism         field curvature

rho: pupil coordinate (|rho| <= 1); h: field position (the frame center is 0, its corner |h| = 1); W in waves.
The PSF is |FT(pupil exp(2 pi i W))|^2, with the Airy radius (lambda / 2NA in camera px, x 1.22) a free
parameter unless given. Its field dependence is what makes it identifiable from one image: coma grows with
|h|, pointing along the field direction; astigmatism and field curvature with |h|^2; spherical and defocus
are the same everywhere.

The fit is to the pixels, not to the free kernels: each patch is predicted as the ideal slide blurred by the
model PSF (the same forward operator as the free-kernel fit, with its masks), with its own gain, background
plane and sub-pixel shift (registration is good to a fraction of a pixel, and coma also shifts the PSF), and
all patches are fitted together.

One thing no single in-focus image can tell: the intensity PSF of W(rho) is the same as that of -W(-rho).
So defocus, spherical, astigmatism and field curvature (even in rho) are found up to one common sign, while
coma's sign (odd in rho) is found. Reported with the convention W040 >= 0 (spherical), or W020 >= 0 if
there is no spherical; a through-focus pair of images would settle it.
"""
from __future__ import annotations

import math

import numpy as np
import scipy.fft as sfft
from scipy.optimize import least_squares
from scipy.sparse import lil_matrix

import usaf_mtf as UM

TERMS = ("W020_defocus", "W040_spherical", "W131_coma", "W222_astigmatism", "W220_field_curvature")
NW = 7                  # the five Seidel terms and the focus tilt (x, y): see wavefront()
EVEN = (0, 1, 3, 4, 5, 6)


def wavefront(Wc, X, Y, h):
    """W in waves at pupil points (X, Y) for field h. Wc: the five Seidel coefficients (TERMS), then the focus
    tilt (Wc[5], Wc[6]): defocus that changes linearly across the field, (t.h) rho^2. A rotationally symmetric
    system has none; a slide or sensor tilted against the optical axis has (the plane of best focus is tilted),
    and with it every bar set is in focus to a different degree in a way the Seidel terms (all even in h) can't
    follow.
    With 13 or 18 numbers, the six after the tilt are coma (x, y), astigmatism (0°, 45°) and trefoil (x, y) that a decentered or strained element adds,
    and the last five secondary astigmatism (0°, 45°), spherical and coma (x, y), as Zernike terms in RMS waves; all are
    the same over the whole field (../USAF_and_star/combined_reader.py, where a sector star pins them down)."""
    r2 = X * X + Y * Y
    rh = X * h[0] + Y * h[1]
    h2 = h[0] ** 2 + h[1] ** 2
    t = (Wc[5] * h[0] + Wc[6] * h[1]) if len(Wc) > 5 else 0.0
    w = (Wc[0] + t) * r2 + Wc[1] * r2 * r2 + Wc[2] * rh * r2 + Wc[3] * rh * rh + Wc[4] * h2 * r2
    if len(Wc) > 7:
        w = w + (Wc[7] * X + Wc[8] * Y) * r2 + Wc[9] * (X * X - Y * Y) + Wc[10] * 2 * X * Y
        w = w + Wc[11] * X * (X * X - 3 * Y * Y) + Wc[12] * Y * (3 * X * X - Y * Y)
    if len(Wc) > 13:
        w = w + math.sqrt(10) * (4 * r2 - 3) * (Wc[13] * (X * X - Y * Y) + Wc[14] * 2 * X * Y)
        w = w + math.sqrt(7) * Wc[15] * (((20 * r2 - 30) * r2 + 12) * r2 - 1)
        w = w + math.sqrt(12) * (10 * r2 * r2 - 12 * r2 + 3) * (Wc[16] * X + Wc[17] * Y)
    return w


MAX_POINTS = 7          # field points (patches)
MAX_PIX = 12000         # pixels used per patch (a random subset of the usable ones)
WHITE = (0.47 / 0.55, 1.0, 0.63 / 0.55)   # white light: blue, green, red, relative to the reference (0.55 µm)


# --------------------------------------------------------------------------------------------------
# the model PSF
# --------------------------------------------------------------------------------------------------

class SeidelPSF:
    """The kernel the forward operator wants (sampled every 1/s px, the pixel's footprint in it, the sub-pixel
    render's own 1/s box taken out) for an Airy radius a (px), Seidel coefficients, field h and shift d.

    sigma: the condenser's aperture over the objective's. Below 1 the light is partially coherent and there is no PSF
    in the strict sense: the kernel is then the one with the transfer function of a chrome grating's fundamental,
    H(k) = < P(s) P*(s + k) > averaged over the condenser's disk of s and over +k and -k. color: axial color, waves of
    defocus per 0.1 µm of wavelength from the bands' mean. Both are measured by a sector star, not by the bars."""

    def __init__(self, s, R, bands=WHITE, sigma=1.0, color=0.0):
        self.s, self.R, self.bands, self.sigma, self.color = s, R, bands, min(1.0, float(sigma)), color
        self.K = 2 * R * s + 1

    def kernel(self, a, W, h, d=(0.0, 0.0), v=0.0):
        """a: the Airy radius at the reference wavelength; W in waves there. Each band scales both (the Airy
        radius with lambda, W in waves with 1/lambda); the bands are added with equal energy. v: the variance
        (px^2) of an extra Gaussian blur, the same in every band (sensor crosstalk, vibration, ...)."""
        mid = float(np.mean(self.bands))
        k = 0.0
        for b in self.bands:
            Wb = np.array(W, float)
            Wb[0] += self.color * 5.5 * (b - mid)
            k = k + self._mono(a * b, Wb / b, h, d, v)
        return k / max(k.sum(), 1e-30)

    _otf_cache: dict = {}

    def _otf(self, a, W, h):
        """The OTF on its lag grid (rows: y lag, columns: x lag) and the lag frequencies (cycles per px).

        The pupil is sampled with rp points per radius. 32 is plenty for a PSF of a few Airy radii, but the
        kernel computed from the sampled OTF repeats every 2 rp a / 1.22 px, and the wavefront's slope must be
        sampled too: when the blur is many Airy radii wide (a sub-pixel Airy disc, several waves of
        aberration) rp is raised for both, and the lags are then taken every m-th, as the kernel only needs a
        period well beyond its support. The OTF doesn't depend on the shift, so it's kept for the Jacobian's
        shift columns."""
        key = (round(a, 12), tuple(np.round(W, 12)), round(h[0], 12), round(h[1], 12), self.R, round(self.sigma, 12))
        hit = SeidelPSF._otf_cache.get(key)
        if hit is not None:
            return hit
        R = self.R
        h2 = h[0] ** 2 + h[1] ** 2
        hn = math.sqrt(h2)
        slope = (2 * abs(W[0]) + 4 * abs(W[1]) + 3 * abs(W[2]) * hn + 2 * (abs(W[3]) + abs(W[4])) * h2
                 + (2 * (abs(W[5]) + abs(W[6])) * hn if len(W) > 5 else 0.0)
                 + (3 * (abs(W[7]) + abs(W[8]) + abs(W[11]) + abs(W[12])) + 2 * (abs(W[9]) + abs(W[10])) if len(W) > 7 else 0.0)
                 + (40 * sum(abs(w_) for w_ in W[13:])))                        # (at the edge, about)
        rp = max(32.0, 3.0 * slope, 1.22 * (3 * R + 6) / (2 * a))
        rp = 32 if rp <= 32 else int(min(128, 16 * math.ceil(rp / 16)))
        N = sfft.next_fast_len(4 * rp + 8)
        j = (np.arange(N) - N // 2) / rp
        X, Y = np.meshgrid(j, j)
        r2 = X * X + Y * Y
        E = np.where(r2 <= 1.0, np.exp(2j * np.pi * wavefront(W, X, Y, h)), 0)
        F = sfft.fft2(E, workers=-1)
        if self.sigma >= 1:
            C = sfft.ifft2(np.abs(F) ** 2, workers=-1)                          # autocorrelation, index = lag
        else:                                   # the part of it from the condenser's disk (its edge one sample wide)
            Fs = sfft.fft2(E * np.clip((self.sigma - np.sqrt(r2)) * rp + 0.5, 0, 1), workers=-1)
            C = sfft.ifft2((F * np.conj(Fs)).real, workers=-1)                  # (the real part: the mean over +k, -k)
        L = 2 * rp
        df = 1.22 / a / (2 * rp)                            # cycles per px per lag
        # every m-th lag: the kernel then repeats every 1 / (m df) px, kept beyond 3 R + 6 (the default
        # rp = 32 takes every lag, as before)
        m = 1 if rp == 32 else max(1, int(1.0 / (df * (3 * R + 6))))
        k = m * np.arange(-(L // m), L // m + 1)
        C = C[np.ix_(k % N, k % N)]
        f = k * df
        if len(SeidelPSF._otf_cache) > 512:
            SeidelPSF._otf_cache.clear()
        SeidelPSF._otf_cache[key] = (C, f)
        return C, f

    def _mono(self, a, W, h, d, v=0.0):
        """The OTF (see _otf), and the kernel on the sub-pixel grid by a direct (matrix) DFT of the OTF times
        the pixel footprint: cheap, as the OTF is band-limited (cutoff 1.22 / a cycles per px)."""
        s, R = self.s, self.R
        C, f = self._otf(a, W, h)
        bx = np.sinc(f) / np.maximum(np.sinc(f / s), 0.2)   # pixel footprint, less the render's 1/s box
        if v > 0:
            bx = bx * np.exp(-math.pi ** 2 * v * f * f)     # sqrt of the Gaussian's MTF, in x and in y
        x = np.arange(-R * s, R * s + 1) / s
        Ex = np.exp(-2j * np.pi * np.outer(x - d[0], f)) * bx
        Ey = np.exp(-2j * np.pi * np.outer(x - d[1], f)) * bx
        with np.errstate(all="ignore"):     # numpy's Accelerate BLAS (macOS) warns spuriously in matmul
            k_ = np.real(Ey @ C @ Ex.T)
        if self.sigma >= 1:                     # (a PSF; the kernel for partially coherent light has negative rings)
            k_ = np.clip(k_, 0, None)
        return k_ / max(k_.sum(), 1e-30)


# --------------------------------------------------------------------------------------------------
# field points
# --------------------------------------------------------------------------------------------------

def field_points(raw, pf, rows, sigma_px, n=MAX_POINTS):
    """Patch centers spread over the target: matched bar sets picked far from each other (farthest point
    sampling, starting from the one farthest from the frame center), each with the width of its lines."""
    H, W = raw.shape
    goff = getattr(pf, "goff", 0)
    byname = {f"G{r['group']}E{r['element']}": r for r in rows}
    cand = []
    for v in pf.fits.values():
        r = byname.get(f"G{v.bs.group + goff}E{v.bs.element}")
        if v.how != "matched" or r is None or not r.get(f"in_image_{v.bs.tag}", r["in_image"]):
            continue
        w = r["line_width_px"]
        if w < max(1.0, 0.6 * sigma_px):       # bars blurred away: no shape information left
            continue
        x0, y0, x1, y1 = v.bs.box
        if 2.5 * w + 4 * max(sigma_px, 1) + 2 > UM.AT_HALF:
            # a set larger than a patch: centered on a corner of its outer bar, which has edges both ways (a
            # straight edge alone gives the PSF across it only); the corner nearest the frame center
            cs = UM._apply(np.array(v.M, float), [[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
            c = cs[int(np.argmin(np.linalg.norm(cs - [(W - 1) / 2, (H - 1) / 2], axis=1)))]
        else:
            c = UM._apply(np.array(v.M, float), [[(x0 + x1) / 2, (y0 + y1) / 2]])[0]
        cand.append((c, w))
    if not cand:
        return []
    C = np.array([c for c, _ in cand])
    ctr = np.array([(W - 1) / 2, (H - 1) / 2])
    chosen = [int(np.argmax(np.linalg.norm(C - ctr, axis=1)))]
    dmin = np.linalg.norm(C - C[chosen[0]], axis=1)
    while len(chosen) < 4 * n:
        i = int(np.argmax(dmin))
        if dmin[i] < 1e-6:
            break
        chosen.append(i)
        dmin = np.minimum(dmin, np.linalg.norm(C - C[i], axis=1))
    return [(float(C[i][0]), float(C[i][1]), float(cand[i][1])) for i in chosen]


# --------------------------------------------------------------------------------------------------
# the fit
# --------------------------------------------------------------------------------------------------

def measure_aberrations(raw, pf, rows, sigma_px, clip, pixel_um, polarity, sat_level=None, tpl=None,
                        airy_px=None, log=None, n_points=MAX_POINTS, bands=WHITE, patches_only=False):
    """patches_only: just the patches, their residual function and the blur's core (px), for a fit together with a
    sector star (../USAF_and_star/combined_reader.py)."""
    H, W = raw.shape
    ctr = np.array([(W - 1) / 2, (H - 1) / 2])
    rn = math.hypot(W, H) / 2
    # kernel support: the Airy pattern's rings out to ~3 Airy radii at the longest wavelength
    a_est = airy_px if airy_px else max(0.6, sigma_px / 0.344)
    R_min = int(math.ceil(3.0 * a_est * max(bands) + 1))
    patches = []
    taken = []
    for (x, y, w) in field_points(raw, pf, rows, sigma_px, n_points):
        if len(patches) >= n_points:
            break
        if any(math.hypot(x - a, y - b) < 0.5 * hw for a, b, hw in taken):
            continue
        with np.errstate(all="ignore"):
            m = UM.measure_mtf(raw, pf, rows, None, sigma_px, clip, pixel_um, polarity, sat_level=sat_level,
                               tpl=tpl, at=(x, y, w), keep_fit=True, R_min=R_min)
        if m is None or m["residual_rms_rel"] > 0.5:
            continue
        F = m["_fit"]
        X0, Y0, X1, Y1 = m["patch_px"]
        taken.append((0.5 * (X0 + X1), 0.5 * (Y0 + Y1), 0.5 * (X1 - X0)))
        sel = np.flatnonzero(F["wts"].ravel() > 0)
        if len(sel) > MAX_PIX:
            sel = np.random.default_rng(len(patches)).choice(sel, MAX_PIX, replace=False)
        c = np.array([0.5 * (X0 + X1 - 1), 0.5 * (Y0 + Y1 - 1)])
        Hp, Wp = F["y"].shape
        corners = None
        if max(Wp, Hp) / rn > 0.04:
            u = (np.arange(Wp) + 0.5) / Wp
            v = (np.arange(Hp) + 0.5) / Hp
            corners = []
            for cy_, wy_ in ((Y0, 1 - v), (Y1, v)):
                for cx_, wx_ in ((X0, 1 - u), (X1, u)):
                    corners.append(((np.array([cx_, cy_], float) - ctr) / rn, np.outer(wy_, wx_)))
        patches.append({"m": m, "F": F, "sel": sel, "h": (c - ctr) / rn, "center": c, "corners": corners,
                        "noise": max(F["sigma"], 1e-3), "warp": _warp_ops(F)})
    if len(patches) < 2:
        return None
    # one kernel grid for all (the finest sub-pixel grid and the widest support among the patches)
    s = max(p["F"]["s"] for p in patches)
    for p in patches:
        if p["F"]["s"] != s:     # rebuild the operator on that grid (rare: the patches mostly agree)
            p["s_own"] = p["F"]["s"]

    # the PSF core (from the free kernels) gives a starting Airy radius: an Airy core's sigma is ~0.42 a/1.22
    core = float(np.median([p["m"]["core_sigma_px"] for p in patches]))
    a0 = airy_px if airy_px else max(0.6, core / 0.344)

    def predict(p, a, Wc, d, v=0.0, sigma=1.0, color=0.0):
        """The patch through the model: the PSF changes across a patch (field curvature and astigmatism grow
        as |h|^2), so it is computed at the patch's corners and blended bilinearly between them."""
        F = p["F"]
        gen = SeidelPSF(F["s"], F["R"], bands, sigma, color)
        if p["corners"] is None:
            return F["op"].fwd(gen.kernel(a, Wc, p["h"], d, v))
        out = 0.0
        for hc, wc in p["corners"]:
            out = out + wc * F["op"].fwd(gen.kernel(a, Wc, hc, d, v))
        return out

    def patch_resid(p, a, Wc, d, v=0.0, want_coef=False, sigma=1.0, color=0.0):
        F = p["F"]
        mod = predict(p, a, Wc, d, v, sigma, color).ravel()[p["sel"]]
        gc = SeidelPSF(F["s"], F["R"], bands, sigma, color).kernel(a, Wc, p["h"], d, v)
        warp = [op.fwd(gc).ravel()[p["sel"]] for op in p["warp"]]
        yv = F["y"].ravel()[p["sel"]]
        Hp, Wp = F["y"].shape
        yy, xx = np.divmod(p["sel"], Wp)
        u, v = (xx - Wp / 2) / Wp, (yy - Hp / 2) / Hp
        # gain with a gradient (the illumination falls off across a patch; a lopsided signal looks like coma)
        # and a background plane
        # and the patch's geometry let flex a little (x and y scale, rotation; linearized): the registration
        # of a single bar set can be ~1 % off in scale, which the fit would otherwise explain as coma
        A = np.stack([mod, mod * u, mod * v] + warp + [np.ones_like(mod), u, v], 1)
        with np.errstate(all="ignore"):     # (spurious BLAS warnings, as in SeidelPSF._mono)
            coef, *_ = np.linalg.lstsq(A, yv, rcond=None)
            res = (yv - A @ coef) / p["noise"]
        return (res, coef) if want_coef else res

    if patches_only:
        return {"patches": patches, "resid": patch_resid, "core_px": core}
    n = len(patches)
    fix_a = airy_px is not None

    # with the Airy radius given and the blur well beyond it, an extra Gaussian blur (its variance, px^2) is
    # fitted too: what blurs the image besides the optics (pixel crosstalk, vibration, a source of finite
    # size, an NA that's off). Not with the Airy radius fitted, which it would trade against, nor near the
    # diffraction limit (a blur under ~1 wave of defocus), where a small Gaussian looks like a little defocus
    # and the two trade (on the synthetic set, it made defocus and spherical worse)
    fit_v = fix_a and 0.61 * core / airy_px > 1.0
    i0 = 0 if fix_a else 1
    ng = i0 + NW + (1 if fit_v else 0)

    def unpack(x):
        a = airy_px if fix_a else math.exp(x[0])
        Wc = x[i0:i0 + NW]
        v = float(x[i0 + NW]) if fit_v else 0.0
        d = x[ng:].reshape(n, 2)
        return a, Wc, d, v

    # a weak pull toward a small wavefront: terms the patches don't pin down (coma and astigmatism can
    # trade against each other when the field covered is small) stay small instead of wandering off to tens
    # of waves along a flat valley. Each term is judged by what it does at the edge of the field covered by
    # the patches (a field-dependent term grows with |h| or |h|^2, so a large coefficient can be a small
    # effect there). tau: about twice the defocus a blur as wide as the core would take, so it barely
    # touches a wavefront the data do call for.
    sizes = [len(p["sel"]) for p in patches]
    tau = max(2.0, 1.22 * core / (airy_px if fix_a else 0.5))
    hcov = max(0.05, max(math.hypot(*p["h"]) for p in patches))
    w_prior = (math.sqrt(1e-2 * sum(sizes)) / tau
               * np.array([1.0, 1.0, hcov, hcov ** 2, hcov ** 2, hcov, hcov]))

    def fun(x):
        a, Wc, d, v = unpack(x)
        return np.concatenate([patch_resid(p, a, Wc, d[k], v) for k, p in enumerate(patches)]
                              + [w_prior * np.asarray(Wc, float)])

    sp = lil_matrix((sum(sizes) + NW, ng + 2 * n), dtype=int)
    o = 0
    for k, m_ in enumerate(sizes):
        sp[o:o + m_, :ng] = 1
        sp[o:o + m_, ng + 2 * k:ng + 2 * k + 2] = 1
        o += m_
    for t in range(NW):
        sp[o + t, i0 + t] = 1

    # the Airy radius at most that of a pure Airy pattern as wide as the measured core (aberrations only widen it)
    a_hi = 1.15 * max(0.6, core / 0.344)
    lo = np.full(ng + 2 * n, -np.inf)
    hi = np.full(ng + 2 * n, np.inf)
    if not fix_a:
        lo[0], hi[0] = math.log(0.3), math.log(a_hi)
    if fit_v:
        lo[i0 + NW], hi[i0 + NW] = 0.0, (2.0 * max(core, 0.5)) ** 2

    def solve(x0, nfev, pin=False):
        # robust: pixels the model can't explain (anything on the slide it doesn't have, a misplaced bar) are
        # weighted down beyond 3 noise sigmas, or the fit bends the wavefront to explain them.
        # pin: the Airy radius held (nearly) where it starts
        l_, h_ = lo.copy(), hi.copy()
        if pin and not fix_a:
            l_[0], h_[0] = x0[0] - 1e-3, x0[0] + 1e-3
        x0 = np.clip(x0, l_ + 1e-9, h_ - 1e-9)
        return least_squares(fun, x0, jac_sparsity=sp, method="trf", x_scale="jac", diff_step=1e-3,
                             max_nfev=nfev, xtol=1e-6, ftol=1e-8, loss="soft_l1", f_scale=3.0, bounds=(l_, h_))

    def start(a_, W0, v0=None):
        if v0 is None:
            v0 = (0.3 * core) ** 2
        W0 = list(W0) + [0.0] * (NW - len(W0))       # (no focus tilt to start with)
        return np.concatenate(([] if fix_a else [math.log(a_)], W0, [v0] if fit_v else [], np.zeros(2 * n)))

    # starts: a short run from each, then the best one to convergence. The Airy radius trades against the
    # aberrations (a wide diffraction blur looks like a smaller, aberrated one), so a ladder of sizes from that
    # of the core down, each held while the aberrations adapt. No start at W = 0: the PSF changes only to
    # second order in the even terms there, so they would barely move; either sign of defocus instead.
    best = None
    ladder = [a0] if fix_a else [a for a in (a_hi / 1.15) * 0.5 ** np.arange(6) if a >= 0.5][:5]
    for a_ in ladder:
        with np.errstate(all="ignore"):
            r = solve(start(a_, [0.3, 0, 0, 0, 0]), 10, pin=True)
        if log:
            log(f"    Airy radius {a_:.2f} px (held): cost {r.cost:.0f}, W {np.round(unpack(r.x)[1], 2)}")
        if best is None or r.cost < best.cost:
            best = r
    a_b = unpack(best.x)[0]
    # with the Airy radius given (or come out) much smaller than the blur, the blur is aberration of several
    # waves, far from a start of 0.3: defocus that would make a blur this wide (a defocused spot's sigma is
    # ~W020 lambda / NA = W020 a / 0.61), and half of it with the rest as spherical of either sign
    W_blur = 0.61 * core / a_b
    W0s = [[-0.3, 0, 0, 0, 0]]
    if W_blur > 0.6:
        W0s += [[W_blur, 0, 0, 0, 0], [0.5 * W_blur, 0.25 * W_blur, 0, 0, 0],
                [0.5 * W_blur, -0.25 * W_blur, 0, 0, 0]]
    for W0 in W0s:
        with np.errstate(all="ignore"):
            r = solve(start(a_b, W0), 10, pin=True)
        if log:
            log(f"    start W {np.round(W0, 2)}: cost {r.cost:.0f}, W {np.round(unpack(r.x)[1], 2)}")
        if r.cost < best.cost:
            best = r
    with np.errstate(all="ignore"):
        best = solve(best.x, 60)
    if log:
        log(f"    free: Airy radius {unpack(best.x)[0]:.2f} px, cost {best.cost:.0f}, W {np.round(unpack(best.x)[1], 2)}")
    # a twin minimum: astigmatism of the other sign, field curvature taking up its mean (W222 (h.rho)^2 =
    # W222 |h|^2 rho^2 - W222 (h_perp.rho)^2: the tangential and sagittal foci swap roles)
    i0 = 0 if fix_a else 1
    if abs(best.x[i0 + 3]) > 0.1:
        x1 = best.x.copy()
        x1[i0 + 4] += x1[i0 + 3]
        x1[i0 + 3] *= -1
        with np.errstate(all="ignore"):
            r = solve(x1, 30)
        if r.cost < best.cost:
            best = r
    a, Wc, d, v = unpack(best.x)
    Wc = np.array(Wc, float)
    Wc_fit = Wc.copy()
    # the sign convention for the even terms (see the module's docstring)
    ref = Wc[1] if abs(Wc[1]) > 0.05 else Wc[0]
    if ref < 0:
        Wc[list(EVEN)] *= -1
    # uncertainties from the Jacobian (residuals are in units of each patch's noise)
    J = best.jac.toarray() if hasattr(best.jac, "toarray") else best.jac
    dof = max(1, len(best.fun) - len(best.x))
    s2 = 2 * best.cost / dof
    try:
        cov = np.linalg.pinv(J.T @ J) * s2
        err = np.sqrt(np.clip(np.diag(cov), 0, None))
    except Exception:
        err = np.full(len(best.x), np.nan)
    i0 = 0 if fix_a else 1
    errW = err[i0:i0 + NW]
    # how much better than the free kernels: the model's residual against theirs, per patch
    rms_model, edge_off = [], []
    for k, p in enumerate(patches):
        r_, c_ = patch_resid(p, a, Wc_fit, d[k], v, want_coef=True)
        rms_model.append(float(np.sqrt(np.mean(r_ ** 2))))
        e_ = float(c_[6] / c_[0]) if abs(c_[0]) > 1e-9 else None      # the width term / gain
        edge_off.append(e_ if e_ is not None and abs(e_) <= p["F"]["R"] else None)   # (none: no bar signal)
    hs = np.array([p["h"] for p in patches])
    hmax = float(np.max(np.hypot(hs[:, 0], hs[:, 1])))
    out = {
        "method": "Seidel wavefront fitted to the registered bars in patches across the field",
        "airy_radius_px": round(float(a), 3), "airy_radius_fixed": fix_a,
        # (fitted with the Airy radius given; the blur besides the optics)
        "extra_gaussian_blur_sigma_px": round(math.sqrt(max(v, 0.0)), 3) if fit_v else None,
        "coefficients_waves": {t: round(float(v), 4) for t, v in zip(TERMS, Wc)},
        # defocus added per unit of field (h = 1 at the frame corner) along x and y: a tilted slide or sensor
        "focus_tilt_waves": {"x": round(float(Wc[5]), 4), "y": round(float(Wc[6]), 4)},
        # (from the noise alone: model and registration errors are larger; see the README for typical errors)
        "noise_only_uncertainty_waves": {t: round(float(v), 4) for t, v in zip(TERMS, errW)},
        "even_terms_sign": "defocus, spherical, astigmatism and field curvature share one undetermined sign "
                           "(reported with spherical >= 0, or defocus >= 0 without spherical)",
        "field_points": [{"center_px": [round(float(p["center"][0]), 1), round(float(p["center"][1]), 1)],
                          "h": [round(float(p["h"][0]), 3), round(float(p["h"][1]), 3)],
                          "around_element": p["m"]["around_element"], "shift_px": [round(float(v), 3) for v in d[k]],
                          "residual_vs_noise": round(rms_model[k], 3),
                          # every bar edge out (+) or in (-) from the template's, px (printed width, blooming)
                          "bar_edge_offset_px": None if edge_off[k] is None else round(edge_off[k], 3),
                          "rms_wavefront_waves": round(rms_wavefront(Wc, p["h"]), 4),
                          "free_kernel_shape": kernel_shape(p["m"]["_psf"], p["F"]["s"])}
                         for k, p in enumerate(patches)],
        "field_covered_h": round(hmax, 3),
        "rms_wavefront_at_center_waves": round(rms_wavefront(Wc, (0.0, 0.0)), 4),
        "rms_wavefront_at_corner_waves": round(rms_wavefront(Wc, (1 / math.sqrt(2), 1 / math.sqrt(2))), 4),
    }
    out["strehl_at_center"] = round(math.exp(-(2 * math.pi * out["rms_wavefront_at_center_waves"]) ** 2), 3)
    out["strehl_at_corner"] = round(math.exp(-(2 * math.pi * out["rms_wavefront_at_corner_waves"]) ** 2), 3)
    out["notes"] = notes_for(Wc, hmax, fix_a, a)
    out["_patches"] = patches
    out["_model"] = (a, Wc, d, v)
    out["_resid"] = patch_resid

    def render(k):
        """Data, model and residual (noise units) over patch k, NaN where the fit doesn't look."""
        p = patches[k]
        sel0 = p["sel"]
        Hp, Wp = p["F"]["y"].shape
        p["sel"] = np.arange(Hp * Wp)
        r_ = patch_resid(p, a, Wc_fit, d[k], v).reshape(Hp, Wp)
        p["sel"] = sel0
        y_ = p["F"]["y"]
        m_ = p["F"]["wts"] > 0
        return y_, np.where(m_, y_ - r_ * p["noise"], np.nan), np.where(m_, r_, np.nan)
    out["_render"] = render
    out["_cost"] = float(best.cost)
    return out


def _warp_ops(F):
    """Forward operators for the ideal slide's derivatives under a small x scale, y scale and rotation about
    the patch center: the image of the slide warped by e is that of T + e dT/de, to first order."""
    op = F["op"]
    T, s, R = op.T, op.s, op.R
    Hp, Wp = F["y"].shape
    gy, gx = np.gradient(T)
    gx, gy = gx * s, gy * s                     # per camera px
    yy, xx = np.mgrid[0:T.shape[0], 0:T.shape[1]]
    X = (xx + 0.5) / s - R - Wp / 2             # camera px from the patch center
    Y = (yy + 0.5) / s - R - Hp / 2
    sc = 1.0 / max(Wp, Hp)
    out = []
    # and the bars' width: every edge moved out by e px (T + e |grad T|). Printed bars are seldom exactly their
    # nominal width, and a saturated camera spreads a bright bar into its neighbors: either way the edges sit
    # off where the template puts them, by the same amount on both sides of a bar, which a blur can only
    # imitate by widening (the fit then makes up aberrations to do it)
    for D in (X * gx * sc, Y * gy * sc, (Y * gx - X * gy) * sc, np.hypot(gx, gy)):
        out.append(UM._Op(D, R, s, Hp, Wp))
    return out


def rms_wavefront(Wc, h):
    """RMS of W over the pupil at field h, with piston and tilt removed (numerically, on a polar grid)."""
    rr, tt = np.meshgrid(np.sqrt((np.arange(48) + 0.5) / 48), np.linspace(0, 2 * np.pi, 96, endpoint=False))
    X, Y = (rr * np.cos(tt)).ravel(), (rr * np.sin(tt)).ravel()
    w = wavefront(Wc, X, Y, h)
    A = np.stack([np.ones_like(X), X, Y], 1)
    with np.errstate(all="ignore"):         # (spurious BLAS warnings, as in SeidelPSF._mono)
        c, *_ = np.linalg.lstsq(A, w, rcond=None)
        return float(np.std(w - A @ c))


def notes_for(Wc, hmax, fix_a, a=None):
    n = []
    if hmax < 0.4:
        n.append(f"the target covers the field only out to |h| = {hmax:.2f} (1 = frame corner): coma, astigmatism "
                 "and field curvature, which grow with the field, are poorly pinned down and extrapolated beyond")
    if not fix_a:
        n.append("the Airy radius was fitted: a larger diffraction blur looks much like a smaller, defocused one, so "
                 "on a near diffraction-limited system it can come out too small with defocus and spherical made "
                 "up; give the objective's NA (--na) to fix it")
        if a is not None and a < 0.7:
            n.append(f"the fitted Airy radius ({a:.2f} px) is below a pixel: the blur comes out as all aberration, "
                     "which can't be told from a larger diffraction blur without the NA; the coefficients are an "
                     "effective description of the blur, not the lens's own")
    return n


# --------------------------------------------------------------------------------------------------
# model-free shape of each free kernel (second moments of its core)
# --------------------------------------------------------------------------------------------------

def kernel_shape(g, s):
    """Second moments of the free kernel's core (the cells holding 80 % of its energy, brightest first):
    sigma along the major and minor axes (px), the major axis's angle (degrees, image x toward y), and the
    centroid's offset from the brightest cell (px; coma makes a PSF lopsided)."""
    K = g.shape[0]
    yy, xx = np.mgrid[0:K, 0:K]
    v = g.ravel()
    o = np.argsort(-v)
    keep = np.zeros(v.size, bool)
    keep[o[: np.searchsorted(np.cumsum(v[o]) / v.sum(), 0.8) + 1]] = True
    w = np.where(keep.reshape(K, K), g, 0.0)
    w = w / w.sum()
    mx, my = (w * xx).sum(), (w * yy).sum()
    cxx, cyy, cxy = (w * (xx - mx) ** 2).sum(), (w * (yy - my) ** 2).sum(), (w * (xx - mx) * (yy - my)).sum()
    ev, evec = np.linalg.eigh(np.array([[cxx, cxy], [cxy, cyy]]))
    ang = math.degrees(math.atan2(evec[1, 1], evec[0, 1])) % 180
    py, px_ = np.unravel_index(int(np.argmax(g)), g.shape)
    return {"sigma_major_px": round(math.sqrt(max(ev[1], 0)) / s, 3), "sigma_minor_px": round(math.sqrt(max(ev[0], 0)) / s, 3),
            "major_axis_deg": round(ang, 1),
            "centroid_minus_peak_px": [round((mx - px_) / s, 3), round((my - py) / s, 3)]}


# --------------------------------------------------------------------------------------------------
# figure
# --------------------------------------------------------------------------------------------------

def draw_aberrations(raw, ab, title, path, bands=WHITE):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.gridspec import GridSpec
    P = ab["_patches"]
    a, Wc_fit, d, _ = ab["_model"]
    Wc = np.array([ab["coefficients_waves"][t] for t in TERMS]
                  + [ab.get("focus_tilt_waves", {}).get(k, 0.0) for k in ("x", "y")])
    H, W = raw.shape
    ctr = np.array([(W - 1) / 2, (H - 1) / 2])
    rn = math.hypot(W, H) / 2
    n = len(P)
    fig = plt.figure(figsize=(17, 11.5))
    gs = GridSpec(4, max(n, 4) + 4, figure=fig, height_ratios=[1, 1, 1.25, 1.25], hspace=0.45, wspace=0.35)
    # the image with the field points
    axI = fig.add_subplot(gs[0:2, 0:4])
    lo, hi = np.percentile(raw[::4, ::4], (1, 99.5))
    axI.imshow(raw, cmap="gray", vmin=lo, vmax=hi)
    for k, p in enumerate(P):
        X0, Y0, X1, Y1 = p["m"]["patch_px"]
        axI.add_patch(plt.Rectangle((X0, Y0), X1 - X0, Y1 - Y0, fill=False, ec="C1", lw=1.2))
        axI.text(X0, Y0 - 8, str(k + 1), color="C1", fontsize=10, weight="bold")
    axI.plot(*ctr, "+", color="C0", ms=12)
    axI.set_title("field points (patches fitted together)", fontsize=10)
    axI.set_xticks([]); axI.set_yticks([])
    # each patch: the data, the fitted model (the ideal slide through the model PSF there) and the residual
    for k, p in enumerate(P):
        if k >= max(n, 4):
            break
        y_, m_, r_ = ab["_render"](k)
        lo_, hi_ = np.nanpercentile(y_, (1, 99))
        # (the model only where the fit looks: elsewhere is slide it doesn't have, or out of reach)
        for row, (img, lab, kw) in enumerate(((y_, "data", dict(cmap="gray", vmin=lo_, vmax=hi_)),
                                              (m_, "model", dict(cmap="gray", vmin=lo_, vmax=hi_)))):
            ax = fig.add_subplot(gs[row, 4 + k])
            cm = matplotlib.colormaps["gray"].copy()
            cm.set_bad("#d8d0c0")
            kw["cmap"] = cm
            ax.imshow(img, **kw)
            ax.set_xticks([]); ax.set_yticks([])
            if row == 0:
                ax.set_title(f"{k + 1}: h=({p['h'][0]:+.2f},{p['h'][1]:+.2f})\n"
                             f"residual {ab['field_points'][k]['residual_vs_noise']:.2f} x noise", fontsize=8)
            if k == 0:
                ax.set_ylabel(lab, fontsize=9)
    # wavefront maps at the center, the edge and the corner (piston and tilt removed)
    hx = W / 2 / rn
    spots = [("center", (0.0, 0.0)), ("edge", (hx, 0.0)), ("corner", (hx, H / 2 / rn))]
    j = np.linspace(-1, 1, 101)
    X, Y = np.meshgrid(j, j)
    r2 = X * X + Y * Y
    m = r2 <= 1
    vmax = 0.0
    maps = []
    for lab, h in spots:
        w = wavefront(Wc, X, Y, h)
        A = np.stack([np.ones(m.sum()), X[m], Y[m]], 1)
        c, *_ = np.linalg.lstsq(A, w[m], rcond=None)
        w = np.where(m, w - (c[0] + c[1] * X + c[2] * Y), np.nan)
        maps.append((lab, h, w))
        vmax = max(vmax, float(np.nanmax(np.abs(w))))
    for i, (lab, h, w) in enumerate(maps):
        ax = fig.add_subplot(gs[2, i])
        im = ax.imshow(w, cmap="RdBu_r", vmin=-vmax, vmax=vmax, extent=[-1, 1, 1, -1])
        ax.set_title(f"wavefront, {lab}\nRMS {rms_wavefront(Wc, h):.3f} waves", fontsize=9)
        ax.set_xticks([]); ax.set_yticks([])
    fig.colorbar(im, ax=fig.axes[-1], fraction=0.046, label="waves")
    # RMS wavefront (and Strehl) along the field, toward the corner
    ax = fig.add_subplot(gs[2:4, 4:])
    hr = np.linspace(0, 1, 41)
    u = np.array([W / 2, H / 2]) / rn
    for lab, dirn, st in (("toward the corner", u / np.linalg.norm(u), "-"), ("along x", np.array([1.0, 0.0]), "--"),
                          ("along y", np.array([0.0, 1.0]), ":")):
        ax.plot(hr, [rms_wavefront(Wc, dirn * t) for t in hr], st, color="k", label=lab)
    for k, p in enumerate(P):
        hh = float(np.hypot(*p["h"]))
        ax.plot(hh, rms_wavefront(Wc, p["h"]), "o", color="C1")
        ax.annotate(str(k + 1), (hh, rms_wavefront(Wc, p["h"])), textcoords="offset points", xytext=(4, 4),
                    fontsize=8, color="C1")
    ax.axhline(0.0716, color="C2", lw=0.8)
    ax.text(0.01, 0.0716, " Maréchal: Strehl 0.8 (0.072 waves RMS)", color="C2", fontsize=8, va="bottom")
    ax.axvspan(ab["field_covered_h"], 1, color="0.9", zorder=0)
    ax.text(min(0.98, ab["field_covered_h"] + 0.01), ax.get_ylim()[1] * 0.95, "extrapolated (no bars measured here)",
            fontsize=8, color="0.4", va="top")
    ax.set_xlabel("field |h| (0 = center, 1 = frame corner)")
    ax.set_ylabel("RMS wavefront error (waves)")
    ax.set_title("RMS wavefront across the field (piston, tilt removed)", fontsize=10)
    ax.legend(fontsize=8, loc="upper left")
    ax.grid(alpha=0.3)
    # the coefficients
    axT = fig.add_subplot(gs[3, 0:4])
    axT.axis("off")
    lines = [f"Airy radius {ab['airy_radius_px']:.2f} px" + (" (given)" if ab["airy_radius_fixed"] else " (fitted)")
             + f";  wavelengths {', '.join(f'{0.55 * b:.2f}' for b in bands)} µm",
             *([f"extra Gaussian blur (besides the optics) sigma {ab['extra_gaussian_blur_sigma_px']:.2f} px"]
               if ab.get("extra_gaussian_blur_sigma_px") is not None else []),
             "Seidel coefficients (waves at 0.55 µm; even terms up to one common sign):"]
    for t in TERMS:
        lines.append(f"   {t.split('_', 1)[1].replace('_', ' '):17s} {t.split('_')[0]}  "
                     f"{ab['coefficients_waves'][t]:+.3f}")
    if "focus_tilt_waves" in ab:
        ft = ab["focus_tilt_waves"]
        lines.append(f"   focus tilt (defocus per unit field) x {ft['x']:+.3f}, y {ft['y']:+.3f}")
    lines.append(f"Strehl (Maréchal) center {ab['strehl_at_center']:.2f}, corner {ab['strehl_at_corner']:.2f}"
                 + ("  (Maréchal's formula holds below ~0.1 waves RMS)"
                    if max(ab["rms_wavefront_at_center_waves"], ab["rms_wavefront_at_corner_waves"]) > 0.1 else ""))
    for nt in ab.get("notes", []):
        lines.append("• " + nt)
    import textwrap
    axT.text(0, 1, "\n".join(textwrap.fill(l, 75, subsequent_indent="   ") for l in lines), va="top",
             family="monospace", fontsize=8.2)
    fig.suptitle(f"{title}: aberrations from the PSF across the field (Seidel wavefront fit)", fontsize=12)
    fig.savefig(path, dpi=100, bbox_inches="tight")
    plt.close(fig)
