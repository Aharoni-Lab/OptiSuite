"""
Pairs of synthetic images from one microscope: a USAF 1951 slide and a sector star, with the truth, to test the combined
reader (combined_reader.py).

Both images of a pair go through the same simulated optics, light and camera: ../Sector_star_reader/generate_lab.py, which
uses wave optics (Abbe's method for a chrome slide lit through a condenser, the incoherent image for fluorescence or
diffuse light), aberrations as measured on real objectives (field-dependent, with on-axis coma and astigmatism, trefoil,
higher orders the fit doesn't have, axial color), stray light, dust, noise and 8-16 bit cameras. What differs from image to
image is what does at the bench: the target, how it lies, the exposure, and the focus (in 60 % of the pairs refocused after
the slides were swapped, by 0.03-0.12 waves RMS).

    python make_pairs.py --out images --n 40 --workers 8
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
for d in ("Sector_star_reader", "USAF_synthetic_benchmark", "USAF_matched_filter_reader"):
    sys.path.insert(0, str(HERE.parent / d))
import generate_lab as L  # noqa: E402
import make_realistic as R  # noqa: E402


def sample(rng) -> dict:
    """The microscope and the star: as generate_lab draws them, for objectives a USAF slide (up to group 7) can test."""
    while True:
        p = L.sample(rng)
        ob = p["objective"]
        if not (ob["NA"] <= 0.5 and 0.15 <= p["pixel_size_um"] <= 2.5 and 1.0 <= p["airy_radius_px"] <= 4.5):
            continue
        if min(p["width"], p["height"]) * p["pixel_size_um"] < 300:                    # (the slide's finest two groups fill 300 µm)
            continue
        if p["cut"] or p["light"] == "reflected" or p["exposure"] > 1 or p["width"] * p["height"] > 2.0e6:
            continue
        if p["radius_px"] < 0.22 * min(p["width"], p["height"]) or p["cycles"] / (2 * np.pi * p["radius_px"]) > 0.3 / p["airy_radius_px"] * 0.61:
            continue
        break
    # each image is taken with the star where the user put it: anywhere in the frame, not always near its middle
    m = p["radius_px"] + 6
    p["center_px"] = [float(rng.uniform(m, p["width"] - m)), float(rng.uniform(m, p["height"] - m))]
    p["neighbors"], p["glare"], p["jpeg_quality"] = False, min(p["glare"], 0.1), None
    p["distortion_k1"] = 0.0
    return p


def usaf_target(p, x0, y0, nx, ny, S, rng):
    """The clear-area share of a USAF slide on the fine grid of generate_lab.render."""
    q = p["usaf"]
    cam = R.Camera({"width": p["width"], "height": p["height"], "distortion_k1": 0.0, "rotation_deg": q["rotation_deg"],
                    "mirrored": q["mirrored"], "pixel_um": p["pixel_size_um"]}, q["origin_um"])
    fine = 5                                                              # slide samples per camera pixel
    pad = int(-x0) + 2
    canvas, (X0, Y0, r_o) = R.render_object(cam, {"pixel_um": p["pixel_size_um"] * R.OS / fine}, pad)
    m = np.empty((ny, nx), np.float32)
    xs = x0 + np.arange(nx) / S
    for a in range(0, ny, 512):
        X, Y = np.meshgrid(xs, y0 + np.arange(a, min(ny, a + 512)) / S)
        ob = cam.inverse(np.stack([X.ravel(), Y.ravel()], 1))
        m[a:a + 512] = cv2.remap(canvas, ((ob[:, 0] - X0) / r_o - 0.5).reshape(X.shape).astype(np.float32),
                                 ((ob[:, 1] - Y0) / r_o - 0.5).reshape(X.shape).astype(np.float32), cv2.INTER_LINEAR,
                                 borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    if q["polarity"] == "dark-bars":
        m = 1 - m
    return L.soil(p, m, S, rng)


def usaf_view(p, rng) -> dict:
    """How the slide lies: the finest elements this objective resolves somewhere near the middle of the frame."""
    f_lim = min(200.0, 0.55 * 2 * p["objective"]["NA"] / 0.55 * 1000)      # lp/mm
    e = min(R.SCORED, key=lambda e: abs(math.log(2 ** (e.group + (e.element - 1) / 6) / f_lim)))
    c = np.mean([[(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2] for r in (e.h_lines, e.v_lines)], 0)
    fov = np.array([p["width"], p["height"]]) * p["pixel_size_um"]
    c = c + rng.uniform(-0.3, 0.3, 2) * fov.min()
    rot = float(rng.choice([0, 90, 180, 270]) + rng.normal(0, 4))
    return {"rotation_deg": rot % 360, "mirrored": bool(rng.random() < 0.5), "origin_um": [float(v) for v in c],
            "polarity": "dark-bars" if rng.random() < 0.4 else "bright-bars"}


def truth_wavefront(p, xy) -> list:
    """(defocus, spherical, coma x, y, astigmatism 0°, 45°, trefoil x, y), RMS waves, at camera points xy, in the readers'
    sign convention (generate_lab's pupil is turned by 180° against it, which changes the sign of the odd terms)."""
    lam = float(np.average(p["wavelengths_um"], weights=p["spectrum_weights"]))
    out = []
    for x, y in xy:
        P = L.Pupil(p, ((x - p["optical_axis_px"][0]) / p["field_radius_px"], (y - p["optical_axis_px"][1]) / p["field_radius_px"]))
        out.append([P.focus + P.color * (lam - 0.55) / 0.1, P.sph, -P.cx, -P.cy, P.a0, P.a45, -P.ho[0], -P.ho[1]])
    return out


def make_one(a) -> str:
    i, seed, out = a
    rng = np.random.default_rng([seed, i])
    p = sample(rng)
    p["refocus"] = float(rng.choice([-1, 1]) * rng.uniform(0.03, 0.12)) if rng.random() < 0.6 else 0.0
    star, usaf = p, copy.deepcopy(p)
    usaf["usaf"] = usaf_view(p, rng)
    usaf["aberrations"]["defocus"] += p["refocus"]
    if usaf["usaf"]["polarity"] == "dark-bars":
        usaf["glare"] = min(usaf["glare"], 0.05)
    name = f"pair_{i:03d}"
    W, H = p["width"], p["height"]
    grid = [(x, y) for y in np.linspace(0.05, 0.95, 5) * H for x in np.linspace(0.05, 0.95, 5) * W]
    rec = {"star": f"{name}_star.png", "usaf": f"{name}_usaf.png", "params": p, "usaf_view": usaf["usaf"],
           "airy_radius_px_550nm": 0.61 * 0.55 / p["objective"]["NA"] / p["pixel_size_um"],
           "grid_px": np.array(grid).tolist(), "wavefront_star": truth_wavefront(star, grid), "wavefront_usaf": truth_wavefront(usaf, grid)}
    r2 = np.random.default_rng([seed, i, 7])
    img, P, g = L.render(star, r2)
    rec["star_truth"] = L.truth(star, P, g)
    L.save(out / f"{name}_star", img, star)
    keep = L.target
    L.target = usaf_target
    try:
        img, _, _ = L.render(usaf, r2)
    finally:
        L.target = keep
    L.save(out / f"{name}_usaf", img, usaf)
    (out / f"{name}.json").write_text(json.dumps(rec))
    ob = p["objective"]
    return f"{name} {ob['magnification']}x/{ob['NA']} pixel {p['pixel_size_um']:.2f} µm, {p['light']}"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=HERE / "images")
    ap.add_argument("--n", type=int, default=40)
    ap.add_argument("--only", type=int, nargs="+", help="just these pairs (numbers)")
    ap.add_argument("--seed", type=int, default=20261222)
    ap.add_argument("--workers", type=int, default=6)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    jobs = [(i, a.seed, a.out) for i in (a.only or range(a.n)) if not (a.out / f"pair_{i:03d}.json").exists()]
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(make_one, jobs):
            print(r, flush=True)


if __name__ == "__main__":
    main()
