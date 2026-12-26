"""
Sector-star images as a lab microscope takes them, by wave optics, with an exact ground truth.

generate_scope.py blurs the star with an intensity PSF: right for fluorescence, but a chrome star in a brightfield
microscope is lit through a condenser, and then the light from neighboring points interferes. The image isn't the star
convolved with a PSF: edges sharpen or ring, and the center of the star, where the spokes are no longer resolved, turns
darker than their average. This generator computes that, and copies what real photos of test targets look like.

  Light       transmitted, condenser NA / objective NA (σ) 0.35-1.0, mostly 0.6-0.8 as microscope makers advise;
              transmitted, diffuse LED behind the slide (σ 1-1.6, or incoherent); reflected (epi) light; fluorescence.
              Partially coherent images are summed over ~40 points of the condenser aperture, 3-5 wavelengths
              (Abbe's method; Mehta & Oldenbourg 2014, arXiv:1305.7149, found it to match a real photo of a star).
  Aberrations as measured on real objectives: constant, linear and quadratic astigmatism and constant and linear
              coma over the field (nodal aberration theory; Shakeri et al. 2015, doi:10.1117/12.2077085, a 20x/0.75
              objective: constant coma ~0.1 λ RMS, constant astigmatism ~0.07 λ, 0.14 λ astigmatism at the edge of
              the field), field curvature, spherical (cover glass, ∝ NA⁴), focus error, slide tilt, small
              higher-order terms, axial color; a pupil clipped off axis; a wide halo of scattered light on some.
  Target      star of 18-144 spoke pairs, most often 36, as sold for microscopes; clear spokes on a chrome field or the reverse;
              spokes that merge into a solid center where they reach the maker's smallest feature; spokes a few to
              100 nm too wide or too narrow and slightly rough; other features beside it (labels, bars, smaller
              stars); dust, scratches, pinholes, mottle.
  Camera      pixel aperture and charge diffusion, shot and read noise, pixel gain spread, offset, 8-16 bit, color
              (Bayer) cameras, JPEG. Exposure as in real lab photos: a lamp spot that may fall off steeply, stray
              light up to a third of the bright level, and bright areas that are often clipped.

Truth. What the star shows: the amplitude of the fundamental in the image of an ideal chrome grating (equal lines and
spaces) with that period and direction, relative to a very coarse one, times the pixel and halo responses. It is computed
from the grating's diffraction orders, not from the image, and is blended over the field exactly as the image is.
For incoherent light (fluorescence) it is the usual MTF. For a chrome star in brightfield it is the contrast transfer of
chrome lines in that microscope as it is lit, which depends on the condenser; mtf_incoherent, the MTF the same optics would
have in incoherent light, is stored beside it for comparison. Not in the truth: noise, clipping, JPEG, uneven light,
stray light, errors of the target.

    python generate_lab.py --out examples_lab --n 4
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import cv2
import numpy as np
from scipy import fft as sfft
from scipy import ndimage as ndi

import generate_star as G

FGRID, DIRS, crossing = G.FGRID, G.DIRS, G.crossing
SUBS = np.array([-9.0, -4.5, 0.0, 4.5, 9.0])

# (magnification, NA, immersion index, kind)
OBJECTIVES = [(2, 0.08, 1.0), (4, 0.10, 1.0), (4, 0.13, 1.0), (4, 0.16, 1.0), (4, 0.20, 1.0), (5, 0.14, 1.0), (10, 0.25, 1.0),
              (10, 0.30, 1.0), (10, 0.30, 1.0), (10, 0.45, 1.0), (16, 0.80, 1.33), (20, 0.40, 1.0), (20, 0.45, 1.0),
              (20, 0.50, 1.0), (20, 0.75, 1.0), (20, 0.75, 1.0), (40, 0.60, 1.0), (40, 0.65, 1.0), (40, 0.75, 1.0),
              (40, 0.95, 1.0), (40, 1.30, 1.518), (60, 0.95, 1.0), (60, 1.20, 1.33), (60, 1.40, 1.518),
              (100, 0.90, 1.0), (100, 1.30, 1.518), (100, 1.40, 1.518)]
ADAPTERS = [0.35, 0.5, 0.5, 0.63, 1.0, 1.0, 1.0, 1.0, 1.0]
# (pixel µm, width, height, read noise e-, full well e-); the larger sensors are read out as a region of interest
CAMERAS = [(2.2, 1600, 1200, 4.0, 6000), (2.4, 1600, 1200, 2.0, 10000), (3.45, 1440, 1080, 2.4, 10500),
           (3.45, 1224, 1024, 2.4, 10500), (3.45, 1600, 1200, 2.4, 10500), (4.8, 1280, 1024, 7.0, 13000),
           (5.86, 1200, 1200, 6.0, 32000), (6.5, 1024, 1024, 1.5, 30000), (6.5, 1536, 1536, 1.4, 30000)]
RADII_UM = [5, 7.5, 10, 15, 20, 25, 37.5, 50, 75, 100, 150, 200, 250, 400, 500, 750, 1000, 1500, 2500]
CYCLES = [36] * 9 + [72] * 4 + [18, 24, 30, 32, 45, 48, 60, 90, 100, 144]
SPECTRA = {"white LED": ([0.45, 0.50, 0.55, 0.60, 0.65], [0.6, 0.7, 1.0, 0.85, 0.5]),
           "green filter": ([0.535, 0.55, 0.565], [0.7, 1.0, 0.7]),
           "green LED": ([0.505, 0.525, 0.545], [0.6, 1.0, 0.5]),
           "red LED": ([0.62, 0.63, 0.64], [0.6, 1.0, 0.6]),
           "blue LED": ([0.455, 0.47, 0.485], [0.6, 1.0, 0.6]),
           "GFP emission": ([0.50, 0.515, 0.535, 0.56], [0.7, 1.0, 0.7, 0.3]),
           "red emission": ([0.59, 0.61, 0.63, 0.65], [0.7, 1.0, 0.8, 0.4])}
# color camera: share of each wavelength of the white LED seen by R, G, B; the reader averages the three
BAYER = np.array([[0.02, 0.03, 0.12, 0.85, 1.0], [0.05, 0.65, 1.0, 0.35, 0.08], [1.0, 0.45, 0.05, 0.02, 0.01]])
LUMA = np.ones(3) / 3


# --------------------------------------------------------------------------------------------------
# parameters
# --------------------------------------------------------------------------------------------------

def sample(rng: np.random.Generator) -> dict:
    u = rng.random()
    light = ("transmitted, condenser" if u < 0.45 else "transmitted, diffuse LED" if u < 0.70 else
             "reflected" if u < 0.80 else "fluorescence")
    while True:
        M, NA, n_imm = OBJECTIVES[rng.integers(len(OBJECTIVES))]
        if light == "transmitted, diffuse LED" and NA > 0.5:
            continue
        adapter = float(rng.choice(ADAPTERS))
        cam_px, W, H, read_e, well_e = CAMERAS[rng.integers(len(CAMERAS))]
        px = cam_px / (M * adapter)
        spec = str(rng.choice({"fluorescence": ["GFP emission", "GFP emission", "red emission"],
                               "reflected": ["white LED", "green filter", "blue LED"]}.get(
            light, ["white LED", "white LED", "green filter", "green LED", "red LED", "blue LED"])))
        lams, wts = SPECTRA[spec]
        lam_c = float(np.average(lams, weights=wts))
        airy = 0.61 * lam_c / NA / px
        if not 0.62 <= airy <= 9 or (airy < 2 and W * H > 1.4e6):    # (undersampled: a finer grid, a smaller frame)
            continue
        # a star that suits this field: whole spokes visible, resolved at the rim, center inside the frame
        N = int(rng.choice(CYCLES))
        fc = 2 * NA / lam_c * px
        rmin = max(60, N / (2 * np.pi * min(0.16, 0.25 * fc)))
        radii = [r for r in RADII_UM if rmin <= r / px <= 1.5 * min(W, H)]
        if radii:
            break
    # mostly the whole star in view, as anyone would frame it
    whole = [r for r in radii if r / px < 0.47 * min(W, H)]
    pick = np.array(whole if whole and rng.random() < 0.8 else radii)
    R_um = float(rng.choice(pick, p=pick / pick.sum()))                  # the larger ones more often
    R = R_um / px
    if R < 0.48 * min(W, H):
        s = 0.5 * (min(W, H) / 2 - R - 4)
        cx = float(np.clip(W / 2 + rng.normal(0, max(s, 5)), R + 4, W - R - 4))
        cy = float(np.clip(H / 2 + rng.normal(0, max(s, 5)), R + 4, H - R - 4))
    else:
        cx, cy = float(rng.uniform(0.35, 0.65) * W), float(rng.uniform(0.35, 0.65) * H)

    color = bool(spec == "white LED" and rng.random() < 0.35)
    bits = 8 if color else int(rng.choice([8, 8, 12, 12, 16] if light != "fluorescence" else [8, 12, 16, 16]))
    fs = 2 ** bits - 1
    good = bool(rng.random() < 0.6)                                      # plan-corrected, or a simple lens / miniscope
    dirv = lambda s: [float(v) for v in rng.normal(0, s, 2)]  # noqa: E731
    k_na = (NA / 0.95) ** 4 if n_imm == 1.0 else 0.3
    ab = {  # RMS waves at 0.55 µm; field terms at the edge of the field (h = 1)
        "defocus": float(rng.normal(0, 0.05) if rng.random() < 0.8 else rng.normal(0, 0.16)),
        "tilt": dirv(0.05) if rng.random() < 0.35 else [0.0, 0.0],
        "field_curvature": float(rng.normal(0, 0.05) if good else rng.normal(0, 0.25)),
        "spherical": float(rng.normal(0, 0.02 if good else 0.04) + rng.uniform(-0.15, 0.15) * k_na),
        "coma_const": dirv(0.025 if good else 0.06), "coma_linear": float(rng.uniform(0, 0.05) if good else rng.uniform(0.02, 0.14)),
        "astig_const": dirv(0.02 if good else 0.05), "astig_linear": dirv(0.02 if good else 0.06),
        "astig_quadratic": float(rng.uniform(-0.07, 0.07) if good else rng.uniform(-0.25, 0.25)),
        "high_order": [float(v) for v in rng.normal(0, 0.012 if good else 0.022, 6)],
        "axial_color": float(rng.normal(0, 0.03) if good else rng.normal(0, 0.12)),       # per 0.1 µm
        "pupil_clip": float(rng.uniform(0.1, 0.45)) if rng.random() < (0.2 if good else 0.45) else 0.0,
    }
    FN = float(rng.choice([18.0, 20.0, 22.0, 25.0]))
    if light == "transmitted, condenser":
        sigma = float(np.clip(rng.normal(0.70, 0.13), 0.35, 1.0))
    elif light == "transmitted, diffuse LED":
        sigma = float(rng.uniform(1.0, 1.6)) if rng.random() < 0.5 else None
    elif light == "reflected":
        sigma = float(rng.uniform(0.6, 1.0))
    else:
        sigma = None
    # target: amplitude transmission (or reflection) of the clear and the opaque parts
    if light == "reflected":
        t_hi, t_lo, ph = math.sqrt(0.55), math.sqrt(0.04), float(4 * np.pi * rng.uniform(0.05, 0.12) / lam_c)
    elif light == "fluorescence":
        t_hi, t_lo, ph = 1.0, 0.0, 0.0
    else:
        t_hi, t_lo, ph = 1.0, float(10 ** (-rng.uniform(2.0, 4.0) / 2)), 0.0
    feature = float(rng.choice([0.05, 0.1, 0.1, 0.15, 0.25, 0.5]) if R_um <= 100 else rng.choice([0.5, 1.0, 2.0, 2.0, 4.0]))
    r_merge = feature * N / np.pi / R_um                                  # where a spoke is as narrow as that
    # light over the field: Köhler (gentle) or an LED spot (as steep as in lab photos)
    spot = float(np.exp(rng.uniform(np.log(0.45), np.log(1.6)))) if rng.random() < (0.6 if light == "transmitted, diffuse LED" else 0.12) \
        else float(rng.uniform(1.4, 4.0))
    glare = float(rng.uniform(0.08, 0.33)) if rng.random() < 0.12 else float(rng.uniform(0.0, 0.04))
    if light == "reflected":
        glare += float(rng.uniform(0.02, 0.10))
    if light == "fluorescence":
        exposure = float(rng.uniform(0.15, 0.85))
        photons = float(np.exp(rng.uniform(np.log(100), np.log(8000))))
        glare += float(rng.uniform(0.02, 0.25))
    else:
        over = rng.random() < (0.35 if bits == 8 else 0.08)
        exposure = float(rng.uniform(1.02, 1.6)) if over else float(rng.uniform(0.35, 0.92))
        photons = float(well_e * exposure)
    return {
        "kind": "lab", "width": W, "height": H, "bits": bits, "full_scale": fs, "color_camera": color,
        "light": light, "sigma": sigma, "spectrum": spec, "wavelengths_um": lams, "spectrum_weights": wts,
        "objective": {"magnification": M, "NA": NA, "immersion_n": n_imm, "well_corrected": good, "field_number_mm": FN},
        "adapter": adapter, "camera_pixel_um": cam_px, "pixel_size_um": px, "airy_radius_px": airy,
        "field_radius_px": FN / 2 * 1000 * adapter / cam_px * float(rng.uniform(0.9, 1.1)),
        "optical_axis_px": [float(W / 2 + rng.normal(0, 0.04) * W), float(H / 2 + rng.normal(0, 0.04) * H)],
        "aberrations": ab, "halo": float(rng.uniform(0.02, 0.10)) if rng.random() < 0.2 else 0.0,
        "halo_sigma_px": float(np.exp(rng.uniform(np.log(8), np.log(50)))),
        "cycles": N, "pattern": "binary", "star_radius_um": R_um, "radius_px": R, "center_px": [cx, cy],
        "cut": bool(cx - R < 0 or cy - R < 0 or cx + R > W or cy + R > H),
        "rotation_deg": float(rng.uniform(0, 360)), "mirrored": bool(rng.random() < 0.5),
        "tilt_aspect": 1.0, "tilt_axis_deg": 0.0,
        "distortion_k1": float(rng.uniform(-0.004, 0.004)) if rng.random() < 0.3 else 0.0,
        "background": float(rng.random() < 0.4),                           # 0: clear spokes in a chrome field
        "t_hi": t_hi, "t_lo": t_lo, "phase_step": ph,
        "min_feature_um": feature, "center_disk": float(min(0.3, r_merge)) if rng.random() < 0.85 else 0.0,
        "center_disk_value": float(rng.random() < 0.4),
        "border_ring": float(rng.uniform(0.02, 0.06)) if rng.random() < 0.15 else 0.0,
        "scale_rings": [0.25, 0.5, 0.75] if rng.random() < 0.15 else [],
        "scale_ring_width": float(max(0.004, 1.2 / R)),
        "edge_bias_um": float(rng.normal(0, 0.006) if R_um <= 100 else rng.normal(0, 0.05)),
        "edge_rough_um": float(rng.uniform(0.002, 0.008) if R_um <= 100 else rng.uniform(0.01, 0.06)),
        "neighbors": bool(rng.random() < 0.6),
        "dust": int(rng.poisson(6)) if rng.random() < 0.6 else 0, "pinholes": int(rng.poisson(8)) if rng.random() < 0.4 else 0,
        "scratches": int(rng.integers(1, 3)) if rng.random() < 0.12 else 0,
        "mottle": float(rng.uniform(0.003, 0.02)) if rng.random() < 0.5 else 0.0,
        "window_dust": int(rng.poisson(3)) if rng.random() < 0.4 else 0,
        "spot_radius": spot, "spot_center": [float(v) for v in rng.normal(0, 0.18, 2)], "glare": glare,
        "exposure": exposure, "photons": photons, "read_noise_e": read_e,
        "diffusion_px": float(rng.uniform(0.12, 0.33)), "prnu": float(rng.uniform(0.002, 0.01)),
        "offset": float(rng.choice([0.0, 0.002, 0.01, 0.025])), "row_noise_e": float(rng.uniform(0, 1.0)),
        "hot_pixels": int(rng.poisson(20)) if rng.random() < 0.3 else 0,
        "jpeg_quality": int(rng.integers(80, 97)) if bits == 8 and rng.random() < 0.15 else None,
    }


# --------------------------------------------------------------------------------------------------
# optics
# --------------------------------------------------------------------------------------------------

def source_points(sigma: float) -> np.ndarray:
    """Points of the condenser aperture (in units of the objective's NA), hexagonal, about 40 in the disk."""
    d = sigma / 3.5
    i, j = np.mgrid[-12:13, -12:13]
    x, y = (i + 0.5 * j).ravel() * d + 0.21 * d, (j * math.sqrt(3) / 2).ravel() * d + 0.13 * d
    k = np.hypot(x, y) <= sigma
    return np.column_stack([x[k], y[k]])


class Pupil:
    """The objective's pupil function at one field point: call with pupil coordinates (1 = edge) and wavelength."""

    def __init__(self, p: dict, h):
        ab = p["aberrations"]
        hx, hy = float(h[0]), float(h[1])
        hh = math.hypot(hx, hy)
        if hh > 1.15:
            hx, hy, hh = hx * 1.15 / hh, hy * 1.15 / hh, 1.15
        self.h, self.hh = (hx, hy), hh
        q = ab["astig_quadratic"]
        a1, a2 = ab["astig_linear"]
        self.focus = ab["defocus"] + ab["tilt"][0] * hx + ab["tilt"][1] * hy + ab["field_curvature"] * hh * hh
        self.color = ab["axial_color"]
        self.a0 = q * (hx * hx - hy * hy) + a1 * hx - a2 * hy + ab["astig_const"][0]
        self.a45 = 2 * q * hx * hy + a2 * hx + a1 * hy + ab["astig_const"][1]
        self.cx = ab["coma_linear"] * hx + ab["coma_const"][0]
        self.cy = ab["coma_linear"] * hy + ab["coma_const"][1]
        self.sph = ab["spherical"]
        self.ho = ab["high_order"]
        self.clip = ab["pupil_clip"] * hh * 1.2
        self.otf = {}

    def __call__(self, x, y, lam):
        r2 = x * x + y * y
        m = r2 <= 1.0
        if self.clip > 0:
            ux, uy = self.h[0] / self.hh, self.h[1] / self.hh
            m = m & ((x - self.clip * ux) ** 2 + (y - self.clip * uy) ** 2 <= 1.0)
        a = self.ho
        w = ((self.focus + self.color * (lam - 0.55) / 0.1) * math.sqrt(3) * (2 * r2 - 1)
             + math.sqrt(6) * (self.a0 * (x * x - y * y) + self.a45 * 2 * x * y)
             + math.sqrt(8) * (3 * r2 - 2) * (self.cx * x + self.cy * y)
             + self.sph * math.sqrt(5) * (6 * r2 * r2 - 6 * r2 + 1)
             + math.sqrt(8) * (a[0] * (x ** 3 - 3 * x * y * y) + a[1] * (3 * x * x * y - y ** 3))
             + math.sqrt(10) * (4 * r2 - 3) * (a[2] * (x * x - y * y) + a[3] * 2 * x * y)
             + math.sqrt(7) * a[4] * (20 * r2 ** 3 - 30 * r2 * r2 + 12 * r2 - 1)
             + math.sqrt(12) * a[5] * (10 * r2 * r2 - 12 * r2 + 3) * x)
        return np.where(m, np.exp(np.complex64(2j * np.pi * 0.55 / lam) * w), 0)


def channel_weights(p) -> np.ndarray:
    """(channels, wavelengths) weights, each channel summing to 1 (white balance)."""
    w = np.array(p["spectrum_weights"], float)[None]
    if p["color_camera"]:
        w = w * BAYER
    return w / w.sum(1, keepdims=True)


def nodes(p) -> tuple:
    """Field points whose pupils are blended over the image: 1 to 3 per axis, by how much the pupil changes."""
    W, H = p["width"], p["height"]
    ab = p["aberrations"]
    s = p["field_radius_px"]
    e = 0.5 * math.hypot(W, H) / s
    var = (math.hypot(*ab["tilt"]) * e + abs(ab["field_curvature"]) * e * e + ab["coma_linear"] * e
           + math.hypot(*ab["astig_linear"]) * e + abs(ab["astig_quadratic"]) * e * e + 0.2 * ab["pupil_clip"] * e)
    g = 1 if var < 0.012 else 2 if var < 0.04 else 3
    if g == 1:
        return np.array([(W - 1) / 2]), np.array([(H - 1) / 2])
    m = 0.08 if g == 2 else 0.02
    return np.linspace(m * W, (1 - m) * W, g), np.linspace(m * H, (1 - m) * H, g)


def tent(n, x):
    x = np.clip(np.asarray(x, float), n[0], n[-1])
    w = np.zeros((len(n), x.size))
    if len(n) == 1:
        w[0] = 1
        return w
    i = np.clip(np.searchsorted(n, x, side="right") - 1, 0, len(n) - 2)
    t = (x - n[i]) / (n[i + 1] - n[i])
    w[i, np.arange(x.size)] = 1 - t
    w[i + 1, np.arange(x.size)] += t
    return w


# --------------------------------------------------------------------------------------------------
# the target
# --------------------------------------------------------------------------------------------------

def star_mask(p, X, Y, S, rough=0.0):
    """Share of clear area (0-1) at camera points X, Y; edges are ramps 1/S px wide."""
    A = G.star_matrix(p)
    Ai = np.linalg.inv(A)
    xu, yu = G.undistort(p, X, Y)
    dx, dy = xu - p["center_px"][0], yu - p["center_px"][1]
    xo, yo = Ai[0, 0] * dx + Ai[0, 1] * dy, Ai[1, 0] * dx + Ai[1, 1] * dy
    R, N = p["radius_px"], p["cycles"]
    r = np.hypot(xo, yo) * R
    psi = N * np.arctan2(yo, xo)
    # signed distance to the nearest edge, > 0 in a clear spoke
    m = np.round((psi - np.pi / 2) / np.pi)
    d = r * np.sin((psi - np.pi / 2 - m * np.pi) / N) * np.where(m % 2 == 0, -1.0, 1.0)
    v = np.clip(0.5 + (d + p["edge_bias_um"] / p["pixel_size_um"] + rough) * S, 0, 1)

    def blend(v, val, inside):
        a = np.clip(0.5 + inside * S, 0, 1)
        return v * (1 - a) + val * a

    bg = p["background"]
    if p["center_disk"] > 0:
        v = blend(v, p["center_disk_value"], p["center_disk"] * R - r)
    for rr in p["scale_rings"]:
        v = blend(v, 1 - bg, p["scale_ring_width"] / 2 * R - np.abs(r - rr * R))
    v = blend(v, bg, r - R)
    if p["border_ring"] > 0:
        v = blend(v, 1 - bg, np.minimum(r - R, R * (1 + p["border_ring"]) - r))
    return v


def draw_neighbors(p, m, x0, y0, S, rng):
    """Bars, a label and smaller stars beside the star, in the polarity of the target (drawn 4x antialiased by cv2)."""
    ink = 1.0 - p["background"]
    W, H, R = p["width"], p["height"], p["radius_px"]
    cx, cy = p["center_px"]
    t = math.radians(p["rotation_deg"])
    U = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]]) @ np.diag([-1.0 if p["mirrored"] else 1.0, 1.0])
    clear = R * (1 + p["border_ring"]) * rng.uniform(1.12, 1.35)
    lay = np.zeros(m.shape, np.uint8)
    to = lambda q: np.round(((np.asarray(q) @ U.T + [cx - x0, cy - y0]) * S) * 16).astype(np.int32)  # noqa: E731
    box = lambda x, y, w, h: np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], float)  # noqa: E731
    far = math.hypot(W, H)
    for _ in range(int(rng.integers(2, 7))):                             # groups of three bars, as beside a USAF target
        a, d = rng.uniform(0, 2 * np.pi), clear + rng.uniform(0.05, 0.9) * R
        w = rng.uniform(0.02, 0.10) * R
        o = np.array([math.cos(a), math.sin(a)]) * (d + 4 * w)
        if np.hypot(*o) > far:
            continue
        for k in range(3):
            b = box(o[0] - 2.5 * w + 2 * k * w, o[1] - 2.5 * w, w, 5 * w)
            cv2.fillPoly(lay, [to(b if a < 3 else b[:, ::-1] - o[::-1] + o)], 255, cv2.LINE_AA, 4)
    if rng.random() < 0.7:                                               # a label under the star
        txt = str(rng.choice([f"{p['cycles']}", f"{p['star_radius_um']:g} um", "STAR", "N 36", "A1", "R1", "C3"]))
        hpx = max(24, int(0.16 * R * S))
        (tw, th), _ = cv2.getTextSize(txt, cv2.FONT_HERSHEY_SIMPLEX, 3.0, 9)
        g = np.zeros((th + 40, tw + 40), np.uint8)
        cv2.putText(g, txt, (20, th + 20), cv2.FONT_HERSHEY_SIMPLEX, 3.0, 255, 9, cv2.LINE_AA)
        k = hpx / th / S                                                 # px of the camera per glyph px
        o = np.array([-(tw + 40) * k / 2, clear + 0.05 * R])
        M = np.column_stack([U * k * S, (U @ o + [cx - x0, cy - y0]) * S])
        lay = np.maximum(lay, cv2.warpAffine(g, M, (m.shape[1], m.shape[0]), flags=cv2.INTER_AREA))
    out = m * (1 - lay / np.float32(255)) + ink * (lay / np.float32(255))
    if rng.random() < 0.35:                                              # smaller stars nearby
        for _ in range(int(rng.integers(1, 3))):
            a = rng.uniform(0, 2 * np.pi)
            r2 = R * rng.uniform(0.15, 0.4)
            c2 = [cx + (clear + 1.1 * r2) * math.cos(a), cy + (clear + 1.1 * r2) * math.sin(a)]
            q = dict(p, radius_px=r2, center_px=c2, scale_rings=[], border_ring=0.0, cycles=max(12, int(p["cycles"] * 0.5)),
                     center_disk=min(0.3, 2 * p["center_disk"]))
            xa, xb = int(max(0, (c2[0] - r2 - x0) * S - 2)), int(min(m.shape[1], (c2[0] + r2 - x0) * S + 3))
            ya, yb = int(max(0, (c2[1] - r2 - y0) * S - 2)), int(min(m.shape[0], (c2[1] + r2 - y0) * S + 3))
            if xb - xa < 8 or yb - ya < 8:
                continue
            X, Y = np.meshgrid(x0 + np.arange(xa, xb) / S, y0 + np.arange(ya, yb) / S)
            ins = np.hypot(X - c2[0], Y - c2[1]) <= r2
            out[ya:yb, xa:xb] = np.where(ins, star_mask(q, X, Y, S), out[ya:yb, xa:xb])
    return out.astype(np.float32)


def soil(p, m, S, rng):
    """Dust, pinholes, scratches and mottle on the target."""
    h, w = m.shape
    px = p["pixel_size_um"]
    for k in range(p["dust"] + p["pinholes"]):
        hole = k >= p["dust"]
        s = (rng.uniform(0.15, 0.6) if hole else rng.uniform(0.3, 2.5)) * max(1.0, p["airy_radius_px"]) * S
        s = min(s, 40 * S)
        u, v = rng.uniform(0, w), rng.uniform(0, h)
        hw = int(3 * s) + 2
        ya, yb, xa, xb = max(0, int(v) - hw), min(h, int(v) + hw + 1), max(0, int(u) - hw), min(w, int(u) + hw + 1)
        if ya >= yb or xa >= xb:
            continue
        gy, gx = np.mgrid[ya:yb, xa:xb]
        e = rng.uniform(0.6, 1.0)
        a = np.clip((s - np.hypot(gx - u, (gy - v) / e)) / (1 + 0.3 * s) + 0.5, 0, 1).astype(np.float32)
        a *= 1.0 if hole else np.float32(rng.uniform(0.4, 1.0))
        m[ya:yb, xa:xb] = m[ya:yb, xa:xb] * (1 - a) + (a if hole else 0)
    for _ in range(p["scratches"]):
        a = rng.uniform(0, np.pi)
        c = np.array([rng.uniform(0, w), rng.uniform(0, h)])
        L = np.array([math.cos(a), math.sin(a)]) * rng.uniform(0.2, 0.6) * w
        q = np.zeros((h, w), np.uint8)
        cv2.line(q, tuple(int(v) for v in c - L), tuple(int(v) for v in c + L), 255, max(1, int(rng.uniform(0.3, 1.2) * S)), cv2.LINE_AA)
        a = q.astype(np.float32) / 255 * np.float32(rng.uniform(0.2, 0.8))
        m = m * (1 - a) + a * np.float32(rng.random() < 0.5)
    if p["mottle"]:
        n = cv2.resize(rng.normal(0, 1, (max(4, int(h / S / 3)), max(4, int(w / S / 3)))).astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR)
        m = m * (1 - p["mottle"] * np.abs(n))
    del px
    return m


def target(p, x0, y0, nx, ny, S, rng):
    """The clear-area share on ny x nx fine samples (S per camera pixel), sample k at x0 + k / S."""
    m = np.empty((ny, nx), np.float32)
    rough = None
    if p["edge_rough_um"]:
        n = rng.normal(0, 1, (int(ny / S / 2) + 4, int(nx / S / 2) + 4)).astype(np.float32)
        rough = cv2.resize(n, (nx, ny), interpolation=cv2.INTER_LINEAR) * np.float32(1.5 * p["edge_rough_um"] / p["pixel_size_um"])
    xs = x0 + np.arange(nx) / S
    step = max(1, int(3e6 // nx))
    for a in range(0, ny, step):
        X, Y = np.meshgrid(xs, y0 + np.arange(a, min(ny, a + step)) / S)
        m[a:a + step] = star_mask(p, X, Y, S, 0.0 if rough is None else rough[a:a + step])
    del rough
    if p["neighbors"]:
        m = draw_neighbors(p, m, x0, y0, S, rng)
    return soil(p, m, S, rng)


# --------------------------------------------------------------------------------------------------
# rendering
# --------------------------------------------------------------------------------------------------

def render(p: dict, rng: np.random.Generator, light_only=False):
    W, H = p["width"], p["height"]
    lams = p["wavelengths_um"]
    nu = [p["objective"]["NA"] / lam * p["pixel_size_um"] for lam in lams]  # pupil radius, cycles per camera pixel
    sig = p["sigma"]
    # samples per camera pixel that carry the whole image (its spectrum ends at 2 NA/λ), and the target's finer grid
    ov = max(1, math.ceil(2 * max(nu) * max(2.0, 1 + (sig or 1.0)) * 1.02))
    fo = 4 if ov == 1 else 3 if ov == 2 else 2
    pad = int(math.ceil(max(24, 14 * p["airy_radius_px"])))
    nx = sfft.next_fast_len((W + 2 * pad) * ov)
    ny = sfft.next_fast_len((H + 2 * pad) * ov)
    x0 = y0 = -pad
    S = ov * fo
    fine = target(p, x0, y0, nx * fo, ny * fo, S, rng)
    F = sfft.rfft2(fine, overwrite_x=True)
    del fine
    fy, fx = np.fft.fftfreq(ny * fo), np.fft.rfftfreq(nx * fo)
    iy = np.r_[0:ny // 2, ny * fo - (ny - ny // 2):ny * fo]
    F = F[iy][:, :nx // 2 + 1]
    F = F / np.sinc(np.hypot(fy[iy][:, None], fx[None, :nx // 2 + 1])).astype(np.float32) / fo ** 2   # undo the edges' ramp
    m = sfft.irfft2(F, s=(ny, nx)).astype(np.float32)
    del F
    amp = sig is not None
    hi, lo = p["t_hi"], p["t_lo"] * np.exp(1j * p["phase_step"])
    if not amp:
        hi, lo = hi ** 2, p["t_lo"] ** 2
    obj = (lo + (hi - lo) * m).astype(np.complex64)
    del m
    gx, gy = nodes(p)
    ux, uy = x0 + np.arange(nx) / ov, y0 + np.arange(ny) / ov
    wx, wy = tent(gx, ux), tent(gy, uy)
    cw = channel_weights(p)
    img = np.zeros((len(cw), ny, nx), np.float32)
    ax, ay = p["optical_axis_px"]
    src = source_points(sig) if amp else None
    P = {}
    for i, xn in enumerate(gx):
        for j, yn in enumerate(gy):
            pup = Pupil(p, ((xn - ax) / p["field_radius_px"], (yn - ay) / p["field_radius_px"]))
            P[(i, j)] = pup
            c, r = np.nonzero(wx[i] > 0)[0], np.nonzero(wy[j] > 0)[0]
            q = pad * ov
            c0, c1, r0, r1 = max(0, c[0] - q), min(nx, c[-1] + 1 + q), max(0, r[0] - q), min(ny, r[-1] + 1 + q)
            c1, r1 = min(nx, c0 + sfft.next_fast_len(c1 - c0)), min(ny, r0 + sfft.next_fast_len(r1 - r0))
            tile = obj[r0:r1, c0:c1]
            # fade the tile into its mean at the cut edges, so its wrap-around makes no ripples
            tw = np.outer(_fade(r1 - r0, q), _fade(c1 - c0, q)).astype(np.float32)
            mean = tile.mean()
            T = sfft.fft2(mean + (tile - mean) * tw)
            size = ((r1 - r0) / ov, (c1 - c0) / ov)                       # of the tile, camera pixels
            for li, lam in enumerate(lams):
                I = _abbe(T, pup, lam, nu[li], size, src) if amp else _incoherent(T, pup, lam, nu[li], size)
                for ch in range(len(cw)):
                    img[ch, r[0]:r[-1] + 1, c[0]:c[-1] + 1] += np.float32(cw[ch, li]) * I[r[0] - r0:r[-1] + 1 - r0, c[0] - c0:c[-1] + 1 - c0] \
                        * np.outer(wy[j, r[0]:r[-1] + 1], wx[i, c[0]:c[-1] + 1]).astype(np.float32)
    del obj
    # halo, pixel aperture and charge diffusion, then one sample per camera pixel
    kx, ky = np.fft.rfftfreq(nx) * ov, np.fft.fftfreq(ny)[:, None] * ov
    k2 = kx * kx + ky * ky
    tf = np.sinc(kx) * np.sinc(ky) * np.exp(-2 * np.pi ** 2 * p["diffusion_px"] ** 2 * k2) \
        * (1 - p["halo"] + p["halo"] * np.exp(-2 * np.pi ** 2 * p["halo_sigma_px"] ** 2 * k2))
    cam = np.stack([sfft.irfft2(sfft.rfft2(c) * tf.astype(np.float32), s=(ny, nx))[pad * ov:(pad + H) * ov:ov, pad * ov:(pad + W) * ov:ov]
                    for c in img]).astype(float)
    del img
    # 1 = a wide clear area on axis (a condenser wider than the objective sends part of its light past it)
    ctr = Pupil(p, ((W / 2 - ax) / p["field_radius_px"], (H / 2 - ay) / p["field_radius_px"]))
    T0 = np.mean(np.abs(ctr(src[:, 0], src[:, 1], 0.55)) ** 2) if amp else 1.0
    cam = np.clip(cam / (p["t_hi"] ** 2 * T0), 0, None)
    return (cam if light_only else sensor(p, cam, rng)), P, (gx, gy)


def _abbe(T, pup, lam, nu, size, src):
    """Partially coherent image of the object with spectrum T: the mean over the source points s of
    |IFT[T(k) P(k/ν + s)]|². Each term's field is limited to the pupil's disk, so it is computed on the smallest grid
    that holds its intensity (4ν samples per camera pixel, not the full grid) and only the sum is resampled."""
    ny, nx = T.shape
    Ly, Lx = size
    ny2, nx2 = (sfft.next_fast_len(int(4 * nu * v * 1.03) + 6) for v in (Ly, Lx))
    ry, rx = int(nu * Ly) + 2, int(nu * Lx) + 2
    jy, jx = np.arange(-ry, ry + 1), np.arange(-rx, rx + 1)
    I = np.zeros((ny2, nx2), np.float32)
    E = np.zeros((ny2, nx2), np.complex64)
    for sx, sy in src:
        oy, ox = round(sy * nu * Ly), round(sx * nu * Lx)
        X, Y = np.meshgrid((jx / (nu * Lx) + sx - ox / (nu * Lx)).astype(np.float32), (jy / (nu * Ly) + sy - oy / (nu * Ly)).astype(np.float32))
        E[:] = 0
        ky, kx = jy - oy, jx - ox
        good = np.outer(np.abs(ky) < ny // 2, np.abs(kx) < nx // 2)
        E[np.ix_(jy % ny2, jx % nx2)] = T[np.ix_(ky % ny, kx % nx)] * pup(X, Y, lam) * good
        e = sfft.ifft2(E)
        I += e.real ** 2 + e.imag ** 2
    return _resample(I / len(src) * np.float32((ny2 * nx2 / (ny * nx)) ** 2), ny, nx)


def _incoherent(T, pup, lam, nu, size):
    """Incoherent image: the object times the pupil's autocorrelation (the OTF)."""
    ny, nx = T.shape
    Ly, Lx = size
    ny2, nx2 = (sfft.next_fast_len(int(4 * nu * v * 1.03) + 6) for v in (Ly, Lx))
    X, Y = np.meshgrid((np.fft.fftfreq(nx2) * nx2 / (nu * Lx)).astype(np.float32), (np.fft.fftfreq(ny2) * ny2 / (nu * Ly)).astype(np.float32))
    otf = sfft.fft2(np.abs(sfft.ifft2(pup(X, Y, lam))) ** 2) * (nx2 * ny2) / (np.pi * nu * nu * Lx * Ly)
    out = np.zeros_like(T)
    hy, hx = min(ny2, ny) // 2 - 1, min(nx2, nx) // 2 - 1
    ky, kx = np.arange(-hy, hy + 1), np.arange(-hx, hx + 1)
    out[np.ix_(ky % ny, kx % nx)] = T[np.ix_(ky % ny, kx % nx)] * otf[np.ix_(ky % ny2, kx % nx2)]
    return sfft.ifft2(out, overwrite_x=True).real


def _resample(I, ny, nx):
    """A band-limited image on another grid over the same area."""
    n2, m2 = I.shape
    F = sfft.fft2(I)
    out = np.zeros((ny, nx), np.complex64)
    hy, hx = min(n2, ny) // 2 - 1, min(m2, nx) // 2 - 1
    ky, kx = np.arange(-hy, hy + 1), np.arange(-hx, hx + 1)
    out[np.ix_(ky % ny, kx % nx)] = F[np.ix_(ky % n2, kx % m2)] * np.float32(ny * nx / (n2 * m2))
    return sfft.ifft2(out, overwrite_x=True).real


def _fade(n, q):
    t = np.clip((np.minimum(np.arange(n), np.arange(n)[::-1]) + 0.5) / max(1, q / 2), 0, 1)
    return 0.5 - 0.5 * np.cos(np.pi * t)


def sensor(p, cam, rng):
    W, H = p["width"], p["height"]
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    rn = math.hypot(W, H) / 2
    sx, sy = W / 2 + p["spot_center"][0] * rn, H / 2 + p["spot_center"][1] * rn
    d2 = ((xx - sx) ** 2 + (yy - sy) ** 2) / rn ** 2
    L = 1 / (1 + d2 / p["spot_radius"] ** 2) ** 2                         # a lamp spot: flat top, long tail
    for _ in range(p["window_dust"]):                                     # shadows of dust near the sensor
        u, v, s, o = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(8, 60), rng.uniform(0.02, 0.12)
        d = np.hypot(xx - u, yy - v)
        L *= 1 - o * np.clip((s - d) / 3 + 0.5, 0, 1) * (0.6 + 0.4 * np.clip(d / s, 0, 1))
    L /= np.percentile(L, 99)
    E = (p["glare"] * L.mean() + L * cam) * p["photons"]                  # stray light: even over the field
    if p["color_camera"]:                                                 # RGGB
        E = np.where((yy % 2 == 0) & (xx % 2 == 0), E[0], np.where((yy % 2 == 1) & (xx % 2 == 1), E[2], E[1]))
    else:
        E = E[0]
    E = E * (1 + rng.normal(0, p["prnu"], E.shape))
    E = rng.poisson(np.clip(E, 0, None)) + rng.normal(0, p["read_noise_e"], E.shape) + rng.normal(0, p["row_noise_e"], (H, 1))
    fs = p["full_scale"]
    D = E / p["photons"] * p["exposure"] * fs + p["offset"] * fs
    for _ in range(p["hot_pixels"]):
        D[rng.integers(H), rng.integers(W)] = fs * rng.uniform(0.3, 1.0)
    D = np.clip(np.rint(D), 0, fs)
    if not p["color_camera"]:
        return D
    # bilinear demosaicing, saved as an RGB image
    k4 = np.array([[1, 2, 1], [2, 4, 2], [1, 2, 1]]) / 4
    kg = np.array([[0, 1, 0], [1, 4, 1], [0, 1, 0]]) / 4
    rs, bs = (yy % 2 == 0) & (xx % 2 == 0), (yy % 2 == 1) & (xx % 2 == 1)
    out = [cv2.filter2D(D * s, -1, k, borderType=cv2.BORDER_REFLECT_101) for s, k in ((rs, k4), (~(rs | bs), kg), (bs, k4))]
    return np.clip(np.rint(np.stack(out, -1)), 0, fs)


# --------------------------------------------------------------------------------------------------
# truth
# --------------------------------------------------------------------------------------------------

def grating_transfer(p, pup: Pupil, lam, f, a, incoherent=False):
    """Complex amplitude of the fundamental in the image of an ideal grating (equal lines and spaces) of f cycles/px
    whose lines run across direction a, over that of a very coarse one: from its diffraction orders. And the
    brightness of a plain clear area."""
    nu = p["objective"]["NA"] / lam * p["pixel_size_um"]
    ca, sa = math.cos(a), math.sin(a)
    f = np.maximum(np.asarray(f, float), 1e-9)
    if incoherent or p["sigma"] is None:
        if lam not in pup.otf:                                            # the pupil's autocorrelation, 256 samples per radius
            j = (np.arange(1080) - 540) / 256.0
            X, Y = np.meshgrid(j, j)
            o = sfft.fftshift(sfft.ifft2(np.abs(sfft.fft2(pup(X, Y, lam))) ** 2)) / (np.pi * 256 ** 2)
            pup.otf[lam] = (o.real, o.imag)
        q = f / nu * 256.0
        at = [540 + q * sa, 540 + q * ca]
        re, im = (ndi.map_coordinates(v, at, order=1, cval=0.0) for v in pup.otf[lam])
        # (a pupil that the lens barrel clips off-axis passes less light in all: relative to that)
        return np.where(f < 2 * nu, re + 1j * im, 0), float(pup.otf[lam][0][540, 540])
    S = source_points(p["sigma"])
    hi, lo = p["t_hi"], p["t_lo"] * np.exp(1j * p["phase_step"])
    T0 = np.mean(np.abs(pup(S[:, 0], S[:, 1], lam)) ** 2)
    out = np.empty(len(f), complex)
    ideal = (abs(hi) ** 2 - abs(lo) ** 2) / np.pi
    for i, fi in enumerate(f):
        n = min(400, int((1 + p["sigma"]) * nu / fi) + 1)
        k = np.arange(-n, n + 1)
        with np.errstate(all="ignore"):
            c = (hi - lo) * np.sinc(k / 2) / 2 + np.where(k == 0, lo, 0)
        E = c[:, None] * pup(k[:, None] * fi * ca / nu + S[None, :, 0], k[:, None] * fi * sa / nu + S[None, :, 1], lam)
        out[i] = np.sum(E[1:] * np.conj(E[:-1])) / len(S) / ideal
    return out, T0


def truth(p, P, grid) -> dict:
    gx, gy = grid
    W, H = p["width"], p["height"]
    cx, cy = G.center_in_image(p)
    f = FGRID
    rho = p["cycles"] / (2 * np.pi * np.maximum(f, 1e-6))
    cw = channel_weights(p)
    fs = np.r_[0.0025, 0.005, np.arange(0.01, 0.5001, 0.01)]             # computed here, interpolated onto f
    res = {}
    for inc in ((False, True) if p["sigma"] is not None else (False,)):
        out = np.zeros((8, len(f)))
        for di, d in enumerate(DIRS):
            for a in np.radians(d + SUBS):
                cur = {}
                for key, pup in P.items():
                    tr = []
                    for lam in p["wavelengths_um"]:
                        t, T0 = grating_transfer(p, pup, lam, fs, a, inc)
                        tr.append((np.interp(f, np.r_[0, fs], np.r_[T0, t.real]) +
                                   1j * np.interp(f, np.r_[0, fs], np.r_[0, t.imag]), T0))
                    cur[key] = tr
                c, s = np.cos(2 * np.pi * f * math.cos(a)), np.cos(2 * np.pi * f * math.sin(a))
                dem = [0.25 * (1 + c) * (1 + s), 0.5 + 0.25 * (c + s), 0.25 * (1 + c) * (1 + s)] if p["color_camera"] else [np.ones(len(f))]
                lw = LUMA if p["color_camera"] else np.ones(1)
                vals, vis = [], []
                for sg in (1, -1):
                    phi = a + sg * np.pi / 2
                    x, y = cx + rho * np.cos(phi), cy + rho * np.sin(phi)
                    wx, wy = tent(gx, x), tent(gy, y)
                    num, den = 0, 0
                    for (i, j), tr in cur.items():
                        w = wx[i] * wy[j]
                        for ch in range(len(cw)):
                            for li, (t, T0) in enumerate(tr):
                                num = num + w * lw[ch] * cw[ch, li] * dem[ch] * t
                                den = den + w * lw[ch] * cw[ch, li] * T0
                    vals.append(np.abs(num) / den)
                    vis.append((x >= 0) & (x <= W - 1) & (y >= 0) & (y <= H - 1))
                n = vis[0].astype(float) + vis[1]
                out[di] += np.where(n > 0, (vals[0] * vis[0] + vals[1] * vis[1]) / np.maximum(n, 1), 0.5 * (vals[0] + vals[1])) \
                    * np.abs(np.sinc(f * math.cos(a)) * np.sinc(f * math.sin(a))) / len(SUBS)
        out *= np.exp(-2 * np.pi ** 2 * p["diffusion_px"] ** 2 * f ** 2) \
            * (1 - p["halo"] + p["halo"] * np.exp(-2 * np.pi ** 2 * p["halo_sigma_px"] ** 2 * f ** 2))
        out[:, 0] = 1.0
        res[inc] = out
    m = res[False]
    mean = m.mean(0)
    r_in = p["center_disk"] * p["radius_px"]
    inc = res.get(True, m).mean(0)
    return {
        "center_xy": [cx, cy], "cycles": p["cycles"], "pattern": "binary", "radius_px": p["radius_px"],
        "f_lo": float(p["cycles"] / (2 * np.pi * p["radius_px"])),
        "f_hi": float(min(0.5, p["cycles"] / (2 * np.pi * r_in))) if r_in > 0 else 0.5,
        "freq": f.tolist(), "dirs_deg": DIRS.tolist(), "mtf_dir": np.round(m, 5).tolist(), "mtf_mean": np.round(mean, 5).tolist(),
        "mtf50": crossing(f, mean, 0.5), "mtf10": crossing(f, mean, 0.1), "mtf50_dir": [crossing(f, c, 0.5) for c in m],
        "mtf_incoherent": np.round(inc, 5).tolist(), "mtf50_incoherent": crossing(f, inc, 0.5), "mtf10_incoherent": crossing(f, inc, 0.1),
        "field_grid": [len(gx), len(gy)],
        "note": "contrast transfer of ideal chrome lines (the MTF, in incoherent light); excludes noise, clipping, uneven "
                "and stray light, JPEG and errors of the target",
    }


def save(path: Path, img, p) -> Path:
    if img.ndim == 3:
        q = p.get("jpeg_quality")
        path = path.with_suffix(".jpg" if q else ".png")
        cv2.imwrite(str(path), img[..., ::-1].astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q] if q else [])
        return path
    return G.save(path, img, p)


def make_one(name: str, out: Path, seed: int, tweak=None) -> dict:
    p = sample(np.random.default_rng([seed, 1]))
    if tweak:
        tweak(p)
    img, P, grid = render(p, np.random.default_rng([seed, 2]))
    t = truth(p, P, grid)
    path = save(out / name, img, p)
    (out / (name + ".json")).write_text(json.dumps({"image": path.name, "seed": seed, "params": p, "truth": t}))
    return {"image": path.name, "light": p["light"], "mtf50": t["mtf50"], "objective": p["objective"], "airy_px": round(p["airy_radius_px"], 2)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=Path("examples_lab"))
    ap.add_argument("--n", type=int, default=4)
    ap.add_argument("--seed", type=int, default=300000)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    for i in range(a.n):
        print(make_one(f"sl_{i:04d}", a.out, a.seed + i))


if __name__ == "__main__":
    main()
