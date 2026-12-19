"""
Realistic, randomized USAF 1951 images with exact ground truth, for benchmarking the readers on the variety a
deployed tool will see: any rotation, mirrored or not, a wide range of magnifications, crops that cut the target,
different cameras, bright or dark bars, blur that isn't round, uneven light, saturation, noise, dust, lens
distortion and JPEG.

Every image is drawn from its own seed (`--seed + index`), so the set can be regenerated exactly.

Rendering (per image):
  1. The slide: the standard layout of groups 0-7 (`generate_usaf_target.py`), rasterized with exact area
     coverage in object space at half the camera pixel, over the part the camera sees.
  2. The camera: an object -> camera map (pixel size at the sample, rotation, mirror, centering), plus radial
     lens distortion, sampled on a 2x2 sub-pixel grid (bilinear from the object raster).
  3. Dust and fibers on the slide (kept off the G2-G7 bar sets, so the truth stays exact).
  4. Optics: an elliptical Gaussian PSF (any orientation), optionally convolved with a defocus disk.
  5. Pixel integration (mean of the 2x2 sub-pixels), illumination (signal level with vignetting and a gradient,
     plus a stray-light floor), shot and read noise, hot pixels, bit depth, clipping at full scale, file format.

Truth (per bar set, from the same model in 1D): the bars as three boxes, blurred by the PSF projected on the
bar normal (Gaussian part analytically, the disk as its semicircular line spread), plus the object raster's
area-sampling and bilinear blur, sampled at the four sub-pixel offsets of a camera pixel, then gain, floor and
clipping at the bar set's own place in the frame. Michelson contrast from the bar and gap centers (signed: +
when the bars have the polarity of the target). An element passes when both directions reach 20 % and a line
pair spans at least 2 px. The limit is the last passing G2-G7 element before the first failing one,
coarse to fine, over the elements whose two bar sets are fully in the frame.

Not modeled: a PSF that changes across the field, coherent (laser) illumination, a slide whose layout differs
from the standard one, and the noise and JPEG losses (the truth is noise-free).

Usage:
    python make_realistic.py --n 500 --out images            # images/rs_0000.png + rs_0000.json ...
    python make_realistic.py --n 8 --out /tmp/try --workers 4
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from scipy.special import erf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "USAF_matched_filter_reader"))
import generate_usaf_target as gen  # noqa: E402

OS = 2                      # sub-pixels per camera pixel (each axis)
TARGET = gen.build_target(0, 7)
ELEMS = sorted(TARGET.elements, key=lambda e: (e.group, e.element))
SCORED = [e for e in ELEMS if e.group >= 2]           # what the readers' templates cover (G2-G7)
SENSORS = [(640, 480), (1024, 768), (1280, 1024), (1440, 1080), (1920, 1080), (1920, 1200), (2048, 1536),
           (2448, 2048), (2592, 1944), (1024, 1024), (2048, 2048), (3088, 2064)]


def kidx(g, e):
    return 6 * g + (e - 1)


# --------------------------------------------------------------------------------------------------
# parameters
# --------------------------------------------------------------------------------------------------

def sample_params(rng: np.random.Generator) -> dict:
    W, H = SENSORS[rng.integers(len(SENSORS))]
    bits = int(rng.choice([8, 8, 8, 8, 8, 8, 12, 12, 16, 16]))
    fs = 2 ** bits - 1
    sig = float(np.exp(rng.uniform(np.log(0.6), np.log(4.0))))          # PSF major-axis sigma, camera px
    aniso = 1.0 if rng.random() < 0.5 else float(rng.uniform(1.0, 1.7))
    if rng.random() < 0.5:                                                 # roughly square to the sensor
        theta = float(rng.choice([0.0, 90.0, 180.0, 270.0]) + rng.normal(0, 4))
    else:
        theta = float(rng.uniform(0, 360))
    p = {
        "width": int(W), "height": int(H),
        "pixel_um": float(np.exp(rng.uniform(np.log(0.35), np.log(5.0)))),   # at the sample
        "rotation_deg": theta % 360, "mirrored": bool(rng.random() < 0.5),
        "polarity": "bright-bars" if rng.random() < 0.65 else "dark-bars",
        "psf_sigma_major_px": sig, "psf_sigma_minor_px": sig / aniso, "psf_angle_deg": float(rng.uniform(0, 180)),
        "defocus_radius_px": 0.0 if rng.random() < 0.7 else float(rng.uniform(0.5, 2.5) * sig),
        "bits": bits, "full_scale": fs,
        "signal": float(fs * rng.uniform(0.25, 1.25)),        # a fully clear area at the frame center, DN
        "floor": float(fs * rng.uniform(0.005, 0.12)),        # stray light + black level, DN
        "vignetting": float(rng.uniform(0.0, 0.45)),           # fractional loss at the frame corner
        "gradient": [float(rng.uniform(-0.2, 0.2)), float(rng.uniform(-0.2, 0.2))],
        "full_well_e": float(rng.uniform(4000, 30000)),
        "read_noise_dn": float(rng.uniform(0.3, 2.0) * fs / 255),
        "distortion_k1": 0.0 if rng.random() < 0.5 else float(rng.uniform(-0.04, 0.025)),   # at the corner
        "dust": int(rng.poisson(5)) if rng.random() < 0.6 else 0,
        "fibers": int(rng.poisson(1.5)) if rng.random() < 0.3 else 0,
        "hot_pixels": int(rng.poisson(30)) if rng.random() < 0.3 else 0,
        "jpeg_quality": int(rng.integers(70, 96)) if bits == 8 and rng.random() < 0.25 else None,
        "framing": "near-limit" if rng.random() < 0.85 else "random",
    }
    return p


# --------------------------------------------------------------------------------------------------
# geometry: object (µm, slide) -> camera (px)
# --------------------------------------------------------------------------------------------------

class Camera:
    def __init__(self, p: dict, origin_um):
        self.W, self.H = p["width"], p["height"]
        self.c = np.array([(self.W - 1) / 2, (self.H - 1) / 2])
        self.rn = math.hypot(self.W, self.H) / 2
        self.k1 = p["distortion_k1"]
        t = math.radians(p["rotation_deg"])
        R = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]])
        Mi = np.diag([-1.0, 1.0]) if p["mirrored"] else np.eye(2)
        self.A = R @ Mi / p["pixel_um"]            # µm -> px
        self.Ai = np.linalg.inv(self.A)
        self.o = np.asarray(origin_um, float)       # slide point at the frame center

    def forward(self, xo):                          # object µm (N,2) -> distorted camera px
        xu = self.c + (np.asarray(xo, float) - self.o) @ self.A.T
        d = xu - self.c
        r2 = np.sum(d * d, -1, keepdims=True) / self.rn ** 2
        return self.c + d * (1 + self.k1 * r2)

    def inverse(self, xd):                          # distorted camera px (N,2) -> object µm
        xd = np.asarray(xd, float)
        d = xd - self.c
        u = d.copy()
        for _ in range(6):
            r2 = np.sum(u * u, -1, keepdims=True) / self.rn ** 2
            u = d / (1 + self.k1 * r2)
        return self.o + u @ self.Ai.T

    def jacobian(self, xo, h=0.5):
        xo = np.asarray(xo, float)
        J = np.zeros((2, 2))
        for i in range(2):
            dx = np.zeros(2)
            dx[i] = h
            J[:, i] = (self.forward([xo + dx])[0] - self.forward([xo - dx])[0]) / (2 * h)
        return J


def rect_cam(cam: Camera, r) -> np.ndarray:
    return cam.forward([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]])


def in_frame(cam: Camera, r, margin=1.0) -> bool:
    c = rect_cam(cam, r)
    return bool((c[:, 0] >= margin).all() and (c[:, 1] >= margin).all()
                and (c[:, 0] <= cam.W - 1 - margin).all() and (c[:, 1] <= cam.H - 1 - margin).all())


# --------------------------------------------------------------------------------------------------
# truth
# --------------------------------------------------------------------------------------------------

def illum(p: dict, cam: Camera, xy):
    """Signal level (DN of a fully clear area) and floor at camera point xy."""
    x, y = xy
    rx, ry = (x - cam.c[0]) / cam.rn, (y - cam.c[1]) / cam.rn
    g = p["signal"] * (1 - p["vignetting"] * (rx * rx + ry * ry)) * (1 + p["gradient"][0] * rx + p["gradient"][1] * ry)
    return max(g, 0.0), p["floor"]


def psf_cov(p: dict) -> np.ndarray:
    a = math.radians(p["psf_angle_deg"])
    R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
    return R @ np.diag([p["psf_sigma_major_px"] ** 2, p["psf_sigma_minor_px"] ** 2]) @ R.T


def bar_contrast(p: dict, cam: Camera, rect, tag: str) -> tuple[float, float]:
    """Exact (noise-free) Michelson contrast of one bar set, and its line width in camera px."""
    w_um = (rect.x1 - rect.x0) / 5.0 if tag == "V" else (rect.y1 - rect.y0) / 5.0
    co = np.array([(rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2])
    n_o = np.array([1.0, 0.0]) if tag == "V" else np.array([0.0, 1.0])     # V lines modulate along x
    J = cam.jacobian(co)
    g = np.linalg.inv(J).T @ n_o                    # µm per camera px along the bar normal
    gn = float(np.linalg.norm(g))
    gh = g / gn
    w = w_um / gn                                   # line width, camera px
    r_o = p["pixel_um"] / OS                        # object raster pixel, µm
    var = float(gh @ psf_cov(p) @ gh) + (r_o ** 2 / 4) / gn ** 2       # PSF + raster area-sampling and bilinear
    s = math.sqrt(var)
    R = p["defocus_radius_px"]
    dt = min(0.02, w / 40)
    half = 3 * w + 5 * s + R + 2
    t = np.arange(-half, half + dt / 2, dt)
    prof = np.zeros_like(t)
    for c in (-2 * w, 0.0, 2 * w):
        a, b = c - w / 2, c + w / 2
        prof += 0.5 * (erf((b - t) / (math.sqrt(2) * s)) - erf((a - t) / (math.sqrt(2) * s)))
    if R > 0.05:
        k = np.arange(-R, R + dt / 2, dt)
        semi = np.sqrt(np.clip(R * R - k * k, 0, None))
        prof = np.convolve(prof, semi / semi.sum(), mode="same")
    offs = [((i + 0.5) / OS - 0.5, (j + 0.5) / OS - 0.5) for i in range(OS) for j in range(OS)]
    proj = [ox * gh[0] + oy * gh[1] for ox, oy in offs]       # sub-pixel offsets along the normal (camera px)
    cc = cam.forward([co])[0]
    G, F = illum(p, cam, cc)
    dark = p["polarity"] == "dark-bars"

    def level(x0):
        v = float(np.mean(np.interp([x0 + q for q in proj], t, prof)))
        T = 1 - v if dark else v
        return min(F + G * T, p["full_scale"])

    ib = np.mean([level(c) for c in (-2 * w, 0.0, 2 * w)])
    ig = np.mean([level(c) for c in (-w, w)])
    con = (ib - ig) / (ib + ig) if ib + ig > 0 else 0.0
    return float(-con if dark else con), float(w)


def truth_for(p: dict, cam: Camera, contrast_fn=None) -> dict:
    contrast_fn = contrast_fn or bar_contrast
    rows = []
    for e in SCORED:
        r = {"group": e.group, "element": e.element, "k": kidx(e.group, e.element),
             "line_width_um": round(gen.line_width_um(e.group, e.element), 4),
             "in_frame": in_frame(cam, e.h_lines) and in_frame(cam, e.v_lines)}
        for tag, rect in (("H", e.h_lines), ("V", e.v_lines)):
            c, w = contrast_fn(p, cam, rect, tag)
            r[f"contrast_{tag}"] = round(c, 4)
            r[f"line_width_px_{tag}"] = round(w, 3)
        r["passes"] = bool(r["contrast_H"] >= 0.2 and r["contrast_V"] >= 0.2
                           and min(r["line_width_px_H"], r["line_width_px_V"]) >= 1.0)
        rows.append(r)
    lim, after = None, None
    vis = [r for r in rows if r["in_frame"]]
    for i, r in enumerate(vis):
        if r["passes"]:
            lim = r
            continue
        after = r
        break
    nxt_k = lim["k"] + 1 if lim else None
    nxt = next((r for r in rows if r["k"] == nxt_k), None) if lim else None
    return {"elements": rows,
            "truth_limit": [lim["group"], lim["element"]] if lim else None,
            "limit_bounded": bool(lim is not None and after is not None and nxt is not None and nxt["in_frame"]),
            "n_in_frame": len(vis),
            "finest_pass": next(([r["group"], r["element"]] for r in reversed(vis) if r["passes"]), None)}


def approx_limit(p: dict, contrast_fn=None) -> tuple:
    """Where the limit roughly is, ignoring the frame (for centering the view on it)."""
    contrast_fn = contrast_fn or bar_contrast
    cam = Camera(p, [TARGET.width / 2, TARGET.height / 2])
    for e in SCORED:
        cs = [contrast_fn(p, cam, r, t)[0] for t, r in (("H", e.h_lines), ("V", e.v_lines))]
        if min(cs) < 0.2:
            return e
    return SCORED[-1]


# --------------------------------------------------------------------------------------------------
# rendering
# --------------------------------------------------------------------------------------------------

def render_object(cam: Camera, p: dict, pad_px: int):
    """The slide (1 = chrome) over the part the padded frame sees, at half the camera pixel."""
    W, H = cam.W, cam.H
    border = np.concatenate([np.stack([np.linspace(-pad_px, W - 1 + pad_px, 50), np.full(50, y)], 1)
                             for y in (-pad_px, H - 1 + pad_px)] +
                            [np.stack([np.full(50, x), np.linspace(-pad_px, H - 1 + pad_px, 50)], 1)
                             for x in (-pad_px, W - 1 + pad_px)])
    ob = cam.inverse(border)
    m = 3 * p["pixel_um"]
    X0, Y0 = ob.min(0) - m
    X1, Y1 = ob.max(0) + m
    r_o = p["pixel_um"] / OS
    Wc, Hc = int(math.ceil((X1 - X0) / r_o)) + 1, int(math.ceil((Y1 - Y0) / r_o)) + 1
    canvas = np.zeros((Hc, Wc), np.float32)
    for r in TARGET.rects:
        if r.x1 < X0 or r.x0 > X1 or r.y1 < Y0 or r.y0 > Y1:
            continue
        gen.draw_rect(canvas, gen.Rect((r.x0 - X0) / r_o, (r.y0 - Y0) / r_o, (r.x1 - X0) / r_o, (r.y1 - Y0) / r_o))
    for tx in TARGET.texts:
        wt = gen.LABEL_WIDTH / gen.LABEL_HEIGHT * tx.height * len(tx.text)
        if tx.x + wt < X0 or tx.x > X1 or tx.y + tx.height < Y0 or tx.y > Y1:
            continue
        cap = tx.height / r_o
        if cap < 3:
            continue
        ss = int(np.clip(1500 / cap, 1, 8))
        gen.draw_text(canvas, gen.Text(tx.text, (tx.x - X0) / r_o, (tx.y - Y0) / r_o, cap), ss=ss)
    return canvas, (X0, Y0, r_o)


def psf_kernel(p: dict) -> np.ndarray:
    C = psf_cov(p) * OS ** 2
    R = p["defocus_radius_px"] * OS
    hk = int(math.ceil(4 * math.sqrt(max(np.linalg.eigvalsh(C))) + R + 2))
    y, x = np.mgrid[-hk:hk + 1, -hk:hk + 1].astype(float)
    Ci = np.linalg.inv(C)
    k = np.exp(-0.5 * (Ci[0, 0] * x * x + 2 * Ci[0, 1] * x * y + Ci[1, 1] * y * y))
    if R > 0.1:
        off = (np.arange(8) + 0.5) / 8 - 0.5         # anti-aliased disk, 8x8 samples per pixel
        disk = np.zeros_like(k)
        for oy in off:
            for ox in off:
                disk += (x + ox) ** 2 + (y + oy) ** 2 <= R * R
        disk /= 64.0
        k = cv2.filter2D(k, -1, disk[::-1, ::-1], borderType=cv2.BORDER_CONSTANT)
    return (k / k.sum()).astype(np.float32)


def bar_boxes_cam(cam: Camera) -> np.ndarray:
    out = []
    for e in SCORED:
        for r in (e.h_lines, e.v_lines):
            c = rect_cam(cam, r)
            out.append([*c.min(0), *c.max(0)])
    return np.array(out)


def add_dirt(opt: np.ndarray, p: dict, cam: Camera, rng, pad: int):
    """Dust specks and fibers on the slide, multiplied into the transmission before the blur. Kept clear of
    every G2-G7 bar set (by 3 sigma + 2 px), so the truth isn't disturbed."""
    boxes = bar_boxes_cam(cam)
    keep = (p["psf_reach_px"] if "psf_reach_px" in p
            else 3 * p["psf_sigma_major_px"] + p["defocus_radius_px"]) + 2
    H, W = cam.H, cam.W
    bright = p["polarity"] == "bright-bars"

    def clear(pts, rad):
        for x, y in pts:
            d = np.maximum.reduce([boxes[:, 0] - x, x - boxes[:, 2], boxes[:, 1] - y, y - boxes[:, 3]])
            if (d < rad + keep).any():
                return False
        return True

    mask = np.zeros_like(opt)
    placed = 0
    for _ in range(p["dust"] * 20):
        if placed >= p["dust"]:
            break
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        rad = float(np.exp(rng.uniform(np.log(1.5), np.log(25))))
        if not clear([(x, y)], rad):
            continue
        cv2.ellipse(mask, ((int((x + pad) * OS), int((y + pad) * OS)),
                           (int(2 * rad * OS), int(2 * rad * OS * rng.uniform(0.5, 1))), float(rng.uniform(0, 180))),
                    float(rng.uniform(0.4, 1.0)), -1, cv2.LINE_AA)
        placed += 1
    # sidecars written before the spelling was settled spell this one "fibres"; every image already in the
    # benchmark has that key, and re-rendering or re-truthing one must still work
    n_fibers = p.get("fibers", p.get("fibres", 0))
    for _ in range(n_fibers * 20):
        if n_fibers == 0 or placed >= p["dust"] + n_fibers:
            break
        x, y, a = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0, math.pi)
        L = rng.uniform(30, 300)
        s = np.linspace(-L / 2, L / 2, 40)
        bend = rng.normal(0, 0.002)
        pts = np.stack([x + s * math.cos(a) - bend * s * s * math.sin(a), y + s * math.sin(a) + bend * s * s * math.cos(a)], 1)
        if not clear(pts, 2):
            continue
        q = ((pts + pad) * OS).astype(np.int32)
        cv2.polylines(mask, [q], False, float(rng.uniform(0.4, 0.9)), max(1, int(rng.uniform(1, 2.5) * OS)), cv2.LINE_AA)
        placed += 1
    mask = np.clip(mask, 0, 1)
    if bright and rng.random() < 0.5:          # on a dark field, dirt often shows bright (scatter / autofluorescence)
        return np.maximum(opt, mask * rng.uniform(0.3, 0.8))
    return opt * (1 - mask)


def render_image(p: dict, cam: Camera, rng) -> np.ndarray:
    k = psf_kernel(p)
    pad = int(math.ceil(k.shape[0] / OS / 2)) + 2           # camera px of margin so the blur sees outside
    canvas, (X0, Y0, r_o) = render_object(cam, p, pad)
    Wp, Hp = cam.W + 2 * pad, cam.H + 2 * pad
    xs = (np.arange(Wp * OS) + 0.5) / OS - 0.5 - pad
    ys = (np.arange(Hp * OS) + 0.5) / OS - 0.5 - pad
    opt = np.empty((Hp * OS, Wp * OS), np.float32)
    step = 512
    for y0 in range(0, len(ys), step):                         # in strips, to bound memory
        yy, xx = np.meshgrid(ys[y0:y0 + step], xs, indexing="ij")
        ob = cam.inverse(np.stack([xx.ravel(), yy.ravel()], 1))
        mx = ((ob[:, 0] - X0) / r_o - 0.5).reshape(xx.shape).astype(np.float32)
        my = ((ob[:, 1] - Y0) / r_o - 0.5).reshape(xx.shape).astype(np.float32)
        opt[y0:y0 + step] = cv2.remap(canvas, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    del canvas
    if p["polarity"] == "dark-bars":
        opt = 1.0 - opt                                         # transmission: clear background, chrome bars
    opt = add_dirt(opt, p, cam, rng, pad)
    if p.get("obstruction"):                  # something on the bars themselves, and its own truth: obstruct.py
        import obstruct
        opt = obstruct.paint(opt, p["obstruction"], cam, pad)
    opt = cv2.filter2D(opt, -1, k[::-1, ::-1], borderType=cv2.BORDER_REFLECT)
    opt = opt[pad * OS:(pad + cam.H) * OS, pad * OS:(pad + cam.W) * OS]
    img = opt.reshape(cam.H, OS, cam.W, OS).mean((1, 3)).astype(np.float64)
    yy, xx = np.mgrid[0:cam.H, 0:cam.W].astype(float)
    rx, ry = (xx - cam.c[0]) / cam.rn, (yy - cam.c[1]) / cam.rn
    G = p["signal"] * (1 - p["vignetting"] * (rx * rx + ry * ry)) * (1 + p["gradient"][0] * rx + p["gradient"][1] * ry)
    S = p["floor"] + np.clip(G, 0, None) * img
    fs = p["full_scale"]
    e_per_dn = p["full_well_e"] / fs
    S = rng.poisson(np.clip(S, 0, None) * e_per_dn) / e_per_dn + rng.normal(0, p["read_noise_dn"], S.shape)
    for _ in range(p["hot_pixels"]):
        S[rng.integers(cam.H), rng.integers(cam.W)] = fs * rng.uniform(0.5, 1.0)
    return np.clip(np.rint(S), 0, fs)


def make_one(args) -> dict:
    i, seed, out = args
    t0 = time.time()
    rng = np.random.default_rng(seed)
    for attempt in range(40):
        p = sample_params(rng)
        e = approx_limit(p)
        if p["framing"] == "near-limit":
            c = np.mean([[(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2] for r in (e.h_lines, e.v_lines)], 0)
            fov = np.array([p["width"], p["height"]]) * p["pixel_um"]
            c = c + rng.uniform(-0.35, 0.35, 2) * fov.min()
        else:
            c = rng.uniform([0.25 * TARGET.width, 0.25 * TARGET.height], [0.75 * TARGET.width, 0.75 * TARGET.height])
        cam = Camera(p, c)
        tr = truth_for(p, cam)
        if tr["truth_limit"] is not None and tr["n_in_frame"] >= 6:
            break
    else:
        raise RuntimeError(f"image {i}: no usable view in 40 draws")
    p["origin_um"] = [float(v) for v in c]
    img = render_image(p, cam, rng)
    name = f"rs_{i:04d}"
    out = Path(out)
    if p["jpeg_quality"]:
        fn = f"{name}.jpg"
        cv2.imwrite(str(out / fn), img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, p["jpeg_quality"]])
    else:
        fn = f"{name}.png"
        cv2.imwrite(str(out / fn), img.astype(np.uint8 if p["bits"] == 8 else np.uint16))
    rec = {"image": fn, "seed": int(seed), "params": p, **tr, "render_seconds": round(time.time() - t0, 1),
           "draws": attempt + 1}
    (out / f"{name}.json").write_text(json.dumps(rec, indent=1))
    return {"image": fn, "truth": tr["truth_limit"], "s": rec["render_seconds"]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=500)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--seed", type=int, default=20261210)
    ap.add_argument("--out", type=Path, default=Path(__file__).resolve().parent / "images")
    ap.add_argument("--workers", type=int, default=6)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    jobs = [(i, a.seed + i, a.out) for i in range(a.start, a.start + a.n)
            if not (a.out / f"rs_{i:04d}.json").exists()]
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(make_one, jobs):
            print(r["image"], r["truth"], f"{r['s']} s", flush=True)


if __name__ == "__main__":
    main()
