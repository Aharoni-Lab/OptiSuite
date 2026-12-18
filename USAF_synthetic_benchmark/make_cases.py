"""
A deterministic case matrix: one image per named combination, instead of 500 random draws.

The two big sets sample about twenty parameters at random. That measures the distribution a reader meets in
practice, but which group and element combinations actually turn up is an accident of the draw: `--prevalence`
in faults.py shows several conditions landing on a tenth of the set and others on two thirds, and a
combination that never came up was never tested. This builds the other half of the suite -- every cell of a
matrix you can name, render, and point at when a reader fails.

A case is identified by its coordinates, not by a seed, so `cs_G5E3_medium_centre` is the same image on any
machine and can be regenerated alone.

The axes:

    limit    which element the truth limit should be, G2E1 .. G7E6 (36 values)
    sensor   small 1024x768, medium 2048x1536, large 2592x1944 -- how much of the slide is in frame
    place    where the limit element sits in the frame: centre, edge, corner
    rot      square (0 degrees) or oblique (37 degrees)
    pol      bright-bars or dark-bars
    mirror   mirrored or not

Everything else is held at a clean baseline: no dust, no fibres, no hot pixels, no JPEG, no distortion, no
vignetting, no illumination gradient, 8-bit, generous signal and low read noise. A case matrix is for
isolating one variable, so the nuisances the random sets carry are all switched off here. Put them back one
at a time with --noise or --jpeg if that is what you want to isolate.

Placing the limit on a chosen element is the whole trick. Line width in camera pixels has to clear 1.0 for an
element to pass at all, so the pixel size is pinned first (the target element is rendered PX_AT_LIMIT pixels
wide), and then the blur sigma is found by bisection -- the limit moves monotonically coarser with blur -- so
that the truth limit lands exactly on the requested element. The two are coupled: a fine limit needs a small
pixel size, which narrows the field of view, which is why "how many elements are in frame" is not a free axis
and is set by the sensor size instead.

Not every cell is reachable. A case whose solved truth misses its request is still written, with both the
requested and the achieved limit in its sidecar, and `--matrix` prints which cells came out as asked.

Usage:
    python make_cases.py --list                       # the planned cases, nothing rendered
    python make_cases.py                              # the default sweep: limit x sensor (108 cases)
    python make_cases.py --axes limit place rot       # a different slice
    python make_cases.py --matrix                     # how well the rendered cases match their requests
"""
from __future__ import annotations

import argparse
import itertools
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np

import make_realistic as R

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

HERE = Path(__file__).resolve().parent
PX_AT_LIMIT = 2.6           # the requested limit element is rendered this many camera px wide
SIGMA_LO, SIGMA_HI = 0.15, 12.0

SENSORS = {"small": (1024, 768), "medium": (2048, 1536), "large": (2592, 1944)}
PLACES = ("centre", "edge", "corner")
ROTS = {"square": 0.0, "oblique": 37.0}
POLS = ("bright-bars", "dark-bars")
MIRRORS = {"plain": False, "mirror": True}

AXES = ("limit", "sensor", "place", "rot", "pol", "mirror")
DEFAULT_AXES = ("limit", "sensor")
FIXED = {"sensor": "medium", "place": "centre", "rot": "square", "pol": "bright-bars", "mirror": "plain"}

ELEMS = [(e.group, e.element) for e in R.SCORED]


# ------------------------------------------------------------------------------------------------
# building one case
# ------------------------------------------------------------------------------------------------

def baseline(sensor: str, rot: str, pol: str, mirror: str, pixel_um: float, sigma: float,
             noise: bool = False, jpeg: int | None = None) -> dict:
    """A clean set of parameters: everything the random sets vary is switched off except the axes."""
    W, H = SENSORS[sensor]
    bits = 8
    fs = 2 ** bits - 1
    return {
        "width": W, "height": H,
        "pixel_um": float(pixel_um),
        "rotation_deg": ROTS[rot], "mirrored": MIRRORS[mirror],
        "polarity": pol,
        "psf_sigma_major_px": float(sigma), "psf_sigma_minor_px": float(sigma), "psf_angle_deg": 0.0,
        "defocus_radius_px": 0.0,
        "bits": bits, "full_scale": fs,
        "signal": float(fs * 0.75), "floor": float(fs * 0.02),
        "vignetting": 0.0, "gradient": [0.0, 0.0],
        "full_well_e": 30000.0,
        "read_noise_dn": (1.0 if noise else 0.05),
        "distortion_k1": 0.0,
        "dust": 0, "fibres": 0, "hot_pixels": 0,
        "jpeg_quality": jpeg,
        "framing": "case",
    }


def solve_sigma(p: dict, cam: R.Camera, target_k: int) -> tuple[float, int]:
    """Find the blur that puts the truth limit on element target_k, by bisection: the limit moves
    monotonically coarser as the blur grows.

    This bisects on `truth_for`, the same function that writes the sidecar, rather than on `approx_limit`.
    approx_limit returns the first element that *fails* -- the one after the limit -- and centres its own
    camera, so targeting it directly lands the limit one element coarser than asked and ignores the framing.

    There is a whole interval of blurs that put the limit on target_k, and the two ends of it are knife
    edges: at the sharp end the next finer element has only just dropped below the contrast threshold, at
    the blurred end target_k itself is about to drop below it. A case sitting on either end is decided by
    the third decimal of a contrast, so every reader that measures contrast a hair high or low reads one
    element out and the case measures rounding rather than the reader. So find both ends and return the
    middle, where target_k passes with room to spare and the next finer element fails with room to spare.

    Returns (sigma, the limit index actually reached; -1 if even the coarsest element in frame fails)."""
    def reached(sig):
        q = dict(p, psf_sigma_major_px=sig, psf_sigma_minor_px=sig)
        t = R.truth_for(q, cam)["truth_limit"]
        return R.kidx(t[0], t[1]) if t else -1

    def boundary(lo, hi, finer_than):
        """The sigma where the limit stops being finer than `finer_than`, to 1e-4. Assumes
        reached(lo) > finer_than >= reached(hi)."""
        for _ in range(44):
            mid = 0.5 * (lo + hi)
            if reached(mid) > finer_than:
                lo = mid                       # still too fine: blur more
            else:
                hi = mid
            if hi - lo < 1e-4:
                break
        return hi

    lo, hi = SIGMA_LO, SIGMA_HI
    k_lo, k_hi = reached(lo), reached(hi)
    if k_lo <= target_k:                       # even the sharpest blur is not fine enough (the pixel size caps it)
        return lo, k_lo
    if k_hi >= target_k:                       # even the heaviest blur stays finer than asked
        return hi, k_hi

    sharp = boundary(lo, hi, target_k)         # sharpest blur whose limit is target_k
    if reached(sharp) != target_k:
        return sharp, reached(sharp)
    if reached(hi) == target_k:                # the interval runs off the end of the search range
        soft = hi
    else:
        soft = boundary(sharp, hi, target_k - 1)   # sharpest blur whose limit is coarser than target_k
    for sig in (0.5 * (sharp + soft), sharp):  # the middle of the interval, else its sharp end
        if reached(sig) == target_k:
            return sig, target_k
    return sharp, reached(sharp)


def centre_for(p: dict, g: int, e: int, place: str) -> np.ndarray:
    """Where to point the camera so the limit element sits centre / edge / corner of the frame."""
    el = next(x for x in R.SCORED if (x.group, x.element) == (g, e))
    c = np.mean([[(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2] for r in (el.h_lines, el.v_lines)], 0)
    fov = np.array([p["width"], p["height"]]) * p["pixel_um"]
    if place == "centre":
        return c
    if place == "edge":
        return c + np.array([0.38 * fov[0], 0.0])          # the element near the left edge of the frame
    return c + np.array([0.36 * fov[0], 0.36 * fov[1]])     # ... and near a corner


def case_name(limit, sensor, place, rot, pol, mirror) -> str:
    g, e = limit
    bits = [f"G{g}E{e}", sensor, place, rot, "bright" if pol == "bright-bars" else "dark", mirror]
    return "cs_" + "_".join(bits)


def make_one(args) -> dict:
    limit, sensor, place, rot, pol, mirror, out, noise, jpeg = args
    t0 = time.time()
    g, e = limit
    target_k = R.kidx(g, e)
    lw_um = R.gen.line_width_um(g, e)
    pixel_um = lw_um / PX_AT_LIMIT
    p = baseline(sensor, rot, pol, mirror, pixel_um, 1.0, noise, jpeg)
    # the camera does not depend on the blur, so it is fixed before the blur is solved for
    centre = centre_for(p, g, e, place)
    cam = R.Camera(p, centre)
    p["origin_um"] = [float(v) for v in centre]
    sigma, got_k = solve_sigma(p, cam, target_k)
    p["psf_sigma_major_px"] = p["psf_sigma_minor_px"] = float(sigma)
    tr = R.truth_for(p, cam)
    # how far the case sits from the 20 % pass threshold at the two elements that decide it. A case whose
    # next finer element sits on the threshold is decided by the third decimal of a contrast, so it measures
    # rounding rather than the reader; solve_sigma centres the blur to keep both margins wide, and these two
    # numbers are what to check if the readers ever come back off by exactly one element again.
    rowz = {(r["group"], r["element"]): r for r in tr["elements"]}
    nxt = (g, e + 1) if e < 6 else (g + 1, 1)

    def _contrast(ge):
        r = rowz.get(ge)
        if r is None or not r.get("in_frame"):
            return None
        return round(min(r["contrast_H"], r["contrast_V"]), 4)

    margin = {"threshold": 0.2, "limit_contrast": _contrast((g, e)), "next_finer_contrast": _contrast(nxt)}
    img = R.render_image(p, cam, np.random.default_rng(0))

    stem = case_name(limit, sensor, place, rot, pol, mirror)
    out = Path(out)
    if jpeg:
        fn = f"{stem}.jpg"
        cv2.imwrite(str(out / fn), img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, jpeg])
    else:
        fn = f"{stem}.png"
        cv2.imwrite(str(out / fn), img.astype(np.uint8))
    rec = {"image": fn, "case": {"limit": [g, e], "sensor": sensor, "place": place, "rot": rot,
                                 "pol": pol, "mirror": mirror},
           "requested_limit": [g, e], "solved_sigma_px": round(float(sigma), 4),
           "px_at_requested_limit": round(PX_AT_LIMIT, 2),
           "params": p, **tr, "margin": margin,
           "as_requested": tr["truth_limit"] == [g, e],
           "render_seconds": round(time.time() - t0, 1)}
    (out / f"{stem}.json").write_text(json.dumps(rec, indent=1), encoding="utf-8")
    return {"image": fn, "requested": [g, e], "truth": tr["truth_limit"], "sigma": round(sigma, 3),
            "n_in_frame": tr["n_in_frame"], "ok": rec["as_requested"], "s": rec["render_seconds"],
            "margin": margin}


# ------------------------------------------------------------------------------------------------
# the matrix
# ------------------------------------------------------------------------------------------------

def plan(axes: tuple[str, ...], limits=None) -> list[tuple]:
    """Every case in the chosen slice: the named axes vary, the rest sit at FIXED."""
    vals = {
        "limit": (limits or ELEMS),
        "sensor": tuple(SENSORS) if "sensor" in axes else (FIXED["sensor"],),
        "place": PLACES if "place" in axes else (FIXED["place"],),
        "rot": tuple(ROTS) if "rot" in axes else (FIXED["rot"],),
        "pol": POLS if "pol" in axes else (FIXED["pol"],),
        "mirror": tuple(MIRRORS) if "mirror" in axes else (FIXED["mirror"],),
    }
    if "limit" not in axes:
        vals["limit"] = [(5, 1)]
    return [tuple(c) for c in itertools.product(vals["limit"], vals["sensor"], vals["place"],
                                                vals["rot"], vals["pol"], vals["mirror"])]


def main():
    ap = argparse.ArgumentParser(description="a deterministic case matrix of USAF images")
    ap.add_argument("--out", default=None, help="default: images_cases")
    ap.add_argument("--axes", nargs="+", default=list(DEFAULT_AXES), choices=list(AXES))
    ap.add_argument("--limits", nargs="+", default=None, metavar="G,E",
                    help="only these limit elements, e.g. 5,1 6,3")
    ap.add_argument("--noise", action="store_true", help="put read noise back (otherwise near noise-free)")
    ap.add_argument("--jpeg", type=int, default=None, help="save as JPEG at this quality")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--list", action="store_true", help="print the planned cases, render nothing")
    ap.add_argument("--matrix", action="store_true", help="report how the rendered cases matched their requests")
    a = ap.parse_args()

    out = Path(a.out) if a.out else HERE / "images_cases"
    limits = [tuple(int(x) for x in s.split(",")) for s in a.limits] if a.limits else None
    cases = plan(tuple(a.axes), limits)

    if a.matrix:
        recs = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(out.glob("cs_*.json"))]
        if not recs:
            raise SystemExit(f"no cases in {out}")
        ok = [r for r in recs if r["as_requested"]]
        print(f"{len(recs)} cases, {len(ok)} ({len(ok) / len(recs):.0%}) landed on the element asked for\n")
        print(f"{'requested':10} {'cases':>6} {'as asked':>9}  {'achieved when not':<28} {'elements in frame'}")
        for ge in sorted({tuple(r["requested_limit"]) for r in recs}):
            sel = [r for r in recs if tuple(r["requested_limit"]) == ge]
            good = [r for r in sel if r["as_requested"]]
            miss = sorted({f"G{r['truth_limit'][0]}E{r['truth_limit'][1]}" if r["truth_limit"] else "none"
                           for r in sel if not r["as_requested"]})
            nif = sorted({r["n_in_frame"] for r in sel})
            print(f"G{ge[0]}E{ge[1]:<7} {len(sel):6d} {len(good):9d}  {', '.join(miss)[:28]:<28} "
                  f"{nif[0]}-{nif[-1]}")
        return

    if a.list:
        print(f"{len(cases)} cases on axes {', '.join(a.axes)} "
              f"(the rest fixed at {', '.join(f'{k}={v}' for k, v in FIXED.items() if k not in a.axes)})")
        for c in cases[:40]:
            print("  " + case_name(*c))
        if len(cases) > 40:
            print(f"  ... and {len(cases) - 40} more")
        return

    out.mkdir(parents=True, exist_ok=True)
    jobs = [(*c, str(out), a.noise, a.jpeg) for c in cases
            if not (out / f"{case_name(*c)}.json").exists()]
    print(f"{len(jobs)} to render of {len(cases)} cases -> {out.name}")
    n_ok = 0
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(make_one, jobs):
            n_ok += bool(r["ok"])
            g, e = r["requested"]
            got = f"G{r['truth'][0]}E{r['truth'][1]}" if r["truth"] else "none"
            m = r["margin"]
            mc = "-" if m["limit_contrast"] is None else f"{m['limit_contrast']:.3f}"
            mn = "-" if m["next_finer_contrast"] is None else f"{m['next_finer_contrast']:.3f}"
            print(f"{r['image']:52} asked G{g}E{e:<2} got {got:7} sigma {r['sigma']:6.3f} "
                  f"{r['n_in_frame']:2d} in frame  contrast {mc}/{mn} (thr .200)"
                  f"{'' if r['ok'] else ' MISS'} ({r['s']} s)", flush=True)
    if jobs:
        print(f"\n{n_ok} of {len(jobs)} landed on the element asked for; --matrix for the breakdown")


if __name__ == "__main__":
    main()
