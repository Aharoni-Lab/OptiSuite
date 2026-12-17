#!/usr/bin/env python3
"""Field map of the microscope's blur and distortion from one USAF image.

Registers the template to the image (usaf_registration_reader.py), then fits every matched bar set with a
model of how the microscope images it: the 3 bars, blurred by a Gaussian of width sigma, magnified by m
about the bar set's centre, shifted, scaled and offset, and clipped where the camera saturates. A bar set
only measures across its bars, so

    vertical bars   ->  blur and magnification along the slide's x axis,
    horizontal bars ->  the same along its y axis.

From the 72 local measurements it reports:

- a blur map: sigma (µm at the sample) per bar set, for x and y separately, and a fit across the field
  (constant + tilt + curvature, a + b·x + c·y + d·r²). Tilt shows as the linear terms, field curvature as d,
  astigmatism as x and y blur that differ;
- distortion: the local magnification of each bar set across the field, fitted with radial distortion
  around the image centre (k1: +ve pincushion, -ve barrel);
- edge profiles: the edge spread function (ESF), line spread function (LSF) and MTF along x and y, from the
  edges of the largest bar sets, sampled finer than a pixel when the target is rotated against the pixel
  grid;
- the slanted-edge MTF (ISO 12233 style, usaf_mtf.slanted_edge_mtf): pooled over the largest suitable bar
  sets along x and y, and for each suitable bar set on its own (its MTF50), as a map across the field. It
  needs no blur model, so it is a check on the Gaussian fits above.

Positions of the bar sets are not used for distortion: real slides lay the elements out differently from the
template, but the bars themselves are exact.

Usage:
    python usaf_field_map.py image.png [--pixel-size 2.4] [--out DIR]
"""
from __future__ import annotations

import argparse
import csv
import json
import math
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import least_squares
from scipy.special import erf
from scipy.ndimage import map_coordinates

import usaf_registration_reader as R
import usaf_mtf

HERE = Path(__file__).resolve().parent


# --------------------------------------------------------------------------------------------------
# per-bar-set fit
# --------------------------------------------------------------------------------------------------

def set_geometry(M, bs):
    """Centre (image px), unit across-bar direction in the image, and image px per template px."""
    c = R.apply(M, [R.center(bs.box)])[0]
    d_t = np.array([0.0, 1.0]) if bs.tag == "H" else np.array([1.0, 0.0])    # across the bars, template
    J = M[:2, :2]
    d = J @ d_t
    s = float(np.linalg.norm(d))
    return c, d / s, s


def pixel_samples(img, M, bs, margin=1.0):
    """The image's own pixels over a bar set (central 60 % of the bars' length, `margin` line widths beyond
    the outer bars), each with its exact distance across the bars, t (capture px from the first edge).
    Interpolating the image instead would add its own blur."""
    H, W = img.shape
    w = bs.w_t
    corners = R.apply(M, R.rect_corners(R.expand(bs.box, margin * w)))
    x0, y0 = np.maximum(np.floor(corners.min(0)).astype(int), 0)
    x1, y1 = np.minimum(np.ceil(corners.max(0)).astype(int) + 1, [W, H])
    yy, xx = np.mgrid[y0:y1, x0:x1]
    tp = R.apply(np.linalg.inv(M), np.stack([xx.ravel(), yy.ravel()], 1).astype(float))
    u = (tp[:, 1] - bs.box[1]) if bs.tag == "H" else (tp[:, 0] - bs.box[0])      # across, template px
    v = (tp[:, 0] - bs.box[0]) if bs.tag == "H" else (tp[:, 1] - bs.box[1])      # along
    keep = (v > 0.2 * 5 * w) & (v < 0.8 * 5 * w) & (u > -margin * w) & (u < (5 + margin) * w)
    return u[keep] * R.scale_of(M), img[y0:y1, x0:x1].ravel()[keep].astype(float)


def sample_set(img, M, bs, margin=1.0, bin_px=0.1):
    """Pixels binned by their distance across the bars: (t, mean value, count)."""
    t, y = pixel_samples(img, M, bs, margin)
    lo, hi = t.min(), t.max()
    nb = max(10, int((hi - lo) / bin_px))
    idx = np.clip(((t - lo) / (hi - lo) * nb).astype(int), 0, nb - 1)
    cnt = np.bincount(idx, minlength=nb)
    sm = np.bincount(idx, weights=y, minlength=nb)
    k = cnt > 0
    tc = lo + (np.arange(nb) + 0.5) * (hi - lo) / nb
    return tc[k], sm[k] / cnt[k], cnt[k].astype(float)


def bars_model(t, w_c, sigma, m, delta, clip, polarity):
    """Normalised image of 3 bars of width w_c (capture px), magnified by m about the bar set's centre,
    shifted by delta, blurred by a Gaussian sigma: 0 on background, 1 on a wide bar; then clipped."""
    c = 2.5 * w_c
    o = np.zeros_like(t)
    k = math.sqrt(2) * max(sigma, 1e-3)
    for j in (0, 2, 4):
        a = c + delta + m * (j * w_c - c)
        b = c + delta + m * ((j + 1) * w_c - c)
        o += 0.5 * (erf((t - a) / k) - erf((t - b) / k))
    if polarity < 0:
        o = 1.0 - o
    return np.minimum(o, clip) / clip


def fit_set(t, prof, cnt, w_c, sigma0, clip, polarity):
    """Least squares over (sigma, m, delta); gain and offset solved linearly; bins weighted by their pixel
    count. sigma includes the pixel's own footprint (1/12 px² of variance across any direction)."""
    sw = np.sqrt(cnt)

    def basis(p):
        return bars_model(t, w_c, p[0], p[1], p[2], clip, polarity)

    def lin(b):
        A = np.stack([b, np.ones_like(b)], 1)
        coef, *_ = np.linalg.lstsq(A * sw[:, None], prof * sw, rcond=None)
        return coef

    def resid(p):
        b = basis(p)
        g, o = lin(b)
        return (g * b + o - prof) * sw

    lo = [0.15, 0.9, -0.6 * w_c]
    hi = [3.0 * w_c + 2, 1.1, 0.6 * w_c]
    best = None
    for s0 in {min(max(sigma0, 0.3), hi[0] - 0.1), min(max(0.25 * w_c, 0.3), hi[0] - 0.1)}:
        r = least_squares(resid, [s0, 1.0, 0.0], bounds=(lo, hi), x_scale=[max(0.3, 0.2 * w_c), 0.01, 0.2 * w_c])
        if best is None or r.cost < best.cost:
            best = r
    p = best.x
    b = basis(p)
    g, off = lin(b)
    res = (g * b + off - prof) * sw                  # per-pixel units
    dof = max(1, len(t) - 5)
    s2 = float(np.sum(res * res)) / dof
    try:
        cov = np.linalg.inv(best.jac.T @ best.jac) * s2
        err = np.sqrt(np.clip(np.diag(cov), 0, None))
    except np.linalg.LinAlgError:
        err = np.full(3, np.nan)
    mean = float(np.average(prof, weights=cnt))
    r2 = 1 - float(np.sum(res * res)) / max(float(np.sum(cnt * (prof - mean) ** 2)), 1e-12)
    return {"sigma_px": float(p[0]), "sigma_err_px": float(err[0]), "mag": float(p[1]), "mag_err": float(err[1]),
            "shift_px": float(p[2]), "gain": float(g), "offset": float(off), "r2": r2, "snr": abs(g) / math.sqrt(s2)}


# --------------------------------------------------------------------------------------------------
# field trends
# --------------------------------------------------------------------------------------------------

def norm_xy(c, shape):
    H, W = shape
    Rn = 0.5 * math.hypot(W, H)                  # half-diagonal: r = 1 in the frame's corners
    return (c[..., 0] - W / 2) / Rn, (c[..., 1] - H / 2) / Rn


def wfit(A, y, w):
    sw = np.sqrt(w)
    coef, *_ = np.linalg.lstsq(A * sw[:, None], y * sw, rcond=None)
    res = y - A @ coef
    cov = np.linalg.pinv((A * w[:, None]).T @ A) * (float((res ** 2 * w).sum()) / max(1, len(y) - A.shape[1]))
    return coef, np.sqrt(np.clip(np.diag(cov), 0, None)), float(np.sqrt(np.average(res ** 2, weights=w)))


def blur_trend(rows, axis):
    """sigma = a + b·x + c·y + d·r² over the bar sets measuring `axis` (x or y), in µm. Terms that the field
    coverage can't support are left out (curvature needs bar sets spread in radius)."""
    sel = [r for r in rows if r["axis"] == axis and r["ok"]]
    if len(sel) < 4:
        return None
    x = np.array([r["xn"] for r in sel]); y = np.array([r["yn"] for r in sel])
    sg = np.array([r["sigma_um"] for r in sel]); e = np.array([max(r["sigma_err_um"], 0.02 * r["sigma_um"], 0.05)
                                                              for r in sel])
    r2 = x * x + y * y
    cols, names = [np.ones_like(x)], ["const"]
    if np.ptp(x) > 0.1: cols.append(x); names.append("x")
    if np.ptp(y) > 0.1: cols.append(y); names.append("y")
    # curvature (r²) only when the bar sets surround the frame centre: from one side of it, r² is nearly a
    # linear function of x and y and the terms trade off against each other
    if np.ptp(r2) > 0.1 and len(sel) >= 8 and x.min() < -0.05 < 0.05 < x.max() and y.min() < -0.05 < 0.05 < y.max():
        cols.append(r2); names.append("r2")
    coef, err, rms = wfit(np.stack(cols, 1), sg, 1 / e ** 2)
    out = {"n": len(sel), "rms_um": round(rms, 3), "median_um": round(float(np.median(sg)), 3)}
    for n, c, s in zip(names, coef, err):
        out[n] = round(float(c), 4); out[n + "_err"] = round(float(s), 4)
    return out


def distortion_fit(rows):
    """Radial distortion about the image centre from the local magnification across each bar set's bars:
    x_d = x (1 + k1 r²) stretches by 1 + k1 (r² + 2 (x·d)²) along a unit direction d. Fits m = m0 (1 + k1 q)."""
    sel = [r for r in rows if r["ok"] and r["mag_err"] < 0.01]
    if len(sel) < 6:
        return None
    q = np.array([r["q"] for r in sel]); m = np.array([r["mag"] for r in sel])
    w = 1 / np.array([max(r["mag_err"], 5e-4) for r in sel]) ** 2
    if np.ptp(q) < 0.05:
        return {"n": len(sel), "note": "the bar sets cover too little of the field to measure distortion"}
    A = np.stack([np.ones_like(q), q], 1)
    keep = np.ones(len(q), bool)
    for _ in range(3):
        # robust: a bar set fitted onto the wrong edges has a confident but wrong magnification; drop
        # residuals beyond 4 MADs and refit
        coef, err, rms = wfit(A[keep], m[keep], w[keep])
        res = m - A @ coef
        mad = 1.4826 * np.median(np.abs(res[keep] - np.median(res[keep])))
        new = np.abs(res) < max(4 * mad, 0.003)              # never tighter than 0.3 % in magnification
        if (new == keep).all() or new.sum() < 6:
            break
        keep = new
    for r, k in zip(sel, keep):
        r["distortion_outlier"] = not bool(k)
    m0, a = coef
    k1 = a / m0
    k1_err = err[1] / m0
    return {"n": int(keep.sum()), "outliers": int((~keep).sum()), "k1": round(float(k1), 5), "k1_err": round(float(k1_err), 5),
            "distortion_at_corner_pct": round(100 * float(k1), 3),
            "distortion_at_edge_of_coverage_pct": round(100 * float(k1) * float(np.max(
                [r["xn"] ** 2 + r["yn"] ** 2 for r, k in zip(sel, keep) if k])), 3),
            "mag_rms_pct": round(100 * rms, 3), "q_range": [round(float(q.min()), 3), round(float(q.max()), 3)]}


# --------------------------------------------------------------------------------------------------
# edge profiles -> ESF, LSF, MTF
# --------------------------------------------------------------------------------------------------

def edge_profiles(img, fits, rows, clip, polarity, pixel_um, axis):
    """Pool the pixels near the bar edges of the largest bar sets measuring `axis` into one edge spread
    function, binned at `bin_px`. Each pixel's distance to its nearest edge comes from the fit, so a target
    rotated against the pixel grid samples the edge at many sub-pixel phases."""
    sel = sorted([r for r in rows if r["axis"] == axis and r["ok"] and r["w_px"] >= max(6.0, 4 * r["sigma_px"])],
                 key=lambda r: -r["w_px"])[:6]
    if not sel:
        return None
    half = min(0.5 * min(r["w_px"] for r in sel), 40.0)
    D, Y = [], []
    for r in sel:
        sf = fits[r["key"]]
        M, bs = sf.M, sf.bs
        t, vals = pixel_samples(img, M, bs, margin=0.5)
        w = bs.w_t
        s = R.scale_of(M)
        wc = w * s
        c = 2.5 * wc
        edges = [c + r["shift_px"] + r["mag"] * (j * wc - c) for j in range(6)]
        # signed distance to the nearest edge, positive into the bar
        dist = np.stack([(t - e) * (1 if j % 2 == 0 else -1) for j, e in enumerate(edges)], 1)
        jn = np.argmin(np.abs(dist), 1)
        d = dist[np.arange(len(t)), jn]
        y = (vals - r["offset"]) / r["gain"]           # 0 background, 1 bar (before clipping)
        if polarity < 0:
            y = 1 - y
        ok = np.abs(d) < half
        D.append(d[ok]); Y.append(y[ok])
    d = np.concatenate(D); y = np.concatenate(Y)
    # the finest bin the sub-pixel phases fill evenly: a target nearly aligned with the pixel grid puts its
    # samples at only a few phases, and finer bins would then alternate between full and nearly empty
    for bin_px in (0.1, 0.2, 0.25, 0.5, 1.0):
        nb = int(round(2 * half / bin_px))
        edges_b = np.linspace(-half, half, nb + 1)
        idx = np.clip(np.digitize(d, edges_b) - 1, 0, nb - 1)
        cnt = np.bincount(idx, minlength=nb)
        if cnt.min() >= max(10, 0.3 * np.median(cnt)):
            break
    esf = np.bincount(idx, weights=y, minlength=nb) / np.maximum(cnt, 1)
    xs = 0.5 * (edges_b[:-1] + edges_b[1:])
    good = cnt > 0
    esf = np.interp(xs, xs[good], esf[good])
    # smoothing over about half a pixel, then the derivative (differentiating amplifies bin-to-bin noise)
    k = max(1, int(round(0.25 / bin_px)))
    esf_s = np.convolve(np.pad(esf, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="valid")
    lsf = np.gradient(esf_s, bin_px)
    win = np.hanning(len(lsf))
    lsf_w = lsf * win
    n_fft = 1 << int(math.ceil(math.log2(len(lsf_w) * 4)))
    spec = np.abs(np.fft.rfft(lsf_w, n_fft))
    spec /= spec[0] if spec[0] > 0 else 1
    f_cpp = np.fft.rfftfreq(n_fft, bin_px)                # cycles per capture px
    sel_f = f_cpp <= 0.5
    f_lpmm = f_cpp[sel_f] * 1000.0 / pixel_um
    mtf = spec[sel_f]

    def crossing(level):
        below = np.nonzero(mtf < level)[0]
        if not len(below) or below[0] == 0:
            return None
        i = below[0]
        return float(np.interp(level, [mtf[i], mtf[i - 1]], [f_lpmm[i], f_lpmm[i - 1]]))

    # LSF second moment (within the window) as a model-free width
    m0 = float(lsf.sum()) or 1.0
    mu = float((xs * lsf).sum() / m0)
    sd = float(math.sqrt(max(((xs - mu) ** 2 * lsf).sum() / m0, 0)))
    return {"bar_sets": [r["key"] for r in sel], "samples": int(len(d)), "clipped": clip < 0.999, "bin_px": bin_px,
            "x_px": xs.tolist(), "esf": esf.tolist(), "lsf": lsf.tolist(), "f_lp_per_mm": f_lpmm.tolist(),
            "mtf": mtf.tolist(), "mtf50_lp_per_mm": crossing(0.5), "mtf20_lp_per_mm": crossing(0.2),
            "lsf_sd_px": sd, "lsf_sd_um": sd * pixel_um}


# --------------------------------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------------------------------

def field_map(image_path, tpl, pixel_size=None, out_dir=None, plots=True, verbose=True):
    image_path = Path(image_path)
    res, pf, raw = R.read_usaf(image_path, tpl, 0.2, pixel_size, out_dir=None, plots=False, verbose=False,
                               return_fit=True, mtf=True)
    pol = pf.pose.polarity
    sigma0, clip = getattr(pf, "psf", (1.0, 1.0))
    # µm at the sample per capture px (the printed group numbers can move the nesting level, as in the reader)
    px_um = tpl.pixel_um / pf.s_size / 2 ** getattr(pf, "goff", 0)
    img = raw.astype(np.float32)
    rows = []
    for key, sf in pf.fits.items():
        if sf.how != "matched":
            continue
        bs, M = sf.bs, sf.M
        if not R.inside(M, R.expand(bs.box, bs.w_t), img.shape):
            continue
        c, d, s = set_geometry(M, bs)
        w_c = bs.w_t * s
        if w_c < 1.5:
            continue
        t, prof, cnt = sample_set(img, M, bs)
        f = fit_set(t, prof, cnt, w_c, sigma0, clip, pol)
        xn, yn = norm_xy(c, img.shape)
        q = xn * xn + yn * yn + 2 * (xn * d[0] + yn * d[1]) ** 2
        # the slide's x axis is across the vertical bars
        row = {"key": key, "group": bs.group, "element": bs.element, "bars": "vertical" if bs.tag == "V" else "horizontal",
               "axis": "x" if bs.tag == "V" else "y", "x_px": round(float(c[0]), 2), "y_px": round(float(c[1]), 2),
               "xn": float(xn), "yn": float(yn), "dir_deg": round(math.degrees(math.atan2(d[1], d[0])), 2),
               "w_px": round(w_c, 3), "q": float(q), **{k: (round(v, 5) if isinstance(v, float) else v) for k, v in f.items()}}
        row["sigma_um"] = round(row["sigma_px"] * px_um, 4)
        row["sigma_err_um"] = round(row["sigma_err_px"] * px_um, 4)
        # optical blur without the camera pixel's own footprint (a box of 1 px: variance 1/12 px²)
        row["sigma_optics_um"] = round(math.sqrt(max(row["sigma_px"] ** 2 - 1 / 12, 0)) * px_um, 4)
        # trust: the model explains the profile (r² — not the residual against noise: on large bar sets uneven
        # light and the PSF's tails dominate the residual, not noise), sigma is pinned down, the bars aren't
        # blurred away (sigma above ~1.2 line widths leaves too little modulation to tell sigma from
        # contrast), and the magnification isn't at its limit (a fit that slid onto the wrong bar)
        row["ok"] = bool(f["r2"] > 0.85 and row["sigma_err_px"] < 0.2 * max(row["sigma_px"], 0.5)
                         and row["sigma_px"] < 1.2 * w_c and 0.905 < f["mag"] < 1.095)
        rows.append(row)

    by_key = {r["key"]: r for r in rows}
    # astigmatism indicator: x and y blur of the same element, side by side
    astig = []
    for r in rows:
        if r["axis"] == "x" and r["ok"]:
            o = by_key.get(r["key"][:-1] + "H")
            if o and o["ok"]:
                astig.append(r["sigma_um"] - o["sigma_um"])
    summary = {
        "image": image_path.name, "pixel_size_um": round(px_um, 4), "rotation_deg": res["rotation_deg"],
        "registration_result": res["result"], "saturation_clip": clip,
        "bar_sets_fitted": len(rows), "bar_sets_trusted": sum(r["ok"] for r in rows),
        "field_coverage_r": [round(min(math.hypot(r["xn"], r["yn"]) for r in rows), 3),
                             round(max(math.hypot(r["xn"], r["yn"]) for r in rows), 3)] if rows else None,
        "blur_x": blur_trend(rows, "x"), "blur_y": blur_trend(rows, "y"),
        "astigmatism_x_minus_y_um": {"median": round(float(np.median(astig)), 3), "n": len(astig)} if astig else None,
        "distortion": distortion_fit(rows),
    }
    esf = {ax: edge_profiles(img, pf.fits, rows, clip, pol, px_um, ax) for ax in ("x", "y")}
    for ax in ("x", "y"):
        e = esf[ax]
        summary[f"edge_{ax}"] = None if e is None else {k: (round(v, 3) if isinstance(v, float) else v)
                                                        for k, v in e.items() if k in (
                                                            "bar_sets", "samples", "clipped", "bin_px", "mtf50_lp_per_mm",
                                                            "mtf20_lp_per_mm", "lsf_sd_px", "lsf_sd_um")}
    # slanted edge: pooled, and per bar set across the field (x: across the vertical bars, y: the horizontal)
    top = float(raw.max())
    sat_level = top if float(np.mean(raw >= top)) > 1e-4 else None
    goff = getattr(pf, "goff", 0)
    with np.errstate(all="ignore"):
        # the same window as the reader's: from the PSF fit's core width when there is one
        sig_se = res["mtf"]["core_sigma_px"] if res.get("mtf") else sigma0
        se = usaf_mtf.slanted_edge_mtf(raw, pf, res["elements"], sig_se, px_um, pol, sat_level=sat_level)
        h_req = max(4.0, 4.0 * max(sig_se, 0.25))
        for r in rows:
            r["se_mtf50_lp_per_mm"] = r["se_mtf50_cyc_per_px"] = r["se_edges"] = None
            if r["w_px"] < 2 * h_req:
                continue
            name = f"G{r['group'] + goff}E{r['element']}{r['key'][-1]}"
            one = usaf_mtf.slanted_edge_mtf(raw, pf, res["elements"], sig_se, px_um, pol, sat_level=sat_level,
                                            sets=[name])
            tag = r["key"][-1]
            if one.get(f"mtf_{tag}") is not None:
                r["se_mtf50_cyc_per_px"] = one[f"mtf50_{tag}_cyc_per_px"]
                r["se_mtf50_lp_per_mm"] = one[f"mtf50_{tag}_lp_per_mm"]
                r["se_edges"] = one[f"edges_used_{tag}"]
    summary["slanted_edge"] = {k: v for k, v in se.items() if not k.startswith("_") and not k.startswith("esf_")
                               and not k.startswith("freq") and not k.startswith("mtf_")}
    for tag, ax_ in (("V", "x"), ("H", "y")):
        summary["slanted_edge"][f"along_{ax_}"] = f"mtf50_{tag}: across the {'vertical' if tag == 'V' else 'horizontal'} bars"
    per = [r for r in rows if r["se_mtf50_lp_per_mm"]]
    summary["slanted_edge_per_bar_set"] = len(per)
    notes = []
    if clip < 0.999:
        notes.append(f"the camera clips at {clip:.2f} of the bar level: the fit models it, but the edge profiles "
                     "near the bar level are flattened, so the MTF is only approximate")
    cov = summary["field_coverage_r"]
    if cov and cov[1] < 0.5:
        notes.append(f"the target covers the field only out to r = {cov[1]:.2f} of the half-diagonal: trends "
                     "across the field (tilt, curvature, distortion) are extrapolated beyond that")
    ok = [r for r in rows if r["ok"]]
    if len(ok) >= 8:
        rr = np.array([math.hypot(r["xn"], r["yn"]) for r in ok]); lw = np.log(np.array([r["w_px"] for r in ok]))
        cc = float(np.corrcoef(rr, lw)[0, 1]) if np.ptp(rr) > 0 and np.ptp(lw) > 0 else 0.0
        summary["size_field_correlation"] = round(cc, 3)
        if abs(cc) > 0.5:
            notes.append(f"bar-set size and field position go together here (correlation {cc:+.2f}: the small "
                         "groups sit {} the frame). A real PSF has a sharp core and wider tails, and a Gaussian fitted to "
                         "large bars sees more of the tails, so part of the blur trend may be bar size, not field. "
                         "Image the target at several positions in the field to separate them."
                         .format("near the centre of" if cc > 0 else "towards the edge of"))
    summary["notes"] = notes

    if out_dir is not None:
        out_dir = Path(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        stem = image_path.stem
        full = dict(summary, bar_sets=rows, edge_profiles=esf,
                    slanted_edge={k: v for k, v in se.items() if not k.startswith("_")})
        (out_dir / f"{stem}_field.json").write_text(json.dumps(full, indent=1, default=float))
        cols = ["key", "group", "element", "bars", "axis", "x_px", "y_px", "dir_deg", "w_px", "sigma_px",
                "sigma_err_px", "sigma_um", "sigma_optics_um", "mag", "mag_err", "shift_px", "r2", "snr", "ok",
                "se_mtf50_lp_per_mm", "se_mtf50_cyc_per_px", "se_edges"]
        with open(out_dir / f"{stem}_field.csv", "w", newline="") as fh:
            wr = csv.DictWriter(fh, fieldnames=cols, extrasaction="ignore")
            wr.writeheader()
            wr.writerows(rows)
        if plots:
            draw_field(img, rows, summary, esf, px_um, out_dir / f"{stem}_field_map.png", se)
            if se.get("freq_cyc_per_px") and (se.get("mtf_H") is not None or se.get("mtf_V") is not None
                                              or se.get("edges_H") or se.get("edges_V")):
                usaf_mtf.draw_slanted_edge(raw, se, image_path.name, out_dir / f"{stem}_field_slanted_edge.png")
    if verbose:
        print_summary(summary)
    return summary, rows, esf


def print_summary(s):
    print(f"=== {s['image']}: {s['bar_sets_trusted']}/{s['bar_sets_fitted']} bar sets trusted, "
          f"{s['pixel_size_um']} µm/px, field covered r = {s['field_coverage_r']}")
    for ax in ("x", "y"):
        b = s[f"blur_{ax}"]
        if b:
            terms = ", ".join(f"{k} {b[k]:+.3f}±{b[k + '_err']:.3f}" for k in ("const", "x", "y", "r2") if k in b)
            print(f"  blur along {ax}: median sigma {b['median_um']} µm; fit {terms} µm; rms {b['rms_um']} µm")
        e = s[f"edge_{ax}"]
        if e:
            print(f"  edge along {ax}: LSF sd {e['lsf_sd_um']} µm, MTF50 {e['mtf50_lp_per_mm']} lp/mm, "
                  f"MTF20 {e['mtf20_lp_per_mm']} lp/mm ({e['samples']} px samples)")
    se = s.get("slanted_edge") or {}
    for tag, ax in (("V", "x"), ("H", "y")):
        if se.get(f"mtf50_{tag}_lp_per_mm"):
            print(f"  slanted edge along {ax}: MTF50 {se[f'mtf50_{tag}_lp_per_mm']} lp/mm "
                  f"({se[f'edges_used_{tag}']} edges of {', '.join(b[:-1] for b in se[f'bar_sets_{tag}'])})")
        elif se.get(f"why_not_{tag}"):
            print(f"  slanted edge along {ax}: none ({se[f'why_not_{tag}']})")
    if s.get("slanted_edge_per_bar_set"):
        print(f"  slanted-edge MTF50 for {s['slanted_edge_per_bar_set']} bar sets on their own (in the CSV and the map)")
    if s["astigmatism_x_minus_y_um"]:
        print(f"  x minus y blur (same element): median {s['astigmatism_x_minus_y_um']['median']} µm")
    d = s["distortion"]
    if d and "k1" in d:
        print(f"  distortion: k1 {d['k1']:+.5f} ± {d['k1_err']:.5f} ({d['distortion_at_corner_pct']:+.3f} % at the "
              f"frame corner, {d['distortion_at_edge_of_coverage_pct']:+.3f} % at the edge of the target); "
              f"magnification rms {d['mag_rms_pct']} %, {d['outliers']} outliers left out")
    elif d:
        print("  distortion:", d.get("note"))
    for n in s["notes"]:
        print("note:", n)


def draw_field(img, rows, s, esf, px_um, path, se=None):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import LineCollection

    se = se or {}
    fig, ax = plt.subplots(2, 3, figsize=(20, 11))
    H, W = img.shape
    lo, hi = np.percentile(img, [0.5, 99.5])
    a = ax[0, 0]
    a.imshow(np.clip((img - lo) / max(hi - lo, 1e-6), 0, 1), cmap="gray", vmin=0, vmax=1.6)
    ok = [r for r in rows if r["ok"]]
    if ok:
        sg = np.array([r["sigma_um"] for r in ok])
        norm = matplotlib.colors.Normalize(np.percentile(sg, 5), np.percentile(sg, 95))
        segs, cols = [], []
        for r in ok:
            L = max(r["w_px"] * 2.5, 6)
            t = math.radians(r["dir_deg"])
            dx, dy = 0.5 * L * math.cos(t), 0.5 * L * math.sin(t)
            segs.append([(r["x_px"] - dx, r["y_px"] - dy), (r["x_px"] + dx, r["y_px"] + dy)])
            cols.append(plt.cm.plasma(norm(r["sigma_um"])))
        a.add_collection(LineCollection(segs, colors=cols, linewidths=3))
        fig.colorbar(plt.cm.ScalarMappable(norm=norm, cmap="plasma"), ax=a, label="blur σ (µm), along the line")
        xs = [r["x_px"] for r in ok]; ys = [r["y_px"] for r in ok]
        pad = 0.15 * max(np.ptp(xs), np.ptp(ys), 50)
        a.set_xlim(max(0, min(xs) - pad), min(W, max(xs) + pad)); a.set_ylim(min(H, max(ys) + pad), max(0, min(ys) - pad))
    a.set_title("Blur per bar set (each line: the direction it measures)")
    a.set_xticks([]); a.set_yticks([])

    a = ax[0, 1]
    for axis, col in (("x", "tab:blue"), ("y", "tab:orange")):
        sel = [r for r in rows if r["axis"] == axis]
        good = [r for r in sel if r["ok"]]
        rr = [math.hypot(r["xn"], r["yn"]) for r in good]
        a.errorbar(rr, [r["sigma_um"] for r in good], yerr=[r["sigma_err_um"] for r in good], fmt="none",
                   ecolor=col, alpha=0.6)
        a.scatter(rr, [r["sigma_um"] for r in good], s=[6 + 3 * r["w_px"] for r in good], color=col, alpha=0.75,
                  label=f"along {axis}")
        bad = [r for r in sel if not r["ok"]]
        if bad:
            a.plot([math.hypot(r["xn"], r["yn"]) for r in bad], [r["sigma_um"] for r in bad], "x", color="gray", ms=6)
    a.set_xlabel("field position r (1 = frame corner)"); a.set_ylabel("blur σ (µm at the sample, incl. pixel)")
    a.set_title("Blur across the field (marker size: line width; grey ×: not trusted)")
    a.legend(); a.grid(alpha=0.3)

    a = ax[1, 0]
    sel = [r for r in rows if r["ok"] and r["mag_err"] < 0.01]
    d = s["distortion"]
    if sel:
        q = np.array([r["q"] for r in sel]); m = np.array([r["mag"] for r in sel])
        out = np.array([r.get("distortion_outlier", False) for r in sel])
        a.errorbar(q[~out], 100 * (m[~out] - np.median(m)), yerr=100 * np.array([r["mag_err"] for r in sel])[~out],
                   fmt="o", ms=4)
        if out.any():
            a.plot(q[out], 100 * (m[out] - np.median(m)), "x", color="gray", ms=7, label="left out (outlier)")
        if d and "k1" in d:
            qq = np.linspace(q.min(), q.max(), 50)
            a.plot(qq, 100 * d["k1"] * (qq - np.median(q)), "r-", label=f"k1 = {d['k1']:+.4f}")
            a.legend()
    a.set_xlabel("r² + 2 (r·d)²  (radial distortion grows linearly in this)")
    a.set_ylabel("local magnification − median (%)")
    a.set_title("Distortion: magnification of each bar set across its bars"); a.grid(alpha=0.3)

    a = ax[1, 1]
    for axis, col in (("x", "tab:blue"), ("y", "tab:orange")):
        e = esf[axis]
        if e:
            a.plot(e["f_lp_per_mm"], e["mtf"], color=col,
                   label=f"along {axis}: MTF50 {e['mtf50_lp_per_mm'] or float('nan'):.0f} lp/mm")
    a.axhline(0.2, color="gray", lw=0.8, ls=":")
    a.set_xlabel("spatial frequency (lp/mm at the sample)"); a.set_ylabel("MTF")
    for tag, axis, col in (("V", "x", "navy"), ("H", "y", "saddlebrown")):
        if se.get(f"mtf_{tag}") is not None and se.get("freq_lp_per_mm"):
            fl = np.array(se["freq_lp_per_mm"]); fc = np.array(se["freq_cyc_per_px"])
            m50 = se.get(f"mtf50_{tag}_lp_per_mm")
            a.plot(fl[fc <= 0.5], np.array(se[f"mtf_{tag}"])[fc <= 0.5], "-.", color=col,
                   label=f"slanted edge along {axis}: MTF50 {m50 if m50 else float('nan'):.0f} lp/mm "
                         f"({se[f'edges_used_{tag}']} edges)")
    a.set_ylim(0, 1.05); a.set_xlim(0, None); a.grid(alpha=0.3); a.legend(fontsize=8, loc="upper right")
    a.set_title("MTF from the edges of the largest bar sets: Gaussian-edge fit (solid), slanted edge (dash-dot)",
                fontsize=9)
    ins = a.inset_axes([0.6, 0.3, 0.37, 0.25])
    for axis, col in (("x", "tab:blue"), ("y", "tab:orange")):
        e = esf[axis]
        if e:
            ins.plot(np.array(e["x_px"]) * px_um, e["lsf"] / np.max(e["lsf"]), color=col)
    ins.set_title("LSF", fontsize=8); ins.set_xlabel("µm", fontsize=8); ins.tick_params(labelsize=7)

    # slanted-edge MTF50 of each suitable bar set on its own, across the field
    a = ax[0, 2]
    per = [r for r in rows if r.get("se_mtf50_lp_per_mm")]
    if per:
        sc = np.array([r["se_mtf50_lp_per_mm"] for r in per])
        norm2 = matplotlib.colors.Normalize(np.percentile(sc, 5), np.percentile(sc, 95))
        a.imshow(np.clip((img - lo) / max(hi - lo, 1e-6), 0, 1), cmap="gray", vmin=0, vmax=1.6)
        for r in per:
            L = max(r["w_px"] * 2.5, 6)
            t = math.radians(r["dir_deg"])
            dx, dy = 0.5 * L * math.cos(t), 0.5 * L * math.sin(t)
            a.plot([r["x_px"] - dx, r["x_px"] + dx], [r["y_px"] - dy, r["y_px"] + dy], lw=4,
                   color=plt.cm.viridis(norm2(r["se_mtf50_lp_per_mm"])))
            a.annotate(f"{r['se_mtf50_lp_per_mm']:.0f}", (r["x_px"], r["y_px"]), fontsize=7, color="yellow",
                       xytext=(3, 3), textcoords="offset points")
        fig.colorbar(plt.cm.ScalarMappable(norm=norm2, cmap="viridis"), ax=a, label="slanted-edge MTF50 (lp/mm)")
        xs = [r["x_px"] for r in rows]; ys = [r["y_px"] for r in rows]       # the whole target, as on the left
        pad = 0.15 * max(np.ptp(xs), np.ptp(ys), 50)
        a.set_xlim(max(0, min(xs) - pad), min(W, max(xs) + pad)); a.set_ylim(min(H, max(ys) + pad), max(0, min(ys) - pad))
        a.set_title("Slanted-edge MTF50 of each large bar set on its own\n(each line: the direction it measures)",
                    fontsize=9)
    else:
        a.text(0.5, 0.5, "no bar set large enough and unclipped\nfor a slanted-edge MTF on its own", ha="center",
               va="center", transform=a.transAxes)
    a.set_xticks([]); a.set_yticks([])

    a = ax[1, 2]
    for axis, col in (("x", "tab:blue"), ("y", "tab:orange")):
        sel = [r for r in rows if r["axis"] == axis and r.get("se_mtf50_lp_per_mm") and r["ok"]]
        if sel:
            # the Gaussian fit's MTF50 for comparison: a Gaussian of sigma has MTF50 at sqrt(ln 2 / 2) / (pi sigma)
            g50 = [1000 * math.sqrt(math.log(2) / 2) / (math.pi * r["sigma_um"]) if r["sigma_um"] > 0 else np.nan
                   for r in sel]
            a.scatter(g50, [r["se_mtf50_lp_per_mm"] for r in sel], color=col, s=[8 + 2 * r["w_px"] for r in sel],
                      alpha=0.75, label=f"along {axis}")
    lim = a.get_xlim()[1] if a.has_data() else 1
    lim = max(lim, a.get_ylim()[1] if a.has_data() else 1)
    a.plot([0, lim], [0, lim], "k:", lw=0.8, label="equal")
    a.set_xlim(0, lim); a.set_ylim(0, lim)
    a.set_xlabel("MTF50 of the fitted Gaussian blur (lp/mm)"); a.set_ylabel("slanted-edge MTF50 (lp/mm)")
    a.set_title("Per bar set: slanted edge against the Gaussian fit\n(above the line: the PSF has a sharper core "
                "than a Gaussian, with wider tails)", fontsize=9)
    a.grid(alpha=0.3)
    if a.has_data():
        a.legend(fontsize=8)

    fig.suptitle(f"{s['image']}: field map ({s['pixel_size_um']} µm/px)")
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("images", nargs="+")
    ap.add_argument("--template", default=str(HERE / "USAF1951_G2-G7_0.5um_px.png"))
    ap.add_argument("--pixel-size", type=float, default=None, help="µm/px at the sample, within x/÷2")
    ap.add_argument("--out", default=None, help="output folder (default: field_map_results/ next to the image)")
    ap.add_argument("--no-plots", action="store_true")
    a = ap.parse_args()
    tpl = R.Template(Path(a.template))
    for im in a.images:
        im = Path(im)
        out = Path(a.out) if a.out else im.parent / "field_map_results"
        field_map(im, tpl, a.pixel_size, out, not a.no_plots)


if __name__ == "__main__":
    main()
