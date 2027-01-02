"""
Aberrations of the microscope from one image of a sector star: a wavefront fitted to how the spokes are imaged.

The star's counterpart of USAF_registration_method/usaf_aberrations.py, with the same wavefront, units and signs, so the
two can be compared, and fitted together (../USAF_and_star/combined_reader.py):

    W(ρ; h) = W020 ρ²  +  W040 ρ⁴  +  W131 (h·ρ) ρ²  +  W222 (h·ρ)²  +  W220 |h|² ρ²  +  (t·h) ρ²
              defocus     spherical    coma              astigmatism      field curvature   focus tilt

ρ: pupil coordinate (|ρ| ≤ 1); h: field position (frame center 0, frame corner |h| = 1); W in waves at 0.55 µm. Real
objectives also have some coma, astigmatism and trefoil on the axis itself (a decentered or strained element), which these
terms can't express, so they are fitted too ("on-axis" terms, with a prior that keeps them small).

What is fitted. At a place on the star the spokes are a grating of known period and direction. The reader measures there
how strongly it is imaged (the MTF) and, from the same fit, by how much it is shifted sideways: together the complex
optical transfer function H(k), at some 500-2000 wave vectors k in all directions, out to the cutoff or the camera's
limit. For the wavefront W it is an integral over the pupil,

    H(k) = < P(s) P*(s + k) >,    P = exp(2πi W) inside the pupil, 0 outside,

averaged over the pupil points s the light comes from: all of the pupil in incoherent light (fluorescence, a condenser
as wide as the objective), the condenser's aperture, a disk of radius σ = NA of the condenser / NA of the objective, in
brightfield (exact for the fundamental of a chrome grating of equal lines and spaces). The phase is what tells coma,
which shifts fine spokes more than coarse ones; the shape over all directions tells astigmatism from defocus.

What one image can't tell, as with a USAF target: W(ρ) and −W(−ρ) give the same image, so defocus, spherical,
astigmatism and field curvature come with one common sign undetermined (reported with spherical ≥ 0, or defocus ≥ 0
without it). And the star sits at one place of the field: a star that covers little of it gives the wavefront there, and
says little on how it is made up of terms that grow with the field. So the wavefront at the star (wavefront_at_star, in
RMS waves of Zernike terms) is the result to trust; the Seidel coefficients are as good as the part of the field covered.
"""
from __future__ import annotations

import math

import numpy as np
from scipy.optimize import least_squares

TERMS = ("W020_defocus", "W040_spherical", "W131_coma", "W222_astigmatism", "W220_field_curvature")
# the fitted vector: the five Seidel terms, the focus tilt (x, y), on-axis coma (x, y), astigmatism (0°, 45°), trefoil (x, y),
# and the next order, as Zernike terms in RMS waves: secondary astigmatism (0°, 45°), spherical, coma (x, y)
NW = 18
NLOW = 13                              # without the next order
EVEN = (0, 1, 3, 4, 5, 6, 9, 10, 13, 14, 15)
PRIOR = np.array([1.5, 1.5, 0.8, 0.8, 1.0, 0.6, 0.6, 0.5, 0.5, 0.2, 0.2, 0.12, 0.12, *[0.025] * 5])   # their usual spread, waves
WHITE = (0.47 / 0.55, 1.0, 0.63 / 0.55)
COLOR_PRIOR = 0.3                      # axial color's usual spread, waves of defocus per 0.1 µm
MODEL_ERR = 0.006                      # what the model or the reader's levels can't get right, of the MTF ...
REL_ERR = 0.012                        # ... and of the value itself
N_STARTS = 200                         # of the search for the wavefront
MAX_FULL = 16                          # of them fitted to all points, at most
PIXEL_V, PIXEL_V_PRIOR = 0.08, 0.05    # charge spreading between a sensor's pixels: variance of the blur, px², and its spread
SINK_COHERENT = 0.08                   # a star this much darker at its center is lit through a condenser

# The points' own scatter understates the errors, which come from what the model lacks (higher-order terms, uneven light,
# printed spokes a little too wide): from simulated lab images (README), 3 x the formal error and these floors, RMS waves
UNC_SCALE = 3.0
UNC_FLOOR = np.array([0.015, 0.015, 0.006, 0.006, 0.01, 0.01, 0.004, 0.004, 0.008, 0.008, 0.008, 0.008, 0.008])

# local terms: what the wavefront is made of at one place of the field
LOCAL = ("defocus", "spherical", "coma x", "coma y", "astigmatism 0°", "astigmatism 45°", "trefoil x", "trefoil y",
         "2nd astigmatism 0°", "2nd astigmatism 45°", "2nd spherical", "2nd coma x", "2nd coma y")
NL = len(LOCAL)
FLIP = np.array([-1, -1, 1, 1, -1, -1, 1, 1, -1, -1, -1, 1, 1])                 # the even terms' common sign, which an image can't tell
S7, S10, S12 = math.sqrt(7), math.sqrt(10), math.sqrt(12)


def _basis(x, y):
    xx, yy = x * x, y * y
    r2 = xx + yy
    B = np.empty((len(x), NL, x.shape[1]))
    B[:, 0], B[:, 1], B[:, 2], B[:, 3] = r2, r2 * r2, x * r2, y * r2
    B[:, 4], B[:, 5], B[:, 6], B[:, 7] = xx - yy, 2 * x * y, x * (xx - 3 * yy), y * (3 * xx - yy)
    a, c = S10 * (4 * r2 - 3), S12 * (10 * r2 * r2 - 12 * r2 + 3)
    B[:, 8], B[:, 9], B[:, 10] = a * (xx - yy), a * 2 * x * y, S7 * (((20 * r2 - 30) * r2 + 12) * r2 - 1)
    B[:, 11], B[:, 12] = c * x, c * y
    return B


def local_matrix(h):
    """(n, NL, NW): the local terms at field points h (n, 2) from the fitted vector."""
    h = np.atleast_2d(np.asarray(h, float))
    hx, hy = h[:, 0], h[:, 1]
    h2 = hx * hx + hy * hy
    M = np.zeros((len(h), NL, NW))
    M[:, 0, 0] = 1
    M[:, 0, 3] = 0.5 * h2                                    # (h·ρ)² = |h|²ρ²/2 + the astigmatism
    M[:, 0, 4] = h2
    M[:, 0, 5], M[:, 0, 6] = hx, hy
    M[:, 1, 1] = 1
    M[:, 2, 2], M[:, 3, 2] = hx, hy
    M[:, 2, 7] = M[:, 3, 8] = 1
    M[:, 4, 3], M[:, 5, 3] = 0.5 * (hx * hx - hy * hy), hx * hy
    M[:, 4, 9] = M[:, 5, 10] = 1
    M[:, 6, 11] = M[:, 7, 12] = 1
    for i in range(NW - NLOW):
        M[:, 8 + i, NLOW + i] = 1
    return M


def zernike(loc):
    """RMS waves of the Zernike terms (defocus, spherical, coma x, y, astigmatism 0°, 45°, trefoil x, y, and the next order) of a local
    wavefront."""
    d, s, cx, cy, a0, a45, tx, ty = loc[:8]
    return np.array([(d + s) / (2 * math.sqrt(3)), s / (6 * math.sqrt(5)), cx / (3 * math.sqrt(8)), cy / (3 * math.sqrt(8)),
                     a0 / math.sqrt(6), a45 / math.sqrt(6), tx / math.sqrt(8), ty / math.sqrt(8), *loc[8:]])


def rms_at(W, h):
    """RMS wavefront (piston and tilt removed) at field point h."""
    return float(np.linalg.norm(zernike(local_matrix([h])[0] @ np.asarray(W, float))))


# --------------------------------------------------------------------------------------------------
# the transfer function
# --------------------------------------------------------------------------------------------------

_GL = {n: np.polynomial.legendre.leggauss(n) for n in (12, 16, 24, 36)}


def _overlap(kap, sigma, nodes):
    """Integration points (along k, across it) and weights over {|s| ≤ σ, |s + k| ≤ 1}, for |k| = kap (n,), in units of
    the pupil's radius; the weights sum to the area's share of the source's."""
    t, w = _GL[nodes]
    kap = np.maximum(kap, 1e-9)
    x0 = (kap ** 2 + sigma ** 2 - 1) / (2 * kap)                       # where the two circles cross
    um = np.where(kap ** 2 <= 1 - sigma ** 2, sigma, np.sqrt(np.clip(sigma ** 2 - x0 ** 2, 0, None)))
    um = np.where(kap >= 1 + sigma, 0.0, np.where(x0 < 0, sigma, um))
    th = 0.5 * np.pi * t
    u = um[:, None] * np.sin(th)                                       # (smooth at the ends)
    wu = um[:, None] * np.cos(th) * 0.5 * np.pi * w
    lo = -np.sqrt(np.clip(sigma ** 2 - u ** 2, 0, None))
    hi = np.minimum(-lo, np.sqrt(np.clip(1 - u ** 2, 0, None)) - kap[:, None])
    half = 0.5 * np.clip(hi - lo, 0, None)
    a = 0.5 * (hi + lo)[..., None] + half[..., None] * t
    ww = (wu * half)[..., None] * w / (np.pi * sigma ** 2)
    n = len(kap)
    return a.reshape(n, -1), np.repeat(u[..., None], len(t), -1).reshape(n, -1), ww.reshape(n, -1)


def _nodes(loc, quick):
    """Enough points for the phase to turn over the overlap as fast as this wavefront makes it."""
    w = float(np.abs(loc).max(initial=0))
    return (12 if w < 1 else 16) if quick else 16 if w < 1 else 24 if w < 3 else 36


def transfer(kx, ky, loc, airy, sigma=1.0, bands=WHITE, jac=False, quick=False, color=0.0):
    """Complex transfer at wave vectors (kx, ky) (cycles/px) for local terms loc (n, NL), Airy radius `airy` (px, at the
    reference wavelength) and condenser ratio sigma (1: incoherent). color: axial color, waves of defocus per 0.1 µm from
    the bands' mean wavelength. With jac: also its derivatives by the local terms and the axial color (n, NL + 1)."""
    f = np.hypot(kx, ky)
    ux, uy = kx / np.maximum(f, 1e-12), ky / np.maximum(f, 1e-12)
    sigma = min(float(sigma), 1.0)
    H = np.zeros(len(f), complex)
    J = np.zeros((len(f), NL + 1), complex) if jac else None
    nodes = _nodes(loc, quick)
    mid = float(np.mean(bands))
    step = max(8, 16000 // nodes ** 2)                                           # (a few points at a time stay in the cache)
    for i in range(0, len(f), step):
        q = slice(i, i + step)
        _transfer(f[q], ux[q], uy[q], loc[q], airy, sigma, bands, color, nodes, mid, H[q], J[q] if jac else None)
    return (H, J) if jac else H


#: the sums' points and terms for the last wave vectors asked for: a fit asks for the same ones over and over, with other terms
_kept: dict = {}
KEEP_MB = 256


def _keep(key, w, dBs):
    size = w.nbytes + sum(d.nbytes for d in dBs)
    room = max(1, int(KEEP_MB * 1e6 / size))
    while len(_kept) >= room:
        _kept.pop(next(iter(_kept)), None)
    _kept[key] = (w, dBs)
    return w, dBs


def _differences(kp, cx, cy, sigma, nodes, sides):
    """Weights of the sum over the source, and by how much each local term differs between the two pupil points, (n, NL, m)."""
    a, u, w = _overlap(kp, sigma, nodes)
    out = []
    for sg, _ in sides:
        # s = a·(±k̂) + u·k̂⊥
        sx, sy = sg * a * cx - u * cy, sg * a * cy + u * cx
        dB = _basis(sx + sg * kp[:, None] * cx, sy + sg * kp[:, None] * cy)
        dB -= _basis(sx, sy)
        out.append(dB)
    return w, out


def _transfer(f, ux, uy, loc, airy, sigma, bands, color, nodes, mid, H, J):
    """transfer's sums, added to H and J."""
    jac = J is not None
    # incoherent: both halves of the sum are the same
    sides = ((1, 1.0),) if sigma >= 1 else ((1, 0.5), (-1, 0.5))
    for b in bands:
        kap = f * b * airy / 0.61
        on = np.flatnonzero(kap < 1 + sigma)                                     # (nothing beyond the cutoff)
        if not len(on):
            continue
        kp, cx, cy = kap[on], ux[on, None], uy[on, None]
        dc = 5.5 * (b - mid)                                                     # 0.1 µm from the mean
        lb = loc[on]                                                             # (a copy)
        lb[:, 0] += color * dc
        key = (kp.tobytes(), cx.tobytes(), cy.tobytes(), sigma, nodes)
        w, dBs = _kept.get(key) or _keep(key, *_differences(kp, cx, cy, sigma, nodes, sides))
        for (sg, ws), dB in zip(sides, dBs):
            ph = 2 * np.pi / b * np.matmul(lb[:, None, :], dB)[:, 0]
            c, s = w * np.cos(ph), w * np.sin(ph)
            H[on] += ws * (c.sum(1) - 1j * sg * s.sum(1)) / len(bands)
            if jac:
                gc, gs = np.matmul(dB, c[..., None])[..., 0], np.matmul(dB, s[..., None])[..., 0]
                d = ws * 2 * np.pi / b * (-gs - 1j * sg * gc) / len(bands)
                J[on] += np.column_stack([d, dc * d[:, 0]])


# --------------------------------------------------------------------------------------------------
# the star's data
# --------------------------------------------------------------------------------------------------

def demosaic(kx, ky):
    """What a color camera's filter mosaic costs the mean of its channels: the missing two thirds of the values are
    interpolated from their neighbors (bilinear; on average over the pixels)."""
    c, s = np.cos(2 * np.pi * kx), np.cos(2 * np.pi * ky)
    return (0.5 * (1 + c) * (1 + s) + 0.5 + 0.25 * (c + s)) / 3


class StarData:
    """What the reader measured (star_mtf.analyze), as complex transfer at wave vectors over the star."""

    def __init__(self, img, g, res):
        q = res.get("_points")
        if q is None or res.get("binary") is None:
            raise RuntimeError("the wavefront needs the reader's Fourier method")
        H, W = img.shape
        ctr = np.array([(W - 1) / 2, (H - 1) / 2])
        rn = math.hypot(W, H) / 2
        n = q["harmonic"]
        keep = (q["clipped"] <= 0.002) & np.isfinite(q["z"]) & (q["noise"] < 0.15) & (q["f"] <= 0.5) & (q["f"] > 0)
        # the third harmonic only where the fundamental doesn't reach, or the two count the same data twice; and not
        # where it is faint against what stray distortions of the spokes would make
        fund_top = np.max(q["f"][keep & (n == 1)], initial=0)
        keep &= (n == 1) | (q["f"] > fund_top) | (q["noise"] < 0.03)
        k = np.flatnonzero(keep)
        if len(k) < 60:
            raise RuntimeError("too few points on the star for a wavefront")
        # neighbors in frequency, in the same direction, are averaged: they hold nearly the same transfer
        k = k[np.lexsort((q["f"][k], n[k], q["phi"][k]))]
        lab = np.zeros(len(k), int)
        start = 0
        for i in range(1, len(k)):
            a, b = k[start], k[i]
            if q["phi"][a] != q["phi"][b] or n[a] != n[b] or q["f"][b] > 1.055 * q["f"][a]:
                start = i
            lab[i] = lab[i - 1] + (start == i)
        w = 1 / (q["noise"][k] ** 2 + 1e-5)
        mean = lambda v: np.bincount(lab, w * v) / np.bincount(lab, w)  # noqa: E731
        z = mean(q["z"][k].real) + 1j * mean(q["z"][k].imag)
        self.f, self.n, self.z, self.noise = mean(q["f"][k]), mean(n[k]), z, np.bincount(lab, w) ** -0.5
        k = k[np.r_[True, np.diff(lab) > 0]]
        self.phi, self.rho = q["phi"][k], g.cycles * np.abs(g.dtheta(q["phi"][k])) * self.n / (2 * np.pi * self.f)
        sg = np.sign(g.dtheta(self.phi))
        self.kx, self.ky = -sg * np.sin(self.phi) * self.f, sg * np.cos(self.phi) * self.f    # k = ∇ψ / 2π, along the arc
        self.xy = np.column_stack([g.cx + self.rho * np.cos(self.phi), g.cy + self.rho * np.sin(self.phi)])
        self.h = (self.xy - ctr) / rn
        self.h0 = (np.array([g.cx, g.cy]) - ctr) / rn
        self.M = local_matrix(self.h)
        self.sink = float(q["sink"])
        # the points of one place and scale overlap little, but the levels they are read against are shared: their
        # systematic error doesn't average out over them
        self.err = np.sqrt(self.noise ** 2 + MODEL_ERR ** 2 + (REL_ERR * np.abs(self.z)) ** 2)
        self.box = np.sinc(self.kx) * np.sinc(self.ky)
        self.color_camera = bool(q.get("color_camera", False))
        self.demosaiced = False
        self.f2 = self.kx ** 2 + self.ky ** 2
        # what the geometry may still be off by: rotation, tilt (2), center (2), distortion (2); each shifts the spokes in a known way.
        # Distortion k|r - a|²(r - a) about any axis a, seen from the star's center c, moves a point at ρ by a shift and a tilt, by
        # something along ρ, which doesn't show on spokes, and by k|ρ|²(c - a): the last is what's left to fit, in units of rn
        n_, d2 = self.n, -2 * np.pi * self.rho ** 2 / rn
        self.G = np.column_stack([n_, n_ * np.cos(2 * self.phi), n_ * np.sin(2 * self.phi),
                                  -2 * np.pi * self.kx, -2 * np.pi * self.ky, d2 * self.kx, d2 * self.ky])

    def subset(self, m):
        """Every few points, for a first quick search."""
        import copy
        s = copy.copy(self)
        k = np.linspace(0, len(self.f) - 1, min(m, len(self.f))).astype(int)
        for a in ("f", "n", "z", "noise", "phi", "rho", "kx", "ky", "xy", "h", "M", "err", "box", "f2", "G"):
            setattr(s, a, getattr(self, a)[k])
        return s


# nuisance parameters of a star: ln(contrast scale), rotation, tilt (2), center (2), distortion (2: without it, a distorted star off
# the axis looks like coma and defocus of several waves)
NN = 8
NUIS_PRIOR = np.array([0.02, 0.3, 0.3, 0.3, 1.0, 1.0, 0.01, 0.01])


def star_residual(D: StarData, W, lna, v, sigma, color, nu, bands, jac=True, free=(True, True, True), quick=False):
    """Residuals (real and imaginary, in units of the points' error) of the star's transfer, and their derivatives by
    (W, ln airy, v, sigma, axial color, nuisance); free: which of the middle three are needed."""
    airy = math.exp(lna)
    loc = D.M @ W
    gain = math.exp(nu[0]) * D.box * np.exp(-2 * np.pi ** 2 * v * D.f2) * np.exp(1j * (D.G @ nu[1:]))
    if not jac:
        r = (gain * transfer(D.kx, D.ky, loc, airy, sigma, bands, quick=quick, color=color) - D.z) / D.err
        return np.concatenate([r.real, r.imag])
    H, Jl = transfer(D.kx, D.ky, loc, airy, sigma, bands, jac=True, quick=quick, color=color)
    m = gain * H
    r = (m - D.z) / D.err
    zero = np.zeros((len(m), 1))
    slope = lambda e, a_, s_: (gain * (transfer(D.kx, D.ky, loc, a_, s_, bands, quick=quick, color=color) - H) / e)[:, None]  # noqa: E731
    es = -2e-3
    J = np.concatenate([gain[:, None] * np.matmul(Jl[:, None, :NL], D.M)[:, 0],
                        slope(1e-3, airy * math.exp(1e-3), sigma) if free[0] else zero,
                        (-2 * np.pi ** 2 * D.f2 * m)[:, None],
                        slope(es, airy, sigma + es) if free[2] else zero,
                        (gain * Jl[:, NL])[:, None],
                        m[:, None], 1j * m[:, None] * D.G], 1) / D.err[:, None]
    return np.concatenate([r.real, r.imag]), np.concatenate([J.real, J.imag])


# --------------------------------------------------------------------------------------------------
# the fit
# --------------------------------------------------------------------------------------------------

def _solve(D, x0, free, bands, prior, mu, nfev=40, quick=False):
    """x = (W, ln airy, v, sigma, axial color, nuisance); free: which are fitted; prior: 1 / spread of each about mu."""
    mid = free[NW:NW + 3]
    free = np.flatnonzero(free)
    lo = np.r_[np.full(NW, -np.inf), math.log(0.2), 0.0, 0.25, np.full(NN + 1, -np.inf)]
    hi = np.r_[np.full(NW, np.inf), math.log(60.0), 400.0, 1.0, np.full(NN + 1, np.inf)]
    x0 = np.clip(x0, lo + 1e-6, hi - 1e-6)
    memo = {}

    def both(y):
        key = y.tobytes()
        if memo.get("k") != key:
            x = x0.copy()
            x[free] = y
            r, J = star_residual(D, x[:NW], x[NW], x[NW + 1], x[NW + 2], x[NW + 3], x[NW + 4:], bands, free=mid, quick=quick)
            memo.update(k=key, r=np.r_[r, (y - mu[free]) * prior[free]], J=np.vstack([J[:, free], np.diag(prior[free])]))
        return memo["r"], memo["J"]

    s = least_squares(lambda y: both(y)[0], x0[free], jac=lambda y: both(y)[1], bounds=(lo[free], hi[free]),
                      x_scale=1 / np.maximum(prior[free], 1e-3), loss="soft_l1", f_scale=3.0, max_nfev=nfev, xtol=1e-6, ftol=1e-7)
    x = x0.copy()
    x[free] = s.x
    return x, float(s.cost), s


def interpolated(D):
    """The same points, seen through a color camera's interpolation."""
    import copy
    s = copy.copy(D)
    s.box, s.demosaiced = D.box * demosaic(D.kx, D.ky), True
    return s


def fit_star(D: StarData, airy=None, bands=WHITE, coherent=None, log=None):
    """fit_light, and which model of the camera fits: a color camera interpolates two thirds of its values, and how depends
    on its software, so both extremes are tried (bilinear, and none). Returns the points as modeled, then fit_light's."""
    if not D.color_camera:
        return D, *fit_light(D, airy, bands, coherent, log)
    tried = [(d, *fit_light(d, airy, bands, coherent, log)) for d in (interpolated(D), D)]
    return min(tried, key=lambda t: t[2])


def fit_light(D: StarData, airy=None, bands=WHITE, coherent=None, log=None):
    """The wavefront from a star's points. airy: the Airy radius (px at 0.55 µm), if known; coherent: False (incoherent
    light), the condenser's NA over the objective's, or None: told from how much the star darkens toward its center and from
    which kind of light fits the points better. Returns x (see _solve), its cost, the solver's result, what was free, and
    what it assumed."""
    if coherent is not None:
        return _fit_star(D, airy, bands, coherent, log)
    first = _fit_star(D, airy, bands, True if D.sink > SINK_COHERENT else False, log)
    if first[1] < 0.15 * len(D.f):                                              # (cost of a good fit: well below this)
        return first
    if D.sink > SINK_COHERENT:                                                  # uneven light can darken the center just as well
        other = _fit_star(D, airy, bands, False, log, 1.5 * first[4]["quick_cost"] + 10)
        return other if other is not None and other[1] < first[1] else first
    other = _fit_star(D, airy, bands, True, log, 1.5 * first[4]["quick_cost"] + 10)
    # (over 125 fits of images with known light: 0.10 to 0.72 where there was a condenser, 0.77 or more in nearly all others)
    return other if other is not None and other[1] < 0.75 * first[1] - 10 else first


def _fit_star(D, airy, bands, coherent, log, give_up=math.inf):
    """give_up: None if the quick search ends above this cost."""
    m = np.abs(D.z) / np.maximum(np.abs(D.box), 0.2)
    o = np.argsort(D.f)
    # the blur's width from the frequency where the transfer falls to a half
    fs, ms = D.f[o], m[o]
    ks = max(5, len(fs) // 25)
    med = np.array([np.median(ms[max(0, i - ks):i + ks]) for i in range(len(fs))])
    below = np.flatnonzero(med < 0.5)
    f50 = float(fs[below[0]]) if len(below) else float(fs[-1]) * 1.3
    width = 0.187 / f50                                                          # sigma of a Gaussian with this MTF50
    known_sigma = coherent if not isinstance(coherent, bool) else None
    part = bool(coherent)
    sig0 = min(1.0, known_sigma) if known_sigma else (0.7 if part else 1.0)
    fit_sigma = part and known_sigma is None and sig0 < 1
    a_top = min(1.5 * width / 0.344, 0.99 * 1.22 / 0.02)                       # pure diffraction as wide as the blur
    blur = max(1.0, 0.61 * width / airy) if airy else 1.0                      # defocus (waves) that would make it
    fit_v = airy is not None                                                   # (fitted with the Airy radius, it would be anything)
    big = fit_v and 0.61 * width / airy > 0.8                                    # blurred far beyond diffraction: by whatever
    v0 = (0.3 * width) ** 2 if big else PIXEL_V
    # (the points claim to be UNC_SCALE x better than they are; the priors on the wavefront are weighted up to match)
    prior = np.r_[UNC_SCALE / (PRIOR * np.r_[blur, blur, np.ones(NW - 2) * math.sqrt(blur)]), 1.0,
                  1 / max(1.0, width ** 2) if big else 1 / PIXEL_V_PRIOR, 1 / 0.15, 1 / COLOR_PRIOR, 1 / NUIS_PRIOR]
    mu = np.r_[np.zeros(NW), math.log(airy or a_top), 0.0 if big else PIXEL_V, sig0 if part else 1.0, np.zeros(NN + 1)]
    if part and known_sigma is None:
        mu[NW + 2] = 0.7
    free = np.ones(NW + 4 + NN, bool)
    free[NW + 3] = len(bands) > 1
    free[NW], free[NW + 1], free[NW + 2] = airy is None, fit_v, fit_sigma
    # Many wavefronts fit nearly as well as the best one, so the search is wide: random starts, a few steps of each on
    # some of the points in one wavelength, the better ones further, and the best of those on everything
    starts = []
    ladder = [airy] if airy else [a_top / 1.5 * q for q in (1.0, 0.75, 0.5, 0.33)]
    rng = np.random.default_rng(1)
    spread = np.zeros(NW)
    spread[[0, 1, 7, 8, 9, 10, 11, 12]] = 1, 0.75, 0.4, 0.4, 0.15, 0.15, 0.06, 0.06
    for a_ in ladder:
        wb = max(1.0, 0.61 * width / a_)
        for i in range(N_STARTS if airy else N_STARTS // 3):
            W0 = rng.normal(0, 1, NW) * spread * (wb if i % 2 else 0.4 * wb)     # (near focus, and far from it)
            starts.append(np.r_[W0, math.log(a_), v0, rng.uniform(0.45, 0.95) if fit_sigma else sig0, np.zeros(NN + 1)])
    quick = D.subset(110)
    mono = (float(np.mean(bands)),)
    tried = []
    n = len(starts) // len(ladder)
    for k in range(len(ladder)):                                                 # (each Airy radius keeps its own best ones)
        q = [_solve(quick, x0, free, mono, prior, mu, 5, quick=True)[1::-1] for x0 in starts[k * n:(k + 1) * n]]
        q = [_solve(quick, x, free, mono, prior, mu, 12, quick=True)[1::-1] for _, x in sorted(q, key=lambda t: t[0])[:n // 5]]
        tried.append(sorted(q, key=lambda t: t[0]))
    tried = [q[i] for i in range(n // 5) for q in sorted(tried, key=lambda q: q[0][0])]     # their best ones first, then the second ...
    lowest = tried[0][0]
    if lowest > give_up:
        return None
    best, seen, ends = None, [], []                                              # (ends: the costs of the distinct solutions reached)
    for c, x in tried:
        if len(ends) >= (6 if fit_sigma else 4) or len(seen) >= MAX_FULL:
            break
        if seen and c > 3 * lowest + 20:
            continue
        z = np.r_[D.M.mean(0) @ x[:NW], x[NW + 2]]
        if any(min(np.abs(z - s_).max(), np.abs(z * [*FLIP, 1] - s_).max()) < 0.05 for s_ in seen):
            continue                                                             # the same solution (or its mirror image)
        seen.append(z)
        x, c, s = _solve(D, x, free, bands, prior, mu, 10)
        if any(abs(c - e) < 0.003 * e for e in ends):                            # it has led to one already reached: takes no place
            continue
        if best is None or c < 1.5 * best[1] + 10:                               # (otherwise it won't catch up)
            x, c, s = _solve(D, x, free, bands, prior, mu, 50)
            if log:
                log(f"    cost {c:.0f}: Airy {math.exp(x[NW]):.2f} px, sigma {x[NW + 2]:.2f}, W {np.round(x[:NW], 2)}")
            if best is None or c < best[1]:
                best = (x, c, s)
            if any(abs(c - e) < 0.003 * e for e in ends):
                continue
        ends.append(c)
    return best[0], best[1], best[2], free, {"width_px": width, "partially_coherent": part,
                                                 "sigma_given": known_sigma is not None, "quick_cost": lowest, "blurred": big}


def even_sign(W):
    """W in the reported sign convention: spherical ≥ 0, or defocus ≥ 0 without spherical."""
    W = np.array(W, float)
    ref = W[1] if abs(W[1]) > 0.05 else W[0]
    if ref < 0:
        W[list(EVEN)] *= -1
    return W


def describe(W, h_star, h_cov=None):
    """The fitted vector as the JSON reports it."""
    z = zernike(local_matrix([h_star])[0] @ W)
    strehl = lambda r: round(math.exp(-(2 * math.pi * r) ** 2), 3)  # noqa: E731
    out = {
        "coefficients_waves": {t: round(float(v), 4) for t, v in zip(TERMS, W)},
        "focus_tilt_waves": {"x": round(float(W[5]), 4), "y": round(float(W[6]), 4)},
        "on_axis_coma_waves": {"x": round(float(W[7]), 4), "y": round(float(W[8]), 4)},
        "on_axis_astigmatism_waves": {"0": round(float(W[9]), 4), "45": round(float(W[10]), 4)},
        "on_axis_trefoil_waves": {"x": round(float(W[11]), 4), "y": round(float(W[12]), 4)},
        "higher_order_rms_waves": {n: round(float(v), 4) for n, v in zip(LOCAL[8:], W[NLOW:])},
        "even_terms_sign": "defocus, spherical, astigmatism, field curvature and focus tilt share one undetermined sign (reported "
                           "with spherical >= 0, or defocus >= 0 without spherical)",
        "wavefront_at_star": {"field_h": [round(float(v), 3) for v in h_star],
                              "zernike_rms_waves": {n: round(float(v), 4) for n, v in zip(LOCAL, z)},
                              "rms_waves": round(float(np.linalg.norm(z)), 4), "strehl": strehl(np.linalg.norm(z))}}
    for name, h in (("center", (0.0, 0.0)), ("corner", (math.sqrt(0.5), math.sqrt(0.5)))):
        r = rms_at(W, h)
        out[f"rms_wavefront_at_{name}_waves"] = round(r, 4)
        out[f"strehl_at_{name}"] = strehl(r)
    return out


def measure_aberrations(img, g, res, airy_px=None, na=None, pixel_um=None, wavelengths_um=(0.47, 0.55, 0.63), condenser_na=None,
                        light="auto", log=None):
    """The aberrations of the microscope from a star that star_mtf.analyze has read (res). airy_px, or na and pixel_um:
    the diffraction limit, if known."""
    bands = tuple(float(v) / 0.55 for v in wavelengths_um)
    if airy_px is None and na and pixel_um:
        airy_px = 0.61 * 0.55 / na / pixel_um
    coherent = False if light == "incoherent" else (float(min(1.0, condenser_na / na)) if condenser_na and na else None)
    D = StarData(img, g, res)
    D, x, cost, s, free, info = fit_star(D, airy_px, bands, coherent, log)
    W = even_sign(x[:NW])
    flip = -1.0 if np.any(W[list(EVEN)] * x[list(EVEN)] < 0) else 1.0
    S = np.ones(NW)
    S[list(EVEN)] = flip
    J = s.jac
    cov = np.linalg.pinv(J.T @ J)
    kW = np.flatnonzero(np.flatnonzero(free) < NW)
    covW = cov[np.ix_(kW, kW)] * np.outer(S, S)
    r = star_residual(D, x[:NW], x[NW], x[NW + 1], x[NW + 2], x[NW + 3], x[NW + 4:], bands, jac=False)
    misfit = float(np.sqrt(np.mean(np.minimum(np.abs(r), 6) ** 2)))
    covW *= UNC_SCALE ** 2 * max(1.0, misfit ** 2)
    hs = np.hypot(D.h[:, 0], D.h[:, 1])
    Z = np.array([zernike(local_matrix([D.h0])[0] @ e) for e in np.eye(NW)]).T
    out = {"method": "Seidel wavefront fitted to the complex transfer function of the star's spokes",
           "airy_radius_px": round(math.exp(x[NW]), 3), "airy_radius_fixed": airy_px is not None,
           "extra_gaussian_blur_sigma_px": round(math.sqrt(max(x[NW + 1], 0)), 3),
           "condenser_ratio": round(float(x[NW + 2]), 3) if info["partially_coherent"] else None,
           "condenser_ratio_fitted": bool(free[NW + 2]),
           "color_camera_interpolation": D.demosaiced,
           "axial_color_waves_per_0.1um": round(float(x[NW + 3]) * flip, 3) if free[NW + 3] else None,
           **describe(W, D.h0),
           "uncertainty_waves": {t: round(float(v), 4) for t, v in zip(TERMS, np.sqrt(np.diag(covW)))},
           "field_covered_h": [round(float(hs.min()), 3), round(float(hs.max()), 3)],
           "points": int(len(D.f)), "highest_frequency": round(float(D.f.max()), 3), "misfit": round(misfit, 2),
           "wavelengths_um": list(wavelengths_um)}
    out["wavefront_at_star"]["uncertainty_rms_waves"] = {n: round(float(v), 4) for n, v in
                                                         zip(LOCAL, np.hypot(np.sqrt(np.diag(Z @ covW @ Z.T)), UNC_FLOOR))}
    out["notes"] = notes_for(out, W, D, airy_px is not None, info)
    out["_data"], out["_x"], out["_W"], out["_cov"], out["_bands"], out["_free"] = D, x, W, covW, bands, free
    out["_blurred"], out["_cost"] = info["blurred"], cost
    return out


def notes_for(out, W, D, fixed, info):
    n = []
    span = out["field_covered_h"][1] - max(0.0, out["field_covered_h"][0])
    if span < 0.35 or out["field_covered_h"][1] < 0.4:
        n.append(f"the star covers the field only from |h| = {out['field_covered_h'][0]:.2f} to {out['field_covered_h'][1]:.2f} (1 = frame "
                 "corner): the wavefront at the star is measured, its split into terms that grow with the field and those "
                 "that don't is mostly assumed, and values elsewhere in the field are extrapolated")
    if not fixed:
        n.append("the Airy radius was fitted; give the NA (with the pixel size) to fix it: a larger diffraction blur looks much "
                 "like a smaller one with some defocus and spherical")
    if info["partially_coherent"] and not info["sigma_given"]:
        n.append(f"the star darkens toward its center, so it is lit through a condenser: its aperture was fitted too "
                 f"({100 * out['condenser_ratio']:.0f} % of the objective's); give --condenser-na if known")
    if D.demosaiced:
        n.append("a color camera: the blur of its color interpolation is taken out (as bilinear)")
    if out["misfit"] > 1.6:
        n.append(f"the model misses the measured transfer by {out['misfit']:.1f} x its expected error: something else blurs or "
                 "sharpens the image (image processing, vibration, higher-order aberrations); take the terms as a rough guide")
    return n


# --------------------------------------------------------------------------------------------------
# figure
# --------------------------------------------------------------------------------------------------

COLORS = ("#257de0", "#f47230", "#00b894", "#f2a600")
INK, MUTED = "#191919", "#666666"


def psf_image(loc, airy, bands, half, n=161, color=0.0):
    """The point spread function (incoherent) over ± half px, for local terms loc; its peak relative to a perfect lens's."""
    x = np.linspace(-half, half, n)
    j = (np.arange(96) + 0.5) / 48 - 1
    X, Y = np.meshgrid(j, j)
    m = np.hypot(X, Y) <= 1
    B = _basis(X.ravel()[None], Y.ravel()[None])[0]
    out, best = 0.0, 0.0
    for b in bands:
        W = (np.asarray(loc) @ B).reshape(X.shape) + color * 5.5 * (b - np.mean(bands)) * (X * X + Y * Y)
        E = np.where(m, np.exp(2j * np.pi * W / b), 0)
        k = 0.61 / (airy * b)                                                     # pupil radius, cycles/px
        F = np.exp(-2j * np.pi * k * np.outer(x, j))
        with np.errstate(all="ignore"):
            out = out + np.abs(F @ E @ F.T) ** 2 / b ** 2
        best += m.sum() ** 2 / b ** 2
    return x, out / best


def wavefront_map(loc, n=121):
    """W over the pupil without piston and tilt; NaN outside."""
    j = np.linspace(-1, 1, n)
    X, Y = np.meshgrid(j, j)
    m = X * X + Y * Y <= 1
    w = np.einsum("j,jk->k", np.asarray(loc, float), _basis(X[m][None], Y[m][None])[0])
    A = np.stack([np.ones(m.sum()), X[m], Y[m]], 1)
    with np.errstate(all="ignore"):
        w = w - A @ np.linalg.lstsq(A, w, rcond=None)[0]
    out = np.full(X.shape, np.nan)
    out[m] = w
    return out


def draw_maps(fig, cells, W, spots):
    """The wavefront at field points (name, h), one axes each, on one color scale."""
    maps = [wavefront_map(local_matrix([h])[0] @ W) for _, h in spots]
    v = max(0.05, max(float(np.nanmax(np.abs(m))) for m in maps))
    for c, m, (name, h) in zip(cells, maps, spots):
        ax = fig.add_subplot(c)
        im = ax.imshow(m, cmap="RdBu_r", vmin=-v, vmax=v, extent=[-1, 1, 1, -1])
        ax.set_title(f"wavefront, {name}\nRMS {rms_at(W, h):.3f} waves", fontsize=9, color=INK)
        ax.set_xticks([])
        ax.set_yticks([])
        for s in ax.spines.values():
            s.set_visible(False)
    fig.colorbar(im, ax=ax, fraction=0.046, label="waves")


def coefficient_lines(W, tilt=True):
    L = [f"  {n:17s} {t.split('_')[0]}  {v:+.3f}" for n, t, v in zip(("defocus", "spherical", "coma", "astigmatism", "field curvature"), TERMS, W)]
    if tilt:
        L.append(f"  focus tilt        x {W[5]:+.3f}  y {W[6]:+.3f}")
    L.append(f"  on-axis coma      x {W[7]:+.3f}  y {W[8]:+.3f}")
    L.append(f"  on-axis astigm.   0° {W[9]:+.3f}  45° {W[10]:+.3f}")
    L.append(f"  on-axis trefoil   x {W[11]:+.3f}  y {W[12]:+.3f}")
    L += ["next order (RMS waves)", f"  astigmatism       0° {W[13]:+.3f}  45° {W[14]:+.3f}", f"  spherical         {W[15]:+.3f}",
          f"  coma              x {W[16]:+.3f}  y {W[17]:+.3f}"]
    return L


def draw_aberrations(img, g, res, ab, title, path):
    import textwrap

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.gridspec import GridSpec
    D, x, W, bands = ab["_data"], ab["_x"], ab["_W"], ab["_bands"]
    airy = math.exp(x[NW])
    H, Wd = img.shape
    fig = plt.figure(figsize=(16, 10.2))
    gs = GridSpec(3, 12, figure=fig, height_ratios=[1.15, 1, 1], hspace=0.5, wspace=0.9)
    ax = fig.add_subplot(gs[0, 0:4])
    st = max(1, max(H, Wd) // 1200)
    lo, hi = np.percentile(img[::4, ::4], (0.5, 99.5))
    ax.imshow(img[::st, ::st], cmap="gray", vmin=lo, vmax=hi, extent=[0, Wd, H, 0])
    n1 = D.n == 1
    ax.plot(D.xy[n1, 0], D.xy[n1, 1], ".", ms=2.2, color=COLORS[1], label="where the transfer is measured")
    ax.plot([(Wd - 1) / 2], [(H - 1) / 2], "+", ms=11, mew=1.6, color=COLORS[0], label="frame center (h = 0)")
    ax.set_xlim(0, Wd)
    ax.set_ylim(H, 0)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.legend(fontsize=7, loc="lower right")
    ax.set_title("the star in the field", fontsize=10, color=INK)

    # measured against fitted: MTF and sideways shift in four directions
    nu = x[NW + 4:]
    fit = np.exp(1j * (D.G @ nu[1:])) * math.exp(nu[0])
    z = D.z / fit                                                                 # without the geometry's part
    f = np.linspace(0.004, float(D.f.max()), 120)
    loc0 = local_matrix([D.h0])[0] @ W
    d_all = np.degrees(np.arctan2(D.ky, D.kx)) % 180
    axm, axs = fig.add_subplot(gs[0, 4:8]), fig.add_subplot(gs[0, 8:12])
    for i, d in enumerate((0, 45, 90, 135)):
        near = np.abs((d_all - d + 90) % 180 - 90) < 6
        axm.plot(D.f[near], np.abs(z[near]), "o", ms=3, color=COLORS[i], alpha=0.55, mew=0)
        sg = np.where(np.cos(np.arctan2(D.ky, D.kx) - math.radians(d)) > 0, 1, -1)
        ok = near & (np.abs(D.z) > 0.08)
        kx, ky = f * math.cos(math.radians(d)), f * math.sin(math.radians(d))
        m = transfer(kx, ky, np.repeat(loc0[None], len(f), 0), airy, x[NW + 2], bands) \
            * np.sinc(kx) * np.sinc(ky) * np.exp(-2 * np.pi ** 2 * x[NW + 1] * f * f)
        m = m * demosaic(kx, ky) if D.demosaiced else m
        axm.plot(f, np.abs(m), "-", lw=2, color=COLORS[i], label=f"{d}°")
        on = np.abs(m) > 0.05
        sh = -np.unwrap(np.angle(m)) / (2 * np.pi * f)                          # relative to the coarsest spokes
        axs.plot(f[on], (sh - sh[0])[on], "-", lw=2, color=COLORS[i], label=f"{d}°")
        axs.plot(D.f[ok], (-sg * np.angle(z * np.exp(2j * np.pi * sg * D.f * sh[0])) / (2 * np.pi * D.f))[ok], "o", ms=3, color=COLORS[i],
                 alpha=0.55, mew=0)
    f_c = (1 + min(1.0, x[NW + 2])) * 0.61 / airy
    if f_c < 1.05 * f[-1]:
        axm.axvline(f_c, color=MUTED, lw=0.8, ls=":")
        axm.text(f_c, 0.98, " cutoff", fontsize=7, color=MUTED, va="top")
    axm.set_title("MTF: measured (dots) and fitted (lines)", fontsize=10, color=INK)
    axm.set_ylabel("MTF" if ab["condenser_ratio"] is None else "contrast transfer", color=MUTED)
    axs.set_title("sideways shift against coarse spokes (coma)", fontsize=10, color=INK)
    axs.set_ylabel("shift, px", color=MUTED)
    lim = np.nanpercentile(np.abs(np.concatenate([ln.get_ydata() for ln in axs.lines] or [[0.1]])), 98) * 1.3 + 0.02
    axs.set_ylim(-lim, lim)
    for q in (axm, axs):
        q.set_xlabel("cycles / px", color=MUTED)
        q.grid(alpha=0.2)
        q.legend(fontsize=7, title="across the spokes", title_fontsize=7)
        q.spines[["top", "right"]].set_visible(False)

    c = math.sqrt(0.5)
    draw_maps(fig, [gs[1, 0:3], gs[1, 3:6], gs[1, 6:9]], W, [("at the star", tuple(D.h0)), ("frame center", (0, 0)), ("frame corner", (c, c))])
    ax = fig.add_subplot(gs[1, 9:12])
    half = max(4 * airy, 2.5 * airy * (1 + 2 * ab["wavefront_at_star"]["rms_waves"] * 6))
    xs, P = psf_image(local_matrix([D.h0])[0] @ W, airy, bands, half, color=x[NW + 3])
    X, Y = np.meshgrid(xs, xs)
    cx, cy = (P * X).sum() / P.sum(), (P * Y).sum() / P.sum()                      # (coma moves it; the image has no zero)
    ax.imshow(P ** 0.5, cmap="Blues_r", extent=[-half - cx, half - cx, half - cy, -half - cy])
    ax.set_xlim(-0.75 * half, 0.75 * half)
    ax.set_ylim(0.75 * half, -0.75 * half)
    ax.add_patch(plt.Circle((0, 0), airy, fill=False, ec=COLORS[1], lw=1))
    ax.set_title(f"PSF at the star (square root)\npeak {P.max():.2f} of a perfect lens's; ring: Airy radius", fontsize=9, color=INK)
    ax.set_xlabel("px", color=MUTED)

    ax = fig.add_subplot(gs[2, 0:4])
    hr = np.linspace(0, 1, 41)
    u = np.array([Wd, H]) / math.hypot(Wd, H)
    for lab, dr, ls in (("toward the corner", u, "-"), ("along x", np.array([1.0, 0]), "--"), ("along y", np.array([0, 1.0]), ":")):
        ax.plot(hr, [rms_at(W, dr * t) for t in hr], ls, color=INK, lw=1.6, label=lab)
    a, b = ab["field_covered_h"]
    ax.axvspan(a, min(b, 1), color="#cce3fd", zorder=0, lw=0)
    ax.axhline(0.0716, color=COLORS[2], lw=1)
    ax.text(0.99, 0.0716, "Strehl 0.8", color=MUTED, fontsize=7, va="bottom", ha="right")
    ax.plot([float(np.hypot(*D.h0))], [ab["wavefront_at_star"]["rms_waves"]], "o", ms=8, color=COLORS[1], mec="w", label="at the star")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, None)
    ax.set_xlabel("field |h| (shaded: covered by the star)", color=MUTED)
    ax.set_ylabel("RMS wavefront, waves", color=MUTED)
    ax.legend(fontsize=7)
    ax.grid(alpha=0.2)
    ax.spines[["top", "right"]].set_visible(False)

    axT = fig.add_subplot(gs[2, 4:12])
    axT.axis("off")
    zs, zu = ab["wavefront_at_star"]["zernike_rms_waves"], ab["wavefront_at_star"]["uncertainty_rms_waves"]
    left = [f"At the star: RMS {ab['wavefront_at_star']['rms_waves']:.3f} waves, Strehl {ab['wavefront_at_star']['strehl']:.2f}"]
    left += [f"  {n:19s} {v:+.3f} ± {zu[n]:.3f}" for n, v in zs.items()]
    left += ["", f"Airy radius {airy:.2f} px ({'given' if ab['airy_radius_fixed'] else 'fitted'})"]
    if ab["condenser_ratio"] is not None:
        left.append(f"condenser / objective NA {ab['condenser_ratio']:.2f}")
    if ab["axial_color_waves_per_0.1um"] is not None:
        left.append(f"axial color {ab['axial_color_waves_per_0.1um']:+.2f} waves / 0.1 µm")
    axT.text(0, 1, "\n".join(left), va="top", family="monospace", fontsize=8, color=INK)
    axT.text(0.36, 1, "\n".join(["Seidel coefficients (waves at 0.55 µm)"] + coefficient_lines(W)), va="top", family="monospace", fontsize=8, color=INK)
    axT.text(0.70, 1, "\n".join("• " + textwrap.fill(n, 46, subsequent_indent="  ") for n in ab["notes"]), va="top", fontsize=7.5, color=MUTED)
    fig.suptitle(f"{title}: aberrations from the star", fontsize=12, color=INK)
    fig.savefig(path, dpi=100, bbox_inches="tight")
    plt.close(fig)
