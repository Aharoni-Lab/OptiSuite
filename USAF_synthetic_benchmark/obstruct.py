"""
Obstructions that actually touch the bars, and the truth model that goes with them.

Both generators deliberately keep dust and fibres clear of every G2-G7 bar set, by 3 sigma + 2 px, so that
the stored truth stays exact (`make_realistic.add_dirt`). That makes the existing 1,000 images a clean
measurement of optics and sampling -- and leaves the benchmark with nothing that covers the thing being
measured, which is the common failure in a real capture: a speck on one element, a fibre across three, a
smear of oil, a bubble in the mountant, the edge of a mount cutting the corner off.

Putting something on the bars breaks the question the benchmark asks, so the question has to change with it.
Unobstructed, truth is "which element resolves", a property of the optics. Obstructed, a bar set can be
unreadable for a reason that has nothing to do with resolution, so the honest question becomes **what is the
finest element a perfect reader could still report**, and the sidecar carries both answers:

    truth_limit_clear   the limit from the optics alone, the exact 1D model, as in the clean sets
    truth_limit         the finest element that passes in the clear truth and whose H and V bar sets are
                        both still measurable -- what a perfect reader should say about this image
    obstructed          per bar set, the fraction of the region the readers sample that is covered

A bar set counts as unmeasurable when more than COVER_FAIL of its sampled region is covered. That line is a
convention, not a law: a reader given a set 30 % covered may still measure it, and one given 20 % may fail.
It is written down here, applied the same way to every model, and reported next to the coverage itself so a
disagreement can be traced to the rule rather than argued about.

Covering an element *coarser* than the limit does not move the limit: a reader is expected to step over it
(`--skip-isolated` in the matched-filter reader, the obscured-element logic in the registration reader), and
whether it does is exactly what this axis measures. Covering the limit element itself moves the truth to the
next coarser measurable element.

The obstruction is multiplied into the transmission before the blur, in the same place and the same way as
the dirt, so it is blurred by the same PSF -- a speck on the slide, not a sticker on the picture.

Usage:
    python obstruct.py --from images_micro --n 100          # obstructed twins of the first 100
    python obstruct.py --from images_micro --kinds fibre edge --n 20
    python obstruct.py --preview images_micro/rm_0000.json  # one image, no writing, print the coverage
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

import make_realistic as R

Rect = R.gen.Rect                   # the target geometry's rectangle (generate_usaf_target)

# the tables carry µm and °: a Windows console is cp1252 by default and would die on them
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

HERE = Path(__file__).resolve().parent
OS = R.OS

COVER_FAIL = 0.25           # a bar set with more than this share of its sampled region covered is unmeasurable
MEASURED_ALONG = 0.60       # the readers sample the central 60 % of the bars' length (see set_pixels)

KINDS = ("speck", "fibre", "smear", "bubble", "edge")
KIND_WHAT = {
    "speck": "an opaque speck of dust or debris sitting on one bar set",
    "fibre": "a fibre or hair lying across the slide, over several elements at once",
    "smear": "a partly transmitting smear of oil or a fingerprint, soft edged",
    "bubble": "a bubble in the mountant: a bright centre inside a dark rim",
    "edge": "the edge of a mount or field stop cutting in from one side of the frame",
}


# ------------------------------------------------------------------------------------------------
# geometry: where the readers actually measure
# ------------------------------------------------------------------------------------------------

def bar_polys(cam: R.Camera, measured=True) -> dict[tuple[int, int, str], np.ndarray]:
    """(group, element, tag) -> the four corners, in camera px, of the region a reader samples on that bar
    set. With measured=True that is the central MEASURED_ALONG of the bars' length (what set_pixels takes);
    with measured=False the whole 5 x 5 line-width block."""
    out = {}
    for e in R.SCORED:
        for tag, rect in (("H", e.h_lines), ("V", e.v_lines)):
            r = rect
            if measured:
                # across the bars is y for an H set, x for a V set; shrink the other axis, along the bars
                m = (1.0 - MEASURED_ALONG) / 2.0
                dx, dy = (r.x1 - r.x0), (r.y1 - r.y0)
                if tag == "H":
                    r = Rect(r.x0 + m * dx, r.y0, r.x1 - m * dx, r.y1)
                else:
                    r = Rect(r.x0, r.y0 + m * dy, r.x1, r.y1 - m * dy)
            out[(e.group, e.element, tag)] = R.rect_cam(cam, r)
    return out


def _in_frame(poly: np.ndarray, cam: R.Camera) -> bool:
    return bool((poly[:, 0] >= 0).all() and (poly[:, 1] >= 0).all()
                and (poly[:, 0] <= cam.W - 1).all() and (poly[:, 1] <= cam.H - 1).all())


# ------------------------------------------------------------------------------------------------
# sampling an obstruction
# ------------------------------------------------------------------------------------------------

def _poly_area(q: np.ndarray) -> float:
    x, y = q[:, 0], q[:, 1]
    return float(abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2)


def _extent(q: np.ndarray, axis: int) -> tuple[float, float]:
    return float(q[:, axis].min()), float(q[:, axis].max())


def _chord(q: np.ndarray, a: float) -> float:
    """Roughly how far a line at angle a runs inside a bar set's sampled region, through its centre."""
    w = _extent(q, 0)[1] - _extent(q, 0)[0]
    h = _extent(q, 1)[1] - _extent(q, 1)[0]
    ca, sa = abs(math.cos(a)), abs(math.sin(a))
    return float(min(w / ca if ca > 1e-6 else 1e9, h / sa if sa > 1e-6 else 1e9))


def sample(rng, cam: R.Camera, rec: dict, kinds=KINDS, target="limit", cover=(0.05, 0.95)) -> dict | None:
    """Draw one obstruction, in camera px, aimed at a bar set that is in frame.

    target: "limit" puts it on the truth limit element (so the truth can move), "coarser" on an element
    coarser than the limit (the truth does not move, and a reader has to step over it), "any" picks either.

    cover: the share of the targeted set's *sampled* region the obstruction is sized to block, drawn
    uniformly from this range. Sizing for a coverage rather than a radius is what gives the set a spread
    either side of COVER_FAIL; the coverage that ends up in the sidecar is always re-measured from the mask,
    so this is only the aim. Partial transmission counts: a smear at opacity 0.4 over the whole region
    blocks 0.4 of the light and so covers 0.4."""
    polys_full = bar_polys(cam, measured=False)
    polys_meas = bar_polys(cam, measured=True)
    lim = rec.get("truth_limit")
    if not lim:
        return None
    inframe = [key for key, q in polys_full.items() if _in_frame(q, cam)]
    if not inframe:
        return None
    k_lim = [key for key in inframe if [key[0], key[1]] == list(lim)]
    coarser = [key for key in inframe if (key[0], key[1]) < (lim[0], lim[1])]   # G2E1 coarsest, G7E6 finest
    want = {"limit": k_lim, "coarser": coarser, "any": inframe}[target] or inframe
    key = want[rng.integers(len(want))]
    qm = polys_meas[key]
    A = _poly_area(qm)
    if A <= 1.0:
        return None
    c = qm.mean(0)
    want_cov = float(rng.uniform(*cover))
    kind = str(kinds[rng.integers(len(kinds))])

    ob = {"kind": kind, "target": target, "on": [int(key[0]), int(key[1]), key[2]],
          "cover_aim": round(want_cov, 3)}
    if kind in ("speck", "smear", "bubble"):
        if kind == "speck":
            opacity, aspect, soft = float(rng.uniform(0.85, 1.0)), float(rng.uniform(0.5, 1.0)), 0.0
        elif kind == "smear":
            opacity, aspect, soft = float(rng.uniform(0.25, 0.6)), float(rng.uniform(0.4, 0.9)), float(rng.uniform(2, 8))
        else:
            opacity, aspect, soft = float(rng.uniform(0.7, 1.0)), 1.0, float(rng.uniform(0, 2))
        rim = float(rng.uniform(0.15, 0.35)) if kind == "bubble" else None
        # area of the ellipse needed: cover * A = opacity * (pi r^2 aspect) * (ring share, for a bubble)
        ring = (1 - (1 - rim) ** 2) if rim is not None else 1.0
        r = math.sqrt(max(want_cov, 1e-4) * A / (math.pi * aspect * opacity * max(ring, 1e-3)))
        ob |= {"centre": [float(c[0]), float(c[1])], "radius": float(r), "aspect": aspect,
               "angle": float(rng.uniform(0, 180)), "opacity": opacity, "soft_px": soft}
        if rim is not None:
            ob["rim_frac"] = rim
    elif kind == "fibre":
        a = float(rng.uniform(0, math.pi))
        opacity = float(rng.uniform(0.6, 1.0))
        L_in = _chord(qm, a)
        w = max(0.5, want_cov * A / (opacity * max(L_in, 1.0)))
        ob |= {"centre": [float(c[0]), float(c[1])], "angle_rad": a,
               "length": float(max(3.0 * math.sqrt(A), 4 * w)),      # long enough to cross its neighbours too
               "width": float(w), "bend": float(rng.normal(0, 0.002)),
               "opacity": opacity, "soft_px": float(rng.uniform(0, 2))}
    else:  # edge: a half plane whose depth is set so it swallows want_cov of the region
        side = int(rng.integers(4))
        opacity = float(rng.uniform(0.9, 1.0))
        frac = min(1.0, want_cov / opacity)
        lo_x, hi_x = _extent(qm, 0)
        lo_y, hi_y = _extent(qm, 1)
        depth = {0: lo_x + frac * (hi_x - lo_x),
                 1: cam.W - (hi_x - frac * (hi_x - lo_x)),
                 2: lo_y + frac * (hi_y - lo_y),
                 3: cam.H - (hi_y - frac * (hi_y - lo_y))}[side]
        ob |= {"side": side, "depth": float(max(2.0, depth)), "opacity": opacity,
               "soft_px": float(rng.uniform(1, 6)), "tilt_deg": float(rng.uniform(-8, 8))}
    return ob


# ------------------------------------------------------------------------------------------------
# painting it
# ------------------------------------------------------------------------------------------------

def mask_for(ob: dict, cam: R.Camera, pad: int, os: int) -> np.ndarray:
    """The obstruction as an opacity map, 0 = clear, 1 = fully blocked, on the padded oversampled canvas the
    generators blur (os = OS), or on a camera-resolution grid for measuring coverage (os = 1)."""
    Wp, Hp = (cam.W + 2 * pad) * os, (cam.H + 2 * pad) * os
    m = np.zeros((Hp, Wp), np.float32)
    o = ob["opacity"]

    def xy(p):
        return (int(round((p[0] + pad) * os)), int(round((p[1] + pad) * os)))

    if ob["kind"] in ("speck", "smear"):
        cv2.ellipse(m, xy(ob["centre"]),
                    (max(1, int(ob["radius"] * os)), max(1, int(ob["radius"] * ob["aspect"] * os))),
                    ob["angle"], 0, 360, o, -1, cv2.LINE_AA)
    elif ob["kind"] == "bubble":
        r = max(2, int(ob["radius"] * os))
        cv2.circle(m, xy(ob["centre"]), r, o, -1, cv2.LINE_AA)
        inner = max(1, int(r * (1 - ob["rim_frac"])))
        cv2.circle(m, xy(ob["centre"]), inner, 0.0, -1, cv2.LINE_AA)   # the bright centre inside the rim
    elif ob["kind"] == "fibre":
        a, L, bend = ob["angle_rad"], ob["length"], ob["bend"]
        s = np.linspace(-L / 2, L / 2, 60)
        x = ob["centre"][0] + s * math.cos(a) - bend * s * s * math.sin(a)
        y = ob["centre"][1] + s * math.sin(a) + bend * s * s * math.cos(a)
        q = np.stack([(x + pad) * os, (y + pad) * os], 1).astype(np.int32)
        cv2.polylines(m, [q], False, o, max(1, int(ob["width"] * os)), cv2.LINE_AA)
    else:  # edge: a half plane coming in from one side, slightly tilted
        # `depth` is a distance from the *camera* frame's border, the way sample() sets it, so it needs the
        # same `+ pad` that xy() gives every other kind. Without it the painted edge sat `pad` px further
        # out than coverage() said, and the truth asked the reader to drop bar sets the image still lit.
        d, side = (ob["depth"] + pad) * os, ob["side"]
        t = math.radians(ob["tilt_deg"])
        big = 4 * max(Wp, Hp)
        if side in (0, 1):                                   # from the left / right
            x = d if side == 0 else Wp - d
            pts = [(x + big * math.tan(t), -big), (x - big * math.tan(t), big)]
            poly = [pts[0], pts[1], (-big if side == 0 else big + Wp, big), (-big if side == 0 else big + Wp, -big)]
        else:                                                # from the top / bottom
            y = d if side == 2 else Hp - d
            pts = [(-big, y + big * math.tan(t)), (big, y - big * math.tan(t))]
            poly = [pts[0], pts[1], (big, -big if side == 2 else big + Hp), (-big, -big if side == 2 else big + Hp)]
        cv2.fillPoly(m, [np.array(poly, np.int32)], o, cv2.LINE_AA)

    if ob.get("soft_px", 0) > 0:
        k = int(ob["soft_px"] * os) | 1
        if k >= 3:
            m = cv2.GaussianBlur(m, (k, k), 0)
    return np.clip(m, 0, 1)


def paint(opt: np.ndarray, ob: dict, cam: R.Camera, pad: int) -> np.ndarray:
    """Multiply the obstruction into the transmission, before the blur. Called from the generators."""
    m = mask_for(ob, cam, pad, OS)
    if m.shape != opt.shape:                                  # defensive: the canvas is the authority
        m = cv2.resize(m, (opt.shape[1], opt.shape[0]), interpolation=cv2.INTER_AREA)
    return opt * (1 - m)                                      # a bubble's bright centre is already 0 in the mask


# ------------------------------------------------------------------------------------------------
# what it covers, and what the truth becomes
# ------------------------------------------------------------------------------------------------

def coverage(ob: dict, cam: R.Camera) -> dict[str, float]:
    """"G{g}E{e}{tag}" -> the share of that bar set's sampled region the obstruction blocks, for every set
    that is in frame and touched at all. Measured at camera resolution, which is what a reader sees."""
    m = mask_for(ob, cam, 0, 1)
    out = {}
    for (g, e, tag), q in bar_polys(cam, measured=True).items():
        if not _in_frame(q, cam):
            continue
        x0, y0 = np.floor(q.min(0)).astype(int)
        x1, y1 = np.ceil(q.max(0)).astype(int) + 1
        x0, y0 = max(x0, 0), max(y0, 0)
        x1, y1 = min(x1, cam.W), min(y1, cam.H)
        if x1 <= x0 or y1 <= y0:
            continue
        sub = np.zeros((y1 - y0, x1 - x0), np.float32)
        cv2.fillConvexPoly(sub, (q - [x0, y0]).astype(np.int32), 1.0, cv2.LINE_AA)
        a = float(sub.sum())
        if a <= 0:
            continue
        c = float((sub * m[y0:y1, x0:x1]).sum()) / a
        if c > 0.002:
            out[f"G{g}E{e}{tag}"] = round(c, 4)
    return out


def limit_under(rec: dict, cov: dict[str, float], cover_fail: float = COVER_FAIL):
    """The finest element that passes in the clear truth and whose H and V sets are both still measurable.
    Returns (limit as [group, element] or None, the keys judged unmeasurable)."""
    dead = {kk for kk, c in cov.items() if c > cover_fail}
    # (group, element) sorts coarse to fine, so the finest is the largest
    passing = [(r["group"], r["element"]) for r in rec.get("elements", [])
               if r.get("in_frame") and r.get("passes")]
    ok = [ge for ge in passing
          if f"G{ge[0]}E{ge[1]}H" not in dead and f"G{ge[0]}E{ge[1]}V" not in dead]
    return (list(max(ok)) if ok else None), dead


# ------------------------------------------------------------------------------------------------
# making the obstructed twins
# ------------------------------------------------------------------------------------------------

def _camera(rec: dict) -> R.Camera:
    p = rec["params"]
    return R.Camera(p, np.array(p["origin_um"], float))


def make_one(args) -> dict:
    src, out, seed, kinds, target, cover = args
    t0 = time.time()
    rec = json.loads(Path(src).read_text(encoding="utf-8"))
    p = dict(rec["params"])
    micro = "optics" in p
    rng = np.random.default_rng(seed)
    cam = _camera(rec)
    ob = sample(rng, cam, rec, tuple(kinds), target, tuple(cover))
    if ob is None:
        return {"image": None, "why": "no bar set in frame", "src": Path(src).stem}

    cov = coverage(ob, cam)
    lim, dead = limit_under(rec, cov)
    p["obstruction"] = ob

    if micro:
        import make_microscopy as Mi
        optics = Mi.Optics(p)
        img = Mi.render_image(p, cam, optics, rng)
        reach = optics.reach
    else:
        img = R.render_image(p, cam, rng)
        reach = 3 * p["psf_sigma_major_px"] + p["defocus_radius_px"]

    stem = "ro_" + Path(src).stem.split("_", 1)[1]
    out = Path(out)
    if p["jpeg_quality"]:
        fn = f"{stem}.jpg"
        cv2.imwrite(str(out / fn), img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, p["jpeg_quality"]])
    else:
        fn = f"{stem}.png"
        cv2.imwrite(str(out / fn), img.astype(np.uint8 if p["bits"] == 8 else np.uint16))

    new = dict(rec)
    new.update({
        "image": fn, "source_image": rec["image"], "params": p,
        "truth_limit_clear": rec["truth_limit"], "truth_limit": lim,
        "limit_hidden": lim != rec["truth_limit"],
        "obstructed": cov, "unmeasurable": sorted(dead), "cover_fail": COVER_FAIL,
        "psf_reach_px": round(reach, 1), "render_seconds": round(time.time() - t0, 1),
    })
    (out / f"{stem}.json").write_text(json.dumps(new, indent=1), encoding="utf-8")
    return {"image": fn, "kind": ob["kind"], "on": ob["on"], "clear": rec["truth_limit"], "truth": lim,
            "hidden": new["limit_hidden"], "sets_lost": len(dead), "s": new["render_seconds"]}


def main():
    ap = argparse.ArgumentParser(description="obstructed twins of the benchmark images")
    ap.add_argument("--from", dest="src", default="images_micro", help="the clean set to make twins of")
    ap.add_argument("--out", default=None, help="default: images_obstructed")
    ap.add_argument("--n", type=int, default=100)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--seed", type=int, default=20261217)
    ap.add_argument("--kinds", nargs="+", default=list(KINDS), choices=list(KINDS))
    ap.add_argument("--target", default="any", choices=("limit", "coarser", "any"),
                    help="which element to cover: the limit (the truth moves), a coarser one, or either")
    ap.add_argument("--cover", nargs=2, type=float, default=(0.05, 0.95), metavar=("LO", "HI"),
                    help="share of the targeted bar set's sampled region to block, drawn from this range")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--preview", default=None, help="one sidecar: print what would be covered, write nothing")
    ap.add_argument("--kinds-help", action="store_true")
    a = ap.parse_args()

    if a.kinds_help:
        for k in KINDS:
            print(f"  {k:8} {KIND_WHAT[k]}")
        return

    if a.preview:
        rec = json.loads(Path(a.preview).read_text(encoding="utf-8"))
        cam = _camera(rec)
        rng = np.random.default_rng(a.seed)
        ob = sample(rng, cam, rec, tuple(a.kinds), a.target, tuple(a.cover))
        if ob is None:
            raise SystemExit("no bar set in frame to obstruct")
        cov = coverage(ob, cam)
        lim, dead = limit_under(rec, cov)
        print(f"{Path(a.preview).name}: {ob['kind']} on G{ob['on'][0]}E{ob['on'][1]}{ob['on'][2]} ({KIND_WHAT[ob['kind']]})")
        print(f"  clear limit {rec['truth_limit']} -> under the obstruction {lim}"
              f"{'   (the limit is hidden)' if lim != rec['truth_limit'] else ''}")
        print(f"  bar sets touched: {len(cov)}, unmeasurable (> {COVER_FAIL:.0%} covered): {len(dead)}")
        for kk, c in sorted(cov.items(), key=lambda kv: -kv[1])[:12]:
            print(f"    {kk:10} {c:6.1%}{'  unmeasurable' if kk in dead else ''}")
        return

    src = HERE / a.src if not Path(a.src).is_absolute() else Path(a.src)
    out = Path(a.out) if a.out else HERE / "images_obstructed"
    out.mkdir(parents=True, exist_ok=True)
    srcs = sorted(src.glob("r*_[0-9][0-9][0-9][0-9].json"))[a.start:a.start + a.n]
    if not srcs:
        raise SystemExit(f"no sidecars in {src}")
    jobs = [(str(s), str(out), a.seed + i, a.kinds, a.target, a.cover) for i, s in enumerate(srcs)
            if not (out / f"ro_{s.stem.split('_', 1)[1]}.json").exists()]
    print(f"{len(jobs)} to make from {len(srcs)} sources in {src.name} -> {out.name}")
    n_hidden = 0
    with ProcessPoolExecutor(a.workers) as ex:
        for r in ex.map(make_one, jobs):
            if not r.get("image"):
                print(f"  skipped {r['src']}: {r['why']}", flush=True)
                continue
            n_hidden += bool(r["hidden"])
            print(f"{r['image']} {r['kind']:7} on G{r['on'][0]}E{r['on'][1]}{r['on'][2]} "
                  f"clear {r['clear']} -> {r['truth']}{'  hidden' if r['hidden'] else ''} "
                  f"({r['sets_lost']} sets lost, {r['s']} s)", flush=True)
    print(f"\n{n_hidden} of {len(jobs)} moved the limit")


if __name__ == "__main__":
    main()
