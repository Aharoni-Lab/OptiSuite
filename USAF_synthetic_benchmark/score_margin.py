"""
Score the readers against how close the truth's own call was.

The limit is the finest element whose contrast reaches the threshold, and near the crossing the contrast
falls only a few points from one element to the next. So each image carries a *decision margin*: how far the
limit element sits above the threshold, and the next finer one below it, whichever is smaller. On an image
whose margin is a tenth of a point, no reader can be reliably right; on one whose margin is five points,
any reader that works at all should be. A single "exact" rate mixes the two and says little about either.

This splits every reader's exact rate by that margin, and reports how far each reader's contrasts land from
the truth's on the bar sets that decide -- which is the quantity the exact rate is a noisy function of.

    python score_margin.py images_micro
    python score_margin.py images_micro --readers reg regfm regfmb
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import models as M                                           # noqa: E402

BINS = ((0.0, 0.005), (0.005, 0.01), (0.01, 0.02), (0.02, 0.05), (0.05, 10.0))


def k_of(g, e):
    return 6 * g + e - 1


def margin_of(d) -> float | None:
    """How close the truth's own call was, in contrast: the smaller of how far the limit element clears the
    threshold and how far the next finer element in view falls short of it."""
    els = d["elements"]
    tl = tuple(d["truth_limit"])
    idx = {(e["group"], e["element"]): i for i, e in enumerate(els)}
    i = idx.get(tl)
    if i is None:
        return None
    c = lambda e: min(e["contrast_H"], e["contrast_V"])
    m_pass = c(els[i]) - 0.2
    for j in range(i + 1, len(els)):
        if els[j]["in_frame"]:
            return min(m_pass, 0.2 - c(els[j]))
    return m_pass            # nothing finer in view: only the pass side can be judged


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("set", nargs="?", default="images_micro")
    ap.add_argument("--readers", nargs="+", default=None)
    ap.add_argument("--runs", type=Path, default=None)
    ap.add_argument("--jsonl", nargs="+", default=["results.jsonl", "results_forward_model.jsonl"],
                    help="which result files under runs/<set>/ to read (later ones win on a repeat)")
    a = ap.parse_args()

    img_dir = HERE / a.set
    runs = a.runs or HERE / "runs" / a.set
    truth, got = {}, {}
    for j in sorted(img_dir.glob("*.json")):
        d = json.loads(j.read_text(encoding="utf-8"))
        if d.get("truth_limit"):
            truth[d["image"]] = d
    for fn in a.jsonl:
        f = runs / fn
        if not f.exists():
            continue
        for line in f.read_text(encoding="utf-8").splitlines():
            if line.strip():
                r = json.loads(line)
                got.setdefault(r["image"], {})[r["reader"]] = r
    readers = a.readers or sorted({rd for v in got.values() for rd in v},
                                  key=lambda n: list(M.names()).index(n) if n in M.names() else 99)
    # only images every reader has actually read: a reader with no row at all is a run still going, not a
    # reader that gave no answer
    imgs = [i for i in truth if i in got and all(rd in got[i] for rd in readers)]
    skipped = sum(1 for i in truth if i in got and not all(rd in got[i] for rd in readers))
    print(f"{len(imgs)} images of {a.set} read by every reader; readers: {', '.join(readers)}"
          + (f" ({skipped} more not yet read by all of them)" if skipped else "") + "\n")

    rows = []
    for im in imgs:
        d = truth[im]
        m = margin_of(d)
        if m is None:
            continue
        kt = k_of(*d["truth_limit"])
        e = {}
        for rd in readers:
            r = (got[im].get(rd) or {}).get("result")
            e[rd] = None if r is None else k_of(*r) - kt
        rows.append((im, m, e))

    # --- exact rate by decision margin
    w = max(len(M.label(rd)) for rd in readers)
    print("Exact readings, by how close the truth's own call was")
    print(f"{'margin (contrast pts)':<22} {'images':>7}  " +
          "  ".join(f"{M.label(rd):>{max(w, 14)}}" for rd in readers))
    for lo, hi in BINS:
        sel = [r for r in rows if lo <= r[1] < hi]
        if not sel:
            continue
        cells = []
        for rd in readers:
            n = sum(1 for _, _, e in sel if e[rd] == 0)
            cells.append(f"{n:4d} ({100 * n / len(sel):3.0f} %)".rjust(max(w, 14)))
        lab = f"{100 * lo:g} - {100 * hi:g}" if hi < 10 else f"over {100 * lo:g}"
        print(f"{lab:<22} {len(sel):7d}  " + "  ".join(cells))
    print(f"{'all':<22} {len(rows):7d}  " + "  ".join(
        f"{sum(1 for _, _, e in rows if e[rd] == 0):4d} "
        f"({100 * sum(1 for _, _, e in rows if e[rd] == 0) / len(rows):3.0f} %)".rjust(max(w, 14))
        for rd in readers))

    print("\nAll readings")
    print(f"{'reader':<{w}} {'exact':>12} {'within 1':>12} {'off by a group':>16} {'no answer':>11} "
          f"{'mean |err|':>11}")
    for rd in readers:
        e = [x[rd] for _, _, x in rows]
        ok = [v for v in e if v is not None]
        print(f"{M.label(rd):<{w}} {sum(v == 0 for v in ok):5d} ({100 * sum(v == 0 for v in ok) / len(e):3.0f} %)"
              f" {sum(abs(v) <= 1 for v in ok):5d} ({100 * sum(abs(v) <= 1 for v in ok) / len(e):3.0f} %)"
              f" {sum(abs(v) >= 6 for v in ok):8d} ({100 * sum(abs(v) >= 6 for v in ok) / len(e):3.0f} %)"
              f" {sum(v is None for v in e):11d} {np.mean(np.abs(ok)) if ok else 0:11.2f}")

    # --- where they differ
    if len(readers) >= 2:
        base = readers[0]
        print(f"\nAgainst {M.label(base)}, image by image")
        for rd in readers[1:]:
            better = [im for im, _, e in rows if e[rd] == 0 and e[base] != 0]
            worse = [im for im, _, e in rows if e[base] == 0 and e[rd] != 0]
            print(f"  {M.label(rd):<{w}}  better on {len(better):3d}, worse on {len(worse):3d}"
                  f"   (net {len(better) - len(worse):+d})")
            for nm, lst in (("better", better), ("worse", worse)):
                ex = ", ".join(Path(x).stem for x in lst[:6])
                if lst:
                    print(f"      {nm}: {ex}{' ...' if len(lst) > 6 else ''}")

    # --- contrast against the truth, on the bar sets that decide
    print("\nContrast against the truth, on the bar sets the truth puts between 10 % and 30 %")
    print(f"{'reader':<{w}} {'bar sets':>9} {'median':>9} {'median abs':>12} {'90th pct':>10} "
          f"{'within 0.5 pt':>14}")
    for rd in readers:
        errs = []
        for im in imgs:
            r = got[im].get(rd) or {}
            cs = r.get("contrast") or {}
            for e in truth[im]["elements"]:
                v = cs.get(f"{e['group']}:{e['element']}")
                if not v:
                    continue
                for q, tag in ((0, "H"), (1, "V")):
                    ct = e[f"contrast_{tag}"]
                    if v[q] is None or not (0.10 <= ct <= 0.30):
                        continue
                    if np.isfinite(v[q]):
                        errs.append(v[q] - ct)
        if not errs:
            continue
        x = np.array(errs)
        print(f"{M.label(rd):<{w}} {len(x):9d} {100 * np.median(x):+9.2f} "
              f"{100 * np.median(np.abs(x)):12.2f} {100 * np.percentile(np.abs(x), 90):10.2f} "
              f"{100 * np.mean(np.abs(x) < 0.005):13.0f} %")

    # --- what a perfect reader could do, given the margins
    ms = sorted(r[1] for r in rows)
    print("\nWhat any reader could reach on this set, if its contrast error were a normal of width sigma")
    print(f"{'sigma (contrast pts)':<22} {'exact':>8}")
    from statistics import NormalDist
    N = NormalDist()
    for sg in (0.02, 0.01, 0.006, 0.003, 0.001):
        p = sum(2 * N.cdf(m / sg) - 1 for m in ms) / len(ms)
        print(f"{100 * sg:<22g} {100 * p:7.1f} %")


if __name__ == "__main__":
    main()
