"""
One wavefront for all the images there are: a sector star, a USAF slide, a grid, or any one or two of them.

The microscope has one wavefront W(rho; h) (the terms of ../Sector_star_reader/star_aberrations.py: defocus, spherical, coma,
astigmatism, field curvature, focus tilt, on-axis coma, astigmatism and trefoil, and the next order), one Airy radius, one
condenser and one axial color. The images differ in what a change of slides changes: the focus and the tilt of the slide, a
little extra blur, and what belongs to the target itself. So the fit has

    the wavefront of the first image, the Airy radius, condenser ratio and axial color      common to all images
    refocus and tilt against the first image, extra blur                                    one set per image
    contrast, rotation, tilt and center of the star; how much too wide the bars, dots or lines are   one set per target
    gain, background and a small shift, stretch and turn of every patch                     one set per patch

and every image adds what it knows: the star its complex transfer function at one place of the field, in all directions and
up to the cutoff; the USAF slide and the grid patches of a known object, the bars where they lie, the grid all over the field.
"""
from __future__ import annotations

import math
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import grid_patches as GP  # noqa: F401  (sets the paths)
import usaf_aberrations as UA
import star_aberrations as SA

NW, NLOW = SA.NW, SA.NLOW
REFOCUS, RETILT = 0.5, 0.3            # how far focus and slide tilt tend to move between two images, waves
PATCH_READINGS = 60                   # a patch counts as so many independent readings (its pixels' errors are not independent)
NO_GRID_READINGS = 15                 # ... and so many without a grid: the slide's bars lie close together and share their errors
NO_GRID_FIELD, NO_GRID_TILT = 0.25, 0.5   # without a grid, what changes over the field (coma, astigmatism, field curvature; tilt) is held to
#                                     this share of its usual spread. The bars see little of the field, and any error there, of either
#                                     sign, blurs the corners: left free, it made the MTF toward them read 15-25 % too low
STAR_WEIGHT = 1 / SA.UNC_SCALE ** 2   # the star's points understate their errors: weighed down by as much
SAME = 0.02                           # waves RMS: answers closer than this are one
TIE = 0.01                            # two answers whose costs differ by less than this share fit equally well
WIDTH_PRIOR = 0.5                     # px: how far off the measured size of the dots or lines may be
STAR_FIELD = 1.0                      # waves: how far the star may be off in what changes over the field (see star_part)
STEP = dict(W=0.0025, a=0.01, v=0.02, s=-0.02, c=0.02, d=0.02, e=0.05)


class Image:
    """One image in the fit. kind: star, usaf or grid. data: StarData, or a list of patches. k: its pixels per pixel of the
    first image (another binning)."""

    def __init__(self, kind, data, core_px=None, k=1.0, demosaiced=False):
        self.kind, self.data, self.core, self.k, self.demosaiced = kind, data, core_px, k, demosaiced


class Fit:
    def __init__(self, images, bands, airy=None, sigma=None, sigma_free=True, blurred=False, threads=None, v_star=None, color_free=True):
        """images: the first is the reference. airy: the Airy radius in its pixels at 0.55 um, if known. sigma: the condenser ratio
        (known, or a guess if sigma_free)."""
        self.exact = False
        self.rival = None                                             # how far off another answer is that fits as well, if there is one
        self.im, self.bands, self.threads = images, bands, threads or min(4, os.cpu_count() or 1)
        n = len(images)
        self.P = [(j, p) for j, im in enumerate(images) if im.kind != "star" for p in im.data]
        self.star = next((j for j, im in enumerate(images) if im.kind == "star"), None)
        self.grid = next((j for j, im in enumerate(images) if im.kind == "grid"), None)
        c = NW
        self.i_r, c = c, c + 3 * (n - 1)
        self.i_a, self.i_s, self.i_c, c = c, c + 1, c + 2, c + 3
        self.i_v, c = c, c + n
        self.i_nu, c = c, c + (SA.NN if self.star is not None else 0)
        self.i_l, c = c, c + (3 if self.star is not None and self.P else 0)
        self.i_e, c = c, c + n                                        # (the star's is not used)
        self.i_d, self.size = c, c + 2 * len(self.P)
        cores = [im.core / im.k for im in images if im.core]
        a0 = airy or max(0.6, (min(cores) if cores else 1.0) / 0.42)
        self.blur = max(1.0, 0.61 * (max(cores) if cores else 0.0) / a0)
        b = self.blur
        free = np.ones(self.size, bool)
        if self.star is None:
            free[NLOW:NW] = False                                    # (the next order: only a star tells it)
        free[self.i_a], free[self.i_s] = airy is None, sigma_free
        free[self.i_c] = len(bands) > 1 and color_free
        pr, mu = np.zeros(self.size), np.zeros(self.size)
        pr[:NW] = 1 / (SA.PRIOR * np.r_[b, b, np.ones(NW - 2) * math.sqrt(b)])
        if self.grid is None:
            pr[2:5] /= NO_GRID_FIELD
            pr[5:7] /= NO_GRID_TILT
        for j in range(n - 1):
            pr[self.i_r + 3 * j:self.i_r + 3 * j + 3] = 1 / (REFOCUS * b), 1 / RETILT, 1 / RETILT
        pr[self.i_a], mu[self.i_a] = 1.0, math.log(a0)
        pr[self.i_s], mu[self.i_s] = 1 / 0.15, sigma if sigma else 1.0
        pr[self.i_c] = 1 / SA.COLOR_PRIOR
        for j, im in enumerate(images):
            extra = 0.3 if im.demosaiced and im.kind != "star" else 0.0
            wide = blurred if im.kind == "star" else b > 1.6
            mu[self.i_v + j] = (0.0 if wide else SA.PIXEL_V) + extra
            pr[self.i_v + j] = 1 / max(1.0, (im.core or 1.0) ** 2) if wide else 1 / (0.3 if extra else SA.PIXEL_V_PRIOR)
            if im.kind == "star" and v_star is not None:             # (the star's own fit held it)
                free[self.i_v + j], mu[self.i_v + j] = v_star[1], v_star[0] if not v_star[1] else mu[self.i_v + j]
        if self.star is not None:
            pr[self.i_nu:self.i_nu + SA.NN] = 1 / SA.NUIS_PRIOR
        pr[self.i_l:self.i_e] = 1 / STAR_FIELD
        pr[self.i_e:self.i_d] = 1 / WIDTH_PRIOR
        for j, im in enumerate(images):
            if im.kind == "star" or str(im.data[0]["m"]["around_element"]).startswith("checker"):
                free[self.i_e + j] = False
        pr[self.i_d:] = 0.5
        self.free, self.prior, self.mu = free, pr, mu
        self.w = np.ones(len(self.P))
        self.pool = ThreadPoolExecutor(self.threads) if self.threads > 1 else None

    def map(self, f, items):
        return list(self.pool.map(f, items)) if self.pool else [f(q) for q in items]

    # -- the model ---------------------------------------------------------------------------------------------------
    def W(self, x, j):
        """The wavefront of image j."""
        w = np.array(x[:NW])
        if j:
            w[[0, 5, 6]] += x[self.i_r + 3 * (j - 1):self.i_r + 3 * j]
        return w

    def patch(self, i, x, quick=None):
        """Residuals of patch i in units of its noise, with the best gain, background and small changes of its geometry. quick, for
        derivatives: the PSF at the patch's middle only, and in the middle wavelength; "color": in all of them."""
        j, p = self.P[i]
        F, sel = p["F"], p["sel"]
        a = math.exp(x[self.i_a]) * self.im[j].k
        v = max(0.0, x[self.i_v + j])
        d = x[self.i_d + 2 * i:self.i_d + 2 * i + 2]
        w = self.W(x, j)
        bands = self.bands if quick in (None, "color") else (float(np.mean(self.bands)),)
        gen = UA.SeidelPSF(F["s"], F["R"], bands, x[self.i_s], x[self.i_c])
        gc = gen.kernel(a, w, p["h"], d, v)
        if p["corners"] is None or quick is not None:
            m = F["op"].fwd(gc)
        else:
            m = 0.0
            for hc, wc in p["corners"]:
                m = m + wc * F["op"].fwd(gen.kernel(a, w, hc, d, v))
        m = m.ravel()[sel]
        warp = [op.fwd(gc).ravel()[sel] for op in p["warp"]]          # (of this very PSF: kept from another, they lead the fit astray)
        m = m + x[self.i_e + j] * warp[3]                             # (one error of the width for the whole target)
        warp = warp[:3]
        yv = F["y"].ravel()[sel]
        Hp, Wp = F["y"].shape
        yy, xx = np.divmod(sel, Wp)
        u, q = (xx - Wp / 2) / Wp, (yy - Hp / 2) / Hp
        A = np.stack([m, m * u, m * q] + warp + [np.ones_like(m), u, q], 1)
        G = A.T @ A
        c = np.linalg.solve(G + 1e-9 * np.trace(G) / len(G) * np.eye(len(G)), A.T @ yv)
        return (yv - A @ c) / p["noise"]

    def star_part(self, x, jac):
        """Residuals of the star. It shows low frequencies at its rim and high ones near its center, so what the model has wrong
        at some frequencies looks to it like a change over the field. Next to images that do cover the field it keeps its own
        coma, astigmatism and field curvature beside the common ones, and tells only what the lens does where it lies."""
        j = self.star
        nu = x[self.i_nu:self.i_nu + SA.NN]
        W = self.W(x, j)
        if self.P:
            W[2:5] += x[self.i_l:self.i_l + 3]
        return SA.star_residual(self.im[j].data, W, x[self.i_a] + math.log(self.im[j].k), x[self.i_v + j], x[self.i_s], x[self.i_c], nu,
                                self.bands, jac=jac)

    def weigh(self, x):
        """Every patch as PATCH_READINGS readings, whose error is what the model now leaves there."""
        r = self.map(lambda i: self.patch(i, x), range(len(self.P)))
        self.w = np.array([math.sqrt((NO_GRID_READINGS if self.grid is None else PATCH_READINGS) / len(q)) / max(1.4826 * float(np.median(np.abs(q))), 0.3) for q in r])
        return float(np.mean([math.sqrt(float(np.mean(np.minimum(np.abs(q), 6) ** 2))) for q in r])) if r else 0.0

    @staticmethod
    def rho(r, c=3.0):
        return 2 * c * c * (np.sqrt(1 + (r / c) ** 2) - 1)

    def cost(self, x):
        c = 0.5 * STAR_WEIGHT * float(np.sum(self.rho(self.star_part(x, False)))) if self.star is not None else 0.0
        c += 0.5 * sum(self.map(lambda i: float(np.sum((self.patch(i, x) * self.w[i]) ** 2)), range(len(self.P))))
        return c + 0.5 * float(np.sum(((x - self.mu) * self.prior)[self.free] ** 2))

    def blocks(self, x):
        """Per image, its residuals and their derivatives (a patch's pixels compressed to as many rows as parameters)."""
        out = [[] for _ in self.im]
        if self.star is not None:
            j = self.star
            r, Js = self.star_part(x, True)
            J = np.zeros((len(r), self.size))
            J[:, :NW] = Js[:, :NW]
            if j:
                s = self.i_r + 3 * (j - 1)
                J[:, s:s + 3] = Js[:, [0, 5, 6]]
            J[:, self.i_a], J[:, self.i_v + j], J[:, self.i_s], J[:, self.i_c] = Js[:, NW], Js[:, NW + 1], Js[:, NW + 2], Js[:, NW + 3]
            J[:, self.i_nu:self.i_nu + SA.NN] = Js[:, NW + 4:]
            if self.P:
                J[:, self.i_l:self.i_l + 3] = Js[:, 2:5]
            wt = np.tile((1 + ((r[:len(r) // 2] ** 2 + r[len(r) // 2:] ** 2) / 18.0)) ** -0.25, 2) * math.sqrt(STAR_WEIGHT)
            out[j].append((r * wt, J * wt[:, None]))

        def one(i):
            j, _ = self.P[i]
            full, q0 = self.patch(i, x) * self.w[i], None if self.exact else "middle"
            r0 = full if self.exact else self.patch(i, x, q0) * self.w[i]
            J = np.zeros((len(r0), self.size))
            s = self.i_d + 2 * i
            todo = [(q, STEP["W"]) for q in range(NW)]
            todo += [(self.i_a, STEP["a"]), (self.i_v + j, STEP["v"]), (self.i_s, STEP["s"]), (self.i_c, STEP["c"]),
                     (s, STEP["d"]), (s + 1, STEP["d"]), (self.i_e + j, STEP["e"])]
            for q, e in todo:
                if not self.free[q]:
                    continue
                x1 = x.copy()
                x1[q] += e
                if q == self.i_c and not self.exact:                  # (axial color is a difference between wavelengths)
                    J[:, q] = (self.patch(i, x1, "color") - self.patch(i, x, "color")) * self.w[i] / e
                    continue
                J[:, q] = (self.patch(i, x1, q0) * self.w[i] - r0) / e
            if j:
                t = self.i_r + 3 * (j - 1)
                J[:, t:t + 3] = J[:, [0, 5, 6]]
            use = np.flatnonzero(np.any(J != 0, 0))
            rr = np.linalg.qr(np.column_stack([J[:, use], full]), mode="r")
            C = np.zeros((rr.shape[0], self.size))
            C[:, use] = rr[:, :-1]
            return j, (rr[:, -1], C)
        for j, b in self.map(one, range(len(self.P))):
            out[j].append(b)
        return out

    def solve(self, x, iters, log=None):
        """Levenberg-Marquardt. Leaves the information every image brought (J'J) in self.info."""
        x = x.copy()
        fr = np.flatnonzero(self.free)
        p = self.prior[fr]
        c, lam = self.cost(x), 1e-2
        for it in range(iters):
            B = self.blocks(x)
            self.info = [sum((J[:, fr].T @ J[:, fr] for _, J in b), np.zeros((len(fr), len(fr)))) for b in B]
            A = sum(self.info) + np.diag(p ** 2)
            g = sum((J[:, fr].T @ r for b in B for r, J in b), np.zeros(len(fr))) + p ** 2 * (x - self.mu)[fr]
            gain = 0.0
            for _ in range(6):
                x1 = x.copy()
                x1[fr] -= np.linalg.solve(A + lam * np.diag(np.diag(A)), g)
                v = slice(self.i_v, self.i_v + len(self.im))
                x1[v] = np.maximum(x1[v], 0)
                x1[self.i_s] = np.clip(x1[self.i_s], 0.25, 1.0)
                x1[self.i_a] = np.clip(x1[self.i_a], math.log(0.25), math.log(60))
                c1 = self.cost(x1)
                if c1 < c:
                    gain = c - c1
                    x, c, lam = x1, c1, lam / 5
                    break
                lam *= 6
            if log:
                log(f"    step {it + 1}: cost {c:.1f}")
            if gain < 1e-3 * c:
                break
        self.A = A
        return x, c

    def cov(self, without=None):
        """Covariance of the free parameters; without: as if that image were not there."""
        A = np.diag(self.prior[self.free] ** 2) + sum((q for j, q in enumerate(self.info) if j != without), 0.0 * self.A)
        return np.linalg.pinv(A)

    def starts(self, x_star=None):
        x = self.mu.copy()
        b = self.blur
        if x_star is not None:                                       # the star's own answer, and the other images focused on either side
            x[:NW] = x_star[:NW]
            x[self.i_a], x[self.i_v], x[self.i_s], x[self.i_c] = x_star[NW], x_star[NW + 1], x_star[NW + 2], x_star[NW + 3]
            x[self.i_nu:self.i_nu + SA.NN] = x_star[NW + 4:]
            n = len(self.im) - 1
            out = []
            for d in ([(0.0,) * n] + [tuple(s * 0.3 * b if i == j else 0.0 for i in range(n)) for j in range(n) for s in (1, -1)]):
                y = x.copy()
                y[self.i_r:self.i_r + 3 * n:3] = d
                out.append(y)
            return out
        out = []
        # nothing known: some defocus of either sign with the rest at rest, the same as spherical, and (unknown Airy radius) a smaller one
        for a in ((0.0,) if not self.free[self.i_a] else (0.0, math.log(0.65), math.log(0.4))):
            bb = b * math.exp(-a)
            for w0, w4 in ((0.3 * bb, 0.0), (-0.3 * bb, 0.0), (0.9 * bb, 0.0)) if a == 0 else ((0.5 * bb, 0.0), (1.0 * bb, 0.0)):
                y = x.copy()
                y[0], y[1], y[self.i_a] = w0, w4, x[self.i_a] + a
                out.append(y)
        return out

    def misfit(self, x, j=None):
        """How far the patches (of image j) are from the model, in units of their noise."""
        i = [i for i, (q, _) in enumerate(self.P) if j is None or q == j]
        return float(np.mean([math.sqrt(float(np.mean(np.minimum(np.abs(r), 6) ** 2))) for r in self.map(lambda k: self.patch(k, x), i)]))

    def rough(self, x, iters):
        """A few steps, every patch counting the same."""
        self.weigh(x)
        self.w[:] = np.median(self.w)
        return self.solve(x, iters)[0]

    def thin(self, on):
        """A third of the pixels does for the search."""
        if on:
            self.kept = [p["sel"] for _, p in self.P]
            for _, p in self.P:
                p["sel"] = p["sel"][::3] if len(p["sel"]) > 900 else p["sel"]
        else:
            for (_, p), k in zip(self.P, self.kept):
                p["sel"] = k

    def join(self, x, log=None):
        """From the star's answer: the other images one after the other, each focused on either side of the star."""
        for j in range(1, len(self.im)):
            best = None
            for d in (0.0, 0.3 * self.blur, -0.3 * self.blur):
                y = x.copy()
                y[self.i_r + 3 * (j - 1)] = d
                y = self.rough(y, 2)
                m = self.misfit(y, j)
                if best is None or m < 0.99 * best[0]:
                    best = (m, y)
                if log:
                    log(f"    {self.im[j].kind} refocused by {d:+.2f}: {m:.3f}")
            x = best[1]
        return x

    def from_field(self, x_star, log=None):
        """From the answer of the images that cover the field, without the star, whose own answer says little about the field
        beyond itself and may lead the fit astray there."""
        sub = Fit(self.im[1:], self.bands, math.exp(x_star[NW]) if not self.free[self.i_a] else None, float(x_star[NW + 2]), bool(self.free[self.i_s]), threads=self.threads,
                  color_free=bool(self.free[self.i_c]))
        sub.pool, z = self.pool, None
        z = sub.search(log)
        out = []
        x = self.starts(x_star)[0]
        for d in (0.0, 0.3, -0.3):                                    # the star's focus against theirs
            y = x.copy()
            y[:NLOW], y[NLOW:NW] = z[:NLOW], 0.0
            y[0] -= d
            y[self.i_r] = d
            for j in range(2, len(self.im)):
                y[self.i_r + 3 * (j - 1):self.i_r + 3 * j] = z[sub.i_r + 3 * (j - 2):sub.i_r + 3 * (j - 1)]
                y[self.i_r + 3 * (j - 1)] += d
            for a, b in ((self.i_s, sub.i_s), (self.i_c, sub.i_c)):
                y[a] = z[b]
            y[self.i_e + 1:self.i_d] = z[sub.i_e:sub.i_d]
            y[self.i_v + 1:self.i_v + len(self.im)] = z[sub.i_v:sub.i_v + len(sub.im)]
            y[self.i_d:] = z[sub.i_d:]
            out.append(y)
        return out

    def search(self, log=None):
        """Without a star: from several starts, a few steps each."""
        done = []
        for x in self.starts():
            x = self.rough(x, 4)
            done.append((self.misfit(x), x))
            if log:
                log(f"    start: {done[-1][0]:.3f}, W {np.round(x[:5], 2)}")
        done.sort(key=lambda t: t[0])
        # with two images, the second may be focused on the other side of the first
        if len(self.im) > 1:
            x = done[0][1].copy()
            x[self.i_r] = -2 * x[0] - x[self.i_r]
            x = self.rough(x, 4)
            m = self.misfit(x)
            done.insert(0 if m < 0.99 * done[0][0] else 1, (m, x))
        return done[0][1]

    def finish(self, x, log=None):
        self.exact = True                                             # (the search does with derivatives from the patches' middles)
        for n in (5, 4):
            self.weigh(x)
            x, c = self.solve(x, n, log)
        return x, c

    @staticmethod
    def apart(x, y):
        """How far two answers' wavefronts are apart over the field (waves RMS), whichever way the common sign was taken."""
        L = SA.local_matrix(np.array([(a, b) for a in (-0.7, 0, 0.7) for b in (-0.5, 0, 0.5)]))
        a, b = (np.array([SA.zernike(M @ q[:NW]) for M in L]) for q in (x, y))
        return min(math.sqrt(np.mean(np.sum((a - s * b) ** 2, 1))) for s in (1, SA.FLIP))

    def better(self, x, y, log=None):
        """Both answers fitted to the end, and the one that explains the images better, by the same weights."""
        done = []
        for q in (x, y):
            q, _ = self.finish(q)
            A, info = self.A, self.info
            self.weigh(q)
            done.append((q, A, info, self.w.copy()))
        self.w = np.maximum(done[0][3], done[1][3])
        c = [self.cost(d[0]) for d in done]
        if log:
            log(f"    to the end: cost {c[0]:.1f} from the star, {c[1]:.1f} from the field")
        k = int(c[1] < c[0])
        d = self.apart(done[0][0], done[1][0])
        if abs(c[1] - c[0]) < TIE * min(c) and d > 0.05:
            self.rival = d
        q, self.A, self.info, self.w = done[k]
        return q, c[k]

    def run(self, x_star=None, log=None):
        """The fit from several starts (few steps each), then the best to the end."""
        self.thin(True)
        if x_star is None:
            x = self.search(log)
        elif len(self.im) == 1:
            x = self.starts(x_star)[0]
        else:
            x = self.join(self.starts(x_star)[0], log)
            # both ways in are judged by one measure: the cost with the same weights
            self.weigh(x)
            w = np.full(len(self.w), np.median(self.w))
            self.w = w.copy()
            x, c = self.solve(x, 4)
            y, cy = None, math.inf
            for q in self.from_field(x_star, log):
                self.w = w.copy()
                q, cq = self.solve(q, 4)
                if log:
                    log(f"    from the field: cost {cq:.1f}, from the star {c:.1f}")
                if cq < cy:
                    y, cy = q, cq
            if self.apart(x, y) > SAME:                                # these few steps can't tell which is better: both to the end
                self.thin(False)
                return self.better(x, y, log)
            x = x if c <= cy else y
        self.thin(False)
        x, c = self.finish(x, log)
        if not self.P:
            x, c = self.solve(x, 3, log)
        return x, c


def share(fit, terms):
    """How much of what is known about these parameters (positions in x) came from each image, and how much was assumed:
    shares of the information, 0 to 1."""
    fr = np.flatnonzero(fit.free)
    pos = {q: i for i, q in enumerate(fr)}
    out = {}
    for t in terms:
        if t not in pos:
            out[t] = [0.0] * len(fit.im) + [1.0]
            continue
        i = pos[t]
        v = [float(q[i, i]) for q in fit.info] + [float(fit.prior[t] ** 2)]
        out[t] = [a / max(sum(v), 1e-30) for a in v]
    return out
