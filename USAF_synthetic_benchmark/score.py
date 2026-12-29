"""
Score runs/<set>/results.jsonl against the truth in <set>/*.json and write results/<set>/summary.md and
results/<set>/scores.csv (one row per image). <set> is images (Gaussian blur), images_micro
(aberrated optics) or images_obstructed (the latter with something on the bars, obstruct.py).

    python score.py                  # images
    python score.py images_micro
    python score.py images_obstructed       # or images_obstructed_<anything>

An obstructed set is scored twice: against truth_limit, which steps over the bar sets more than a quarter covered, and
against truth_limit_clear, what the optics resolve with nothing on the slide.

Error = reader's element index - truth's (6 elements = 1 group; negative = the reader says coarser than the truth).
Where an obstruction left nothing to measure the truth is "none": answering none is exact, and any limit given is not.
"""
from __future__ import annotations

import csv
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SET = sys.argv[1] if len(sys.argv) > 1 else "images"
IMG = HERE / SET
OUT = HERE / "results" / SET
OBSTRUCTED = SET.startswith("images_obstructed")      # twins of the microscopy set, with its optics
MICRO = SET == "images_micro" or OBSTRUCTED
NAMES = {"reg": "Registration", "mf": "Matched filter"}


def k(ge):
    return None if ge is None else 6 * ge[0] + ge[1] - 1


def ge_name(ge):
    return f"G{ge[0]}E{ge[1]}" if ge else "none"


def load():
    truth = {}
    for j in sorted(IMG.glob("r[smo]_*.json")):
        d = json.loads(j.read_text())
        truth[d["image"]] = d
    runs = defaultdict(dict)
    for line in (HERE / "runs" / SET / "results.jsonl").read_text().splitlines():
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
        "Line width at the limit": "no limit left" if lw is None else "< 2 px" if lw < 2 else ("2–4 px" if lw < 4 else "≥ 4 px"),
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
        **({"Obstruction": p["obstruction"]["kind"],
            "What it changes": "hides the limit" if d["limit_hidden"] else "not the limit"} if OBSTRUCTED else {}),
    }


def factors(d):
    """Named properties of an image, for the breakdown tables."""
    if MICRO:
        return factors_micro(d)
    p = d["params"]
    rot = p["rotation_deg"] % 90
    clip = (p["signal"] * (1 + 0.2) + p["floor"]) > p["full_scale"] if p["polarity"] == "bright-bars" else \
        (p["signal"] + p["floor"]) > p["full_scale"]
    lw = min(r["line_width_px_H"] for r in d["elements"] if [r["group"], r["element"]] == d["truth_limit"])
    return {
        "Pixel size at sample": "< 1 µm/px" if p["pixel_um"] < 1 else ("1–2.5 µm/px" if p["pixel_um"] < 2.5 else "≥ 2.5 µm/px"),
        "Line width at the limit": "< 2 px" if lw < 2 else ("2–4 px" if lw < 4 else "≥ 4 px"),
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
    ab = np.abs(a) if a else np.array([0])
    return {"n": n, "exact": sum(e == 0 for e in a), "within1": sum(abs(e) <= 1 for e in a),
            "group_off": sum(abs(e) >= 6 for e in a), "none": n - len(a),
            "mae": float(np.mean(ab)) if a else float("nan"), "bias": float(np.mean(a)) if a else float("nan")}


def pct(x, n):
    return f"{100 * x / n:.0f} %" if n else "–"


def main():
    truth, runs = load()
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    con_err = {"reg": [], "mf": []}
    px_err = {"reg": [], "mf": []}
    secs = {"reg": [], "mf": []}
    for img, d in truth.items():
        tk = k(d["truth_limit"])
        sha = next((r["image_sha"] for r in runs.get(img, {}).values() if r.get("image_sha")), "")
        row = {"image": img, "image_sha": sha, "truth": ge_name(d["truth_limit"]),
               **({"truth_clear": ge_name(d["truth_limit_clear"])} if OBSTRUCTED else {}), "bounded": d["limit_bounded"], **factors(d)}
        for rd in ("reg", "mf"):
            r = runs.get(img, {}).get(rd)
            if r is None:
                row[rd] = "not run"
                row[f"{rd}_err"] = ""
                if OBSTRUCTED:
                    row[f"{rd}_err_clear"] = ""
                continue
            res = r.get("result") if "error" not in r else None
            row[rd] = ge_name(res) if "error" not in r else "crash"
            if OBSTRUCTED:
                row[f"{rd}_err_clear"] = (k(res) - k(d["truth_limit_clear"])) if res else None
            if tk is None:              # nothing left to measure: none is the answer, a limit is a miss
                row[f"{rd}_err"] = 0 if res is None and "error" not in r else None
            else:
                row[f"{rd}_err"] = (k(res) - tk) if res else None
            secs[rd].append(r["seconds"])
            if res and r.get("pixel_size"):
                px_err[rd].append(r["pixel_size"] / d["params"]["pixel_um"] - 1)
            # contrast vs truth, only where the reader numbers the groups right (within one element)
            if res and tk is not None and abs(k(res) - tk) <= 1:
                for e in d["elements"]:
                    if any(f"G{e['group']}E{e['element']}{t}" in d.get("unmeasurable", ()) for t in "HV"):
                        continue            # covered: the truth there is what the optics alone would give
                    if not e["in_frame"] or min(e["line_width_px_H"], e["line_width_px_V"]) < 1:
                        continue
                    c = r.get("contrast", {}).get(f"{e['group']}:{e['element']}")
                    if not c:
                        continue
                    if any(v is None or (isinstance(v, float) and math.isnan(v)) for v in c):
                        continue
                    t = [e["contrast_H"], e["contrast_V"]]
                    # the matched filter names H/V by the image axes, so on a target turned by ~90°
                    # its "H" is the slide's V set: match the two directions the way that fits
                    if rd == "mf" and abs(c[0] - t[1]) + abs(c[1] - t[0]) < abs(c[0] - t[0]) + abs(c[1] - t[1]):
                        c = c[::-1]
                    for i, tag in enumerate("HV"):
                        con_err[rd].append((c[i] - t[i], e[f"line_width_px_{tag}"]))
        rows.append(row)

    readers = [rd for rd in ("reg", "mf") if any(rd in runs[i] for i in truth)]
    L = (["# Synthetic microscopy USAF benchmark (aberrated optics)", "",
          f"{len(truth)} images from `make_microscopy.py` (seed 20261211 + index): a Fourier-optics PSF with "
          "defocus, spherical aberration, coma, astigmatism and field curvature that change across the field, "
          "natural (cos⁴) and mechanical (cat's-eye) vignetting, white or one-color light, plus the camera, "
          "framing, noise, dust, distortion and JPEG of the first set. Both readers run with no hints. "
          "Error = reader − truth in elements (6 = one group; negative = reads coarser).", ""] if MICRO else
         ["# Realistic synthetic USAF benchmark", "",
          f"{len(truth)} images from `make_realistic.py` (seed 20261210 + index): random camera, magnification, "
          "rotation, mirror, framing, polarity, PSF (elliptical Gaussian, sometimes with a defocus disk), "
          "illumination, saturation, noise, dust, lens distortion and JPEG. Both readers run with no hints. "
          "Error = reader − truth in elements (6 = one group; negative = reads coarser).", ""])

    if OBSTRUCTED:
        L = ["# Obstructed USAF benchmark", "",
             f"{len(truth)} twins of the microscopy set from `obstruct.py`, each with a speck, fiber, smear, bubble or edge "
             "over a bar set, blurred with the bars. A bar set with over a quarter of its measured region covered can't be "
             "measured, so the true limit (`truth_limit`) steps over it. `truth_limit_clear` is the limit with nothing on the "
             "slide. A dimmed bar set can still be resolved, so the two can differ where a reader is right about the optics. "
             "Tables are against `truth_limit` unless they say otherwise. Both readers run with no hints. Error = reader − truth in elements "
             "(6 = one group; negative = reads coarser).", ""]
    with_ = defaultdict(int)
    for img in truth:
        for rd, r in runs.get(img, {}).items():
            if r.get("commit"):
                with_[(NAMES[rd], r["commit"], r["libraries"])] += 1
    if with_:
        L.extend(["Read with (each image's hash is in `scores.csv`):", "",
                  *(f"- {nm}, {n} images: commit `{c}`; {lib}" for (nm, c, lib), n in sorted(with_.items())), ""])

    def table(sel, title, err="err"):
        L.extend([f"### {title}", "", "| Reader | Images | Exact | Within 1 | Off by ≥ 1 group | No answer / crash | "
                  "Mean abs. error | Mean signed error |", "|---|---|---|---|---|---|---|---|"])
        for rd in readers:
            s = stats([r[f"{rd}_{err}"] for r in sel if r.get(rd) not in (None, "not run")])
            if not s:
                continue
            L.append(f"| {NAMES[rd]} | {s['n']} | {s['exact']} ({pct(s['exact'], s['n'])}) | {s['within1']} "
                     f"({pct(s['within1'], s['n'])}) | {s['group_off']} ({pct(s['group_off'], s['n'])}) | "
                     f"{s['none']} | {s['mae']:.2f} | {s['bias']:+.2f} |")
        L.append("")

    if OBSTRUCTED:
        table(rows, "All images, against `truth_limit`")
        table(rows, "All images, against `truth_limit_clear`", "err_clear")
        L.extend(["### Exact against each limit", "",
                  "| Images | Number | " + " | ".join(f"{NAMES[rd]}: `truth_limit` | {NAMES[rd]}: `truth_limit_clear`"
                                                      for rd in readers) + " |", "|---|---|" + "---|---|" * len(readers)])
        for f in ("What it changes", "Obstruction"):
            for v in sorted({r[f] for r in rows}):
                sel = [r for r in rows if r[f] == v]
                cells = [f"{s['exact']} ({pct(s['exact'], s['n'])})" if s else "–" for rd in readers for err in ("err", "err_clear")
                         for s in [stats([r[f"{rd}_{err}"] for r in sel if r.get(rd) not in (None, "not run")])]]
                L.append(f"| {v} | {len(sel)} | " + " | ".join(cells) + " |")
        L.append("")
    else:
        table(rows, "All images")
    table([r for r in rows if r["bounded"]], "Images whose limit is bounded (the next finer element is in view)")

    # agreement
    both = [r for r in rows if all(r.get(rd) not in (None, "not run") for rd in readers)]
    if len(readers) == 2 and both:
        ok = lambda r, rd: r[f"{rd}_err"] is not None and abs(r[f"{rd}_err"]) <= 1
        agree = [r for r in both if r["reg"] == r["mf"]]
        agree_ok = sum(1 for r in agree if r["reg_err"] == 0)
        L.extend(["### The two readers together (within 1 element counts as right)", "",
                  "| | Images |", "|---|---|",
                  f"| Both right | {sum(ok(r, 'reg') and ok(r, 'mf') for r in both)} |",
                  f"| Only registration right | {sum(ok(r, 'reg') and not ok(r, 'mf') for r in both)} |",
                  f"| Only matched filter right | {sum(ok(r, 'mf') and not ok(r, 'reg') for r in both)} |",
                  f"| Both wrong | {sum(not ok(r, 'reg') and not ok(r, 'mf') for r in both)} |",
                  f"| Same answer from both | {len(agree)}, of which exactly right {agree_ok} ({pct(agree_ok, len(agree))}) |", ""])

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
        L.append(f"| {NAMES[rd]} | {len(ce)} | {ce.mean():+.2f} % | {np.median(np.abs(ce)):.2f} % | "
                 f"{np.percentile(np.abs(ce), 95):.2f} % | {np.percentile(fine, 95) if len(fine) else float('nan'):.2f} % | "
                 f"{np.median(pe):.2f} % | {np.median(secs[rd]):.0f} s |")
    L.extend(["", "Times are wall time per read with many reads running at once, so slower than on an idle "
              "machine; they don't compare between sets run on different machines.", ""])

    # breakdown by factor
    L.extend(["## Where each reader goes wrong", "",
              "Share of images read exactly right / within 1 element, by property of the image.", ""])
    facs = list(factors(next(iter(truth.values()))).keys())
    for f in facs:
        L.extend([f"**{f}**", "", "| Value | Images | " + " | ".join(f"{NAMES[rd]}: exact / within 1 / group off"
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

    # the registration reader's blocked-bar notes: what they find, or how often they are wrong
    reg = {img: runs[img]["reg"] for img in truth if "reg" in runs.get(img, {})}
    note = lambda r, what: any(what in n for n in r.get("notes") or [])
    dim = [img for img, r in reg.items() if note(r, "less light than those around")]
    edge = [img for img, r in reg.items() if note(r, "straight edge across")]
    if reg and OBSTRUCTED:
        cov = [img for img in reg if truth[img]["unmeasurable"]]
        real = [img for img in reg if truth[img]["params"]["obstruction"]["kind"] == "edge"]
        L.extend(["## Blocked bars", "", f"Registration notes failing bar sets as blocked on {len(set(dim) & set(cov))} of the {len(cov)} images that "
                  f"have any, and on {len(set(dim) - set(cov))} of the {len(reg) - len(cov)} that don't. It recognizes a straight edge on "
                  f"{len(set(edge) & set(real))} of the {len(real)} images with one, and on {len(set(edge) - set(real))} others.", ""])
    elif reg:
        L.extend(["## Blocked bars", "", f"Nothing covers the bars here, so registration's notes about it are false alarms: blocked bar sets "
                  f"on {len(dim)} of the {len(reg)} images, a straight edge on {len(edge)}.", ""])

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
        L.extend([f"**{NAMES[rd]}**", "", "| Kind | Images | Examples |", "|---|---|---|"])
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
    (OUT / "summary.md").write_text("\n".join(L) + "\n")
    with open(OUT / "scores.csv", "w", newline="") as fh:
        wr = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        wr.writeheader()
        wr.writerows(rows)
    print("\n".join(L[:40]))


if __name__ == "__main__":
    main()
