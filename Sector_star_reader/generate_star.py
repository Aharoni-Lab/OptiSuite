"""
Synthetic sector-star (Siemens star) images with an exact ground-truth MTF, for testing and benchmarking the
readers in this folder.

A sector star has N dark/bright spoke pairs ("cycles") around a centre. At radius r the spokes form a grating
of period 2πr/N, so one image holds every spatial frequency from N/(2π r_outer) up to the centre, in every
direction. That is what makes it a good MTF target, and also why the truth can be exact: the MTF is a property
of the imaging system (optics + pixel), not of the target, so it is computed from the very kernels the image
was rendered with.

Rendering (per image):
  1. The target, in its own units (spoke radius = 1): N cycles, binary (chrome) or sinusoidal (ISO 12233 style),
     optionally a solid centre disk, a solid outer border ring, thin scale circles, dust.
  2. The camera: target -> camera map (scale, rotation, mirror, a tilt that squeezes one axis), radial lens
     distortion about the frame centre. The target is evaluated on a fine grid of OS x OS samples per camera
     pixel. Binary edges are anti-aliased with a linear ramp one fine sample wide (measured in the image).
  3. Optics: a kernel on the fine grid, either an elliptical Gaussian (optionally with a defocus disk), or the
     PSF of a circular pupil with Seidel aberrations at one field point (Fourier optics, white or one colour,
     optionally clipped by a second stop: a cat's-eye pupil).
  4. Pixel integration: the mean of the OS x OS fine samples.
  5. Sensor: illumination (signal level, vignetting, a gradient, a stray-light floor), shot and read noise,
     optional in-camera sharpening, bit depth, clipping at full scale, file format (PNG or JPEG).

Truth: for a grating whose wave vector is f·(cos a, sin a) (f in cycles per camera pixel), the modulation
transfer is the product of
    |K(f cos a / OS, f sin a / OS)|            the fine-grid kernel (discrete-time Fourier transform)
    |D(f cos a) D(f sin a)|, D(f) = sin(πf) / (OS sin(πf/OS))   the pixel's OS x OS box mean
    |sinc(f / OS)|                              the edge ramp (binary stars only)
    |S(f cos a, f sin a)|                       in-camera sharpening, if any
evaluated in 8 directions (0°, 22.5°, ..., 157.5°, each averaged over its ±11.25° sector) on 0-0.5 cycles/px.
The scalar truths are MTF50 and MTF10 (first crossing) of the mean over directions, and of each direction.
Not modelled in the truth: noise, clipping and JPEG (nonlinear), and a PSF that changes across the star.

Usage (a few examples; the benchmark set is made by benchmark/make_benchmark.py):
    python generate_star.py --out examples --n 4 --kind realistic
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import cv2
import numpy as np
from scipy.signal import fftconvolve

FGRID = np.round(np.arange(0, 0.5001, 0.005), 4)          # truth frequencies, cycles per camera pixel
DIRS = np.arange(8) * 22.5                                # grating-vector directions, degrees (mod 180)
LAM0 = 0.55

SENSORS_RS = [(640, 480), (800, 600), (1024, 768), (1280, 960), (1280, 1024), (1440, 1080), (1600, 1200),
              (1920, 1080), (2048, 1536), (1024, 1024), (1536, 1536)]
SENSORS_RM = [(1024, 1024), (1280, 1024), (1440, 1080), (1920, 1200), (2048, 1536), (2048, 2048)]
CYCLES = [12, 16, 18, 24, 32, 36, 36, 48, 64, 72, 72, 90, 144]


# --------------------------------------------------------------------------------------------------
# parameters
# --------------------------------------------------------------------------------------------------

def _common(rng, W, H, bits) -> dict:
    fs = 2 ** bits - 1
    sinus = rng.random() < 0.15
    N = int(rng.choice([72, 144, 144])) if sinus else int(rng.choice(CYCLES))
    cut = rng.random() < 0.15                                  # star larger than the frame: outer part cut
    diam = float(rng.uniform(1.0, 1.8) if cut else rng.uniform(0.35, 0.95)) * min(W, H)
    m = 0.2 if cut else 0.0
    R = diam / 2
    cx = float(rng.uniform(max(m * W, R if not cut else 0), min((1 - m) * W, W - R if not cut else W)))
    cy = float(rng.uniform(max(m * H, R if not cut else 0), min((1 - m) * H, H - R if not cut else H)))
    if cut:                                                    # keep the centre well inside the frame
        cx, cy = float(np.clip(cx, 0.2 * W, 0.8 * W)), float(np.clip(cy, 0.2 * H, 0.8 * H))
    return {
        "width": int(W), "height": int(H), "bits": int(bits), "full_scale": fs,
        "cycles": N, "pattern": "sinusoidal" if sinus else "binary",
        "radius_px": R, "centre_px": [cx, cy], "cut": bool(cut),
        "rotation_deg": float(rng.uniform(0, 360)), "mirrored": bool(rng.random() < 0.5),
        "background": float(rng.choice([0.0, 1.0])),                      # outside the star: chrome or clear
        "centre_disk": float(rng.uniform(0.04, 0.15)) if rng.random() < 0.5 else 0.0,   # radius, star radii
        "centre_disk_value": float(rng.choice([0.0, 1.0])),
        "border_ring": float(rng.uniform(0.01, 0.05)) if rng.random() < 0.4 else 0.0,  # width, star radii
        "scale_rings": [0.25, 0.5, 0.75] if rng.random() < 0.25 else [],
        "scale_ring_width": float(rng.uniform(0.003, 0.008)),
        "signal": float(fs * (rng.uniform(1.0, 1.15) if rng.random() < 0.1 else rng.uniform(0.2, 0.85))),  # 10 % overexposed
        "floor": float(fs * rng.uniform(0.005, 0.12)),
        "vignetting": float(rng.uniform(0.0, 0.4)),
        "gradient": [float(rng.uniform(-0.2, 0.2)), float(rng.uniform(-0.2, 0.2))],
        "full_well_e": float(rng.uniform(4000, 30000)),
        "read_noise_dn": float(rng.uniform(0.3, 2.0) * fs / 255),
        "dust": int(rng.poisson(4)) if rng.random() < 0.4 else 0,
        "hot_pixels": int(rng.poisson(30)) if rng.random() < 0.3 else 0,
    }


def sample_realistic(rng: np.random.Generator) -> dict:
    """A camera photo: Gaussian-like blur (any shape), tilt, distortion, sharpening, JPEG."""
    W, H = SENSORS_RS[rng.integers(len(SENSORS_RS))]
    bits = int(rng.choice([8, 8, 8, 8, 8, 8, 12, 12, 16, 16]))
    p = _common(rng, W, H, bits)
    sig = float(np.exp(rng.uniform(np.log(0.45), np.log(4.0))))
    aniso = 1.0 if rng.random() < 0.5 else float(rng.uniform(1.0, 1.7))
    tilt = rng.random() < 0.4
    p.update({
        "kind": "realistic",
        "psf": {"type": "gaussian", "sigma_major_px": sig, "sigma_minor_px": sig / aniso,
                "angle_deg": float(rng.uniform(0, 180)),
                "defocus_radius_px": float(rng.uniform(0.5, 2.5) * sig) if rng.random() < 0.3 else 0.0},
        "tilt_aspect": float(rng.uniform(1.0, 1.3)) if tilt else 1.0,    # one axis squeezed by this factor
        "tilt_axis_deg": float(rng.uniform(0, 180)),
        "distortion_k1": float(rng.uniform(-0.04, 0.025)) if rng.random() < 0.3 else 0.0,
        "sharpen": {"amount": float(rng.uniform(0.3, 1.2)), "radius_px": float(rng.uniform(0.7, 2.0))}
        if rng.random() < 0.15 else None,
        "jpeg_quality": int(rng.integers(70, 96)) if bits == 8 and rng.random() < 0.25 else None,
    })
    return p


def sample_micro(rng: np.random.Generator) -> dict:
    """A microscope image: diffraction-limited pupil with Seidel aberrations at one field point."""
    W, H = SENSORS_RM[rng.integers(len(SENSORS_RM))]
    bits = int(rng.choice([8, 8, 12, 12, 12, 16, 16]))
    p = _common(rng, W, H, bits)
    ra = float(np.exp(rng.uniform(np.log(0.8), np.log(6.0))))           # Airy radius, camera px
    cap = 22.0 / (6.6 * ra)                                             # keep the PSF within ~22 px

    def maybe(prob, lo, hi):
        return float(rng.uniform(lo, hi)) if rng.random() < prob else 0.0

    h = float(np.sqrt(rng.uniform(0, 1)))
    ha = float(rng.uniform(0, 2 * np.pi))
    vig = rng.random() < 0.4
    rc = float(1 + rng.uniform(0.05, 0.5))
    p.update({
        "kind": "microscopy",
        "psf": {"type": "pupil", "airy_radius_px": ra,
                "wavelengths_um": [0.47, 0.55, 0.63] if rng.random() < 0.6
                else [float(rng.choice([0.46, 0.52, 0.59, 0.67]))],
                "field": [h * math.cos(ha), h * math.sin(ha)],
                "W020_defocus": maybe(0.6, -0.6, 0.6) * min(1.0, cap),
                "W040_spherical": maybe(0.6, -1.5, 1.5) * min(1.0, cap),
                "W131_coma": maybe(0.5, 0.0, 1.0) * min(1.0, cap),
                "W222_astigmatism": maybe(0.6, 0.0, 1.2) * min(1.0, cap),
                "W220_field_curvature": maybe(0.7, -1.0, 1.0) * min(2.5, cap),
                "stop_radius": rc if vig else None,
                "stop_shift": float(rc - 1 + rng.uniform(0.15, 0.8)) if vig else None},
        "tilt_aspect": 1.0, "tilt_axis_deg": 0.0, "distortion_k1": 0.0,
        "sharpen": None,
        "jpeg_quality": int(rng.integers(80, 96)) if bits == 8 and rng.random() < 0.1 else None,
    })
    return p


# --------------------------------------------------------------------------------------------------
# geometry
# --------------------------------------------------------------------------------------------------

def star_matrix(p: dict) -> np.ndarray:
    """2x2 map from target units (spoke radius 1) to camera px, before distortion."""
    t = math.radians(p["rotation_deg"])
    Rm = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]])
    Mi = np.diag([-1.0, 1.0]) if p["mirrored"] else np.eye(2)
    b = math.radians(p["tilt_axis_deg"])
    Rb = np.array([[math.cos(b), -math.sin(b)], [math.sin(b), math.cos(b)]])
    T = Rb @ np.diag([1.0, 1.0 / p["tilt_aspect"]]) @ Rb.T
    return p["radius_px"] * T @ Rm @ Mi


def _frame(p):
    W, H = p["width"], p["height"]
    c = np.array([(W - 1) / 2, (H - 1) / 2])
    return c, math.hypot(W, H) / 2


def undistort(p, x, y):
    """Distorted camera px -> ideal camera px (radial k1 about the frame centre)."""
    k1 = p["distortion_k1"]
    if not k1:
        return x, y
    c, rn = _frame(p)
    dx, dy = x - c[0], y - c[1]
    ux, uy = dx.copy(), dy.copy()
    for _ in range(5):
        r2 = (ux * ux + uy * uy) / rn ** 2
        ux, uy = dx / (1 + k1 * r2), dy / (1 + k1 * r2)
    return c[0] + ux, c[1] + uy


def distort(p, x, y):
    k1 = p["distortion_k1"]
    if not k1:
        return x, y
    c, rn = _frame(p)
    dx, dy = x - c[0], y - c[1]
    r2 = (dx * dx + dy * dy) / rn ** 2
    return c[0] + dx * (1 + k1 * r2), c[1] + dy * (1 + k1 * r2)


def centre_in_image(p) -> list:
    x, y = distort(p, np.array(p["centre_px"][0]), np.array(p["centre_px"][1]))
    return [float(x), float(y)]


# --------------------------------------------------------------------------------------------------
# the target on the fine grid
# --------------------------------------------------------------------------------------------------

def pattern(p: dict, X: np.ndarray, Y: np.ndarray, OS: int) -> np.ndarray:
    """Transmission (0-1) at camera points X, Y (distorted px), ramps one fine sample wide."""
    A = star_matrix(p)
    Ai = np.linalg.inv(A)
    AiT = Ai.T
    xu, yu = undistort(p, X, Y)
    dx, dy = xu - p["centre_px"][0], yu - p["centre_px"][1]
    xo = Ai[0, 0] * dx + Ai[0, 1] * dy
    yo = Ai[1, 0] * dx + Ai[1, 1] * dy
    r = np.hypot(xo, yo)
    th = np.arctan2(yo, xo)
    N = p["cycles"]
    psi = N * th
    if p["pattern"] == "sinusoidal":
        v = 0.5 + 0.5 * np.cos(psi)
    else:
        m = np.round((psi - np.pi / 2) / np.pi)
        the = (np.pi / 2 + m * np.pi) / N                            # nearest edge (a line through the centre)
        d_obj = r * np.sin(th - the)
        nx, ny = -np.sin(the), np.cos(the)                           # its normal, target units
        sc = np.hypot(AiT[0, 0] * nx + AiT[0, 1] * ny, AiT[1, 0] * nx + AiT[1, 1] * ny)
        d_img = d_obj / sc                                           # signed distance, camera px
        s = np.where(m % 2 == 0, -1.0, 1.0)                          # which side is bright
        v = np.clip(0.5 + s * d_img * OS, 0.0, 1.0)
        del m, the, d_obj, nx, ny, sc, d_img, s
    # radial distances in camera px (local radial scale of A)
    ur_x, ur_y = np.cos(th), np.sin(th)
    rs = np.hypot(A[0, 0] * ur_x + A[0, 1] * ur_y, A[1, 0] * ur_x + A[1, 1] * ur_y)

    def blend(v, val, inside):                                       # inside: signed px, > 0 inside the shape
        a = np.clip(0.5 + inside * OS, 0.0, 1.0)
        return v * (1 - a) + val * a

    bg = p["background"]
    rd = p["centre_disk"]
    if rd > 0:
        v = blend(v, p["centre_disk_value"], (rd - r) * rs)
    for rr in p["scale_rings"]:
        hw = p["scale_ring_width"] / 2
        v = blend(v, 1.0 - bg, (hw - np.abs(r - rr)) * rs)
    v = blend(v, bg, (r - 1.0) * rs)                                 # outside the spokes
    bw = p["border_ring"]
    if bw > 0:
        v = blend(v, 1.0 - bg, np.minimum(r - 1.0, 1.0 + bw - r) * rs)
    return v.astype(np.float32)


# --------------------------------------------------------------------------------------------------
# kernels and their transfer functions
# --------------------------------------------------------------------------------------------------

def gaussian_kernel(ps: dict, OS: int) -> np.ndarray:
    sa, sb = ps["sigma_major_px"] * OS, ps["sigma_minor_px"] * OS
    a = math.radians(ps["angle_deg"])
    rd = ps.get("defocus_radius_px", 0.0) * OS
    hk = int(math.ceil(4 * sa + rd)) + 1
    j = np.arange(-hk, hk + 1)
    X, Y = np.meshgrid(j, j)
    u = X * math.cos(a) + Y * math.sin(a)
    w = -X * math.sin(a) + Y * math.cos(a)
    k = np.exp(-0.5 * ((u / sa) ** 2 + (w / sb) ** 2))
    if rd > 0:
        q = 5                                                         # area-sampled disk
        jj = (np.arange(-hk * q, (hk + 1) * q) + 0.5) / q - 0.5
        XX, YY = np.meshgrid(jj, jj)
        disk = (XX * XX + YY * YY <= rd * rd).astype(float)
        disk = disk.reshape(2 * hk + 1, q, 2 * hk + 1, q).mean((1, 3))
        k = fftconvolve(k, disk, mode="same")
        k = np.clip(k, 0, None)
    return k / k.sum()


def pupil_kernel(ps: dict, OS: int) -> np.ndarray:
    """Incoherent PSF of a circular pupil with Seidel aberrations at field point h, on the fine grid."""
    ra = ps["airy_radius_px"] * OS                                   # Airy radius, fine samples (at 0.55 µm)
    q = max(1, int(math.ceil(2.44 / (ra * min(ps["wavelengths_um"]) / LAM0)))) | 1
    Nf = 512
    while Nf < 90 * OS * q:                                          # room for a PSF up to ~22 camera px radius
        Nf *= 2
    h = np.array(ps["field"])
    j = np.arange(Nf) - Nf // 2
    out = 0
    for lam in ps["wavelengths_um"]:
        D = 1.22 * Nf / (ra * q * lam / LAM0)                        # pupil diameter in samples
        Xp, Yp = np.meshgrid(j / (D / 2), j / (D / 2))
        r2 = Xp * Xp + Yp * Yp
        mask = r2 <= 1.0
        if ps.get("stop_radius"):
            mask &= (Xp - ps["stop_shift"] * h[0]) ** 2 + (Yp - ps["stop_shift"] * h[1]) ** 2 <= ps["stop_radius"] ** 2
        rh = Xp * h[0] + Yp * h[1]
        Wv = (ps["W020_defocus"] * r2 + ps["W040_spherical"] * r2 * r2 + ps["W131_coma"] * rh * r2
              + ps["W222_astigmatism"] * rh * rh + ps["W220_field_curvature"] * (h @ h) * r2)
        E = np.where(mask, np.exp(2j * np.pi * Wv * LAM0 / lam), 0)
        psf = np.fft.fftshift(np.abs(np.fft.fft2(np.fft.ifftshift(E))) ** 2)
        out = out + psf / psf.sum()
    cc = (Nf // 2 - q // 2) // q - 1                                 # bin q x q, a bin centred on the chief ray
    n = 2 * cc + 1
    c0 = Nf // 2 - q // 2 - cc * q
    out = out[c0:c0 + n * q, c0:c0 + n * q].reshape(n, q, n, q).sum((1, 3))
    out /= out.sum()
    for hk in range(3, cc):
        if out[cc - hk:cc + hk + 1, cc - hk:cc + hk + 1].sum() >= 0.9995:
            break
    k = out[cc - hk:cc + hk + 1, cc - hk:cc + hk + 1]
    return k / k.sum()


def sharpen_kernel(sh: dict) -> np.ndarray:
    r = sh["radius_px"]
    hk = int(math.ceil(3 * r))
    j = np.arange(-hk, hk + 1)
    X, Y = np.meshgrid(j, j)
    g = np.exp(-(X * X + Y * Y) / (2 * r * r))
    g /= g.sum()
    k = -sh["amount"] * g
    k[hk, hk] += 1 + sh["amount"]
    return k


def kernel_response(k: np.ndarray, f: np.ndarray, angle_rad: float, scale: float = 1.0) -> np.ndarray:
    """|DTFT| of kernel k (unit spacing) at wave vector (f cos a, f sin a) / scale, by projecting onto the direction."""
    hk = k.shape[0] // 2
    j = np.arange(-hk, hk + 1)
    X, Y = np.meshgrid(j, j)
    t = (X * math.cos(angle_rad) + Y * math.sin(angle_rad)).ravel()
    b = 0.02
    idx = np.round((t - t.min()) / b).astype(int)
    proj = np.bincount(idx, weights=k.ravel())
    tb = t.min() + np.arange(len(proj)) * b
    nz = proj != 0
    ph = np.exp(-2j * np.pi * np.outer(f / scale, tb[nz]))
    with np.errstate(all="ignore"):                                  # spurious BLAS warnings on macOS
        return np.abs(ph @ proj[nz])


def box_response(f, OS):
    f = np.asarray(f, float)
    out = np.ones_like(f)
    nz = np.abs(f) > 1e-12
    out[nz] = np.sin(np.pi * f[nz]) / (OS * np.sin(np.pi * f[nz] / OS))
    return np.abs(out)


def truth_mtf(p: dict, k_fine: np.ndarray, OS: int, f=FGRID) -> np.ndarray:
    """(8, len(f)) MTF in the directions DIRS, each the mean over its 22.5° sector."""
    sk = sharpen_kernel(p["sharpen"]) if p.get("sharpen") else None
    out = np.zeros((len(DIRS), len(f)))
    for i, d in enumerate(DIRS):
        acc = 0
        subs = d + np.array([-9.0, -4.5, 0.0, 4.5, 9.0])
        for a in np.radians(subs):
            m = kernel_response(k_fine, f, a, scale=OS)
            m = m * box_response(f * math.cos(a), OS) * box_response(f * math.sin(a), OS)
            if p["pattern"] == "binary":
                m = m * np.abs(np.sinc(f / OS))
            if sk is not None:
                m = m * kernel_response(sk, f, a)
            acc = acc + m
        out[i] = acc / len(subs)
    return out


def crossing(f, m, level):
    """First frequency where m falls below level (linear interpolation); None if it never does."""
    m = np.asarray(m)
    below = np.nonzero(m < level)[0]
    if not len(below):
        return None
    i = below[0]
    if i == 0:
        return float(f[0])
    return float(f[i - 1] + (m[i - 1] - level) / (m[i - 1] - m[i]) * (f[i] - f[i - 1]))


# --------------------------------------------------------------------------------------------------
# rendering
# --------------------------------------------------------------------------------------------------

def render(p: dict, rng: np.random.Generator):
    W, H = p["width"], p["height"]
    R = p["radius_px"]
    big = R * (1 + p["border_ring"]) * 1.02 + 4
    OS = 4
    while OS > 2 and (2 * big * OS) ** 2 > 2.2e7:
        OS -= 1
    k = gaussian_kernel(p["psf"], OS) if p["psf"]["type"] == "gaussian" else pupil_kernel(p["psf"], OS)
    pad = int(math.ceil(k.shape[0] / 2 / OS)) + 3
    cxd, cyd = centre_in_image(p)
    x0 = max(-pad, int(math.floor(cxd - big)) - pad)
    x1 = min(W + pad, int(math.ceil(cxd + big)) + pad)
    y0 = max(-pad, int(math.floor(cyd - big)) - pad)
    y1 = min(H + pad, int(math.ceil(cyd + big)) + pad)
    xs = x0 + (np.arange((x1 - x0) * OS) + 0.5) / OS - 0.5
    ys = y0 + (np.arange((y1 - y0) * OS) + 0.5) / OS - 0.5
    fine = np.empty((len(ys), len(xs)), np.float32)
    step = max(1, int(4e6 // len(xs)))
    for a in range(0, len(ys), step):
        Xg, Yg = np.meshgrid(xs, ys[a:a + step])
        fine[a:a + step] = pattern(p, Xg, Yg, OS)
    # dust: dark specks on the target (they corrupt the measurement, not the truth)
    for _ in range(p["dust"]):
        u = rng.uniform(x0, x1) - x0
        w = rng.uniform(y0, y1) - y0
        s = rng.uniform(0.8, 5.0) * OS
        o = rng.uniform(0.3, 0.9)
        hw = int(3 * s) + 1
        cu, cw = int(u * OS), int(w * OS)
        ya, yb = max(0, cw - hw), min(fine.shape[0], cw + hw + 1)
        xa, xb = max(0, cu - hw), min(fine.shape[1], cu + hw + 1)
        if ya >= yb or xa >= xb:
            continue
        gy, gx = np.mgrid[ya:yb, xa:xb]
        fine[ya:yb, xa:xb] *= (1 - o * np.exp(-((gx - cu) ** 2 + (gy - cw) ** 2) / (2 * s * s))).astype(np.float32)
    fine = cv2.filter2D(fine, -1, k[::-1, ::-1].astype(np.float32), borderType=cv2.BORDER_REPLICATE)
    hh, ww = (y1 - y0), (x1 - x0)
    cam = fine.reshape(hh, OS, ww, OS).mean((1, 3)).astype(np.float64)
    del fine
    img = np.full((H, W), p["background"], float)
    ya, yb, xa, xb = max(0, y0), min(H, y1), max(0, x0), min(W, x1)
    img[ya:yb, xa:xb] = cam[ya - y0:yb - y0, xa - x0:xb - x0]
    # sensor
    c, rn = _frame(p)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    rx, ry = (xx - c[0]) / rn, (yy - c[1]) / rn
    G = p["signal"] * (1 - p["vignetting"] * (rx * rx + ry * ry)) * (1 + p["gradient"][0] * rx + p["gradient"][1] * ry)
    S = p["floor"] + np.clip(G, 0, None) * img
    fs = p["full_scale"]
    e_per_dn = p["full_well_e"] / fs
    S = rng.poisson(np.clip(S, 0, None) * e_per_dn) / e_per_dn + rng.normal(0, p["read_noise_dn"], S.shape)
    if p.get("sharpen"):
        S = cv2.filter2D(S, -1, sharpen_kernel(p["sharpen"])[::-1, ::-1], borderType=cv2.BORDER_REFLECT)
    for _ in range(p["hot_pixels"]):
        S[rng.integers(H), rng.integers(W)] = fs * rng.uniform(0.5, 1.0)
    out = np.clip(np.rint(S), 0, fs)
    return out, k, OS


def truth(p: dict, k: np.ndarray, OS: int) -> dict:
    m = truth_mtf(p, k, OS)
    mean = m.mean(0)
    A = star_matrix(p)
    sv = np.linalg.svd(A, compute_uv=False)
    r_out = float(np.sqrt(sv[0] * sv[1]))
    N = p["cycles"]
    r_in = p["centre_disk"] * r_out
    return {
        "centre_xy": centre_in_image(p),
        "cycles": N,
        "pattern": p["pattern"],
        "radius_px": r_out,
        "f_lo": float(N / (2 * np.pi * r_out)),
        "f_hi": float(min(0.5, N / (2 * np.pi * r_in))) if r_in > 0 else 0.5,
        "freq": FGRID.tolist(),
        "dirs_deg": DIRS.tolist(),
        "mtf_dir": np.round(m, 5).tolist(),
        "mtf_mean": np.round(mean, 5).tolist(),
        "mtf50": crossing(FGRID, mean, 0.5),
        "mtf10": crossing(FGRID, mean, 0.1),
        "mtf50_dir": [crossing(FGRID, mi, 0.5) for mi in m],
        "fine_os": OS,
        "noise_free_note": "truth excludes noise, clipping and JPEG",
    }


def save(path: Path, img: np.ndarray, p: dict) -> Path:
    if p.get("jpeg_quality"):
        path = path.with_suffix(".jpg")
        cv2.imwrite(str(path), img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, p["jpeg_quality"]])
    elif p["bits"] == 8:
        path = path.with_suffix(".png")
        cv2.imwrite(str(path), img.astype(np.uint8))
    else:
        path = path.with_suffix(".png")
        cv2.imwrite(str(path), (img * (65535 // p["full_scale"])).astype(np.uint16))
    return path


def make_one(name: str, out: Path, seed: int, kind: str) -> dict:
    rng = np.random.default_rng(seed)
    p = sample_realistic(rng) if kind == "realistic" else sample_micro(rng)
    img, k, OS = render(p, rng)
    t = truth(p, k, OS)
    path = save(out / name, img, p)
    (out / (name + ".json")).write_text(json.dumps({"image": path.name, "seed": seed, "params": p, "truth": t}))
    return {"image": path.name, "mtf50": t["mtf50"], "mtf10": t["mtf10"]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=Path("examples"))
    ap.add_argument("--n", type=int, default=4)
    ap.add_argument("--kind", choices=["realistic", "microscopy"], default="realistic")
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    pre = "ss" if a.kind == "realistic" else "sm"
    for i in range(a.n):
        print(make_one(f"{pre}_{i:04d}", a.out, a.seed + i, a.kind))


if __name__ == "__main__":
    main()
