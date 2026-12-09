#!/usr/bin/env python3
"""Check usaf_field_map.py on images with a known field: blur that tilts across the frame, astigmatism, and
barrel distortion, applied to a simulated USAF image of the matched-filter benchmark (Gaussian blur 2 µm,
2.4 µm pixels, slide rotated -28°).

    python validate_field_map.py        # writes validation/ and prints fitted vs true values
"""
import json
import math
from pathlib import Path

import cv2
import numpy as np

import usaf_registration_reader as R
import usaf_field_map as F

HERE = Path(__file__).resolve().parent
SRC = HERE.parent / "USAF_matched_filter_reader" / "benchmark" / "images" / "synthetic" / "synA_s2.0.png"
OUT = HERE / "validation"
PIX = 2.4


def norm_grid(shape):
    H, W = shape
    Rn = 0.5 * math.hypot(W, H)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    return (xx - W / 2) / Rn, (yy - H / 2) / Rn, Rn


def varying_blur(img, sig_map, levels):
    """Blur whose sigma (px) changes across the frame: blend copies blurred at `levels` by sig_map."""
    stack = [img if s == 0 else cv2.GaussianBlur(img, (0, 0), s) for s in levels]
    out = np.zeros_like(img)
    s = np.clip(sig_map, levels[0], levels[-1])
    for i in range(len(levels) - 1):
        a, b = levels[i], levels[i + 1]
        m = (s >= a) & (s <= b)
        f = (s - a) / (b - a)
        # blend variances, not sigmas: Gaussian widths add in quadrature
        out = np.where(m, (1 - f) * stack[i] + f * stack[i + 1], out)
    return out


def barrel(img, k1):
    """x_d = x_u (1 + k1 r_u²) about the frame centre (r = 1 at the corners)."""
    xn, yn, Rn = norm_grid(img.shape)
    H, W = img.shape
    xu, yu = xn.copy(), yn.copy()
    for _ in range(5):                                   # invert by fixed-point iteration
        r2 = xu * xu + yu * yu
        xu, yu = xn / (1 + k1 * r2), yn / (1 + k1 * r2)
    return cv2.remap(img, (xu * Rn + W / 2).astype(np.float32), (yu * Rn + H / 2).astype(np.float32),
                     cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def main():
    OUT.mkdir(exist_ok=True)
    base = cv2.imread(str(SRC), cv2.IMREAD_UNCHANGED).astype(np.float32)
    xn, yn, _ = norm_grid(base.shape)
    tpl = R.Template()
    s0 = math.sqrt(2.0 ** 2 + PIX ** 2 / 12)            # base blur incl. pixel, µm
    cases = {
        # extra isotropic blur rising along x: sigma_add = 0.5 + 2.5 (x + 0.7) px over the target's span
        "tilt": dict(sig=lambda: 0.5 + 2.5 * np.clip(xn + 0.7, 0, None), k1=0.0, astig=0.0),
        # constant extra blur along the image's x only: 1.5 px
        "astig": dict(sig=None, k1=0.0, astig=1.5),
        # barrel distortion, -3 % at the frame corner
        "barrel": dict(sig=None, k1=-0.03, astig=0.0),
    }
    report = {}
    for name, c in cases.items():
        img = base.copy()
        if c["sig"] is not None:
            img = varying_blur(img, c["sig"](), [0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 5.0])
        if c["astig"]:
            img = cv2.GaussianBlur(img, (0, 0), sigmaX=c["astig"], sigmaY=0.01)
        if c["k1"]:
            img = barrel(img, c["k1"])
        p = OUT / f"field_{name}.png"
        cv2.imwrite(str(p), np.clip(img, 0, 255).astype(np.uint8))
        s, rows, _ = F.field_map(p, tpl, out_dir=OUT, verbose=True)
        r = {"blur_x": s["blur_x"], "blur_y": s["blur_y"], "distortion": s["distortion"]}
        if name == "tilt":
            # truth per bar set: sqrt(s0² + (sigma_add px · 2.4)²); compare
            ok = [q for q in rows if q["ok"]]
            tru = np.array([math.sqrt(s0 ** 2 + ((0.5 + 2.5 * max(q["xn"] + 0.7, 0)) * PIX) ** 2) for q in ok])
            fit = np.array([q["sigma_um"] for q in ok])
            r["per_set_error_um"] = {"median": round(float(np.median(fit - tru)), 3),
                                     "rms": round(float(np.sqrt(np.mean((fit - tru) ** 2))), 3), "n": len(ok)}
            print(f"  TRUTH: per-bar-set sigma error median {r['per_set_error_um']['median']} µm, "
                  f"rms {r['per_set_error_um']['rms']} µm over {len(ok)} bar sets")
        if name == "astig":
            th = math.radians(-28.0)
            ex = math.sqrt(s0 ** 2 + (c["astig"] * PIX * math.cos(th)) ** 2)
            ey = math.sqrt(s0 ** 2 + (c["astig"] * PIX * math.sin(th)) ** 2)
            r["truth"] = {"sigma_x_um": round(ex, 3), "sigma_y_um": round(ey, 3)}
            print(f"  TRUTH: sigma along slide x {ex:.3f} µm, along y {ey:.3f} µm")
        if name == "barrel":
            r["truth"] = {"k1": c["k1"]}
            print(f"  TRUTH: k1 {c['k1']}")
        report[name] = r
    (OUT / "validation.json").write_text(json.dumps(report, indent=1, default=float))


if __name__ == "__main__":
    main()
