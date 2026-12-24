"""
Fault tags for a benchmark image, read from its truth sidecar.

The benchmark varies about twenty things at once, so a bare accuracy figure says a model is right 69 % of
the time without saying when it is wrong. This module labels every image with the faults it carries, so
`score.py` can break each model's accuracy down by fault and name the conditions it fails in.

A tag is a condition of the capture, never a judgement of a reader: it is derived only from the sidecar the
generator wrote, so the same image carries the same tags whoever reads it. Thresholds are set from the
distributions the generators actually sample (see `--prevalence`), to land between a tenth and a third of a
set: a tag on every image separates nothing, and a tag on three images measures nothing. That is why the
Seidel terms carry different thresholds in waves -- each is sampled over a different range, so a single
quarter-wave line would fire on two thirds of the set for spherical and a fifth for defocus. The tags that
sit near half the set (8-bit, mirrored, dark-bars, off-axis) are not severities but genuine either/or
conditions of the capture, and are left as they are.

Both sets are covered. They share the camera and framing parameters; their optics differ, so the optical
tags do too (the realistic set has a Gaussian PSF, the microscopy set an aberrated Fourier one), and a tag
that cannot apply to a set is never reported for it.

Note on dust and fibres: both generators keep them clear of the G2-G7 bar sets by 3 sigma + 2 px, so the
truth stays exact. The `dust` and `fibres` tags therefore mark contamination *somewhere in the frame*, not
on the bars being measured, and are expected to cost little. Obstructions that actually touch the bars need
a truth model that says what a perfect reader could still see; `obstruct.py` adds them.
"""
from __future__ import annotations

import argparse
import sys
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

# the tables carry µm, ° and cos⁴: a Windows console is cp1252 by default and would die on them
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

HERE = Path(__file__).resolve().parent
REALISTIC, MICRO, OBSTRUCTED = "realistic", "microscopy", "obstructed"
BOTH = (REALISTIC, MICRO)
ALL = (REALISTIC, MICRO, OBSTRUCTED)
# An obstructed twin keeps the optics, camera and framing of the image it was made from, so it carries that
# set's tags too. Each optical test reads only its own set's parameters and is false when they are absent,
# so a tag listed for both a clean set and OBSTRUCTED can never fire on a twin of the other kind.


# ------------------------------------------------------------------------------------------------
# reading a sidecar
# ------------------------------------------------------------------------------------------------

def set_of(rec: dict) -> str:
    """Which set an image belongs to, from its own record. An obstructed twin is its own set: it carries a
    second truth (see obstruct.py), so the obstruction tags only mean anything there."""
    if rec.get("params", {}).get("obstruction"):
        return OBSTRUCTED
    if "optics" in rec.get("params", {}):
        return MICRO
    return REALISTIC


def _p(rec: dict) -> dict:
    return rec.get("params", {})


def _o(rec: dict) -> dict:
    return rec.get("params", {}).get("optics", {})


def limit_line_width_px(rec: dict) -> float | None:
    """The narrower of the truth limit element's two line widths, in camera px, or None if it has no limit."""
    t = rec.get("truth_limit")
    if not t:
        return None
    for e in rec.get("elements", []):
        if e.get("group") == t[0] and e.get("element") == t[1]:
            w = [e.get(f"line_width_px_{k}") for k in ("H", "V")]
            w = [x for x in w if x is not None]
            return min(w) if w else None
    return None


def _off_axis_deg(rec: dict) -> float:
    """How far the rotation is from the nearest multiple of 90 degrees."""
    r = _p(rec).get("rotation_deg", 0.0) % 90.0
    return min(r, 90.0 - r)


def _snr(rec: dict) -> float:
    p = _p(rec)
    n = p.get("read_noise_dn") or 0.0
    return p.get("signal", 0.0) / n if n > 0 else math.inf


def _pupil_cut(rec: dict) -> float:
    """How far the mechanical stop reaches into the unit pupil off axis (cat's eye vignetting), in pupil radii.
    The stop clips once its shift exceeds radius - 1; the amount past that is what it cuts off."""
    o = _o(rec)
    r, sh = o.get("stop_radius"), o.get("stop_shift")
    if r is None or sh is None:
        return 0.0
    return max(0.0, float(sh) - (float(r) - 1.0))


def _anisotropy(rec: dict) -> float:
    p = _p(rec)
    mn = p.get("psf_sigma_minor_px") or 0.0
    return (p.get("psf_sigma_major_px", 0.0) / mn) if mn > 0 else 1.0


# ------------------------------------------------------------------------------------------------
# the taxonomy
# ------------------------------------------------------------------------------------------------

@dataclass(frozen=True)
class Fault:
    tag: str
    group: str                       # sampling | framing | geometry | signal | optics | contamination
    sets: tuple[str, ...]
    what: str                        # the condition, with its threshold, in one line
    test: Callable[[dict], bool]


def _lw_under(x: float) -> Callable[[dict], bool]:
    def t(rec):
        w = limit_line_width_px(rec)
        return w is not None and w < x
    return t


def _seidel(key: str, waves: float) -> Callable[[dict], bool]:
    return lambda rec: abs(_o(rec).get(key) or 0.0) >= waves


TAXONOMY: tuple[Fault, ...] = (
    # --- sampling: how much of the answer the pixel grid can carry
    Fault("fine-limit", "sampling", ALL,
          "the truth limit's lines are under 2.0 px: the answer sits where sampling starts to bite",
          _lw_under(2.0)),
    Fault("aliased-limit", "sampling", ALL,
          "under 1.4 px: at or past the Nyquist limit of the sensor, where bars can alias",
          _lw_under(1.4)),

    # --- framing: how much of the target the reader can see
    Fault("few-elements", "framing", ALL,
          "12 or fewer elements in frame: little context to fix the group numbering from",
          lambda rec: (rec.get("n_in_frame") or 0) <= 12),
    Fault("limit-unbounded", "framing", ALL,
          "the finest element in frame still passes, so the true limit is only a lower bound",
          lambda rec: rec.get("limit_bounded") is False),
    Fault("random-framing", "framing", ALL,
          "the frame was placed at random rather than around the limit element",
          lambda rec: _p(rec).get("framing") == "random"),

    # --- geometry: how the target sits on the sensor
    Fault("off-axis", "geometry", ALL,
          "rotated more than 5 degrees from a multiple of 90",
          lambda rec: _off_axis_deg(rec) > 5.0),
    Fault("mirrored", "geometry", ALL,
          "the image is mirrored, so the group numbering runs the other way",
          lambda rec: bool(_p(rec).get("mirrored"))),
    Fault("distorted", "geometry", (REALISTIC, OBSTRUCTED),
          "radial distortion of 1 % or more at the corner",
          lambda rec: abs(_p(rec).get("distortion_k1") or 0.0) >= 0.01),

    # --- signal: what the sensor did to the contrast
    Fault("dark-bars", "signal", ALL,
          "the bars are dark on a bright field, so the contrast is signed the other way",
          lambda rec: _p(rec).get("polarity") == "dark-bars"),
    Fault("8-bit", "signal", ALL,
          "8 bits per pixel: the coarsest quantisation of the three",
          lambda rec: _p(rec).get("bits") == 8),
    Fault("jpeg", "signal", ALL,
          "saved as JPEG, so the bars carry block and ringing artefacts",
          lambda rec: _p(rec).get("jpeg_quality") is not None),
    Fault("jpeg-hard", "signal", ALL,
          "JPEG quality 80 or below, where the artefacts reach the bar contrast",
          lambda rec: (_p(rec).get("jpeg_quality") or 100) <= 80),
    Fault("low-snr", "signal", ALL,
          "signal below 80 times the read noise",
          lambda rec: _snr(rec) < 80.0),
    Fault("clipped", "signal", ALL,
          "floor + signal is past full scale, so the bright bars saturate and flatten",
          lambda rec: (_p(rec).get("floor", 0.0) + _p(rec).get("signal", 0.0)) > _p(rec).get("full_scale", math.inf)),
    Fault("illumination-gradient", "signal", ALL,
          "a brightness slope of 17 % or more across the frame",
          lambda rec: max(abs(g) for g in (_p(rec).get("gradient") or [0.0])) >= 0.17),
    Fault("vignetted", "signal", ALL,
          "25 % or more light lost at the corner (realistic: vignetting; microscopy: cos^4)",
          lambda rec: (_p(rec).get("vignetting") or 0.0) >= 0.25 or (_o(rec).get("cos4_tan") or 0.0) >= 0.25),

    # --- optics, realistic set: a Gaussian PSF
    Fault("blurred", "optics", ALL,
          "a wide PSF (realistic: sigma 2.5 px or more; microscopy: Airy radius 4 px or more)",
          lambda rec: (_p(rec).get("psf_sigma_major_px") or 0.0) >= 2.5
          or (_o(rec).get("airy_radius_px") or 0.0) >= 4.0),
    Fault("psf-anisotropic", "optics", (REALISTIC, OBSTRUCTED),
          "the PSF is 1.5 times wider on one axis than the other, so H and V blur differently",
          lambda rec: _anisotropy(rec) >= 1.5),
    Fault("defocus-ring", "optics", (REALISTIC, OBSTRUCTED),
          "a defocus disc on top of the Gaussian, which hollows the PSF out",
          lambda rec: (_p(rec).get("defocus_radius_px") or 0.0) > 0.0),

    # --- optics, microscopy set: Seidel aberrations, in waves at the quarter-wave Rayleigh criterion
    Fault("defocus", "optics", (MICRO, OBSTRUCTED), "defocus of a quarter wave or more (W020)",
          _seidel("W020_defocus", 0.25)),
    Fault("spherical", "optics", (MICRO, OBSTRUCTED), "spherical aberration of 0.75 waves or more (W040)",
          _seidel("W040_spherical", 0.75)),
    Fault("coma", "optics", (MICRO, OBSTRUCTED), "coma of a quarter wave or more (W131): H and V blur unequally",
          _seidel("W131_coma", 0.25)),
    Fault("astigmatism", "optics", (MICRO, OBSTRUCTED), "astigmatism of half a wave or more (W222): one axis resolves further",
          _seidel("W222_astigmatism", 0.50)),
    Fault("field-curvature", "optics", (MICRO, OBSTRUCTED), "field curvature of 0.6 waves or more (W220): sharp centre, soft edge",
          _seidel("W220_field_curvature", 0.60)),
    Fault("cats-eye", "optics", (MICRO, OBSTRUCTED),
          "a mechanical stop cuts half a pupil radius or more off axis (cat's eye): the PSF turns asymmetric",
          lambda rec: _pupil_cut(rec) >= 0.5),

    # --- contamination: kept clear of the G2-G7 bar sets, so these mark the frame, not the bars
    Fault("dust", "contamination", ALL, "dust somewhere in the frame (never on the G2-G7 bar sets)",
          lambda rec: (_p(rec).get("dust") or 0) > 0),
    Fault("fibres", "contamination", ALL, "fibres somewhere in the frame (never on the G2-G7 bar sets)",
          lambda rec: (_p(rec).get("fibers", _p(rec).get("fibres")) or 0) > 0),
    Fault("hot-pixels", "contamination", ALL, "stuck bright pixels",
          lambda rec: (_p(rec).get("hot_pixels") or 0) > 0),
)

_OB_KINDS = ("speck", "fibre", "smear", "bubble", "edge")
_OB_WHAT = {
    "speck": "an opaque speck sitting on one bar set",
    "fibre": "a fibre lying across the slide, over several elements at once",
    "smear": "a partly transmitting smear of oil or a fingerprint",
    "bubble": "a bubble in the mountant: a bright centre inside a dark rim",
    "edge": "the edge of a mount or field stop cutting in from one side",
}


def _ob(rec: dict) -> dict:
    return rec.get("params", {}).get("obstruction") or {}


def _unmeasurable(rec: dict) -> set[str]:
    return set(rec.get("unmeasurable") or ())


def _limit_set_lost(rec: dict) -> bool:
    """Is a bar set of the *clear* limit element the thing that was covered past the threshold?"""
    t = rec.get("truth_limit_clear")
    if not t:
        return False
    dead = _unmeasurable(rec)
    return f"G{t[0]}E{t[1]}H" in dead or f"G{t[0]}E{t[1]}V" in dead


TAXONOMY = TAXONOMY + (
    Fault("obstructed", "obstruction", (OBSTRUCTED,),
          "something on the bars themselves, touching at least one bar set in frame",
          lambda rec: bool(rec.get("obstructed"))),
    Fault("obstructed-limit", "obstruction", (OBSTRUCTED,),
          "the clear limit element's own bar set is covered past the threshold, so the truth moves coarser",
          _limit_set_lost),
    Fault("obstructed-coarser", "obstruction", (OBSTRUCTED,),
          "a coarser element is covered but the limit survives: the reader has to step over it",
          lambda rec: bool(_unmeasurable(rec)) and not _limit_set_lost(rec)),
    Fault("limit-hidden", "obstruction", (OBSTRUCTED,),
          "the obstruction moved the truth: the finest measurable passing element is coarser than the clear limit",
          lambda rec: bool(rec.get("limit_hidden"))),
    Fault("many-sets-lost", "obstruction", (OBSTRUCTED,),
          "five or more bar sets are covered past the threshold, so stepping over one is not enough",
          lambda rec: len(_unmeasurable(rec)) >= 5),
) + tuple(
    Fault(f"ob-{k}", "obstruction", (OBSTRUCTED,), _OB_WHAT[k], (lambda kk: lambda rec: _ob(rec).get("kind") == kk)(k))
    for k in _OB_KINDS
)

BY_TAG = {f.tag: f for f in TAXONOMY}
GROUPS = ("sampling", "framing", "geometry", "signal", "optics", "contamination", "obstruction")


def tags(rec: dict) -> tuple[str, ...]:
    """Every fault tag the image carries. Unknown or missing parameters simply fail their test."""
    s = set_of(rec)
    out = []
    for f in TAXONOMY:
        if s not in f.sets:
            continue
        try:
            if f.test(rec):
                out.append(f.tag)
        except Exception:
            pass
        continue
    return tuple(out)


def applicable(set_name: str) -> tuple[str, ...]:
    """The tags that can apply to a set, in taxonomy order."""
    return tuple(f.tag for f in TAXONOMY if set_name in f.sets)


def load(images_dir: Path) -> dict[str, tuple[str, ...]]:
    """stem -> tags, for every sidecar in an image directory."""
    out = {}
    for j in sorted(images_dir.glob("*.json")):
        try:
            rec = json.loads(j.read_text(encoding="utf-8"))
        except Exception:
            continue
        out[j.stem] = tags(rec)
    return out


# ------------------------------------------------------------------------------------------------
# command line
# ------------------------------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description="fault tags for the benchmark images")
    ap.add_argument("images", nargs="?", default="images_micro", help="image directory (default images_micro)")
    ap.add_argument("--prevalence", action="store_true", help="how often each tag fires, to check the thresholds")
    ap.add_argument("--describe", action="store_true", help="the taxonomy itself")
    a = ap.parse_args()

    if a.describe:
        for g in GROUPS:
            print(f"\n{g}")
            for f in TAXONOMY:
                if f.group == g:
                    sets = "both" if len(f.sets) == 2 else f.sets[0]
                    print(f"  {f.tag:22} [{sets:10}] {f.what}")
        return

    d = (HERE / a.images) if not Path(a.images).is_absolute() else Path(a.images)
    if not d.is_dir():
        raise SystemExit(f"no such image directory: {d}")
    t = load(d)
    if not t:
        raise SystemExit(f"no sidecars in {d}")
    name = set_of(json.loads(next(d.glob('*.json')).read_text(encoding='utf-8')))
    if a.prevalence:
        n = len(t)
        print(f"{n} images in {d.name} ({name} set)\n")
        print(f"{'tag':22} {'images':>7} {'share':>7}")
        for tag in applicable(name):
            k = sum(1 for v in t.values() if tag in v)
            flag = "  <- rare" if k < 0.05 * n else ("  <- almost all" if k > 0.8 * n else "")
            print(f"{tag:22} {k:7d} {k / n:7.1%}{flag}")
        per = sorted(len(v) for v in t.values())
        print(f"\ntags per image: min {per[0]}, median {per[len(per) // 2]}, max {per[-1]}")
    else:
        for stem, v in t.items():
            print(f"{stem}  {' '.join(v)}")


if __name__ == "__main__":
    main()
