"""
Score runs/<set>/results.jsonl against the truth in <set>/*.json and write results/<set>/summary.md and
results/<set>/scores.csv (one row per image). <set> is images (Gaussian blur) or images_micro (aberrated optics).

    python score.py                  # images
    python score.py images_micro
    python score.py images_micro --runs runs/images_micro/hints-pixel-size

Error = reader's element index - truth's (6 elements = 1 group; negative = the reader says coarser than the truth).
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import sys
from collections import defaultdict
from itertools import combinations
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import faults as F
import models as M                                             # noqa: E402

# the tables carry µm, ° and cos⁴: a Windows console is cp1252 by default and would die on them
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

_ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
_ap.add_argument("set", nargs="?", default="images",
                 help="images, images_micro, images_obstructed or images_cases")
_ap.add_argument("--runs", type=Path, default=None,
                 help="where results.jsonl is (default runs/<set>; a hinted run is runs/<set>/hints-...)")
_ap.add_argument("--out", type=Path, default=None, help="default results/<set>")
_A = _ap.parse_args()

SET = _A.set
IMG = HERE / SET
RUNS = (_A.runs or HERE / "runs" / SET).resolve()
OUT = (_A.out or HERE / "results" / SET).resolve()
# the obstructed twins are re-renders of the microscopy set, so they carry its optics and read the same way
OBSTRUCTED = SET == "images_obstructed"
CASES = SET == "images_cases"
MICRO = SET in ("images_micro", "images_obstructed")

#: models that name H/V by the image's axes, not the bars' own (their two directions may need swapping)
BY_IMAGE_AXES = {n for n, m in M.REGISTRY.items() if m.axes == "image"}


def k(ge):
    return None if ge is None else 6 * ge[0] + ge[1] - 1


def ge_name(ge):
    return f"G{ge[0]}E{ge[1]}" if ge else "none"


def load():
    if not IMG.is_dir():
        raise SystemExit(f"{IMG} does not exist: generate the set first (make_realistic.py / make_microscopy.py)")
    jsonl = RUNS / "results.jsonl"
    if not jsonl.exists():
        raise SystemExit(f"{jsonl} does not exist: run run_models.py first")
    truth = {}
    for j in sorted(IMG.glob("*.json")):   # rs_ / rm_ / ro_ / cs_, whichever set this is
        d = json.loads(j.read_text(encoding="utf-8"))
        if "truth_limit" in d and "elements" in d:
            truth[d["image"]] = d
    runs = defaultdict(dict)
    for line in (RUNS / "results.jsonl").read_text(encoding="utf-8").splitlines():
        if line.strip():
            r = json.loads(line)
            runs[r["image"]][r["reader"]] = r
    return truth, runs


def factors_micro(d):
    p, o = d["params"], d["params"]["optics"]
    rot = p["rotation_deg"] % 90
    lim = next((r for r in d["elements"] if [r["group"], r["element"]] == d["truth_limit"]), None)
    lw = min(lim["line_width_px_H"], lim["line_width_px_V"]) if lim else None
    terms = {"spherical": abs(o["W040_spherical"]), "coma": o["W131_coma"], "astigmatism": o["W222_astigmatism"],
             "field curvature": abs(o["W220_field_curvature"]), "defocus": abs(o["W020_defocus"])}
    big = max(terms, key=terms.get)
    ra = o["airy_radius_px"]
    return {
        "Airy radius (diffraction)": "< 1.5 px" if ra < 1.5 else ("1.5–4 px" if ra < 4 else "≥ 4 px"),
        "Line width at the limit": "no limit left" if lw is None else
        ("< 2 px" if lw < 2 else ("2–4 px" if lw < 4 else "≥ 4 px")),
        "Largest aberration": f"{big}" if terms[big] >= 0.25 else "none ≥ ¼ wave",
        "Field curvature (edge, waves)": "< ½" if abs(o["W220_field_curvature"]) < 0.5 else ("½–1" if abs(o["W220_field_curvature"]) < 1 else "≥ 1"),
        "Astigmatism (edge, waves)": "< ½" if o["W222_astigmatism"] < 0.5 else "≥ ½",
        "Coma (edge, waves)": "< ½" if o["W131_coma"] < 0.5 else "≥ ½",
        "Spherical (waves)": "< ½" if abs(o["W040_spherical"]) < 0.5 else "≥ ½",
        "Mechanical vignetting": "yes" if o["stop_radius"] else "no",
        "Light": "white" if len(o["wavelengths_um"]) > 1 else "one color",
        "Rotation": "within 10° of square" if min(rot, 90 - rot) <= 10 else "oblique",
        "Mirrored": "yes" if p["mirrored"] else "no",
        "Polarity": p["polarity"],
        "Bit depth / format": "JPEG" if p["jpeg_quality"] else f"{p['bits']}-bit PNG",
        "Elements in frame (G2–G7)": "< 12" if d["n_in_frame"] < 12 else ("12–23" if d["n_in_frame"] < 24 else "≥ 24"),
        "Limit bounded (next element in view)": "yes" if d["limit_bounded"] else "no",
    }


def factors(d):
    """Named properties of an image, for the breakdown tables."""
    if MICRO:
        return factors_micro(d)
    p = d["params"]
    rot = p["rotation_deg"] % 90
    clip = (p["signal"] * (1 + 0.2) + p["floor"]) > p["full_scale"] if p["polarity"] == "bright-bars" else \
        (p["signal"] + p["floor"]) > p["full_scale"]
    lw = min([r["line_width_px_H"] for r in d["elements"]
              if [r["group"], r["element"]] == d["truth_limit"]], default=None)
    return {
        "Pixel size at sample": "< 1 µm/px" if p["pixel_um"] < 1 else ("1–2.5 µm/px" if p["pixel_um"] < 2.5 else "≥ 2.5 µm/px"),
        "Line width at the limit": "no limit left" if lw is None else
        ("< 2 px" if lw < 2 else ("2–4 px" if lw < 4 else "≥ 4 px")),
        "Blur σ (major axis)": "< 1 px" if p["psf_sigma_major_px"] < 1 else ("1–2 px" if p["psf_sigma_major_px"] < 2 else "≥ 2 px"),
        "Blur shape": ("defocus disk" if p["defocus_radius_px"] > 0 else
                       ("elliptical" if p["psf_sigma_major_px"] / p["psf_sigma_minor_px"] > 1.15 else "round")),
        "Rotation": "within 10° of square" if min(rot, 90 - rot) <= 10 else "oblique",
        "Mirrored": "yes" if p["mirrored"] else "no",
        "Polarity": p["polarity"],
        "Bit depth / format": "JPEG" if p["jpeg_quality"] else f"{p['bits']}-bit PNG",
        "Saturation": "clipped" if clip else "not clipped",
        "Lens distortion": "|k1| ≥ 1 %" if abs(p["distortion_k1"]) >= 0.01 else "< 1 %",
        "Dust / fibers": "yes" if p["dust"] + p.get("fibers", p.get("fibres", 0)) > 0 else "no",
        "Image size": "≤ 1024 px wide" if p["width"] <= 1024 else ("≤ 2048 px wide" if p["width"] <= 2048 else "> 2048 px wide"),
        "Elements in frame (G2–G7)": "< 12" if d["n_in_frame"] < 12 else ("12–23" if d["n_in_frame"] < 24 else "≥ 24"),
        "Limit bounded (next element in view)": "yes" if d["limit_bounded"] else "no",
    }


def stats(errs):
    """errs: list of int or None (None = no answer)."""
    n = len(errs)
    a = [e for e in errs if e is not None]
    if not n:
        return {}
    return {"n": n, "exact": sum(e == 0 for e in a), "within1": sum(abs(e) <= 1 for e in a),
            "group_off": sum(abs(e) >= 6 for e in a), "none": n - len(a),
            "mae": float(np.mean(np.abs(a))) if a else None, "bias": float(np.mean(a)) if a else None}


def _hint_line():
    """Whether this run was given hints, for the summary's first paragraph."""
    name = RUNS.name
    if not name.startswith("hints-"):
        return "Every model runs with no hints, as a deployed tool gets none."
    given = name[len("hints-"):].replace("-", " ").replace("pixel size", "the pixel size") \
                                .replace("coarsest group", "the coarsest group in view")
    return f"Each model that accepts it is given {given} from the image's own truth."


def pct(x, n):
    return f"{100 * x / n:.0f} %" if n else "–"


def main():
    truth, runs = load()
    if not truth:
        raise SystemExit(f"no truth sidecars in {IMG}")
    OUT.mkdir(parents=True, exist_ok=True)
    seen = {rd for img in truth for rd in runs.get(img, {})}
    readers = [n for n in M.names() if n in seen] + sorted(seen - set(M.names()))
    if not readers:
        raise SystemExit(f"no results in {RUNS / 'results.jsonl'}")
    rows = []
    con_err = defaultdict(list)
    px_err = defaultdict(list)
    secs = defaultdict(list)
    for img, d in truth.items():
        tk = k(d["truth_limit"])
        row = {"image": img, "truth": ge_name(d["truth_limit"]), "bounded": d["limit_bounded"], **factors(d),
               "faults": " ".join(F.tags(d))}
        for rd in readers:
            r = runs.get(img, {}).get(rd)
            if r is None:
                row[rd] = "not run"
                row[f"{rd}_err"] = ""
                continue
            res = r.get("result") if "error" not in r else None
            row[rd] = ge_name(res) if "error" not in r else "crash"
            # tk is None where an obstruction left nothing measurable: no error in elements to speak of
            row[f"{rd}_err"] = (k(res) - tk) if (res and tk is not None) else None
            secs[rd].append(r["seconds"])
            if res and r.get("pixel_size"):
                px_err[rd].append(r["pixel_size"] / d["params"]["pixel_um"] - 1)
            # contrast vs truth, only where the reader numbers the groups right (within one element)
            if res and tk is not None and abs(k(res) - tk) <= 1:
                for e in d["elements"]:
                    if not e["in_frame"] or min(e["line_width_px_H"], e["line_width_px_V"]) < 1:
                        continue
                    c = r.get("contrast", {}).get(f"{e['group']}:{e['element']}")
                    if not c:
                        continue
                    if any(v is None or (isinstance(v, float) and math.isnan(v)) for v in c):
                        continue
                    t = [e["contrast_H"], e["contrast_V"]]
                    # a model that names H/V by the image axes calls the slide's V set "H" on a target
                    # turned by ~90°: match the two directions the way that fits
                    if rd in BY_IMAGE_AXES and \
                            abs(c[0] - t[1]) + abs(c[1] - t[0]) < abs(c[0] - t[0]) + abs(c[1] - t[1]):
                        c = c[::-1]
                    for i, tag in enumerate("HV"):
                        con_err[rd].append((c[i] - t[i], e[f"line_width_px_{tag}"]))
        rows.append(row)

    ERR = "Error = reader \u2212 truth in elements (6 = one group; negative = reads coarser)."
    if OBSTRUCTED:
        L = ["# Obstructed USAF benchmark (something on the bars)", "",
             f"{len(truth)} twins of the microscopy set, re-rendered by `obstruct.py` with one speck, fiber, "
             "smear, bubble or edge sitting on a bar set, painted into the object before the blur so the optics "
             "smear it as they smear the bars. A bar set with more than a quarter of its sampled region blocked "
             "counts as unmeasurable, so the truth limit here is the finest element the reader could still "
             "honestly measure, which is often coarser than the clear twin's. A twin shares its optics, framing "
             "and camera with its source image but draws its own noise, so the two are not pixel-paired. "
             + _hint_line() + " " + ERR, ""]
    elif CASES:
        L = ["# The case matrix (one variable at a time)", "",
             f"{len(truth)} cases from `make_cases.py`: a clean, almost noise-free capture whose blur is solved "
             "by bisection so the limit lands on exactly the element asked for, swept across the scored elements "
             "and three sensor sizes. Nothing else varies, so a miss here is the reader's own bias rather than "
             "the capture's fault. " + _hint_line() + " " + ERR, ""]
    elif MICRO:
        L = ["# Synthetic microscopy USAF benchmark (aberrated optics)", "",
             f"{len(truth)} images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with "
             "defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, "
             "natural (cos\u2074) and mechanical (cat's-eye) vignetting, white or one-color light, plus the camera, "
             "framing, noise, dust, distortion and JPEG of the first set. " + _hint_line() + " " + ERR, ""]
    else:
        L = ["# Realistic synthetic USAF benchmark", "",
             f"{len(truth)} images from `make_realistic.py` (seed 20261210 + index): random camera, magnification, "
             "rotation, mirror, framing, polarity, PSF (elliptical Gaussian, sometimes with a defocus disk), "
             "illumination, saturation, noise, dust, lens distortion and JPEG. " + _hint_line() + " " + ERR, ""]

    def table(sel, title):
        L.extend([f"### {title}", "", "| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | "
                  "Mean abs. error | Mean signed error |", "|---|---|---|---|---|---|---|---|"])
        for rd in readers:
            s = stats([r[f"{rd}_err"] for r in sel if r.get(rd) not in (None, "not run")])
            if not s:
                continue
            mae = "–" if s["mae"] is None else f"{s['mae']:.2f}"
            bias = "–" if s["bias"] is None else f"{s['bias']:+.2f}"
            L.append(f"| {M.label(rd)} | {s['n']} | {s['exact']} ({pct(s['exact'], s['n'])}) | {s['within1']} "
                     f"({pct(s['within1'], s['n'])}) | {s['group_off']} ({pct(s['group_off'], s['n'])}) | "
                     f"{s['none']} | {mae} | {bias} |")
        L.append("")

    table(rows, "All images")
    table([r for r in rows if r["bounded"]], "Images whose limit is bounded (the next finer element is in view)")

    # agreement, pair by pair
    ok = lambda r, rd: r[f"{rd}_err"] is not None and abs(r[f"{rd}_err"]) <= 1
    pairs = []
    for a, b in combinations(readers, 2):
        both = [r for r in rows if all(r.get(rd) not in (None, "not run") for rd in (a, b))]
        if not both:
            continue
        said = lambda r, rd: r[rd] not in ("none", "crash")   # a no-answer is not an agreement
        agree = [r for r in both if r[a] == r[b] and said(r, a) and said(r, b)]
        agree_ok = sum(1 for r in agree if r[f"{a}_err"] == 0)
        pairs.append((a, b, len(both), sum(ok(r, a) and ok(r, b) for r in both),
                      sum(ok(r, a) and not ok(r, b) for r in both),
                      sum(ok(r, b) and not ok(r, a) for r in both),
                      sum(not ok(r, a) and not ok(r, b) for r in both), len(agree), agree_ok))
    if pairs:
        L.extend(["### Two models at a time (within 1 element counts as right)", "",
                  "Where both answered. The last column is how often the two give the same answer, and how "
                  "much of that agreement is exactly right — an agreement that is usually right is worth "
                  "trusting in the field, where there is no truth to check against.", "",
                  "| Models | Images | Both right | Only the first | Only the second | Both wrong | "
                  "Same answer |", "|---|---|---|---|---|---|---|"])
        for a, b, n, bb, oa, ob, nn, ag, ag_ok in pairs:
            L.append(f"| {M.label(a)} vs {M.label(b)} | {n} | {bb} ({pct(bb, n)}) | {oa} | {ob} | "
                     f"{nn} ({pct(nn, n)}) | {ag} ({pct(ag, n)}), of which exact {ag_ok} "
                     f"({pct(ag_ok, ag)}) |")
        L.append("")

    # contrast, pixel size, time
    L.extend(["### Contrast and pixel size (images where the reader numbers the groups right)", "",
              "| Reader | Bar sets | Contrast error: mean | median abs. | 95th pct abs. | at line width < 2 px: 95th pct abs. | "
              "Pixel size error: median abs. | Median time per read |", "|---|---|---|---|---|---|---|---|"])
    for rd in readers:
        ce = np.array([c for c, _ in con_err[rd]]) * 100
        lw = np.array([w for _, w in con_err[rd]])
        pe = np.abs(px_err[rd]) * 100
        if not len(ce):
            continue
        fine = np.abs(ce[lw < 2])
        L.append(f"| {M.label(rd)} | {len(ce)} | {ce.mean():+.2f} % | {np.median(np.abs(ce)):.2f} % | "
                 f"{np.percentile(np.abs(ce), 95):.2f} % | {np.percentile(fine, 95) if len(fine) else float('nan'):.2f} % | "
                 f"{np.median(pe):.2f} % | {np.median(secs[rd]):.0f} s |")
    L.extend(["", "Times are wall time per read with several reads running at once, so slower than on an "
              "idle machine.", ""])

    # breakdown by factor
    L.extend(["## Where each reader goes wrong", "",
              "Share of images read exactly right / within 1 element, by property of the image.", ""])
    facs = list(factors(next(iter(truth.values()))).keys())
    for f in facs:
        L.extend([f"**{f}**", "", "| Value | Images | " + " | ".join(f"{M.label(rd)}: exact / within 1 / group off"
                                                                     for rd in readers) + " |",
                  "|---|---|" + "---|" * len(readers)])
        for v in sorted({r[f] for r in rows}):
            sel = [r for r in rows if r[f] == v]
            cells = []
            for rd in readers:
                s = stats([r[f"{rd}_err"] for r in sel if r.get(rd) not in (None, "not run")])
                cells.append(f"{pct(s['exact'], s['n'])} / {pct(s['within1'], s['n'])} / {pct(s['group_off'], s['n'])}"
                             if s else "–")
            L.append(f"| {v} | {len(sel)} | " + " | ".join(cells) + " |")
        L.append("")

    # which faults cost the most (faults.py tags every image from its sidecar)
    MIN_EITHER_SIDE = 8                 # fewer than this on one side and the comparison is noise
    tagged = {r["image"]: set(r["faults"].split()) for r in rows}
    ranked = []
    for tag in F.applicable(F.OBSTRUCTED if OBSTRUCTED else (F.MICRO if MICRO else F.REALISTIC)):
        sel = [r for r in rows if tag in tagged[r["image"]]]
        oth = [r for r in rows if tag not in tagged[r["image"]]]
        if len(sel) < MIN_EITHER_SIDE or len(oth) < MIN_EITHER_SIDE:
            continue
        cells, drops = [], []
        for rd in readers:
            a = stats([r[f"{rd}_err"] for r in sel if r.get(rd) not in (None, "not run")])
            b = stats([r[f"{rd}_err"] for r in oth if r.get(rd) not in (None, "not run")])
            if not a or not b or not a["n"] or not b["n"]:
                cells.append("–")
                continue
            wa, wb = a["exact"] / a["n"], b["exact"] / b["n"]
            drops.append(wa - wb)                   # with minus without: negative = worse under the fault
            cells.append(f"{wa:.0%} / {wb:.0%} / {100 * (wa - wb):+.0f}")
        if drops:
            ranked.append((float(np.mean(drops)), tag, len(sel), cells, dict(zip(readers, drops))))
    ranked.sort(key=lambda t: t[0])                 # most costly (most negative) first

    L.extend(["## Which faults cost the most", "",
              "Every image carries the fault tags `faults.py` derives from its own truth sidecar, so a tag says "
              "what the capture was, not what a reader thought of it. Each cell is the share read exactly right "
              "**with** the fault / **without** it / the difference in percentage points. A negative difference "
              "is a fault the model is worse under; tags are ranked by the mean drop across the models. A tag "
              f"needs {MIN_EITHER_SIDE} images on both sides to appear, and the faults overlap, so a drop is the "
              "cost of that condition and whatever travels with it, not of that condition alone.", "",
              "| Fault | Images | " + " | ".join(f"{M.label(rd)}: with / without / Δpt" for rd in readers) + " |",
              "|---|---|" + "---|" * len(readers)])
    for _, tag, n_, cells, _d in ranked:
        L.append(f"| `{tag}` | {n_} | " + " | ".join(cells) + " |")
    worst = []
    for rd in readers:
        cand = [(d[rd], tag) for _, tag, _n, _c, d in ranked if rd in d]
        if cand:
            dv, tg = min(cand)
            worst.append(f"{M.label(rd)} loses most to `{tg}` ({100 * dv:+.0f} pt)")
    if worst:
        L.extend(["", "Worst for each: " + "; ".join(worst) + ".",
                  "", "What each tag means:", ""])
        L.extend([f"- `{t}` — {F.BY_TAG[t].what}" for _, t, _n, _c, _d in ranked])
    L.append("")

    # failures, by kind
    runs_notes = {(img, rd): runs.get(img, {}).get(rd, {}) for img in truth for rd in readers}
    L.extend(["## Failures by kind", ""])
    for rd in readers:
        errs = [r for r in rows if r.get(rd) not in (None, "not run")]
        kinds = defaultdict(list)
        for r in errs:
            e = r[f"{rd}_err"]
            rr = runs_notes[(r["image"], rd)]
            if r[rd] == "crash":
                kinds["crash: " + rr.get("error", "")[:90].replace("RuntimeError: ", "")].append(r)
            elif e is None:
                why = next((n for n in rr.get("notes", []) if "failed" in n or "already fails" in n or "not located" in n), "")
                kinds["no answer" + (f": {why.split(':')[0].split('(')[0].strip()}" if why else "")].append(r)
            elif abs(e) in (11, 12, 13):
                kinds["off by 2 groups (the self-similar nesting)"].append(r)
            elif abs(e) >= 6:
                kinds["off by another whole group or more"].append(r)
            elif e == -1:
                kinds["one element coarser"].append(r)
            elif e != 0:
                kinds["other small error (2–5 elements, or +1)"].append(r)
        L.extend([f"**{M.label(rd)}**", "", "| Kind | Images | Examples |", "|---|---|---|"])
        for kd, rs_ in sorted(kinds.items(), key=lambda kv: -len(kv[1])):
            ex = ", ".join(f"{r['image']} ({r['truth']}→{r[rd]})" for r in rs_[:4])
            L.append(f"| {kd} | {len(rs_)} | {ex} |")
        if rd == "reg":
            g = [r for r in errs if isinstance(r[f"{rd}_err"], int) and abs(r[f"{rd}_err"]) >= 6]
            okr = [r for r in errs if isinstance(r[f"{rd}_err"], int) and abs(r[f"{rd}_err"]) <= 1]
            warn = lambda r: any("another pose" in n for n in runs_notes[(r["image"], rd)].get("notes", []))
            L.extend(["", f"Its warning that another pose fits almost as well flags {sum(map(warn, g))} of the "
                          f"{len(g)} group-level errors, and fires on {sum(map(warn, okr))} of the {len(okr)} reads "
                          "within one element."])
        L.append("")
    (OUT / "summary.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    with open(OUT / "scores.csv", "w", newline="", encoding="utf-8") as fh:
        wr = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        wr.writeheader()
        wr.writerows(rows)
    print("\n".join(L[:40]))


if __name__ == "__main__":
    main()
