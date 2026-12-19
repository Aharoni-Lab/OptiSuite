#!/usr/bin/env python3
"""
Contrast from one forward model fitted to every bar set's pixels at once, instead of measured bar set by bar
set.

Why. The limit is the finest element whose Michelson contrast reaches the threshold, and the contrast curve
falls only about 5-8 points from one element to the next near the 20 % crossing (benchmark: median 8.2 points
on the realistic set, 5.4 on the microscopy one, where aberrations flatten it). So the threshold lands
anywhere inside that step, and on 40 % of the microscopy images the truth is decided by under one point of
contrast. A measurement good to a point decides those by coin toss. Measuring a bar set on its own pixels
cannot do much better: near the limit a bar set is about 7 x 5 px, and shot noise over ~35 pixels alone puts
a floor of ~0.2 points on its contrast.

What this does instead. Every bar set in the frame is a picture of the *same* three-bar object seen through
the *same* optics, so one model explains all of them:

    pixel value  =  A(x, y) . B(u ; w, LSF)  +  C(x, y)

    B   the three-bar indicator (bars at u = 0..1, 2..3, 4..5 line widths) convolved with the system's line
        spread function across the bars, and averaged over the pixel's own square projected on the bar normal
    w   that bar set's line width in capture px, from the registered pose
    A   the clear-slide signal, a low-order polynomial over the image (vignetting, illumination gradient)
    C   the floor, likewise (dark level and stray light)

This is the same expression the benchmark's generators evaluate for the truth (`make_realistic.bar_contrast`
and `make_microscopy.contrast_fn`: `min(F + G * T, full_scale)` at the three bar centers and two gap centers,
Michelson between them), so fitting it and then evaluating it at those five points estimates the truth's own
functional rather than a proxy for it. Three things follow:

- The fine elements stop being measured on their own ~35 noisy pixels. The LSF is pinned by every bar edge in
  the frame -- most of them on the large, high-contrast sets -- exactly as the slanted-edge method gets the
  MTF past Nyquist from one well-sampled edge. A(x, y) and C(x, y) likewise come from the whole frame, so a
  bar set too faint to measure still has a signal and a floor.
- The Michelson/Fourier mismatch goes away. Below 1.25 px lines the reader reports the fundamental's
  amplitude, which is a different quantity from the truth's five-sample Michelson (off by 4.8 points at the
  90th percentile). Here the five points are evaluated on the fitted curve.
- The answer is continuous and carries an error bar: the curve crosses the threshold at a frequency, not at an
  element, and the fit's covariance says how well that crossing is known.

Where a bar set's pose is uncertain it is left out of the *fit* but still *predicted*: B is defined relative to
that set's own box, so evaluating at u = 0.5, 1.5, ... is self-consistent whatever the pose error, while a
mislocated set would corrupt the shared LSF. That is why the prediction reaches elements the reader cannot
measure at all.

The LSF. A mixture of 1-3 Gaussians (core plus shoulders), chosen by BIC, with its log width free to drift
quadratically over the field -- an aberrated objective's PSF changes across the frame, and field curvature and
defocus grow as the square of field radius. Separately for the horizontal and the vertical lines, so
astigmatism comes out as two different LSFs. The fit is robust (Huber, iteratively reweighted, and bar sets
whose pixels scatter far more than shot noise allows are down-weighted) so dust, hot pixels and a scratch
across one bar set do not drag the curve.

Speed. The model depends on a pixel only through its distance across the bars, so each bar set's pixels are
first collapsed into a profile of about 60-400 bins in u. That is the same least-squares problem on a
fiftieth of the rows, and it takes the fit from minutes to a second or two.

What it cannot represent: contrast reversal. A positive mixture has a positive transfer function, so an
element past the first zero of a badly defocused system is predicted low rather than inverted. Those elements
are far below the threshold anyway.

Use:
    from usaf_model_fit import fit_model
    mf = fit_model(raw, tpl, pf, rows, polarity=pol, threshold=0.2)
    mf.rows          # per element: contrast_H/V, their sigmas, and the blend with the measurement
    mf.limit         # the finest element the model puts at or above the threshold
    mf.crossing      # where the fitted curve crosses it, in lp/mm, with an uncertainty
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import least_squares
from scipy.special import erf, j1

# --------------------------------------------------------------------------------------------------
# tunables
# --------------------------------------------------------------------------------------------------

U_LO, U_HI = -0.75, 5.75    # window across the bars, in line widths (0..5 is the bar set itself)
V_LO, V_HI = 1.20, 3.80     # along the bars: the central half, away from the ends, so the model stays 1D
FIT_MIN_PX = 1.50           # only bar sets with lines at least this wide feed the fit (their pose is sound)
FIT_MAX_PX = 60.0           # ... and at most this wide (a huge set is all background and slow)
PRED_MIN_PX = 0.60          # predict a contrast down to this line width
MIN_PIX_SET = 24            # a set needs this many pixels in the window to join the fit
BINS_PER_LW = 12            # bins across the bars, per line width of capture pixels
BINS_MIN, BINS_MAX = 60, 400
N_SUB = 5                   # sub-pixel grid for the pixel's own aperture (N_SUB^2 offsets)
HUBER = 2.5                 # robust loss knee, in units of the noise scale
IRLS = 3                    # robust reweighting passes
POLY = 6                    # terms in A(x, y) and C(x, y): 1, x, y, x^2, xy, y^2
BIC_GAIN = 6.0              # a further Gaussian must beat the BIC by this to be kept
#: MODEL_FLOOR below: the smallest uncertainty the model may claim, by line width.
BLEND_MIN_PX = 2.5          # above this line width the measurement is good; compare and blend there
SPREAD_CAP = 3.0            # a set whose pixels scatter this much more than its neighbors is down-weighted
EQUAL_SETS = True           # weight every bar set the same, rather than by how many pixels it has
FIELD_BOUND = 0.45          # how far the LSF's log width may drift over the field (e^0.45 = x1.6)
N_GAUSS = (1, 2, 3, 4)      # mixture sizes tried, in order
SIG_MIN_PX = 0.08           # narrowest Gaussian in the mixture
#: Also try a lopsided line spread. Off: it does what it was built to do and buys nothing. Coma is in 57 %
#: of the microscopy set (0.64 waves at the 90th percentile) and a sum of Gaussians about one point cannot
#: represent it, so BIC does take the offsets, and the profile fit improves by about 1 % in rms. The
#: contrast does not follow: over 24 images and 353 bar sets the model's median error went 0.75 -> 0.73
#: points, and every one of the 24 readings was unchanged. The residual on a well-resolved bar set is not
#: the line spread's shape at all -- there the bars are fully resolved and the contrast is A / (A + 2C),
#: set by the signal and floor fields alone. Left in, and off, because it is a tested answer to an obvious
#: question; turning it on costs about 15 % of the fit for no measured gain.
ASYM = False
#: Also try a diffraction line spread -- a circular pupil with defocus and a residual blur -- against the
#: mixture. Off, for the same reason as ASYM and with the same shape of evidence. BIC does prefer it, on
#: both directions of the first image tried and with three parameters against the mixture's five, so the
#: bins really do want a hard cutoff that a sum of Gaussians can never give them. The contrast still does
#: not move: over 24 images and 353 bar sets the model's median error went 0.75 -> 0.76 points, the blend's
#: 0.61 -> 0.59, and all 24 readings were unchanged. Two independent, physically motivated enrichments of
#: the line spread, both accepted by BIC, both worth nothing -- which is the evidence that what is left of
#: the model's error is not in the line spread at all. It costs about 75 % of the read (19 s -> 33 s).
PHYS = False
PHYS_GRID = 2048            # grid the diffraction profile is built on; 2048 is good to 0.003 contrast pts
FC_LO, FC_HI = 0.05, 2.0    # cutoff bounds, cycles per capture px (over 0.5 = the optics outresolve the sensor)
W20_MAX = 3.0               # defocus bound, waves
OFF_MAX_PX = 2.5            # how far a mixture component may sit from the rest, capture px
LOCAL_FRAC = 0.35           # weight bar sets by distance from the limit, over this fraction of the frame
                            # (an aberrated objective's PSF changes across the field, and the elements that
                            # decide the limit are all in one place on the slide; 0 = weight them all alike)

BAR_U = np.array([0.5, 2.5, 4.5])      # the truth's five sample points
GAP_U = np.array([1.5, 3.5])


# --------------------------------------------------------------------------------------------------
# geometry and the blurred three-bar pattern
# --------------------------------------------------------------------------------------------------

def _apply(M: np.ndarray, pts) -> np.ndarray:
    pts = np.asarray(pts, float)
    return pts @ M[:2, :2].T + M[:2, 2]


def bar_normal(M: np.ndarray, tag: str) -> np.ndarray:
    """Unit vector in capture px along which this kind of bar set modulates."""
    e = np.array([0.0, 1.0]) if tag == "H" else np.array([1.0, 0.0])     # template px, across the bars
    d = M[:2, :2] @ e
    n = float(np.linalg.norm(d))
    return d / n if n > 0 else np.array([0.0, 1.0])


def line_width_px(M: np.ndarray, bs) -> float:
    e = np.array([0.0, 1.0]) if bs.tag == "H" else np.array([1.0, 0.0])
    return float(bs.w_t * np.linalg.norm(M[:2, :2] @ e))


def pixel_proj(M: np.ndarray, tag: str, n: int = N_SUB) -> np.ndarray:
    """Where inside one capture pixel we sample, projected on the bar normal, in capture px.

    The camera averages over the pixel's square and the truth does the same (an OS x OS grid projected on the
    normal), so the model has to, or it reads the finest bars a point or two high. Kept in px, not line
    widths, so the same pixel can be applied at any line width (that is what draws a continuous curve)."""
    nrm = bar_normal(M, tag)
    g = (np.arange(n) + 0.5) / n - 0.5
    ox, oy = np.meshgrid(g, g)
    return (ox * nrm[0] + oy * nrm[1]).ravel()


def three_bars(u, w_px: float, sigmas, fracs, offs, mus=None) -> np.ndarray:
    """The three-bar indicator blurred by a Gaussian mixture and averaged over the pixel.

    u is in line widths; w_px is the line width in capture px, so a Gaussian of sd sigma px covers
    sigma / w_px line widths. Bars occupy u in [0, 1], [2, 3], [4, 5]. mus displaces the mixture's
    components from each other, in capture px: a sum of Gaussians about one point is always symmetric,
    and a real line spread is not -- coma gives it a tail on one side."""
    t = np.asarray(u, float)[:, None] + np.asarray(offs, float)[None, :]     # (n, offsets)
    out = np.zeros(t.shape, float)
    sigmas, fracs = np.atleast_1d(sigmas), np.atleast_1d(fracs)
    mus = np.zeros(len(sigmas)) if mus is None else np.atleast_1d(mus)
    for sg, fr, mu in zip(sigmas, fracs, mus):
        if fr <= 0.0:
            continue
        q = math.sqrt(2.0) * max(sg / max(w_px, 1e-6), 1e-4)
        tt = t - mu / max(w_px, 1e-6)
        acc = np.zeros(t.shape, float)
        for k in (0.0, 2.0, 4.0):
            acc += erf((tt - k) / q) - erf((tt - k - 1.0) / q)
        out += fr * 0.5 * acc
    return out.mean(1)


def mtf_phys(f_cyc_px, fc: float, w20: float = 0.0, sig_px: float = 0.0) -> np.ndarray:
    """Modulation transfer of a circular pupil with defocus, times a residual Gaussian.

    The mixture above has no cutoff: it passes a little of every frequency for ever. A real objective
    passes nothing at all above 2NA/lambda, and that difference bites exactly at the resolution limit,
    which is the only place a reading is decided.

    fc: the cutoff in cycles per capture px. w20: defocus in waves, by Hopkins' approximation.
    sig_px: what the pupil model does not cover -- scatter, sensor crosstalk, residual aberration.
    """
    f = np.abs(np.asarray(f_cyc_px, float))
    v = np.clip(f / max(fc, 1e-6), 0.0, 1.0)
    out = (2.0 / math.pi) * (np.arccos(v) - v * np.sqrt(np.maximum(1.0 - v * v, 0.0)))
    if w20:
        a = 4.0 * math.pi * w20 * v * (1.0 - v)
        safe = np.where(np.abs(a) < 1e-9, 1.0, a)
        out = out * np.where(np.abs(a) < 1e-9, 1.0, np.abs(2.0 * j1(safe) / safe))
    if sig_px:
        out = out * np.exp(-2.0 * (math.pi * f * sig_px) ** 2)
    return np.where(f <= fc, out, 0.0)


def three_bars_phys(u, w_px: float, fc: float, w20: float, sig_px: float, offs) -> np.ndarray:
    """three_bars, but for a line spread given as an MTF rather than a sum of Gaussians.

    Outside the Gaussian family there is no erf to do the convolution in closed form, so the spread is
    built from its MTF by one inverse transform and convolved with the bars on a grid, as the benchmark's
    own generator does. Against the closed form on a Gaussian this agrees to 0.003 contrast points."""
    u = np.atleast_1d(np.asarray(u, float))
    offs = np.atleast_1d(np.asarray(offs, float))
    n = PHYS_GRID
    reach = 8.0 / max(w_px, 1e-6) + 1.0
    t0 = float(u.min() + offs.min()) - reach - 1.0
    t1 = float(u.max() + offs.max()) + reach + 1.0
    dt = (t1 - t0) / n
    t = t0 + dt * np.arange(n)
    box = np.zeros(n)
    for c in BAR_U:
        # how much of each cell the bar covers, not whether its center is inside: a hard indicator puts
        # the edge up to half a cell out, and that error survives the blur
        box += np.clip(np.minimum(t + dt / 2, c + 0.5) - np.maximum(t - dt / 2, c - 0.5), 0.0, None) / dt
    f = np.fft.rfftfreq(n, d=dt)
    lsf = np.fft.irfft(mtf_phys(f / max(w_px, 1e-6), fc, w20, sig_px), n=n)
    tot = lsf.sum()
    if tot > 0:
        lsf = lsf / tot
    prof = np.fft.irfft(np.fft.rfft(box) * np.fft.rfft(lsf), n=n)
    out = np.empty((len(u), len(offs)))
    for j, o in enumerate(offs):
        out[:, j] = np.interp(u + o, t, prof)
    return out.mean(1)


# --------------------------------------------------------------------------------------------------
# pixels of one bar set, collapsed to a profile
# --------------------------------------------------------------------------------------------------

@dataclass
class SetPix:
    key: str
    elem: str
    tag: str
    w_px: float
    xy: np.ndarray          # center in capture px
    proj: np.ndarray        # pixel aperture offsets along the bar normal, capture px
    u: np.ndarray           # raw pixels: across the bars, line widths
    y: np.ndarray           # raw pixel values
    bu: np.ndarray          # binned profile: bin center in line widths
    by: np.ndarray          # ... mean value
    bn: np.ndarray          # ... pixels in the bin
    bs: np.ndarray          # ... spread within the bin
    P: np.ndarray           # polynomial row for A, C at the set center
    in_fit: bool = False
    weight: float = 1.0

    @property
    def offs(self) -> np.ndarray:
        """The same pixel aperture, in line widths of this bar set."""
        return self.proj / max(self.w_px, 1e-6)


def set_window(img: np.ndarray, M: np.ndarray, bs, shape, sat=None) -> SetPix | None:
    """The capture's own pixels over a bar set, no interpolation: u across the bars in line widths, the
    central half along them, then collapsed to a profile in u. Saturated pixels are dropped -- the model is
    linear in the signal and a clipped pixel is not."""
    H, W = img.shape
    w_t = bs.w_t
    lo = np.array([bs.box[0], bs.box[1]], float)
    if bs.tag == "H":
        rect = [lo[0] + V_LO * w_t, lo[1] + U_LO * w_t, lo[0] + V_HI * w_t, lo[1] + U_HI * w_t]
    else:
        rect = [lo[0] + U_LO * w_t, lo[1] + V_LO * w_t, lo[0] + U_HI * w_t, lo[1] + V_HI * w_t]
    corners = _apply(M, [(rect[0], rect[1]), (rect[2], rect[1]), (rect[2], rect[3]), (rect[0], rect[3])])
    x0, y0 = np.maximum(np.floor(corners.min(0)).astype(int), 0)
    x1, y1 = np.minimum(np.ceil(corners.max(0)).astype(int) + 1, [W, H])
    if x1 <= x0 or y1 <= y0:
        return None
    yy, xx = np.mgrid[y0:y1, x0:x1]
    pix = np.stack([xx.ravel(), yy.ravel()], 1).astype(float)
    tp = _apply(np.linalg.inv(M), pix)
    u = ((tp[:, 1] - lo[1]) if bs.tag == "H" else (tp[:, 0] - lo[0])) / w_t
    v = ((tp[:, 0] - lo[0]) if bs.tag == "H" else (tp[:, 1] - lo[1])) / w_t
    keep = (u >= U_LO) & (u <= U_HI) & (v >= V_LO) & (v <= V_HI)
    vals = img[y0:y1, x0:x1].ravel().astype(float)
    if sat is not None:
        keep &= vals < sat
    u, vals = u[keep], vals[keep]
    w_px = line_width_px(M, bs)
    if len(vals) < MIN_PIX_SET:
        # Too small to say anything about the optics, but its contrast is still predictable: the model needs
        # only this set's geometry (where its bars are, how wide, how big a pixel is across them).
        return SetPix(key=bs.key, elem=bs.elem, tag=bs.tag, w_px=w_px,
                      xy=_apply(M, [((bs.box[0] + bs.box[2]) / 2, (bs.box[1] + bs.box[3]) / 2)])[0],
                      proj=pixel_proj(M, bs.tag), u=u, y=vals,
                      bu=np.zeros(0), by=np.zeros(0), bn=np.zeros(0), bs=np.zeros(0),
                      P=_poly(_apply(M, [((bs.box[0] + bs.box[2]) / 2,
                                          (bs.box[1] + bs.box[3]) / 2)]), shape)[0])

    # collapse to a profile: the model depends on a pixel only through u
    nb = int(min(max(round(BINS_PER_LW * max(w_px, 1.0)), BINS_MIN), BINS_MAX))
    edges = np.linspace(U_LO, U_HI, nb + 1)
    idx = np.clip(np.searchsorted(edges, u, "right") - 1, 0, nb - 1)
    cnt = np.bincount(idx, minlength=nb).astype(float)
    s1 = np.bincount(idx, weights=vals, minlength=nb)
    s2 = np.bincount(idx, weights=vals * vals, minlength=nb)
    ok = cnt > 0
    mean = np.zeros(nb)
    mean[ok] = s1[ok] / cnt[ok]
    var = np.zeros(nb)
    var[ok] = np.maximum(s2[ok] / cnt[ok] - mean[ok] ** 2, 0.0)
    ctr = 0.5 * (edges[:-1] + edges[1:])
    xy = _apply(M, [((bs.box[0] + bs.box[2]) / 2, (bs.box[1] + bs.box[3]) / 2)])[0]
    return SetPix(key=bs.key, elem=bs.elem, tag=bs.tag, w_px=w_px, xy=xy,
                  proj=pixel_proj(M, bs.tag), u=u, y=vals,
                  bu=ctr[ok], by=mean[ok], bn=cnt[ok], bs=np.sqrt(var[ok]),
                  P=_poly(xy.reshape(1, 2), shape)[0])


# --------------------------------------------------------------------------------------------------
# the fit
# --------------------------------------------------------------------------------------------------

def _poly(px: np.ndarray, shape) -> np.ndarray:
    """1, x, y, x^2, xy, y^2 on coordinates normalized to about [-1, 1] over the image."""
    H, W = shape
    x = (px[:, 0] - W / 2) / (W / 2)
    y = (px[:, 1] - H / 2) / (H / 2)
    return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y][:POLY], 1)


def _field_scale(fieldp, xy, shape) -> float:
    """How the LSF's width drifts over the field: exp of a quadratic in position, 1 at the image center."""
    if fieldp is None or len(fieldp) == 0:
        return 1.0
    H, W = shape
    x = (xy[0] - W / 2) / (W / 2)
    y = (xy[1] - H / 2) / (H / 2)
    return float(np.exp(fieldp[0] * x + fieldp[1] * y + fieldp[2] * (x * x + y * y)))


def _unpack(theta, n_gauss, n_off=0):
    """sigmas (px), mixture fractions, the pattern's residual shift (line widths), the field drift, and
    the components' offsets from each other (px). The offsets sit last in theta, and are recentered to
    weighted mean zero so they say nothing about where the pattern is -- that stays `shift`'s job."""
    sig = np.exp(theta[:n_gauss])
    if n_gauss > 1:
        w = np.concatenate([[0.0], theta[n_gauss:2 * n_gauss - 1]])
        fr = np.exp(w - w.max())
        fr = fr / fr.sum()
        k = 2 * n_gauss - 1
    else:
        fr = np.array([1.0])
        k = n_gauss
    shift = float(theta[k])
    end = len(theta) - n_off
    fieldp = theta[k + 1:min(k + 4, end)] if end > k + 1 else np.array([])
    if n_off:
        mus = np.concatenate([[0.0], np.asarray(theta[end:], float)])
        mus = mus - float(np.dot(fr, mus))
    else:
        mus = np.zeros(n_gauss)
    return sig, fr, shift, fieldp, mus


def _unpack_phys(theta):
    """A diffraction line spread: cutoff (cycles/px), defocus (waves), residual blur (px), shift, field."""
    fc = float(np.exp(theta[0]))
    w20 = float(theta[1])
    sig = float(np.exp(theta[2]))
    shift = float(theta[3])
    fieldp = theta[4:7] if len(theta) > 4 else np.array([])
    return fc, w20, sig, shift, fieldp


def _bars_of(s, theta, kind, n_gauss, n_off, shape):
    """One set's blurred three-bar profile at its own bins, whichever line spread is being fitted."""
    if kind == "phys":
        fc, w20, sig, shift, fieldp = _unpack_phys(theta)
        sc = _field_scale(fieldp, s.xy, shape)
        # the field widens or narrows the whole spread: a wider spread is a lower cutoff
        return three_bars_phys(s.bu - shift, s.w_px, fc / sc, w20, sig * sc, s.offs)
    sig, fr, shift, fieldp, mus = _unpack(theta, n_gauss, n_off)
    sc = _field_scale(fieldp, s.xy, shape)
    return three_bars(s.bu - shift, s.w_px, sig * sc, fr, s.offs, mus * sc)


def _design(sets, theta, n_gauss, shape, n_off=0, kind="mix"):
    """Model columns for every bin of every set in the fit, given the nonlinear parameters."""
    bs, ps = [], []
    for s in sets:
        bs.append(_bars_of(s, theta, kind, n_gauss, n_off, shape))
        ps.append(np.repeat(s.P[None, :], len(s.bu), 0))
    b = np.concatenate(bs)
    P = np.vstack(ps)
    return np.hstack([P * b[:, None], P])


@dataclass
class DirFit:
    """One direction's fitted model."""
    tag: str
    n_gauss: int
    sigmas: np.ndarray          # px, at the image center
    fracs: np.ndarray
    field: np.ndarray           # log-width drift over the field (cx, cy, cr), or empty
    shift: float                # residual placement of the pattern, line widths
    beta: np.ndarray            # A then C polynomial coefficients
    cov: np.ndarray             # covariance of [theta, beta]
    theta: np.ndarray
    resid_rms: float
    n_bins: int
    n_sets: int
    shape: tuple
    bic: float = 0.0
    model_rms: float = 0.0      # how far the prediction sits from a good measurement, contrast
    n_off: int = 0              # free offsets between mixture components (0 = a symmetric line spread)
    kind: str = "mix"           # "mix": a sum of Gaussians; "phys": a diffraction pupil with defocus

    def profile(self, u, w_px, xy, offs, theta=None, beta=None, sat=None):
        """The model's pixel value across one bar set, at u in line widths."""
        theta = self.theta if theta is None else theta
        beta = self.beta if beta is None else beta
        if self.kind == "phys":
            fc, w20, sg, shift, fieldp = _unpack_phys(theta)
            sc = _field_scale(fieldp, xy, self.shape)
            b = three_bars_phys(np.atleast_1d(u) - shift, w_px, fc / sc, w20, sg * sc, offs)
        else:
            sig, fr, shift, fieldp, mus = _unpack(theta, self.n_gauss, self.n_off)
            sc = _field_scale(fieldp, xy, self.shape)
            b = three_bars(np.atleast_1d(u) - shift, w_px, sig * sc, fr, offs, mus * sc)
        P = _poly(np.asarray(xy, float).reshape(1, 2), self.shape)
        out = float(P[0] @ beta[:POLY]) * b + float(P[0] @ beta[POLY:])
        return np.minimum(out, sat) if sat is not None else out

    def levels(self, w_px, xy, offs, theta=None, beta=None, sat=None):
        """(bar level, gap level): the model at the truth's three bar and two gap centers."""
        lb = self.profile(BAR_U, w_px, xy, offs, theta, beta, sat)
        lg = self.profile(GAP_U, w_px, xy, offs, theta, beta, sat)
        return float(np.mean(lb)), float(np.mean(lg))

    def contrast(self, w_px, xy, offs, theta=None, beta=None, polarity=1, sat=None) -> float:
        """Michelson contrast of the fitted model at the truth's five points.

        Nothing is returned where the fitted signal and floor leave the two levels summing to about nothing:
        there the ratio is a nonsense of the fit, not a contrast, and a bar set in a corner the fit never saw
        can land there. A Michelson contrast cannot exceed 1 either."""
        b, g = self.levels(w_px, xy, offs, theta, beta, sat)
        if not (np.isfinite(b) and np.isfinite(g)) or b + g <= 0:
            return float("nan")
        c = polarity * (b - g) / (b + g)
        return float(c) if abs(c) <= 1.0 else float("nan")

    def curve(self, w_list, xy, proj, polarity=1, sat=None) -> np.ndarray:
        """The fitted contrast against line width at one place in the field: the continuous curve the
        elements are samples of. proj is the pixel's aperture in capture px, so it rescales with the bars."""
        return np.array([self.contrast(w, xy, np.asarray(proj) / max(w, 1e-6), polarity=polarity, sat=sat)
                         for w in np.atleast_1d(w_list)])

    def mtf(self, f_cyc_px, xy=None) -> np.ndarray:
        """The fitted LSF's modulation transfer at a frequency in cycles per pixel (the mixture's own
        transform, without the pixel's aperture)."""
        if self.kind == "phys":
            fc, w20, sg, _, fieldp = _unpack_phys(self.theta)
            sc = 1.0 if xy is None else _field_scale(fieldp, xy, self.shape)
            return mtf_phys(np.atleast_1d(np.asarray(f_cyc_px, float)), fc / sc, w20, sg * sc)
        sig, fr, _, fieldp, mus = _unpack(self.theta, self.n_gauss, self.n_off)
        sc = 1.0 if xy is None else _field_scale(fieldp, xy, self.shape)
        f = np.atleast_1d(np.asarray(f_cyc_px, float))
        # a lopsided line spread has a complex transform; its modulation transfer is the magnitude
        z = sum(fj * np.exp(-2 * (math.pi * f * sj * sc) ** 2) * np.exp(-2j * math.pi * f * mj * sc)
                for sj, fj, mj in zip(sig, fr, mus))
        return np.abs(z)

    def lsf(self, x_px, xy=None) -> np.ndarray:
        """The fitted line spread function, over distance in capture px."""
        if self.kind == "phys":
            # no closed form: take it back from the MTF, which is where this family is defined
            x = np.atleast_1d(np.asarray(x_px, float))
            n, span = 4096, max(4.0 * float(np.max(np.abs(x))), 16.0)
            g = (np.arange(n) - n // 2) * (2 * span / n)
            lsf = np.fft.fftshift(np.fft.irfft(self.mtf(np.fft.rfftfreq(n, d=2 * span / n), xy), n=n))
            return np.interp(x, g, lsf / max(lsf.sum() * (2 * span / n), 1e-12))
        sig, fr, _, fieldp, mus = _unpack(self.theta, self.n_gauss, self.n_off)
        sc = 1.0 if xy is None else _field_scale(fieldp, xy, self.shape)
        x = np.atleast_1d(np.asarray(x_px, float))
        return sum(fj / (math.sqrt(2 * math.pi) * sj * sc)
                   * np.exp(-0.5 * ((x - mj * sc) / (sj * sc)) ** 2)
                   for sj, fj, mj in zip(sig, fr, mus))

    def contrast_sigma(self, w_px, xy, offs, polarity=1, sat=None) -> float:
        """Uncertainty of that contrast, from the fit's covariance by the delta method."""
        if self.cov is None:
            return float("nan")
        nt = len(self.theta)
        p0 = np.concatenate([self.theta, self.beta])
        c0 = self.contrast(w_px, xy, offs, polarity=polarity, sat=sat)
        if not np.isfinite(c0):
            return float("nan")
        g = np.zeros(len(p0))
        for i in range(len(p0)):
            h = 1e-4 * max(abs(p0[i]), 1e-3)
            p = p0.copy()
            p[i] += h
            ci = self.contrast(w_px, xy, offs, theta=p[:nt], beta=p[nt:], polarity=polarity, sat=sat)
            if np.isfinite(ci):
                g[i] = (ci - c0) / h
        var = float(g @ self.cov @ g)
        return math.sqrt(max(var, 0.0)) if np.isfinite(var) else float("nan")


def _fit_core(fs, y, n, shape, theta0, lo, hi, w0, n_gauss, n_off, kind, irls, verbose):
    """The part of the fit both line-spread families share: robust nonlinear least squares with the
    signal and floor fields solved inside each step, then the covariance and BIC at the optimum."""
    wt = w0.copy()
    beta = np.zeros(2 * POLY)
    for _ in range(max(irls, 1)):
        def resid(theta):
            nonlocal beta
            X = _design(fs, theta, n_gauss, shape, n_off, kind)
            sw = np.sqrt(wt)
            beta, *_ = np.linalg.lstsq(X * sw[:, None], y * sw, rcond=None)
            return (X @ beta - y) * sw

        try:
            sol = least_squares(resid, theta0, bounds=(lo, hi), method="trf", x_scale="jac",
                                xtol=1e-9, ftol=1e-9, max_nfev=60 * len(theta0))
        except Exception:
            return None
        theta0 = sol.x
        r = sol.fun
        s = 1.4826 * float(np.median(np.abs(r - np.median(r)))) or (float(np.std(r)) or 1.0)
        wt = w0 * np.minimum(1.0, HUBER * s / np.maximum(np.abs(r), 1e-12))

    X = _design(fs, theta0, n_gauss, shape, n_off, kind)
    sw = np.sqrt(wt)
    beta, *_ = np.linalg.lstsq(X * sw[:, None], y * sw, rcond=None)
    r = X @ beta - y
    npar = len(theta0) + X.shape[1]
    dof = max(n - npar, 1)
    s2 = float((wt * r * r).sum() / wt.sum()) * n / dof
    rms = float(np.sqrt(np.mean(r * r)))

    # full Jacobian at the optimum: linear in beta (that is X), finite differences in theta
    J = np.empty((n, npar))
    base = X @ beta
    for i in range(len(theta0)):
        h = 1e-5 * max(abs(theta0[i]), 1e-2)
        tp = theta0.copy()
        tp[i] += h
        J[:, i] = ((_design(fs, tp, n_gauss, shape, n_off, kind) @ beta) - base) / h
    J[:, len(theta0):] = X
    try:
        cov = s2 * np.linalg.pinv((J * sw[:, None]).T @ (J * sw[:, None])) * (n / wt.sum())
    except Exception:
        cov = None

    bic = n * math.log(max(float(np.mean(r * r)), 1e-30)) + npar * math.log(n)
    if kind == "phys":
        fcv, w20v, sgv, shift, fieldp = _unpack_phys(theta0)
        sig, fr = np.array([sgv]), np.array([1.0])
        if verbose:
            print(f"    diffraction: cutoff={fcv:.3f} cyc/px defocus={w20v:.2f} waves "
                  f"blur={sgv:.3f} px shift={shift:+.3f} rms={rms:.4g} bic={bic:.1f}")
    else:
        sig, fr, shift, fieldp, mus = _unpack(theta0, n_gauss, n_off)
        if verbose:
            print(f"    {n_gauss} gauss{' lopsided' if n_off else ''}: sigma={np.round(sig, 3)} "
                  f"frac={np.round(fr, 3)}" + (f" offset={np.round(mus, 3)}" if n_off else "")
                  + f" shift={shift:+.3f} rms={rms:.4g} bic={bic:.1f}")
    return DirFit(tag=fs[0].tag, n_gauss=n_gauss, sigmas=sig, fracs=fr, field=fieldp, shift=shift,
                  beta=beta, cov=cov, theta=theta0, resid_rms=rms, n_bins=n, n_sets=len(fs),
                  shape=shape, bic=bic, n_off=n_off, kind=kind)

def _fit_direction(sets, shape, n_gauss, sig0, use_field=True, verbose=False, at=None, irls=IRLS,
                   theta_init=None, n_off=0, kind="mix") -> DirFit | None:
    """Fit one direction's LSF mixture, placement and signal/floor fields to all its sets' profiles."""
    fs = [s for s in sets if s.in_fit]
    if len(fs) < 2:
        return None
    y = np.concatenate([s.by for s in fs])
    n = len(y)
    if n < 40:
        return None
    # Bar sets whose pixels scatter far more than their neighbors (dust, a scratch, a bad pose) start
    # down-weighted.
    spread = np.array([float(np.median(s.bs)) / max(float(np.median(s.by)), 1e-9) for s in fs])
    med = float(np.median(spread)) or 1.0
    setw = np.array([min(1.0, (SPREAD_CAP * med / sp) ** 2) if sp > SPREAD_CAP * med else 1.0
                     for sp in spread])
    for s, w in zip(fs, setw):
        s.weight = float(w)
    if at is not None and LOCAL_FRAC > 0:
        # ... and sets far from the elements that decide the limit count for less: the optics there are not
        # the optics at the limit.
        L = LOCAL_FRAC * math.hypot(*shape)
        d = np.array([float(np.hypot(*(s.xy - np.asarray(at, float)))) for s in fs])
        setw = setw * np.exp(-0.5 * (d / L) ** 2)
        for s, w in zip(fs, setw):
            s.weight = float(w)
    if EQUAL_SETS:
        # Each bar set is one look at the optics at its own frequency, and what the prediction needs is a
        # curve that fits at every frequency. Weighting by pixels instead lets the few huge sets -- which
        # say nothing about the fine end -- set the LSF, and the fitted curve then runs high at middling
        # frequencies and dies too early at the fine ones.
        w0 = np.concatenate([np.full(len(s.by), w / max(len(s.by), 1)) for s, w in zip(fs, setw)])
    else:
        w0 = np.concatenate([s.bn / np.maximum(s.by, 1.0) * w for s, w in zip(fs, setw)])
    w0 = w0 / w0.mean()

    # start spread over frequency: a narrow core for the finest bars, wider shoulders for the rest
    fb = FIELD_BOUND
    if kind == "phys":
        # a Gaussian of sd sigma has about the same reach as a pupil cutting off near 0.4 / sigma
        fc0 = min(max(0.40 / max(sig0, 0.15), FC_LO * 2), FC_HI * 0.6)
        theta0 = [math.log(fc0), 0.0, math.log(max(sig0 * 0.3, SIG_MIN_PX * 1.5)), 0.0]
        lo = [math.log(FC_LO), 0.0, math.log(SIG_MIN_PX), -0.35]
        hi = [math.log(FC_HI), W20_MAX, math.log(50.0), 0.35]
        if use_field:
            theta0 += [0.0, 0.0, 0.0]
            lo += [-fb] * 3
            hi += [fb] * 3
        theta0 = np.array(theta0, float)
        if theta_init is not None and len(theta_init) == len(theta0):
            theta0 = np.array(theta_init, float)
        return _fit_core(fs, y, n, shape, theta0, np.array(lo), np.array(hi), w0, n_gauss, n_off, kind,
                         irls, verbose)
    start = [sig0 * q for q in (1.0, 0.35, 3.0, 9.0)][:n_gauss]
    theta0 = [math.log(max(s, SIG_MIN_PX * 1.5)) for s in start]
    if n_gauss > 1:
        theta0 += [-1.0] * (n_gauss - 1)
    theta0 += [0.0]
    if use_field:
        theta0 += [0.0, 0.0, 0.0]
    theta0 += [0.0] * n_off
    theta0 = np.array(theta0, float)
    if theta_init is not None and len(theta_init) == len(theta0):
        theta0 = np.array(theta_init, float)
    elif theta_init is not None and len(theta_init) == len(theta0) - n_off:
        theta0 = np.concatenate([np.asarray(theta_init, float), np.zeros(n_off)])   # warm start, symmetric
    lo = ([math.log(SIG_MIN_PX)] * n_gauss + [-8.0] * (n_gauss - 1) + [-0.35]
          + ([-fb] * 3 if use_field else []) + [-OFF_MAX_PX] * n_off)
    hi = ([math.log(300.0)] * n_gauss + [4.0] * (n_gauss - 1) + [0.35]
          + ([fb] * 3 if use_field else []) + [OFF_MAX_PX] * n_off)

    return _fit_core(fs, y, n, shape, theta0, np.array(lo), np.array(hi), w0,
                     n_gauss, n_off, kind, irls, verbose)



# --------------------------------------------------------------------------------------------------
# putting it together
# --------------------------------------------------------------------------------------------------

@dataclass
class ModelFit:
    fits: dict                      # tag -> DirFit or None
    rows: list                      # one per element in view
    limit: dict | None              # the model's limit element
    limit_blend: dict | None        # limit from the model and the measurement combined
    crossing: dict | None           # continuous threshold crossing
    notes: list = field(default_factory=list)
    sets: dict = field(default_factory=dict)
    seconds: float = 0.0


def _pick_n(sets, shape, sig0, use_field, verbose, at=None) -> DirFit | None:
    """1 to 4 Gaussians, then symmetric against lopsided -- keep the richer LSF only when BIC prefers it.

    Choosing is done with one robust pass, which is enough to rank the mixtures; only the winner is then
    refitted in full, warm-started from the pass that chose it. That is most of the fit's speed.

    The lopsided fit is tried once, for the winning mixture size only, warm-started from the symmetric
    solution it has to beat. Coma is in better than half of real optics and a sum of Gaussians about one
    point cannot represent it at all, but the offsets are n-1 more parameters on a model that is already
    being asked a lot of a few hundred bins, so BIC decides."""
    best = None
    for n in N_GAUSS:
        f = _fit_direction(sets, shape, n, sig0, use_field, verbose, at=at, irls=1)
        if f is None:
            break
        if best is None or f.bic < best.bic - BIC_GAIN:
            best = f
        else:
            break
    if best is None:
        return None
    full = _fit_direction(sets, shape, best.n_gauss, sig0, use_field, verbose, at=at, irls=IRLS,
                          theta_init=best.theta)
    full = full or best
    if PHYS:
        # A diffraction pupil against the mixture, on the same bins. Three parameters against the
        # mixture's up to seven, and the one thing the mixture cannot do at all: stop dead at a cutoff.
        ph = _fit_direction(sets, shape, 1, sig0, use_field, verbose, at=at, irls=IRLS, kind="phys")
        if ph is not None and ph.bic < full.bic - BIC_GAIN:
            full = ph
    if ASYM and full.kind == "mix" and full.n_gauss > 1:
        lop = _fit_direction(sets, shape, full.n_gauss, sig0, use_field, verbose, at=at, irls=IRLS,
                             theta_init=full.theta, n_off=full.n_gauss - 1)
        if lop is not None and lop.bic < full.bic - BIC_GAIN:
            return lop
    return full


def fit_model(raw: np.ndarray, tpl, pf, rows, polarity=1, threshold=0.2, sat_level=None,
              use_field=True, verbose=False) -> ModelFit:
    """Fit the forward model to the capture and predict every element's contrast.

    raw       the capture as the reader loaded it
    tpl, pf   the template and the reader's parts fit (poses per bar set)
    rows      the reader's element rows, for its measured contrasts and which sets it trusts
    polarity  +1 bright bars, -1 dark
    """
    import time
    t0 = time.time()
    notes = []
    shape = raw.shape
    by_elem = {f"G{r['group']}E{r['element']}": r for r in rows}
    goff = getattr(pf, "goff", 0)

    sets = {"H": [], "V": []}
    for bs in tpl.sets:
        sf = pf.fits.get(bs.key)
        if sf is None or sf.how == "outside":
            continue
        name = f"G{bs.group + goff}E{bs.element}"
        r = by_elem.get(name)
        if r is None or not r.get(f"in_image_{bs.tag}"):
            continue
        sp = set_window(raw, sf.M, bs, shape, sat=sat_level)
        if sp is None:
            continue
        sp.elem = name
        sp.in_fit = bool(len(sp.bu) > 0 and sf.how == "matched" and FIT_MIN_PX <= sp.w_px <= FIT_MAX_PX
                         and not r.get("obscured") and r.get("located", True))
        sets[bs.tag].append(sp)

    # a starting blur: where the measurement crosses the threshold, a three-bar pattern has sigma about
    # half a line width
    cross = [r["line_width_px"] for r in rows
             if r.get("in_image") and r.get("contrast_H") is not None
             and np.isfinite(r.get("contrast_H") or np.nan) and r["contrast_H"] >= threshold]
    sig0 = float(min(max(0.5 * (min(cross) if cross else 2.0), 0.3), 30.0))

    # where on the slide the limit is, as the reader read it: the optics there are what decides
    near = [r for r in rows if r.get("in_image") and r.get("passes")]
    at_name = f"G{near[-1]['group']}E{near[-1]['element']}" if near else None
    at = None
    for tag in "HV":
        s0 = next((s for s in sets[tag] if s.elem == at_name), None)
        if s0 is not None:
            at = s0.xy
            break

    fits = {}
    for tag in "HV":
        nf = sum(s.in_fit for s in sets[tag])
        if verbose:
            print(f"  {tag}: {nf} sets in the fit, {sum(len(s.bu) for s in sets[tag] if s.in_fit)} bins")
        f = _pick_n(sets[tag], shape, sig0, use_field, verbose, at=at)
        if f is None:
            notes.append(f"forward model: too few usable bar sets across the {tag} lines")
        fits[tag] = f

    # --- predict every element
    out = []
    for (g, e, f_lp, lw_um, w_t) in tpl.elements:
        name = f"G{g + goff}E{e}"
        r = by_elem.get(name)
        if r is None:
            continue
        row = {"group": g + goff, "element": e, "lp_per_mm": r["lp_per_mm"],
               "line_width_px": r["line_width_px"], "in_image": r.get("in_image", False),
               "located": r.get("located", True), "obscured": r.get("obscured", False),
               "above_nyquist": r.get("above_nyquist", False)}
        for tag in "HV":
            f = fits[tag]
            sp = next((s for s in sets[tag] if s.elem == name), None)
            c = sg = float("nan")
            if f is not None and sp is not None and sp.w_px >= PRED_MIN_PX:
                c = f.contrast(sp.w_px, sp.xy, sp.offs, polarity=polarity, sat=sat_level)
                sg = f.contrast_sigma(sp.w_px, sp.xy, sp.offs, polarity=polarity, sat=sat_level)
            row[f"model_contrast_{tag}"] = None if not np.isfinite(c) else round(float(c), 4)
            row[f"model_sigma_{tag}"] = None if not np.isfinite(sg) else round(float(sg), 4)
            row[f"measured_contrast_{tag}"] = r.get(f"contrast_{tag}")
        out.append(row)

    # --- how far the model sits from the measurement where the measurement is good: that gap is the
    #     model's own error, and it goes into the uncertainty of every prediction
    for tag in "HV":
        f = fits[tag]
        d = [row[f"model_contrast_{tag}"] - row[f"measured_contrast_{tag}"] for row in out
             if row["in_image"] and row["line_width_px"] >= BLEND_MIN_PX
             and row.get(f"model_contrast_{tag}") is not None
             and row.get(f"measured_contrast_{tag}") is not None
             and np.isfinite(row[f"measured_contrast_{tag}"] or np.nan)]
        mis = float(np.sqrt(np.mean(np.square(d)))) if len(d) >= 3 else 0.012
        if f is not None:
            f.model_rms = mis
        for row in out:
            s = row.get(f"model_sigma_{tag}")
            if s is not None:
                row[f"model_sigma_{tag}"] = round(
                    float(math.hypot(max(s, _model_floor(row["line_width_px"])), mis)), 4)
        if len(d) >= 3:
            notes.append(f"forward model vs measurement across the {tag} lines, on lines over "
                         f"{BLEND_MIN_PX} px: rms {100 * mis:.2f} points over {len(d)} elements")

    # --- the blend: model and measurement by inverse variance
    for row in out:
        for tag in "HV":
            m, sm = row.get(f"model_contrast_{tag}"), row.get(f"model_sigma_{tag}")
            z = row.get(f"measured_contrast_{tag}")
            sz = _measure_sigma(row["line_width_px"])
            row[f"blend_sigma_{tag}"] = None
            if m is None or not sm:
                row[f"blend_contrast_{tag}"] = z
                row[f"blend_sigma_{tag}"] = sz
            elif z is None or not np.isfinite(z or np.nan):
                row[f"blend_contrast_{tag}"] = m
                row[f"blend_sigma_{tag}"] = sm
            else:
                wm, wz = 1.0 / sm ** 2, 1.0 / sz ** 2
                row[f"blend_contrast_{tag}"] = round((wm * m + wz * z) / (wm + wz), 4)
                row[f"blend_sigma_{tag}"] = round(1.0 / math.sqrt(wm + wz), 4)

    limit = _limit_from(out, "model_contrast", threshold)
    blend = _limit_from(out, "blend_contrast", threshold)
    crossing = _crossing(out, "model_contrast", "model_sigma", threshold)
    if crossing and crossing["elements_uncertain"] >= 0.5:
        notes.append(f"forward model: the threshold crossing is uncertain by "
                     f"{crossing['elements_uncertain']} elements, between {crossing['between'][0]} and "
                     f"{crossing['between'][1]}")
    return ModelFit(fits=fits, rows=out, limit=limit, limit_blend=blend, crossing=crossing,
                    notes=notes, sets=sets, seconds=round(time.time() - t0, 2))


#: How far the reader's own per-set measurement usually lands from the truth, by line width in capture px
#: (contrast points / 100). Measured on 1,289 bar sets of the microscopy benchmark, as the median absolute
#: error over 0.6745 (the normal's median-to-sigma). It is nearly flat from 2.5 px up and climbs steeply
#: below 1.5 px, where five samples across the bars start to be a guess. The blend needs it to know how much
#: to trust the measurement against the model; nothing else uses it.
MEAS_SIGMA = ((1.1, 0.0214), (1.4, 0.0111), (1.75, 0.0121), (2.25, 0.0103), (2.75, 0.0087),
              (3.5, 0.0090), (5.0, 0.0082), (8.0, 0.0077), (20.0, 0.0047))


#: What the forward model's own answer is worth, by line width in capture px (contrast / 1), as a robust
#: sd of its error against the truth over 837 bar sets of the microscopy benchmark. The model reports a
#: delta-method sigma, which is statistical: on a well-fitted coarse bar set it shrinks toward nothing
#: while the model's systematic error -- its Gaussian-mixture line spread standing in for a real aberrated
#: one, one line spread for a whole field -- does not shrink at all. Without this floor the blend follows
#: the model onto exactly the sets where the plain measurement is three times better. The two cross near
#: 2.5 px: finer than that the model is worth about 0.4 points against the measurement's 1.2, coarser than
#: that it is worth 1.0 to 1.5 against the measurement's 0.3 to 0.9.
MODEL_FLOOR = ((1.0, 0.0047), (1.25, 0.0040), (1.6, 0.0052), (2.2, 0.0048), (3.0, 0.0105),
               (4.5, 0.0098), (6.5, 0.0092), (11.0, 0.0150), (20.0, 0.0140))


def _model_floor(w_px: float) -> float:
    """The smallest uncertainty the forward model may claim for a bar set of this line width."""
    if not np.isfinite(w_px or np.nan) or w_px <= 0:
        return 0.0100
    xs = np.log([w for w, _ in MODEL_FLOOR])
    ys = np.log([v for _, v in MODEL_FLOOR])
    return float(np.exp(np.interp(math.log(max(w_px, 0.3)), xs, ys)))


def _measure_sigma(w_px: float) -> float:
    """What the reader's own measurement of one bar set is worth, as a standard deviation in contrast."""
    if not np.isfinite(w_px or np.nan) or w_px <= 0:
        return 0.05
    xs = np.log([w for w, _ in MEAS_SIGMA])
    ys = np.log([v for _, v in MEAS_SIGMA])
    return float(np.exp(np.interp(math.log(max(w_px, 0.3)), xs, ys)))


def _usable(r):
    return r["in_image"] and r["located"] and not r["obscured"]


def _limit_from(rows, key, threshold):
    """Coarse to fine, the last element whose weaker direction reaches the threshold."""
    lim = None
    for r in rows:
        if not _usable(r):
            continue
        if r["line_width_px"] < 1.0:
            break
        h, v = r.get(f"{key}_H"), r.get(f"{key}_V")
        if h is None or v is None or not (np.isfinite(h) and np.isfinite(v)):
            continue
        if min(h, v) >= threshold:
            lim = r
        else:
            break
    return lim


def _crossing(rows, key, skey, threshold):
    """Where the fitted curve crosses the threshold: log-linear between the last element above it and the
    first below, with the contrasts' uncertainty turned into a span of frequency."""
    prev = None
    for r in rows:
        if not _usable(r):
            continue
        h, v = r.get(f"{key}_H"), r.get(f"{key}_V")
        if h is None or v is None or not (np.isfinite(h) and np.isfinite(v)):
            continue
        c = min(h, v)
        if c >= threshold:
            prev = r
            continue
        if prev is None:
            return None
        cl = min(prev[f"{key}_H"], prev[f"{key}_V"])
        fr = min(max((cl - threshold) / (cl - c), 0.0), 1.0) if cl > c else 0.5
        step = r["lp_per_mm"] / prev["lp_per_mm"]
        s = max(min(prev.get(f"{skey}_H") or 0.01, prev.get(f"{skey}_V") or 0.01),
                min(r.get(f"{skey}_H") or 0.01, r.get(f"{skey}_V") or 0.01))
        dfr = s / max(cl - c, 1e-6)
        f_lo = prev["lp_per_mm"] * step ** min(max(fr - dfr, -1.0), 2.0)
        f_hi = prev["lp_per_mm"] * step ** min(max(fr + dfr, -1.0), 2.0)
        return {"lp_per_mm": round(prev["lp_per_mm"] * step ** fr, 3),
                "lo": round(f_lo, 3), "hi": round(f_hi, 3),
                "between": [f"G{prev['group']}E{prev['element']}", f"G{r['group']}E{r['element']}"],
                "elements_uncertain": round(6 * math.log2(max(f_hi, 1e-9) / max(f_lo, 1e-9)), 2)}
    return None


# --------------------------------------------------------------------------------------------------
# plots
# --------------------------------------------------------------------------------------------------

COL = {"H": "tab:blue", "V": "tab:orange"}
NAME = {"H": "horizontal lines", "V": "vertical lines"}


def _plt():
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    return plt


def _ref_set(mf: ModelFit, tag: str, rows):
    """The bar set the continuous curve is drawn at: the limit's own, so the curve is the one that decided."""
    lim = mf.limit or mf.limit_blend
    want = f"G{lim['group']}E{lim['element']}" if lim else None
    cand = [s for s in mf.sets.get(tag, []) if len(s.u) or True]
    if not cand:
        return None
    s = next((s for s in cand if s.elem == want), None)
    return s or min(cand, key=lambda s: abs(math.log(max(s.w_px, 1e-6)) - math.log(2.5)))


def draw_model_ctf(mf: ModelFit, result, path, threshold=0.2, polarity=1, sat=None, truth=None):
    """The contrast curve: the measurement with its error bars, the fitted model as a continuous line with a
    band, the threshold, and where the two cross it.

    This is the plot the reading comes from. The measured points step from element to element and one noisy
    point near the threshold decides the limit; the model's line is the same optics seen by every bar set at
    once, so it crosses the threshold at a frequency, with a span that says how well that is known."""
    plt = _plt()
    rows = [r for r in mf.rows if r["in_image"] and r["line_width_px"] >= 1.0]
    if not rows:
        return
    fig, ax = plt.subplots(figsize=(9.0, 5.0))
    f_e = np.array([r["lp_per_mm"] for r in rows])

    for tag in "HV":
        f = mf.fits.get(tag)
        # the measurement
        z = np.array([r.get(f"measured_contrast_{tag}") if r.get(f"measured_contrast_{tag}") is not None
                      else np.nan for r in rows], float)
        sz = np.array([_measure_sigma(r["line_width_px"]) for r in rows])
        ok = np.isfinite(z)
        ax.errorbar(f_e[ok], z[ok], yerr=sz[ok], fmt="o" if tag == "H" else "s", ms=4.5, lw=0,
                    elinewidth=0.9, capsize=2, color=COL[tag], alpha=0.75,
                    label=f"measured, {NAME[tag]}")
        if f is None:
            continue
        # the model, as a line through the elements and as a continuous sweep
        s = _ref_set(mf, tag, rows)
        if s is not None:
            w_lo = max(0.55, 0.8 * min(r["line_width_px"] for r in rows))
            w_hi = 1.25 * max(r["line_width_px"] for r in rows)
            ws = np.exp(np.linspace(math.log(w_hi), math.log(w_lo), 160))
            # line width in px <-> frequency at the slide: both scale the same way
            k = rows[0]["lp_per_mm"] * rows[0]["line_width_px"]
            cs = f.curve(ws, s.xy, s.proj, polarity=polarity, sat=sat)
            ax.plot(k / ws, cs, "-", color=COL[tag], lw=2.0, alpha=0.9,
                    label=f"forward model, {NAME[tag]} ({f.n_gauss} Gaussians, {f.n_sets} sets)")
            band = np.maximum(f.model_rms, [_model_floor(w) for w in ws])
            ax.fill_between(k / ws, cs - band, cs + band, color=COL[tag], alpha=0.13, lw=0)
        m = np.array([r.get(f"model_contrast_{tag}") if r.get(f"model_contrast_{tag}") is not None
                      else np.nan for r in rows], float)
        okm = np.isfinite(m)
        ax.plot(f_e[okm], m[okm], ".", ms=7, color=COL[tag], mec="white", mew=0.5, zorder=5)

    ax.axhline(threshold, color="k", ls="--", lw=1.0, zorder=1)
    ax.text(f_e.min(), threshold, f" {threshold:.0%} ", va="bottom", ha="left", fontsize=8)
    lim = mf.limit
    if lim:
        ax.axvline(lim["lp_per_mm"], color="tab:green", lw=1.3, alpha=0.8,
                   label=f"model limit G{lim['group']}E{lim['element']}")
    if result and result.get("limit_lp_per_mm"):
        ax.axvline(result["limit_lp_per_mm"], color="tab:red", lw=1.1, ls=":", alpha=0.85,
                   label=f"reader limit {result['result']}")
    if mf.crossing:
        c = mf.crossing
        ax.axvspan(c["lo"], c["hi"], color="tab:green", alpha=0.10, lw=0,
                   label=f"crossing {c['lp_per_mm']:.0f} lp/mm ±{c['elements_uncertain']:.2f} elements")
    if truth:
        ax.axvline(truth["lp_per_mm"], color="k", lw=1.1, alpha=0.6,
                   label=f"truth {truth['name']}")

    ax.set_xscale("log")
    ax.set_xlabel("spatial frequency at the slide (lp/mm)")
    ax.set_ylabel("Michelson contrast")
    ax.set_ylim(-0.03, min(1.02, max(0.5, np.nanmax([r.get("measured_contrast_H") or 0 for r in rows]) + 0.1)))
    sec = ax.secondary_xaxis("top", functions=(lambda v: rows[0]["lp_per_mm"] * rows[0]["line_width_px"]
                                               / np.maximum(v, 1e-9),
                                               lambda w: rows[0]["lp_per_mm"] * rows[0]["line_width_px"]
                                               / np.maximum(w, 1e-9)))
    sec.set_xlabel("line width (capture px)")
    ttl = result.get("image", "") if result else ""
    ax.set_title(f"{ttl} — contrast from the forward model and from the measurement", fontsize=9.5)
    ax.grid(alpha=0.3, which="both")
    ax.legend(fontsize=7.5, loc="lower left", ncol=2)
    fig.tight_layout()
    fig.savefig(path, dpi=130)
    plt.close(fig)


def draw_model_profiles(mf: ModelFit, result, path, n_show=8, polarity=1, sat=None, truth=None):
    """The fit itself, bar set by bar set around the limit: the capture's own pixels against the model.

    Each panel is one bar set's pixels plotted by how far across the bars they fall (gray), the profile they
    average to (dots) and the fitted model (line). The five crosses are the points the contrast is read at --
    three bar centers and two gap centers -- which is what the truth measures too. If the line runs through
    the dots, the contrast printed above it is trustworthy whatever the noise on that one set."""
    plt = _plt()
    lim = mf.limit or mf.limit_blend
    k_lim = (6 * lim["group"] + lim["element"]) if lim else 0
    panels = []
    for tag in "HV":
        f = mf.fits.get(tag)
        if f is None:
            continue
        for s in mf.sets.get(tag, []):
            if len(s.bu) == 0:
                continue
            g, e = int(s.elem[1:].split("E")[0]), int(s.elem.split("E")[1])
            panels.append((abs(6 * g + e - k_lim), s, f, tag))
    if not panels:
        return
    panels.sort(key=lambda p: p[0])
    panels = panels[:n_show]
    panels.sort(key=lambda p: (-p[1].w_px, p[3]))
    ncol = min(4, len(panels))
    nrow = int(math.ceil(len(panels) / ncol))
    fig, axes = plt.subplots(nrow, ncol, figsize=(3.1 * ncol, 2.5 * nrow), squeeze=False)
    tr = {t["name"]: t for t in (truth or [])} if isinstance(truth, list) else {}
    for ax, (_, s, f, tag) in zip(axes.ravel(), panels):
        ax.plot(s.u, s.y, ".", ms=1.6, color="0.72", alpha=0.6, zorder=1)
        ax.plot(s.bu, s.by, "o", ms=2.6, color=COL[tag], alpha=0.85, zorder=3, label="profile")
        uu = np.linspace(U_LO, U_HI, 400)
        ax.plot(uu, f.profile(uu, s.w_px, s.xy, s.offs, sat=sat), "-", color="k", lw=1.5, zorder=4,
                label="model")
        for u5, mk in ((BAR_U, "+"), (GAP_U, "x")):
            ax.plot(u5 - f.shift, f.profile(u5 - f.shift, s.w_px, s.xy, s.offs, sat=sat), mk,
                    color="tab:red", ms=8, mew=1.6, zorder=5)
        c = f.contrast(s.w_px, s.xy, s.offs, polarity=polarity, sat=sat)
        row = next((r for r in mf.rows if f"G{r['group']}E{r['element']}" == s.elem), None)
        z = (row or {}).get(f"measured_contrast_{tag}")
        bits = [f"model {100 * c:.1f} %"]
        if z is not None and np.isfinite(z or np.nan):
            bits.append(f"measured {100 * z:.1f} %")
        t = tr.get(s.elem)
        if t is not None:
            bits.append(f"truth {100 * t[f'contrast_{tag}']:.1f} %")
        ax.set_title(f"{s.elem} {tag}  {s.w_px:.2f} px lines\n" + "  ".join(bits), fontsize=7.5)
        ax.set_xlim(U_LO, U_HI)
        ax.tick_params(labelsize=7)
        ax.grid(alpha=0.25)
        for b in (0, 2, 4):
            ax.axvspan(b, b + 1, color="0.9", zorder=0)
        if not s.in_fit:
            ax.text(0.98, 0.04, "not in the fit", transform=ax.transAxes, fontsize=6.5, ha="right",
                    color="tab:red")
    for ax in axes.ravel()[len(panels):]:
        ax.axis("off")
    axes[0][0].legend(fontsize=6.5, loc="upper right")
    for ax in axes[-1]:
        ax.set_xlabel("across the bars (line widths)", fontsize=7.5)
    for r in range(nrow):
        axes[r][0].set_ylabel("pixel value", fontsize=7.5)
    fig.suptitle(f"{(result or {}).get('image', '')} — the forward model against the capture's own pixels "
                 f"(gray shading = where the bars are)", fontsize=9)
    fig.tight_layout(rect=(0, 0, 1, 0.96))
    fig.savefig(path, dpi=130)
    plt.close(fig)


def draw_model_lsf(mf: ModelFit, result, path, pixel_um=None):
    """The fitted line spread function and its MTF, across each kind of bar, with the elements' own
    frequencies marked -- so it is plain which part of the curve the reading rests on."""
    plt = _plt()
    if not any(mf.fits.values()):
        return
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(10.0, 4.0))
    rows = [r for r in mf.rows if r["in_image"] and r["line_width_px"] >= 1.0]
    for tag in "HV":
        f = mf.fits.get(tag)
        if f is None:
            continue
        s = _ref_set(mf, tag, rows)
        xy = s.xy if s is not None else None
        rr = max(4.0, 3.5 * float(np.max(f.sigmas)))
        x = np.linspace(-rr, rr, 600)
        a1.plot(x, f.lsf(x, xy), "-", color=COL[tag], lw=1.8,
                label=f"{NAME[tag]}: " + " + ".join(f"{fj:.2f}×σ{sj:.2f}"
                                                    for sj, fj in zip(f.sigmas, f.fracs)))
        fr = np.linspace(0, 0.75, 300)
        a2.plot(fr, f.mtf(fr, xy), "-", color=COL[tag], lw=1.8, label=f"MTF, {NAME[tag]}")
    for r in rows:
        if r["line_width_px"] > 0:
            a2.axvline(0.5 / r["line_width_px"], color="0.85", lw=0.6, zorder=0)
    lim = mf.limit
    if lim and lim["line_width_px"] > 0:
        a2.axvline(0.5 / lim["line_width_px"], color="tab:green", lw=1.3,
                   label=f"model limit G{lim['group']}E{lim['element']}")
    a2.axvline(0.5, color="k", ls=":", lw=1.0, label="Nyquist")
    a1.set_xlabel("distance across the bars (capture px)")
    a1.set_ylabel("line spread")
    a1.set_title("fitted line spread function", fontsize=9)
    a1.grid(alpha=0.3)
    a1.legend(fontsize=7)
    a2.set_xlabel("cycles per pixel")
    a2.set_ylabel("modulation transfer")
    a2.set_title("its MTF (gray lines: the elements in view)", fontsize=9)
    a2.set_ylim(0, 1.02)
    a2.grid(alpha=0.3)
    a2.legend(fontsize=7)
    fig.suptitle(f"{(result or {}).get('image', '')} — the optics the forward model fitted", fontsize=9.5)
    fig.tight_layout(rect=(0, 0, 1, 0.95))
    fig.savefig(path, dpi=130)
    plt.close(fig)
