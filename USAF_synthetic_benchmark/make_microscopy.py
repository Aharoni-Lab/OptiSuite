"""
Synthetic microscopy images of a USAF 1951 slide, with the optical aberrations of a real objective and their
exact ground truth: the second 500-image set of this benchmark (`make_realistic.py` makes the first, with a
Gaussian blur that is the same everywhere).

What is different from make_realistic.py is the optics. The point spread function is computed from the pupil
(Fourier optics), with the five Seidel wavefront terms, and it changes across the field as they do:

    W(ρ; h) = W020 ρ² + W040 ρ⁴ + W131 (h·ρ) ρ² + W222 (h·ρ)² + W220 |h|² ρ²
              defocus  spherical   coma            astigmatism  field curvature

ρ is the pupil coordinate (unit circle), h the field point (frame centre 0, frame corner |h| = 1), W in waves at
550 nm. The diffraction scale is set by the Airy radius at the field centre (0.8-8 camera px). Light is white
(450-650 nm, three wavelengths; 60 %) or one colour (a filter or LED). Lens distortion (W311) is the same radial
term as in the first set.

Vignetting comes in two kinds:
  * natural (cos⁴ law): the light falls off as (1 + (|h| tan θ)²)⁻²;
  * mechanical: a second stop clips the pupil off-axis, so towards the corners the pupil becomes a cat's eye.
    That darkens the corners (by the clipped area) and makes the PSF there narrower in one direction and wider
    in the other, as in a real objective.

The PSF is computed on a 9 x 7 grid of field points and interpolated bilinearly between them, both when the
image is blurred (space-variant convolution) and when the truth is computed. Everything else (slide, camera,
framing, noise, dust, bit depth, JPEG) is as in make_realistic.py.

Truth: as in the first set, but the line spread of each bar set is the projection of the interpolated 2D PSF at
that bar set onto its bar normal (coma makes it lopsided, so the bars are sampled at the PSF's centroid).

Usage:
    python make_microscopy.py --n 500 --out images_micro
"""
from __future__ import annotations

import argparse
import json
import math
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from scipy.special import erf

import make_realistic as R

OS = R.OS
LAM0 = 0.55
NX, NY = 9, 7               # field points the PSF is computed at


# --------------------------------------------------------------------------------------------------
# parameters
# --------------------------------------------------------------------------------------------------

def sample_params(rng: np.random.Generator) -> dict:
    p = R.sample_params(rng)
    for k in ("psf_sigma_major_px", "psf_sigma_minor_px", "psf_angle_deg", "defocus_radius_px", "vignetting"):
        p.pop(k)
    p["polarity"] = "bright-bars" if rng.random() < 0.5 else "dark-bars"
    ra = float(np.exp(rng.uniform(np.log(0.8), np.log(8.0))))
    cap = 22.0 / (6.6 * ra)            # waves of defocus that spread a point over ~22 px radius

    def maybe(prob, lo, hi):
        return float(rng.uniform(lo, hi)) if rng.random() < prob else 0.0

    vig = rng.random() < 0.7
    rc = float(1 + rng.uniform(0.05, 0.5))
    p["optics"] = {
        "airy_radius_px": ra,
        "wavelengths_um": [0.47, 0.55, 0.63] if rng.random() < 0.6 else [float(rng.choice([0.46, 0.52, 0.59, 0.67]))],
        "W020_defocus": maybe(0.6, -0.5, 0.5) * min(1.0, cap),
        "W040_spherical": maybe(0.7, -1.5, 1.5) * min(1.0, cap),
        "W131_coma": maybe(0.5, 0.0, 1.0) * min(1.0, cap),
        "W222_astigmatism": maybe(0.6, 0.0, 1.2) * min(1.0, cap),
        "W220_field_curvature": maybe(0.85, -1.0, 1.0) * min(2.5, cap),
        "stop_radius": rc if vig else None,                      # mechanical vignetting: second stop ...
        "stop_shift": float(rc - 1 + rng.uniform(0.15, 0.8)) if vig else None,   # ... offset s·h in the pupil
        "cos4_tan": float(rng.uniform(0.0, 0.35)),              # natural vignetting, tan of the corner angle
    }
    return p


# --------------------------------------------------------------------------------------------------
# PSF from the pupil
# --------------------------------------------------------------------------------------------------

def _lens_area(d, r1=1.0, r2=1.0):
    """Area of the overlap of circles of radius r1, r2 whose centres are d apart."""
    d = np.asarray(d, float)
    out = np.where(d >= r1 + r2, 0.0, math.pi * min(r1, r2) ** 2)
    m = (d > abs(r1 - r2)) & (d < r1 + r2)
    if np.any(m):
        dm = d[m]
        a1 = np.arccos(np.clip((dm ** 2 + r1 ** 2 - r2 ** 2) / (2 * dm * r1), -1, 1))
        a2 = np.arccos(np.clip((dm ** 2 + r2 ** 2 - r1 ** 2) / (2 * dm * r2), -1, 1))
        out[m] = r1 ** 2 * (a1 - np.sin(2 * a1) / 2) + r2 ** 2 * (a2 - np.sin(2 * a2) / 2)
    return out


class Optics:
    """The space-variant PSF and illumination of one image."""

    def __init__(self, p: dict):
        self.p, self.o = p, p["optics"]
        self.W, self.H = p["width"], p["height"]
        self.c = np.array([(self.W - 1) / 2, (self.H - 1) / 2])
        self.rn = math.hypot(self.W, self.H) / 2
        lam = self.o["wavelengths_um"]
        q = 2.44 / (self.o["airy_radius_px"] * min(lam) / LAM0 * OS)
        self.q = max(1, int(math.ceil(q)) | 1)               # fine samples per sub-pixel (odd)
        self.Xn = np.linspace(0, self.W - 1, NX)
        self.Yn = np.linspace(0, self.H - 1, NY)
        self.K = [[self._psf(np.array([x, y])) for x in self.Xn] for y in self.Yn]
        self.hk = max(k.shape[0] for row in self.K for k in row) // 2
        self.K = [[self._pad(k, self.hk) for k in row] for row in self.K]
        self.reach = self.hk / OS                            # camera px a point spreads over

    def field(self, xy):
        return (np.asarray(xy, float) - self.c) / self.rn

    def _psf(self, xy) -> np.ndarray:
        o, q = self.o, self.q
        h = self.field(xy)
        Nf = 256 * q
        j = np.arange(Nf) - Nf // 2
        out = np.zeros((256, 256))
        for lam in o["wavelengths_um"]:
            D = 1.22 * Nf / (o["airy_radius_px"] * lam / LAM0 * OS * q)     # pupil diameter, fine samples
            X, Y = np.meshgrid(j / (D / 2), j / (D / 2))
            r2 = X * X + Y * Y
            mask = r2 <= 1.0
            if o["stop_radius"]:
                mask &= (X - o["stop_shift"] * h[0]) ** 2 + (Y - o["stop_shift"] * h[1]) ** 2 <= o["stop_radius"] ** 2
            rh = X * h[0] + Y * h[1]
            Wv = (o["W020_defocus"] * r2 + o["W040_spherical"] * r2 * r2 + o["W131_coma"] * rh * r2
                  + o["W222_astigmatism"] * rh * rh + o["W220_field_curvature"] * (h @ h) * r2)
            E = np.where(mask, np.exp(2j * np.pi * Wv * LAM0 / lam), 0)
            psf = np.abs(np.fft.fft2(E)) ** 2
            cf = 128 * q + (q - 1) // 2                     # put the chief ray at a sub-pixel centre
            psf = np.roll(psf, (cf, cf), axis=(0, 1))
            psf = psf.reshape(256, q, 256, q).sum((1, 3))
            out += psf / psf.sum()
        out /= out.sum()
        # crop to 99.7 % of the energy
        for hk in range(3, 128):
            if out[128 - hk:129 + hk, 128 - hk:129 + hk].sum() >= 0.997:
                break
        k = out[128 - hk:129 + hk, 128 - hk:129 + hk]
        return k / k.sum()

    @staticmethod
    def _pad(k, hk):
        a = hk - k.shape[0] // 2
        return np.pad(k, a) if a > 0 else k

    def weights(self, x, y):
        """Bilinear weights of the field points at camera point(s) x, y (clamped to the frame)."""
        dx, dy = self.Xn[1] - self.Xn[0], self.Yn[1] - self.Yn[0]
        x = np.clip(x, self.Xn[0], self.Xn[-1])
        y = np.clip(y, self.Yn[0], self.Yn[-1])
        wx = np.maximum(0, 1 - np.abs(np.subtract.outer(self.Xn, x)) / dx)   # (NX, ...)
        wy = np.maximum(0, 1 - np.abs(np.subtract.outer(self.Yn, y)) / dy)
        return wx, wy

    def kernel_at(self, xy) -> np.ndarray:
        wx, wy = self.weights(xy[0], xy[1])
        k = sum(wy[b] * wx[a] * self.K[b][a] for b in range(NY) for a in range(NX) if wy[b] * wx[a] > 0)
        return k / k.sum()

    def illum(self, x, y):
        """Relative illumination (1 at the frame centre): cos⁴ falloff times the clipped pupil area."""
        hx, hy = (np.asarray(x, float) - self.c[0]) / self.rn, (np.asarray(y, float) - self.c[1]) / self.rn
        H = np.hypot(hx, hy)
        rel = (1 + (H * self.o["cos4_tan"]) ** 2) ** -2
        if self.o["stop_radius"]:
            rel = rel * _lens_area(self.o["stop_shift"] * H, 1.0, self.o["stop_radius"]) / math.pi
        return rel

    def gain(self, x, y):
        p = self.p
        rx, ry = (np.asarray(x, float) - self.c[0]) / self.rn, (np.asarray(y, float) - self.c[1]) / self.rn
        return p["signal"] * self.illum(x, y) * (1 + p["gradient"][0] * rx + p["gradient"][1] * ry)

    def blur(self, opt: np.ndarray, pad: int) -> np.ndarray:
        """Space-variant blur of the sub-pixel image `opt` (camera frame + `pad` px on each side)."""
        Hs, Ws = opt.shape
        xs = (np.arange(Ws) + 0.5) / OS - 0.5 - pad
        ys = (np.arange(Hs) + 0.5) / OS - 0.5 - pad
        wx, wy = self.weights(xs, ys)
        out = np.zeros_like(opt)
        m = 2 * self.hk + 2
        for a in range(NX):
            ca = np.nonzero(wx[a] > 0)[0]
            if not len(ca):
                continue
            x0, x1 = ca[0], ca[-1] + 1
            for b in range(NY):
                rb = np.nonzero(wy[b] > 0)[0]
                if not len(rb):
                    continue
                y0, y1 = rb[0], rb[-1] + 1
                X0, Y0 = max(0, x0 - m), max(0, y0 - m)
                crop = opt[Y0:min(Hs, y1 + m), X0:min(Ws, x1 + m)]
                k = self.K[b][a].astype(np.float32)
                f = cv2.filter2D(crop, -1, k[::-1, ::-1].copy(), borderType=cv2.BORDER_REFLECT)
                out[y0:y1, x0:x1] += f[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] * np.outer(wy[b][y0:y1], wx[a][x0:x1])
        return out


# --------------------------------------------------------------------------------------------------
# truth
# --------------------------------------------------------------------------------------------------

def contrast_fn(optics: Optics, at_centre=False, place="fit"):
    def bar_contrast(p, cam, rect, tag):
        w_um = (rect.x1 - rect.x0) / 5.0 if tag == "V" else (rect.y1 - rect.y0) / 5.0
        co = np.array([(rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2])
        n_o = np.array([1.0, 0.0]) if tag == "V" else np.array([0.0, 1.0])
        J = cam.jacobian(co)
        g = np.linalg.inv(J).T @ n_o
        gn = float(np.linalg.norm(g))
        gh = g / gn
        w = w_um / gn
        r_o = p["pixel_um"] / OS
        s = math.sqrt((r_o ** 2 / 4) / gn ** 2)                    # object raster blur (Gaussian)
        cc = optics.c if at_centre else cam.forward([co])[0]
        k = optics.kernel_at(cc)
        hk = k.shape[0] // 2
        iy, ix = np.mgrid[-hk:hk + 1, -hk:hk + 1] / OS
        d = (ix * gh[0] + iy * gh[1]).ravel()                       # kernel offsets along the bar normal, px
        kw = k.ravel()
        mu = float(kw @ d)                                          # centroid: where a fit puts the bars
        dt = min(0.02, w / 40)
        half = 3 * w + 5 * s + optics.reach + 2
        t = np.arange(-half, half + dt / 2, dt)
        box = np.zeros_like(t)
        for c in (-2 * w, 0.0, 2 * w):
            a, b = c - w / 2, c + w / 2
            box += 0.5 * (erf((b - t) / (math.sqrt(2) * s)) - erf((a - t) / (math.sqrt(2) * s)))
        # prof(t) = Σ k_j box(t - d_j): the kernel's line spread on the same grid
        nb = int(math.ceil((np.abs(d).max() + dt) / dt))
        lsf = np.bincount(np.rint(d / dt).astype(int) + nb, weights=kw, minlength=2 * nb + 1)
        prof = np.convolve(box, lsf, mode="full")[nb:nb + len(box)]     # box is ~0 beyond its grid
        offs = [((i + 0.5) / OS - 0.5, (j + 0.5) / OS - 0.5) for i in range(OS) for j in range(OS)]
        proj = [ox * gh[0] + oy * gh[1] for ox, oy in offs]
        G, F = float(optics.gain(*cc)), p["floor"]
        dark = p["polarity"] == "dark-bars"

        if place == "fit":
            # Coma makes the line spread lopsided, so its centroid is not where the bars appear: both readers
            # put the bars where the 3-bar pattern fits best. Do the same: the shift that maximises the
            # correlation of the blurred profile with the zero-mean bar pattern, within a line width of mu.
            pat = np.where(np.abs(t) <= 2.5 * w, np.where((np.abs(t) + w / 2) % (2 * w) < w, 1.0, -1.0), 0.0)
            pat[np.abs(t) <= 2.5 * w] -= pat[np.abs(t) <= 2.5 * w].mean()
            n = int(round(w / dt))
            cand = np.arange(int(round(mu / dt)) - n, int(round(mu / dt)) + n + 1)
            sc = [float(np.dot(np.roll(pat, j), prof)) for j in cand]
            mu = float(cand[int(np.argmax(sc))] * dt)

        def level(x0):
            v = float(np.mean(np.interp([x0 + mu + q for q in proj], t, prof)))
            T = 1 - v if dark else v
            return min(F + G * T, p["full_scale"])

        ib = np.mean([level(c) for c in (-2 * w, 0.0, 2 * w)])
        ig = np.mean([level(c) for c in (-w, w)])
        con = (ib - ig) / (ib + ig) if ib + ig > 0 else 0.0
        return float(-con if dark else con), float(w)
    return bar_contrast


# --------------------------------------------------------------------------------------------------
# rendering
# --------------------------------------------------------------------------------------------------

def render_image(p: dict, cam: R.Camera, optics: Optics, rng) -> np.ndarray:
    pad = int(math.ceil(optics.reach)) + 2
    canvas, (X0, Y0, r_o) = R.render_object(cam, p, pad)
    Wp, Hp = cam.W + 2 * pad, cam.H + 2 * pad
    xs = (np.arange(Wp * OS) + 0.5) / OS - 0.5 - pad
    ys = (np.arange(Hp * OS) + 0.5) / OS - 0.5 - pad
    opt = np.empty((Hp * OS, Wp * OS), np.float32)
    step = 512
    for y0 in range(0, len(ys), step):
        yy, xx = np.meshgrid(ys[y0:y0 + step], xs, indexing="ij")
        ob = cam.inverse(np.stack([xx.ravel(), yy.ravel()], 1))
        mx = ((ob[:, 0] - X0) / r_o - 0.5).reshape(xx.shape).astype(np.float32)
        my = ((ob[:, 1] - Y0) / r_o - 0.5).reshape(xx.shape).astype(np.float32)
        opt[y0:y0 + step] = cv2.remap(canvas, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    del canvas
    if p["polarity"] == "dark-bars":
        opt = 1.0 - opt
    opt = R.add_dirt(opt, {**p, "psf_reach_px": optics.reach}, cam, rng, pad)
    if p.get("obstruction"):                  # something on the bars themselves, and its own truth: obstruct.py
        import obstruct
        opt = obstruct.paint(opt, p["obstruction"], cam, pad)
    opt = optics.blur(opt, pad)
    opt = opt[pad * OS:(pad + cam.H) * OS, pad * OS:(pad + cam.W) * OS]
    img = opt.reshape(cam.H, OS, cam.W, OS).mean((1, 3)).astype(np.float64)
    yy, xx = np.mgrid[0:cam.H, 0:cam.W].astype(float)
    S = p["floor"] + np.clip(optics.gain(xx, yy), 0, None) * img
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
        optics = Optics(p)
        # The view is chosen with the bars placed at the kernel centroid (as when the set was first made, so
        # the seeds still give the same images); the stored truth places them as a fit does (below).
        e = R.approx_limit(p, contrast_fn(optics, at_centre=True, place="centroid"))
        fn = contrast_fn(optics, place="centroid")
        for _ in range(6):                                    # a few framings per set of optics
            if p["framing"] == "near-limit":
                c = np.mean([[(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2] for r in (e.h_lines, e.v_lines)], 0)
                fov = np.array([p["width"], p["height"]]) * p["pixel_um"]
                c = c + rng.uniform(-0.35, 0.35, 2) * fov.min()
            else:
                c = rng.uniform([0.25 * R.TARGET.width, 0.25 * R.TARGET.height],
                                [0.75 * R.TARGET.width, 0.75 * R.TARGET.height])
            cam = R.Camera(p, c)
            tr = R.truth_for(p, cam, fn)
            if tr["truth_limit"] is not None and tr["n_in_frame"] >= 6:
                break
        else:
            continue
        # a diffraction-limited objective resolves the whole slide easily; keep a quarter of those
        if tr["truth_limit"] == [7, 6] and rng.random() < 0.75:
            continue
        break
    else:
        raise RuntimeError(f"image {i}: no usable view in 40 draws")
    p["origin_um"] = [float(v) for v in c]
    tr = R.truth_for(p, cam, contrast_fn(optics))
    img = render_image(p, cam, optics, rng)
    name = f"rm_{i:04d}"
    out = Path(out)
    if p["jpeg_quality"]:
        fn_ = f"{name}.jpg"
        cv2.imwrite(str(out / fn_), img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, p["jpeg_quality"]])
    else:
        fn_ = f"{name}.png"
        cv2.imwrite(str(out / fn_), img.astype(np.uint8 if p["bits"] == 8 else np.uint16))
    rec = {"image": fn_, "seed": int(seed), "params": p, **tr, "psf_reach_px": round(optics.reach, 1),
           "render_seconds": round(time.time() - t0, 1), "draws": attempt + 1}
    (out / f"{name}.json").write_text(json.dumps(rec, indent=1))
    return {"image": fn_, "truth": tr["truth_limit"], "s": rec["render_seconds"]}


def retruth(path) -> tuple:
    """Recompute the stored truth of one image from its sidecar (no rendering)."""
    path = Path(path)
    rec = json.loads(path.read_text())
    p = rec["params"]
    optics = Optics(p)
    cam = R.Camera(p, np.array(p["origin_um"]))
    old = rec["truth_limit"]
    rec.update(R.truth_for(p, cam, contrast_fn(optics)))
    path.write_text(json.dumps(rec, indent=1))
    return path.name, old, rec["truth_limit"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=500)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--seed", type=int, default=20261211)
    ap.add_argument("--out", type=Path, default=Path(__file__).resolve().parent / "images_micro")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--retruth", action="store_true", help="recompute the truth of the images in --out, keep the pixels")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    if a.retruth:
        with ProcessPoolExecutor(a.workers) as ex:
            res = list(ex.map(retruth, sorted(a.out.glob("rm_*.json"))))
        moved = [r for r in res if r[1] != r[2]]
        print(f"{len(res)} images, truth limit changed on {len(moved)}")
        return
    jobs = [(i, a.seed + i, a.out) for i in range(a.start, a.start + a.n)
            if not (a.out / f"rm_{i:04d}.json").exists()]
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(make_one, jobs):
            print(r["image"], r["truth"], f"{r['s']} s", flush=True)


if __name__ == "__main__":
    main()
