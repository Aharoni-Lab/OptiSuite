"""
Simulated camera images of grid distortion targets, with the exact truth. Used by benchmark/ and nothing else: the
reader (grid_reader.py) shares no code with it.

The slide is drawn from its own geometry (dots, crossing lines or a checkerboard, with the sizes that are sold), seen
through a lens with distortion, placed at any angle and slightly tilted, blurred more toward the edge of the field,
lit unevenly and recorded with photon and read noise. The truth is the mapping itself, so the position of every
node and the distortion anywhere in the field are known to rounding error.

    python generate_grid.py --n 500 --seed 1 --out benchmark/images

Coordinates: x to the right, y down, in pixels, the center of the first pixel at (0, 0). Distortion maps an ideal
position u to d = c + (u - c) * (1 + D(r)), r = |u - c| in half diagonals; D > 0 is pincushion, D < 0 barrel.
"""
from __future__ import annotations

import argparse
import json
import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np

SENSORS = [(1280, 1024), (1440, 1080), (1920, 1200), (2048, 1536), (2048, 2048), (2592, 1944), (1024, 768), (752, 480),
           (608, 608), (2448, 2048)]
#: (feature size / pitch) as sold: line widths 2/25, 5/50, 5/100, 5/125, 10/250, 10/500; dots of half the pitch, some smaller
LINES = [0.08, 0.10, 0.05, 0.04, 0.10, 0.15, 0.20, 0.50]
DOTS = [0.5, 0.5, 0.5, 0.5, 0.4, 0.2]
PITCH_UM = {"lines": [5, 10, 25, 50, 100, 125, 250, 500], "dots": [12.5, 25, 50, 100, 125, 250, 500, 1000],
            "checkerboard": [5, 10, 25, 50, 100, 250, 500]}


# ---------------------------------------------------------------------------------------------------------------------
# the mapping: grid units (columns, rows) -> ideal image position -> distorted image position
# ---------------------------------------------------------------------------------------------------------------------
def radial(p, r):
    """D(r), the relative radial displacement at ideal field height r (half diagonals)."""
    d = p["distortion"]
    if d["family"] == "poly":
        return d["k1"] * r ** 2 + d["k2"] * r ** 4
    if d["family"] == "division":            # not a polynomial, so the reader can't have the exact model
        lam = d["k1"]                        # r_u = r_d / (1 + lam r_d^2), solved for r_d
        rr = np.maximum(r, 1e-12)
        q = np.maximum(1 - 4 * lam * rr ** 2, 1e-9)
        rd = np.where(abs(lam) * rr ** 2 < 1e-10, rr, (1 - np.sqrt(q)) / (2 * lam * rr if lam else 1.0))
        return rd / rr - 1
    a = d["k1"]                              # "angle": f-theta-like (barrel) or its inverse (pincushion)
    s = math.sqrt(3 * abs(a))
    x = np.maximum(r * s, 1e-9)
    return (np.arctan(x) / x if a < 0 else np.tan(np.minimum(x, 1.4)) / x) - 1


def homography(H, g):
    H = np.asarray(H, float)
    x, y = g[..., 0], g[..., 1]
    w = H[2, 0] * x + H[2, 1] * y + H[2, 2]
    return np.stack([(H[0, 0] * x + H[0, 1] * y + H[0, 2]) / w, (H[1, 0] * x + H[1, 1] * y + H[1, 2]) / w], -1)


def to_ideal(p, g):
    """Grid position (columns, rows) -> undistorted image position."""
    return homography(p["H"], np.asarray(g, float))


def distort(p, u):
    c, R = np.asarray(p["center"]), p["half_diagonal"]
    v = u - c
    return c + v * (1 + radial(p, np.linalg.norm(v, axis=-1) / R))[..., None]


def undistort(p, x):
    c, R = np.asarray(p["center"]), p["half_diagonal"]
    ru = np.linspace(0, 1.9, 40001)
    rd = ru * (1 + radial(p, ru))
    n = int(np.argmax(np.diff(rd) <= 0)) or len(rd)       # up to where the mapping folds over, if it does
    v = x - c
    r = np.linalg.norm(v, axis=-1) / R
    return c + v * (np.interp(r, rd[:n], ru[:n]) / np.maximum(r, 1e-12))[..., None]


def grid_to_image(p, g):
    return distort(p, to_ideal(p, np.asarray(g, float)))


def image_to_grid(p, x):
    return homography(np.linalg.inv(np.asarray(p["H"])), undistort(p, x))


def true_distortion(p, x):
    """Relative radial displacement at image positions x (as a fraction)."""
    c, R = np.asarray(p["center"]), p["half_diagonal"]
    return radial(p, np.linalg.norm(undistort(p, np.asarray(x, float)) - c, axis=-1) / R)


# ---------------------------------------------------------------------------------------------------------------------
# drawing
# ---------------------------------------------------------------------------------------------------------------------
def coverage(p, g, px):
    """Share of the pattern's own material (1 on a dot, a line, a black square) at grid positions g. px: size of a
    sample in grid units; edges are ramps that wide."""
    f = g - np.round(g)
    if p["kind"] == "dots":
        c = np.clip((p["feature"] / 2 - np.hypot(f[..., 0], f[..., 1])) / px + 0.5, 0, 1)
    elif p["kind"] == "lines":
        a = np.clip((p["feature"] / 2 - np.abs(f)) / px + 0.5, 0, 1)
        c = 1 - (1 - a[..., 0]) * (1 - a[..., 1])
    else:                                    # squares of side 1 centered on whole numbers
        e = np.clip((0.5 - np.abs(f)) / px + 0.5, 0.5, 1)
        s = np.where((np.round(g[..., 0]) + np.round(g[..., 1])) % 2 == 0, 1.0, -1.0)
        c = 0.5 + 0.5 * s * (2 * e[..., 0] - 1) * (2 * e[..., 1] - 1)
    n = p.get("extent")
    if n:                                    # the grid is an array of n[0] x n[1] cells
        lo, hi = np.array(n[0], float), np.array(n[1], float)
        pad = 0.5 if p["kind"] != "lines" else p["feature"] / 2
        ins = np.minimum(g - (lo - pad), (hi + pad) - g).min(-1)
        c = c * np.clip(ins / px + 0.5, 0, 1)
    return c


def render(p):
    rng = np.random.default_rng(p["seed"] + 7)
    W, H = p["width"], p["height"]
    scale = p["pitch_px"]
    feat_px = scale * (p["feature"] if p["kind"] != "checkerboard" else 1.0)
    os_ = 4 if feat_px < 4 else 3 if feat_px < 12 else 2
    if W * H > 4e6:
        os_ = min(os_, 3)
    s_edge = p["blur_center_px"] * p["blur_edge_ratio"]
    out = np.zeros((H, W), np.float32)
    # rows in bands, to keep the memory down; each band with a margin for the blur
    m = int(math.ceil(4 * s_edge + p["defocus_px"])) + 2
    band = 256
    for y0 in range(0, H, band):
        y1 = min(H, y0 + band)
        ys = (np.arange((y1 - y0 + 2 * m) * os_) + 0.5) / os_ - 0.5 + y0 - m
        xs = (np.arange((W + 2 * m) * os_) + 0.5) / os_ - 0.5 - m
        X = np.stack(np.meshgrid(xs, ys), -1)
        t = coverage(p, image_to_grid(p, X), 1.0 / (scale * os_)).astype(np.float32)
        if p.get("second"):
            q = dict(p, **p["second"])
            t = np.maximum(t, coverage(q, image_to_grid(q, X), 1.0 / (q["pitch_px"] * os_)).astype(np.float32))
        for (x, y, r, kind) in p["defects"]:     # chrome missing or left over
            if y0 - m - r < y < y1 + m + r:
                d = np.hypot(X[..., 0] - x, X[..., 1] - y) < r
                t[d] = kind
        # blur growing toward the edge: a blend of four blurs, by field height
        c = np.asarray(p["center"])
        yy, xx = np.mgrid[y0:y1, 0:W]
        rr = np.clip(np.hypot(xx - c[0], yy - c[1]) / p["half_diagonal"], 0, 1)
        sig = p["blur_center_px"] * (1 + (p["blur_edge_ratio"] - 1) * rr ** 2)
        lv = np.linspace(p["blur_center_px"], max(s_edge, p["blur_center_px"] + 1e-3), 4)
        if p["defocus_px"] > 0:
            R = p["defocus_px"] * os_
            k = int(math.ceil(R)) + 1
            a, b = np.mgrid[-k:k + 1, -k:k + 1]
            disk = np.clip(R + 0.5 - np.hypot(a, b), 0, 1).astype(np.float32)
            t = cv2.filter2D(t, -1, disk / disk.sum(), borderType=cv2.BORDER_REPLICATE)
        b_ = []
        for s in lv:
            z = cv2.GaussianBlur(t, (0, 0), s * os_, borderType=cv2.BORDER_REPLICATE)
            z = z.reshape(y1 - y0 + 2 * m, os_, W + 2 * m, os_).mean((1, 3))
            b_.append(z[m:-m, m:-m])
        f = np.clip((sig - lv[0]) / (lv[-1] - lv[0]) * 3, 0, 3 - 1e-6)
        i = f.astype(int)
        w = (f - i).astype(np.float32)
        b_ = np.stack(b_)
        out[y0:y1] = np.take_along_axis(b_, i[None], 0)[0] * (1 - w) + np.take_along_axis(b_, i[None] + 1, 0)[0] * w
    for (txt, x, y, h) in p["labels"]:
        lay = np.zeros((H, W), np.uint8)
        cv2.putText(lay, txt, (int(x), int(y)), cv2.FONT_HERSHEY_SIMPLEX, h, 255, max(1, int(2 * h)), cv2.LINE_AA)
        lay = lay.astype(np.float32) / 255
        out = np.maximum(out, cv2.GaussianBlur(lay, (0, 0), max(0.5, p["blur_center_px"])))
    T = out if p["polarity"] == "bright" else 1 - out
    # light
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx, ny = (xx - W / 2) / p["half_diagonal"], (yy - H / 2) / p["half_diagonal"]
    light = (1 - p["vignetting"] * (nx ** 2 + ny ** 2)) * (1 + p["gradient"][0] * nx + p["gradient"][1] * ny)
    for (x, y, r, a) in p["dust"]:           # out-of-focus dust: soft dark spots
        light = light * (1 - a * np.exp(-0.5 * ((xx - x) ** 2 + (yy - y) ** 2) / r ** 2))
    dn = p["full_scale"] * (p["floor"] + p["signal"] * T * light)
    g = p["full_well_e"] / p["full_scale"]
    dn = rng.poisson(np.maximum(dn, 0) * g) / g + rng.normal(0, p["read_noise_e"], (H, W)) / g
    im = np.clip(np.round(dn), 0, p["full_scale"])
    return im.astype(np.uint8 if p["full_scale"] == 255 else np.uint16)


# ---------------------------------------------------------------------------------------------------------------------
# random conditions
# ---------------------------------------------------------------------------------------------------------------------
def draw(seed):
    r = np.random.default_rng(seed)
    W, H = SENSORS[r.integers(len(SENSORS))]
    kind = r.choice(["lines", "dots", "checkerboard"], p=[0.4, 0.35, 0.25])
    feature = float(r.choice(LINES if kind == "lines" else DOTS)) if kind != "checkerboard" else 1.0
    lo = {"lines": max(9.0, 1.2 / feature), "dots": max(7.0, 2.5 / feature), "checkerboard": 5.0}[kind]
    hi = min(W, H) / 5.0
    pitch = float(math.exp(r.uniform(math.log(lo), math.log(hi)))) if hi > lo else lo
    R = 0.5 * math.hypot(W, H)
    ang = r.normal(0, 2) if r.random() < 0.7 else r.uniform(0, 360)
    tilt_dir = r.uniform(0, 2 * math.pi)
    persp = abs(r.normal(0, 0.0015)) if r.random() < 0.5 else 0.0      # change of scale over a half diagonal, tilted slide
    aspect = 1.0 + (r.uniform(-0.01, 0.01) if r.random() < 0.15 else 0.0)
    o = r.uniform(-0.5, 0.5, 2)
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    A = pitch * np.array([[c, -s], [s, c]])
    A = np.diag([math.sqrt(aspect), 1 / math.sqrt(aspect)]) @ A
    mid = np.array([(W - 1) / 2, (H - 1) / 2])
    G = np.eye(3)
    G[:2, :2] = A
    P = np.eye(3)                            # perspective about the image center
    P[2, 0], P[2, 1] = persp / R * math.cos(tilt_dir), persp / R * math.sin(tilt_dir)
    T = np.array([[1, 0, mid[0]], [0, 1, mid[1]], [0, 0, 1.0]])
    O = np.array([[1, 0, o[0]], [0, 1, o[1]], [0, 0, 1.0]])
    Hm = T @ P @ G @ O
    u = r.random()
    D = r.uniform(0, 0.005) if u < 0.4 else r.uniform(0.005, 0.03) if u < 0.8 else r.uniform(0.03, 0.15)
    D *= 1 if r.random() < 0.4 else -1
    fam = str(r.choice(["poly", "division", "angle"], p=[0.6, 0.2, 0.2]))
    k2 = float(D * r.uniform(-0.5, 0.5)) if fam == "poly" else 0.0
    dist = {"family": fam, "k1": float(D - k2), "k2": k2}
    center = mid + r.normal(0, 0.02 * R, 2)
    feat_px = pitch * (feature if kind != "checkerboard" else 1.0)
    smax = min(5.0, 0.24 * pitch, 1.5 * feat_px if kind == "lines" else 9)
    blur = float(math.exp(r.uniform(math.log(0.5), math.log(max(0.55, smax)))))
    bits12 = r.random() < 0.4
    p = {"seed": int(seed), "width": W, "height": H, "half_diagonal": R, "kind": str(kind), "feature": feature,
         "pitch_px": pitch, "pitch_um": float(r.choice(PITCH_UM[str(kind)])), "rotation_deg": float(ang) % 360,
         "polarity": "dark" if r.random() < 0.6 else "bright", "H": Hm.tolist(), "perspective": persp, "aspect": aspect,
         "center": center.tolist(), "distortion": dist,
         "blur_center_px": blur, "blur_edge_ratio": float(r.uniform(1, 2)) if r.random() < 0.6 else 1.0,
         "defocus_px": float(r.uniform(0.5, 0.2 * pitch)) if r.random() < 0.15 and pitch > 12 and feat_px > 3 else 0.0,
         "vignetting": float(r.uniform(0, 0.45)), "gradient": r.uniform(-0.15, 0.15, 2).tolist(),
         "full_scale": 4095 if bits12 else 255, "signal": float(r.uniform(0.25, 0.85) if r.random() < 0.9 else r.uniform(0.9, 1.3)),
         "floor": float(r.uniform(0.01, 0.12)), "full_well_e": float(math.exp(r.uniform(math.log(1500), math.log(40000)))),
         "read_noise_e": float(r.uniform(2, 15)), "jpeg_quality": None if r.random() < 0.8 or bits12 else int(r.integers(70, 96)),
         "labels": [], "dust": [], "defects": []}
    mm = min(W, H)
    if r.random() < 0.35:
        p["dust"] = [[float(r.uniform(0, W)), float(r.uniform(0, H)), float(r.uniform(3, 0.05 * mm)), float(r.uniform(0.2, 0.9))]
                     for _ in range(r.integers(1, 12))]
    if r.random() < 0.3:
        p["defects"] = [[float(r.uniform(0, W)), float(r.uniform(0, H)), float(r.uniform(0.2, 1.2) * pitch), int(r.integers(0, 2))]
                        for _ in range(r.integers(1, 8))]
    nx, ny = W / pitch, H / pitch
    if r.random() < 0.2 and min(nx, ny) > 9:
        # a small array (such as 20 x 20) that doesn't fill the view, with its label and a neighbor of another pitch
        n = int(min(r.integers(8, 31), 0.9 * min(nx, ny)))
        off = r.uniform(-0.15, 0.15, 2) * [nx, ny] * (0.3 if n > 0.6 * min(nx, ny) else 1)
        a0 = np.round(off - n / 2).astype(int)
        p["extent"] = [a0.tolist(), (a0 + n).tolist()]
        q = grid_to_image(p, np.array([[a0[0], a0[1] - 1.5]]))[0]
        p["labels"] = [[f"{p['pitch_um']:g} um", float(np.clip(q[0], 5, W - 100)), float(np.clip(q[1], 25, H - 10)),
                        float(np.clip(pitch / 25, 0.5, 3))]]
        if r.random() < 0.4:
            f = float(r.choice([0.2, 0.5, 2.0]))
            if f * pitch > 6:
                m2 = 20
                Hs = (np.asarray(Hm) @ np.diag([f, f, 1.0])).tolist()
                b0 = np.round(np.array([a0[0] + n + 3.0, a0[1]]) / f).astype(int)
                p["second"] = {"H": Hs, "pitch_px": f * pitch, "extent": [b0.tolist(), (b0 + m2).tolist()]}
    return p


def make(args):
    seed, name, out = args
    cv2.setNumThreads(1)
    p = draw(seed)
    im = render(p)
    f = Path(out) / f"{name}.{'jpg' if p['jpeg_quality'] else 'png'}"
    if p["jpeg_quality"]:
        cv2.imwrite(str(f), im, [cv2.IMWRITE_JPEG_QUALITY, p["jpeg_quality"]])
    else:
        cv2.imwrite(str(f), im)
    p["image"] = f.name
    (Path(out) / f"{name}.json").write_text(json.dumps(p, indent=1))
    return name


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=20)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--workers", type=int, default=8)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    jobs = [(a.seed * 100000 + i, f"grid_{i:04d}", str(a.out)) for i in range(a.n)
            if not (a.out / f"grid_{i:04d}.json").exists()]
    with ProcessPoolExecutor(a.workers) as ex:
        for i, _ in enumerate(ex.map(make, jobs), 1):
            if i % 25 == 0 or i == len(jobs):
                print(f"{i}/{len(jobs)}", flush=True)


if __name__ == "__main__":
    main()
