"""
One analysis picture per image, and a gallery page per set, from the readers' saved outputs and the truth.

Each picture (runs/<set>/report/<image>.jpg) shows:
  * top: each reader's overlay of the image: a box on every bar set it measured (green passes, red fails, blue
    the limit it reports; gray for elements it stepped over) and the scan line through each set in yellow;
  * bottom left: the registration reader's pixel-level close-up of its limit and the elements around it, with
    the scan lines and the bar (cyan) and gap (magenta) sample points;
  * bottom right: contrast against spatial frequency, the truth for H and V lines and what each reader
    measured, with the 20 % line and where the truth and each reader put the limit;
  * the title: the image's settings and the three answers.

runs/<set>/report/index.html lists every image, worst errors first, with its picture.
Also writes results/<set>/sample_sheet.jpg (16 images spread over the set). `--examples N` also copies N chosen pictures to results/<set>/examples/ (small enough to commit).

Usage:
    python make_report_images.py images
    python make_report_images.py images_micro --examples 8
"""
from __future__ import annotations

import argparse
import html
import sys
import json
import math
import shutil
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import models as M                                           # noqa: E402

# the tables carry µm, ° and cos⁴: a Windows console is cp1252 by default and would die on them
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def slug(name: str) -> str:
    """A model name as a folder name, the same way run_models.py writes it."""
    return name.replace(":", "_")


def colour(rd: str) -> str:
    m = M.REGISTRY.get(rd)
    return m.color if m else "tab:gray"


def lpmm(g, e):
    return 2 ** (g + (e - 1) / 6)


def ge(s):
    return f"G{s[0]}E{s[1]}" if s else "none"


def kk(s):
    return None if s is None else 6 * s[0] + s[1] - 1


def load(set_, runs_dir: Path):
    # rs_ / rm_ / ro_ / cs_, whichever set this is: every sidecar in it that carries a truth
    truth = {}
    for j in sorted((HERE / set_).glob("*.json")):
        d = json.loads(j.read_text(encoding="utf-8"))
        if "truth_limit" in d and "elements" in d:
            truth[d["image"]] = d
    runs = {}
    for line in (runs_dir / "results.jsonl").read_text(encoding="utf-8").splitlines():
        if line.strip():
            r = json.loads(line)
            runs.setdefault(r["image"], {})[r["reader"]] = r
    return truth, runs


def models_in(runs) -> list[str]:
    """The models this run holds, in the registry's order."""
    seen = {rd for per in runs.values() for rd in per}
    return [n for n in M.names() if n in seen] + sorted(seen - set(M.names()))


def answer(r):
    if r is None:
        return None, "not run"
    if "error" in r:
        return None, "crash"
    return r.get("result"), ge(r.get("result"))


def settings(d):
    p = d["params"]
    s = (f"{p['width']}×{p['height']}, {p['bits']}-bit{' JPEG' if p['jpeg_quality'] else ''}, {p['pixel_um']:.2f} µm/px, "
         f"{p['rotation_deg']:.0f}°{' mirrored' if p['mirrored'] else ''}, {p['polarity']}")
    if "optics" in p:
        o = p["optics"]
        s += (f"\nAiry {o['airy_radius_px']:.1f} px; waves: defocus {o['W020_defocus']:+.2f}, spherical {o['W040_spherical']:+.2f}, "
              f"coma {o['W131_coma']:.2f}, astig. {o['W222_astigmatism']:.2f}, field curv. {o['W220_field_curvature']:+.2f}"
              f"{'; cat-eye vignetting' if o['stop_radius'] else ''}; {'white' if len(o['wavelengths_um']) > 1 else 'one-color'} light")
    else:
        s += (f"\nblur σ {p['psf_sigma_major_px']:.1f}/{p['psf_sigma_minor_px']:.1f} px"
              f"{', defocus disk %.1f px' % p['defocus_radius_px'] if p['defocus_radius_px'] else ''}, "
              f"distortion k1 {p['distortion_k1']:+.3f}")
    return s


def show(ax, path, title, color="black"):
    ax.set_axis_off()
    ax.set_title(title, fontsize=11, color=color, loc="left")
    if path is not None and path.exists():
        ax.imshow(plt.imread(str(path)))
    else:
        ax.text(0.5, 0.5, "no picture (no answer / crash)", ha="center", va="center", transform=ax.transAxes, color="0.4")


def one(args):
    set_, name, d, rr, mods, runs_dir = args
    stem = name.rsplit(".", 1)[0]
    R = Path(runs_dir)
    out = R / "report" / f"{stem}.jpg"
    t = d["truth_limit"]
    fig = plt.figure(figsize=(18, 12.5), dpi=80)
    gs = fig.add_gridspec(2, 2, height_ratios=[1.15, 1], hspace=0.12, wspace=0.05)

    def model_err(rd):
        res, _ = answer(rr.get(rd))
        # t is None where an obstruction left nothing measurable: no error in elements to speak of
        return None if (res is None or t is None) else kk(res) - kk(t)

    # top: the overlay of each model that draws one (two fit); any others are named in the title
    drawn = [rd for rd in mods if M.REGISTRY.get(rd) and M.REGISTRY[rd].overlay][:2]
    for i, rd in enumerate(drawn):
        res, txt = answer(rr.get(rd))
        err = model_err(rd)
        mark = ("" if res is None else " ✓" if err == 0 else
                # the obstruction left nothing measurable, so any answer is unsupported but not off by N
                " (nothing measurable left)" if err is None else f" ({err:+d} elements)")
        pic = M.REGISTRY[rd].overlay(R / slug(rd) / stem, stem)
        show(fig.add_subplot(gs[0, i]), pic, f"{M.label(rd)}: {txt}{mark}",
             "darkgreen" if err == 0 else ("darkred" if res is not None or txt == "crash" else "0.3"))
    if "reg" in mods:
        show(fig.add_subplot(gs[1, 0]), R / "reg" / stem / f"{stem}_registration_scan_zoom.jpg",
             "Registration: close-up at its limit\nscan lines: bars cyan, gaps magenta")

    ax = fig.add_subplot(gs[1, 1])
    el = [e for e in d["elements"] if e["in_frame"]]
    f = np.array([lpmm(e["group"], e["element"]) for e in el])
    ax.plot(f, [100 * e["contrast_H"] for e in el], "-", color="0.25", lw=2, label="truth, H lines")
    ax.plot(f, [100 * e["contrast_V"] for e in el], "--", color="0.25", lw=2, label="truth, V lines")
    for rd in mods:
        r = rr.get(rd)
        if not r or "contrast" not in r:
            continue
        pts = []
        for e in el:
            c = r["contrast"].get(f"{e['group']}:{e['element']}")
            if not c or None in c or any(isinstance(v, float) and math.isnan(v) for v in c):
                continue
            tt = (e["contrast_H"], e["contrast_V"])
            if M.REGISTRY.get(rd) and M.REGISTRY[rd].axes == "image" and \
                    abs(c[0] - tt[1]) + abs(c[1] - tt[0]) < abs(c[0] - tt[0]) + abs(c[1] - tt[1]):
                c = c[::-1]                                   # it names H/V by the image axes, not the bars
            pts.append((lpmm(e["group"], e["element"]), 100 * c[0], 100 * c[1]))
        if pts:
            a = np.array(pts)
            ax.plot(a[:, 0], a[:, 1], "o", ms=5, mfc="none", color=colour(rd), label=f"{M.label(rd)}, H")
            ax.plot(a[:, 0], a[:, 2], "s", ms=4, color=colour(rd), alpha=0.7, label=f"{M.label(rd)}, V")
    ax.axhline(20, color="crimson", lw=1, ls=":")
    if t is not None:   # nothing to mark when an obstruction left no measurable element at all
        ax.axvline(lpmm(*t), color="0.25", lw=6, alpha=0.25, label=f"truth limit {ge(t)}")
    for rd in mods:
        res, _ = answer(rr.get(rd))
        if res:
            ax.axvline(lpmm(*res), color=colour(rd), lw=1.5, label=f"{M.label(rd)} limit {ge(res)}")
    ax.set_xscale("log", base=2)
    ax.set_xlabel("spatial frequency, lp/mm")
    ax.set_ylabel("Michelson contrast, %")
    ax.set_ylim(-10, 105)
    ax.grid(alpha=0.3, which="both")
    ax.legend(fontsize=8.5, ncol=2, loc="lower left")
    ax.set_title("Contrast per element: truth and measured", fontsize=11, loc="left")
    said = []
    for rd in mods:
        _, txt = answer(rr.get(rd))
        e = model_err(rd)
        said.append(f"{rd} {txt}" + (" ✓" if e == 0 else "" if e is None else f" ({e:+d})"))
    fig.suptitle(f"{name}   truth {ge(t)}   ·   " + "   ·   ".join(said)
                 + f"\n{settings(d)}", fontsize=12, x=0.01, ha="left", y=0.995)
    fig.savefig(out, dpi=80, pil_kwargs={"quality": 80})
    plt.close(fig)
    return name


def sample_sheet(set_, truth, runs, err, mods, out, n=16):
    """A sheet of 16 images spread evenly over the set, with the truth and every model's answer."""
    import cv2
    names = sorted(truth)[:: max(1, len(truth) // n)][:n]
    fig, axs = plt.subplots(4, 4, figsize=(16, 13), dpi=80)
    for ax, nm in zip(axs.ravel(), names):
        im = cv2.imread(str(HERE / set_ / nm), cv2.IMREAD_UNCHANGED).astype(float)
        lo, hi = np.percentile(im, (0.5, 99.5))
        ax.imshow(np.clip((im - lo) / max(hi - lo, 1e-9), 0, 1), cmap="gray", interpolation="lanczos")
        parts = []
        for rd in mods:
            e = err(nm, rd)
            _, txt = answer(runs.get(nm, {}).get(rd))
            parts.append(f"{rd} {txt}" + (" ✓" if e == 0 else "" if e is None else f" ({e:+d})"))
        ax.set_title(f"{nm.rsplit('.', 1)[0]}  truth {ge(truth[nm]['truth_limit'])}\n" + " · ".join(parts), fontsize=10)
        ax.axis("off")
    fig.tight_layout()
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, pil_kwargs={"quality": 85})
    plt.close(fig)
    print("wrote", out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", nargs="?", default="images")
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--examples", type=int, default=0)
    ap.add_argument("--limit", type=int, default=None, help="only the first N images (a quick check)")
    ap.add_argument("--runs", type=Path, default=None,
                    help="where results.jsonl is (default runs/<set>; a hinted run is runs/<set>/hints-...)")
    a = ap.parse_args()
    runs_dir = (a.runs or HERE / "runs" / a.set).resolve()
    truth, runs = load(a.set, runs_dir)
    if a.limit:
        truth = {n: truth[n] for n in sorted(truth)[: a.limit]}
    mods = models_in(runs)
    if not mods:
        raise SystemExit(f"no results in {runs_dir / 'results.jsonl'}")
    print(f"{len(truth)} images, models: {', '.join(mods)}", flush=True)
    rep = runs_dir / "report"
    rep.mkdir(parents=True, exist_ok=True)
    jobs = [(a.set, n, d, runs.get(n, {}), mods, str(runs_dir)) for n, d in truth.items()]
    with ProcessPoolExecutor(a.workers) as ex:
        for i, _ in enumerate(ex.map(one, jobs, chunksize=4), 1):
            if i % 100 == 0:
                print(i, flush=True)

    def err(n, rd):
        res, txt = answer(runs.get(n, {}).get(rd))
        tl = truth[n]["truth_limit"]
        # an obstruction can leave nothing measurable: no truth limit, so no error in elements
        if res is None or tl is None:
            return None
        return kk(res) - kk(tl)

    def badness(n):
        return max(99 if err(n, rd) is None else abs(err(n, rd)) for rd in mods)

    rows = sorted(truth, key=lambda n: (-badness(n), n))
    H = ["<!doctype html><meta charset=utf-8><title>USAF benchmark: " + a.set + "</title>",
         "<style>body{font:14px sans-serif;margin:20px}td{padding:3px 8px;border-bottom:1px solid #ddd}"
         ".ok{color:#070}.bad{color:#b00}img{width:360px}</style>",
         f"<h1>{a.set}: {len(rows)} images, worst first</h1><table><tr><th>image</th><th>truth</th>"
         + "".join(f"<th>{html.escape(M.label(rd))}</th>" for rd in mods) + "<th>picture</th></tr>"]
    for n in rows:
        cells = []
        for rd in mods:
            e = err(n, rd)
            _, txt = answer(runs.get(n, {}).get(rd))
            cells.append(f"<td class={'ok' if e == 0 else 'bad'}>{html.escape(txt)}{'' if e in (None, 0) else f' ({e:+d})'}</td>")
        stem = n.rsplit(".", 1)[0]
        H.append(f"<tr><td>{n}</td><td>{ge(truth[n]['truth_limit'])}</td>{''.join(cells)}"
                 f"<td><a href='{stem}.jpg'><img loading=lazy src='{stem}.jpg'></a></td></tr>")
    (rep / "index.html").write_text("\n".join(H) + "</table>", encoding="utf-8")
    print("wrote", rep / "index.html")

    # the committed sheet is the whole set's; a partial or hinted run keeps its own beside the report
    whole = runs_dir == (HERE / "runs" / a.set).resolve() and not a.limit
    sheet = (HERE / "results" / a.set / "sample_sheet.jpg") if whole else runs_dir / "sample_sheet.jpg"
    sample_sheet(a.set, truth, runs, err, mods, sheet)

    if a.examples:
        ex_dir = HERE / "results" / a.set / "examples"
        ex_dir.mkdir(parents=True, exist_ok=True)
        for f in ex_dir.glob("*.jpg"):
            f.unlink()
        a_, b_ = (mods + mods)[:2]                           # the first two models, or one model twice
        # the two readers under development, not every reader scored: with the branch readers in the
        # run almost nothing is exact for all of them, which would empty the "both right" half
        both_ok = [n for n in rows if all(err(n, rd) == 0 for rd in (a_, b_))]
        reg_bad = [n for n in rows if err(n, a_) != 0]
        mf_bad = [n for n in rows if err(n, b_) != 0 and err(n, a_) == 0]
        def spread(lst, k):                                  # k picks spread over the list, not its head
            return lst[:: max(1, len(lst) // max(1, k))][:k]
        pick = spread(both_ok, a.examples // 2)
        pick += spread(reg_bad, a.examples // 4)
        pick += spread(mf_bad, a.examples - len(pick))
        for n in pick:
            shutil.copy(rep / f"{n.rsplit('.', 1)[0]}.jpg", ex_dir)
        print("examples:", pick)


if __name__ == "__main__":
    main()
