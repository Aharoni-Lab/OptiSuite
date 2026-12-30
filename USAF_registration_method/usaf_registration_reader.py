#!/usr/bin/env python3
"""
Read a 1951 USAF target image by fitting the ideal template to the capture (OpenCV registration).

The template is the synthetic slide made by ../USAF_matched_filter_reader/generate_usaf_target.py
(USAF1951_G2-G7_0.5um_px.png: groups 2-7, 0.5 µm/px, bright bars). Its JSON sidecar gives the exact position
of every bar set, so once the template is registered to the capture, every bar set's position in the capture
is known and its contrast can be read from a profile across the bars.

One global transform is not enough. The size of every bar set is fixed by the standard, but where the
elements sit is not: real slides place the columns, the reference square and the nested group pairs
differently from the template (on the example photo, a single affine fit is ~20 % off in scale and a
whole element off at the edges). So the template is fitted coarse to fine, as a set of parts:

1. Pose search (whole template). Dominant edge angle (mod 90°) from the image gradients, then normalized
   cross-correlation (cv2.matchTemplate) of a 256-px-wide blurred copy of the capture against the template
   rendered at every scale (5 % steps), 4 rotations, mirrored or not, bright or dark bars. Registering a
   small copy first and scaling the result up is what keeps this to a few seconds.
   The USAF pattern is self-similar (every group pair is a ¼-scale copy of the pair around it), so scale s
   and 4s fit almost equally well here. All such candidates go on to steps 2-3, and the one whose parts fit
   the capture best is kept.
2. Group-pair blocks. Each pair's block (its 22 bar sets and the square, the nested pair blanked) is
   searched with NCC around the position the coarser fit predicts, over a range of scales.
3. Bar sets. Each of the 72 bar sets (3 bars, 5x5 line widths) is searched with NCC within 3 line widths of
   where the bar sets already found around it put it, at the bar-set scale (which, unlike the layout, is
   the same for the whole slide). The match is polished with ECC (cv2.findTransformECC, translation).
   A bar set that doesn't match (blurred flat) keeps its predicted position and is marked "predicted".
4. Contrast. Each bar set is first centered across its bars where they modulate the most (center_polish: half a
   line width off reads as no contrast). A grid across the bars (central 70 % of their length) is then sampled
   from the raw image with cubic interpolation, and the profile halfway along the bars is taken from a parabola
   along them: near its ends a blurred bar fades, so a plain average reads low. Michelson contrast from the 3 bar
   centers and 2 gap centers, signed, as in the matched-filter reader. The image itself is never changed.
5. Limit. From coarse to fine, the last element whose horizontal and vertical lines both reach the
   threshold before the first one that doesn't. Elements outside the image are skipped, and so is one element that
   reads far below both of its neighbors (dust, damage): blur alone doesn't do that.

Feature matching (SIFT/ORB + RANSAC) was tried for step 1 and does not work on this target: the bars are all
alike and the real slide's digits use a different font from the template's.

Usage:
    python usaf_registration_reader.py image.png
    python usaf_registration_reader.py image.png --pixel-size 2.4 --contrast 0.2
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import time
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np
from scipy.ndimage import map_coordinates, spline_filter

HERE = Path(__file__).resolve().parent
DEFAULT_TEMPLATE = HERE / "USAF1951_G2-G7_0.5um_px.png"
ECC_CRIT = (cv2.TERM_CRITERIA_COUNT | cv2.TERM_CRITERIA_EPS, 100, 1e-5)
ECC_MARGIN = 16            # px around a bar set that ecc_polish() works on


# --------------------------------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------------------------------

def h3(M: np.ndarray) -> np.ndarray:
    """2x3 -> 3x3."""
    return np.vstack([M[:2], [0.0, 0.0, 1.0]]) if M.shape[0] == 2 else M.copy()


def apply(M: np.ndarray, pts) -> np.ndarray:
    pts = np.asarray(pts, float).reshape(-1, 2)
    # written out (not pts @ M.T): numpy 2.0's macOS matmul raises spurious divide-by-zero warnings
    x, y = pts[:, 0], pts[:, 1]
    return np.stack([M[0, 0] * x + M[0, 1] * y + M[0, 2], M[1, 0] * x + M[1, 1] * y + M[1, 2]], 1)


def scale_of(M: np.ndarray) -> float:
    return math.sqrt(abs(np.linalg.det(M[:2, :2])))


def rect_corners(b) -> np.ndarray:
    x0, y0, x1, y1 = b
    return np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)


def center(b) -> np.ndarray:
    return np.array([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])


def expand(b, m):
    return [b[0] - m, b[1] - m, b[2] + m, b[3] + m]


def union(boxes):
    a = np.array(boxes, float)
    return [a[:, 0].min(), a[:, 1].min(), a[:, 2].max(), a[:, 3].max()]


def similarity(s: float, th: float, mirror: bool) -> np.ndarray:
    """2x2 linear part: mirror (x -> -x) first, then rotate by th, then scale."""
    F = np.diag([-1.0, 1.0]) if mirror else np.eye(2)
    R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
    return s * R @ F


def sim_M(A: np.ndarray, x_t, x_c) -> np.ndarray:
    """3x3 transform with linear part A that takes template point x_t to capture point x_c."""
    M = np.eye(3)
    M[:2, :2] = A
    M[:2, 2] = np.asarray(x_c, float) - A @ np.asarray(x_t, float)
    return M


def fit_layout(src_t: np.ndarray, dst_c: np.ndarray, mirror: bool, A0: np.ndarray) -> np.ndarray:
    """Least-squares similarity (with the known mirroring) taking template points to capture points.
    One point: translation only, with linear part A0."""
    if len(src_t) == 1:
        return sim_M(A0, src_t[0], dst_c[0])
    zt = src_t[:, 0] + 1j * src_t[:, 1]
    if mirror:
        zt = -np.conj(zt)              # x -> -x
    zc = dst_c[:, 0] + 1j * dst_c[:, 1]
    mt, mc = zt.mean(), zc.mean()
    a = np.sum(np.conj(zt - mt) * (zc - mc)) / max(np.sum(np.abs(zt - mt) ** 2), 1e-12)
    b = mc - a * mt
    A = np.array([[a.real, -a.imag], [a.imag, a.real]])
    if mirror:
        A = A @ np.diag([-1.0, 1.0])
    M = np.eye(3)
    M[:2, :2] = A
    M[:2, 2] = [b.real, b.imag]
    return M


# --------------------------------------------------------------------------------------------------
# template and capture
# --------------------------------------------------------------------------------------------------

@dataclass
class BarSet:
    group: int
    element: int
    tag: str            # "H": horizontal lines (bars along x, modulation along y); "V": vertical lines
    lp_per_mm: float
    w_t: float          # line width in template px
    box: list           # template px

    @property
    def elem(self):
        return f"G{self.group}E{self.element}"

    @property
    def key(self):
        return f"G{self.group}E{self.element}{self.tag}"


WHITE_FRAME = 0.85         # dark bars with at least this share of the pixels clipped: the fine bars are washed out
COLUMN_MIN_PX = 1.0        # refit_columns: smallest line width it works on,
COLUMN_REACH = 18          # ... how far away it looks for a column's first set (line widths),
COLUMN_MIN_SETS = 4        # ... bar sets a column needs,
COLUMN_GAIN = 1.5          # ... and how much more its sets must match in all (sum of NCC) to be moved
SECOND_GAP = 0.012         # two placements of a bar set agree within this; beyond it one of them is off its bars
OBSCURED_GAP = 0.30        # obscured element: finer elements read at least this much more contrast ...
OBSCURED_MIN_REF = 0.15    # ... and at least threshold + this,
OBSCURED_N_REF = 3         # at least this many of them,
OBSCURED_SPAN = 12         # among the measured elements up to one group pair finer

#: Obstructions. A speck or fiber scales bars and gaps alike, so contrast is unchanged and only the
#: light drops. Each set's light is compared with the median of its neighbors within COVER_SPAN
#: elements, as it is and with the field's own fall-off divided out (light_trend): neighbors in number can
#: lie far apart on the slide, and a dim corner isn't dirt. A set missing more than COVER_FAIL both ways is
#: dropped from the limit if it also fails. One that still passes is dimmed but resolved, and counts.
COVER_ALONG = 0.60         # band along the bars the light is measured over
COVER_SLICES = 24          # ... in this many slices
COVER_FAIL = 0.25          # blocked share above which a failing set is dropped
COVER_SPAN = 1             # neighbors this many elements either side form the reference
COVER_N_REF = 3            # ... when there are at least this many
#: A straight edge across the field (mount, coverslip) darkens a set and its neighbors together, so
#: the comparison above misses it. EDGE_* looks for one step-shaped boundary in the clear-field envelope
#: and reports the share of each set behind it. It must be a step, not a ramp like vignetting. A step is not
#: enough: the reference square in a corner, or empty slide beside bright bars, makes one too. So the bar sets
#: behind it must have lost the light it is said to block, against the nearest-sized sets in front (edge_darkens).
EDGE_HALF_PLANE = True     # look for a straight edge across the field
EDGE_ENV_R = 81            # clear-field envelope radius, px (spans a coarse bar period)
EDGE_DS = 8                # downsampling of the envelope for the search
EDGE_STEP_WINS = 4.0       # a step must fit this much better than a ramp
EDGE_ALPHA = 0.4           # ... and block at least this share of the light
EDGE_AWAY = 2.0            # levels are read this many envelope radii from the boundary
EDGE_CONFIRM = 0.5         # a set behind it confirms the edge by losing this fraction of its blocked share ...
EDGE_CONFIRM_SETS = 0.5    # ... and this fraction of the sets behind it must
EDGE_N_REF = 4             # sets in front, nearest in size, that a set behind is compared with
COVER_MIN_TREND = 6        # bar sets needed to fit the field's fall-off


class Template:
    def __init__(self, path: Path = DEFAULT_TEMPLATE):
        img = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
        if img is None:
            raise FileNotFoundError(path)
        if img.ndim == 3:
            img = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        self.full_scale = float(np.iinfo(img.dtype).max) if img.dtype.kind == "u" else float(img.max())
        meta = json.loads(path.with_suffix(".json").read_text())
        self.pixel_um = float(meta["pixel_size_um"])
        self.shape = img.shape
        # pyramid kept in the source dtype (level 1 as float would be 0.5 GB)
        self.pyr = {1: img}
        d = 1
        while d < 128:
            self.pyr[2 * d] = cv2.resize(self.pyr[d], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
            d *= 2
        self.sets: list[BarSet] = []
        self.elements = []
        for e in sorted(meta["elements"], key=lambda e: e["lp_per_mm"]):
            self.elements.append((e["group"], e["element"], e["lp_per_mm"], e["line_width_um"], e["line_width_px"]))
            for tag, k in (("H", "horizontal_lines_bbox_px"), ("V", "vertical_lines_bbox_px")):
                self.sets.append(BarSet(e["group"], e["element"], tag, e["lp_per_mm"], e["line_width_px"], e[k]))
        self.squares = {s["pair_group"]: s["bbox_px"] for s in meta["reference_squares"]}
        self.pairs = sorted({s.group - s.group % 2 for s in self.sets})
        # self-similarity: pair g+2 is (nearly) pair g scaled by 1/4 about a fixed point. Fit the offset b in
        # x_inner = x_outer / 4 + b from matching bar sets, so the nesting map is N(y) = 4 (y - b).
        by = {s.key: s for s in self.sets}
        d = [center(by[f"G{s.group + 2}E{s.element}{s.tag}"].box) - center(s.box) / 4
             for s in self.sets if f"G{s.group + 2}E{s.element}{s.tag}" in by]
        self.nest_b = np.mean(d, 0) if d else np.array([self.shape[1] / 2, self.shape[0] / 2])
        self.bounds = [0.0, 0.0, float(self.shape[1]), float(self.shape[0])]

    def pair_sets(self, g):
        return [s for s in self.sets if s.group in (g, g + 1)]

    def pair_box(self, g, nested=True):
        """Bounding box of group pair (g, g+1), with or without the pairs nested inside it."""
        sets = [s for s in self.sets if (s.group >= g if nested else s.group in (g, g + 1))]
        boxes = [s.box for s in sets] + [self.squares[g]] if g in self.squares else [s.box for s in sets]
        return union(boxes)

    def render(self, M: np.ndarray, size) -> np.ndarray:
        """Template warped by M (template px -> output px) into an image of size (w, h), float 0..1."""
        M = h3(M)
        a = scale_of(M)
        lvl = 1
        while lvl * 2 in self.pyr and a * lvl * 2 <= 1.0:
            lvl *= 2
        # template coordinates are those of the JSON sidecar: pixel edges at integers, so pixel j of pyramid
        # level lvl is centered at (j + 0.5) * lvl. Output coordinates are pixel centers (as in the capture).
        S = np.array([[lvl, 0, 0.5 * lvl], [0, lvl, 0.5 * lvl], [0, 0, 1.0]])
        out = cv2.warpAffine(self.pyr[lvl], (M @ S)[:2], (int(size[0]), int(size[1])), flags=cv2.INTER_LINEAR,
                             borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        return out.astype(np.float32) / self.full_scale

    def render_patch(self, A: np.ndarray, box, margin, blank=(), sigma=0.0, clip=1.0, polarity=1):
        """Render template region `box` (+ margin, template px) with linear map A into a tight patch.
        Returns (patch, M template->patch). Regions in `blank` are set to 0.

        With sigma (Gaussian blur, in patch px), clip and polarity the patch is a model of how the bar set
        looks in the capture: blurred by the optics, dark bars inverted, and clipped where the camera
        saturates (clip < 1: everything above clip is flat, as a saturated bar is)."""
        if sigma > 0:
            margin = max(margin, 3.0 * sigma / scale_of(h3(np.hstack([A, [[0], [0]]]))))
        b = expand(box, margin)
        c = rect_corners(b) @ A.T
        mn, mx = np.floor(c.min(0)), np.ceil(c.max(0))
        M = np.eye(3)
        M[:2, :2] = A
        M[:2, 2] = -mn
        size = (int(mx[0] - mn[0]) + 1, int(mx[1] - mn[1]) + 1)
        patch = self.render(M, size)
        for bb in blank:
            cv2.fillConvexPoly(patch, np.round(apply(M, rect_corners(bb))).astype(np.int32), 0.0)
        if sigma > 0.3:
            patch = cv2.GaussianBlur(patch, (0, 0), sigma)
        if polarity < 0:
            patch = 1.0 - patch
        if clip < 1.0:
            patch = np.minimum(patch, clip) / clip
        return patch, M


def load_capture(path: Path) -> np.ndarray:
    img = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if img is None:
        raise FileNotFoundError(path)
    if img.ndim == 3:
        img = cv2.cvtColor(img[:, :, :3], cv2.COLOR_BGR2GRAY)
    return img.astype(np.float32)


def fill_border_strips(img: np.ndarray, max_frac=0.1) -> tuple:
    """Some exports pad the frame with uniform rows/columns (a white strip, a black bar). Their straight
    edges would decide the edge angle and the correlation, so they are replaced, in place, by the nearest
    real row/column. A strip is a run of border rows (columns) that are each nearly constant and differ
    from the image inside. Returns (top, bottom, left, right) strip widths."""
    H, W = img.shape
    out = []
    for axis, n in ((0, H), (0, H), (1, W), (1, W)):
        end = len(out) % 2
        lines = img if axis == 0 else img.T
        k = 0
        first = float(lines[n - 1 if end else 0].mean())
        while k < int(max_frac * n):
            line = lines[n - 1 - k if end else k]
            # nearly constant (dithered padding is allowed a little ripple) and like the strip's first line
            if line.std() > 0.05 or abs(float(line.mean()) - first) > 0.05:
                break
            k += 1
        if k:
            j = n - 1 - k if end else k
            inner = lines[j]
            if abs(float(lines[n - 1 if end else 0].mean()) - float(inner.mean())) < 0.05:
                k = 0                                          # flat but like the inside: real background
        out.append(k)
    t, b, l, r = out
    if t: img[:t] = img[t]
    if b: img[H - b:] = img[H - b - 1]
    if l: img[:, :l] = img[:, [l]]
    if r: img[:, W - r:] = img[:, [W - r - 1]]
    return tuple(out)


class Pyramid:
    """Normalized capture, downsampled by arbitrary factors (cached)."""

    def __init__(self, img: np.ndarray):
        self.img = img
        lo, hi = np.percentile(img, [0.5, 99.5])
        self.norm = np.clip((img - lo) / max(hi - lo, 1e-6), 0, 1.5).astype(np.float32)
        self.border = fill_border_strips(self.norm)
        self.bg = float(np.percentile(self.norm, 5))
        self.cache = {}

    def flat(self, sign: float) -> np.ndarray:
        """The capture minus a smooth map of the empty slide's level (cached per polarity), for the light
        tests. One image-wide background level reads the dim corners of a vignetted image as lit (dark bars)
        or the bright center as lit (bright bars). The map is a gray-scale opening (bright bars) or closing
        (dark bars) of a 128-px-wide copy with a window a fifth of the image wide, which removes the bars,
        digits and squares and keeps the illumination, then smoothed."""
        key = ("flat", sign)
        if key not in self.cache:
            h, w = self.norm.shape
            f = max(1.0, w / 128)
            small = cv2.resize(self.norm, (max(8, round(w / f)), max(8, round(h / f))), interpolation=cv2.INTER_AREA)
            k = max(3, int(round(small.shape[1] / 5)) | 1)
            ker = cv2.getStructuringElement(cv2.MORPH_RECT, (k, k))
            op = cv2.MORPH_OPEN if sign > 0 else cv2.MORPH_CLOSE
            bgm = cv2.morphologyEx(small, op, ker, borderType=cv2.BORDER_REPLICATE)
            bgm = cv2.GaussianBlur(bgm, (0, 0), k / 3)
            bgm = cv2.resize(bgm, (w, h), interpolation=cv2.INTER_LINEAR)
            self.cache[key] = (self.norm - bgm).astype(np.float32)
        return self.cache[key]

    @staticmethod
    def level(f: float) -> float:
        """The nearest downsampling factor at or just below f on a grid of 4 % steps, for get(). The part fits ask for a
        slightly different factor per bar set and pose; on the grid they share the resized copies."""
        return max(1.0, 1.04 ** math.floor(math.log(max(f, 1.0)) / math.log(1.04) + 1e-9))

    def get(self, f: float):
        """(image downsampled by about f, P) where P (3x3) maps capture px to that image's px exactly
        (cv2.resize puts output pixel centers at (i + 0.5) * f - 0.5, and the size is rounded)."""
        key = round(f, 3)
        if key not in self.cache:
            h, w = self.norm.shape
            if key <= 1.0:
                self.cache[key] = (self.norm, np.eye(3))
            else:
                nw, nh = max(8, round(w / key)), max(8, round(h / key))
                img = cv2.resize(self.norm, (nw, nh), interpolation=cv2.INTER_AREA)
                fx, fy = w / nw, h / nh
                P = np.array([[1 / fx, 0, 0.5 / fx - 0.5], [0, 1 / fy, 0.5 / fy - 0.5], [0, 0, 1.0]])
                self.cache[key] = (img, P)
        return self.cache[key]


# --------------------------------------------------------------------------------------------------
# step 1: pose search
# --------------------------------------------------------------------------------------------------

def edge_angle(img: np.ndarray) -> float:
    """Dominant edge angle mod 90° (radians), from the gradient structure."""
    small = cv2.resize(img, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA) if img.shape[1] > 1500 else img
    gx = cv2.Sobel(small, cv2.CV_32F, 1, 0, ksize=5)
    gy = cv2.Sobel(small, cv2.CV_32F, 0, 1, ksize=5)
    m2 = gx * gx + gy * gy
    return float(np.angle(np.sum(m2 * np.exp(4j * np.arctan2(gy, gx)))) / 4)


def bandpass(img, sigma, ratio=5.0):
    return cv2.GaussianBlur(img, (0, 0), sigma) - cv2.GaussianBlur(img, (0, 0), sigma * ratio)


def ncc(win: np.ndarray, patch: np.ndarray, min_sd=0.02) -> np.ndarray:
    """matchTemplate TM_CCOEFF_NORMED with positions over (nearly) flat image set to -1
    (OpenCV returns 1 for a flat window, which would win every search)."""
    r = cv2.matchTemplate(win, patch, cv2.TM_CCOEFF_NORMED)
    h, w = patch.shape
    n = float(h * w)
    s1, s2 = (a[h:, w:] - a[:-h, w:] - a[h:, :-w] + a[:-h, :-w] for a in cv2.integral2(win, sdepth=cv2.CV_64F))
    r[(s2 / n - (s1 / n) ** 2 < min_sd * min_sd) | ~np.isfinite(r)] = -1
    return r


@dataclass
class Pose:
    score: float
    s: float            # template px -> capture px (layout scale)
    th: float
    mirror: bool
    polarity: int       # +1 bright bars, -1 dark bars
    M: np.ndarray = field(repr=False)

    def same_family(self, o, tol=0.2):
        return (self.mirror == o.mirror and self.polarity == o.polarity
                and abs(math.remainder(self.th - o.th, 2 * math.pi)) < tol)


def structure_roi(cap: Pyramid, max_area=0.3):
    """Box (x0, y0, x1, y1) around the image's fine, bar-like structure, when it fills only a small part of
    the frame; else None. Bars have energy in a fine band-pass, while large blobs of light (saturated
    out-of-focus regions, a lit well) have it only along their soft edges. The pose search runs on the whole
    frame at 256 px wide, where a target in a corner of a 4K frame is a few pixels of mush and bright blobs
    decide the correlation, so it runs on this box as well."""
    H, W = cap.norm.shape
    k = max(1.0, W / 1024)
    img, P = cap.get(k)
    d = bandpass(img, 1.0, 3.0)
    e = cv2.GaussianBlur(d * d, (0, 0), 12)
    n, lab, st, _ = cv2.connectedComponentsWithStats((e > 0.2 * e.max()).astype(np.uint8))
    if n < 2:
        return None
    i = 1 + int(np.argmax(st[1:, 4]))
    x, y, w, h = st[i, :4]
    # twice the size around its center: the threshold trims the dimmer edges of the target
    c = np.array([x + w / 2, y + h / 2]) * k
    half = np.array([w, h]) * k
    x0, y0 = np.maximum(np.floor(c - half), 0).astype(int)
    x1, y1 = np.minimum(np.ceil(c + half), [W, H]).astype(int)
    if (x1 - x0) * (y1 - y0) > max_area * W * H:       # the target fills the frame: the first search is enough
        return None
    return int(x0), int(y0), int(x1), int(y1)


def pose_search(cap: Pyramid, tpl: Template, s_lo, s_hi, polarity="auto", width=256, sigma=3.0, step=1.05):
    """Correlate a small, band-passed copy of the whole capture with the template rendered at every scale and
    orientation (the template canvas is padded so the capture may extend past it)."""
    H, W = cap.norm.shape
    k = W / width
    small, Pk = cap.get(k)
    # band-pass (difference of Gaussians): uneven illumination, glare and large bright blobs out of the
    # target would otherwise decide the correlation
    small = bandpass(small, sigma)
    Pk_inv = np.linalg.inv(Pk)
    h, w = small.shape
    th0 = edge_angle(cap.norm)
    pols = {"auto": (1, -1), "bright": (1,), "dark": (-1,)}[polarity]
    out = []
    scales = np.exp(np.arange(math.log(s_lo), math.log(s_hi) + 1e-9, math.log(step)))
    # The template is rendered and band-passed (the expensive part) once per scale and mirroring. Its quarter
    # turns are matched by turning the small capture the other way instead: turned[q] is the capture turned by
    # -q * 90 degrees, and Q maps small-capture px to its px.
    turned = []
    for q, Q in enumerate(([[1, 0, 0], [0, 1, 0]], [[0, 1, 0], [-1, 0, w - 1]],
                           [[-1, 0, w - 1], [0, -1, h - 1]], [[0, -1, h - 1], [1, 0, 0]])):
        turned.append((np.ascontiguousarray(np.rot90(small, q)), np.linalg.inv(h3(np.array(Q, float)))))
    pad = (max(w, h) + 1) // 2
    x_c = np.array([(W - 1) / 2, (H - 1) / 2])
    for mirror in (False, True):
        for s in scales:
            A = Pk[:2, :2] @ similarity(s, th0, mirror)
            c = rect_corners(tpl.bounds) @ A.T
            mn, mx = c.min(0), c.max(0)
            size = (int(mx[0] - mn[0]) + 2 * pad + 1, int(mx[1] - mn[1]) + 2 * pad + 1)
            Mk = h3(np.hstack([A, (pad - mn)[:, None]]))
            canvas = bandpass(tpl.render(Mk, size), sigma)
            for q, (cap_q, Q_inv) in enumerate(turned):
                # the capture may extend past the template by half its own size
                ox, oy = pad - cap_q.shape[1] // 2, pad - cap_q.shape[0] // 2
                r = ncc(canvas[oy:size[1] - oy, ox:size[0] - ox], cap_q, min_sd=1e-4)
                r[r <= -0.999] = 0              # flat canvas (ncc() marks it -1)
                th = th0 + q * math.pi / 2
                lin = similarity(s, th, mirror)
                for p in pols:
                    if p > 0:
                        _, best, _, loc = cv2.minMaxLoc(r)
                    else:
                        best, _, loc, _ = cv2.minMaxLoc(r)
                        best = -best
                    # template px -> canvas -> turned capture (minus loc) -> small capture -> full capture; only the
                    # place of the capture's center is taken from it, so that the linear part is exactly a similarity
                    T = np.array([[1, 0, -loc[0] - ox], [0, 1, -loc[1] - oy], [0, 0, 1.0]])
                    x_t = apply(np.linalg.inv(Pk_inv @ Q_inv @ T @ Mk), [x_c])[0]
                    out.append(Pose(float(best), float(s), float(th), mirror, p, sim_M(lin, x_t, x_c)))
    out.sort(key=lambda c: -c.score)
    return out


# --------------------------------------------------------------------------------------------------
# steps 2-3: part-based registration
# --------------------------------------------------------------------------------------------------

def search_patch(cap: Pyramid, patch, M_tp, f, x_t, x_c_pred, radius_c, polarity):
    """Find `patch` (rendered with template->patch map M_tp, in capture units / f) near the position that puts
    template point x_t at capture point x_c_pred, within radius_c. Returns (M template->capture, score)."""
    img, P = cap.get(f)
    p_ref = apply(M_tp, [x_t])[0]
    tl = apply(P, [x_c_pred])[0] - p_ref                      # predicted top-left of patch in img_f
    r = max(2, int(math.ceil(radius_c * P[0, 0])))
    ph, pw = patch.shape
    x0, y0 = int(math.floor(tl[0])) - r, int(math.floor(tl[1])) - r
    ww, wh = pw + 2 * r + 1, ph + 2 * r + 1
    T = np.float32([[1, 0, -x0], [0, 1, -y0]])
    win = cv2.warpAffine(img, T, (ww, wh), flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT,
                         borderValue=cap.bg)
    pt = patch if polarity > 0 else 1.0 - patch      # polarity=1 when the patch is already a model
    if pt.std() < 1e-4:
        return None, -1.0
    res = ncc(win, pt)
    _, best, _, loc = cv2.minMaxLoc(res)
    lx, ly = float(loc[0]), float(loc[1])
    # sub-pixel peak (parabola through the 3 neighbors on each axis)
    if 0 < loc[0] < res.shape[1] - 1:
        a, b, c = res[loc[1], loc[0] - 1], res[loc[1], loc[0]], res[loc[1], loc[0] + 1]
        if a - 2 * b + c < 0:
            lx += 0.5 * (a - c) / (a - 2 * b + c)
    if 0 < loc[1] < res.shape[0] - 1:
        a, b, c = res[loc[1] - 1, loc[0]], res[loc[1], loc[0]], res[loc[1] + 1, loc[0]]
        if a - 2 * b + c < 0:
            ly += 0.5 * (a - c) / (a - 2 * b + c)
    shift = np.array([[1, 0, x0 + lx], [0, 1, y0 + ly], [0, 0, 1]])
    M = np.linalg.inv(P) @ shift @ M_tp
    return M, float(best)


def ecc_polish(cap: Pyramid, tpl: Template, M: np.ndarray, box, w_t, f, polarity, psf=(0.0, 1.0)):
    """Translation-only ECC on one bar set (+ margin), against the blur/saturation model.
    Returns (M, cc) or (None, 0)."""
    img, P = cap.get(f)
    Mf = P @ M
    patch, M_tp = tpl.render_patch(Mf[:2, :2], box, 0.5 * w_t, sigma=psf[0] * P[0, 0], clip=psf[1],
                                   polarity=polarity)
    # the patch's offset in img_f
    off = apply(Mf, [box[:2]])[0] - apply(M_tp, [box[:2]])[0]
    # ECC filters the whole image it is given: give it the patch's surroundings only. fit_parts takes moves up to
    # 0.3 line widths (3 px here), so ECC_MARGIN px around it are plenty.
    (h, w), (ph, pw) = img.shape, patch.shape
    x0, y0 = (int(np.clip(math.floor(o) - ECC_MARGIN, 0, n)) for o, n in zip(off, (w, h)))
    x1, y1 = (int(np.clip(math.ceil(o) + d + ECC_MARGIN, 0, n)) for o, d, n in zip(off, (pw, ph), (w, h)))
    if x1 - x0 < 4 or y1 - y0 < 4:
        return None, 0.0
    img = img[y0:y1, x0:x1]
    W0 = np.float32([[1, 0, off[0] - x0], [0, 1, off[1] - y0]])
    try:
        cc, Wr = cv2.findTransformECC(patch, img, W0, cv2.MOTION_TRANSLATION, ECC_CRIT, None, 3)
    except cv2.error:
        return None, 0.0
    Wr = Wr.astype(float) + [[0, 0, x0], [0, 0, y0]]
    Mn = np.linalg.inv(P) @ h3(Wr) @ M_tp
    return Mn, float(cc)


def _end_edge(t, prof, t_end, inward, e, step, rng):
    """Half-level crossing at one end of a bar set's profile (t in capture px, prof bright = bar): halfway
    between the dark level outside and the bright level just inside, each end on its own so a brightness slope
    doesn't move it; the crossing nearest the predicted end t_end, rising into the bars. None if unclear."""
    out = (t >= t_end - e) & (t <= t_end - 0.5 * e) if inward > 0 else (t >= t_end + 0.5 * e) & (t <= t_end + e)
    ins = (t >= t_end + 0.3 * e) & (t <= t_end + e) if inward > 0 else (t >= t_end - e) & (t <= t_end - 0.3 * e)
    if out.sum() < 2 or ins.sum() < 2:
        return None
    lo, hi = float(np.median(prof[out])), float(np.max(prof[ins]))
    if hi - lo < 0.25 * rng:
        return None
    half = 0.5 * (lo + hi)
    sel = np.nonzero((t >= t_end - e) & (t <= t_end + e))[0]
    above = prof[sel] >= half
    cross = np.nonzero(above[1:] != above[:-1])[0]
    cand = []
    for q in cross:
        a, b = sel[q], sel[q] + 1
        tc = t[a] + (half - prof[a]) / (prof[b] - prof[a]) * step
        if (prof[b] > prof[a]) == (inward > 0):        # rising into the bar
            cand.append(tc)
    return min(cand, key=lambda x: abs(x - t_end)) if cand else None


def across_polish(cap: Pyramid, M: np.ndarray, bs: BarSet, polarity=1):
    """Place a bar set across its bars from its two outer edges. The pose and the area fits put a small set
    where the template's layout has it; on a real slide a set can sit a pixel or so off that (seen on the
    separate element 2 of the even groups), and near the limit half a line width off moves the bar and gap
    samples onto the edges, which reads as no contrast. The outer edges of the set (the first bar's leading
    edge, the last bar's trailing one) stay sharp-ish after the bars inside have merged, and their midpoint is
    the set's center whatever the blur or clipping; the set is centered there. Returns the shifted M, or M if
    the edges aren't clear, don't fit the set's width, or would move it by more than half a line width."""
    img = cap.norm
    w = bs.w_t
    s = scale_of(M)
    Wd = 5 * w * s                                     # the set's width across the bars, capture px
    if w * s < 1.2:
        return M
    step = 0.2
    e = max(0.8 * w * s, 2.0)                          # search this far around each predicted outer edge
    t = np.arange(-e, Wd + e + 1e-9, step)             # capture px across the bars from the predicted edge
    vs = np.linspace(0.2, 0.8, 9) * 5 * w              # along the bars: their middle part
    V, U = np.meshgrid(vs, t / s)
    x0, y0 = bs.box[0], bs.box[1]
    pts = np.stack([x0 + V, y0 + U], -1) if bs.tag == "H" else np.stack([x0 + U, y0 + V], -1)
    c = apply(M, pts.reshape(-1, 2))
    H, W = img.shape
    if (c < 0).any() or (c[:, 0] > W - 1).any() or (c[:, 1] > H - 1).any():
        return M
    prof = map_coordinates(img, [c[:, 1], c[:, 0]], order=1).reshape(U.shape).mean(1) * (1 if polarity > 0 else -1)
    rng = float(np.ptp(prof))
    if rng <= 0:
        return M
    t1 = _end_edge(t, prof, 0.0, +1, e, step, rng)
    t2 = _end_edge(t, prof, Wd, -1, e, step, rng)
    if t1 is None or t2 is None or abs((t2 - t1) - Wd) > 0.15 * Wd:
        return M
    d = 0.5 * (t1 + t2) - 0.5 * Wd                     # capture px across the bars
    if abs(d) > 0.5 * w * s or abs(d) < 0.05:
        return M
    e_vec = np.array([0.0, 1.0]) if bs.tag == "H" else np.array([1.0, 0.0])
    T = np.eye(3)
    T[:2, 2] = (d / s) * e_vec
    return M @ T


def along_polish(cap: Pyramid, M: np.ndarray, bs: BarSet, polarity=1, sigma_c=0.0):
    """Place a bar set along its bars from where its bars end. Across the bars the three bars fix the
    position well; along them the only cue is the two bar ends, and the area-based fits (NCC, ECC) are pulled
    off by anything that isn't in the model: uneven illumination along the bars (the model slides toward the
    bright end) and neighbors (digits, other sets) that sit slightly differently on the slide than in the
    template. Here each end is found as the steepest edge of the profile along the bars (through the middle
    half of each bar), which a brightness slope doesn't move, and the set is centered between the two.
    Returns the shifted M, or M if the two edges aren't clear or don't fit the bar length."""
    img = cap.norm
    w = bs.w_t
    s = scale_of(M)
    L = 5 * w * s                                      # bar length, capture px
    if L < 8 or w * s < 2.0:
        return M
    step = 0.25                                        # capture px
    e = 0.8 * w * s                                    # search this far past each predicted end (a digit sits ~1 w on)
    t = np.arange(-e, L + e + 1e-9, step)              # capture px along the bars from the predicted start
    us = np.concatenate([np.linspace(c + 0.25, c + 0.75, 5) * w for c in (0, 2, 4)])
    U, V = np.meshgrid(us, t / s)
    x0, y0 = bs.box[0], bs.box[1]
    pts = np.stack([x0 + V, y0 + U], -1) if bs.tag == "H" else np.stack([x0 + U, y0 + V], -1)
    c = apply(M, pts.reshape(-1, 2))
    H, W = img.shape
    if (c < 0).any() or (c[:, 0] > W - 1).any() or (c[:, 1] > H - 1).any():
        return M
    prof = map_coordinates(img, [c[:, 1], c[:, 0]], order=1).reshape(U.shape).mean(1) * (1 if polarity > 0 else -1)
    k = max(1, int(round(0.5 / step)))
    prof = np.convolve(prof, np.ones(2 * k + 1) / (2 * k + 1), mode="same")   # ~1 px box smoothing
    rng = float(np.ptp(prof[k:-k]))
    if rng <= 0:
        return M

    t1 = _end_edge(t, prof, 0.0, +1, e, step, rng)    # start of the bars
    t2 = _end_edge(t, prof, L, -1, e, step, rng)      # end of the bars
    if t1 is None or t2 is None or abs((t2 - t1) - L) > 0.15 * L:
        return M
    d = 0.5 * (t1 + t2) - 0.5 * L                      # capture px along the bars
    e_vec = np.array([0.0, 1.0]) if bs.tag == "V" else np.array([1.0, 0.0])
    T = np.eye(3)
    T[:2, 2] = (d / s) * e_vec                         # M(x + dt e) = M(x) + d along the bars
    return M @ T


@dataclass
class SetFit:
    bs: BarSet
    M: np.ndarray
    score: float
    how: str            # matched | predicted | outside | too-small


@dataclass
class PartsFit:
    pose: Pose
    s_size: float
    fits: dict
    pair_M: dict
    score: float = 0.0
    coverage: float = 0.0
    dark: float = 0.0
    beyond: float = 0.0
    outer: float = 0.0
    finest_pair: int = 0
    nest_b: np.ndarray = None
    log: list = field(default_factory=list)


def fit_parts(cap: Pyramid, tpl: Template, pose: Pose, s_size_hint=None, psf=None, near=False) -> PartsFit:
    """psf = (sigma in capture px, clip level): match against blurred, clipped bar sets (see estimate_psf).
    near: the pose comes from a fit of the same bar sets, so each block is searched close to it only; a block mostly
    outside the image would otherwise be found on something else, and lead the finer ones astray. For the same reason
    every block is predicted from the pose, not from the coarser one before it (which lens distortion may have bent)."""
    psf = psf or (0.0, 1.0)
    H, W = cap.norm.shape
    th, mir, pol = pose.th, pose.mirror, pose.polarity
    s_size = s_size_hint
    layout = pose.M                      # template -> capture, used to predict where the next block sits
    fits: dict[str, SetFit] = {}
    pair_M = {}
    log = []
    scales = []                          # bar-set scales measured on large bar sets (template -> capture)

    def run_sets(psets, M_start, radius_f=3.0, min_sc=0.45, only_inside=False):
        """Bar sets coarse to fine, each searched near where the ones already found (or M_start) put it."""
        nonlocal s_size
        found_t, found_c, found_g = [], [], []
        for i, bs in enumerate(psets):
            xt = center(bs.box)
            if found_t:
                d = np.linalg.norm(np.array(found_t) - xt, axis=1)
                d = d * np.where(np.array(found_g) == bs.group, 0.5, 1.0)    # prefer its own column
                idx = np.argsort(d)[:4]
                L = fit_layout(np.array(found_t)[idx], np.array(found_c)[idx], mir, similarity(s_size, th, mir))
                # don't trust a fit from points that all sit on one side far away
                if len(idx) < 3 or abs(math.log(scale_of(L) / s_size)) > 0.4:
                    L = sim_M(similarity(s_size, th, mir), found_t[idx[0]],
                              found_c[idx[0]]) if len(idx) < 2 else L
                xc = apply(L, [xt])[0]
            else:
                xc = apply(M_start, [xt])[0]
            w_c = bs.w_t * s_size
            A_full = similarity(s_size, th, mir)
            M_pred = sim_M(A_full, xt, xc)
            half = 2.5 * w_c
            if not (-half < xc[0] < W + half and -half < xc[1] < H + half):
                if not only_inside:
                    fits[bs.key] = SetFit(bs, M_pred, -1.0, "outside")
                continue
            if only_inside and not inside(M_pred, bs.box, (H, W), margin=0.5 * w_c):
                continue
            if w_c < 0.6:
                fits[bs.key] = SetFit(bs, M_pred, -1.0, "too-small")
                continue
            fb = cap.level(w_c / 4.0)
            if w_c >= 6 and len(scales) < 6:
                rs = np.exp(np.linspace(math.log(0.85), math.log(1.18), 12)) if len(scales) < 2 else \
                    np.array([0.95, 0.975, 1.0, 1.025, 1.05])
            else:
                rs = np.array([1.0])
            bestb = (None, -1.0, 1.0)
            for r in rs:
                A = cap.get(fb)[1][:2, :2] @ similarity(s_size * r, th, mir)
                patch, M_tp = tpl.render_patch(A, bs.box, 1.0 * bs.w_t, sigma=psf[0] * cap.get(fb)[1][0, 0],
                                               clip=psf[1], polarity=pol)
                M, sc = search_patch(cap, patch, M_tp, fb, xt, xc, radius_f * w_c, 1)
                if M is not None and sc > bestb[1]:
                    bestb = (M, sc, r)
            M, sc, r = bestb
            if M is None or sc < min_sc:
                if not only_inside:
                    fits[bs.key] = SetFit(bs, M_pred, sc, "predicted")
                continue
            if len(rs) > 1:
                scales.append(s_size * r)
                if len(scales) >= 2:
                    s_size = float(np.median(scales))
            # polish with ECC (translation), at full resolution up to 10 px per line
            fe = cap.level(w_c / 10.0)
            Mp, cc = ecc_polish(cap, tpl, M, bs.box, bs.w_t, fe, pol, psf) if w_c >= 1.5 else (None, 0.0)
            if Mp is not None and np.linalg.norm(apply(Mp, [xt]) - apply(M, [xt])) < 0.3 * w_c:
                M = Mp
            fits[bs.key] = SetFit(bs, M, sc, "matched")
            found_t.append(xt)
            found_c.append(apply(M, [xt])[0])
            found_g.append(bs.group)

        return found_t, found_c

    first = True
    for g in tpl.pairs:
        s_use = s_size or pose.s
        psets = sorted(tpl.pair_sets(g), key=lambda s: -s.w_t)
        w_coarse_c = psets[0].w_t * s_use
        box = tpl.pair_box(g, nested=False)
        inner = [tpl.pair_box(g + 2)] if g + 2 in tpl.pairs else []
        block_c = s_use * max(box[2] - box[0], box[3] - box[1])
        if w_coarse_c < 0.7 or block_c > 4 * max(W, H):
            why = "too small to see" if w_coarse_c < 0.7 else "much larger than the image"
            log.append(f"pair G{g}/G{g + 1}: skipped ({why} at this scale)")
            for bs in psets:
                fits[bs.key] = SetFit(bs, sim_M(similarity(s_use, th, mir), center(bs.box), apply(layout, [center(bs.box)])[0]),
                                      -1.0, "too-small" if w_coarse_c < 0.7 else "outside")
            continue

        # --- step 2: the pair's block
        f = cap.level(min(block_c / 350.0, psets[-1].w_t * s_use / 1.5))
        if s_size is None:
            ratios = np.exp(np.linspace(math.log(0.75), math.log(1.35), 15))
        else:
            ratios = np.array([0.97, 1.0, 1.03])
        x_t = center(box)
        x_pred = apply(pose.M if near else layout, [x_t])[0]
        radius = (0.05 if near else 0.35 if first else 0.5) * block_c
        best = (None, -1.0, 1.0)
        for r in ratios:
            A = cap.get(f)[1][:2, :2] @ similarity(s_use * r, th, mir)
            sig = max(1.0, psf[0] * cap.get(f)[1][0, 0])
            patch, M_tp = tpl.render_patch(A, box, 2 * psets[0].w_t, blank=inner, sigma=sig, clip=psf[1],
                                           polarity=pol)
            M, sc = search_patch(cap, patch, M_tp, f, x_t, x_pred, radius, 1)
            if M is not None and sc > best[1]:
                best = (M, sc, r)
        M_blk, sc_blk, r_blk = best
        frac_in = 0.0
        if M_blk is not None:          # share of the block's area inside the image
            poly = apply(M_blk, rect_corners(box)).astype(np.float32)
            frac_in = cv2.intersectConvexConvex(poly, np.float32([[0, 0], [W, 0], [W, H], [0, H]]))[0] / \
                max(cv2.contourArea(poly), 1e-9)
        if M_blk is None or sc_blk < 0.25 or frac_in < 0.4:
            # a weak or mostly off-image block must not set the scale or the layout of the pairs inside it
            why = f"NCC {sc_blk:.2f}" if frac_in >= 0.4 else f"only {100 * frac_in:.0f} % inside the image"
            log.append(f"pair G{g}/G{g + 1}: block not found ({why}); its bar sets are predicted only")
            for bs in psets:
                xc = apply(layout, [center(bs.box)])[0]
                fits[bs.key] = SetFit(bs, sim_M(similarity(s_use, th, mir), center(bs.box), xc), -1.0,
                                      "predicted" if 0 <= xc[0] < W and 0 <= xc[1] < H else "outside")
            continue
        log.append(f"pair G{g}/G{g + 1}: block NCC {sc_blk:.3f} at scale x{r_blk:.3f}")
        if s_size is None:
            s_size = s_use * r_blk

        # --- step 3: bar sets, coarse to fine, each predicted from those already found in this pair
        found_t, found_c = run_sets(psets, M_blk)
        if len(found_t) >= 2:
            layout = fit_layout(np.array(found_t), np.array(found_c), mir, similarity(s_size, th, mir))
        else:
            layout = M_blk
        pair_M[g] = layout
        n_m = sum(1 for bs in psets if fits[bs.key].how == "matched")
        log.append(f"pair G{g}/G{g + 1}: {n_m}/{len(psets)} bar sets matched; bar-set scale {s_size:.4f}"
                   f" (≈{tpl.pixel_um / s_size:.3f} µm/px), layout scale {scale_of(layout):.4f}")
        first = False

    # --- no block found: the view shows only corners of several pairs (part of G3's column, a few of G5's sets
    # by the corner of G4), so no pair's block is matched as a whole. Match the bar sets one by one instead,
    # coarse to fine across all pairs, starting from the pose search's placement; each is then predicted from
    # those already found near it. Stricter acceptance than inside a found block.
    if not pair_M:
        s_size = s_size or pose.s
        allsets = sorted((bs for g in tpl.pairs for bs in tpl.pair_sets(g)
                          if fits.get(bs.key) is None or fits[bs.key].how == "predicted"), key=lambda s_: -s_.w_t)
        ft, fc = run_sets(allsets, pose.M, radius_f=4.0, min_sc=0.6, only_inside=True)
        if len(ft) >= 4:
            L = fit_layout(np.array(ft), np.array(fc), mir, similarity(s_size, th, mir))
            layout = L
            for g in tpl.pairs:
                n_g = sum(1 for bs in tpl.pair_sets(g) if fits.get(bs.key) and fits[bs.key].how == "matched")
                if n_g >= 2:
                    pair_M[g] = L
                for bs in tpl.pair_sets(g):
                    v = fits.get(bs.key)
                    if v is not None and v.how == "predicted":
                        xc = apply(L, [center(bs.box)])[0]
                        v.M = sim_M(similarity(s_size, th, mir), center(bs.box), xc)
                        if not (0 <= xc[0] < W and 0 <= xc[1] < H):
                            v.how = "outside"
            log.append(f"no pair block found: {len(ft)} bar sets matched one by one from the pose search's placement")

    # --- outward pass: a coarser pair that is mostly outside the image (so its block couldn't be matched) may
    # still have bar sets in view. Predict them from the layout of the finest pair found inside it and match
    # those that lie inside the image (wider search, stricter acceptance).
    for g in reversed(tpl.pairs):
        if g in pair_M or s_size is None:
            continue
        inner = [g2 for g2 in tpl.pairs if g2 > g and g2 in pair_M]
        if not inner:
            continue
        psets = sorted(tpl.pair_sets(g), key=lambda s_: -s_.w_t)
        ft, fc = run_sets(psets, pair_M[min(inner)], radius_f=5.0, min_sc=0.6, only_inside=True)
        if ft:
            log.append(f"pair G{g}/G{g + 1}: {len(ft)} bar sets in view matched from the inner pair's layout")

    pf = PartsFit(pose, s_size or pose.s, fits, pair_M, log=log)
    pf.finest_pair, pf.coarsest_pair, pf.nest_b = tpl.pairs[-1], tpl.pairs[0], tpl.nest_b
    # score: how well the matched bar sets fit, times how much of the capture's bright structure they explain
    pf.dark = dark_fraction(cap, pf)
    pf.coverage = coverage(cap, pf)
    pf.coverage_outer = coverage(cap, pf, with_outer=True)
    pf.matched_sum = float(sum(max(0.0, v.score) for v in fits.values() if v.how == "matched"))
    pf.score = pf.matched_sum * pf.coverage * (1.0 - pf.dark) * (1.0 - 0.5 * pf.beyond) * (1.0 - 0.5 * pf.outer)
    return pf


def fit_sibling(cap: Pyramid, tpl: Template, pf: PartsFit, n: int) -> PartsFit:
    """The pose that sees the same bar sets as the template's pair n levels coarser (n < 0) or finer, from pf's fit."""
    p, b = pf.pose, tpl.nest_b
    N = np.array([[4.0, 0, -4 * b[0]], [0, 4.0, -4 * b[1]], [0, 0, 1]])
    M = pf.pair_M[max(pf.pair_M)] if pf.pair_M else p.M
    return fit_parts(cap, tpl, Pose(p.score, p.s * 4.0 ** n, p.th, p.mirror, p.polarity, M @ np.linalg.matrix_power(
        N if n > 0 else np.linalg.inv(N), abs(n))), pf.s_size * 4.0 ** n, near=True)


def refit_columns(cap: Pyramid, tpl: Template, pf: PartsFit, psf) -> list:
    """Find the columns of bar sets again that sit one element off, or weren't found. Slides space their elements
    differently from the template, so a column can be predicted between two elements, and as neighbors differ by only 12 %
    in size, all of its sets can then match the wrong ones. It shows: the bars measure another size, or hardly any set of
    a column in view is matched. Then each column (a group without the corner element 1 of the even ones) is tried from
    every place around it that looks like its first set, at the bar size the others agree on, and kept where its sets
    together match clearly better. The corner element of a moved group follows. Returns the groups that were moved."""
    H, W = cap.norm.shape
    px, _, _, wrong = pixel_size_from_bars(cap.img, pf, tpl)
    s_size = tpl.pixel_um / px if px and abs(math.log(tpl.pixel_um / px / pf.s_size)) < 0.12 else pf.s_size
    A = similarity(s_size, pf.pose.th, pf.pose.mirror)
    columns = {}
    for g in range(tpl.pairs[0], tpl.pairs[-1] + 2):
        sets = [v.bs for v in pf.fits.values() if v.bs.group == g and v.bs.w_t * s_size >= COLUMN_MIN_PX
                and not (g % 2 == 0 and v.bs.element == 1)]
        if len(sets) >= COLUMN_MIN_SETS:
            columns[g] = sorted(sets, key=lambda b: -b.w_t)

    def doubtful(g):
        seen = [v for v in (pf.fits[b.key] for b in columns[g]) if inside(v.M, v.bs.box, (H, W))]
        n = sum(1 for v in seen if v.how == "matched")
        return len(seen) >= COLUMN_MIN_SETS and (n < 0.5 * len(seen)
                                                or 2 * sum(1 for v in seen if v.bs.key in wrong) > len(seen))

    if not any(doubtful(g) for g in columns):
        return []

    def grow(sets, start):
        """The column's sets, coarse to fine, each searched near where the ones before it put it."""
        found = {}
        for bs in sets:
            xt, w_c = center(bs.box), bs.w_t * s_size
            near = sorted(found, key=lambda k: np.linalg.norm(center(pf.fits[k].bs.box) - xt))[:4]
            src = np.array([center(pf.fits[k].bs.box) for k in near])
            dst = np.array([apply(found[k][0], [c])[0] for k, c in zip(near, src)])
            L = start if not near else fit_layout(src, dst, pf.pose.mirror, A) if len(near) > 2 else sim_M(A, src[0], dst[0])
            xc = apply(L, [xt])[0]
            if not inside(sim_M(A, xt, xc), bs.box, (H, W), margin=0.0):
                continue
            f = max(1.0, w_c / 4.0)
            P = cap.get(f)[1]
            patch, M_tp = tpl.render_patch(P[:2, :2] @ A, bs.box, bs.w_t, sigma=psf[0] * P[0, 0], clip=psf[1],
                                           polarity=pf.pose.polarity)
            M, sc = search_patch(cap, patch, M_tp, f, xt, xc, 2.5 * w_c, 1)
            if M is not None and sc >= 0.6:
                found[bs.key] = (M, sc)
        return found

    def places(bs, xc, n=8):
        """The n best (place, NCC) for a set within COLUMN_REACH line widths of xc, two line widths or more apart."""
        w_c = bs.w_t * s_size
        f = max(1.0, w_c / 4.0)
        img, P = cap.get(f)
        patch, M_tp = tpl.render_patch(P[:2, :2] @ A, bs.box, bs.w_t, sigma=psf[0] * P[0, 0], clip=psf[1],
                                       polarity=pf.pose.polarity)
        r = int(COLUMN_REACH * w_c * P[0, 0])
        x0, y0 = np.floor(apply(P, [xc])[0] - apply(M_tp, [center(bs.box)])[0]).astype(int) - r
        win = cv2.warpAffine(img, np.float32([[1, 0, -x0], [0, 1, -y0]]),
                             (patch.shape[1] + 2 * r + 1, patch.shape[0] + 2 * r + 1), flags=cv2.INTER_NEAREST,
                             borderMode=cv2.BORDER_CONSTANT, borderValue=cap.bg)
        res, out, gap = ncc(win, patch).copy(), [], max(2, int(2 * w_c * P[0, 0]))
        to_c = np.linalg.inv(P) @ np.array([[1, 0, x0], [0, 1, y0], [0, 0, 1.0]]) @ M_tp
        for _ in range(n):
            _, sc, _, (x, y) = cv2.minMaxLoc(res)
            if sc < 0.6:
                break
            out.append((apply(to_c, [center(bs.box)])[0] + np.array([x, y]) / [P[0, 0], P[1, 1]], sc))
            res[max(0, y - gap):y + gap + 1, max(0, x - gap):x + gap + 1] = -1
        return out

    moved = []
    for g, sets in columns.items():
        now = [v for v in (pf.fits[b.key] for b in sets) if v.how == "matched"]
        seen = [b for b in sets if inside(pf.fits[b.key].M, b.box, (H, W))]
        if not seen:
            continue
        xt = center(seen[0].box)
        tries = [grow(sets[sets.index(seen[0]):], sim_M(A, xt, x))
                 for x, _ in places(seen[0], apply(pf.fits[seen[0].key].M, [xt])[0])]
        best = max(tries, key=lambda f: sum(sc for _, sc in f.values()), default={})
        gain = sum(sc for _, sc in best.values()) - sum(v.score for v in now if v.bs.key not in wrong)
        if len(best) < max(COLUMN_MIN_SETS, 0.6 * len(sets)) or gain < COLUMN_GAIN:
            continue
        src = np.array([center(pf.fits[k].bs.box) for k in best])
        dst = np.array([apply(M, [c])[0] for (M, _), c in zip(best.values(), src)])
        L = fit_layout(src, dst, pf.pose.mirror, A)
        for v in [v for v in pf.fits.values() if v.bs.group == g and v.bs.key not in best]:
            if v.how != "matched" or not (g % 2 == 0 and v.bs.element == 1):
                v.M = sim_M(A, center(v.bs.box), apply(L, [center(v.bs.box)])[0])
                x = apply(v.M, [center(v.bs.box)])[0]
                v.how = "predicted" if 0 <= x[0] < W and 0 <= x[1] < H else "outside"
        for k, (M, sc) in best.items():
            v = pf.fits[k]
            w_c = v.bs.w_t * s_size
            Mp, _ = ecc_polish(cap, tpl, M, v.bs.box, v.bs.w_t, max(1.0, w_c / 10.0), pf.pose.polarity, psf)
            if Mp is not None and np.linalg.norm(apply(Mp, [center(v.bs.box)]) - apply(M, [center(v.bs.box)])) < 0.3 * w_c:
                M = Mp
            pf.fits[k] = SetFit(v.bs, M, sc, "matched")
        moved.append(g)

    # The corner element 1 of a moved even group sits across the pair, so its column doesn't say where: it is taken where
    # both of its bar sets match after the same shift, away from every set already found.
    for g in [g for g in moved if g % 2 == 0]:
        pair = [v for v in pf.fits.values() if v.bs.group == g and v.bs.element == 1]
        if len(pair) != 2 or not any(v.how == "predicted" or v.how == "matched" and v.score < 0.6 for v in pair):
            continue
        taken = [apply(v.M, [center(v.bs.box)])[0] for v in pf.fits.values() if v.how == "matched" and v not in pair]
        w_c = pair[0].bs.w_t * s_size
        at = [apply(v.M, [center(v.bs.box)])[0] for v in pair]
        found = [[p for p in places(v.bs, x0) if all(np.linalg.norm(p[0] - t) > 4 * w_c for t in taken)]
                 for v, x0 in zip(pair, at)]
        both = [(p, q) for p in found[0] for q in found[1]
                if np.linalg.norm((p[0] - at[0]) - (q[0] - at[1])) < 1.5 * w_c]
        if both:
            for v, (x, score) in zip(pair, max(both, key=lambda b: b[0][1] + b[1][1])):
                M = sim_M(A, center(v.bs.box), x)
                Mp, _ = ecc_polish(cap, tpl, M, v.bs.box, v.bs.w_t, max(1.0, w_c / 10.0), pf.pose.polarity, psf)
                if Mp is not None and np.linalg.norm(apply(Mp, [center(v.bs.box)])[0] - x) < w_c:
                    M = Mp
                v.M, v.how, v.score = M, "matched", score
    if moved:
        pf.s_size = s_size
    return moved


def set_light(img: np.ndarray, M: np.ndarray, bs: BarSet):
    """Mean of the image over a bar set widened by a line width or 4 px, whichever is more: blur spreads a
    small bar set's light past its own footprint, but not far. None if it falls outside the image."""
    H, W = img.shape
    grow = max(1.0 * bs.w_t, 4.0 / scale_of(M))
    pts = np.round(apply(M, rect_corners(expand(bs.box, grow)))).astype(np.int32)
    x0, y0 = np.maximum(pts.min(0), 0)
    x1, y1 = np.minimum(pts.max(0) + 1, [W, H])
    if x1 - x0 < 1 or y1 - y0 < 1:
        return None
    m = np.zeros((y1 - y0, x1 - x0), np.uint8)
    cv2.fillConvexPoly(m, pts - [x0, y0], 1)
    return float(cv2.mean(img[y0:y1, x0:x1], m)[0]) if m.any() else None


def light_reference(cap: Pyramid, pf) -> tuple:
    """(background level, median light of the matched bar sets above it, sign) for the light tests.

    Light is measured on cap.flat(sign), the capture minus a smooth map of the empty slide's level, so the
    empty slide is at 0 everywhere, vignetted corners included. (An image-wide percentile had two faults: for
    dark bars the 30th percentile is a gray between bars and slide, so the reference came out negative and
    the light tests were off; and with vignetting, empty slide in a dim corner read as lit.)"""
    sign = 1.0 if pf.pose.polarity > 0 else -1.0
    bg = 0.0                                    # measured on cap.flat(sign): the empty slide is at 0
    ms = [set_light(cap.flat(sign), v.M, v.bs) for v in pf.fits.values() if v.how == "matched"]
    ms = [sign * (m - bg) for m in ms if m is not None]
    return bg, (float(np.median(ms)) if ms else 0.0), sign


def estimate_psf(cap: Pyramid, tpl: Template, pf) -> tuple:
    """Blur (Gaussian sigma, capture px) and saturation (clip level of the blurred template) that make the
    template look most like the capture, over the largest matched bar sets. Returns (sigma, clip, ncc)."""
    # mid-sized bar sets at full resolution: on large ones a few pixels of blur barely change the picture
    sets = sorted([v for v in pf.fits.values() if v.how == "matched" and 4 <= v.bs.w_t * scale_of(v.M) <= 30],
                  key=lambda v: -v.bs.w_t)[:8]
    if len(sets) < 2:
        return 0.0, 1.0, 0.0
    pol = pf.pose.polarity
    sigmas = [0.0] + list(np.round(0.5 * 1.2 ** np.arange(20), 2))      # 0.5 ... 16 px
    clips = [1.0, 0.85, 0.7, 0.55, 0.4, 0.3]
    score = np.zeros((len(sigmas), len(clips)))
    for v in sets:
        img, P = cap.get(1.0)
        PM = P @ v.M
        sharp, M_tp = tpl.render_patch(PM[:2, :2], v.bs.box, 1.5 * v.bs.w_t)
        Mq = M_tp @ np.linalg.inv(PM)                     # capture_f -> patch
        C = cv2.warpAffine(img, Mq[:2], sharp.shape[::-1], flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        c = (C - C.mean()).ravel()
        for i, sg in enumerate(sigmas):
            sp = sg * P[0, 0]
            b = cv2.GaussianBlur(sharp, (0, 0), sp) if sp > 0.3 else sharp
            if pol < 0:
                b = 1.0 - b
            for j, cl in enumerate(clips):
                m = (np.minimum(b, cl) / cl).ravel()
                m = m - m.mean()
                d = np.linalg.norm(m) * np.linalg.norm(c)
                score[i, j] += float(np.sum(m * c)) / d if d > 0 else 0.0     # (not @: numpy 2 macOS warnings)
    i, j = np.unravel_index(np.argmax(score), score.shape)
    return sigmas[i], clips[j], float(score[i, j] / len(sets))


def dark_fraction(cap: Pyramid, pf: PartsFit) -> float:
    """Share of the bar sets inside the image that the fit puts on dark background.

    A bar set blurred flat still puts its light where it is (about 60 % of a solid patch). So a predicted bar
    set with no light at all means the pose is wrong: typically the self-similar sibling that puts the
    template's finest pair where the slide has nothing (where groups 8/9 would be)."""
    H, W = cap.norm.shape
    bg, ref, sign = light_reference(cap, pf)
    if ref <= 0:
        return 0.0
    mean_in = lambda v: set_light(cap.flat(sign), v.M, v.bs)
    pf.beyond = 0.0
    g_f = max(pf.pair_M) if pf.pair_M else None
    if g_f is not None and g_f == pf.finest_pair:
        # light where a pair finer than the template's finest would sit (its 1/4 copy, nested inside it): the
        # capture then has a finer pair the pose can't account for, so the pose numbers the groups 2 too coarse
        b = pf.nest_b
        lit = n = 0
        for v in pf.fits.values():
            if v.bs.group not in (g_f, g_f + 1):
                continue
            box = [v.bs.box[0] / 4 + b[0], v.bs.box[1] / 4 + b[1], v.bs.box[2] / 4 + b[0], v.bs.box[3] / 4 + b[1]]
            ghost = SetFit(BarSet(v.bs.group + 2, v.bs.element, v.bs.tag, 0, v.bs.w_t / 4, box),
                           pf.pair_M[g_f], 0, "predicted")
            if not inside(ghost.M, box, (H, W)):
                continue
            m = mean_in(ghost)
            if m is None:
                continue
            n += 1
            # 0.4, not 0.15 as below: these sets are tiny, and blur from the pair around them (or from a digit
            # at the edge of an aberrated field) lights their spot to ~0.3 of the reference, while a real
            # finer pair there reads 0.45 or more
            lit += sign * (m - bg) >= 0.4 * ref
        pf.beyond = lit / n if n >= 6 else 0.0
    # the same test the other way: light where a pair coarser than the template's coarsest would sit (its 4x
    # copy around it) means the image shows a coarser pair, and the pose numbers the groups 2 too fine
    pf.outer = 0.0
    pf.outer_lit = []
    g_c = min(pf.pair_M) if pf.pair_M else None
    if g_c is not None and g_c == getattr(pf, "coarsest_pair", None):
        b = pf.nest_b
        lit = n = 0
        for v in pf.fits.values():
            if v.bs.group not in (g_c, g_c + 1):
                continue
            box = [4 * (v.bs.box[0] - b[0]), 4 * (v.bs.box[1] - b[1]), 4 * (v.bs.box[2] - b[0]),
                   4 * (v.bs.box[3] - b[1])]
            ghost = SetFit(BarSet(v.bs.group - 2, v.bs.element, v.bs.tag, 0, v.bs.w_t * 4, box),
                           pf.pair_M[g_c], 0, "predicted")
            if not inside(ghost.M, box, (H, W)):
                continue
            m = mean_in(ghost)
            if m is None:
                continue
            n += 1
            lit += sign * (m - bg) >= 0.15 * ref
            if sign * (m - bg) >= 0.15 * ref:
                pf.outer_lit.append(ghost)
        pf.outer = lit / n if n >= 6 else 0.0
        if n < 6 or pf.outer < 0.5:
            pf.outer_lit = []
    # only bar sets among the matched ones count: one beyond them all may be hidden by a field stop, the wall
    # of a well or vignetting, which says nothing about the pose. A wrong sibling's empty pair is nested
    # inside the matched ones, so it still counts.
    pts = [apply(v.M, rect_corners(v.bs.box)) for v in pf.fits.values() if v.how == "matched"]
    hull = cv2.convexHull(np.concatenate(pts).astype(np.float32)) if pts else None
    # Bar sets too small to match count too (down to a quarter pixel line width): the wrong sibling's empty
    # pair is often a quarter of a pair the capture just resolves, so it is too small to match but not to
    # see. Their light is measured over a box widened by 4 px, which dilutes a tiny set's light: the
    # threshold is scaled by the share of the box its bars cover, relative to a large set's.
    n_in = n_dark = 0
    for v in pf.fits.values():
        if v.how not in ("matched", "predicted", "too-small") or not inside(v.M, v.bs.box, (H, W)):
            continue
        w_c = v.bs.w_t * scale_of(v.M)
        if v.how == "too-small" and w_c < 0.25:
            continue
        if v.how != "matched" and hull is not None:
            c = apply(v.M, [center(v.bs.box)])[0]
            if cv2.pointPolygonTest(hull, (float(c[0]), float(c[1])), False) < 0:
                continue
        n_in += 1
        if v.how != "matched":
            m = mean_in(v)
            g = max(w_c, 4.0)
            dil = min(1.0, (7.0 * w_c) ** 2 / (5.0 * w_c + 2.0 * g) ** 2)
            if m is not None and sign * (m - bg) < 0.15 * ref * dil:
                n_dark += 1
    return n_dark / n_in if n_in else 0.0


def coverage(cap: Pyramid, pf: PartsFit, with_outer: bool = False) -> float:
    """Fraction of the capture's bright bar-like pixels that lie on a matched bar set (with_outer: or on a lit
    bar set of the coarser pair around the template, groups 0/1)."""
    f = max(1.0, cap.norm.shape[1] / 1024)
    img, S = cap.get(f)
    img = cv2.GaussianBlur(img, (0, 0), 1.0)
    u8 = np.clip(img * 255, 0, 255).astype(np.uint8)
    if pf.pose.polarity < 0:
        u8 = 255 - u8
    _, bright = cv2.threshold(u8, 0, 1, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    covered = np.zeros_like(bright)
    for v in pf.fits.values():
        if v.how == "matched":
            pts = apply(S @ v.M, rect_corners(expand(v.bs.box, 0.5 * v.bs.w_t)))
            cv2.fillConvexPoly(covered, np.round(pts).astype(np.int32), 1)
    for v in (getattr(pf, "outer_lit", []) if with_outer else []):   # the slide's coarser groups, lit there
        pts = apply(S @ v.M, rect_corners(expand(v.bs.box, 0.5 * v.bs.w_t)))
        cv2.fillConvexPoly(covered, np.round(pts).astype(np.int32), 1)
    n = bright.sum()
    return float((bright & covered).sum() / n) if n else 0.0


# --------------------------------------------------------------------------------------------------
# step 4: measurement
# --------------------------------------------------------------------------------------------------

_COEF = (None, None)


def coef_of(img: np.ndarray) -> np.ndarray:
    """Cubic-spline coefficients of an image (the last one is kept: they serve every bar set)."""
    global _COEF
    if _COEF[0] is not img:
        _COEF = (img, spline_filter(np.asarray(img, float), order=3))
    return _COEF[1]


CENTER_REACH = 0.35        # center_polish: moves a bar set at most this far across its bars (line widths)
CENTER_REACH_FAR = 0.8     # ... or this far if the bars modulate more toward the edge of that (a whole width is the gaps)
PROFILE_SPAN = (0.15, 0.85)  # part of the bars' length the profile is read from
ISOLATED_RATIO = 0.55      # a failed element is stepped over only if it reads less than this share of both neighbors


def center_polish(coef: np.ndarray, M: np.ndarray, bs: BarSet, polarity=1):
    """Center a bar set across its bars where their fundamental is strongest in the raw image (coef: its cubic-spline
    coefficients). The area fits leave a set some 0.05-0.15 line widths off, and any error in position lowers the
    contrast, never raises it, so it reads low on average. Returns M shifted, or M if there is no peak within reach."""
    w, s = bs.w_t, scale_of(M)
    n = max(25, int(10 * w * s))
    u = ((np.arange(n) + 0.5) / n * 5 - 2.5) * w                       # across the bars, from the set's center
    v = np.linspace(-1.5, 1.5, int(np.clip(3 * w * s, 9, 31))) * w      # along them
    k = np.cos(np.pi * u / w)
    k = polarity * (k - k.mean())
    c = center(bs.box)
    across, along = (np.array([0.0, 1.0]), np.array([1.0, 0.0])) if bs.tag == "H" else (np.array([1.0, 0.0]), np.array([0.0, 1.0]))
    U, V = np.meshgrid(u, v)

    def strength(d):
        q = apply(M, (c + (U + d * w)[..., None] * across + V[..., None] * along).reshape(-1, 2))
        z = map_coordinates(coef, [q[:, 1], q[:, 0]], order=3, mode="nearest", prefilter=False).reshape(U.shape)
        return float(np.sum(z.mean(0) * k))

    def peak(d, reach):
        g = d + np.linspace(-reach, reach, 11)
        f = [strength(x) for x in g]
        return g, f, int(np.argmax(f))

    d, reach = 0.0, CENTER_REACH
    for step in range(2):
        g, f, i = peak(d, reach)
        if step == 0 and not 0 < i < 10:                 # further off (a set placed from its neighbors, not matched)
            reach = CENTER_REACH_FAR
            g, f, i = peak(d, reach)
        if not 0 < i < 10:
            return M
        q = f[i - 1] - 2 * f[i] + f[i + 1]
        d = g[i] + ((g[1] - g[0]) * 0.5 * (f[i - 1] - f[i + 1]) / q if q < 0 else 0.0)
        reach *= 0.3
    T = np.eye(3)
    T[:2, 2] = d * w * across
    return M @ T


def bar_profile(img: np.ndarray, M: np.ndarray, bs: BarSet, n_along=24):
    """Profile across a bar set (u in line widths, 0..5) halfway along its bars: a parabola fitted along the middle
    of the bars (PROFILE_SPAN) at every u, evaluated at its center."""
    x0, y0 = bs.box[0], bs.box[1]
    w = bs.w_t
    n_across = max(41, int(5 * w * scale_of(M) * 4))
    u = np.linspace(0, 5 * w, n_across)
    a = np.linspace(*PROFILE_SPAN, n_along)
    U, V = np.meshgrid(u, a * 5 * w)
    pts = np.stack([x0 + V, y0 + U], -1) if bs.tag == "H" else np.stack([x0 + U, y0 + V], -1)
    c = apply(M, pts.reshape(-1, 2))
    vals = map_coordinates(coef_of(img), [c[:, 1], c[:, 0]], order=3, mode="nearest", prefilter=False).reshape(U.shape)
    # least squares for c0 + c2 (a - 0.5)^2: c0, the value halfway along, is a fixed weighting of the samples
    q = (a - 0.5) ** 2
    wt = 1.0 / n_along - (q - q.mean()) * q.mean() / np.sum((q - q.mean()) ** 2)
    return u / w, np.sum(wt[:, None] * vals, 0)


def region_light(img: np.ndarray, M: np.ndarray, bs: BarSet, n_along=COVER_SLICES):
    """Light in a bar set's region, per slice along the central COVER_ALONG of the bars.

    Returns (level, dark): each slice's mean level, and the lower of its bar and gap samples (pooled,
    this gives the camera's dark floor). See COVER_FAIL."""
    x0, y0 = bs.box[0], bs.box[1]
    w = bs.w_t
    n_across = max(41, int(5 * w * scale_of(M) * 4))
    u = np.linspace(0, 5 * w, n_across)
    half = COVER_ALONG / 2.0
    v = np.linspace(0.5 - half, 0.5 + half, n_along) * 5 * w
    U, V = np.meshgrid(u, v)
    pts = np.stack([x0 + V, y0 + U], -1) if bs.tag == "H" else np.stack([x0 + U, y0 + V], -1)
    c = apply(M, pts.reshape(-1, 2))
    vals = map_coordinates(img, [c[:, 1], c[:, 0]], order=1, mode="nearest").reshape(U.shape)
    uw = u / w
    bars = np.array([np.interp([0.5, 2.5, 4.5], uw, row).mean() for row in vals])
    gaps = np.array([np.interp([1.5, 3.5], uw, row).mean() for row in vals])
    return (3 * bars + 2 * gaps) / 5.0, np.minimum(bars, gaps)


def light_trend(light: dict, centers: dict, shape) -> dict:
    """How the light changes across the field, at every bar set: a plane fitted to the log of their light, with little
    weight on the sets far from it (the blocked ones). 1 at the median set; 1 everywhere with too few to fit it."""
    keys = [q for q in light if light[q] > 1e-6]
    if len(keys) < COVER_MIN_TREND:
        return dict.fromkeys(light, 1.0)
    H, W = shape
    X = lambda ks: np.array([[1.0, *((centers[q] - (W / 2, H / 2)) / (max(H, W) / 2))] for q in ks])
    A, y = X(keys), np.log([light[q] for q in keys])
    wt = np.ones(len(y))
    for _ in range(30):
        c = np.linalg.lstsq(A * wt[:, None], y * wt, rcond=None)[0]
        res = y - A @ c
        s = max(1.4826 * float(np.median(np.abs(res - np.median(res)))), 0.01)
        wt = 1.0 - np.clip(res / (4.0 * s), -1, 1) ** 2 + 1e-6
    fit = X(list(light)) @ c
    return dict(zip(light, np.exp(fit - np.median(fit))))


def blocked_share(sets: list[dict], lights: dict, centers: dict, shape) -> float:
    """Set `covered_H`, `covered_V` and `covered` (blocked share of the light, see COVER_FAIL) on the measured rows
    `sets` (coarse to fine), and return the camera's dark floor. `lights` maps (group, element, tag) -> region_light(),
    `centers` the same keys -> the set's place in the image, of that `shape`."""
    dark = [d for (lv, d) in lights.values()]
    floor = float(np.percentile(np.concatenate(dark), 1)) if dark else 0.0
    light = {(r["group"], r["element"], t): float(np.maximum(lights[(r["group"], r["element"], t)][0] - floor, 0.0).mean())
             for r in sets for t in ("H", "V") if (r["group"], r["element"], t) in lights}
    trend = light_trend(light, centers, shape)
    flat = {q: v / trend[q] for q, v in light.items()}
    k = lambda q: 6 * q[0] + q[1]
    for r in sets:
        r["covered_H"] = r["covered_V"] = r["covered"] = None
        for tag in ("H", "V"):
            q = (r["group"], r["element"], tag)
            near = [o for o in light if o != q and abs(k(o) - k(q)) <= COVER_SPAN]
            if q not in light or len(near) < COVER_N_REF:
                continue
            refs = [float(np.median([v[o] for o in near])) for v in (light, flat)]
            if min(refs) > 1e-6:
                lost = min(1.0 - light[q] / refs[0], 1.0 - flat[q] / refs[1])
                r[f"covered_{tag}"] = round(float(np.clip(lost, 0.0, 1.0)), 4)
        have = [r[f"covered_{t}"] for t in ("H", "V") if r[f"covered_{t}"] is not None]
        r["covered"] = max(have) if have else None
    return floor


def clear_field(img: np.ndarray, r: int = EDGE_ENV_R) -> np.ndarray:
    """The level of the slide's clear field at every pixel: a max filter whose radius spans a bar period
    returns the clear side of every set, whatever the bars under it are doing. Separable, so two passes."""
    v = cv2.dilate(img.astype(np.float32), np.ones((1, r | 1), np.uint8))
    return cv2.dilate(v, np.ones((r | 1, 1), np.uint8))


def half_plane(img: np.ndarray, floor: float):
    """Find a straight edge across the field, or return None. See EDGE_HALF_PLANE.

    Returns (nx, ny, d, alpha, clear): the light is blocked where nx*x + ny*y <= d, and alpha of it is gone;
    clear is the clear field's level in front of it, above the floor.
    The boundary is read off the clear-field envelope, so the chart's own bars play no part in it."""
    env = clear_field(img)
    small = cv2.resize(env, None, fx=1.0 / EDGE_DS, fy=1.0 / EDGE_DS, interpolation=cv2.INTER_AREA)
    small = cv2.GaussianBlur(small, (0, 0), 2.0)
    H, W = small.shape
    if H < 16 or W < 16:
        return None
    gx = cv2.Sobel(small, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(small, cv2.CV_32F, 0, 1, ksize=3)
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    nb, best = 160, None
    for deg in range(0, 180, 2):
        t = math.radians(deg)
        nx, ny = math.cos(t), math.sin(t)
        proj = X * nx + Y * ny
        lo, hi = float(proj.min()), float(proj.max())
        if hi - lo < 1e-6:
            continue
        b = np.clip(((proj - lo) / (hi - lo) * (nb - 1)).astype(np.int32), 0, nb - 1).ravel()
        cnt = np.bincount(b, minlength=nb)
        gn = np.divide(np.bincount(b, weights=(gx * nx + gy * ny).ravel(), minlength=nb),
                       np.maximum(cnt, 1))
        k = int(np.argmax(np.abs(gn)))
        # how far a step at k beats a straight ramp, on the LEVEL profile: a vignette is a ramp
        lev = np.divide(np.bincount(b, weights=small.ravel(), minlength=nb), np.maximum(cnt, 1))
        keep = cnt > 20
        xs = np.flatnonzero(keep).astype(float)
        ys = lev[keep]
        left, right = ys[xs <= k], ys[xs > k]
        if left.size < 5 or right.size < 5:
            continue
        step_res = float(((left - left.mean()) ** 2).sum() + ((right - right.mean()) ** 2).sum())
        A = np.stack([np.ones_like(xs), xs], 1)
        c, *_ = np.linalg.lstsq(A, ys, rcond=None)
        ramp_res = float(((ys - A @ c) ** 2).sum())
        wins = ramp_res / max(step_res, 1e-9)
        if best is None or wins > best[0]:
            best = (wins, nx, ny, lo + (hi - lo) * k / (nb - 1), float(np.sign(gn[k])))
    if best is None or best[0] <= EDGE_STEP_WINS:
        return None
    wins, nx, ny, d, sgn = best
    d_full = d * EDGE_DS
    Yf, Xf = np.mgrid[0:img.shape[0], 0:img.shape[1]]
    side = (d_full - (Xf * nx + Yf * ny)) * (1.0 if sgn > 0 else -1.0)   # > 0 where the light is blocked
    off = EDGE_AWAY * EDGE_ENV_R
    a, b2 = env[side > off], env[side < -off]        # read the two levels clear of the softened boundary
    if a.size < 2000 or b2.size < 2000:                 # boundary too near a corner to stand that far off
        a, b2 = env[side > 0], env[side <= 0]
    if a.size < 2000 or b2.size < 2000:
        return None
    la, lb = float(np.median(a)) - floor, float(np.median(b2)) - floor
    if lb <= 1e-6 or la >= lb:
        return None
    alpha = float(np.clip(1.0 - la / lb, 0.0, 1.0))
    if alpha <= EDGE_ALPHA:
        return None
    return (nx * (1.0 if sgn > 0 else -1.0), ny * (1.0 if sgn > 0 else -1.0),
            d_full * (1.0 if sgn > 0 else -1.0), alpha, lb)


def edge_darkens(shares: dict, lights: dict, floor: float, clear: float) -> bool:
    """Whether the bar sets behind a half plane are darker for it. `shares`: (group, element, tag) -> the blocked
    share half_plane_share() gives; `lights`: the same keys -> region_light(); `clear`: the clear field's level in
    front. With no set behind it there is nothing to confirm it, and nothing it would change. With too few in front
    to compare with, what a set would let through is taken from the clear field: at least the two gaps' fifths."""
    lit = {q: float(np.maximum(lights[q][0] - floor, 0.0).mean()) for q in shares if q in lights}
    behind = [q for q in lit if shares[q] > COVER_FAIL]
    front = [q for q in lit if shares[q] <= 0.02]
    if not behind:
        return False
    k = lambda q: 6 * q[0] + q[1]
    n_ok = 0
    for q in behind:
        ref = 0.4 * clear if len(front) < COVER_N_REF else \
            float(np.median([lit[o] for o in sorted(front, key=lambda o: abs(k(o) - k(q)))[:EDGE_N_REF]]))
        n_ok += ref > 1e-6 and 1.0 - lit[q] / ref >= EDGE_CONFIRM * shares[q]
    return n_ok >= EDGE_CONFIRM_SETS * len(behind)


def half_plane_share(hp, M: np.ndarray, bs: BarSet, n_along=COVER_SLICES) -> float:
    """The share of a bar set's sampled region that falls behind the half plane, times what it blocks."""
    nx, ny, d, alpha = hp[:4]
    x0, y0 = bs.box[0], bs.box[1]
    w = bs.w_t
    u = np.linspace(0, 5 * w, max(41, int(5 * w * scale_of(M) * 4)))
    half = COVER_ALONG / 2.0
    v = np.linspace(0.5 - half, 0.5 + half, n_along) * 5 * w
    U, V = np.meshgrid(u, v)
    pts = np.stack([x0 + V, y0 + U], -1) if bs.tag == "H" else np.stack([x0 + U, y0 + V], -1)
    c = apply(M, pts.reshape(-1, 2))
    return float(np.mean((c[:, 0] * nx + c[:, 1] * ny) <= d)) * alpha


def mark_blocked(img: np.ndarray, rows: list, meas: list, lights: dict, geoms: dict) -> float:
    """Set `covered` (see blocked_share) on the rows, the share of its light a set has lost; find_limit leaves out one
    that has lost much and also fails. Returns the share of the light a straight edge across the field takes, 0 with
    none. `geoms`: (group, element, tag) -> (M, bar set)."""
    for r in rows:
        r["covered"] = r["covered_H"] = r["covered_V"] = None
    if not meas:
        return 0.0
    centers = {q: apply(M, center(bs.box)[None])[0] for q, (M, bs) in geoms.items()}
    floor = blocked_share(meas, lights, centers, img.shape)
    hp = half_plane(img, floor) if EDGE_HALF_PLANE else None
    shares = {}
    if hp is not None:
        shares = {(r["group"], r["element"], t): round(half_plane_share(hp, *geoms[(r["group"], r["element"], t)]), 4)
                  for r in meas if not r["above_nyquist"] for t in ("H", "V") if (r["group"], r["element"], t) in geoms}
        if not edge_darkens(shares, lights, floor, hp[4]):
            hp, shares = None, {}
    for r in meas:
        for t in ("H", "V"):            # the neighbor comparison misses a straight edge: the larger of the two shares
            share = shares.get((r["group"], r["element"], t))
            if share is not None and (r[f"covered_{t}"] is None or share > r[f"covered_{t}"]):
                r[f"covered_{t}"] = share
        have = [r[f"covered_{t}"] for t in ("H", "V") if r[f"covered_{t}"] is not None]
        r["covered"] = max(have) if have else None
    return hp[3] if hp is not None else 0.0


def pixel_size_from_bars(img: np.ndarray, pf, tpl: Template) -> tuple:
    """(µm per pixel, its standard error, bar sets used, sets of another size) from the bars themselves: the distance from an edge of the first
    bar to the same edge of the third is 4 line widths, whatever the blur, the exposure or the printed bars' width. The
    scale the fit settles on (pixel_size_um_from_fit) rests on how the whole blurred set correlates, and can be some
    percent off. A set placed on its neighbor (an element is 12 % larger or smaller than the next) gives a scale of its
    own: most sets decide, and the others are listed (names). None where too few bars are wide enough (3 px)."""
    vals, wts, names = [], [], []
    for name, v in pf.fits.items():
        if v.how != "matched" or not inside(v.M, v.bs.box, img.shape):
            continue
        bs, w = v.bs, v.bs.w_t
        w_px = w * scale_of(v.M)
        if w_px < 3:
            continue
        x0, y0 = bs.box[0], bs.box[1]
        u = np.linspace(-0.6 * w, 5.6 * w, max(60, int(6.2 * w_px * 4)))
        a = np.linspace(0.25, 0.75, 24) * 5 * w
        U, V = np.meshgrid(u, a)
        pts = np.stack([x0 + V, y0 + U], -1) if bs.tag == "H" else np.stack([x0 + U, y0 + V], -1)
        c = apply(v.M, pts.reshape(-1, 2))
        pr = map_coordinates(img, [c[:, 1], c[:, 0]], order=1, mode="nearest").reshape(U.shape).mean(0) * pf.pose.polarity
        t = u / w
        # each edge's half level from the plateaus on its two sides
        lv = [float(np.interp(q, t, pr)) for q in (-0.5, 0.5, 1.5, 2.5, 3.5, 4.5, 5.5)]
        e = []
        for k in range(6):
            half = 0.5 * (lv[k] + lv[k + 1])
            j = np.flatnonzero((t > k - 0.5) & (t < k + 0.5))
            d = (pr[j] - half) * (1 if k % 2 == 0 else -1)
            x = np.flatnonzero((d[:-1] < 0) & (d[1:] >= 0))
            if len(x) != 1 or abs(lv[k] - lv[k + 1]) < 0.3 * (max(lv) - min(lv)):
                break
            i = j[x[0]]
            f = -d[x[0]] / (d[x[0] + 1] - d[x[0]])
            e.append(t[i] + f * (t[i + 1] - t[i]))
        if len(e) < 6:
            continue
        J = np.array(v.M, float)[:2, :2]
        step = float(np.linalg.norm(J @ (np.array([0.0, 1.0]) if bs.tag == "H" else np.array([1.0, 0.0]))))
        for i in (0, 1):
            vals.append(4 * w * tpl.pixel_um / ((e[i + 4] - e[i]) * w * step))
            wts.append(w_px)
            names.append(name)
    if len(vals) < 4:
        return None, None, 0, []
    vals, wts = np.array(vals), np.array(wts)
    near = np.array([np.sum(np.abs(np.log(vals / q)) < 0.015) for q in vals])           # the scale most sets agree on
    mid = float(np.median(vals[np.abs(np.log(vals / vals[int(np.argmax(near))])) < 0.015]))
    dev = np.abs(vals - mid)
    ok = dev < 0.03 * mid
    keep = dev <= 4 * 1.4826 * float(np.median(dev[ok])) + 1e-4 * mid
    m = float(np.average(vals[keep], weights=wts[keep] ** 2))
    err = float(math.sqrt(np.sum(wts[keep] ** 4 * (vals[keep] - m) ** 2)) / np.sum(wts[keep] ** 2))
    k = 2 ** getattr(pf, "goff", 0)
    wrong = sorted({n for n, d in zip(names, dev) if d > 0.05 * mid})
    return m / k, err / k, int(keep.sum()) // 2, wrong


def scan_line(img: np.ndarray, M: np.ndarray, bs: BarSet, pad=1.5):
    """Independent check: ONE scan line through the center of the bar set, across the bars, reading the
    nearest raw pixel (no interpolation, no averaging), one sample per capture pixel. u in line widths
    (bars at 0..1, 2..3, 4..5), from -pad to 5 + pad; also the pixel (x, y) read for each sample."""
    x0, y0 = bs.box[0], bs.box[1]
    w = bs.w_t
    step = 1.0 / scale_of(M)                       # one capture pixel, in template px
    u = np.arange(-pad * w, (5 + pad) * w + 1e-9, step)
    v = np.full_like(u, 2.5 * w)
    pts = np.stack([x0 + v, y0 + u], -1) if bs.tag == "H" else np.stack([x0 + u, y0 + v], -1)
    c = np.rint(apply(M, pts)).astype(int)
    H, W = img.shape
    c[:, 0] = np.clip(c[:, 0], 0, W - 1)
    c[:, 1] = np.clip(c[:, 1], 0, H - 1)
    return u / w, img[c[:, 1], c[:, 0]].astype(float), c


def spline_response(f) -> np.ndarray:
    """Frequency response of cubic-spline interpolation (cycles/px): sinc⁴ f / (2/3 + 1/3 cos 2πf)."""
    f = np.minimum(np.abs(f), 0.5)
    return np.sinc(f) ** 4 / (2 / 3 + np.cos(2 * np.pi * f) / 3)


def interp_loss(M: np.ndarray, bs: BarSet) -> float:
    """How much the cubic-spline profile loses of the bars' fundamental, as a factor (1 = nothing).
    Interpolating between pixels damps fine detail: about 17 % at 1.25 px lines, 3 % at 1.7 px, nothing
    above 3 px. The across-bar direction in the capture splits the frequency over x and y."""
    e = np.array([0.0, 1.0]) if bs.tag == "H" else np.array([1.0, 0.0])
    d = M[:2, :2] @ e
    w_c = bs.w_t * float(np.linalg.norm(d))
    f = 1.0 / (2 * w_c) if w_c > 0 else 0.5
    dh = np.abs(d) / max(float(np.linalg.norm(d)), 1e-12)
    return float(max(spline_response(f * dh[0]) * spline_response(f * dh[1]), 0.6))


def michelson(u_w, prof, polarity):
    bars = np.interp([0.5, 2.5, 4.5], u_w, prof).mean()
    gaps = np.interp([1.5, 3.5], u_w, prof).mean()
    if polarity < 0:
        bars, gaps = gaps, bars
    return float((bars - gaps) / (bars + gaps)) if bars + gaps > 0 else float("nan")


def lockin(u_w, prof, polarity):
    """Amplitude of the fundamental (period 2 line widths) relative to the mean."""
    m = prof.mean()
    a = 2 * np.mean((prof - m) * np.cos(math.pi * (u_w - 0.5)))   # +1 at the bar centers
    return float(polarity * a / m) if m > 0 else float("nan")


def clipping_level(raw: np.ndarray):
    """The value the camera clips at, or None if nothing is clipped: many pixels share the top value."""
    top = float(raw.max())
    return top if top > 0 and float(np.mean(raw >= top)) > 1e-4 else None


def element_index(r) -> int:
    return 6 * r["group"] + r["element"] - 1


def find_limit(rows, contrast, skip_isolated=1) -> tuple:
    """(the limit's row or None, isolated failures and obscured elements stepped over, the measured rows without the
    blocked and obscured ones), from the rows' contrast_H and contrast_V. Sets "passes", "light_blocked" and "obscured" in
    the rows; "covered" (mark_blocked) and "not_measurable" are taken from them."""
    for r in rows:
        r["passes"] = bool(r["in_image"] and r["located"] and not r["above_nyquist"]
                           and r["contrast_H"] >= contrast and r["contrast_V"] >= contrast)
        r["obscured"] = r["light_blocked"] = False
    limit, skipped = None, []
    meas = [r for r in rows if r["in_image"] and r["located"] and (r["passes"] or not r["not_measurable"])]
    # Blocked: something on the slide takes the light of a bar set, and it fails. That may be the dirt and not the
    # optics, so it is left out before anything else is decided (see COVER_FAIL). A dimmed set that still passes is
    # resolved, and counts. Sets above Nyquist lose light steeply with frequency and can't reach the limit anyway, so
    # they are left alone.
    for r in meas:
        r["light_blocked"] = not r["passes"] and not r["above_nyquist"] and r["covered"] is not None \
            and r["covered"] > COVER_FAIL
    meas = [r for r in meas if not r["light_blocked"]]
    # Obscured: a failing element that reads far below several finer ones in the same direction. Blur
    # can't do that (dust, damage, a set cut by the frame edge or measured a line width off), so it is
    # stepped over wherever it is, the coarsest element included. Same rule as the matched-filter reader.
    for r in meas:
        if r["passes"] or r["above_nyquist"]:
            continue
        for q in ("H", "V"):
            c = r[f"contrast_{q}"]
            if not c < contrast:
                continue
            finer = sorted((o[f"contrast_{q}"] for o in meas
                            if element_index(r) < element_index(o) <= element_index(r) + OBSCURED_SPAN
                            and not o["above_nyquist"]
                            and o[f"contrast_{q}"] == o[f"contrast_{q}"]), reverse=True)
            if len(finer) >= OBSCURED_N_REF and finer[OBSCURED_N_REF - 1] >= c + OBSCURED_GAP \
                    and finer[OBSCURED_N_REF - 1] >= contrast + OBSCURED_MIN_REF:
                r["obscured"] = True
    obscured = [f"G{r['group']}E{r['element']}" for r in meas if r["obscured"]]
    meas = [r for r in meas if not r["obscured"]]
    for i, r in enumerate(meas):
        if r["above_nyquist"]:
            break
        if r["passes"]:
            limit = r
            continue
        nxt = meas[i + 1] if i + 1 < len(meas) else None
        if len(skipped) < skip_isolated and limit is not None and nxt is not None and nxt["passes"] \
                and not nxt["above_nyquist"] \
                and any(r[c] < contrast and r[c] < ISOLATED_RATIO * min(meas[i - 1][c], nxt[c])
                        for c in ("contrast_H", "contrast_V")):
            skipped.append(f"G{r['group']}E{r['element']}")
            continue
        break
    return limit, skipped, obscured, meas


def direction_limits(rows, contrast, skip_isolated=1) -> dict:
    """{"H": row or None, "V": row or None}: the limit of the horizontal and of the vertical lines alone, by the rule of
    find_limit. Never coarser than the limit of both, where each direction reached the threshold."""
    both, out = find_limit([dict(r) for r in rows], contrast, skip_isolated)[0], {}
    for q in ("H", "V"):
        one = find_limit([dict(r, contrast_H=r[f"contrast_{q}"], contrast_V=r[f"contrast_{q}"]) for r in rows],
                         contrast, skip_isolated)[0]
        out[q] = max((r for r in (one, both) if r is not None), key=element_index, default=None)
    return out


def inside(M, box, shape, margin=1.0):
    c = apply(M, rect_corners(box))
    H, W = shape
    return bool((c[:, 0] >= margin).all() and (c[:, 1] >= margin).all()
                and (c[:, 0] <= W - 1 - margin).all() and (c[:, 1] <= H - 1 - margin).all())


# --------------------------------------------------------------------------------------------------
# main routine
# --------------------------------------------------------------------------------------------------

class _DigitSet:
    """A bar set as the matched-filter reader's digit reader sees it: center and line width in image px."""
    def __init__(self, M, bs):
        self.x, self.y = apply(M, [center(bs.box)])[0]
        self.w = bs.w_t * scale_of(M)


class _DigitElement:
    def __init__(self, k, h, v, detected):
        self.r, self.h, self.v, self.detected = k, h, v, detected


def read_printed_groups(cap: Pyramid, pf: PartsFit, log=None) -> dict | None:
    """Read the slide's printed group numbers under the fitted pose, with the matched-filter reader's digit
    reader (../USAF_matched_filter_reader/group_digits.py). The bar sets alone fix the numbering only up to
    steps of two groups (each group pair is an exact 1/4-scale copy of the pair around it), so a view of
    groups 2-7 on one slide and of groups 4-9 on a high-resolution slide look alike. The printed numbers
    tell them apart. The slide's own element numbers (1-6) next to the bars are the reference digits, in the
    slide's font, blur and exposure; each group number is compared with the digit every shift of 0, +-2 or
    +-4 groups predicts there. Returns the digit reader's result with "shift" (groups to add to the template's
    labels, or None when the numbers don't decide), or None when it can't run."""
    try:
        import sys
        mf = str(HERE.parent / "USAF_matched_filter_reader")
        if mf not in sys.path:
            sys.path.insert(0, mf)
        import group_digits
    except Exception as e:                       # the matched-filter folder isn't there: skip, don't fail
        if log:
            log(f"printed group numbers not read ({type(e).__name__}: {e})")
        return None
    H, W = cap.norm.shape
    by_el = {}
    for v in pf.fits.values():
        if v.how in ("matched", "predicted") and inside(v.M, v.bs.box, (H, W)):
            by_el.setdefault((v.bs.group, v.bs.element), {})[v.bs.tag] = v
    els, groups = [], set()
    for (g, e), d in by_el.items():
        h, vv = d.get("H"), d.get("V")
        det = h is not None and vv is not None and h.how == "matched" and vv.how == "matched"
        els.append(_DigitElement(6 * g + e - 1, _DigitSet(h.M, h.bs) if h else None,
                                 _DigitSet(vv.M, vv.bs) if vv else None, det))
        if det:
            groups.add(g)
    if not groups:
        return None
    pairs = {g - g % 2 for g in groups}
    # shifts that keep every group in view between 0 and 9 (groups -2/-1 print a minus sign the references
    # can't tell from "1"; 9 is the finest group printed on any standard slide)
    shifts = [d for d in (-4, -2, 0, 2, 4) if min(groups) + d >= 0 and max(groups) + d <= 9]
    if 0 not in shifts:
        shifts.append(0)
    img = np.asarray(cap.img, dtype=np.float64)
    try:
        dg = group_digits.read_group_numbers(img, els, 0, float(pf.pose.polarity), [6 * d for d in shifts],
                                             single=len(pairs) == 1, turned=False)     # (the fit knows which are H)
    except Exception as e:
        if log:
            log(f"printed group numbers not read ({type(e).__name__}: {e})")
        return None
    dg["shift"] = None if dg["best"] is None else dg["best"] // 6
    if dg["shift"] is None and not dg.get("transposed") == "undecided":
        dg["shift"], how = group_digits.shift_with_mismatches(dg)
        if dg["shift"] is None:
            dg["shift"], how = group_digits.shift_by_seven(dg)
        if dg["shift"] is not None:
            dg["decided_by"] = how
    return dg


def read_usaf(image_path, tpl: Template, contrast=0.2, pixel_size=None, polarity="auto", black_level=0.0,
              out_dir=None, plots=True, verbose=True, plot_width=None, plot_ext=".png", skip_isolated=1,
              return_fit=False, scanline_csv=True, mtf=True, aberrations=False, wavelengths_um=(0.47, 0.55, 0.63),
              airy_radius_px=None, na=None, scale_guess=None, start=None, second=None, correct_exposure=True):
    """scale_guess: µm per pixel, roughly (within x/÷1.6), from elsewhere: it settles which of the self-similar groups are
    in view, and nothing else (unlike pixel_size, which is taken as exact).
    start: poses to start from instead of searching for them (USAF_reader/read_usaf.py, from the matched filter).
    second: {(group, element, "H" or "V"): contrast} from another placement of the same bar sets, None where that one
    could not measure. A box off its bars can only lose contrast, so where the two differ the higher one counts.
    correct_exposure: estimate the contrast of clipped bar sets from their unclipped pixels (usaf_exposure.py); the
    contrast as it appears in the image stays in contrast_measured_H/V, and its limit in result_uncorrected.
    plot_width / plot_ext: shrink the overlay and check images (e.g. 1200, ".jpg") for galleries.
    scanline_csv: write <stem>_registration_scanlines.csv (the values behind the scan-line plot).
    mtf: estimate the system's PSF and MTF from the registered bars (usaf_mtf.py), near the limit.
    aberrations: fit a Seidel wavefront to PSFs across the field (usaf_aberrations.py; about a minute).
    wavelengths_um: the light's wavelengths (equal weights); airy_radius_px: 0.61 lambda / NA in px at 0.55 µm,
    if known (else fitted); na: the objective's numerical aperture, which gives it (with the pixel size)."""
    t_start = time.time()
    image_path = Path(image_path)
    raw = load_capture(image_path) - float(black_level)
    cap = Pyramid(raw)
    H, W = raw.shape
    log = []

    def say(msg):
        log.append(msg)
        if verbose:
            print(msg, flush=True)

    # --- step 1: pose search (template 1/8 to 2x the image width), then its self-similar siblings
    Tw = tpl.shape[1]
    t = time.time()
    s_min, s_max = 0.12 * W / Tw, 16.0 * W / Tw          # whole template >= 1/8 image; finest pair <= image
    if scale_guess and not start:
        # only scales that a sibling of the right one can have (the groups repeat every two, at a quarter of the size)
        s_g, near = tpl.pixel_um / scale_guess, 1.5
        poses = [p for n in range(-3, 4) for lo, hi in [(max(s_min, s_g * 4.0 ** n / near), min(4.0 * W / Tw, s_g * 4.0 ** n * near))]
                 if hi > 1.05 * lo for p in pose_search(cap, tpl, lo, hi, polarity)]
        poses.sort(key=lambda p: -p.score)
    else:
        poses = []
    if start:
        poses = sorted(start, key=lambda p: -p.score)
    poses = poses or pose_search(cap, tpl, s_min, 2.0 * W / Tw, polarity)
    say(f"pose search: {len(poses)} poses in {time.time() - t:.1f}s; edge angle {math.degrees(edge_angle(cap.norm)):.2f}°")

    def top_families(poses, k=2):
        out = []
        for p in poses:
            # (under a rough scale the same orientation at another scale is a different reading, not a sibling of this one)
            if all(not p.same_family(q) or (scale_guess and abs(math.remainder(math.log(p.s / q.s, 4), 1)) > 0.06) for q in out):
                out.append(p)
            if len(out) == k:
                break
        return out

    # best pose per orientation family (top 2), each with its self-similar siblings s * 4^n
    fams = top_families(poses, 5 if scale_guess else 2)
    roi = structure_roi(cap) if not start else None
    if roi is not None:
        # the same search on the box around the fine structure (a small target in a large, busy frame)
        x0, y0, x1, y1 = roi
        t = time.time()
        sub = Pyramid(cap.img[y0:y1, x0:x1])
        Wr = x1 - x0
        s_min = min(s_min, 0.12 * Wr / Tw)
        T = np.array([[1.0, 0, x0], [0, 1, y0], [0, 0, 1]])
        rp = [Pose(p.score, p.s, p.th, p.mirror, p.polarity, T @ p.M)
              for p in pose_search(sub, tpl, 0.12 * Wr / Tw, 2.0 * Wr / Tw, polarity)]
        rf = top_families(rp)
        say(f"pose search on the fine structure at x {x0}-{x1}, y {y0}-{y1}: {time.time() - t:.1f}s")
        for p in rf:
            # skip a family already searched with a sibling scale (same orientation, s ratio a power of 4)
            if not any(p.same_family(q) and abs(math.remainder(math.log(p.s / q.s, 4), 1)) < 0.08 for q in fams):
                fams.append(p)
    cands = []
    N = np.array([[4.0, 0, -4 * tpl.nest_b[0]], [0, 4.0, -4 * tpl.nest_b[1]], [0, 0, 1]])
    for p in fams:
        for n in (-2, -1, 0, 1, 2, 3):
            s = p.s * 4.0 ** n
            if not (s_min <= s <= (4 * s_max if scale_guess else s_max)):    # (a known scale: also closer in than that)
                continue
            if (pixel_size or scale_guess) and abs(math.log(s / (tpl.pixel_um / (pixel_size or scale_guess)))) \
                    > math.log(2.0 if pixel_size else 1.6):
                continue
            # the same image content fitted by the pair n levels further in (n > 0) or out (n < 0)
            M = p.M @ np.linalg.matrix_power(N, n) if n >= 0 else p.M @ np.linalg.matrix_power(np.linalg.inv(N), -n)
            cands.append(Pose(p.score, s, p.th, p.mirror, p.polarity, M))
    if start:
        cands = list(poses)
    if not cands:
        cands = [fams[0]]
    say(f"  {len(cands)} candidate poses: " + ", ".join(
        f"s={c.s:.4f} rot={math.degrees(c.th) % 360:.1f}° mir={c.mirror} pol={'+' if c.polarity > 0 else '-'}"
        for c in cands))

    # --- steps 2-3 per candidate; keep the best
    t = time.time()
    hint = tpl.pixel_um / pixel_size if pixel_size else None
    fitsl = []
    for c in cands:
        pf = fit_parts(cap, tpl, c, hint)
        n_m = sum(1 for v in pf.fits.values() if v.how == "matched")
        say(f"  candidate s={c.s:.4f}: {n_m} bar sets matched, coverage {pf.coverage:.2f}, "
            f"on dark background {pf.dark:.2f}, light beyond the finest pair {pf.beyond:.2f}, outside the coarsest {pf.outer:.2f}, score {pf.score:.2f}")
        fitsl.append(pf)
    # Light outside the coarsest pair counts against a pose: on many photos it is the pose two groups too
    # coarse that sees it (the real groups 2/3 where it expects 0/1). But a full slide has groups 0/1 around
    # groups 2-7, so the right pose sees it too, and the pose two groups too fine then explains them with the
    # template's groups 2/3. That sibling gives itself away: it has light beyond its finest pair (the real
    # groups 6/7), where this pose has none. Then the coarser groups are real: no penalty, and they count as
    # explained.
    for q in fitsl:
        if q.outer <= 0 or q.beyond >= 0.5:
            continue
        fine = [o for o in fitsl if o is not q and o.pose.same_family(q.pose)
                and abs(math.log(o.s_size / q.s_size, 4) - 1) < 0.1]
        if fine and max(o.beyond for o in fine) >= 0.5:
            q.score = q.matched_sum * q.coverage_outer * (1.0 - q.dark) * (1.0 - 0.5 * q.beyond)
            say(f"  candidate s={q.pose.s:.4f}: groups 0/1 lit around it and its finer sibling has light beyond "
                f"its finest pair, so they count as explained: score {q.score:.2f}")
    if scale_guess:
        # the fit may have slid to a neighboring element's size: only fits that still have about the right scale count
        near = [q for q in fitsl if abs(math.log(q.s_size * scale_guess / tpl.pixel_um)) < math.log(1.6)]
        fitsl = near or fitsl
    fitsl.sort(key=lambda p: -p.score)
    pf = fitsl[0]
    # the best pose has light beyond its finest pair, or its finest pair on dark background: the sign of the sibling
    # one pair too fine, or too coarse. The right sibling can have failed from the pose search's rough placement
    # (its outer pair mostly off the image, a distorted view), or not have been tried: fit it from this fit.
    if pf.pair_M and not pixel_size and not scale_guess and (pf.beyond >= 0.5 or pf.dark >= 0.4):
        q = fit_sibling(cap, tpl, pf, -1 if pf.beyond >= 0.5 else 1)
        say(f"sibling pose s={q.pose.s:.4f} fitted from the best one: dark {q.dark:.2f}, beyond {q.beyond:.2f}, "
            f"score {q.score:.2f}")
        if q.score > pf.score:
            fitsl.insert(0, q)
            pf = q
    # the runner-up is a different reading: another orientation or another nesting level (the box search can
    # find the winner's own pose again)
    others = [q for q in fitsl[1:] if not (q.pose.same_family(pf.pose)
                                            and abs(math.log(q.s_size / pf.s_size)) < math.log(1.5))]
    runner_up = others[0].score / pf.score if others and pf.score > 0 else 0.0
    # --- the printed group numbers: which of the self-similar numberings it is. Under a decisive reading,
    # switch to the sibling pose that carries those labels if it was fitted and matches about as much;
    # otherwise (a slide past the template's groups 2-7, e.g. a high-resolution one with groups 8/9) keep the
    # pose and relabel every group.
    goff, digits = 0, None
    if not pixel_size and not scale_guess:
        t_d = time.time()
        digits = read_printed_groups(cap, pf, say)
        if digits is not None:
            dec = "no decision" if digits["shift"] is None else "%+d groups" % digits["shift"]
            say(f"printed group numbers: {digits['readable']} readable, votes {digits['votes']}, references "
                f"{digits['references']} -> {dec} ({time.time() - t_d:.1f}s)")
        if digits is not None:
            import group_digits             # (read_printed_groups has put its folder on the path)
        # On an almost white frame the finer dark bars are washed out. The poses that expect them there lose to the ones
        # that don't, right or wrong, so only the printed numbers can tell: one clear number is enough, and bars missing
        # from the image say nothing against it. The siblings are asked too: they may cover a finer pair whose numbers
        # are legible, which this pose doesn't know about.
        level = clipping_level(raw)
        white = pf.pose.polarity < 0 and level is not None and float(np.mean(raw >= level)) >= WHITE_FRAME
        if white and digits is not None and digits["shift"] is None:
            n_m = sum(1 for v in pf.fits.values() if v.how == "matched")
            said = []                       # (groups to add to this pose's labels, the digits read, how)
            for q in [pf] + [q for q in fitsl if q is not pf and q.pose.same_family(pf.pose)]:
                up = 2 * math.log(q.s_size / pf.s_size, 4)      # q's labels are this many groups finer than pf's
                if abs(up - round(up)) > 0.2 or round(up) % 2 or \
                        sum(1 for v in q.fits.values() if v.how == "matched") < 0.8 * n_m:
                    continue
                dg = digits if q is pf else read_printed_groups(cap, q, say)
                if dg is None or not dg["readable"]:
                    continue
                sh, how = (dg["shift"], dg["decided_by"]) if dg["shift"] is not None else group_digits.shift_by_clear(dg)
                if sh is not None:
                    said.append((sh + round(up), dg, how))
            if len({d for d, _, _ in said}) == 1:
                d, dg, how = said[0]
                digits = {**dg, "shift": d, "decided_by": how}
                say(f"almost white frame: numbered by its clearly read numbers, {d:+d} groups")
        if digits is not None and digits["shift"]:
            d = digits["shift"]
            n_m = sum(1 for v in pf.fits.values() if v.how == "matched")
            # the sibling whose template pair d groups finer sits on the same image structure: 4^(d/2) larger
            sib = [q for q in fitsl if q is not pf and q.pose.same_family(pf.pose)
                   and abs(math.log(q.s_size / pf.s_size, 4) - d / 2) < 0.1
                   and sum(1 for v in q.fits.values() if v.how == "matched") >= 0.8 * n_m]
            sib = [q for q in sib if sum(1 for v in q.fits.values() if v.how == "matched") >= 0.95 * n_m]
            if sib and not white and digits["decided_by"] in (group_digits.BY_EVIDENCE, group_digits.BY_SEVEN) \
                    and min(q.dark for q in sib) > pf.dark + 0.2:
                # no number read clearly, and the pose it points to puts bar sets where the image has no light
                say("the numbers' weak evidence contradicts the light in the image: ignored")
                digits["shift"] = None
            elif sib:
                pf = max(sib, key=lambda q: q.score)
                say(f"switched to the sibling pose s={pf.pose.s:.4f}, which the printed group numbers confirm")
            else:
                goff = d
                say(f"no fitted sibling carries those labels: groups relabeled by {d:+d}")
        if digits is not None and digits["shift"] is not None and pf.beyond >= 0.5:
            # numbered right, but the slide goes on past the template's finest pair (groups 8/9 of a
            # high-resolution slide, lit where this pose has nothing): the pose one pair coarser, relabeled
            # by +2 groups, puts the template's bar sets on those too
            n_m = sum(1 for v in pf.fits.values() if v.how == "matched")
            coarse = [q for q in fitsl if q is not pf and q.pose.same_family(pf.pose)
                      and abs(math.log(q.s_size / pf.s_size, 4) + 1) < 0.1 and q.dark < 0.1
                      and sum(1 for v in q.fits.values() if v.how == "matched") >= 0.8 * n_m]
            if not coarse:
                # its own fit from the pose search often fails (the template's G2/G3 block is mostly off the
                # image): fit it again from this pose, with the bar-set scale this fit measured, divided by 4
                q = fit_sibling(cap, tpl, pf, -1)
                if q.dark < 0.1 and sum(1 for v in q.fits.values() if v.how == "matched") >= 0.8 * n_m:
                    coarse = [q]
            if coarse:
                pf = max(coarse, key=lambda q: q.score)
                goff += 2
                say(f"light beyond the template's finest pair: the slide continues past group 7; switched to "
                    f"the pose one pair coarser, s={pf.pose.s:.4f}, groups relabeled by {goff:+d}")
    # --- refit the winning pose against blurred, clipped bar sets: a blurred bar set is a soft blob, and a
    # sharp template has no well-defined best position on it (half a line width off reads ~0 contrast)
    sigma, clip, psf_ncc = estimate_psf(cap, tpl, pf)
    say(f"blur and saturation model: sigma {sigma:.2f} px (≈{sigma * tpl.pixel_um / pf.s_size:.2f} µm), "
        f"clip {clip:.2f}, NCC {psf_ncc:.3f} on the largest bar sets")
    if sigma > 0 or clip < 1:
        pf2 = fit_parts(cap, tpl, pf.pose, hint if hint else pf.s_size, (sigma, clip))
        n1 = sum(1 for v in pf.fits.values() if v.how == "matched")
        n2 = sum(1 for v in pf2.fits.values() if v.how == "matched")
        say(f"refit with the model: {n2} bar sets matched (was {n1})")
        if n2 >= n1 - 2:
            pf = pf2
    pf.psf = (sigma, clip)
    moved = refit_columns(cap, tpl, pf, pf.psf)
    if moved:
        say("columns found again a little further along, where their bars have the right size: "
            + ", ".join(f"G{g + goff}" for g in moved))
    # along the bars, place each matched set by its own bar ends (see along_polish); after the pose is chosen,
    # so it changes only where the boxes sit along their bars, not which pose or bar sets are found
    for v in pf.fits.values():
        if v.how == "matched":
            v.M = along_polish(cap, v.M, v.bs, pf.pose.polarity, sigma)
            v.M = across_polish(cap, v.M, v.bs, pf.pose.polarity)
    say(f"part fits in {time.time() - t:.1f}s; best: rotation {math.degrees(pf.pose.th) % 360:.1f}°, "
        f"mirrored={pf.pose.mirror}, bar-set scale {pf.s_size:.4f} (≈{tpl.pixel_um / pf.s_size:.3f} µm/px)")
    for m in pf.log:
        say("  " + m)
    pol = pf.pose.polarity

    # --- step 4: measurement
    # a bar set that was only predicted and has no light where it was put isn't there: it's elsewhere (the
    # slide's layout differs from the template's), damaged, or hidden. It is not measured, and the limit steps
    # over it, rather than reading the background as 0 % contrast.
    bg, ref, sign = light_reference(cap, pf)
    for v in pf.fits.values():
        if v.how == "predicted" and inside(v.M, v.bs.box, raw.shape) and ref > 0:
            m = set_light(cap.flat(sign), v.M, v.bs)
            if m is not None and sign * (m - bg) < 0.15 * ref:
                v.how = "unlocated"
    rows = []
    bar_sets = []       # what usaf_exposure.py needs of every measured bar set
    scans = {}          # (element, tag) -> scan line and reader profile, for the scan-line plot and CSV
    pf.goff, pf.scans = goff, scans
    lights = {}         # (group, element, tag) -> region_light, for the blocked share (see COVER_FAIL)
    geoms = {}          # (group, element, tag) -> (M, bar set), for the same
    for (g, e, f_lp, lw_um, w_t) in tpl.elements:
        name = f"G{g + goff}E{e}"
        fh, fv = pf.fits[f"G{g}E{e}H"], pf.fits[f"G{g}E{e}V"]
        w_c = w_t * pf.s_size
        if goff:        # relabeled by the printed group numbers: same bar sets, other groups
            f_lp = round(2 ** (g + goff + (e - 1) / 6), 4)
            lw_um = round(500.0 / 2 ** (g + goff + (e - 1) / 6), 4)
        r = {"group": g + goff, "element": e, "lp_per_mm": f_lp, "line_width_um": lw_um, "line_width_px": round(w_c, 3),
             "placed_H": fh.how, "placed_V": fv.how, "ncc_H": round(fh.score, 3), "ncc_V": round(fv.score, 3)}
        for tag, sf in (("H", fh), ("V", fv)):
            r[f"in_image_{tag}"] = bool(sf.how != "outside" and inside(sf.M, sf.bs.box, raw.shape))
        r["in_image"] = r["in_image_H"] and r["in_image_V"]
        r["above_nyquist"] = w_c < 1.0
        r["located"] = fh.how != "unlocated" and fv.how != "unlocated"
        # a bar set wholly in view whose partner is cut off by the frame (common for the large outer groups) is
        # still measured, across its own lines only, when it was matched; with one direction only the element
        # can't pass, so it doesn't count for the limit
        r["partly_in_view"] = (not r["in_image"]) and any(r[f"in_image_{t}"] and f.how == "matched"
                                                          for t, f in (("H", fh), ("V", fv)))
        for tag, sf in (("H", fh), ("V", fv)):
            if (r["in_image"] and r["located"]) or (r["partly_in_view"] and r[f"in_image_{tag}"]
                                                    and sf.how == "matched"):
                Mc = center_polish(coef_of(raw), sf.M, sf.bs, pol)
                u, p = bar_profile(raw, Mc, sf.bs)
                # the spline loses some of the finest bars' modulation: put it back (see interp_loss)
                r[f"contrast_{tag}"] = round(michelson(u, p, pol) / interp_loss(Mc, sf.bs), 4)
                bar_sets.append(((name, tag), Mc, sf.bs, scale_of(Mc) * sf.bs.w_t, sf.how == "matched"))
                r[f"lockin_{tag}"] = round(lockin(u, p, pol), 4)
                lights[(r["group"], r["element"], tag)] = region_light(raw, Mc, sf.bs)
                geoms[(r["group"], r["element"], tag)] = (Mc, sf.bs)
                su, sv, sxy = scan_line(raw, Mc, sf.bs)
                r[f"scanline_contrast_{tag}"] = round(michelson(su, sv, pol), 4)
                scans[(name, tag)] = {"u_w": su, "values": sv, "pixels_xy": sxy, "avg_u_w": u, "avg_values": p,
                                      "bar": float(np.interp([0.5, 2.5, 4.5], su, sv).mean()),
                                      "gap": float(np.interp([1.5, 3.5], su, sv).mean())}
            else:
                r[f"contrast_{tag}"] = r[f"lockin_{tag}"] = r[f"scanline_contrast_{tag}"] = float("nan")
        r["not_measurable"] = False
        if second is not None:
            for tag in "HV":
                c = second.get((g + goff, e, tag))
                if c is not None and r[f"in_image_{tag}"] and not c <= r[f"contrast_{tag}"] + SECOND_GAP:
                    r[f"contrast_{tag}"], r[f"from_second_{tag}"] = round(float(c), 4), True
            if not r["located"] and r.get("from_second_H") and r.get("from_second_V"):
                r["located"] = True
            # (cut by the frame, or under dirt: the other placement could not measure it either, but did finer ones)
            r["not_measurable"] = r["in_image"] and all((g + goff, e, t) not in second for t in "HV") \
                and sum(1 for (g2, e2, t), c in second.items() if t == "H" and 6 * g2 + e2 > 6 * (g + goff) + e
                        and min(c or 0, second.get((g2, e2, "V")) or 0) >= contrast) >= 2
        r["passes"] = bool(r["in_image"] and r["located"] and not r["above_nyquist"]
                           and r["contrast_H"] >= contrast and r["contrast_V"] >= contrast)
        for tag in ("H", "V"):
            r[f"contrast_measured_{tag}"] = r[f"contrast_{tag}"]
        rows.append(r)

    # the light each bar set has lost to something on the slide; find_limit leaves out those that also fail
    edge = mark_blocked(raw, rows, [r for r in rows if r["in_image"] and r["located"]
                                    and (r["passes"] or not r["not_measurable"])], lights, geoms)

    # clipped bars read less contrast than the optics delivered: correct it (usaf_exposure.py). Clipping only ever
    # lowers the contrast, so a correction never does.
    uncorrected, n_corrected = None, 0
    level = clipping_level(raw)
    if correct_exposure and level is not None:
        t = time.time()
        import usaf_exposure
        uncorrected = find_limit([dict(r) for r in rows], contrast, skip_isolated)[0]
        by_name = {f"G{r['group']}E{r['element']}": r for r in rows}
        for (nm, tag), c in usaf_exposure.unclipped_contrasts(raw, level, bar_sets, pol).items():
            if min(c, 1.0) > by_name[nm][f"contrast_{tag}"] + 0.005:
                by_name[nm][f"contrast_{tag}"] = round(min(c, 1.0), 4)
                n_corrected += 1
        say(f"clipped at {level:g}: contrast of {n_corrected} bar sets corrected in {time.time() - t:.1f}s")

    # --- step 5: limit
    # coarse to fine; one isolated failure (the next measurable element passes again, and it reads less than
    # ISOLATED_RATIO of both its neighbors) is stepped over, as in the matched-filter reader (--skip-isolated): a
    # single element under dust or damage shouldn't end it. A near miss does: with a blur that changes over the
    # field, an element can pass again in the next group, and that isn't damage.
    limit, skipped, obscured, meas = find_limit(rows, contrast, skip_isolated)
    alone = direction_limits(rows, contrast, skip_isolated)
    k_of = element_index
    finest = None
    blocked = [r for r in rows if r["light_blocked"]]
    for r in rows:
        if r["passes"]:
            finest = r
    notes = []
    if skipped:
        notes.append("isolated failure stepped over (the next element passes): " + ", ".join(skipped))
    if edge:
        notes.append(f"a straight edge across the field takes {edge:.0%} of the light behind it (the edge of a mount or a "
                     "coverslip)")
    if blocked:
        notes.append(f"failing bar sets with over {COVER_FAIL:.0%} less light than those around them (something on the slide: a speck, "
                     "a fiber, a smear, the edge of a mount; or a dark corner), left out of the limit: "
                     + ", ".join(f"G{r['group']}E{r['element']} ({r['covered']:.0%})" for r in blocked))
    if obscured:
        notes.append("obscured, stepped over (far less contrast than several finer elements, which blur can't "
                     "cause: dust, damage, the frame edge or a mislocated set): " + ", ".join(obscured))
    if limit is not None:
        later = [r for r in meas if k_of(r) > k_of(limit)]
        again = [r for r in later if r["passes"]]
        if later and again and not later[0]["passes"]:
            f, b = later[0], again[-1]
            notes.append(f"stopped at the first failing element, G{f['group']}E{f['element']} (contrast H "
                         f"{100 * f['contrast_H']:.0f} %, V {100 * f['contrast_V']:.0f} %); finer elements up to "
                         f"G{b['group']}E{b['element']} pass again, so the limit is not sharp")
    # relabeled groups run past the slide's end when it stops at group 7: 8 and 9 count only if a bar set was found there
    past7 = any(r["in_image"] and r["group"] > 7 and "matched" in (r["placed_H"], r["placed_V"]) for r in rows)
    unl = [f"G{r['group']}E{r['element']}" for r in rows if r["in_image"] and not r["located"]
           and (r["group"] <= 7 or past7)]
    if unl:
        notes.append("not located (no light where the layout puts them), skipped: " + ", ".join(unl))
    if not any(r["in_image"] for r in rows):
        notes.append("no element of the template lands inside the image: registration failed")
    elif limit is None:
        notes.append("the coarsest element in view already fails")
    if limit is not None:
        after = [r for r in rows if r["lp_per_mm"] > limit["lp_per_mm"] and (r["group"] <= 7 or past7)]
        if after and not after[0]["in_image"]:
            notes.append(f"the element after the limit (G{after[0]['group']}E{after[0]['element']}) is outside the image")
        for tag in ("H", "V"):
            if limit[f"placed_{tag}"] != "matched":
                notes.append(f"the limit element's {tag} bar set was not matched, only predicted from its neighbors")
    if digits is not None and digits["shift"] is not None:
        how = "the only legible number matches none of the slide's 1-6 and no 9, so it is taken as a 7; pass " \
              "--pixel-size to confirm" if digits["decided_by"] == group_digits.BY_SEVEN \
            else f"{digits['readable']} read clearly"
        notes.append(f"group numbers read from the printed numbers on the slide ({how})"
                     + (f"; the groups are relabeled by {goff:+d} from the template's 2-7"
                        + (" (a slide past group 7)" if past7 else "") if goff else ""))
    elif runner_up > 0.8:
        notes.append(f"another pose explains the image almost as well ({runner_up:.2f} of the best score); the target "
                     f"is self-similar, so the group numbering may be off by 2. Pass --pixel-size to settle it.")
    if raw.max() in (255.0, 65535.0, 4095.0, 1023.0, 16383.0):
        sat = float(np.mean(raw >= raw.max()))
        if sat > 1e-4:
            notes.append(f"{100 * sat:.2f} % of pixels are at full scale" + (
                "" if n_corrected else ": clipped bars bias the contrast"))
    if n_corrected:
        was = f"G{uncorrected['group']}E{uncorrected['element']}" if uncorrected else "no element"
        now = f"G{limit['group']}E{limit['element']}" if limit else "no element"
        notes.append(f"overexposed: the contrast of {n_corrected} bar sets was corrected for clipping (an estimate from "
                     "their unclipped pixels)" + (f"; as they appear in the image, the limit is {was}" if was != now else ""))

    px_bars = pixel_size_from_bars(raw, pf, tpl)
    if px_bars[3]:
        notes.append("the bars of " + ", ".join(px_bars[3]) + " (template's names) are not the size these elements should be: they may sit "
                     "on their neighbors")
    px_best = pixel_size or px_bars[0] or tpl.pixel_um / pf.s_size / 2 ** goff

    # --- step 5: MTF, from the PSF the registered bars give (usaf_mtf.py)
    mtf_res = se_res = se_full = None
    if mtf:
        t = time.time()
        import usaf_mtf
        top = float(raw.max())
        sat_level = top if float(np.mean(raw >= top)) > 1e-4 else None
        px_um = px_best
        mlog = []
        try:
            # (numpy 2.0 with macOS Accelerate flags spurious floating-point errors in matrix products)
            with np.errstate(all="ignore"):
                mtf_res = usaf_mtf.measure_mtf(raw, pf, rows, limit, sigma, clip, px_um, pol, log=mlog.append,
                                               sat_level=sat_level, tpl=tpl)
        except Exception as e:          # the MTF is an extra: never lose the reading over it
            mlog.append(f"    MTF failed: {e!r}")
        if mtf_res is not None and mtf_res.get("residual_rms_rel", 0) > 0.5:
            # the ideal slide blurred by the best kernel leaves more than half the signal unexplained: the bar
            # sets near the limit aren't where the registration puts them, so no PSF (and no MTF) from them
            notes.append(f"no MTF from the PSF: the fitted model leaves {mtf_res['residual_rms_rel']:.1f} x the bar "
                         "signal unexplained near the limit, so the registration there is wrong")
            mtf_res = None
        if mtf_res is None:
            say(f"MTF: not measured (too few registered bar sets near the limit, or the fit failed) "
                f"({time.time() - t:.1f}s)")
        else:
            mtf_res.pop("_psf", None)
            mtf_res.pop("_halo", None)
            say(f"MTF around {mtf_res['around_element']}: MTF50 {mtf_res['mtf50_H_cyc_per_px']} (H) / "
                f"{mtf_res['mtf50_V_cyc_per_px']} (V) cycles/px, MTF at Nyquist {mtf_res['mtf_at_nyquist_H']} / "
                f"{mtf_res['mtf_at_nyquist_V']} ({time.time() - t:.1f}s)")
        for m_ in mlog:
            say(m_)
        # the slanted-edge MTF from the largest suitable bar edges: an independent measurement (only the
        # registration is shared), with its window from the PSF fit's core width when there is one
        t = time.time()
        slog = []
        try:
            with np.errstate(all="ignore"):
                se_res = usaf_mtf.slanted_edge_mtf(raw, pf, rows, mtf_res["core_sigma_px"] if mtf_res else sigma,
                                                   px_um, pol, sat_level=sat_level, log=slog.append)
        except Exception as e:
            se_res = None
            slog.append(f"    slanted edge failed: {e!r}")
        se_full = se_res
        if se_res is not None:
            se_res = {k: v for k, v in se_res.items() if not k.startswith("_")}
            for tag in "HV":
                if se_res.get(f"note_{tag}"):
                    notes.append(f"slanted-edge MTF ({tag}): {se_res[f'note_{tag}']}")
                if se_res.get(f"window_note_{tag}"):
                    notes.append(f"slanted-edge MTF ({tag}): {se_res[f'window_note_{tag}']}")
                if se_res.get(f"few_edges_note_{tag}"):
                    notes.append(f"slanted-edge MTF ({tag}): {se_res[f'few_edges_note_{tag}']}")
                if se_res.get(f"mtf_{tag}") is None:
                    slog.append(f"    slanted edge {tag}: none ({se_res.get(f'why_not_{tag}')})")
            if se_res.get("mtf_H") is None and se_res.get("mtf_V") is None:
                se_res = {k: v for k, v in se_res.items()
                          if k.startswith("why_not") or k.startswith("edges_") or k == "method"}
        say(f"slanted-edge MTF: MTF50 {(se_res or {}).get('mtf50_H_cyc_per_px')} (H) / "
            f"{(se_res or {}).get('mtf50_V_cyc_per_px')} (V) cycles/px ({time.time() - t:.1f}s)")
        for m_ in slog:
            say(m_)
        if mtf_res is not None and mtf_res["clipped_bar_pixels"] > 0.2:
            notes.append(f"{100 * mtf_res['clipped_bar_pixels']:.0f} % of the bar pixels in the MTF patch are clipped: "
                         f"the MTF comes from the unclipped ones (edges, gaps) and is less certain; the bar "
                         f"contrasts are not a CTF there")

    # --- step 6: aberrations, from PSFs across the field (usaf_aberrations.py)
    ab_res = ab_full = None
    if aberrations:
        t = time.time()
        import usaf_aberrations
        top = float(raw.max())
        sat_level = top if float(np.mean(raw >= top)) > 1e-4 else None
        px_um = px_best
        sig0 = mtf_res["core_sigma_px"] if mtf_res else sigma
        bands = tuple(float(l) / 0.55 for l in wavelengths_um)
        if airy_radius_px is None and na:
            airy_radius_px = 0.61 * 0.55 / float(na) / px_um        # 0.61 lambda / NA, in px at the sample
        try:
            with np.errstate(all="ignore"):
                ab_full = usaf_aberrations.measure_aberrations(raw, pf, rows, sig0, clip, px_um, pol,
                                                               sat_level=sat_level, tpl=tpl, airy_px=airy_radius_px,
                                                               bands=bands)
        except Exception as e:
            say(f"aberrations failed: {e!r}")
        if ab_full is not None:
            ab_res = {k: v for k, v in ab_full.items() if not k.startswith("_")}
            ab_res["wavelengths_um"] = list(wavelengths_um)
            cw = ab_res["coefficients_waves"]
            say("aberrations (waves): " + ", ".join(f"{k.split('_', 1)[1]} {v:+.2f}" for k, v in cw.items())
                + f"; Airy radius {ab_res['airy_radius_px']} px; Strehl center {ab_res['strehl_at_center']}, "
                f"corner {ab_res['strehl_at_corner']} ({time.time() - t:.1f}s)")
            for nt in ab_res["notes"]:
                notes.append("aberrations: " + nt)
        else:
            say(f"aberrations: not measured (fewer than two field points with a usable PSF) ({time.time() - t:.1f}s)")

    name = lambda r: f"G{r['group']}E{r['element']}" if r else None
    result = {
        "image": image_path.name, "method": "template registration (OpenCV NCC + ECC, part-based)",
        "contrast_threshold": contrast,
        "result": name(limit), "result_uncorrected": name(uncorrected) if n_corrected else name(limit),
        "result_horizontal_lines": name(alone["H"]), "result_vertical_lines": name(alone["V"]),
        "clipped_pixels": round(float(np.mean(raw >= level)), 4) if level is not None else 0.0,
        "exposure_corrected_bar_sets": n_corrected, "result_finest_pass": name(finest), "skipped_isolated_failures": skipped,
        "limit_lp_per_mm": limit["lp_per_mm"] if limit else None,
        "pixel_size_um_from_fit": round(tpl.pixel_um / pf.s_size / 2 ** goff, 4),
        "pixel_size_um_from_bars": round(px_bars[0], 5) if px_bars[0] else None,
        "pixel_size_um_from_bars_error": round(px_bars[1], 5) if px_bars[0] else None,
        "bar_sets_of_another_size": px_bars[3],
        "pixel_size_um_given": pixel_size,
        "rotation_deg": round(math.degrees(pf.pose.th) % 360, 3), "mirrored": pf.pose.mirror,
        "polarity": "bright-bars" if pol > 0 else "dark-bars",
        "bar_sets_matched": sum(1 for v in pf.fits.values() if v.how == "matched"),
        "blur_sigma_px": sigma, "blur_sigma_um": round(sigma * tpl.pixel_um / pf.s_size / 2 ** goff, 3), "saturation_clip": clip,
        "coverage": round(pf.coverage, 4), "fit_score": round(pf.score, 3),
        "runner_up_score_ratio": round(runner_up, 3),
        "printed_group_numbers": None if digits is None else {
            "shift_groups": digits["shift"], "readable": digits["readable"], "votes": digits["votes"],
            "references": digits["references"], "decided_by": digits.get("decided_by")},
        "pair_layouts": {f"G{g}": np.round(m[:2], 6).tolist() for g, m in pf.pair_M.items()},
        "notes": notes, "log": log, "seconds": round(time.time() - t_start, 1),
        "elements": rows,
        "mtf": mtf_res,
        "mtf_slanted_edge": se_res,
    }
    if aberrations:
        result["aberrations"] = ab_res

    if out_dir is not None:
        out_dir = Path(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        stem = image_path.stem
        (out_dir / f"{stem}_registration.json").write_text(json.dumps(result, indent=2, default=float))
        with open(out_dir / f"{stem}_registration.csv", "w", newline="") as fh:
            wr = csv.DictWriter(fh, fieldnames=list(dict.fromkeys(k for r in rows for k in r)))   # (some rows have more: from_second_H)
            wr.writeheader()
            wr.writerows(rows)
        if plots:
            draw_overlay(raw, pf, rows, result, out_dir / f"{stem}_registration_overlay{plot_ext}", plot_width, scans)
            draw_scan_zoom(raw, pf, rows, result, scans, out_dir / f"{stem}_registration_scan_zoom{plot_ext}")
            draw_check(cap, tpl, pf, out_dir / f"{stem}_registration_check{plot_ext}", plot_width)
            draw_ctf(rows, result, out_dir / f"{stem}_registration_ctf.png")
            draw_scanlines(rows, scans, result, out_dir / f"{stem}_registration_scanlines{plot_ext}")
            if mtf_res is not None or (se_res or {}).get("freq_cyc_per_px"):
                draw_mtf(rows, result, out_dir / f"{stem}_registration_mtf.png")
            if se_full is not None and se_full.get("freq_cyc_per_px"):
                usaf_mtf.draw_slanted_edge(raw, se_full, image_path.name,
                                           out_dir / f"{stem}_registration_slanted_edge.png")
            if ab_full is not None:
                usaf_aberrations.draw_aberrations(raw, ab_full, image_path.name,
                                                  out_dir / f"{stem}_registration_aberrations.png",
                                                  bands=tuple(float(l) / 0.55 for l in wavelengths_um))
        if mtf_res is not None or (se_res or {}).get("freq_cyc_per_px"):
            src = mtf_res if mtf_res is not None else se_res
            n_f = len(src["freq_cyc_per_px"])
            col = lambda d, k: (d or {}).get(k) or [""] * n_f
            with open(out_dir / f"{stem}_registration_mtf.csv", "w", newline="") as fh:
                wr = csv.writer(fh)
                wr.writerow(["cycles_per_px", "lp_per_mm", "mtf_H", "mtf_V", "mtf_radial",
                             "slanted_edge_mtf_H", "slanted_edge_mtf_V"])
                for row in zip(src["freq_cyc_per_px"], src["freq_lp_per_mm"] or [""] * n_f, col(mtf_res, "mtf_H"),
                               col(mtf_res, "mtf_V"), col(mtf_res, "mtf_radial"), col(se_res, "mtf_H"),
                               col(se_res, "mtf_V")):
                    wr.writerow(row)
        if scanline_csv:
            with open(out_dir / f"{stem}_registration_scanlines.csv", "w", newline="") as fh:
                wr = csv.writer(fh)
                wr.writerow(["group", "element", "lines", "kind", "position_line_widths", "position_um", "value",
                             "pixel_x", "pixel_y"])
                for r in rows:
                    for tag in ("H", "V"):
                        sc = scans.get((f"G{r['group']}E{r['element']}", tag))
                        if sc is None:
                            continue
                        um = lambda u: round((u - 2.5) * r["line_width_um"], 4)
                        for u, v, (x, y) in zip(sc["u_w"], sc["values"], sc["pixels_xy"]):
                            wr.writerow([r["group"], r["element"], tag, "scanline", round(u, 4), um(u),
                                         round(v + black_level, 4), x, y])
                        for u, v in zip(sc["avg_u_w"], sc["avg_values"]):
                            wr.writerow([r["group"], r["element"], tag, "reader_profile", round(u, 4), um(u),
                                         round(v + black_level, 4), "", ""])
    if verbose:
        print(f"limit at {contrast:.0%} contrast: {result['result']}  (finest passing: {result['result_finest_pass']}); "
              f"pixel size from the fit {result['pixel_size_um_from_fit']} µm/px"
              + (f", from the bar edges {result['pixel_size_um_from_bars']} µm/px" if px_bars[0] else "") + f"; {result['seconds']} s")
        for n in notes:
            print("note:", n)
    if return_fit:
        # for usaf_field_map.py: the fitted parts and the (black-level-corrected) image they were fitted to
        return result, pf, raw
    return result


# --------------------------------------------------------------------------------------------------
# plots
# --------------------------------------------------------------------------------------------------

def _to8(img):
    lo, hi = np.percentile(img, [0.5, 99.8])
    return np.clip((img - lo) / max(hi - lo, 1e-6) * 255, 0, 255).astype(np.uint8)


def save_image(path, vis, width=None):
    if width and vis.shape[1] > width:
        vis = cv2.resize(vis, (width, round(vis.shape[0] * width / vis.shape[1])), interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(path), vis, [cv2.IMWRITE_JPEG_QUALITY, 85] if str(path).lower().endswith(".jpg") else [])


def out_name(pf: PartsFit, bs: BarSet) -> str:
    """A bar set's element as reported: the template's label shifted by the printed group numbers."""
    return f"G{bs.group + getattr(pf, 'goff', 0)}E{bs.element}"


def _paint(vis, pf: PartsFit, rows, result, scans, off=(0.0, 0.0), k=1.0, lw=1, labels=True):
    """Bar-set outlines and scan lines onto vis, whose pixel (X, Y) shows image pixel (off + (X, Y)/k).
    Outlines: green passes, red fails, orange the limit, thin = predicted (not matched), gray = outside the
    image or not located, light blue = measured across its own lines only (its partner bar set is out of view). Scan lines: yellow, from the first to the last pixel read, with a dot on the pixel read
    at each bar center (cyan) and gap center (magenta), the samples behind the scan-line contrast."""
    o = np.array(off, float)
    tr = lambda xy: np.round((np.asarray(xy, float) - o) * k + (k - 1) / 2).astype(np.int32)
    byname = {f"G{r['group']}E{r['element']}": r for r in rows}
    for v in pf.fits.values():
        lab = out_name(pf, v.bs)
        r = byname[lab]
        if r.get("partly_in_view") and r.get(f"in_image_{v.bs.tag}") and v.how == "matched":
            col = (255, 190, 60)
        elif not r["in_image"] or not r["located"]:
            col = (150, 150, 150)
        elif result["result"] == lab:
            col = (0, 165, 255)
        else:
            col = (0, 200, 0) if r["passes"] else (0, 0, 255)
        if v.how in ("outside", "too-small") and not r["in_image"]:
            continue
        pts = tr(apply(v.M, rect_corners(v.bs.box)) - 0.0)
        cv2.polylines(vis, [pts], True, col, lw if v.how == "matched" else max(1, lw // 2), cv2.LINE_AA)
        if labels and r["line_width_px"] * k > 2.0 and (
                (v.bs.tag == "H" and r["in_image"])
                or (r.get("partly_in_view") and r.get(f"in_image_{v.bs.tag}") and v.how == "matched")):
            p = pts.min(0)
            cv2.putText(vis, lab, (int(p[0]), int(p[1]) - 3), cv2.FONT_HERSHEY_SIMPLEX,
                        max(0.3, 0.06 * min(r["line_width_px"] * k, 12)), col, 1, cv2.LINE_AA)
    for sc in (scans or {}).values():
        xy = np.asarray(sc["pixels_xy"], float)
        cv2.line(vis, tuple(map(int, tr(xy[0]))), tuple(map(int, tr(xy[-1]))), (0, 255, 255), max(1, lw // 2),
                 cv2.LINE_AA)
        rad = max(2, round(0.5 * k)) if k > 1 else max(1, lw)
        for us, col in (((0.5, 2.5, 4.5), (255, 255, 0)), ((1.5, 3.5), (255, 0, 255))):
            for u in us:
                q = tuple(map(int, tr(np.rint([np.interp(u, sc["u_w"], xy[:, 0]), np.interp(u, sc["u_w"], xy[:, 1])]))))
                if k > 1:
                    cv2.circle(vis, q, rad + 1, (0, 0, 0), -1, cv2.LINE_AA)
                cv2.circle(vis, q, rad, col, -1, cv2.LINE_AA)


def draw_overlay(raw, pf: PartsFit, rows, result, path, width=None, scans=None):
    """The whole image with every bar set's fitted outline and its scan lines (see _paint)."""
    vis = cv2.cvtColor(_to8(raw), cv2.COLOR_GRAY2BGR)
    lw = max(1, round(raw.shape[1] / 1300))
    _paint(vis, pf, rows, result, scans, lw=lw)
    txt = [f"limit @{result['contrast_threshold']:.0%}: {result['result']}",
           f"{result['pixel_size_um_from_fit']} um/px, {result['bar_sets_matched']} bar sets matched"]
    for i, s in enumerate(txt):
        cv2.putText(vis, s, (20, 40 + 40 * i * lw), cv2.FONT_HERSHEY_SIMPLEX, 0.9 * lw, (0, 255, 255), lw + 1,
                    cv2.LINE_AA)
    save_image(path, vis, width)


def draw_scan_zoom(raw, pf: PartsFit, rows, result, scans, path, out_w=1600):
    """Close-up of the limit element, the one before it and the two after it, each image pixel drawn as a block, so
    one can see which pixels each scan line read and whether it crosses the bars square and through the middle."""
    meas = [r for r in rows if r["in_image"] and r["located"]]
    if not meas or not scans:
        return
    names = [f"G{r['group']}E{r['element']}" for r in meas]
    c = names.index(result["result"]) if result["result"] in names else \
        max(range(len(meas)), key=lambda i: meas[i]["passes"] * i)
    order = names[max(0, c - 1): c + 3]
    pick = set(order)
    pts = np.concatenate([apply(v.M, rect_corners(v.bs.box)) for v in pf.fits.values() if out_name(pf, v.bs) in pick])
    pts = np.concatenate([pts] + [np.asarray(sc["pixels_xy"], float) for (e, _), sc in scans.items() if e in pick])
    H, W = raw.shape
    pad = 4 + int(0.03 * np.ptp(pts, 0).max())
    x0, y0 = np.maximum(np.floor(pts.min(0)).astype(int) - pad, 0)
    x1, y1 = np.minimum(np.ceil(pts.max(0)).astype(int) + pad + 1, [W, H])
    crop = raw[y0:y1, x0:x1]
    k = max(1, int(out_w // max(crop.shape[1], 1)))
    vis = cv2.resize(cv2.cvtColor(_to8(crop), cv2.COLOR_GRAY2BGR), None, fx=k, fy=k, interpolation=cv2.INTER_NEAREST)
    _paint(vis, pf, rows, result, {key: sc for key, sc in scans.items() if key[0] in pick}, off=(x0, y0), k=k,
           lw=max(1, k // 6))
    cv2.putText(vis, f"{order[0]} .. {order[-1]}, {k}x: one block = one image pixel", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2, cv2.LINE_AA)
    save_image(path, vis)


def draw_check(cap: Pyramid, tpl: Template, pf: PartsFit, path, width=None):
    """Registration check: the capture in green, the fitted model of every matched bar set in magenta (the
    template bar set blurred and clipped as estimated), white where they agree."""
    sigma, clip = getattr(pf, "psf", (0.0, 1.0))
    H, W = cap.norm.shape
    model = np.zeros((H, W), np.float32)
    for v in pf.fits.values():
        if v.how != "matched":
            continue
        c = apply(v.M, rect_corners(expand(v.bs.box, 0.5 * v.bs.w_t + 3 * sigma / scale_of(v.M))))
        x0, y0 = np.maximum(np.floor(c.min(0)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(c.max(0)).astype(int) + 1, [W, H])
        if x1 <= x0 or y1 <= y0:
            continue
        T = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1.0]]) @ v.M
        patch = tpl.render(T, (x1 - x0, y1 - y0))
        if sigma > 0.3:
            patch = cv2.GaussianBlur(patch, (0, 0), sigma)
        if pf.pose.polarity < 0:
            patch = 1 - patch
        patch = np.minimum(patch, clip) / clip
        model[y0:y1, x0:x1] = np.maximum(model[y0:y1, x0:x1], patch)
    g = np.clip(cap.norm, 0, 1)
    vis = np.dstack([model, g, model])
    save_image(path, (vis * 255).astype(np.uint8), width)


def draw_ctf(rows, result, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    rr = [r for r in rows if r["in_image"] or r.get("partly_in_view")]
    f = [r["lp_per_mm"] for r in rr]
    fig, ax = plt.subplots(figsize=(7, 4.2))
    ax.semilogx(f, [r["contrast_H"] for r in rr], "o-", label="horizontal lines", ms=4)
    ax.semilogx(f, [r["contrast_V"] for r in rr], "s-", label="vertical lines", ms=4)
    ax.axhline(result["contrast_threshold"], color="k", ls="--", lw=0.8)
    if result["limit_lp_per_mm"]:
        ax.axvline(result["limit_lp_per_mm"], color="tab:orange", lw=1, label=f"limit {result['result']}")
    ax.set_xlabel("spatial frequency (lp/mm)")
    ax.set_ylabel("Michelson contrast")
    ax.set_title(f"{result['image']} — template registration")
    ax.grid(alpha=0.3, which="both")
    ax.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=130)
    plt.close(fig)


def draw_mtf(rows, result, path):
    """The MTF across each kind of bar against frequency at the slide: from the estimated PSF (solid) and from
    the slanted edges of the largest bar sets (dash-dot), with the bar sets' measured contrasts (a 3-bar square
    wave's: the CTF, which sits above the MTF) for reference."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    m = result.get("mtf")
    se = result.get("mtf_slanted_edge") or {}
    src = m if m is not None else se
    fc = np.array(src["freq_cyc_per_px"])
    sel = fc <= 0.75
    lp = np.array(src["freq_lp_per_mm"]) if src.get("freq_lp_per_mm") else None
    x = lp if lp is not None else fc
    fig, ax = plt.subplots(figsize=(7.5, 4.6))
    cols = {"H": "tab:blue", "V": "tab:orange"}
    names = {"H": "horizontal", "V": "vertical"}
    for tag in "HV":
        if m is not None:
            ax.plot(x[sel], np.array(m[f"mtf_{tag}"])[sel], "-", color=cols[tag], lw=2,
                    label=f"MTF across {names[tag]} lines (PSF, near {m['around_element']})")
        if se.get(f"mtf_{tag}") is not None:
            sets = se[f"bar_sets_{tag}"]
            ax.plot(x[sel], np.array(se[f"mtf_{tag}"])[sel], "-.", color={"H": "navy", "V": "saddlebrown"}[tag], lw=1.4,
                    label=f"slanted edge, {names[tag]} ({se[f'edges_used_{tag}']} edges, {sets[0][:-1]}"
                          f"{'…' + sets[-1][:-1] if len(sets) > 1 else ''})")
    rr = [r for r in rows if (r["in_image"] or r.get("partly_in_view")) and r.get("contrast_H") is not None]
    if lp is not None and rr:
        ax.plot([r["lp_per_mm"] for r in rr], [r["contrast_H"] for r in rr], "o", ms=3.5, color="tab:blue",
                alpha=0.55, label="bar contrast, horizontal (CTF)")
        ax.plot([r["lp_per_mm"] for r in rr if r.get("contrast_V") is not None],
                [r["contrast_V"] for r in rr if r.get("contrast_V") is not None], "s", ms=3.5,
                color="tab:orange", alpha=0.55, label="bar contrast, vertical (CTF)")
    nyq = 0.5 * (x[1] / fc[1] if lp is not None else 1.0)
    ax.axvline(nyq, color="k", lw=0.8, ls=":", label="Nyquist")
    ax.axhline(0.5, color="gray", lw=0.6, ls="--")
    if m is not None:
        for tag in "HV":
            v = m.get(f"mtf50_{tag}_lp_per_mm" if lp is not None else f"mtf50_{tag}_cyc_per_px")
            if v:
                ax.plot([v], [0.5], "v", color=cols[tag], ms=7)
    ax.set_xlim(0, x[sel].max())
    ax.set_ylim(-0.02, 1.05)
    ax.set_xlabel("spatial frequency at the slide (lp/mm)" if lp is not None else "cycles per pixel")
    ax.set_ylabel("modulation transfer")
    if lp is not None:
        sec = ax.secondary_xaxis("top", functions=(lambda v: v * fc[1] / x[1], lambda v: v * x[1] / fc[1]))
        sec.set_xlabel("cycles per pixel")
    unit = "lp_per_mm" if lp is not None else "cyc_per_px"
    parts = []
    for lbl, d in (("PSF", m), ("edge", se if se.get("freq_cyc_per_px") else None)):
        if d:
            parts.append(f"{lbl} MTF50 H {d.get(f'mtf50_H_{unit}')}, V {d.get(f'mtf50_V_{unit}')}")
    ax.set_title(f"{result['image']}: " + "; ".join(parts) + (" lp/mm" if lp is not None else " cycles/px"),
                 fontsize=8.5)
    ax.grid(alpha=0.3)
    ax.legend(fontsize=6.5)
    fig.tight_layout()
    fig.savefig(path, dpi=130)
    plt.close(fig)


def draw_scanlines(rows, scans, result, path):
    """One panel per measured bar set: the raw center scan line (nearest pixels) against the reader's profile
    (averaged along the central 60 % of the bars), with the ideal bar positions shaded."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    rr = [r for r in rows if any((f"G{r['group']}E{r['element']}", t) in scans for t in "HV")]
    if not rr:
        return
    bright = result["polarity"] == "bright-bars"
    nrows = math.ceil(len(rr) / 2)
    fig, axes = plt.subplots(nrows, 4, figsize=(16, 2.3 * nrows), squeeze=False)
    for i, ax in enumerate(axes.ravel()):
        r_i, side = divmod(i, 2)
        if r_i >= len(rr):
            ax.axis("off")
            continue
        r = rr[r_i]
        tag = "HV"[side]
        sc = scans.get((f"G{r['group']}E{r['element']}", tag))
        if sc is None:
            ax.axis("off")
            continue
        lw = r["line_width_um"]
        for c in (0, 2, 4):
            ax.axvspan((c - 2.5) * lw, (c - 1.5) * lw, color="0.85" if bright else "0.6", alpha=0.6, lw=0)
        ax.plot((sc["avg_u_w"] - 2.5) * lw, sc["avg_values"], color="tab:blue", lw=1.2,
                label="reader profile (avg. along bars)")
        ax.plot((sc["u_w"] - 2.5) * lw, sc["values"], color="tab:red", lw=0.8, marker=".", ms=4,
                drawstyle="steps-mid", label="center scan line (raw pixels)")
        ax.axhline(sc["bar"], color="tab:green", ls="--", lw=0.8)
        ax.axhline(sc["gap"], color="tab:purple", ls="--", lw=0.8)
        placed = r[f"placed_{tag}"]
        ax.set_title(f"G{r['group']}E{r['element']} {tag}-lines  {r['lp_per_mm']:.1f} lp/mm  "
                     f"reader {100 * r[f'contrast_{tag}']:.1f}%  scan {100 * r[f'scanline_contrast_{tag}']:.1f}%"
                     + ("" if placed == "matched" else f"  ({placed})")
                     + ("  > Nyquist" if r["above_nyquist"] else "")
                     + ("  (other direction out of view)" if r.get("partly_in_view") else ""),
                     fontsize=8, color="0.5" if r["above_nyquist"] else (
                         "tab:blue" if r.get("partly_in_view") else ("tab:green" if r["passes"] else "tab:red")))
        ax.tick_params(labelsize=7)
        if i >= (nrows - 1) * 4:
            ax.set_xlabel("position across bars [µm]", fontsize=7)
    first = next((a for a in axes.ravel() if a.get_legend_handles_labels()[0]), None)
    if first is not None:
        first.legend(fontsize=7, loc="lower right")
    fig.suptitle(f"{result['image']} - scan lines (template registration)\nshaded = ideal bar positions; dashed = "
                 f"bar (green) / gap (purple) levels from the scan line; title color = element pass/fail at "
                 f"{100 * result['contrast_threshold']:.0f}%", fontsize=10)
    fig.tight_layout(rect=(0, 0, 1, 0.985))
    if str(path).endswith(".png"):
        fig.savefig(path, dpi=110)
    else:                                         # gallery JPEG: smaller
        fig.savefig(path, dpi=70, pil_kwargs={"quality": 70, "optimize": True})
    plt.close(fig)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("images", nargs="+")
    ap.add_argument("--template", default=str(DEFAULT_TEMPLATE))
    ap.add_argument("--contrast", type=float, default=0.2)
    ap.add_argument("--pixel-size", type=float, default=None, help="µm per pixel at the sample (within x/÷2)")
    ap.add_argument("--polarity", choices=["auto", "bright", "dark"], default="auto")
    ap.add_argument("--black-level", type=float, default=0.0)
    ap.add_argument("--skip-isolated", type=int, default=1,
                    help="isolated failures to step over (the next element passes again); 0 = stop at the first")
    ap.add_argument("--out", default=None, help="output folder (default: registration_results/ next to the image)")
    ap.add_argument("--no-plots", action="store_true")
    ap.add_argument("--no-exposure-correction", action="store_true",
                    help="read clipped bars as they appear, without estimating their contrast before clipping")
    ap.add_argument("--no-mtf", action="store_true", help="skip the PSF / MTF estimate")
    ap.add_argument("--aberrations", action="store_true",
                    help="fit a Seidel wavefront (defocus, spherical, coma, astigmatism, field curvature) to PSFs "
                         "across the field (1-3 minutes)")
    ap.add_argument("--wavelengths", type=float, nargs="+", default=[0.47, 0.55, 0.63],
                    help="wavelengths of the light in µm (default: white, 0.47 0.55 0.63)")
    ap.add_argument("--airy-radius", type=float, default=None,
                    help="0.61 lambda / NA in camera px at 0.55 µm, if known (else fitted)")
    ap.add_argument("--na", type=float, default=None,
                    help="the objective's numerical aperture: gives the Airy radius (with the measured pixel size), "
                         "which makes the aberration fit much better determined")
    a = ap.parse_args()
    t = time.time()
    tpl = Template(Path(a.template))
    print(f"template loaded in {time.time() - t:.1f}s")
    for img in a.images:
        print(f"\n=== {img}")
        out = Path(a.out) if a.out else Path(img).resolve().parent / "registration_results"
        read_usaf(img, tpl, a.contrast, a.pixel_size, a.polarity, a.black_level, out, not a.no_plots,
                  skip_isolated=a.skip_isolated, mtf=not a.no_mtf, aberrations=a.aberrations,
                  wavelengths_um=a.wavelengths, airy_radius_px=a.airy_radius, na=a.na,
                  correct_exposure=not a.no_exposure_correction)


if __name__ == "__main__":
    main()
