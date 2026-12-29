"""
Sets of synthetic images from one microscope: a USAF 1951 slide, a sector star and a grid distortion target, with the
truth, to test analyze.py.

All three images of a set go through the same simulated optics, light and camera (../Sector_star_reader/generate_lab.py:
wave optics for chrome slides lit through a condenser, incoherent imaging for fluorescence or diffuse light, aberrations
that change over the field, stray light, dust, noise, 8-16 bit cameras) and the same distortion. What differs is what
does at the bench: the target, how it lies, the exposure, and the focus (in 60 % of the swaps the slide ends up
0.03-0.12 waves RMS out of the star's focus).

    python3 make_sets.py --out images --n 40 --workers 8
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "USAF_and_star"))
import make_pairs as MP  # noqa: E402  (puts the other folders on the path too)

L, R, G = MP.L, MP.R, MP.L.G
PITCHES = {"lines": [5, 10, 25, 50, 100, 125, 250, 500], "dots": [12.5, 25, 50, 100, 125, 250, 500, 1000], "checkerboard": [10, 25, 50, 100, 250, 500]}
WIDTH = {"lines": [0.05, 0.08, 0.10, 0.10, 0.15, 0.20], "dots": [0.5, 0.5, 0.5, 0.4, 0.25], "checkerboard": [1.0]}
FREQ = np.round(np.arange(0, 0.5001, 0.01), 3)
#: where the true MTF is written down: frame center, edge middles, corners (shares of the half width and height)
SPOTS = [(0, 0), (0.9, 0), (-0.9, 0), (0, 0.9), (0, -0.9), (0.9, 0.9), (-0.9, 0.9), (0.9, -0.9), (-0.9, -0.9)]


def usaf_target(p, x0, y0, nx, ny, S, rng):
    """make_pairs' slide, seen through the distortion: its camera looks up undistorted positions."""
    if not p["distortion_k1"]:
        return MP.usaf_target(p, x0, y0, nx, ny, S, rng)
    keep = R.Camera.inverse

    def inverse(self, xd):
        x, y = G.undistort(p, xd[:, 0], xd[:, 1])
        return keep(self, np.stack([x, y], 1))
    q = dict(p, distortion_k1=0.0)
    R.Camera.inverse = inverse
    try:
        # (undistorted positions may lie a little outside the frame's own margin)
        return MP.usaf_target(dict(q), x0, y0, nx, ny, S, rng)
    finally:
        R.Camera.inverse = keep


def grid_target(p, x0, y0, nx, ny, S, rng):
    """The clear-area share of a grid distortion target on the fine grid of generate_lab.render."""
    q = p["grid"]
    a = math.radians(q["rotation_deg"])
    c, s = math.cos(a), math.sin(a)
    m = np.empty((ny, nx), np.float32)
    xs = x0 + np.arange(nx) / S
    ramp = 1 / (q["pitch_px"] * S)
    w = q["width"] + 2 * p["edge_bias_um"] / q["pitch_um"]
    step = max(1, int(3e6 // nx))
    for r in range(0, ny, step):
        X, Y = np.meshgrid(xs, y0 + np.arange(r, min(ny, r + step)) / S)
        X, Y = G.undistort(p, X, Y)
        X, Y = X - q["origin_px"][0], Y - q["origin_px"][1]
        u, v = (c * X + s * Y) / q["pitch_px"], (-s * X + c * Y) / q["pitch_px"]
        iu, iv = np.round(u), np.round(v)
        fu, fv = u - iu, v - iv
        if q["kind"] == "dots":
            t = np.clip((w / 2 - np.hypot(fu, fv)) / ramp + 0.5, 0, 1)
        elif q["kind"] == "lines":
            t = 1 - (1 - np.clip((w / 2 - np.abs(fu)) / ramp + 0.5, 0, 1)) * (1 - np.clip((w / 2 - np.abs(fv)) / ramp + 0.5, 0, 1))
        else:
            sg = np.where((iu + iv) % 2 == 0, 1.0, -1.0)
            e = [2 * np.clip((0.5 - np.abs(f)) / ramp + 0.5, 0.5, 1) - 1 for f in (fu, fv)]
            t = 0.5 + 0.5 * sg * e[0] * e[1]
        m[r:r + step] = t if q["polarity"] == "bright" else 1 - t
    return L.soil(p, m, S, rng)


def grid_view(p, rng) -> dict:
    """A grid as one would pick it for this field: at least some 6 periods across, coarser than the blur."""
    short, px = min(p["width"], p["height"]), p["pixel_size_um"]
    kinds = [k for k in PITCHES if any(max(28, 9 * p["airy_radius_px"]) < d / px < short / 6 for d in PITCHES[k])]
    kind = str(rng.choice(kinds, p=np.array([{"lines": 0.4, "dots": 0.4, "checkerboard": 0.2}[k] for k in kinds])
                          / sum({"lines": 0.4, "dots": 0.4, "checkerboard": 0.2}[k] for k in kinds)))
    pitch = float(rng.choice([d for d in PITCHES[kind] if max(28, 9 * p["airy_radius_px"]) < d / px < short / 6]))
    width = [w for w in WIDTH[kind] if w * pitch / px > 1.2 and w * pitch >= 0.8] or [max(WIDTH[kind])]
    return {"kind": kind, "pitch_um": pitch, "pitch_px": pitch / px, "width": float(rng.choice(width)),
            "rotation_deg": float(rng.normal(0, 3) if rng.random() < 0.8 else rng.uniform(-45, 45)),
            "origin_px": [float(rng.uniform(0.4, 0.6) * p["width"]), float(rng.uniform(0.4, 0.6) * p["height"])],
            "polarity": "bright" if rng.random() < 0.35 else "dark"}


def sample(rng) -> dict:
    while True:
        p = MP.sample(rng)
        px, short = p["pixel_size_um"], min(p["width"], p["height"])
        if any(max(28, 9 * p["airy_radius_px"]) < d / px < short / 6 for k in PITCHES for d in PITCHES[k]):
            break
    # distortion at the corner: well under 1 % for a good microscope, a few percent for a simple or miniature one
    u = rng.random()
    p["distortion_k1"] = 0.0 if u < 0.1 else float(rng.uniform(-0.01, 0.01)) if u < 0.6 else float(rng.uniform(-0.05, 0.035))
    return p


def true_mtf(p, light_incoherent=False) -> list:
    """The MTF at SPOTS, mean over 8 directions, of the camera's image (as generate_lab.truth, at given places)."""
    W, H = p["width"], p["height"]
    out = []
    cw = L.channel_weights(p).mean(0)
    f = FREQ[1:]
    for a, b in SPOTS:
        x, y = (W - 1) / 2 * (1 + a), (H - 1) / 2 * (1 + b)
        pup = L.Pupil(p, ((x - p["optical_axis_px"][0]) / p["field_radius_px"], (y - p["optical_axis_px"][1]) / p["field_radius_px"]))
        tot = np.zeros(len(f))
        for d in np.arange(8) * math.pi / 8:
            z, n = 0, 0
            for li, lam in enumerate(p["wavelengths_um"]):
                t, T0 = L.grating_transfer(p, pup, lam, f, d, light_incoherent)
                z, n = z + cw[li] * t, n + cw[li] * T0
            tot += np.abs(z / n) * np.abs(np.sinc(f * math.cos(d)) * np.sinc(f * math.sin(d))) / 8
        tot *= np.exp(-2 * np.pi ** 2 * p["diffusion_px"] ** 2 * f ** 2) * (1 - p["halo"] + p["halo"] * np.exp(-2 * np.pi ** 2 * p["halo_sigma_px"] ** 2 * f ** 2))
        out.append([1.0] + [round(float(v), 5) for v in tot])
    return out


def make_one(a) -> str:
    i, seed, out = a
    rng = np.random.default_rng([seed, i])
    p = sample(rng)
    p["refocus"] = {k: float(rng.choice([-1, 1]) * rng.uniform(0.03, 0.12)) if rng.random() < 0.6 else 0.0 for k in ("usaf", "grid")}
    star, usaf, grid = p, copy.deepcopy(p), copy.deepcopy(p)
    usaf["usaf"], grid["grid"] = MP.usaf_view(p, rng), grid_view(p, rng)
    for q, k in ((usaf, "usaf"), (grid, "grid")):
        q["aberrations"]["defocus"] += p["refocus"][k]
    if usaf["usaf"]["polarity"] == "dark-bars":
        usaf["glare"] = min(usaf["glare"], 0.05)
    name = f"set_{i:03d}"
    W, H = p["width"], p["height"]
    pts = [(x, y) for y in np.linspace(0.05, 0.95, 5) * H for x in np.linspace(0.05, 0.95, 5) * W]
    rec = {"params": p, "usaf_view": usaf["usaf"], "grid_view": grid["grid"], "airy_radius_px_550nm": 0.61 * 0.55 / p["objective"]["NA"] / p["pixel_size_um"],
           "grid_px": np.array(pts).tolist(), "freq": FREQ.tolist(), "spots": SPOTS}
    r2 = np.random.default_rng([seed, i, 7])
    keep = L.target
    for k, q, t in (("star", star, keep), ("usaf", usaf, usaf_target), ("grid", grid, grid_target)):
        rec["wavefront_" + k] = MP.truth_wavefront(q, pts)
        rec["mtf_" + k] = true_mtf(q)
        L.target = t
        try:
            img, _, _ = L.render(q, r2)
        finally:
            L.target = keep
        rec[k] = L.save(out / f"{name}_{k}", img, q).name
    (out / f"{name}.json").write_text(json.dumps(rec))
    ob, g = p["objective"], grid["grid"]
    return f"{name} {ob['magnification']}x/{ob['NA']} pixel {p['pixel_size_um']:.2f} um, {p['light']}, grid {g['kind']} {g['pitch_um']:g} um, distortion {100 * p['distortion_k1']:+.2f} %"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=HERE / "images")
    ap.add_argument("--n", type=int, default=40)
    ap.add_argument("--first", type=int, default=0)
    ap.add_argument("--seed", type=int, default=20261227)
    ap.add_argument("--workers", type=int, default=6)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    jobs = [(i, a.seed, a.out) for i in range(a.first, a.first + a.n) if not (a.out / f"set_{i:03d}.json").exists()]
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(make_one, jobs):
            print(r, flush=True)


if __name__ == "__main__":
    main()
