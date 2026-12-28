"""Contrast of overexposed bar sets.

Where the camera clips, the bars read full scale while the gaps between them keep filling with blurred light, so the
measured contrast is lower than what the optics delivered: at twice the right exposure by about 20 points. The clipped
pixels hold no value, but the ones around them (the gaps, the bars' flanks and ends) still do, and a USAF bar set has a
known shape: three equal bars, 1 x 5 line widths. So each bar set's own pixels are fitted with

    background + brightness x (three bars, blurred by a Gaussian)

and a clipped pixel only asks the model to be at full scale or above. The contrast is then read off the model at the bar
and gap centers, as usaf_registration_reader.py reads it off the image.

One small clipped bar set doesn't pin down its blur and brightness on its own. Both belong to the microscope and change
slowly over the slide, so every set is fitted twice: alone, and then held near the median of the well-fitted sets of
similar size.

The result is an estimate of the contrast before clipping, not something visible in the image: an element can pass whose
bars look merged. It assumes the camera is linear up to where it clips and the blur is roughly Gaussian."""
from __future__ import annotations

import math

import numpy as np
from scipy.optimize import least_squares
from scipy.special import ndtr

CLIPPED = 0.996            # pixels from this share of the clipping level on count as clipped
MIN_CLIPPED = 0.02         # clipped bars and gaps, as a share of the fitted patch, from which a set is corrected
SPAN = (3.7, 3.6)          # line widths around the center that are fitted: across the bars, along them
MAX_PIXELS = 1200          # per bar set (a random sample of the larger ones)
SOFT = 0.02                # misfit (share of full scale) beyond which a pixel counts linearly, not squared
MIN_SHARED = 4             # well-fitted bar sets needed to share blur and brightness
BARS = (-2.5, -0.5, 1.5)   # where the bars start (line widths from the center)


def _pdf(z):
    return np.exp(-0.5 * z * z) / math.sqrt(2 * math.pi)


def _across(u, s):
    """Three bars blurred by s, and the derivatives by u and by s."""
    x, du, ds = 0.0, 0.0, 0.0
    for l in BARS:
        a, b = (u - l) / s, (u - l - 1) / s
        pa, pb = _pdf(a), _pdf(b)
        x, du, ds = x + ndtr(a) - ndtr(b), du + (pa - pb) / s, ds - (pa * a - pb * b) / s
    return x, du, ds


def _along(a, s):
    p, q = (a + 2.5) / s, (a - 2.5) / s
    return ndtr(p) - ndtr(q), -(_pdf(p) * p - _pdf(q) * q) / s


def _fit(px, pol, shared=None):
    """Least-squares fit of the model to one bar set. shared: (log blur in px, log brightness) of its neighbors."""
    w, u, a, y = px["w"], px["u"], px["a"], px["y"]
    clip, pix, k = y >= CLIPPED, 1 / 12 / w ** 2, 12 / math.sqrt(len(y))      # pix: a pixel's own width blurs too

    def model(p):
        la, b, ls, du, dl = p
        amp, vx, vy = pol * math.exp(la), math.exp(2 * ls), math.exp(2 * (ls + dl))
        sx, sy = math.sqrt(vx + pix), math.sqrt(vy + pix)
        x, x_u, x_s = _across(u - du, sx)
        z, z_s = _along(a, sy)
        m = b + amp * x * z
        jx, jy = amp * x_s * z * vx / sx, amp * x * z_s * vy / sy
        return m, (m - b, np.ones_like(m), jx + jy, -amp * x_u * z, jy)

    def split(p):
        m, J = model(p)
        d = np.where(clip, np.minimum(m - 1, 0), m - y) / SOFT
        q = np.sqrt(1 + d * d)
        r = np.sign(d) * np.sqrt(2 * (q - 1))
        # dr/dm (-> 1 / SOFT for small misfits)
        g = np.where(np.abs(d) > 1e-4, np.abs(d) / np.maximum(q * np.abs(r), 1e-12), 1.0) / SOFT
        g[clip & (m >= 1)] = 0.0
        return r, g, J

    def res(p):
        prior = [p[3] / 0.08, p[4] / 0.25]
        if shared:
            prior += [6 * (p[2] + math.log(w) - shared[0]), 6 * (p[0] - shared[1])]
        return np.concatenate([split(p)[0] * k, prior])

    def jac(p):
        _, g, J = split(p)
        P = [[0, 0, 0, 1 / 0.08, 0], [0, 0, 0, 0, 1 / 0.25]]
        if shared:
            P += [[0, 0, 6, 0, 0], [6, 0, 0, 0, 0]]
        return np.vstack([np.stack(J, 1) * (g * k)[:, None], P])

    b0 = np.percentile(y, 2) if pol > 0 else max(1.0, np.percentile(y, 95))
    best = None
    for s0 in ((math.exp(shared[0]) / w,) if shared else (0.2, 0.5)):
        p0 = np.clip([shared[1] if shared else math.log(1.2), b0, math.log(s0), 0, 0],
                     [-3.99, -0.09, -3.99, -0.34, -0.69], [2.99, 5.99, 1.49, 0.34, 0.69])
        try:
            o = least_squares(res, p0, jac, bounds=([-4, -.1, -4, -.35, -.7], [3, 6, 1.5, .35, .7]), max_nfev=60)
        except (ValueError, np.linalg.LinAlgError):
            continue
        if best is None or o.cost < best.cost:
            best = o
    if best is None:
        return None
    la, b, ls, _, dl = best.x
    sx, sy = math.sqrt(math.exp(2 * ls) + pix), math.sqrt(math.exp(2 * (ls + dl)) + pix)
    top = pol * math.exp(la) * _along(np.zeros(1), sy)[0][0]
    bars, gaps = (b + top * _across(np.array(c, float), sx)[0].mean() for c in ((-2, 0, 2), (-1, 1)))
    if bars + gaps <= 0:
        return None
    return {"contrast": float(pol * (bars - gaps) / (bars + gaps)), "log_amp": la, "log_blur": ls + math.log(w),
            "blur_w": math.exp(ls), "cost": best.cost}


def bar_set_pixels(raw, level, M, box, w_t):
    """A bar set's pixels in its own coordinates: u across, a along the bars (line widths from the center), and y, the
    values as a share of the clipping level. M: template -> image; box, w_t: the set and its line width there."""
    A = np.asarray(M, float)[:2]
    x0, y0, x1, y1 = box
    c = np.array([(x0 + x1) / 2, (y0 + y1) / 2])
    r = 0.5 * max(x1 - x0, y1 - y0) + 1.3 * w_t
    q = np.array([[sx * r, sy * r] for sx in (-1, 1) for sy in (-1, 1)]) + c
    q = q @ A[:, :2].T + A[:, 2]
    H, W = raw.shape
    (l, t), (rt, bt) = np.maximum(np.floor(q.min(0)).astype(int), 0), np.ceil(q.max(0)).astype(int) + 1
    rt, bt = min(rt, W), min(bt, H)
    if rt - l < 3 or bt - t < 3:
        return None
    yy, xx = np.mgrid[t:bt, l:rt]
    d = (np.stack([xx.ravel(), yy.ravel()], 1) - A[:, 2]) @ np.linalg.inv(A[:, :2]).T
    return (d - c) / w_t, raw[t:bt, l:rt].ravel() / level


def _shared(values, weights):
    i = np.argsort(values)
    c = np.cumsum(np.asarray(weights)[i])
    return float(np.asarray(values)[i][np.searchsorted(c, c[-1] / 2)])


def unclipped_contrasts(raw, level, sets, polarity):
    """{key: contrast before clipping} for the bar sets that are clipped, out of sets, a list of (key, M, bar set, line
    width in px, whether it was matched). key's last item is "H" or "V", the direction of the lines."""
    px, rng = {}, np.random.default_rng(0)
    for key, M, bs, w, matched in sets:
        if not matched or w < 1:
            continue
        got = bar_set_pixels(raw, level, M, bs.box, bs.w_t)
        if got is None:
            continue
        d, y = got
        u, a = (d[:, 1], d[:, 0]) if key[-1] == "H" else (d[:, 0], d[:, 1])
        ok = (np.abs(u) < SPAN[0]) & (np.abs(a) < SPAN[1])
        core = (np.abs(u) < 2.5) & (np.abs(a) < 2)
        clipped = float(np.mean((y >= CLIPPED) & core)) / max(float(np.mean(ok)), 1e-9)
        if ok.sum() > MAX_PIXELS:
            ok &= rng.random(len(ok)) < MAX_PIXELS / ok.sum()
        if ok.sum() >= 20:
            px[key] = {"w": w, "u": u[ok], "a": a[ok], "y": y[ok], "clipped": clipped}
    todo = [k for k, p in px.items() if p["clipped"] > MIN_CLIPPED]
    if not todo:
        return {}
    first = {k: _fit(p, polarity) for k, p in px.items()}
    good = [k for k, f in first.items()
            if f and 0.12 < f["blur_w"] < 0.6 and f["cost"] < 60 and px[k]["w"] > 1.5]
    out = {}
    for k in todo:
        f = first[k]
        if len(good) >= MIN_SHARED:
            near = [g for g in good if g != k]
            same = [g for g in near if g[-1] == k[-1]] or near       # blur can differ between the two directions
            wt = lambda ks: [math.exp(-abs(math.log(px[g]["w"] / px[k]["w"])) / 0.35) for g in ks]
            f = _fit(px[k], polarity, (_shared([first[g]["log_blur"] for g in same], wt(same)),
                                       _shared([first[g]["log_amp"] for g in near], wt(near))))
        if f:
            out[k] = f["contrast"]
    return out
