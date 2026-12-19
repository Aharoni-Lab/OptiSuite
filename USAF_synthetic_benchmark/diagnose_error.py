"""
Where a reader's contrast error actually comes from: geometry, noise, or the model.

The benchmark's truth is analytic, not measured off the pixels: `make_microscopy.contrast_fn` builds the
noiseless 1-D profile of three bars seen through the optics kernel taken at the bar set's center, fits the
bar pattern's phase to it, and samples it at the 3 bar and 2 gap centers, averaging over the pixel's own
area. So the error a reader makes against that number splits into three parts that can be measured apart:

  geometry   the reader samples in slightly the wrong places -- its bar set sits off by a fraction of a
             line width, is a little too wide or narrow, or is slightly rotated. Evaluate the truth's OWN
             profile at the reader's sample points instead of its own, and the change is this term exactly.
             No rendering and no noise are involved, so nothing else can leak into it.
  noise      shot and read noise, which the truth does not have. Re-render each image twice from its stored
             parameters, once as the sensor really is and once with the sensor made noiseless, and read
             both: what the error loses between them is this term.
  the rest   what neither explains -- for the forward model, its Gaussian-mixture LSF standing in for the
             real kernel, one kernel standing for a whole bar set, the 1-D assumption, and interpolation.

The three are reported as RMS contrast points on the bar sets that decide a reading (the truth puts them
between 10 % and 30 %), and separately over all of them.

    python diagnose_error.py --images images_micro --n 24 --workers 4
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
from pathlib import Path

for _v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ.setdefault(_v, "1")

import numpy as np
from scipy.special import erf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / "USAF_registration_method"))

import make_microscopy as MM            # noqa: E402
import make_realistic as R              # noqa: E402

OS_ = MM.OS


# ------------------------------------------------------------------------------------------------------
# the truth's own profile, reopened so it can be sampled somewhere else
# ------------------------------------------------------------------------------------------------------

def truth_profile(p, cam, optics, rect, tag):
    """Rebuild one bar set's truth profile. Returns (level, mu, w_px, gh, center_px).

    `level(x)` is the stored truth's own sampler: the digital number the generator would write for a pixel
    centerd x image-px along the bar normal from the fitted pattern center. This is lifted from
    make_microscopy.contrast_fn -- keep the two in step if that changes.
    """
    w_um = (rect.x1 - rect.x0) / 5.0 if tag == "V" else (rect.y1 - rect.y0) / 5.0
    co = np.array([(rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2])
    n_o = np.array([1.0, 0.0]) if tag == "V" else np.array([0.0, 1.0])
    J = cam.jacobian(co)
    g = np.linalg.inv(J).T @ n_o
    gn = float(np.linalg.norm(g))
    gh = g / gn
    w = w_um / gn
    r_o = p["pixel_um"] / OS_
    s = math.sqrt((r_o ** 2 / 4) / gn ** 2)
    cc = cam.forward([co])[0]
    k = optics.kernel_at(cc)
    hk = k.shape[0] // 2
    iy, ix = np.mgrid[-hk:hk + 1, -hk:hk + 1] / OS_
    d = (ix * gh[0] + iy * gh[1]).ravel()
    kw = k.ravel()
    mu = float(kw @ d)
    dt = min(0.02, w / 40)
    half = 3 * w + 5 * s + optics.reach + 2
    t = np.arange(-half, half + dt / 2, dt)
    box = np.zeros_like(t)
    for c in (-2 * w, 0.0, 2 * w):
        a, b = c - w / 2, c + w / 2
        box += 0.5 * (erf((b - t) / (math.sqrt(2) * s)) - erf((a - t) / (math.sqrt(2) * s)))
    nb = int(math.ceil((np.abs(d).max() + dt) / dt))
    lsf = np.bincount(np.rint(d / dt).astype(int) + nb, weights=kw, minlength=2 * nb + 1)
    prof = np.convolve(box, lsf, mode="full")[nb:nb + len(box)]
    offs = [((i + 0.5) / OS_ - 0.5, (j + 0.5) / OS_ - 0.5) for i in range(OS_) for j in range(OS_)]
    proj = [ox * gh[0] + oy * gh[1] for ox, oy in offs]
    G, F = float(optics.gain(*cc)), p["floor"]
    dark = p["polarity"] == "dark-bars"
    pat = np.where(np.abs(t) <= 2.5 * w, np.where((np.abs(t) + w / 2) % (2 * w) < w, 1.0, -1.0), 0.0)
    pat[np.abs(t) <= 2.5 * w] -= pat[np.abs(t) <= 2.5 * w].mean()
    n = int(round(w / dt))
    cand = np.arange(int(round(mu / dt)) - n, int(round(mu / dt)) + n + 1)
    sc = [float(np.dot(np.roll(pat, j), prof)) for j in cand]
    mu = float(cand[int(np.argmax(sc))] * dt)

    def level(x0):
        v = float(np.mean(np.interp([x0 + q for q in proj], t, prof)))
        T = 1 - v if dark else v
        return min(F + G * T, p["full_scale"])

    return level, mu, w, gh, cc, dark


def contrast_at(level, mu, w, dark, shift=0.0, w_eff=None):
    """The truth's own Michelson contrast, but sampled `shift` px off and with line width `w_eff`."""
    w_eff = w if w_eff is None else w_eff
    ib = np.mean([level(mu + shift + c * w_eff) for c in (-2.0, 0.0, 2.0)])
    ig = np.mean([level(mu + shift + c * w_eff) for c in (-1.0, 1.0)])
    if ib + ig <= 0:
        return float("nan")
    con = (ib - ig) / (ib + ig)
    return float(-con if dark else con)


# ------------------------------------------------------------------------------------------------------
# one image
# ------------------------------------------------------------------------------------------------------

_TPL = None


def init():
    global _TPL
    if _TPL is None:
        import warnings
        warnings.filterwarnings("ignore")
        import usaf_registration_reader as RR
        _TPL = RR.Template()


def render_pair(rec, scratch: Path):
    """The image as its sensor really is, and the same image with the sensor made noiseless.

    Both are rendered here from the stored parameters with the same seed, so the dirt falls in the same
    places and the pair differs by nothing but shot and read noise.
    """
    import cv2
    p = rec["params"]
    optics = MM.Optics(p)
    cam = R.Camera(p, np.array(p["origin_um"]))
    stem = Path(rec["image"]).stem
    out = {}
    q = p.get("jpeg_quality")
    for kind, pp in (("noisy", p),
                     ("clean", {**p, "full_well_e": 1e12, "read_noise_dn": 0.0, "hot_pixels": 0})):
        f = scratch / f"{stem}_{kind}{'.jpg' if q else '.png'}"
        if not f.exists():
            img = MM.render_image(pp, cam, optics, np.random.default_rng(int(rec["seed"])))
            if q:        # the same compression on both, or its losses would land in the noise term
                cv2.imwrite(str(f), img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
            else:
                cv2.imwrite(str(f), img.astype(np.uint8 if p["bits"] == 8 else np.uint16))
        out[kind] = f
    return out, p, cam, optics


def read_sets(path: Path):
    """Read one image and return, per bar set, the reader's geometry and its two contrasts."""
    import usaf_registration_reader as RR
    res, pf, _ = RR.read_usaf(path, _TPL, plots=False, verbose=False, forward_model=True, return_fit=True)
    reg = (res["pixel_size_um_from_fit"], res["polarity"], res["bar_sets_matched"])
    rows = {(r["group"], r["element"]): r for r in res["rows"]} if "rows" in res else {}
    if not rows:
        rows = {(r["group"], r["element"]): r for r in res.get("elements", [])}
    out = {}
    for v in pf.fits.values():
        if v.how != "matched":
            continue
        bs = v.bs
        corners = RR.apply(v.M, RR.rect_corners(bs.box))
        e_t = np.array([1.0, 0.0]) if bs.tag == "V" else np.array([0.0, 1.0])
        r = rows.get((bs.group, bs.element), {})
        out[(bs.group, bs.element, bs.tag)] = {
            "center": corners.mean(0),
            "step": v.M[:2, :2] @ (bs.w_t * e_t),      # image-px vector of one line width, as the reader steps
            "measured": r.get(f"contrast_{bs.tag}", float("nan")),
            "model": r.get(f"model_contrast_{bs.tag}", float("nan")),
            "blend": r.get(f"blend_contrast_{bs.tag}", float("nan")),
        }
    return out, reg


def one(args):
    name, images, scratch = args
    init()
    rec = json.loads((images / f"{Path(name).stem}.json").read_text(encoding="utf-8"))
    paths, p, cam, optics = render_pair(rec, scratch)
    rects = {(e.group, e.element): e for e in R.SCORED}
    truth = {(e["group"], e["element"]): e for e in rec["elements"] if e["in_frame"]}
    read = {k: read_sets(v) for k, v in paths.items()}
    got = {k: v[0] for k, v in read.items()}
    # the two twins are the same scene; if the reader locked onto a different nesting level or polarity on
    # one of them, every contrast it reports is for different bars and the pair says nothing about noise
    agree = read["noisy"][1] == read["clean"][1]
    rows = []
    for (g, el, tag), rd in got["noisy"].items():
        te = truth.get((g, el))
        if te is None or (g, el) not in rects:
            continue
        c_true = te[f"contrast_{tag}"]
        w_true_px = te[f"line_width_px_{tag}"]
        rect = rects[(g, el)].h_lines if tag == "H" else rects[(g, el)].v_lines
        try:
            level, mu, w, gh, cc, dark = truth_profile(p, cam, optics, rect, tag)
        except Exception:
            continue
        # where the reader put this bar set, against where the truth has it, along the bar normal
        shift = float((rd["center"] - cc) @ gh) - mu
        w_eff = float(rd["step"] @ gh)                       # its line width projected on the true normal
        ang = math.degrees(math.atan2(float(rd["step"][0] * gh[1] - rd["step"][1] * gh[0]),
                                      float(rd["step"] @ gh)))
        c_geom = contrast_at(level, mu, w, dark, shift=shift, w_eff=w_eff)
        rows.append({
            "image": name, "g": g, "e": el, "tag": tag, "w_px": w_true_px, "twins_agree": bool(agree),
            "c_true": c_true, "c_geom": c_geom,
            "shift_lw": shift / w if w else float("nan"),
            "dw_rel": (w_eff / w - 1.0) if w else float("nan"), "angle_deg": ang,
            "meas_noisy": rd["measured"], "model_noisy": rd["model"], "blend_noisy": rd["blend"],
            "meas_clean": got["clean"].get((g, el, tag), {}).get("measured", float("nan")),
            "model_clean": got["clean"].get((g, el, tag), {}).get("model", float("nan")),
            "blend_clean": got["clean"].get((g, el, tag), {}).get("blend", float("nan")),
        })
    return name, rows


# ------------------------------------------------------------------------------------------------------
# reporting
# ------------------------------------------------------------------------------------------------------

def _f(x):
    """Contrasts come back as None when a reader had nothing to say; treat that as missing, not as zero."""
    return float("nan") if x is None else float(x)


def rms(v):
    v = np.asarray([x for x in v if np.isfinite(x)], float)
    return float(np.sqrt(np.mean(v ** 2))) * 100 if len(v) else float("nan")


def med(v):
    v = np.asarray([x for x in v if np.isfinite(x)], float)
    return float(np.median(v)) if len(v) else float("nan")


def mabs(v):
    """Median absolute error, in contrast points.

    The headline rather than RMS: one image in thirty where the reader locked onto the wrong nesting level
    puts 46 points into an RMS and drowns out everything the decomposition is meant to show.
    """
    v = np.asarray([abs(x) for x in v if np.isfinite(x)], float)
    return float(np.median(v)) * 100 if len(v) else float("nan")


def report(rows, title, keep):
    sel = [r for r in rows if keep(r)]
    if not sel:
        print(f"\n{title}: no bar sets")
        return
    ok = [r for r in sel if r.get("twins_agree", True)]
    drop = len(sel) - len(ok)
    print(f"\n{title} -- {len(sel)} bar sets"
          + (f" ({drop} set aside: the two twins registered differently)" if drop else ""))
    print(f"{'estimator':<14} {'total':>7} {'geometry':>9} {'noise':>7} {'the rest':>9}   "
          f"{'(RMS total)':>12}")
    for est in ("meas", "model", "blend"):
        total = [_f(r[f"{est}_noisy"]) - r["c_true"] for r in sel]
        geom = [_f(r["c_geom"]) - r["c_true"] for r in sel]
        noise = [_f(r[f"{est}_noisy"]) - _f(r[f"{est}_clean"]) for r in ok]
        rest = [_f(r[f"{est}_clean"]) - _f(r["c_geom"]) for r in ok]
        name = {"meas": "measured", "model": "forward model", "blend": "blended"}[est]
        print(f"{name:<14} {mabs(total):7.2f} {mabs(geom):9.2f} {mabs(noise):7.2f} {mabs(rest):9.2f}   "
              f"{rms(total):12.2f}")
    print(f"   median absolute contrast points; geometry is the same for all three "
          f"(it is the truth re-sampled)")
    print(f"   the reader's bar sets sit "
          f"{med([abs(r['shift_lw']) for r in sel]):.3f} line widths off in phase, "
          f"{100 * med([abs(r['dw_rel']) for r in sel]):.2f} % off in line width, "
          f"{med([abs(r['angle_deg']) for r in sel]):.3f} deg off in angle (medians)")


def report_all(rows):
    report(rows, "On the bar sets that decide a reading (truth 10-30 %)",
           lambda r: 0.10 <= r["c_true"] <= 0.30)
    report(rows, "On every bar set in frame", lambda r: True)
    for lo, hi in ((0.0, 1.0), (1.0, 1.25), (1.25, 2.0), (2.0, 4.0), (4.0, 1e9)):
        report(rows, f"Lines {lo:g} to {hi:g} px wide" if hi < 1e8 else f"Lines over {lo:g} px wide",
               lambda r, lo=lo, hi=hi: lo <= r["w_px"] < hi)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--images", default="images_micro")
    ap.add_argument("--n", type=int, default=24)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--scratch", type=Path,
                    default=Path(os.environ.get("TEMP", "/tmp")) / "usaf_diag")
    ap.add_argument("--out", type=Path, default=None)
    ap.add_argument("--from-rows", type=Path, default=None,
                    help="re-report rows written earlier by --out, without rendering or reading anything")
    a = ap.parse_args()

    if a.from_rows:
        report_all(json.loads(a.from_rows.read_text(encoding="utf-8")))
        return

    images = HERE / a.images
    a.scratch.mkdir(parents=True, exist_ok=True)
    names = sorted(q.name for q in images.iterdir() if q.suffix.lower() in (".png", ".jpg"))[:a.n]
    print(f"{len(names)} images of {a.images}; rendering each twice (as the sensor is, and noiseless) "
          f"and reading both", flush=True)

    rows = []
    if a.workers > 1:
        from concurrent.futures import ProcessPoolExecutor, as_completed
        with ProcessPoolExecutor(max_workers=a.workers, initializer=init) as ex:
            futs = [ex.submit(one, (n, images, a.scratch)) for n in names]
            for i, f in enumerate(as_completed(futs), 1):
                nm, rr = f.result()
                rows += rr
                print(f"  [{i}/{len(names)}] {nm}: {len(rr)} bar sets", flush=True)
    else:
        for i, n in enumerate(names, 1):
            nm, rr = one((n, images, a.scratch))
            rows += rr
            print(f"  [{i}/{len(names)}] {nm}: {len(rr)} bar sets", flush=True)

    if a.out:
        a.out.write_text(json.dumps(rows, indent=1, default=float), encoding="utf-8")
    report_all(rows)


if __name__ == "__main__":
    main()
