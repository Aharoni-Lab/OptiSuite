"""
Synthetic sector-star images as taken through a microscope, with an exact, local ground-truth MTF.

generate_star.py draws the blur, the size of the star and the pixel scale independently, with one PSF for the
whole image. Here they come from a physical microscope instead, so that magnification, NA, camera and target
interact as they do at the bench:

  Objective   magnification and NA from a list of real ones (4x/0.10 to 100x/1.40 oil), plan-apochromat or
              achromat, field number 18-26.5 mm; a camera adapter 0.35-1.5x; a camera (pixel 2.4-6.5 µm).
              Pixel size at the sample = camera pixel / (objective x adapter); Airy radius = 0.61 λ / NA.
              So a 4x objective images a 500 µm star into a few hundred px at 1-2 µm/px, a 100x oil objective
              the center of a 50 µm star at 0.05 µm/px with a 4-10 px Airy disk.
  Field       the image of the field stop (field number / magnification) may be smaller than the sensor's
              diagonal: dark corners. The normalized field h (1 = edge of the objective's field) sets the
              aberrations at each point: coma ∝ h, astigmatism and field curvature ∝ h²; spherical (cover
              glass mismatch, ∝ NA⁴) and focus error everywhere; a slide tilt adds a defocus gradient; axial
              color defocuses the colors differently (white light); off-axis pupil vignetting (cat's eye)
              beyond a field height. The PSF therefore changes across the star.
  Target      chrome-on-glass or fluorescent star, outer radius 5-1000 µm, 18-144 spoke pairs, center disk,
              border ring, scale circles, bright or dark background, edges blurred by fabrication (an object
              property: not in the truth).
  Light       brightfield (bright, Köhler falloff, gradient) or fluorescence (tens to thousands of photons,
              autofluorescence floor); shadows of dust on the camera window; sCMOS / CMOS noise and offset.

Rendering: the target on a fine grid (OS x OS samples per camera pixel), convolved with the PSF of each point of
a g x g grid over the star (g = 1-5, by how much the field changes across it), binned to camera pixels, and
blended with bilinear weights: the local PSF is the blend of the grid PSFs.

Truth (exact for that blended PSF): the reader measures direction α at frequency f where the spokes are that
fine, at radius ρ = N / (2π f) on the two sides of the center where the spokes run across α (polar angle α ± 90°).
So the true MTF there is |Σ_i w_i(x) OTF_i(f, α)| × pixel box × edge ramp, with x those two points (the ones in
the frame), and the same ±9° sector averaging as generate_star.py. MTF50 and MTF10 are of the mean over the 8
directions, as before. Not in the truth: noise, clipping, the target's fabrication blur.

    python generate_scope.py --out examples_scope --n 4
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import cv2
import numpy as np

import generate_star as G

FGRID, DIRS, crossing = G.FGRID, G.DIRS, G.crossing

# (magnification, NA, immersion index)
OBJECTIVES = [(4, 0.10, 1.0), (4, 0.13, 1.0), (4, 0.20, 1.0), (10, 0.25, 1.0), (10, 0.30, 1.0), (10, 0.45, 1.0),
              (20, 0.40, 1.0), (20, 0.50, 1.0), (20, 0.75, 1.0), (40, 0.65, 1.0), (40, 0.75, 1.0), (40, 0.95, 1.0),
              (40, 1.30, 1.518), (60, 0.85, 1.0), (60, 1.20, 1.33), (60, 1.40, 1.518), (100, 0.90, 1.0),
              (100, 1.30, 1.518), (100, 1.40, 1.518)]
ADAPTERS = [0.35, 0.5, 0.5, 0.63, 0.7, 1.0, 1.0, 1.0, 1.0, 1.2, 1.5]
# (pixel µm, width, height, bits, read noise e-, full well e-)
CAMERAS = [(2.4, 1920, 1200, 12, 2.0, 10000), (3.45, 2048, 1536, 12, 2.3, 10500), (3.45, 1440, 1080, 8, 2.5, 10500),
           (5.86, 1920, 1200, 12, 6.0, 32000), (6.5, 2048, 2048, 16, 1.4, 30000), (6.5, 1024, 1024, 16, 1.6, 30000),
           (4.8, 1280, 1024, 8, 7.0, 13000), (2.74, 2048, 1536, 12, 2.0, 9000)]
STAR_RADII_UM = [5, 10, 15, 25, 40, 50, 75, 100, 150, 250, 400, 500, 1000]
CYCLES = [18, 24, 32, 36, 36, 40, 48, 64, 72, 72, 90, 144]
SPECTRA = {"white LED": ([0.45, 0.50, 0.55, 0.60, 0.65], [0.55, 0.75, 1.0, 0.85, 0.5]),
           "green filter": ([0.53, 0.55, 0.57], [0.6, 1.0, 0.6]),
           "red filter": ([0.61, 0.63, 0.65], [0.6, 1.0, 0.6]),
           "blue LED": ([0.45, 0.47, 0.49], [0.6, 1.0, 0.6]),
           "GFP emission": ([0.50, 0.51, 0.525, 0.54, 0.56], [0.5, 1.0, 0.9, 0.6, 0.3]),
           "mCherry emission": ([0.59, 0.61, 0.63, 0.65], [0.6, 1.0, 0.8, 0.4])}


# --------------------------------------------------------------------------------------------------
# parameters
# --------------------------------------------------------------------------------------------------

def lit(cx, cy, R, W, H, stop) -> bool:
    """Is the star in the light: its center well inside the field stop's image, and at least 80 % of what the frame
    shows of it (of a star smaller than the field)?"""
    ax, ay, s = stop
    if math.hypot(cx - ax, cy - ay) > 0.9 * s:
        return False
    if R > 0.9 * s:
        return True
    X, Y = np.meshgrid(cx + np.linspace(-R, R, 81), cy + np.linspace(-R, R, 81))
    seen = (np.hypot(X - cx, Y - cy) <= R) & (X >= 0) & (X < W) & (Y >= 0) & (Y < H)
    return bool((np.hypot(X - ax, Y - ay) < 0.98 * s)[seen].mean() >= 0.8)


def sample(rng: np.random.Generator) -> dict:
    M, NA, n_imm = OBJECTIVES[rng.integers(len(OBJECTIVES))]
    plan_apo = bool(rng.random() < 0.55)
    adapter = float(rng.choice(ADAPTERS))
    cam_px, W, H, bits, read_e, well_e = CAMERAS[rng.integers(len(CAMERAS))]
    px_um = cam_px / (M * adapter)
    fluor = bool(rng.random() < 0.3)
    spec = str(rng.choice(["GFP emission", "mCherry emission"] if fluor else
                          ["white LED", "white LED", "white LED", "green filter", "red filter", "blue LED"]))
    lams, wts = SPECTRA[spec]
    lam_c = float(np.average(lams, weights=wts))
    airy_px = 0.61 * lam_c / NA / px_um
    FN = float(rng.choice([18.0, 20.0, 22.0, 22.0, 25.0, 26.5]))
    field_px = FN / 2 * 1000 * adapter / cam_px                         # field-stop radius on the sensor, px

    # the star: a size that fits this field of view (40 px radius to ~2 frames), and whose outer spokes the
    # optics resolve well (outer frequency at most 0.3 x the incoherent cutoff 2 NA / λ, and 0.2 cycles/px):
    # nobody calibrates with a star that is a gray disk. Fewer spokes if no size works.
    sinus = bool(rng.random() < 0.05)
    fc = 2 * NA / lam_c * px_um
    f_lo_max = min(0.2, 0.3 * fc)
    first = int(rng.choice([72, 144])) if sinus else int(rng.choice(CYCLES))
    radii = []
    for N in [first] + sorted({c for c in CYCLES if c < first}, reverse=True):
        radii = [r for r in STAR_RADII_UM if max(40, N / (2 * np.pi * f_lo_max)) <= r / px_um <= 2.2 * min(W, H)]
        if radii:
            break
    if not radii:
        N = 18
        radii = [max(STAR_RADII_UM, key=lambda r: r if r / px_um <= 2.2 * min(W, H) else 0)]
    R_um = float(rng.choice(radii))
    R = R_um / px_um
    fits = R < 0.48 * min(W, H)
    if fits and rng.random() < 0.85:
        cx = float(rng.uniform(R + 2, W - R - 2))
        cy = float(rng.uniform(R + 2, H - R - 2))
    else:                                                                 # cut by the frame (or larger than it)
        cx = float(rng.uniform(0.25, 0.75) * W)
        cy = float(rng.uniform(0.25, 0.75) * H)

    # aberrations (waves at λ = 0.55 µm; field terms at the edge of the objective's field, h = 1)
    k_na = (NA / 0.95) ** 4 if n_imm == 1.0 else 0.25                   # cover-glass sensitivity (dry, high NA)
    ab = {
        "W020_defocus": float(rng.normal(0, 0.35)) if rng.random() < 0.7 else 0.0,
        "W040_spherical": float(rng.uniform(-2.0, 2.0) * k_na) if rng.random() < 0.6 else 0.0,
        "W131_coma": float(rng.uniform(0, 0.35 if plan_apo else 0.8)) if rng.random() < 0.6 else 0.0,
        "W222_astigmatism": float(rng.uniform(0, 0.3 if plan_apo else 1.0)) if rng.random() < 0.6 else 0.0,
        "W220_field_curvature": float(rng.uniform(-0.3, 0.3) if plan_apo else rng.uniform(-2.5, 2.5)),
        "axial_color": float(rng.uniform(0, 0.15) if plan_apo else rng.uniform(0.3, 1.2)),   # waves / 0.1 µm
        "tilt": [float(v) for v in (rng.normal(0, 0.6, 2) if rng.random() < 0.3 else (0.0, 0.0))],  # waves / h
        "vignette_from": float(rng.uniform(0.4, 0.9)) if rng.random() < 0.5 else None,     # cat's eye beyond
        "vignette_strength": float(rng.uniform(0.2, 0.7)),
    }
    axis = [float((W - 1) / 2 + rng.normal(0, 0.03) * W), float((H - 1) / 2 + rng.normal(0, 0.03) * H)]

    # nobody images a star outside the lit field: where the draw put it there, move it (with a generator of its
    # own, so that the other parameters, and all other images, stay as they were)
    stop = (axis[0], axis[1], field_px)
    if not lit(cx, cy, R, W, H, stop):
        r2 = np.random.default_rng([int(cx * 1000) % 2 ** 31, int(cy * 1000) % 2 ** 31])
        m = R + 2 if fits else 0.25 * min(W, H)
        tries = [(float(r2.uniform(m, W - m)), float(r2.uniform(m, H - m))) for _ in range(400)]
        near = min(tries, key=lambda c: math.hypot(c[0] - axis[0], c[1] - axis[1]))
        cx, cy = next((c for c in tries if lit(*c, R, W, H, stop)), near)

    # light and camera
    if fluor:
        photons = float(np.exp(rng.uniform(np.log(40), np.log(4000))))   # electrons at the brightest spoke
        floor_e = float(photons * rng.uniform(0.02, 0.4) + rng.uniform(0, 50))
    else:
        photons = float(well_e * (rng.uniform(1.0, 1.25) if rng.random() < 0.08 else rng.uniform(0.25, 0.9)))
        floor_e = float(photons * rng.uniform(0.0, 0.05))
    fs = 2 ** bits - 1
    gain = float(well_e / fs * (rng.uniform(0.3, 1.0) if fluor else 1.0))  # e- per DN
    background = 1.0 if (not fluor and rng.random() < 0.6) else (0.0 if fluor else float(rng.choice([0.0, 1.0])))
    return {
        "kind": "scope",
        "width": int(W), "height": int(H), "bits": int(bits), "full_scale": fs,
        "objective": {"magnification": M, "NA": NA, "immersion_n": n_imm, "plan_apo": plan_apo, "field_number_mm": FN},
        "adapter": adapter, "camera_pixel_um": cam_px, "pixel_size_um": px_um, "airy_radius_px": airy_px,
        "spectrum": spec, "wavelengths_um": lams, "spectrum_weights": wts, "fluorescence": fluor,
        "field_stop_radius_px": field_px, "optical_axis_px": axis,
        "aberrations": ab,
        "star_radius_um": R_um, "cycles": N, "pattern": "sinusoidal" if sinus else "binary",
        "radius_px": R, "center_px": [cx, cy], "cut": bool(not fits or (cx - R < 0 or cy - R < 0 or cx + R > W or cy + R > H)),
        "rotation_deg": float(rng.uniform(0, 360)), "mirrored": bool(rng.random() < 0.5),
        "tilt_aspect": 1.0, "tilt_axis_deg": 0.0,
        "distortion_k1": float(rng.uniform(-0.008, 0.008)) if rng.random() < 0.3 else 0.0,
        "background": background,
        "center_disk": float(rng.uniform(0.03, 0.12)) if rng.random() < 0.5 else 0.0,
        "center_disk_value": float(rng.choice([0.0, 1.0])),
        "border_ring": float(rng.uniform(0.01, 0.05)) if rng.random() < 0.3 else 0.0,
        "scale_rings": [0.25, 0.5, 0.75] if rng.random() < 0.3 else [],
        "scale_ring_width": float(rng.uniform(0.003, 0.008)),
        "fab_blur_um": float(rng.uniform(0.015, 0.05)) if rng.random() < 0.25 else 0.0,
        "dust": int(rng.poisson(5)) if rng.random() < 0.35 else 0,
        "window_dust": int(rng.poisson(3)) if rng.random() < 0.35 else 0,
        "photons": photons, "floor_e": floor_e, "gain_e_per_dn": gain, "offset_dn": float(rng.choice([0, 0, 16, 100]) * fs / 4095),
        "read_noise_e": read_e,
        "illum_falloff": float(rng.uniform(0.0, 0.5)),
        "illum_center": [float(rng.normal(0, 0.15)), float(rng.normal(0, 0.15))],
        "gradient": [float(rng.uniform(-0.15, 0.15)), float(rng.uniform(-0.15, 0.15))],
        "hot_pixels": int(rng.poisson(40)) if rng.random() < 0.3 else 0,
        "row_noise_e": float(rng.uniform(0, 1.5)) if bits == 16 else 0.0,
        "jpeg_quality": int(rng.integers(75, 96)) if bits == 8 and rng.random() < 0.2 else None,
    }


# --------------------------------------------------------------------------------------------------
# optics
# --------------------------------------------------------------------------------------------------

def field_of(p, x, y):
    """Normalized field vector (1 = edge of the objective's field) at camera px x, y."""
    ax, ay = p["optical_axis_px"]
    s = p["field_stop_radius_px"]
    return (np.asarray(x, float) - ax) / s, (np.asarray(y, float) - ay) / s


def pupil_psf(p: dict, h: tuple, OS: int) -> np.ndarray:
    """Polychromatic incoherent PSF at field h on the fine grid (OS samples per camera pixel)."""
    ab = p["aberrations"]
    hx, hy = float(h[0]), float(h[1])
    hh = math.hypot(hx, hy)
    if hh > 1.05:                                                        # beyond the field stop: dark anyway
        hx, hy, hh = hx * 1.05 / hh, hy * 1.05 / hh, 1.05
    ra = p["airy_radius_px"] * OS
    lam_c = float(np.average(p["wavelengths_um"], weights=p["spectrum_weights"]))
    lmin = min(p["wavelengths_um"])
    q = max(1, int(math.ceil(2.44 / (ra * lmin / lam_c)))) | 1
    # room for the PSF: geometric blur radius ~ 4 W_pv / NA-ish; in Airy radii ~ 2.5 * W_pv(waves) + 3
    wpv = (abs(ab["W020_defocus"]) + abs(ab["W040_spherical"]) + ab["W131_coma"] * hh
           + ab["W222_astigmatism"] * hh * hh + abs(ab["W220_field_curvature"]) * hh * hh
           + 1.5 * ab["axial_color"] + math.hypot(*ab["tilt"]) * hh)
    need = (2.6 * wpv + 4) * ra * 2 * q                                   # samples across the PSF, pre-binning
    Nf = 256
    while Nf < 2.2 * need:
        Nf *= 2
    Nf = min(Nf, 4096)
    j = np.arange(Nf) - Nf // 2
    out = 0
    for lam, wt in zip(p["wavelengths_um"], p["spectrum_weights"]):
        D = 1.22 * Nf / (ra * q * lam / lam_c)
        Xp, Yp = np.meshgrid(j / (D / 2), j / (D / 2))
        r2 = Xp * Xp + Yp * Yp
        mask = r2 <= 1.0
        vf = ab["vignette_from"]
        if vf is not None and hh > vf:                                   # cat's eye: a second stop moving out
            shift = min(1.2, ab["vignette_strength"] * (hh - vf) / max(1e-6, 1 - vf) * 1.2)
            ux, uy = hx / hh, hy / hh
            mask &= (Xp - shift * ux) ** 2 + (Yp - shift * uy) ** 2 <= 1.0
        rh = Xp * hx + Yp * hy
        w020 = (ab["W020_defocus"] + ab["W220_field_curvature"] * hh * hh + ab["tilt"][0] * hx + ab["tilt"][1] * hy
                + ab["axial_color"] * (lam - 0.55) / 0.1)
        Wv = w020 * r2 + ab["W040_spherical"] * r2 * r2 + ab["W131_coma"] * rh * r2 + ab["W222_astigmatism"] * rh * rh
        E = np.where(mask, np.exp(2j * np.pi * Wv * 0.55 / lam), 0)
        psf = np.fft.fftshift(np.abs(np.fft.fft2(np.fft.ifftshift(E))) ** 2)
        out = out + wt * psf / psf.sum()
    cc = (Nf // 2 - q // 2) // q - 1
    n = 2 * cc + 1
    c0 = Nf // 2 - q // 2 - cc * q
    out = out[c0:c0 + n * q, c0:c0 + n * q].reshape(n, q, n, q).sum((1, 3))
    out /= out.sum()
    for hk in range(3, cc):
        if out[cc - hk:cc + hk + 1, cc - hk:cc + hk + 1].sum() >= 0.9995:
            break
    k = out[cc - hk:cc + hk + 1, cc - hk:cc + hk + 1]
    return k / k.sum()


def kernel_otf(k: np.ndarray, f: np.ndarray, a: float, scale: float) -> np.ndarray:
    """Complex DTFT of kernel k at wave vector (f cos a, f sin a) / scale, about the kernel's center sample."""
    hk = k.shape[0] // 2
    jj = np.arange(-hk, hk + 1)
    X, Y = np.meshgrid(jj, jj)
    t = (X * math.cos(a) + Y * math.sin(a)).ravel()
    b = 0.1
    idx = np.round((t - t.min()) / b).astype(int)
    proj = np.bincount(idx, weights=k.ravel())
    tb = t.min() + np.arange(len(proj)) * b
    nz = proj != 0
    with np.errstate(all="ignore"):
        return np.exp(-2j * np.pi * np.outer(f / scale, tb[nz])) @ proj[nz]


# --------------------------------------------------------------------------------------------------
# rendering
# --------------------------------------------------------------------------------------------------

def _grid(p, box):
    """Field-point grid over box (x0, x1, y0, y1, camera px): node coordinates in x and y."""
    x0, x1, y0, y1 = box
    hx, hy = field_of(p, np.array([x0, x1, x0, x1]), np.array([y0, y0, y1, y1]))
    ab = p["aberrations"]
    varies = (ab["W131_coma"] + ab["W222_astigmatism"] + abs(ab["W220_field_curvature"]) + math.hypot(*ab["tilt"])
              + (ab["vignette_strength"] if ab["vignette_from"] is not None else 0)) > 0.02
    ext = max(np.ptp(hx), np.ptp(hy))
    hmax = float(np.max(np.hypot(hx, hy)))
    g = 1 if not varies else int(np.clip(math.ceil(ext * max(1.0, hmax) / 0.22) + 1, 2, 5))
    if g == 1:
        return np.array([(x0 + x1) / 2]), np.array([(y0 + y1) / 2])
    return np.linspace(x0, x1, g), np.linspace(y0, y1, g)


def tent(nodes, x):
    """Bilinear (tent) weights of positions x on nodes: (len(nodes), len(x)); constant beyond the ends."""
    x = np.clip(np.asarray(x, float), nodes[0], nodes[-1])
    w = np.zeros((len(nodes), x.size))
    if len(nodes) == 1:
        w[0] = 1
        return w
    i = np.clip(np.searchsorted(nodes, x, side="right") - 1, 0, len(nodes) - 2)
    t = (x - nodes[i]) / (nodes[i + 1] - nodes[i])
    w[i, np.arange(x.size)] = 1 - t
    w[i + 1, np.arange(x.size)] += t
    return w


def render(p: dict, rng: np.random.Generator):
    W, H = p["width"], p["height"]
    R = p["radius_px"]
    big = R * (1 + p["border_ring"]) * 1.02 + 4
    OS = 4 if p["airy_radius_px"] < 2.5 else 3 if p["airy_radius_px"] < 5 else 2
    cxd, cyd = G.center_in_image(p)
    while OS > 2 and (min(2 * big, W + 60) * min(2 * big, H + 60) * OS * OS) > 2.4e7:
        OS -= 1
    # the canvas: the star and its surroundings, within the frame
    padc = 40
    x0 = max(-padc, int(math.floor(cxd - big)) - padc)
    x1 = min(W + padc, int(math.ceil(cxd + big)) + padc)
    y0 = max(-padc, int(math.floor(cyd - big)) - padc)
    y1 = min(H + padc, int(math.ceil(cyd + big)) + padc)
    xs = x0 + (np.arange((x1 - x0) * OS) + 0.5) / OS - 0.5
    ys = y0 + (np.arange((y1 - y0) * OS) + 0.5) / OS - 0.5
    fine = np.empty((len(ys), len(xs)), np.float32)
    step = max(1, int(4e6 // len(xs)))
    for a in range(0, len(ys), step):
        Xg, Yg = np.meshgrid(xs, ys[a:a + step])
        fine[a:a + step] = G.pattern(p, Xg, Yg, OS)
    for _ in range(p["dust"]):                                              # specks on the target
        u, w = rng.uniform(0, x1 - x0) * OS, rng.uniform(0, y1 - y0) * OS
        s = rng.uniform(0.8, 6.0) * OS
        o = rng.uniform(0.3, 0.95)
        hw = int(3 * s) + 1
        ya, yb = max(0, int(w) - hw), min(fine.shape[0], int(w) + hw + 1)
        xa, xb = max(0, int(u) - hw), min(fine.shape[1], int(u) + hw + 1)
        if ya < yb and xa < xb:
            gy, gx = np.mgrid[ya:yb, xa:xb]
            fine[ya:yb, xa:xb] *= (1 - o * np.exp(-((gx - u) ** 2 + (gy - w) ** 2) / (2 * s * s))).astype(np.float32)
    if p["fab_blur_um"] > 0:                                                # the target's own edge blur
        s = p["fab_blur_um"] / p["pixel_size_um"] * OS
        fine = cv2.GaussianBlur(fine, (0, 0), s, borderType=cv2.BORDER_REPLICATE)
    # field-dependent PSF: grid of field points over the visible part, blended
    box = (max(0.0, cxd - big), min(W - 1.0, cxd + big), max(0.0, cyd - big), min(H - 1.0, cyd + big))
    gx, gy = _grid(p, box)
    kernels = {}
    hh_, ww_ = y1 - y0, x1 - x0
    cam = np.zeros((hh_, ww_))
    ucx = np.arange(x0, x1, dtype=float)
    ucy = np.arange(y0, y1, dtype=float)
    wx, wy = tent(gx, ucx), tent(gy, ucy)
    for i, nx in enumerate(gx):
        for j, ny in enumerate(gy):
            hfx, hfy = field_of(p, nx, ny)
            k = pupil_psf(p, (float(hfx), float(hfy)), OS)
            kernels[(i, j)] = k
            cols = np.nonzero(wx[i] > 0)[0]
            rows = np.nonzero(wy[j] > 0)[0]
            if not len(cols) or not len(rows):
                continue
            pk = int(math.ceil(k.shape[0] / 2 / OS)) + 2
            c0, c1 = max(0, cols[0] - pk), min(ww_, cols[-1] + 1 + pk)
            r0, r1 = max(0, rows[0] - pk), min(hh_, rows[-1] + 1 + pk)
            sub = fine[r0 * OS:r1 * OS, c0 * OS:c1 * OS]
            conv = cv2.filter2D(sub, -1, k[::-1, ::-1].astype(np.float32), borderType=cv2.BORDER_REPLICATE)
            binned = conv.reshape(r1 - r0, OS, c1 - c0, OS).mean((1, 3))
            a0, a1 = cols[0], cols[-1] + 1
            b0, b1 = rows[0], rows[-1] + 1
            cam[b0:b1, a0:a1] += (wy[j, b0:b1, None] * wx[i, None, a0:a1]) * binned[b0 - r0:b1 - r0, a0 - c0:a1 - c0]
    del fine
    img = np.full((H, W), p["background"], float)
    ya, yb, xa, xb = max(0, y0), min(H, y1), max(0, x0), min(W, x1)
    img[ya:yb, xa:xb] = cam[ya - y0:yb - y0, xa - x0:xb - x0]
    # light: illumination falloff about a decentered point, gradient, field stop, window dust
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    rn = math.hypot(W, H) / 2
    ic = np.array([(W - 1) / 2, (H - 1) / 2]) + np.array(p["illum_center"]) * rn
    rr2 = ((xx - ic[0]) ** 2 + (yy - ic[1]) ** 2) / rn ** 2
    Gl = (1 - p["illum_falloff"] * rr2) * (1 + p["gradient"][0] * (xx - W / 2) / rn + p["gradient"][1] * (yy - H / 2) / rn)
    hx, hy = field_of(p, xx, yy)
    hr = np.hypot(hx, hy)
    Gl *= np.clip((1.04 - hr) / 0.08, 0, 1) if hr.max() > 0.96 else 1.0      # soft field stop
    for _ in range(p["window_dust"]):                                      # out-of-focus shadows on the sensor
        u, w = rng.uniform(0, W), rng.uniform(0, H)
        s = rng.uniform(8, 60)
        o = rng.uniform(0.03, 0.15)
        d = np.hypot(xx - u, yy - w)
        Gl *= 1 - o * np.clip((s - d) / 3 + 0.5, 0, 1) * (0.6 + 0.4 * np.clip(d / s, 0, 1))   # a soft donut
    Gl = np.clip(Gl, 0, None)
    S_e = p["floor_e"] * Gl + p["photons"] * Gl * img                        # electrons
    S_e = rng.poisson(np.clip(S_e, 0, None)).astype(float)
    S_e += rng.normal(0, p["read_noise_e"], S_e.shape)
    if p["row_noise_e"]:
        S_e += rng.normal(0, p["row_noise_e"], (H, 1))
    S = S_e / p["gain_e_per_dn"] + p["offset_dn"]
    fs = p["full_scale"]
    for _ in range(p["hot_pixels"]):
        S[rng.integers(H), rng.integers(W)] = fs * rng.uniform(0.3, 1.0)
    out = np.clip(np.rint(S), 0, fs)
    return out, (gx, gy, kernels), OS


# --------------------------------------------------------------------------------------------------
# truth
# --------------------------------------------------------------------------------------------------

def truth(p: dict, grid, OS: int) -> dict:
    gx, gy, kernels = grid
    W, H = p["width"], p["height"]
    cx, cy = G.center_in_image(p)
    N = p["cycles"]
    f = FGRID
    fpos = np.maximum(f, 1e-6)
    rho = N / (2 * np.pi * fpos)
    keys = list(kernels)
    out = np.zeros((len(DIRS), len(f)))
    for di, d in enumerate(DIRS):
        acc = 0
        subs = d + np.array([-9.0, -4.5, 0.0, 4.5, 9.0])
        for a in np.radians(subs):
            otf = {kk: kernel_otf(kernels[kk], f, a, OS) for kk in keys}
            vals, vis = [], []
            for sgn in (1, -1):
                phi = a + sgn * np.pi / 2
                px, py = cx + rho * np.cos(phi), cy + rho * np.sin(phi)
                wxx, wyy = tent(gx, px), tent(gy, py)
                tot = 0
                for (i, j) in keys:
                    tot = tot + wxx[i] * wyy[j] * otf[(i, j)]
                vals.append(np.abs(tot))
                vis.append((px >= 0) & (px <= W - 1) & (py >= 0) & (py <= H - 1))
            v0, v1 = vals
            m0, m1 = vis
            n = m0.astype(float) + m1
            m = np.where(n > 0, (v0 * m0 + v1 * m1) / np.maximum(n, 1), 0.5 * (v0 + v1))
            m = m * G.box_response(f * math.cos(a), OS) * G.box_response(f * math.sin(a), OS)
            if p["pattern"] == "binary":
                m = m * np.abs(np.sinc(f / OS))
            acc = acc + m
        out[di] = acc / len(subs)
    out[:, 0] = 1.0
    mean = out.mean(0)
    # how much the PSF changes over the star: isotropic MTF50 at each grid point
    m50 = []
    for kk in keys:
        ms = np.mean([np.abs(kernel_otf(kernels[kk], f, a, OS)) for a in np.radians(DIRS)], 0)
        ms = ms * G.box_response(f / math.sqrt(2), OS) ** 2
        c = crossing(f, ms, 0.5)
        m50.append(c if c is not None else 0.5)
    sv = np.linalg.svd(G.star_matrix(p), compute_uv=False)
    r_out = float(np.sqrt(sv[0] * sv[1]))
    r_in = p["center_disk"] * r_out
    return {
        "center_xy": [cx, cy],
        "cycles": N,
        "pattern": p["pattern"],
        "radius_px": r_out,
        "f_lo": float(N / (2 * np.pi * r_out)),
        "f_hi": float(min(0.5, N / (2 * np.pi * r_in))) if r_in > 0 else 0.5,
        "freq": f.tolist(),
        "dirs_deg": DIRS.tolist(),
        "mtf_dir": np.round(out, 5).tolist(),
        "mtf_mean": np.round(mean, 5).tolist(),
        "mtf50": crossing(f, mean, 0.5),
        "mtf10": crossing(f, mean, 0.1),
        "mtf50_dir": [crossing(f, mi, 0.5) for mi in out],
        "fine_os": OS,
        "field_grid": [len(gx), len(gy)],
        "mtf50_field_range": [float(min(m50)), float(max(m50))],
        "noise_free_note": "truth: the local blended PSF where each frequency is measured; excludes noise, "
                           "clipping, JPEG and the target's fabrication blur",
    }


def save(path: Path, img: np.ndarray, p: dict) -> Path:
    return G.save(path, img, p)


def make_one(name: str, out: Path, seed: int) -> dict:
    rng = np.random.default_rng(seed)
    p = sample(rng)
    img, grid, OS = render(p, rng)
    t = truth(p, grid, OS)
    path = save(out / name, img, p)
    (out / (name + ".json")).write_text(json.dumps({"image": path.name, "seed": seed, "params": p, "truth": t}))
    return {"image": path.name, "mtf50": t["mtf50"], "mtf10": t["mtf10"], "objective": p["objective"],
            "px_um": round(p["pixel_size_um"], 4), "airy_px": round(p["airy_radius_px"], 2), "grid": t["field_grid"]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=Path("examples_scope"))
    ap.add_argument("--n", type=int, default=4)
    ap.add_argument("--seed", type=int, default=200000)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    for i in range(a.n):
        print(make_one(f"sc_{i:04d}", a.out, a.seed + i))


if __name__ == "__main__":
    main()
