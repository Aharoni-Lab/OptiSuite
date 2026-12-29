"""
One analysis from two images of the same microscope: a USAF 1951 slide and a sector star.

Each target knows what the other doesn't:

  USAF slide     absolute scale: its elements have known sizes, so it gives the pixel size at the sample, and the
                 resolution in lp/mm. Its bars lie all over the field, so it shows how the aberrations change across it.
                 But only two directions, a few frequencies, and a slide that ends at group 7 (228 lp/mm).
  Sector star    every direction and every frequency up to the cutoff, with the contrast on an absolute scale, so the
                 MTF, the diffraction limit and the wavefront at one place are measured far better. But no scale: a star
                 looks the same at any magnification.

So the two are read together:

  1. The USAF slide is read (../USAF_reader), which gives the pixel size. With it the star's MTF comes in
     lp/mm, and the NA (--na) gives the diffraction limit in pixels.
  2. The star is read (../Sector_star_reader), and its MTF predicts the contrast of every element of the USAF slide. Where
     prediction and measurement agree, both are right; where they don't, the images were not taken the same way (focus,
     illumination, camera settings), or one was misread. The star also tells the resolution limit when the slide's
     finest element is still resolved.
  3. One wavefront is fitted to both images at once: W(ρ; h) of usaf_aberrations.py and star_aberrations.py, with the
     same Airy radius, spherical, coma, astigmatism, field curvature, light and axial color, and a focus (and slide
     tilt) of its own for each image, since swapping the slides moves it. The star pins down the wavefront at its place; the
     bars, spread over the frame, tell how it changes from there.

    python combined_reader.py usaf.png star.png --na 0.3
    python combined_reader.py usaf.png star.png --na 0.3 --wavelengths 0.53 --out results/

Both images: same objective, camera and binning, same frame (no cropping), slide and star each in focus as well as you can.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
import warnings
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
for d in ("Sector_star_reader", "USAF_registration_method", "USAF_reader"):
    if str(HERE.parent / d) not in sys.path:
        sys.path.insert(0, str(HERE.parent / d))
import star_aberrations as SA  # noqa: E402
import star_reader as SR  # noqa: E402
import usaf_aberrations as UA  # noqa: E402
import usaf_registration_reader as UR  # noqa: E402
import read_usaf as U1  # noqa: E402

NW = SA.NW
REFOCUS = 0.5                 # how far the focus tends to move between the two images, waves of W020
RETILT = 0.3                  # ... and the slide's tilt
# The bars' pixels are many, but their errors are not independent (registration, printed bar widths, dust): taken as
# noise they would outweigh the star. A patch counts as this many independent readings
PATCH_READINGS = 60
# The star's points understate their errors for the same reason (star_aberrations.UNC_SCALE): their weight is lowered by as much
STAR_WEIGHT = 1 / SA.UNC_SCALE ** 2
SCALE_COST = 1.4                       # a pixel size that fits the star at most this much worse is as good as another


# --------------------------------------------------------------------------------------------------
# the star's MTF against the USAF bars
# --------------------------------------------------------------------------------------------------

def bar_contrast(mtf, f, freq):
    """Michelson contrast of the middle of a three-bar element of f cycles/px, over that of a very coarse one, through an
    MTF given on freq (NaN: not measured)."""
    w = 0.5 / f                                                        # a bar's width, px
    k = np.linspace(0, freq[-1], 1500)
    ok = np.isfinite(mtf)
    if not ok.any() or f > freq[ok][-1]:
        return float("nan")
    m = np.interp(k, freq[ok], mtf[ok])                                # (held at its last value beyond, which is about 0)
    spec = np.sinc(k * w) * w * (1 + 2 * np.cos(2 * np.pi * k * 2 * w)) * m
    prof = lambda x: 2 * np.trapz(spec * np.cos(2 * np.pi * k * x), k)  # noqa: E731
    bars, gaps = (2 * prof(2 * w) + prof(0.0)) / 3, prof(w)
    return float((bars - gaps) / max(bars + gaps, 1e-9))


def drop_misplaced(res, pf):
    """Bar sets that are not the size their element should be (placed on a neighbor) say nothing about it."""
    for n in res["bar_sets_of_another_size"]:
        pf.fits[n].how = "unlocated"
        for r in res["elements"]:
            if n[:-1] == f"G{r['group'] - getattr(pf, 'goff', 0)}E{r['element']}":
                r[f"contrast_{n[-1]}"] = float("nan")
                r["located"] = False


def compare(rows, pf, star, contrast=0.2):
    """The USAF elements' contrast as the star's MTF predicts it, against what was measured. The dark level of the bars
    (stray light, camera offset) lowers their contrast at every frequency: one factor, from the coarse elements."""
    freq = np.array(star["freq"])
    dirs = np.array([[np.nan if v is None else v for v in c] for c in star["mtf_dir"]])
    mean = np.array([np.nan if v is None else v for v in star["mtf_mean"]])
    goff = getattr(pf, "goff", 0)
    out = []
    for r in rows:
        f = 0.5 / r["line_width_px"]
        if f > 0.5:
            continue
        e = {"element": f"G{r['group']}E{r['element']}", "lp_per_mm": r["lp_per_mm"], "cycles_per_px": round(f, 4)}
        for tag in "HV":
            M = np.array(pf.fits[f"G{r['group'] - goff}E{r['element']}{tag}"].M, float)[:2, :2]
            across = M @ (np.array([0.0, 1.0]) if tag == "H" else np.array([1.0, 0.0]))
            b = (math.degrees(math.atan2(across[1], across[0])) % 180) / 22.5
            i = int(b)
            c = (1 - b + i) * dirs[i % 8] + (b - i) * dirs[(i + 1) % 8]
            c = np.where(np.isfinite(c), c, mean)
            e[f"direction_{tag}"] = round(b * 22.5, 1)
            e[f"predicted_{tag}"] = bar_contrast(c, f, freq)
            e[f"measured_{tag}"] = float(r[f"contrast_{tag}"])
        out.append(e)
    # the common factor, from elements both show well
    q = [(e[f"measured_{t}"] / e[f"predicted_{t}"], e["cycles_per_px"]) for e in out for t in "HV"
         if np.isfinite(e[f"measured_{t}"]) and e[f"predicted_{t}"] > 0.5]
    scale = float(np.median([v for v, _ in q])) if len(q) >= 2 else 1.0
    diff = []
    for e in out:
        for t in "HV":
            e[f"predicted_{t}"] = None if not np.isfinite(e[f"predicted_{t}"]) else round(float(e[f"predicted_{t}"]) * scale, 4)
            m = e[f"measured_{t}"]
            e[f"measured_{t}"] = None if not np.isfinite(m) else round(m, 4)
            if e[f"predicted_{t}"] is not None and e[f"measured_{t}"] is not None:
                diff.append(e[f"measured_{t}"] - e[f"predicted_{t}"])
    passes = [e for e in out if all(e[f"predicted_{t}"] is not None and e[f"predicted_{t}"] >= contrast for t in "HV")]
    lim = passes[-1] if passes else None
    return {"elements": out, "contrast_scale": round(scale, 3),
            "difference_rms": round(float(np.sqrt(np.mean(np.square(diff)))), 4) if diff else None,
            "difference_mean": round(float(np.mean(diff)), 4) if diff else None, "compared": len(diff),
            "limit_predicted": lim["element"] if lim else None, "limit_predicted_lp_per_mm": lim["lp_per_mm"] if lim else None}


def limit_from_star(star, px_um, scale=1.0, contrast=0.2):
    """The finest bars (lp/mm) that would keep this contrast, from the star's MTF: also beyond the slide's last element."""
    freq = np.array(star["freq"])
    m = np.array([np.nan if v is None else v for v in star["mtf_mean"]])
    fs = np.arange(0.01, 0.5, 0.0025)
    c = np.array([bar_contrast(m, f, freq) for f in fs]) * scale
    ok = np.flatnonzero(np.isfinite(c))
    below = [i for i in ok if c[i] < contrast]
    if not below or below[0] == ok[0]:
        return None
    i = below[0]
    f = np.interp(contrast, [c[i], c[i - 1]], [fs[i], fs[i - 1]])
    return float(f * 1000 / px_um)


# --------------------------------------------------------------------------------------------------
# one wavefront for both images
# --------------------------------------------------------------------------------------------------

class Joint:
    """x = (W of the star image (NW), change of defocus and tilt to the USAF image (3), ln Airy radius, extra blur of
    the star, of the USAF image, condenser ratio, axial color, the star's nuisance terms, each patch's shift (2 n))."""

    def __init__(self, D, Q, bands, free, prior, mu):
        self.D, self.Q, self.bands = D, Q, bands
        self.P = Q["patches"]
        self.n = len(self.P)
        self.i_d, self.i_a = NW, NW + 3
        self.i_nu = NW + 8
        self.i_s = self.i_nu + SA.NN
        self.size = self.i_s + 2 * self.n
        self.free, self.prior, self.mu = free, prior, mu
        # a patch's residuals are in units of its noise; the least its own best fit can leave is its floor, set below
        self.w = np.ones(self.n)

    def W_usaf(self, x):
        W = np.array(x[:NW])
        W[[0, 5, 6]] += x[self.i_d:self.i_d + 3]
        return W

    def patch(self, k, x, dx=None):
        s = self.i_s + 2 * k
        r = self.Q["resid"](self.P[k], math.exp(x[self.i_a]), self.W_usaf(x), x[s:s + 2], max(0.0, x[self.i_a + 2]),
                            sigma=x[self.i_a + 3], color=x[self.i_a + 4])
        return r

    def star(self, x, jac):
        a = self.i_a
        return SA.star_residual(self.D, x[:NW], x[a], x[a + 1], x[a + 3], x[a + 4], x[self.i_nu:self.i_s], self.bands, jac=jac)

    def weigh(self, x):
        """Each patch as PATCH_READINGS readings whose error is what the model now leaves there."""
        for k in range(self.n):
            r = self.patch(k, x)
            self.w[k] = math.sqrt(PATCH_READINGS / len(r)) / max(1.4826 * np.median(np.abs(r)), 0.3)

    STEP = dict(W=0.01, a=0.01, v=0.02, s=-0.02, c=0.02, d=0.02)

    def both(self, x):
        rs, Js = self.star(x, True)
        J = np.zeros((len(rs), self.size))
        a = self.i_a
        J[:, :NW] = Js[:, :NW]
        J[:, a], J[:, a + 1], J[:, a + 3], J[:, a + 4] = Js[:, NW], Js[:, NW + 1], Js[:, NW + 2], Js[:, NW + 3]
        J[:, self.i_nu:self.i_s] = Js[:, NW + 4:]
        R, JJ = [rs], [J]
        st = self.STEP
        for k in range(self.n):
            r0 = self.patch(k, x) * self.w[k]
            J = np.zeros((len(r0), self.size))                                     # (the next order's terms are left to the star)
            s = self.i_s + 2 * k
            for i in [*range(SA.NLOW), a, a + 2, a + 3, a + 4, s, s + 1]:
                if not self.free[i]:
                    continue
                e = st["W"] if i < NW else st["a"] if i == a else st["v"] if i == a + 2 else st["s"] if i == a + 3 else \
                    st["c"] if i == a + 4 else st["d"]
                if i == a + 3 and x[i] >= 1:
                    e = -0.02
                x1 = x.copy()
                x1[i] += e
                J[:, i] = (self.patch(k, x1) * self.w[k] - r0) / e
            J[:, self.i_d], J[:, self.i_d + 1], J[:, self.i_d + 2] = J[:, 0], J[:, 5], J[:, 6]
            # (the pixels only enter through these sums: compressed to as many rows as there are parameters)
            use = np.flatnonzero(np.any(J != 0, 0))
            q, rr = np.linalg.qr(np.column_stack([J[:, use], r0]))
            C = np.zeros((rr.shape[0], self.size))
            C[:, use] = rr[:, :-1]
            R.append(rr[:, -1])
            JJ.append(C)
        return np.concatenate(R), np.vstack(JJ)

    def cost(self, x):
        rs = self.star(x, False)
        c = 0.5 * STAR_WEIGHT * float(np.sum(self.rho(rs)))
        for k in range(self.n):
            c += 0.5 * float(np.sum((self.patch(k, x) * self.w[k]) ** 2))
        return c + 0.5 * float(np.sum(((x - self.mu) * self.prior)[self.free] ** 2))

    @staticmethod
    def rho(r, c=3.0):
        return 2 * c * c * (np.sqrt(1 + (r / c) ** 2) - 1)

    def solve(self, x, iters=8, log=None):
        """Levenberg-Marquardt; the patches' Jacobian by differences, which is most of the time."""
        x = x.copy()
        fr = np.flatnonzero(self.free)
        c, lam = self.cost(x), 1e-2
        ns = 2 * len(self.D.f)
        for it in range(iters):
            r, J = self.both(x)
            wt = np.ones(len(r))
            wt[:ns] = (1 + (r[:ns] / 3.0) ** 2) ** -0.25 * math.sqrt(STAR_WEIGHT)    # soft_l1 on the star's points
            J, r = J[:, fr] * wt[:, None], r * wt
            p = self.prior[fr]
            A = J.T @ J + np.diag(p ** 2)
            g = J.T @ r + p ** 2 * (x - self.mu)[fr]
            done = False
            for _ in range(6):
                step = np.linalg.solve(A + lam * np.diag(np.diag(A)), -g)
                x1 = x.copy()
                x1[fr] += step
                x1[self.i_a + 1:self.i_a + 3] = np.maximum(x1[self.i_a + 1:self.i_a + 3], 0)
                x1[self.i_a + 3] = np.clip(x1[self.i_a + 3], 0.25, 1.0)
                c1 = self.cost(x1)
                if c1 < c:
                    done = c - c1 < 1e-3 * c
                    x, c, lam = x1, c1, lam / 5
                    break
                lam *= 6
            else:
                break
            if log:
                log(f"    step {it + 1}: cost {c:.1f}")
            if done:
                break
        self.cov = np.linalg.pinv(A)
        return x, c


def fit_joint(D, Q, star, bands, airy=None, log=None):
    """star: what star_aberrations.measure_aberrations returned (the start). Returns the Joint problem, x and its cost."""
    x0 = star["_x"]
    n = len(Q["patches"])
    core = Q["core_px"]
    a0 = airy or math.exp(x0[NW])
    blur = max(1.0, 0.61 * core / a0)
    fs = star["_free"]
    big = star["_blurred"]                                                        # (else the extra blur is the sensor's own)
    free = np.concatenate([np.ones(NW + 3, bool), [airy is None, bool(fs[NW + 1]), True, bool(fs[NW + 2]), bool(fs[NW + 3])],
                           np.ones(SA.NN + 2 * n, bool)])
    pr = np.concatenate([1 / (SA.PRIOR * np.r_[blur, blur, np.ones(NW - 2) * math.sqrt(blur)]), [1 / (REFOCUS * blur), 1 / RETILT, 1 / RETILT],
                         [1.0, *[1 / max(1.0, core ** 2) if big else 1 / v for v in (SA.PIXEL_V_PRIOR, 0.3 if D.demosaiced else SA.PIXEL_V_PRIOR)], 1 / 0.15, 1 / SA.COLOR_PRIOR], 1 / SA.NUIS_PRIOR, np.full(2 * n, 0.5)])
    mu = np.zeros(NW + 8 + SA.NN + 2 * n)
    mu[NW + 3] = math.log(a0)
    mu[NW + 4], mu[NW + 5] = (0.0, 0.0) if big else (SA.PIXEL_V, SA.PIXEL_V + (0.3 if D.demosaiced else 0.0))   # (color interpolation: a blur)
    mu[NW + 6] = 0.7 if star["condenser_ratio"] is not None and star["condenser_ratio_fitted"] else x0[NW + 2]
    J = Joint(D, Q, bands, free, pr, mu)
    base = np.concatenate([x0[:NW], np.zeros(3), [x0[NW], x0[NW + 1], x0[NW + 1] + (0.3 if D.demosaiced else 0.0), x0[NW + 2], x0[NW + 3]], x0[NW + 4:], np.zeros(2 * n)])
    # The star fixes the even terms up to one common sign; the USAF image has a focus of its own, which may lie on either
    # side: start from each
    best = None
    for d0 in (0.0, 0.3 * blur, -0.3 * blur):
        x = base.copy()
        x[NW] = d0
        J.weigh(x)
        J.w[:] = np.median(J.w)
        x, c = J.solve(x, 2)
        if log:
            log(f"    start with the focus moved by {d0:+.2f}: cost {c:.0f}, moved {x[NW]:+.2f}")
        # compared on the same weights
        q = float(sum(np.sqrt(np.mean(J.patch(k, x) ** 2)) for k in range(n))) / n
        if best is None or q < best[0] * 0.99:
            best = (q, x)
    x = best[1]
    J.weigh(x)
    x, c = J.solve(x, 5, log)
    J.weigh(x)
    x, c = J.solve(x, 4, log)
    return J, x, c


def joint_wavefront(usaf, tpl, star_img, g, star_res, px_um, na=None, airy_px=None, wavelengths_um=(0.47, 0.55, 0.63), condenser_na=None,
                    light="auto", star_ab=None, log=None):
    """usaf: (result, pf, raw) from read_usaf(..., return_fit=True)."""
    res, pf, raw = usaf
    bands = tuple(float(v) / 0.55 for v in wavelengths_um)
    if airy_px is None and na:
        airy_px = 0.61 * 0.55 / na / px_um
    st = star_ab or SA.measure_aberrations(star_img, g, star_res, airy_px, wavelengths_um=wavelengths_um, light=light,
                                           condenser_na=condenser_na, na=na)
    if raw.shape != star_img.shape:
        return st, None, "the two images have different sizes, so their fields can't be matched: no common wavefront"
    top = float(raw.max())
    sat = top if float(np.mean(raw >= top)) > 1e-4 else None
    sig = res["mtf"]["core_sigma_px"] if res.get("mtf") else res["blur_sigma_px"]
    pol = 1 if res["polarity"] == "bright-bars" else -1
    with np.errstate(all="ignore"):
        Q = UA.measure_aberrations(raw, pf, res["elements"], sig, res["saturation_clip"], px_um, pol, sat_level=sat,
                                   tpl=tpl, airy_px=airy_px or math.exp(st["_x"][NW]), bands=bands, patches_only=True)
        if Q is None:
            return st, None, "too few bar sets of the USAF slide to measure the wavefront with"
        rng = np.random.default_rng(0)
        for p in Q["patches"]:
            if len(p["sel"]) > 4000:                                    # (as many readings as weigh() counts are plenty)
                p["sel"] = rng.choice(p["sel"], 4000, replace=False)
        D = st["_data"]
        J, x, c = fit_joint(D, Q, st, bands, airy_px, log)
    W = SA.even_sign(x[:NW])
    flip = -1.0 if np.any(W[list(SA.EVEN)] * x[list(SA.EVEN)] < 0) else 1.0
    Wu = J.W_usaf(x)
    Wu[list(SA.EVEN)] *= flip
    a = J.i_a
    hs = np.array([p["h"] for p in Q["patches"]])
    resid = [float(np.sqrt(np.mean(J.patch(k, x) ** 2))) for k in range(J.n)]
    out = {"method": "one Seidel wavefront fitted to the star's transfer function and the USAF bars together",
           "airy_radius_px": round(math.exp(x[a]), 3), "airy_radius_fixed": airy_px is not None,
           "condenser_ratio": round(float(x[a + 3]), 3) if st["condenser_ratio"] is not None else None,
           "axial_color_waves_per_0.1um": round(float(x[a + 4]) * flip, 3) if len(bands) > 1 else None,
           "refocus_between_images_waves": round(float(x[NW]) * flip, 4),
           "star_image": SA.describe(W, D.h0), "usaf_image": SA.describe(Wu, (0.0, 0.0)),
           "field_covered_h": round(float(max(np.hypot(hs[:, 0], hs[:, 1]).max(), np.hypot(D.h[:, 0], D.h[:, 1]).max())), 3),
           "field_points": [{"center_px": [round(float(v), 1) for v in p["center"]], "h": [round(float(v), 3) for v in p["h"]],
                             "around_element": p["m"]["around_element"], "residual_vs_noise": round(resid[k], 2),
                             "rms_wavefront_waves": round(SA.rms_at(Wu, p["h"]), 4)} for k, p in enumerate(Q["patches"])]}
    k = np.flatnonzero(np.flatnonzero(J.free) < NW)
    out["uncertainty_waves"] = {t: round(float(v), 4) for t, v in zip(SA.TERMS, np.sqrt(np.diag(J.cov))[k])}
    out["_W"], out["_Wu"], out["_Q"], out["_D"] = W, Wu, Q, D
    return st, out, None



# --------------------------------------------------------------------------------------------------
# the whole analysis
# --------------------------------------------------------------------------------------------------

def finer_scale(ab, star_img, g, star, px, na, wavelengths_um, condenser_na, light):
    """Would the star fit pixels of a quarter of the size too? The slide looks the same there (its groups repeat every two, at a
    quarter of the size), and a small diffraction blur with a lot of defocus resembles a large one with little. Returns the star's
    aberrations at that scale, or None if they don't explain it. ab: those at px."""
    airy, D = 4 * 0.61 * 0.55 / na / px, ab["_data"]
    beyond = D.f > 1.05 * 1.22 / airy * 0.55 / min(wavelengths_um)                       # no lens transfers these
    if beyond.sum() >= 10 and np.median(np.abs(D.z[beyond]) / D.box[beyond]) > 0.05:
        return None
    fine = SA.measure_aberrations(star_img, g, star, airy, wavelengths_um=wavelengths_um, light=light, condenser_na=condenser_na, na=na)
    return fine if fine["_cost"] < SCALE_COST * ab["_cost"] + 10 else None


def read_slide(path, tpl, contrast, scale, black_level, notes):
    """The USAF slide by the one USAF reader (../USAF_reader): (result, pf, raw)."""
    o, fit = U1.read(path, contrast, scale, black_level=black_level, return_fit=True)
    if fit is None:                                 # (the slide could not be fitted there: try on this side, or say why)
        fit = UR.read_usaf(path, tpl, contrast, None, "auto", black_level, None, plots=False, verbose=False, return_fit=True,
                           scale_guess=scale)
    if o["confidence"] == "low":
        notes.append("USAF slide read with low confidence: " + "; ".join(o["reasons"]))
    return fit


def analyze(usaf_path, star_path, tpl=None, na=None, wavelengths_um=(0.47, 0.55, 0.63), pixel_size=None, condenser_na=None,
            light="auto", contrast=0.2, cycles=None, black_level=0.0, wavefront=True, log=None):
    say = log or (lambda m: None)
    tpl = tpl or UR.Template()
    usaf_path, star_path = Path(usaf_path), Path(star_path)
    notes = []
    # the star first: with the NA, its diffraction limit says roughly how large a pixel is, which settles the USAF slide's
    # numbering (its groups look the same every two groups, at a quarter of the size)
    star_img, g, star = SR.read(star_path, light=light, cycles=cycles)
    say(f"star: N = {g.cycles}, MTF50 {star['mtf50']}, confidence {star['confidence']}")
    guess = None
    if na and not pixel_size:
        try:
            free = SA.measure_aberrations(star_img, g, star, wavelengths_um=wavelengths_um, light=light, condenser_na=condenser_na, na=na)
            guess = 0.61 * 0.55 / na / free["airy_radius_px"]
            say(f"pixel size from the star's diffraction limit and the NA: about {guess:.3f} µm")
        except RuntimeError as e:
            notes.append(f"no pixel size from the star: {e}")
    usaf = read_slide(usaf_path, tpl, contrast, pixel_size or guess, black_level, notes)
    res, pf, raw = usaf
    px = pixel_size or res["pixel_size_um_from_bars"] or res["pixel_size_um_from_fit"]
    star_ab, unsure = None, None
    if guess:
        rms = lambda q: q["wavefront_at_star"]["rms_waves"]  # noqa: E731
        try:
            star_ab = SA.measure_aberrations(star_img, g, star, 0.61 * 0.55 / na / px, wavelengths_um=wavelengths_um, light=light,
                                             condenser_na=condenser_na, na=na) if raw.shape == star_img.shape else None
            fine = star_ab and finer_scale(star_ab, star_img, g, star, px, na, wavelengths_um, condenser_na, light)
        except RuntimeError:
            fine = None
        if fine:
            unsure = px / 4
            if rms(fine) < rms(star_ab):                                             # (a lens in focus is the likelier one)
                say(f"the star fits pixels of {px / 4:.3f} µm as well, with a smaller wavefront error: reading the slide again")
                again = read_slide(usaf_path, tpl, contrast, px / 4, black_level, [])
                px2 = again[0]["pixel_size_um_from_bars"] or again[0]["pixel_size_um_from_fit"]
                if 0.8 < px2 / (px / 4) < 1.25:
                    unsure, star_ab = px, None if abs(px2 / (px / 4) - 1) > 0.003 else fine
                    usaf, px = again, px2
                    res, pf, raw = usaf
            notes.append(f"THE PIXEL SIZE IS NOT CERTAIN: {px:.3f} or {unsure:.3f} µm. The slide looks the same at both, and the star fits both; "
                         "the one that needs less aberration was taken. Give --pixel-size (camera pixel / magnification) to settle it")
    drop_misplaced(res, pf)
    say(f"USAF slide: limit {res['result']}, pixel size {px:.4f} µm")
    if guess and not unsure and not 0.6 < px / guess < 1.7:
        notes.append(f"the slide says {px:.3f} µm per pixel, the star's diffraction limit with this NA about {guess:.3f}: the NA is not the one the "
                     "image was taken with, the blur is not the objective's, or the slide's group numbers were misread")
    bh, bw = raw.shape[0] / star_img.shape[0], raw.shape[1] / star_img.shape[1]
    same = raw.shape == star_img.shape
    px_star = px
    if not same:
        k = round(max(bh, 1 / bh))
        if k > 1 and abs(max(bh, 1 / bh) - k) < 0.02 and abs(max(bw, 1 / bw) - k) < 0.02:
            px_star = px * k if bh > 1 else px / k
            notes.append(f"the images differ in size by {k} x in both directions: taken as binning, so the star's pixel is {px_star:.4f} µm")
        else:
            notes.append("the images differ in size: taken as crops of the same camera image, with the same pixel size")
    star["pixel_size_um"] = px_star
    star["lp_per_mm"] = (np.array(star["freq"]) * 1000 / px_star).tolist()
    for k in ("mtf50", "mtf10"):
        star[k + "_lp_per_mm"] = SR.lpmm(star[k], px_star)
    cross = compare(res["elements"], pf, star, contrast) if px_star == px else None
    if cross:
        cross["limit_from_star_lp_per_mm"] = limit_from_star(star, px_star, cross["contrast_scale"], contrast)
        cross["verdict"], why = verdict(cross)
        if unsure:
            cross["verdict"] += ", but the pixel size is not certain"
        notes += why
    ab = joint = None
    if wavefront:
        try:
            ab, joint, why = joint_wavefront(usaf, tpl, star_img, g, star, px_star, na, None, wavelengths_um, condenser_na, light,
                                             star_ab=star_ab, log=log)
            if why:
                notes.append(why)
            if not na:
                notes.append("no NA given: the diffraction limit was fitted along with the wavefront, which can then be far off (the MTF, the "
                             "pixel size and the resolution limit don't depend on it). Give --na for a wavefront to rely on")
        except RuntimeError as e:
            notes.append(f"no wavefront: {e}")
    return {"usaf_image": usaf_path.name, "star_image": star_path.name, "pixel_size_um": px, "na": na, "wavelengths_um": list(wavelengths_um),
            "pixel_size_um_from_star_and_na": round(guess, 4) if guess else None,
            "pixel_size_um_also_possible": round(unsure, 4) if unsure else None,
            "usaf": {"limit": res["result"], "limit_lp_per_mm": res["limit_lp_per_mm"], "pixel_size_error_um": res["pixel_size_um_from_bars_error"],
                     "mtf50_H_cyc_per_px": (res["mtf"] or {}).get("mtf50_H_cyc_per_px"), "mtf50_V_cyc_per_px": (res["mtf"] or {}).get("mtf50_V_cyc_per_px"),
                     "notes": res["notes"]},
            "star": {"mtf50_cyc_per_px": star["mtf50"], "mtf10_cyc_per_px": star["mtf10"], "mtf50_lp_per_mm": star["mtf50_lp_per_mm"],
                     "mtf10_lp_per_mm": star["mtf10_lp_per_mm"], "confidence": star["confidence"], "notes": star["notes"]},
            "cross_check": cross, "wavefront_star_alone": {k: v for k, v in (ab or {}).items() if not k.startswith("_")} or None,
            "wavefront": {k: v for k, v in (joint or {}).items() if not k.startswith("_")} or None, "notes": notes,
            "_usaf": usaf, "_star": (star_img, g, star), "_star_ab": ab, "_joint": joint, "_bands": tuple(v / 0.55 for v in wavelengths_um)}


def verdict(cross):
    """Do the two images tell the same story?"""
    d, b = cross["difference_rms"], cross["difference_mean"]
    if d is None or cross["compared"] < 6:
        return "too few elements to compare", []
    if d < 0.05:
        return "consistent", []
    side = "lower than the star predicts: the slide was less in focus, or its bars are printed too thin or thick" if b < 0 else \
        "higher than the star predicts: the star was less in focus, or the slide's image was sharpened"
    return ("roughly consistent" if d < 0.1 else "inconsistent"), [
        f"the bars' contrast differs from what the star's MTF predicts by {d:.2f} (RMS)" + (f", mostly {side}" if abs(b) > 0.4 * d else "")]


# --------------------------------------------------------------------------------------------------
# output
# --------------------------------------------------------------------------------------------------

def draw(r, path):
    import textwrap

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.gridspec import GridSpec
    C, INK, MUTED = SA.COLORS, SA.INK, SA.MUTED
    (res, _, raw), (img, g, star), ab, jt, cross = r["_usaf"], r["_star"], r["_star_ab"], r["_joint"], r["cross_check"]
    px = r["pixel_size_um"]
    fig = plt.figure(figsize=(17, 11.5))
    gs = GridSpec(3, 12, figure=fig, height_ratios=[1.15, 1, 1], hspace=0.45, wspace=1.0)

    def show(ax, im, title):
        st = max(1, max(im.shape) // 1200)
        lo, hi = np.percentile(im[::4, ::4], (0.5, 99.5))
        ax.imshow(im[::st, ::st], cmap="gray", vmin=lo, vmax=hi, extent=[0, im.shape[1], im.shape[0], 0])
        ax.set_xlim(0, im.shape[1])
        ax.set_ylim(im.shape[0], 0)
        ax.set_xticks([])
        ax.set_yticks([])
        ax.set_title(title, fontsize=10, color=INK)
    ax = fig.add_subplot(gs[0, 0:4])
    show(ax, raw, f"USAF slide: limit {res['result']} ({res['limit_lp_per_mm'] or 0:.0f} lp/mm), {px:.4f} µm per pixel")
    if jt:
        for k, p in enumerate(jt["_Q"]["patches"]):
            X0, Y0, X1, Y1 = p["m"]["patch_px"]
            ax.add_patch(plt.Rectangle((X0, Y0), X1 - X0, Y1 - Y0, fill=False, ec=C[1], lw=1.3))
            ax.text(X0, Y0 - 6, str(k + 1), color=C[1], fontsize=9, weight="bold")
    ax = fig.add_subplot(gs[0, 4:8])
    f50 = star["mtf50_lp_per_mm"]
    show(ax, img, f"sector star: {g.cycles} spoke pairs, MTF50 " + (f"{f50:.0f} lp/mm" if f50 else star["mtf50_flag"] + " its range"))
    if ab:
        D = ab["_data"]
        ax.plot(D.xy[:, 0], D.xy[:, 1], ".", ms=2, color=C[1])

    ax = fig.add_subplot(gs[0, 8:12])
    if cross:
        for t, c, mk in (("H", C[0], "o"), ("V", C[1], "s")):
            e = [q for q in cross["elements"] if q[f"predicted_{t}"] is not None]
            ax.plot([q["lp_per_mm"] for q in e], [q[f"predicted_{t}"] for q in e], "-", lw=2, color=c, label=f"{t} bars, predicted from the star")
            e = [q for q in cross["elements"] if q[f"measured_{t}"] is not None]
            ax.plot([q["lp_per_mm"] for q in e], [q[f"measured_{t}"] for q in e], mk, ms=6, color=c, mec="w", mew=0.8, label=f"{t} bars, measured")
        ax.axhline(0.2, color=MUTED, lw=0.8, ls=":")
        ax.set_xscale("log")
        seen = [q["lp_per_mm"] for q in cross["elements"] if q["measured_H"] is not None or q["measured_V"] is not None]
        ax.set_xlim(0.6 * min(seen, default=4), 1.3 * max([*seen, cross["limit_from_star_lp_per_mm"] or 0], default=230))
        if cross["limit_from_star_lp_per_mm"]:
            v = cross["limit_from_star_lp_per_mm"]
            ax.axvline(v, color=C[2], lw=1.2)
            ax.text(v, 0.98, f"{v:.0f} lp/mm ", fontsize=8, color=MUTED, ha="right", va="top", transform=ax.get_xaxis_transform())
        ticks = [t for t in (1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000) if ax.get_xlim()[0] <= t <= ax.get_xlim()[1]]
        ax.set_xticks(ticks, [str(t) for t in ticks])
        ax.set_xticks([], minor=True)
        ax.set_ylim(0, 1.05)
        ax.set_title(f"the bars' contrast against the star's MTF: {cross['verdict']}", fontsize=10, color=INK)
        ax.set_xlabel("lp/mm", color=MUTED)
        ax.set_ylabel("contrast", color=MUTED)
        ax.legend(fontsize=7, loc="lower left")
        ax.grid(alpha=0.2)
        ax.spines[["top", "right"]].set_visible(False)
    else:
        ax.axis("off")

    if jt:
        W = jt["_W"]
        c = math.sqrt(0.5)
        SA.draw_maps(fig, [gs[1, 0:3], gs[1, 3:6], gs[1, 6:9]], W, [("at the star", tuple(jt["_D"].h0)), ("frame center", (0, 0)), ("frame corner", (c, c))])
        ax = fig.add_subplot(gs[1, 9:12])
        n = 41
        X, Y = np.meshgrid(np.linspace(0, raw.shape[1], n), np.linspace(0, raw.shape[0], n))
        h = (np.stack([X.ravel(), Y.ravel()], 1) - [raw.shape[1] / 2, raw.shape[0] / 2]) / (math.hypot(*raw.shape) / 2)
        R = np.array([np.linalg.norm(SA.zernike(m @ W)) for m in SA.local_matrix(h)]).reshape(X.shape)
        im = ax.imshow(R, cmap="Blues", vmin=0, extent=[0, raw.shape[1], raw.shape[0], 0], interpolation="bilinear")
        if R.max() > 0.0716 > R.min():
            ax.contour(X, Y, R, [0.0716], colors=[C[1]], linewidths=1.5)
        ax.set_xticks([])
        ax.set_yticks([])
        ax.set_title("RMS wavefront over the frame\n(orange line: Strehl 0.8)", fontsize=9, color=INK)
        fig.colorbar(im, ax=ax, fraction=0.04, label="waves")

    ax = fig.add_subplot(gs[2, 0:4])
    f = np.array(star["lp_per_mm"])
    d = np.array([[np.nan if v is None else v for v in q] for q in star["mtf_dir"]])
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        ax.fill_between(f, np.nanmin(d, 0), np.nanmax(d, 0), color="#cce3fd", lw=0, label="star, spread over 8 directions")
    ax.plot(f, [np.nan if v is None else v for v in star["mtf_mean"]], color=C[0], lw=2, label="star, mean")
    if res["mtf"]:
        for t, ls in (("H", "-"), ("V", "--")):
            ax.plot(np.array(res["mtf"]["freq_cyc_per_px"]) * 1000 / px, res["mtf"][f"mtf_{t}"], ls, color=C[1], lw=1.6, label=f"USAF bars, {t}")
    ax.set_xlim(0, 500 / px)
    ax.set_ylim(0, 1.05)
    ax.set_xlabel("lp/mm at the sample", color=MUTED)
    ax.set_ylabel("MTF", color=MUTED)
    ax.set_title("MTF from both", fontsize=10, color=INK)
    ax.legend(fontsize=7)
    ax.grid(alpha=0.2)
    ax.spines[["top", "right"]].set_visible(False)

    axT = fig.add_subplot(gs[2, 4:12])
    axT.axis("off")
    if jt:
        s = jt["star_image"]
        L = ["One wavefront for both images", f"  at the star    RMS {s['wavefront_at_star']['rms_waves']:.3f} waves, Strehl {s['wavefront_at_star']['strehl']:.2f}",
             f"  frame center   RMS {s['rms_wavefront_at_center_waves']:.3f} waves, Strehl {s['strehl_at_center']:.2f}",
             f"  frame corner   RMS {s['rms_wavefront_at_corner_waves']:.3f} waves, Strehl {s['strehl_at_corner']:.2f}",
             f"  Airy radius    {jt['airy_radius_px']:.2f} px = {jt['airy_radius_px'] * px:.2f} µm ({'given' if jt['airy_radius_fixed'] else 'fitted'})"]
        if jt["condenser_ratio"] is not None:
            L.append(f"  condenser      {jt['condenser_ratio']:.2f} of the objective's NA")
        L.append(f"  refocused by   {jt['refocus_between_images_waves']:+.2f} waves between the images")
        axT.text(0, 1, "\n".join(L), va="top", family="monospace", fontsize=8, color=INK)
        axT.text(0.40, 1, "\n".join(["Seidel coefficients, star image (waves at 0.55 µm)"] + SA.coefficient_lines(W)), va="top", family="monospace",
                 fontsize=8, color=INK)
    axT.text(0.76, 1, "\n".join("• " + textwrap.fill(n, 42, subsequent_indent="  ") for n in r["notes"]), va="top", fontsize=7.5, color=MUTED)
    fig.suptitle(f"{r['usaf_image']} and {r['star_image']}, read together", fontsize=12, color=INK)
    fig.savefig(path, dpi=100, bbox_inches="tight")
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("usaf", type=Path, help="image of the USAF 1951 slide")
    ap.add_argument("star", type=Path, help="image of the sector star, from the same microscope")
    ap.add_argument("--na", type=float, help="the objective's NA (recommended: it fixes the diffraction limit, and checks the slide's scale)")
    ap.add_argument("--wavelengths", type=float, nargs="+", default=[0.47, 0.55, 0.63], help="of the light, µm (default: white)")
    ap.add_argument("--pixel-size", type=float, help="µm per pixel at the sample, if known (else from the slide)")
    ap.add_argument("--condenser-na", type=float, help="the condenser's NA as set, if known (else from the star)")
    ap.add_argument("--light", default="auto", choices=["auto", "incoherent"], help="incoherent: fluorescence")
    ap.add_argument("--contrast", type=float, default=0.2, help="contrast at which bars count as resolved (default 0.2)")
    ap.add_argument("--cycles", type=int, help="the star's number of spoke pairs, if the count should be overridden")
    ap.add_argument("--black-level", type=float, default=0.0)
    ap.add_argument("--no-wavefront", action="store_true", help="skip the wavefront (the slow part)")
    ap.add_argument("--out", type=Path, help="output folder (default: combined_results/ next to the USAF image)")
    a = ap.parse_args()
    warnings.filterwarnings("ignore")
    np.seterr(all="ignore")
    t = time.time()
    r = analyze(a.usaf, a.star, None, a.na, a.wavelengths, a.pixel_size, a.condenser_na, a.light, a.contrast, a.cycles, a.black_level,
                not a.no_wavefront, log=lambda m: print(m, flush=True) if not m.startswith("    ") else None)
    out = a.out or a.usaf.resolve().parent / "combined_results"
    out.mkdir(parents=True, exist_ok=True)
    stem = f"{a.usaf.stem}__{a.star.stem}"
    r["seconds"] = round(time.time() - t, 1)
    (out / f"{stem}_combined.json").write_text(json.dumps({k: v for k, v in r.items() if not k.startswith("_")}, indent=1, default=float))
    draw(r, out / f"{stem}_combined.png")
    SR.write(*r["_star"], out, a.star.stem, ab=r["_star_ab"])
    c, j = r["cross_check"], r["wavefront"]
    print(f"\npixel size {r['pixel_size_um']:.4f} µm; USAF limit {r['usaf']['limit']} ({r['usaf']['limit_lp_per_mm'] or 0:.0f} lp/mm)"
          + (f", from the star {c['limit_from_star_lp_per_mm']:.0f} lp/mm" if c and c["limit_from_star_lp_per_mm"] else ""))
    if r["star"]["mtf50_lp_per_mm"]:
        print(f"star: MTF50 {r['star']['mtf50_lp_per_mm']:.1f} lp/mm (confidence: {r['star']['confidence']})")
    if c:
        print(f"cross-check: {c['verdict']}" + (f" (bar contrast differs by {c['difference_rms']:.3f} RMS)" if c["difference_rms"] else ""))
    if j:
        s = j["star_image"]
        print("wavefront (both images): " + ", ".join(f"{k.split('_', 1)[1].replace('_', ' ')} {v:+.2f}" for k, v in s["coefficients_waves"].items())
              + f" waves; RMS {s['wavefront_at_star']['rms_waves']:.3f} at the star, {s['rms_wavefront_at_center_waves']:.3f} center, "
              f"{s['rms_wavefront_at_corner_waves']:.3f} corner")
    for n in r["notes"]:
        print("  -", n)
    print(f"written to {out} ({r['seconds']:.0f} s)")


if __name__ == "__main__":
    main()
