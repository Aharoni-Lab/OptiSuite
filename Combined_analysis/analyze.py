"""
One analysis of a microscope from the test targets you have: a USAF 1951 slide, a sector star, a grid distortion target, or
any one or two of them.

    python3 analyze.py image1.png image2.png image3.png --na 0.3 --pitch 50
    python3 analyze.py image1.png image2.png --na 0.3 --magnification 10 --camera-pixel 3.45
    python3 analyze.py image1.png --na 0.3

Give one, two or three images in any order: which target each one shows is recognized (recognize.py). There is one result, and every image given goes into it:

    pixel size          the grid (with its pitch) and the USAF slide, each by how well it knows it
    MTF, resolution     one MTF, at the center, the edges and the corners of the field, from one model of the lens fitted to all
                        images together
    aberrations         one wavefront from all images: defocus, spherical, coma, astigmatism, field curvature; and
                        distortion, from the grid

Each target knows something else (the star every direction and frequency at one place, the bars the scale and several places,
the grid the whole field and the distortion), so more targets give a better result, and check one another. The report says how
much of each number came from which image, and what one image says that the others don't confirm.

All images: same objective, camera and binning, the whole frame, each in focus as well as you can. Images are only read.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

for v in ("OMP_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(v, "1")                    # (the patches run side by side instead)
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

HERE = Path(__file__).resolve().parent
for d in ("Grid_distortion_reader", "Sector_star_reader", "USAF_reader/registration", "USAF_reader"):
    if str(HERE.parent / d) not in sys.path:
        sys.path.insert(0, str(HERE.parent / d))
import grid_patches as GP  # noqa: E402
import grid_model as GM  # noqa: E402
import grid_reader as GR  # noqa: E402
import joint_fit as JF  # noqa: E402
import recognize as RC  # noqa: E402
import bars_vs_star as C  # noqa: E402
import read_usaf as U1  # noqa: E402
import star_aberrations as SA  # noqa: E402
import star_reader as SR  # noqa: E402
import usaf_aberrations as UA  # noqa: E402
import usaf_registration_reader as UR  # noqa: E402

NAMES = RC.NAMES
FREQ = np.round(np.arange(0, 0.5001, 0.01), 3)                # cycles/px
CENTER, EDGES = [(0.0, 0.0)], [(1, 0), (-1, 0), (0, 1), (0, -1)]
CORNERS = [(1, 1), (-1, 1), (1, -1), (-1, -1)]
#: tolerances of the targets themselves, relative: line widths of a USAF slide, pitch of a grid
USAF_TOL, GRID_TOL = 0.002, 0.0005
#: relative error of the slide's pixel size when no grid tells the distortion where its bars lie
NO_GRID = 0.008
#: Uncertainties: the fit's own spread times UNC, and for the MTF also SCALE_ERR of the frequency (haze, uneven edges of the
#: targets and the like, which no fit shows). Set on 40 simulated sets so that about 2 in 3 errors are within one, 95 % within two
UNC, SCALE_ERR = 3.5, 0.05
FLIP = np.ones(SA.NW)
FLIP[list(SA.EVEN)] = -1


class NoTarget(ValueError):
    """None of the images could be read."""


# ---------------------------------------------------------------------------------------------------------------------
# reading the images
# ---------------------------------------------------------------------------------------------------------------------
def binned(a, b):
    """The ratio of two images' sizes (width a, height b) if one is the other in another binning."""
    k = max(b, 1 / b)
    return b if abs(k - round(k)) < 0.02 and abs(b / a - 1) < 0.02 else None


class Readings:
    """The images, read once each (the USAF slide again if a better scale turns up)."""

    def __init__(self, usaf=None, star=None, grid=None, light="auto", cycles=None, contrast=0.2, black_level=0.0, pattern=None, say=None, pool=None, found=None, guessed=None):
        self.pool = pool
        self.paths = {k: Path(v) for k, v in (("star", star), ("usaf", usaf), ("grid", grid)) if v is not None}
        self.light, self.cycles, self.contrast, self.black, self.pattern = light, cycles, contrast, black_level, pattern
        self.say = say or (lambda m: None)
        self.failed = {}
        self.guessed = guessed                          # an image taken for a USAF slide only because it is no star or grid
        self._star, self._grid = (found or {}).get("star"), (found or {}).get("grid")
        self._usaf = {}
        self.cache = {}
        self.size = {}
        for k, p in self.paths.items():
            try:
                with Image.open(p) as im:
                    im.load()
                    self.size[k] = im.size
            except (OSError, SyntaxError):
                self.failed[k] = f"{p.name} is not an image that can be read"

    def binning(self, k):
        """Pixels of image k per pixel of the first image that could be read, if they are the same field in another binning (else 1)."""
        first = next((q for q in ("star", "usaf", "grid") if q in self.size and q not in self.failed), k)
        a, b = (x / y for x, y in zip(self.size[k], self.size[first]))
        return binned(a, b) or 1.0

    def near(self, what, airy):
        """What was worked out before with this Airy radius, within 1 %."""
        return next((v for (w, a), v in self.cache.items() if w == what and (a == airy or (a and airy and abs(math.log(a / airy)) < 0.01))), None)

    def keep(self, what, airy, v):
        self.cache[(what, airy)] = v
        return v

    def star(self):
        if self._star is None and "star" in self.paths and "star" not in self.failed:
            try:
                self._star = SR.read(self.paths["star"], light=self.light, cycles=self.cycles)
                self.say(f"sector star: {self._star[1].cycles} spoke pairs, confidence {self._star[2]['confidence']}")
            except (RuntimeError, ValueError) as e:
                self.failed["star"] = str(e)
        return self._star

    def grid(self):
        if self._grid is None and "grid" in self.paths and "grid" not in self.failed:
            try:
                self._grid = GR.read_grid(self.paths["grid"], pattern=self.pattern)
                r = self._grid[0]
                self.say(f"grid: {r['pattern']}, {r['nodes_used']} nodes, distortion {r['distortion']['max_percent']:+.3f} %, confidence {r['confidence']}")
            except ValueError as e:
                self.failed["grid"] = str(e)
        return self._grid

    def usaf(self, scale):
        if "usaf" not in self.paths or "usaf" in self.failed:
            return None
        key = None if scale is None else round(math.log(scale) / 0.12)
        if key not in self._usaf:
            o, fit = U1.read(self.paths["usaf"], self.contrast, scale, pool=self.pool, black_level=self.black, return_fit=True)
            if o["confidence"] == "none":
                self.failed["usaf"] = f"{self.guessed}: {RC.neither()}" if self.guessed else "; ".join(o["reasons"])
                return None
            self._usaf[key] = (o, fit)
            self.say(f"USAF slide: {o['result']}, {o['pixel_size_um']} um per pixel, confidence {o['confidence']}")
        return self._usaf[key]


def usaf_scale_at_center(o, fit, grid):
    """The slide's pixel size, corrected to the center of the field with the distortion the grid measured (the bars lie off the
    center, where the magnification is another), and its relative uncertainty."""
    px = o["pixel_size_um"]
    err = 0.004
    if fit is not None:
        res, pf, raw = fit
        e = res.get("pixel_size_um_from_bars_error")
        err = max(1.5 * float(e or 0) / px, 0.0005)
        if grid is not None and raw.shape == grid[1]["img"].shape:
            pts = [(np.array(v.M, float), v.bs.box) for v in pf.fits.values() if v.how == "matched"]
            if pts:
                xy = np.array([UA.UM._apply(M, [[(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]])[0] for M, b in pts])
                s = local_scale(grid[1]["model"], xy)
                px *= float(np.median(s))
                err = math.hypot(err, 0.15 * float(np.ptp(s)))
        elif grid is None:
            err = math.hypot(err, NO_GRID)
    return px, math.hypot(err, USAF_TOL)


def local_scale(m, xy):
    """Magnification at image positions over that at the center of distortion (mean of both directions)."""
    r = m.ideal_radius(xy)
    h = 1e-3
    rad = lambda q: q * (1 + m.D(q))  # noqa: E731
    radial = (rad(r + h) - rad(np.maximum(r - h, 0))) / (r + h - np.maximum(r - h, 0))
    return np.sqrt(np.maximum(radial * (1 + m.D(r)), 1e-3))


def settle_scale(R, use, na, pixel_size, pitch, magnification, camera_pixel, wavelengths_um, condenser_na, notes):
    """The pixel size at the center of the field from everything that knows it. Returns dict(value, error (relative), sources,
    usaf reading, star's own aberrations if computed)."""
    star = R.star() if "star" in use else None
    grid = R.grid() if "grid" in use else None
    src, out = [], {"star_ab": None, "also": None, "pitch_um": pitch}
    rough = pixel_size or (camera_pixel / magnification if camera_pixel and magnification else None)
    # (all of this is in pixels of the first image)
    pp = grid[0]["pitch_px"] / R.binning("grid") if grid else None
    ok_pitch = grid is not None and grid[0]["pattern"] != "unresolved"
    if grid and pitch and ok_pitch:
        rough = pitch / pp
    guess = None
    if star is not None and "usaf" in use and na and not rough:
        # the star's diffraction limit and the NA tell roughly how large a pixel is, which settles the slide's numbering
        try:
            free = R.near("star, Airy radius fitted", None) or \
                R.keep("star, Airy radius fitted", None, SA.measure_aberrations(*star, wavelengths_um=wavelengths_um, light=R.light, condenser_na=condenser_na, na=na))
            guess = 0.61 * 0.55 / na / free["airy_radius_px"]
        except RuntimeError:
            pass
    bu = R.binning("usaf") if "usaf" in use else 1.0
    usaf = R.usaf((rough or guess) / bu if rough or guess else None) if "usaf" in use else None
    if usaf is not None and rough:
        # what was given may be wrong (a pitch of 50 um for 25), and the slide must be free to say so
        if abs(math.log(usaf[0]["pixel_size_um"] * bu / rough)) > 0.15:
            usaf = R.usaf(None) or usaf
        elif usaf[0]["confidence"] == "low":
            own = R.usaf(None)
            usaf = own if own and own[0]["confidence"] != "low" else usaf
    if usaf is None and grid:
        pp = grid[0]["pitch_px"] / R.binning("grid")
    if usaf is not None:
        o, fit = usaf
        px, err = usaf_scale_at_center(o, fit, grid)
        px *= bu
        if guess and star is not None and fit is not None and fit[2].shape == star[0].shape:
            # would the star fit pixels of a quarter of the size too? (the slide looks the same there)
            try:
                ab = SA.measure_aberrations(*star, 0.61 * 0.55 / na / px, wavelengths_um=wavelengths_um, light=R.light, condenser_na=condenser_na, na=na)
                fine = C.finer_scale(ab, *star, px, na, wavelengths_um, condenser_na, R.light)
                out["star_ab"] = ab
            except RuntimeError:
                fine = None
            if fine and ok_pitch and not pitch:
                # the grid's pitch settles it, if it is a usual one at only one of the two scales
                near = [min(abs(math.log(pp * q / p)) for p in GR.PITCHES) for q in (px, px / 4)]
                if near[0] < 0.012 and near[1] > 0.03:
                    fine = None
            if fine:
                out["also"] = px / 4
                if fine["wavefront_at_star"]["rms_waves"] < ab["wavefront_at_star"]["rms_waves"]:
                    again = R.usaf(px / 4)
                    if again and 0.8 < again[0]["pixel_size_um"] / (px / 4) < 1.25:
                        usaf, out["also"] = again, px
                        o, fit = usaf
                        px, err = usaf_scale_at_center(o, fit, grid)
                        out["star_ab"] = fine
                notes.append(f"THE PIXEL SIZE IS NOT CERTAIN: {px:.3f} or {out['also']:.3f} um. The USAF slide looks the same at both and the star fits both; "
                             "the one that needs less aberration was taken. Give --pitch, or --magnification and --camera-pixel")
        src.append(("USAF slide", px, err))
        if ok_pitch and not pitch:
            near = sorted(GR.PITCHES, key=lambda p: abs(math.log(pp * px / p)))[0]
            if abs(math.log(pp * px / near)) < 0.015:
                pitch = out["pitch_um"] = near
                notes.append(f"the grid's pitch was taken as {near:g} um: the USAF slide's scale makes it {pp * px:.4g} um. Give --pitch if it is another")
            else:
                notes.append(f"by the USAF slide's scale the grid's pitch is {pp * px:.4g} um, not a usual one, so the grid was not used for the pixel size: give --pitch")
    elif ok_pitch and not pitch and rough:
        near = [p for p in GR.PITCHES if abs(math.log(pp * rough / p)) < 0.08]
        if len(near) == 1:
            pitch = out["pitch_um"] = near[0]
            notes.append(f"the grid's pitch was taken as {near[0]:g} um: the scale given makes it {pp * rough:.4g} um. Give --pitch if it is another")
    if ok_pitch and pitch:
        f = grid[1]["fit"]
        rel = float(GM.spread(f, lambda q: math.log(math.sqrt(abs(np.linalg.det(q.jacobian_center())))))[0])
        src.append(("grid", pitch / pp, math.sqrt((3 * rel) ** 2 + (0.02 / pp) ** 2 + GRID_TOL ** 2)))
    if grid is not None and not ok_pitch:
        notes.append("the grid is too blurred to tell its kind, so its pitch can't give the pixel size; give --pattern")
    agree = None
    if len(src) == 2:
        d = math.log(src[0][1] / src[1][1])
        s = math.hypot(src[0][2], src[1][2])
        agree = {"difference_percent": round(100 * d, 3), "expected_percent": round(200 * s, 3)}
        if abs(d) > max(4 * s, 0.015):
            n = d / math.log(4)
            why = "the slide's group numbers were misread, or the pitch given is wrong" if abs(n - round(n)) < 0.03 and round(n) else \
                "the pitch given is wrong, or the images were not taken at the same magnification"
            notes.append(f"THE SCALES DISAGREE: {src[0][1]:.4f} um per pixel by the USAF slide, {src[1][1]:.4f} by the grid ({100 * (math.exp(d) - 1):+.1f} %): {why}")
            agree["disagree"] = True
            src = [src[1]] if pitch else src[:1]
    if src:
        w = np.array([1 / e ** 2 for _, _, e in src])
        v = float(np.exp(np.sum(w * np.log([p for _, p, _ in src])) / w.sum()))
        out.update(value=v, error=float(w.sum() ** -0.5), sources={n: {"pixel_size_um": round(p, 5), "uncertainty_percent": round(100 * e, 3), "weight": round(float(q / w.sum()), 3)}
                                                                 for (n, p, e), q in zip(src, w)})
    elif rough:
        out.update(value=rough, error=0.05 if not pixel_size else 0.01, sources={"given": {"pixel_size_um": round(rough, 5), "weight": 1.0}})
    else:
        out.update(value=None, error=None, sources={})
    if pixel_size and out["value"] and abs(math.log(pixel_size / out["value"])) > 0.05 and src:
        notes.append(f"the targets give {out['value']:.4f} um per pixel, not the {pixel_size:.4f} given; the targets' value was used")
    out["guess"], out["agree"], out["usaf"] = guess, agree, usaf
    return out


# ---------------------------------------------------------------------------------------------------------------------
# the model's MTF
# ---------------------------------------------------------------------------------------------------------------------
def model_mtf(x, fit, h, j=0, freq=FREQ, dirs=8):
    """MTF of the fitted lens at field h with image j's focus and blur: mean over directions, or per direction (dirs a list of
    angles). In cycles per pixel of image j."""
    W = fit.W(x, j)
    ang = np.arange(dirs) * math.pi / dirs if isinstance(dirs, int) else np.asarray(dirs)
    f = np.maximum(np.asarray(freq, float), 1e-6)
    kx, ky = np.outer(np.cos(ang), f).ravel(), np.outer(np.sin(ang), f).ravel()
    loc = np.tile(SA.local_matrix([h])[0] @ W, (len(kx), 1))
    H = np.abs(SA.transfer(kx, ky, loc, math.exp(x[fit.i_a]) * fit.im[j].k, x[fit.i_s], fit.bands, color=x[fit.i_c]))
    H = H * np.abs(np.sinc(kx) * np.sinc(ky)) * np.exp(-2 * np.pi ** 2 * max(0.0, x[fit.i_v + j]) * (kx ** 2 + ky ** 2))
    H = H.reshape(len(ang), len(f))
    return H.mean(0) if isinstance(dirs, int) else H


def crossing(f, m, level):
    i = np.flatnonzero(np.asarray(m) < level)
    if not len(i) or i[0] == 0:
        return None
    k = i[0]
    return float(f[k - 1] + (m[k - 1] - level) / (m[k - 1] - m[k]) * (f[k] - f[k - 1]))


def spots(shape):
    H, W = shape
    d = math.hypot(W, H)
    s = lambda q: [(0.9 * a * W / d, 0.9 * b * H / d) for a, b in q]  # noqa: E731
    return {"center": CENTER, "edges": s(EDGES), "corners": s(CORNERS)}


def mtf_results(x, fit, shape, px, contrast, jr=0, draws=16):
    """The microscope's MTF at image jr's focus, with its uncertainty from the fit's covariance."""
    P = spots(shape)
    coarse = FREQ[::4]

    def curve(y, quick=False):
        if not quick:
            return {n: np.mean([model_mtf(y, fit, h, jr) for h in q], 0) for n, q in P.items()}
        return {n: np.mean([np.interp(FREQ, coarse, model_mtf(y, fit, h, jr, coarse, 4)) for h in q], 0) for n, q in P.items()}
    best, ref = curve(x), curve(x, True)
    rng = np.random.default_rng(0)
    fr = np.flatnonzero(fit.free)
    cov = fit.cov()
    ev, V = np.linalg.eigh(cov)
    root = V * np.sqrt(np.clip(ev, 0, None))
    sam = []
    for _ in range(draws):
        y = x.copy()
        y[fr] += np.einsum("ij,j->i", root, rng.normal(size=len(fr)))
        y[fit.i_s] = np.clip(y[fit.i_s], 0.25, 1)
        c = curve(y, True)
        sam.append({n: c[n] - ref[n] + best[n] for n in c})
    out = {"frequency_cycles_per_px": FREQ.tolist(), "frequency_lp_per_mm": (FREQ * 1000 / px).round(3).tolist() if px else None}
    for n in P:
        m = best[n]
        e = {"mtf": m.round(4).tolist(), "uncertainty": np.hypot(UNC * np.std([s[n] for s in sam], 0), SCALE_ERR * FREQ * np.abs(np.gradient(m, FREQ))).round(4).tolist()}
        for lv in (50, 20, 10):
            v = crossing(FREQ, m, lv / 100)
            sd = [q for q in (crossing(FREQ, s[n], lv / 100) for s in sam) if q]
            e[f"mtf{lv}_cycles_per_px"] = round(v, 4) if v else None
            e[f"mtf{lv}_lp_per_mm"] = round(v * 1000 / px, 2) if v and px else None
            e[f"mtf{lv}_uncertainty_percent"] = round(100 * math.hypot(UNC * float(np.std(sd)) / v, SCALE_ERR), 2) if v and len(sd) > draws // 2 else None
        out[n] = e
    st = {"freq": FREQ, "mtf_mean": best["center"].tolist()}
    v = C.limit_from_star(st, px or 1000.0, 1.0, contrast)
    out["resolution_limit"] = {"bars_at_contrast": contrast, "cycles_per_px": round(v * px / 1000, 4) if v and px else round(v, 4) if v else None,
                               "lp_per_mm": round(v, 2) if v and px else None,
                               "beyond_the_camera": v is None}
    return out


# ---------------------------------------------------------------------------------------------------------------------
# the analysis
# ---------------------------------------------------------------------------------------------------------------------
def frames(shapes, notes, doubled=False):
    """How each image's pixels relate to the first one's: {kind: k}; k > 1: more, smaller pixels."""
    first = next(iter(shapes))
    H0, W0 = shapes[first]
    out = {}
    for n, (H, W) in shapes.items():
        a, b = H / H0, W / W0
        k = binned(b, a)
        if (H, W) == (H0, W0):
            out[n] = 1.0
        elif k:
            out[n] = a
            if doubled and "usaf" in (n, first) and abs(max(k, 1 / k) - 2) < 0.02:
                continue                                       # (the slide's small image was read from a copy enlarged twice)
            notes.append(f"the {NAMES[n]}'s image is {a:g} times the {NAMES[first]}'s in both directions: taken as another binning of the same field")
        else:
            out[n] = 1.0
            notes.append(f"the {NAMES[n]}'s image has another size ({W} x {H}, not {W0} x {H0}): taken as cut around the same center. Where in the field it "
                         "lies is then a guess, and so is what changes over the field")
    return out


def usaf_patches(fit, airy_px, bands):
    res, pf, raw = fit
    top = float(raw.max())
    pol = 1 if res["polarity"] == "bright-bars" else -1
    clip = res["saturation_clip"]
    sig = res["mtf"]["core_sigma_px"] if res.get("mtf") else res["blur_sigma_px"]
    Q = UA.measure_aberrations(raw, pf, res["elements"], sig, clip, 1.0, pol, sat_level=top if float(np.mean(raw >= top)) > 1e-4 else None, tpl=U1.template(),
                               airy_px=airy_px, bands=bands, patches_only=True)
    if Q is None:
        return None, "too few of its bar sets could be fitted to measure the blur with"
    rng = np.random.default_rng(0)
    for p in Q["patches"]:
        if len(p["sel"]) > 4000:
            p["sel"] = rng.choice(p["sel"], 4000, replace=False)
    return Q, None


def analyze(usaf=None, star=None, grid=None, na=None, pitch=None, magnification=None, camera_pixel=None, pixel_size=None, wavelengths_um=(0.47, 0.55, 0.63),
            condenser_na=None, light="auto", contrast=0.2, cycles=None, pattern=None, black_level=0.0, threads=None, log=None, readings=None, use=None, pool=None, images=()):
    """The analysis of whatever images are given: images are recognized, usaf, star and grid are taken as named. pool: a ProcessPoolExecutor(2),
    to read the slide faster. readings, use: for tests, images already read and which of them to use."""
    say = log or (lambda m: None)
    t0 = time.time()
    if readings:
        R = readings
    else:
        named = {k: v for k, v in (("usaf", usaf), ("star", star), ("grid", grid)) if v is not None}
        with np.errstate(all="ignore"), warnings.catch_warnings():
            warnings.simplefilter("ignore")
            paths, found, guessed = RC.sort_images(images, named, light, cycles, pattern, contrast, say)
        R = Readings(light=light, cycles=cycles, contrast=contrast, black_level=black_level, pattern=pattern, say=say, pool=pool, found=found, guessed=guessed, **paths)
    use = [k for k in ("star", "usaf", "grid") if k in (use or R.paths)]
    if not use:
        raise NoTarget("no image given")
    notes = []
    with np.errstate(all="ignore"), warnings.catch_warnings():
        warnings.simplefilter("ignore")
        sc = settle_scale(R, use, na, pixel_size, pitch, magnification, camera_pixel, wavelengths_um, condenser_na, notes)
        px = sc["value"]
        S, G, U = R.star() if "star" in use else None, R.grid() if "grid" in use else None, sc["usaf"]
        for k in use:
            if k in R.failed:
                notes.append(f"{'ONE IMAGE' if k == 'usaf' and R.guessed else 'THE ' + NAMES[k].upper()} WAS NOT USED: {R.failed[k]}")
        shapes = {}
        if S:
            shapes["star"] = S[0].shape
        if U and U[1] is not None:
            shapes["usaf"] = U[1][2].shape
        if G:
            shapes["grid"] = G[1]["img"].shape
        if not shapes and not U:
            raise NoTarget("; ".join(v if k == "usaf" and R.guessed else f"{NAMES[k]}: {v}" for k, v in R.failed.items()))
        ks = frames(shapes, notes, bool(U and U[0].get("read_at_twice_the_size"))) if shapes else {}
        # the pixel size belongs to the first image's pixels
        first = next(iter(shapes), None)
        if px and U and U[0].get("read_at_twice_the_size") and first == "usaf":
            px_ref = px / 2
        else:
            px_ref = px
        bands = tuple(float(v) / 0.55 for v in wavelengths_um)
        airy = 0.61 * 0.55 / na / px_ref if na and px_ref else None
        if not na:
            notes.append("no --na given: the diffraction limit was fitted with the wavefront, and a larger one looks much like some defocus. The MTF, pixel size and "
                         "distortion don't depend on it, the aberrations do")
        elif not px_ref:
            notes.append("no scale known, so the NA could not be used: give --pitch, or --magnification and --camera-pixel")
        images, x_star, sigma, sigma_free, blurred, v_star, color = [], None, None, True, False, None, True
        unused = {}
        if S:
            ab = sc["star_ab"] if sc["star_ab"] is not None and airy and abs(math.log(sc["star_ab"]["airy_radius_px"] / airy)) < 0.01 else None
            # (where the common fit starts, so an answer for nearly the same Airy radius will do)
            ab = ab or R.near("star", airy)
            if ab is None:
                try:
                    ab = SA.measure_aberrations(*S, airy, wavelengths_um=wavelengths_um, light=R.light, condenser_na=condenser_na, na=na)
                except RuntimeError as e:
                    unused["star"] = str(e)
            if ab is not None:
                R.keep("star", airy, ab)
                say(f"sector star alone: RMS wavefront {ab['wavefront_at_star']['rms_waves']:.3f} waves where it lies")
                D = ab["_data"]
                images.append(JF.Image("star", D, None, 1.0, D.demosaiced))
                x_star, blurred, fs = ab["_x"], ab["_blurred"], ab["_free"]
                sigma, sigma_free, color = (0.7 if fs[SA.NW + 2] else ab["_x"][SA.NW + 2]), bool(fs[SA.NW + 2]), bool(fs[SA.NW + 3])
                v_star = (float(ab["_x"][SA.NW + 1]), bool(fs[SA.NW + 1]))
        if not S or not images:
            if R.light == "incoherent":
                sigma, sigma_free = 1.0, False
            elif condenser_na and na:
                sigma, sigma_free = min(1.0, condenser_na / na), False
            else:
                sigma, sigma_free = NO_STAR_SIGMA
        if U and U[1] is not None:
            a = airy * ks["usaf"] if airy else None
            Q, why = R.near(id(U[1]), a) or R.keep(id(U[1]), a, usaf_patches(U[1], a, bands))
            if Q:
                images.append(JF.Image("usaf", Q["patches"], Q["core_px"], ks["usaf"]))
            else:
                unused["usaf"] = why
        elif U:
            unused["usaf"] = "the ideal slide could not be fitted to it, so its bars are not used for the blur"
        gp = None
        if G:
            a = airy * ks["grid"] if airy else None
            gp, why = R.near("grid", a) or R.keep("grid", a, GP.measure(G[1], G[0]["pattern"], a, bands, threads=threads))
            if gp:
                images.append(JF.Image("grid", gp["patches"], gp["core_px"], ks["grid"]))
            else:
                unused["grid"] = why
        for k, why in unused.items():
            notes.append(f"the {NAMES[k]} gives nothing to the MTF and the wavefront: {why}")
        fit = x = None
        if images:
            k0 = images[0].k                                       # (the first image that is really used sets the pixel)
            if k0 != 1.0:
                for im in images:
                    im.k /= k0
                airy, px_ref = airy * k0 if airy else None, px_ref / k0 if px_ref else None
            say("fitting one wavefront to: " + ", ".join(NAMES[im.kind] for im in images))
            fit = JF.Fit(images, bands, airy, sigma, sigma_free, blurred, threads, v_star, color)
            x, cost = fit.run(x_star, log)
        return report(R, use, sc, px, px_ref, fit, x, S, U, G, gp, na, airy, contrast, notes, unused, bands, wavelengths_um, time.time() - t0)


#: the condenser ratio when no star tells it, and whether it is fitted
NO_STAR_SIGMA = (0.8, True)


def report(R, use, sc, px, px_ref, fit, x, S, U, G, gp, na, airy, contrast, notes, unused, bands, wavelengths_um, seconds):
    out = {"images": {k: R.paths[k].name for k in use}, "used": [], "NA": na, "wavelengths_um": list(wavelengths_um),
           "pixel_size_um": float(f"{px:.6g}") if px else None, "pixel_size_uncertainty_um": float(f"{2 * px * sc['error']:.2g}") if px else None,
           "pixel_size_from": sc["sources"], "pixel_size_check": sc["agree"], "pixel_size_also_possible_um": round(sc["also"], 4) if sc["also"] else None,
           "grid_pitch_um": sc["pitch_um"]}
    # the distortion, the fifth Seidel aberration: only a grid shows it
    dist = None
    if G:
        r, det = G
        dist = {k: r["distortion"][k] for k in ("type", "max_percent", "max_uncertainty_percent", "corner_percent", "corner_uncertainty_percent", "corner_extrapolated",
                                                "tv_vertical_percent", "tv_horizontal_percent", "center_px", "coefficients", "radius_unit_px")}
        if airy and fit is not None:
            # as a wavefront: a tilt of W waves across the pupil moves the image by W lambda / NA = W airy / 0.61
            d = math.hypot(*det["img"].shape) / 2 * r["distortion"]["corner_percent"] / 100
            dist["W311_distortion_waves"] = round(d / (airy * next((im.k for im in fit.im if im.kind == "grid"), 1.0) / 0.61), 2)
        out["used"].append("grid")
    out["distortion"] = dist
    checks = []
    if fit is not None:
        # Results are for the focus of the image that covers the field best. Focus and tilt of the slide belong to an image,
        # and one star can't show how its slide was tilted
        names = [im.kind for im in fit.im]
        jr = names.index(next(k for k in ("grid", "usaf", "star") if k in names))
        ref = fit.im[jr]
        shape = {"star": lambda: S[0].shape, "usaf": lambda: U[1][2].shape, "grid": lambda: G[1]["img"].shape}[ref.kind]()
        out["reference_image"] = ref.kind
        Wr = fit.W(x, jr)
        W = SA.even_sign(Wr)
        flip = -1.0 if np.any(W[list(SA.EVEN)] * Wr[list(SA.EVEN)] < 0) else 1.0
        h0 = tuple(ref.data.h0) if ref.kind == "star" else (0.0, 0.0)
        ds = SA.describe(W, h0)
        if ref.kind != "star":
            ds.pop("wavefront_at_star")
            ds.pop("higher_order_rms_waves")
        fr = np.flatnonzero(fit.free)
        L = np.zeros((SA.NW, fit.size))                         # (the wavefront at that focus, from the fit's parameters)
        L[:, :SA.NW] = np.eye(SA.NW)
        if jr:
            L[[0, 5, 6], fit.i_r + 3 * (jr - 1) + np.arange(3)] = 1
        L = L[:, fr]
        spread = lambda c: np.sqrt(np.clip(np.einsum("ij,jk,ik->i", L, c, L), 0, None))  # noqa: E731
        sd = spread(fit.cov())
        unc = {t: round(UNC * float(sd[i]), 4) for i, t in enumerate(SA.TERMS) if i in fr}
        sh = JF.share(fit, range(SA.NLOW))
        lab = lambda i: {**{n: round(v, 3) for n, v in zip(names, sh[i])}, "assumed": round(sh[i][-1], 3)}  # noqa: E731
        contrib = {t: lab(i) for i, t in enumerate(SA.TERMS)}
        contrib["W311_distortion"] = {"grid": 1.0} if G else "not measured: only a grid shows it"
        # what the result would be worth without each image
        without = {}
        for j, n in enumerate(names):
            if len(names) > 1:
                s2 = spread(fit.cov(without=j))
                without[n] = {t: round(float(s2[i] / sd[i]), 2) for i, t in enumerate(SA.TERMS) if i in fr}
        z = SA.zernike(SA.local_matrix([(0.0, 0.0)])[0] @ W)
        z[0] = 0
        out["aberrations"] = {**ds, "uncertainty_waves": unc, "airy_radius_px": round(math.exp(x[fit.i_a]), 3), "airy_radius_from": "the NA" if airy else "the fit",
                              "condenser_ratio": round(float(x[fit.i_s]), 3), "axial_color_waves_per_0.1um": round(float(x[fit.i_c]) * flip, 3),
                              "rms_wavefront_at_center_in_best_focus_waves": round(float(np.linalg.norm(z)), 4),
                              "W311_distortion_waves": (dist or {}).get("W311_distortion_waves"),
                              "refocus_against_reference_waves": {im.kind: round(float(fit.W(x, j)[0] - Wr[0]) * flip, 4) for j, im in enumerate(fit.im) if j != jr}}
        out["share_of_information"] = contrib
        out["uncertainty_grows_without"] = without
        out["mtf"] = mtf_results(x, fit, shape, px_ref / ref.k if px_ref else None, contrast, jr)
        out["used"] = [k for k in ("star", "usaf", "grid") if k in names or k in out["used"]]
        out["images_in_the_mtf_and_wavefront"] = names
        # how far out in the field anything was measured
        far = {im.kind: (float(np.max(np.hypot(*((im.data.xy - [(shape[1] - 1) / 2, (shape[0] - 1) / 2]) / (math.hypot(*shape) / 2)).T))) if im.kind == "star"
                         else max(math.hypot(*p["h"]) for p in im.data)) for im in fit.im}
        reach = max([v for k, v in far.items() if k != "star"] or [far.get("star", 0.0)])
        out["measured_out_to"] = {"part_of_the_half_diagonal": round(min(reach, 1.0), 2), "corners_extrapolated": reach < REACH or names == ["star"]}
        if out["measured_out_to"]["corners_extrapolated"]:
            notes.append("one star measures one place: the MTF at the edges and corners is extrapolated and can be far off. A grid or a USAF slide shows the rest of the field"
                         if names == ["star"] else
                         f"nothing was measured beyond {100 * reach:.0f} % of the way to the corners: the MTF and wavefront there are extrapolated. A grid that fills the field settles it")
        # every image's own, model-free MTF against the common model at its place and focus
        own = {}
        for j, im in enumerate(fit.im):
            if im.kind == "star":
                st = S[2]
                f = np.array(st["freq"])
                m = np.array([np.nan if v is None else v for v in st["mtf_mean"]])
                pts = [(im.data.h0, f, m)]
            else:
                pts = [(p["h"], np.array(p.get("freq", p["m"].get("freq_cyc_per_px"))), np.array(p.get("mtf", p["m"].get("mtf_radial")))) for p in im.data]
            e, c0 = [], None
            for h, f, m in pts:
                ok = np.isfinite(m) & (f <= 0.5) & (f > 0)
                mm = model_mtf(x, fit, h, j, f[ok], 8)
                e.append(math.sqrt(float(np.mean((mm - m[ok]) ** 2))))
                if c0 is None or math.hypot(*h) < math.hypot(*c0[0]):
                    c0 = (h, f[ok], m[ok], mm)
            own[im.kind] = {"places": len(pts), "difference_from_the_common_mtf_rms": round(float(np.median(e)), 4), "_nearest": c0}
            if np.median(e) > LIMIT_OWN[im.kind]:
                checks.append(f"the {NAMES[im.kind]}'s own MTF differs from the common one by {np.median(e):.2f} (RMS)")
        out["own_mtf_of_each_image"] = own
    out["readings"] = {}
    cross = None
    if S:
        st = S[2]
        pxs = px / ks_of(fit, "star") if px and fit is not None else px
        if pxs and G and G[1]["img"].shape == S[0].shape:
            pxs = pxs / float(local_scale(G[1]["model"], np.array([[S[1].cx, S[1].cy]]))[0])
        st["pixel_size_um"], st["lp_per_mm"] = pxs, (np.array(st["freq"]) * 1000 / pxs).tolist() if pxs else None
        out["readings"]["star"] = {"spoke_pairs": S[1].cycles, "mtf50_cycles_per_px": st["mtf50"], "mtf10_cycles_per_px": st["mtf10"], "confidence": st["confidence"],
                                   "mtf50_lp_per_mm": round(st["mtf50"] * 1000 / pxs, 2) if st["mtf50"] and pxs else None, "notes": st["notes"]}
    if U:
        o = U[0]
        out["readings"]["usaf"] = {k: o[k] for k in ("result", "limit_lp_per_mm", "limit_range", "at_least", "contrast_crossing_lp_per_mm", "confidence", "reasons", "pixel_size_um")}
        if S and U[1] is not None and U[1][2].shape == S[0].shape:
            res, pf, _ = U[1]
            C.drop_misplaced(res, pf)
            cross = C.compare(res["elements"], pf, S[2], contrast)
            v, why = C.verdict(cross)
            out["bars_against_the_star"] = {"verdict": v, "difference_rms": cross["difference_rms"], "elements": cross["elements"]}
            if v == "inconsistent":
                checks += why
    if G:
        r = G[0]
        out["readings"]["grid"] = {k: r[k] for k in ("pattern", "polarity", "nodes_used", "pitch_px", "rotation_deg", "geometry", "confidence", "reasons", "notes")}
        if gp:
            out["readings"]["grid"]["size_of_dots_or_lines_um"] = round((gp["width_px"] + (2 * float(x[fit.i_e + names.index("grid")]) if fit is not None else 0)) * sc["pitch_um"] / r["pitch_px"], 3) \
                if gp["width_px"] and sc["pitch_um"] else None
    if (sc["agree"] or {}).get("disagree"):
        checks.insert(0, "the USAF slide and the grid give different pixel sizes")
    out["checks"] = checks or ["the images agree with one another" if len(out["used"]) > 1 else "only one image: nothing to check it against"]
    # how far to trust it
    grade, why = "high", []

    def lower(g, t):
        nonlocal grade
        grade = "low" if "low" in (g, grade) else g
        why.append(t)
    if sc["also"] or (sc["agree"] or {}).get("disagree"):
        lower("low", "the scale is not certain")
    if not px:
        lower("medium", "no scale: results are per pixel")
    if fit is None:
        lower("low", "no MTF or wavefront")
    else:
        if checks and not (sc["agree"] or {}).get("disagree"):
            lower("medium", "the images do not fully agree")
        if airy is None:
            lower("medium", "the diffraction limit is not known")
        if len(fit.im) == 1:
            lower("medium", "one image only")
        if fit.rival:
            lower("medium", "two different lenses explain the images equally well")
            notes.append(f"another wavefront, {fit.rival:.2f} waves RMS from this one over the field, fits the images as well: don't rely on the aberrations. The MTF is usually "
                         "nearly the same with both")
    for k in out["readings"]:
        if out["readings"][k]["confidence"] == "low":
            lower("medium" if len(use) > 1 else "low", f"the {NAMES[k]} was read with low confidence")
    if [k for k in use if k in R.failed]:
        lower("medium", "not every image could be read")
    out["confidence"], out["reasons"], out["notes"], out["seconds"] = grade, why, notes, round(seconds, 1)
    out["_"] = {"fit": fit, "x": x, "star": S, "usaf": U, "grid": G, "gp": gp, "px": px_ref, "k": ref.k if fit is not None else 1.0, "bands": bands, "cross": cross, "W": W if fit is not None else None}
    return out


#: patches this far out (parts of the half diagonal) show the corners
REACH = 0.72
#: an image whose own MTF is farther than this (RMS) from the common one is reported
LIMIT_OWN = {"star": 0.06, "usaf": 0.10, "grid": 0.08}


def ks_of(fit, kind):
    return next((im.k for im in fit.im if im.kind == kind), 1.0)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("images", nargs="*", type=Path, help="one to three images (or a folder with them): what each shows is recognized")
    ap.add_argument("--usaf", type=Path, help="image of a USAF 1951 slide, if it is not recognized")
    ap.add_argument("--star", type=Path, help="image of a sector star, if it is not recognized")
    ap.add_argument("--grid", type=Path, help="image of a grid distortion target (dots, lines or checkerboard), if it is not recognized")
    ap.add_argument("--na", type=float, help="the objective's numerical aperture. Without it the aberrations are less certain")
    ap.add_argument("--pitch", type=float, help="the grid's pitch in um (center to center)")
    ap.add_argument("--magnification", type=float, help="nominal magnification, with --camera-pixel (both roughly)")
    ap.add_argument("--camera-pixel", type=float, help="the camera's pixel size in um")
    ap.add_argument("--pixel-size", type=float, help="instead of those two: um per pixel at the sample")
    ap.add_argument("--wavelengths", type=float, nargs="+", default=[0.47, 0.55, 0.63], help="of the light, in um (default 0.47 0.55 0.63, white)")
    ap.add_argument("--condenser-na", type=float, help="the condenser's NA, for transmitted light")
    ap.add_argument("--light", choices=["auto", "incoherent"], default="auto", help="incoherent: fluorescence, or a diffuser right behind the slide")
    ap.add_argument("--contrast", type=float, default=0.2, help="the bars' contrast that counts as resolved (default 0.2)")
    ap.add_argument("--cycles", type=int, help="the star's number of spoke pairs, if it is not found")
    ap.add_argument("--pattern", choices=["dots", "lines", "checkerboard"], help="the grid's kind, if it is not found")
    ap.add_argument("--out", type=Path, default=Path("combined_results"), help="folder for the results (default combined_results)")
    a = ap.parse_args(argv)
    given = {k: getattr(a, k) for k in ("usaf", "star", "grid") if getattr(a, k)}
    if not given and not a.images:
        ap.error("give at least one image of a USAF slide, a sector star or a grid")
    if bool(a.magnification) != bool(a.camera_pixel):
        ap.error("--magnification and --camera-pixel go together")
    for p in given.values():
        if not p.is_file():
            ap.error(f"{p}: no such file")
    from report import clean, describe, draw
    try:
        with ProcessPoolExecutor(2) as pool:
            r = analyze(a.usaf, a.star, a.grid, a.na, a.pitch, a.magnification, a.camera_pixel, a.pixel_size, tuple(a.wavelengths), a.condenser_na, a.light, a.contrast,
                        a.cycles, a.pattern, pool=pool, images=a.images, log=lambda m: None if m.startswith("  ") else print("..", m, flush=True))
    except RC.Unclear as e:
        print(e)
        return 1
    except NoTarget as e:
        print(f"nothing could be read: {e}")
        return 1
    a.out.mkdir(parents=True, exist_ok=True)
    stem = "_".join(k for k in ("usaf", "star", "grid") if k in r["images"])
    (a.out / f"{stem}_combined.json").write_text(json.dumps(clean(r), indent=1))
    draw(r, a.out / f"{stem}_combined.png")
    print()
    print(describe(r))
    print(f"\n{a.out / (stem + '_combined.png')}\n{a.out / (stem + '_combined.json')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
