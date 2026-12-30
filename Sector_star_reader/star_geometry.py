"""
Finding a sector star in an image: its center, its number of cycles (spoke pairs), how the target's angles map
to the image's (rotation, mirror, tilt), and which radii hold the spokes.

Center. Every spoke edge is a straight line through the center, and stays one under rotation, tilt and
perspective. So each edge pixel, with its gradient direction n, says "the center c satisfies n·(c − p) = 0".
A Hough-style vote over those lines gives a first center; a robust least-squares fit of the same equations
(Tukey weights, shrinking scale) refines it to a small fraction of a pixel. Edges that are not radial (the
outer circle, a center disk, scale circles, dust, the frame) leave the fit as outliers.

Cycles. Around a circle the spokes give a periodic profile; after removing the slow part (illumination), the
number of dark/bright transitions is 2N. This is counted at many radii and the most common answer wins. Where that
is not conclusive (noise, uneven light), the spokes' harmonic is summed over all radii, where it adds up in phase
(detect_coherent), and an image whose best geometry is not in phase all over the star is refused (spoke_coherence).

Angle map. The edge angles φ_k measured around the circle belong to target angles θ_k = (π/2 + kπ)/N (up to a
common offset and direction). An affine view of the target maps directions through a 2x2 matrix, so
θ(φ) = angle(B·(cos φ, sin φ)) with B = A⁻¹ up to scale; B (rotation, mirror, aspect, shear) is fitted to the
edge angles. The local spoke frequency at image point (ρ, φ) is then f = N |θ'(φ)| / (2πρ) cycles/px, along
the direction perpendicular to the radius, since lines of constant phase are the image's radial lines.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage as ndi
from scipy.optimize import least_squares


def load_gray(path) -> np.ndarray:
    import cv2
    a = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if a is None:
        raise ValueError(f"cannot read {path}")
    a = a.astype(np.float64)
    if a.ndim == 3:
        a = a[..., :3].mean(2)
    return a


def is_color(path) -> bool:
    """Whether the file's color channels differ, as from a color camera (a gray image saved as RGB has three equal ones)."""
    import cv2
    a = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if a is None or a.ndim < 3 or a.shape[2] < 3:
        return False
    b = a[..., :3].astype(np.float64)
    return bool(np.mean(b.max(2) - b.min(2)) > 0.01 * max(float(b.max()), 1e-9))


MAX_ASPECT = 1.9                      # a star seen at more than about 58° of tilt is taken for something else
MIN_FAINT_COHERENCE = 0.8            # the same for a star found by its symmetry alone, which must also have at least
MIN_FAINT_CYCLES = 10                 # this many spoke pairs: checkerboards and grids are symmetric too (4 or 8)
WINDOW_REACH = 1.5                    # its window must reach this many times the radius where its spokes are resolved
MIN_COHERENCE = 0.68                  # spoke_coherence below this: not a star (stars 0.98-1, other targets < 0.65)


@dataclass
class Geometry:
    cx: float
    cy: float
    cycles: int
    B: np.ndarray                     # image direction -> target direction (up to scale)
    flip: int                         # +1 if target angle grows with image angle, -1 if mirrored
    psi0: float = 0.0                 # target phase offset: pattern ~ cos(N θ(φ) + psi0) bright
    edge_rms: float = 0.0             # rms misfit of the edge angles, radians of phase
    notes: list = field(default_factory=list)
    arc_rows: int = 0                 # read from partial arcs: how many radii agreed on the spoke count
    coherence: float = 1.0            # spoke_coherence: how well the spokes fit the geometry all over the star

    def theta(self, phi):
        c, s = np.cos(phi), np.sin(phi)
        B = self.B
        return np.arctan2(B[1, 0] * c + B[1, 1] * s, B[0, 0] * c + B[0, 1] * s)

    def dtheta(self, phi):
        c, s = np.cos(phi), np.sin(phi)
        B = self.B
        u = B[0, 0] * c + B[0, 1] * s
        v = B[1, 0] * c + B[1, 1] * s
        return np.linalg.det(B) / (u * u + v * v)

    def phase(self, phi):
        """Pattern phase ψ at image angle φ: bright spokes where cos ψ > 0."""
        return self.cycles * self.theta(phi) + self.psi0

    def aspect(self):
        sv = np.linalg.svd(self.B, compute_uv=False)
        return float(sv[0] / sv[1])


# --------------------------------------------------------------------------------------------------
# center
# --------------------------------------------------------------------------------------------------

def _gradients(img, sigma=1.0):
    g = ndi.gaussian_filter(img, sigma)
    gx = ndi.sobel(g, 1) / 8
    gy = ndi.sobel(g, 0) / 8
    return gx, gy


def find_center(img: np.ndarray, rng_seed=0):
    """Center of the star: every strong edge pixel votes for the line through it along its edge, then a robust
    fit. In a noisy image the strongest gradients are noise: there the vote is repeated on a smoother gradient
    (the outer spokes are wide and keep their edges), and the result with the most consistent edges is kept."""
    return center_candidates(img, rng_seed)[0]


def center_candidates(img: np.ndarray, rng_seed=0):
    """The vote at three smoothings (1, 2.5, 4 px), with the second and third peaks of the finest, and on the
    image without its shading (a small star in a large field can lose the first peak to other edges); the
    strongest first, near-duplicates dropped."""
    out = []
    # with the shading taken out: smooth vignetting gives strong gradients over the whole field and can outvote a
    # small star
    hp = img - ndi.gaussian_filter(img, 12.0)
    # and votes that reach only 150 px: a small star then stands out of the noise edges spread over the field
    for im, sigma, peaks, reach in ((img, 1.0, 3, None), (img, 2.5, 1, None), (img, 4.0, 1, None), (hp, 1.0, 2, None),
                                    (hp, 1.0, 2, 150.0)):
        for r in _vote_center(im, sigma, rng_seed, peaks=peaks, reach=reach):
            if all(math.hypot(r[0] - q[0], r[1] - q[1]) > 1.0 for q in out):
                out.append(r)
    out = sorted(out, key=lambda r: -r[2]["inliers"])
    return out


def _vote_center(img: np.ndarray, sigma: float, rng_seed=0, peaks=1, reach=None):
    H, W = img.shape
    gx, gy = _gradients(img, sigma)
    mag = np.hypot(gx, gy)
    thr = 0.2 * np.percentile(mag, 99.7)
    ys, xs = np.nonzero(mag > thr)
    rng = np.random.default_rng(rng_seed)
    if len(xs) > 40000:
        k = rng.choice(len(xs), 40000, replace=False)
        ys, xs = ys[k], xs[k]
    m = mag[ys, xs]
    nx, ny = gx[ys, xs] / m, gy[ys, xs] / m
    # vote: every edge line through its pixel, along the edge (perpendicular to the gradient)
    cell = max(2.0, max(W, H) / 400)
    gw, gh = int(math.ceil(W / cell)), int(math.ceil(H / cell))
    acc = np.zeros(gw * gh)
    L = math.hypot(W, H) if reach is None else reach
    u = np.arange(-L, L, cell, dtype=np.float32) / cell           # one sample per cell: the votes are smoothed below
    x0, y0 = (xs / cell).astype(np.float32), (ys / cell).astype(np.float32)
    dx, dy = (-ny).astype(np.float32), nx.astype(np.float32)
    for a in range(0, len(xs), 2000):
        sl = slice(a, a + 2000)
        px = np.floor(x0[sl, None] + dx[sl, None] * u[None]).astype(np.int32)
        py = np.floor(y0[sl, None] + dy[sl, None] * u[None]).astype(np.int32)
        ok = (px >= 0) & (px < gw) & (py >= 0) & (py < gh)
        acc += np.bincount((py * gw + px)[ok], minlength=gw * gh)
    acc = ndi.gaussian_filter(acc.reshape(gh, gw), 1.0)
    # the strongest peaks, at least 15 cells apart
    starts = []
    a2 = acc.copy()
    for _ in range(peaks):
        iy, ix = np.unravel_index(np.argmax(a2), a2.shape)
        if a2[iy, ix] <= 0:
            break
        starts.append(np.array([(ix + 0.5) * cell, (iy + 0.5) * cell]))
        a2[max(0, iy - 15):iy + 16, max(0, ix - 15):ix + 16] = 0
    return [_refine_vote(c, xs, ys, nx, ny, m, cell, sigma) for c in starts]


def _refine_vote(c, xs, ys, nx, ny, m, cell, sigma):
    """Robust least-squares point closest to the edge lines near c."""
    # robust refinement
    w0 = m * m
    for s in [4 * cell, 2 * cell, cell, 2.0, 1.0, 0.6, 0.4, 0.4, 0.4, 0.4]:
        r = nx * (c[0] - xs) + ny * (c[1] - ys)
        rho = np.hypot(xs - c[0], ys - c[1])
        z = r / (3 * s)
        w = w0 * np.where(np.abs(z) < 1, (1 - z * z) ** 2, 0) * (rho > 4)
        M = np.array([[np.sum(w * nx * nx), np.sum(w * nx * ny)], [np.sum(w * nx * ny), np.sum(w * ny * ny)]])
        b = np.array([np.sum(w * nx * (nx * xs + ny * ys)), np.sum(w * ny * (nx * xs + ny * ys))])
        if np.linalg.cond(M) > 1e8:
            break
        c = np.linalg.solve(M, b)
    r = nx * (c[0] - xs) + ny * (c[1] - ys)
    inl = (np.abs(r) < 1.2) & (np.hypot(xs - c[0], ys - c[1]) > 4)
    return float(c[0]), float(c[1]), {"edge_pixels": int(len(xs)), "inliers": int(inl.sum()), "sigma": sigma,
                                      "inlier_radius_px": float(np.percentile(np.hypot(xs[inl] - c[0], ys[inl] - c[1]), 95)) if inl.sum() > 10 else 0.0}


# --------------------------------------------------------------------------------------------------
# profiles around circles; cycle count; edge angles
# --------------------------------------------------------------------------------------------------

def circle_profile(img, cx, cy, rho, M=None):
    if M is None:
        M = int(max(1024, 2 ** math.ceil(math.log2(8 * math.pi * rho))))
    phi = 2 * np.pi * np.arange(M) / M
    v = ndi.map_coordinates(img, [cy + rho * np.sin(phi), cx + rho * np.cos(phi)], order=1, mode="nearest")
    return phi, v


def _transitions(phi, v, kmin=4):
    """Hysteresis transitions of the high-passed profile: list of (angle, +1 rising / -1 falling), amplitude."""
    F = np.fft.rfft(v)
    F[:kmin] = 0
    d = np.fft.irfft(F, len(v))
    a = 0.5 * (np.percentile(d, 95) - np.percentile(d, 5))
    if a <= 0:
        return [], 0.0, d
    hi, lo = 0.3 * a, -0.3 * a
    state = 1 if d[0] > 0 else -1
    # start from a definite state
    i0 = int(np.argmax(np.abs(d) > hi)) if np.any(np.abs(d) > hi) else 0
    state = 1 if d[i0] > 0 else -1
    out = []
    n = len(d)
    last_cross = None
    for j in range(1, n + 1):
        i = (i0 + j) % n
        ip = (i - 1) % n
        if (d[ip] <= 0 < d[i]) or (d[ip] > 0 >= d[i]):
            t = d[ip] / (d[ip] - d[i])
            last_cross = (phi[ip] + t * (2 * np.pi / n)) % (2 * np.pi)
        if state < 0 and d[i] > hi:
            state = 1
            out.append((last_cross if last_cross is not None else phi[i], 1))
        elif state > 0 and d[i] < lo:
            state = -1
            out.append((last_cross if last_cross is not None else phi[i], -1))
    return out, float(a), d


def band_profile(img, cx, cy, rho, band=0.3):
    """Mean of the circle profiles over radii (1 - band)·ρ .. ρ, and how many there are. The spoke edges are lines
    through the center (also under tilt), so they sit at the same angles at every radius: averaging over the band
    keeps them and cuts the noise by √n."""
    n = int(np.clip(band * rho, 1, 12))
    M = int(max(1024, 2 ** math.ceil(math.log2(8 * math.pi * rho))))
    acc = 0
    for r in np.linspace(rho * (1 - band), rho, n) if n > 1 else [rho]:
        phi, v = circle_profile(img, cx, cy, r, M)
        acc = acc + v
    return phi, acc / n, n


def count_cycles(img, cx, cy, r_max, noise):
    H, W = img.shape
    r_full = min(cx, cy, W - 1 - cx, H - 1 - cy) - 2
    r_hi = min(r_full, r_max) if r_max else r_full
    radii = np.geomspace(max(8.0, 0.04 * r_hi), max(10.0, r_hi), 28)
    rows = []
    for rho in radii:
        phi, v, nb = band_profile(img, cx, cy, rho)
        tr, a, d = _transitions(phi, v)
        if a < 6 * noise / math.sqrt(nb) or len(tr) < 8 or len(tr) % 2:
            continue
        ang = np.sort([t[0] for t in tr])
        gaps = np.diff(np.r_[ang, ang[0] + 2 * np.pi])
        cv = np.std(gaps) / np.mean(gaps)
        rows.append((rho, len(tr) // 2, a, cv, tr))
    if not rows:
        return None, rows
    cnt = {}
    for rho, n, a, cv, _ in rows:
        if cv < 0.5 and n >= 8:                                  # a star has at least 8 spoke pairs
            cnt[n] = cnt.get(n, 0) + 1
    if not cnt:
        return None, rows
    N = max(cnt, key=lambda k: (cnt[k], k))
    return N, rows


def edge_angles(rows, N, max_radii=8):
    """Mean angle of each of the 2N edges over the radii whose count is N; first edge's direction."""
    good = [r for r in rows if r[1] == N and r[3] < 0.5]
    good = sorted(good, key=lambda r: -r[0])[:max_radii]
    if not good:
        return None, None
    ref = sorted(good[0][4])
    ref_ang = np.array([t[0] for t in ref])
    ref_dir = np.array([t[1] for t in ref])
    sums = np.zeros(2 * N, complex)
    for r in good:
        tr = r[4]
        ang = np.array([t[0] for t in tr])
        dr = np.array([t[1] for t in tr])
        for k in range(2 * N):
            dd = np.angle(np.exp(1j * (ang - ref_ang[k])))
            dd[dr != ref_dir[k]] = 9
            j = int(np.argmin(np.abs(dd)))
            if abs(dd[j]) < np.pi / (2 * N):
                sums[k] += np.exp(1j * ang[j])
    phi = np.mod(np.angle(sums), 2 * np.pi)
    o = np.argsort(phi)
    return phi[o], ref_dir[o]


def fit_angle_map(phi_k, dir_k, N):
    """Fit θ(φ) = angle(B u(φ)) to the edge angles. Returns B, flip, psi0, rms (radians of phase)."""
    best = None
    k = np.arange(len(phi_k))
    for flip in (1, -1):
        # the phase at edge 0: rising edges sit at ψ = -π/2 (flip +1) or +π/2 (flip -1); falling the opposite
        rising0 = dir_k[0] > 0
        psi_0 = (-np.pi / 2 if rising0 else np.pi / 2) * flip
        target = psi_0 + flip * np.pi * k

        def model(q):
            al, sh, a = q
            B = np.array([[math.cos(al), -math.sin(al)], [math.sin(al), math.cos(al)]]) @ np.array([[1, sh], [0, a * flip]])
            c, s = np.cos(phi_k), np.sin(phi_k)
            th = np.unwrap(np.arctan2(B[1, 0] * c + B[1, 1] * s, B[0, 0] * c + B[0, 1] * s))
            ps = N * th
            ps = ps - 2 * np.pi * np.round((ps[0] - target[0]) / (2 * np.pi))
            return ps - target, B

        al0 = psi_0 / N - flip * phi_k[0]
        q0 = np.array([al0, 0.0, 1.0])
        try:
            res = least_squares(lambda q: model(q)[0], q0, bounds=([-np.inf, -0.6, 0.5], [np.inf, 0.6, 2.0]),
                                loss="soft_l1", f_scale=0.3)
        except Exception:
            continue
        r, B = model(res.x)
        rms = float(np.sqrt(np.mean(r * r)))
        if best is None or rms < best[3]:
            best = (B, flip, 0.0, rms)
    return best


def refine_center(img, cx, cy, N, rows, iters=5):
    """Center from the spoke edges themselves, located on band-averaged circle profiles (robust to noise): each of
    the 2N edges, found at several radii, is a line through the center; the center is the least-squares
    intersection of the lines. Iterated, since the profiles are taken about the current center."""
    good = sorted(r[0] for r in rows if r[1] == N and r[3] < 0.5)
    if len(good) < 1:
        return cx, cy, 0
    H, W = img.shape
    lo, hi = max(6.0, 0.5 * good[0]), good[-1] * 1.15
    used = 0
    for _ in range(iters):
        r_full = min(cx, cy, W - 1 - cx, H - 1 - cy) - 2
        radii = np.geomspace(lo, max(lo * 1.01, min(hi, r_full)), 12)
        ref, pts = None, []
        for rho in radii:
            phi, v, nb = band_profile(img, cx, cy, rho, band=0.12)
            tr, a, _ = _transitions(phi, v)
            if len(tr) != 2 * N:
                continue
            tr = sorted(tr)
            ang = np.array([q[0] for q in tr])
            dr = np.array([q[1] for q in tr])
            re = rho * 0.94
            if ref is None:
                ref = (ang, dr)
                pts.append([(cx + re * math.cos(x), cy + re * math.sin(x)) for x in ang])
                continue
            row = []
            for x, s in zip(*ref):
                dd = np.angle(np.exp(1j * (ang - x)))
                dd[dr != s] = 9
                j = int(np.argmin(np.abs(dd)))
                row.append((cx + re * math.cos(ang[j]), cy + re * math.sin(ang[j])) if abs(dd[j]) < np.pi / (2 * N)
                           else (np.nan, np.nan))
            pts.append(row)
        if len(pts) < 2:
            break
        P = np.array(pts)                                       # (radii, 2N, 2)
        A = np.zeros((2, 2))
        bvec = np.zeros(2)
        for k in range(P.shape[1]):
            q = P[:, k]
            q = q[np.isfinite(q).all(1)]
            if len(q) < 2:
                continue
            m = q.mean(0)
            _, _, vt = np.linalg.svd(q - m)
            nrm = np.array([-vt[0, 1], vt[0, 0]])               # normal of the fitted line
            A += len(q) * np.outer(nrm, nrm)
            bvec += len(q) * np.outer(nrm, nrm) @ m
        if np.linalg.cond(A) > 1e6:
            break
        c = np.linalg.solve(A, bvec)
        shift = math.hypot(c[0] - cx, c[1] - cy)
        cx, cy = float(c[0]), float(c[1])
        used += 1
        if shift < 0.03:
            break
    return cx, cy, used


# --------------------------------------------------------------------------------------------------
# partial arcs: a star larger than the field, whose whole circles don't reach the coarse spokes
# --------------------------------------------------------------------------------------------------

def _arc_band(img, cx, cy, rho, band=0.3):
    """Band-averaged circle profile over the longest arc that lies inside the frame for every radius of the band.
    Returns the angles along the arc (unwrapped, increasing), the profile, the number of radii; or None."""
    H, W = img.shape
    n = int(np.clip(band * rho, 1, 12))
    M = int(max(1024, 2 ** math.ceil(math.log2(8 * math.pi * rho))))
    phi = 2 * np.pi * np.arange(M) / M
    acc, inside = 0, np.ones(M, bool)
    for r in np.linspace(rho * (1 - band), rho, n) if n > 1 else [rho]:
        x, y = cx + r * np.cos(phi), cy + r * np.sin(phi)
        inside &= (x >= 1) & (x <= W - 2) & (y >= 1) & (y <= H - 2)
        acc = acc + ndi.map_coordinates(img, [y, x], order=1, mode="nearest")
    if inside.all() or not inside.any():
        return None
    # longest run of inside samples, around the circle
    k0 = int(np.argmin(inside))                       # an outside sample: start there so no run wraps
    ins = np.roll(inside, -k0)
    best, cur, start = (0, 0), 0, 0
    for i, b in enumerate(ins):
        if b:
            if cur == 0:
                start = i
            cur += 1
            if cur > best[0]:
                best = (cur, start)
        else:
            cur = 0
    length, start = best
    if length < 64:
        return None
    idx = (np.arange(start, start + length) + k0) % M
    ang = phi[idx[0]] + 2 * np.pi * np.arange(length) / M
    return ang, acc[idx] / n, n


def _arc_transitions(ang, v):
    """Hysteresis transitions along an open arc, after a low-order polynomial (slow shading) is removed."""
    x = np.linspace(-1, 1, len(v))
    deg = int(np.clip(round(8 * (ang[-1] - ang[0]) / (2 * np.pi)), 3, 8))
    d = v - np.polynomial.legendre.legval(x, np.polynomial.legendre.legfit(x, v, deg))
    a = 0.5 * (np.percentile(d, 95) - np.percentile(d, 5))
    if a <= 0:
        return [], 0.0
    hi = 0.3 * a
    if not np.any(np.abs(d) > hi):
        return [], float(a)
    i0 = int(np.argmax(np.abs(d) > hi))
    state = 1 if d[i0] > 0 else -1
    out, last = [], None
    step = ang[1] - ang[0]
    for i in range(i0 + 1, len(d)):
        if (d[i - 1] <= 0 < d[i]) or (d[i - 1] > 0 >= d[i]):
            last = ang[i - 1] + d[i - 1] / (d[i - 1] - d[i]) * step
        if state < 0 and d[i] > hi and last is not None:
            state = 1
            out.append((last, 1))
        elif state > 0 and d[i] < -hi and last is not None:
            state = -1
            out.append((last, -1))
    return out, float(a)


def count_cycles_arcs(img, cx, cy, noise, band=0.3):
    """Spoke count from arcs of circles beyond the largest whole circle. Each row: radius, spoke pairs per turn
    (from the mean spacing of the edges on the arc), amplitude, spacing cv, edges (unwrapped angle, direction)."""
    H, W = img.shape
    r_full = min(cx, cy, W - 1 - cx, H - 1 - cy) - 2
    r_far = max(math.hypot(x - cx, y - cy) for x in (0, W - 1) for y in (0, H - 1))
    lo = max(10.0, 1.02 * max(r_full, 0))
    if 0.95 * r_far < 1.2 * lo:
        return None, []
    rows = []
    for rho in np.geomspace(lo, 0.95 * r_far, 16):
        arc = _arc_band(img, cx, cy, rho, band)
        if arc is None:
            continue
        ang, v, nb = arc
        tr, a = _arc_transitions(ang, v)
        if a < 6 * noise / math.sqrt(nb) or len(tr) < 9:
            continue
        x = np.array([q[0] for q in tr])
        gaps = np.diff(x)
        cv = float(np.std(gaps) / np.mean(gaps))
        rows.append((rho, np.pi * (len(x) - 1) / (x[-1] - x[0]), a, cv, tr))
    good = [r[1] for r in rows if r[3] < 0.5]
    if len(good) < 2:
        return None, rows
    N0 = float(np.median(good))
    # pooled over the arcs that agree, so the longest arcs count most: π·(edges − 1) / span
    agreeing = [r for r in rows if r[3] < 0.5 and abs(r[1] - N0) < max(0.6, 0.03 * N0)]
    gaps = sum(len(r[4]) - 1 for r in agreeing)
    span = sum(r[4][-1][0] - r[4][0][0] for r in agreeing)
    N = int(round(np.pi * gaps / span)) if span > 0 else int(round(N0))
    agree = sum(1 for g in good if abs(g - N) < max(0.6, 0.03 * N))
    if N < 8 or agree < 2:
        return None, rows
    return N, rows


def _arc_edges(img, cx, cy, N, rows, band=0.12, max_radii=10):
    """The edges seen on the arcs, matched across radii: (radius, list of (angle or nan)) per radius, against
    the reference arc with the most edges; and the reference edges' directions."""
    good = [r for r in rows if r[3] < 0.5 and abs(r[1] - N) < max(0.6, 0.03 * N)]
    if not good:
        return None, None, None
    radii = sorted(r[0] for r in good)
    ref, out = None, []
    for rho in np.geomspace(radii[0], radii[-1], max_radii) if len(radii) > 1 else radii:
        arc = _arc_band(img, cx, cy, rho, band)
        if arc is None:
            continue
        tr, _ = _arc_transitions(arc[0], arc[1])
        if len(tr) < 9:
            continue
        x = np.array([q[0] for q in tr])
        s = np.array([q[1] for q in tr])
        if ref is None or len(x) > len(ref[0]):
            ref = (x, s)
        out.append((rho, x, s))
    if ref is None:
        return None, None, None
    # keep the longest stretch of the reference with regular spacing (a missed edge breaks the count)
    x, s = ref
    gaps = np.diff(x)
    okg = gaps < 1.6 * np.median(gaps)
    best, cur, st = (0, 0), 0, 0
    for i, b in enumerate(okg):
        if b:
            if cur == 0:
                st = i
            cur += 1
            if cur > best[0]:
                best = (cur, st)
        else:
            cur = 0
    n, st = best
    x, s = x[st:st + n + 1], s[st:st + n + 1]
    pts = []
    for rho, xa, sa in out:
        row = []
        for a, d in zip(x, s):
            dd = np.angle(np.exp(1j * (xa - a)))
            dd[sa != d] = 9
            j = int(np.argmin(np.abs(dd)))
            row.append(xa[j] if abs(dd[j]) < np.pi / (2 * N) else np.nan)
        pts.append((rho, row))
    return pts, x, s


def detect_arcs(img, noise, candidates, cycles=None):
    """Geometry from partial arcs. Returns a Geometry or None."""
    best = None
    for cx, cy, cinfo in candidates[:4]:
        N, rows = count_cycles_arcs(img, cx, cy, noise)
        if cycles:
            N = cycles
        if not N:
            continue
        score = sum(1 for r in rows if r[3] < 0.5 and abs(r[1] - N) < max(0.6, 0.03 * N))
        if best is None or score > best[0]:
            best = (score, cx, cy, cinfo, N, rows)
    if best is None or best[0] < 2:
        return None
    n_rows, cx, cy, cinfo, N, rows = best
    # center: least-squares intersection of the edge lines (each edge seen at several radii)
    for _ in range(4):
        pts, _, _ = _arc_edges(img, cx, cy, N, rows)
        if not pts or len(pts) < 2:
            break
        A, bvec = np.zeros((2, 2)), np.zeros(2)
        nedge = len(pts[0][1])
        for k in range(nedge):
            q = np.array([(cx + 0.94 * rho * math.cos(row[k]), cy + 0.94 * rho * math.sin(row[k]))
                          for rho, row in pts if np.isfinite(row[k])])
            if len(q) < 2:
                continue
            m = q.mean(0)
            _, _, vt = np.linalg.svd(q - m)
            nrm = np.array([-vt[0, 1], vt[0, 0]])
            A += len(q) * np.outer(nrm, nrm)
            bvec += len(q) * np.outer(nrm, nrm) @ m
        if np.linalg.cond(A) > 1e6:
            break
        c = np.linalg.solve(A, bvec)
        shift = math.hypot(c[0] - cx, c[1] - cy)
        if shift > 0.05 * max(r[0] for r in rows):           # not converging: keep the voted center
            break
        cx, cy = float(c[0]), float(c[1])
        if shift < 0.03:
            break
    N2, rows2 = count_cycles_arcs(img, cx, cy, noise)          # recounted about the refined center
    if N2 and (not cycles or N2 == N):
        N, rows = N2, rows2
    pts, x, s = _arc_edges(img, cx, cy, N, rows)
    if pts is None:
        return None
    # edge angles: mean over the radii, in order along the arc
    P = np.array([row for _, row in pts])
    with np.errstate(invalid="ignore"):
        phi_k = np.array([np.angle(np.nanmean(np.exp(1j * P[:, k]))) if np.isfinite(P[:, k]).any() else np.nan
                          for k in range(P.shape[1])])
    keep = np.isfinite(phi_k)
    phi_k = np.unwrap(phi_k[keep])
    dir_k = s[keep]
    if len(phi_k) < 8 or abs(phi_k[-1] - phi_k[0]) < math.radians(15):
        return None
    fit = fit_angle_map(phi_k, dir_k, N)
    if fit is None:
        return None
    B, flip, psi0, rms = fit
    g = Geometry(cx, cy, N, B, flip, psi0, rms)
    g.arc_rows = n_rows
    span = math.degrees(phi_k[-1] - phi_k[0])
    g.notes.append(f"star larger than the field: geometry from partial arcs ({span:.0f}° of the circle, "
                   f"{len(phi_k)} edges)")
    return g


# --------------------------------------------------------------------------------------------------
# the coherent count: the spokes' harmonic added up over all radii
# --------------------------------------------------------------------------------------------------

def _harmonics(img, cx, cy, n_max=200, rings=36):
    """|Σ over radii of the n-th angular harmonic|² around (cx, cy), n = 0..n_max, relative to its surroundings.

    The spokes keep their angles at every radius, so their harmonic N adds up in phase over the radii, while noise,
    dust and shading do not: this finds spokes too faint to follow edge by edge. Each circle is flattened and scaled
    by its local contrast first (a shaded part counts as much as a bright one), and the part outside the frame is
    left out. Returns the ratio per harmonic."""
    H, W = img.shape
    r_far = 0.97 * max(math.hypot(x - cx, y - cy) for x in (0, W - 1) for y in (0, H - 1))
    M = 2048
    phi = 2 * np.pi * np.arange(M) / M
    co, si = np.cos(phi), np.sin(phi)
    total = np.zeros(n_max + 1, complex)
    for rho in np.geomspace(8.0, r_far, rings):
        x, y = cx + rho * co, cy + rho * si
        inside = ((x >= 0) & (x <= W - 1) & (y >= 0) & (y <= H - 1)).astype(float)
        if inside.mean() < 0.15:
            continue
        # a short radial mean first: less noise, same angles
        n = int(np.clip(0.06 * rho, 1, 6))
        v = sum(ndi.map_coordinates(img, [cy + q * si, cx + q * co], order=1, mode="nearest")
                for q in np.linspace(rho * 0.97, rho * 1.03, n)) / n if n > 1 else \
            ndi.map_coordinates(img, [y, x], order=1, mode="nearest")
        g = lambda a: ndi.gaussian_filter1d(a, 0.05 * M, mode="wrap")
        w = np.maximum(g(inside), 1e-3)
        d = (v - g(v * inside) / w) * inside
        env = np.sqrt(np.maximum(g(d * d) / w, 1e-12))
        F = np.fft.rfft(d / np.maximum(env, 0.2 * np.max(env)))[: n_max + 1]
        F[np.arange(n_max + 1) > 0.9 * np.pi * rho] = 0                    # above the pixels' Nyquist frequency
        total += F
    P = np.abs(total) ** 2
    out = np.zeros(n_max + 1)
    for k in range(6, n_max + 1):
        a, b = max(6, k - 14), min(n_max + 1, k + 15)
        around = np.r_[P[a:max(a, k - 2)], P[k + 3:b]]
        out[k] = P[k] / (np.median(around) / 0.693 + 1e-9) if len(around) > 5 else 0
    return out


def spoke_evidence(img, g: Geometry, step=1.06):
    """How much better the image's rings are described with the geometry's spokes than without: the log-likelihood
    gain, per ring n/2 · ln(variance without / with), summed over rings of at most 1,500 pixels each. Comparable
    between geometries of the same image."""
    H, W = img.shape
    r_far = max(math.hypot(x - g.cx, y - g.cy) for x in (0, W - 1) for y in (0, H - 1))
    total, rho = 0.0, 8.0
    k = np.arange(1500)
    while rho < r_far:
        # points spread evenly over the ring (golden-angle spiral), at pixel centers
        r = rho * np.sqrt(1 + (step ** 2 - 1) * (k + 0.5) / len(k))
        a = k * 2.399963229728653
        x, y = np.rint(g.cx + r * np.cos(a)).astype(int), np.rint(g.cy + r * np.sin(a)).astype(int)
        ok = (x >= 0) & (x < W) & (y >= 0) & (y < H)
        rho *= step
        if ok.sum() < 200:
            continue
        x, y = x[ok], y[ok]
        n = min(int(ok.sum()), int(math.pi * (rho * rho - (rho / step) ** 2) * ok.mean()))   # distinct pixels
        v = img[y, x]
        ph = np.arctan2(y - g.cy, x - g.cx)
        X0 = np.column_stack([np.ones(len(v)), np.cos(ph), np.sin(ph), np.cos(2 * ph), np.sin(2 * ph)])
        ps = g.phase(ph)
        X1 = np.column_stack([X0, np.cos(ps), np.sin(ps)])
        s0 = np.sum((v - X0 @ np.linalg.lstsq(X0, v, rcond=None)[0]) ** 2)
        s1 = np.sum((v - X1 @ np.linalg.lstsq(X1, v, rcond=None)[0]) ** 2)
        total += 0.5 * n * math.log(max(s0, 1e-9) / max(s1, 1e-9)) - 1.0
    return total


def spoke_coherence(img, g: Geometry, nsec=16):
    """Do the spokes fit the geometry all around the center and along the radius? The spokes' complex amplitude is
    summed over each of 16 sectors, and over each of 8 bands of radii; |sum| / sum of | | over the sectors, and over
    the bands, is near 1 for a star and well below for a pattern (a bar target, a grid, stripes) that has some
    period around a point but no radial spokes. The smaller of the two."""
    H, W = img.shape
    r_far = max(math.hypot(x - g.cx, y - g.cy) for x in (0, W - 1) for y in (0, H - 1))
    M = max(4096, 32 * g.cycles)
    phi = 2 * np.pi * (np.arange(M) + 0.5) / M
    sec = np.arange(M) * nsec // M
    ps = g.phase(phi)
    e = np.exp(-1j * ps)
    acc, band = np.zeros(nsec, complex), np.zeros(8, complex)
    rho = r0 = max(8.0, 1.2 * g.cycles / np.pi)
    size = max(3, int(1.5 * M / g.cycles)) | 1
    while rho < r_far:
        x, y = g.cx + rho * np.cos(phi), g.cy + rho * np.sin(phi)
        ok = (x >= 0) & (x <= W - 1) & (y >= 0) & (y <= H - 1)
        v = ndi.map_coordinates(img, [y, x], order=1, mode="nearest")
        d = (v - ndi.uniform_filter1d(v, size, mode="wrap")) * ok
        c = np.bincount(sec, weights=d * e.real, minlength=nsec) + 1j * np.bincount(sec, weights=d * e.imag, minlength=nsec)
        acc += c
        band[min(7, int(8 * math.log(rho / r0) / math.log(max(r_far / r0, 1.01))))] += c.sum()
        rho *= 1.05
    return float(min(abs(q.sum()) / max(np.abs(q).sum(), 1e-12) for q in (acc, band)))


def _tune(img, g: Geometry, tilt=True, center=True):
    """Center (and tilt) that maximize the spoke evidence, from a start that is already close."""
    from scipy.optimize import minimize

    def make(q):
        R = g.B / math.sqrt(abs(np.linalg.det(g.B)))
        S = np.array([[1 + q[2], q[3]], [q[3], 1 - q[2]]]) if len(q) > 2 else np.eye(2)
        return Geometry(g.cx + q[0], g.cy + q[1], g.cycles, R @ S, g.flip, g.psi0, g.edge_rms, list(g.notes), g.arc_rows)
    best = make(np.zeros(2))
    for start, size in ((np.zeros(2), 1.0), (None, 0.004)):
        if start is None:
            if not tilt:
                break
            start = np.zeros(4)
        elif not center:
            continue
        base = best
        g = base
        simplex = np.vstack([start] + [start + (1.0 if i < 2 and len(start) == 2 else 0.2 if i < 2 else size) * np.eye(len(start))[i]
                                       for i in range(len(start))])
        r = minimize(lambda q, st=1.15 if len(start) == 2 else 1.06: -spoke_evidence(img, make(q), st), start, method="Nelder-Mead",
                     options={"initial_simplex": simplex, "maxfev": 50 if len(start) == 2 else 90, "xatol": 0.002, "fatol": 0.05})
        best = make(r.x)
    return best


def _set_phase(img, g: Geometry):
    """Phase offset (bright spokes where cos ψ > 0) from the pixels, for a geometry without followed edges."""
    H, W = img.shape
    acc, rho = 0j, 8.0
    r_far = max(math.hypot(x - g.cx, y - g.cy) for x in (0, W - 1) for y in (0, H - 1))
    phi = 2 * np.pi * np.arange(4096) / 4096
    while rho < r_far:
        x, y = g.cx + rho * np.cos(phi), g.cy + rho * np.sin(phi)
        ok = (x >= 0) & (x <= W - 1) & (y >= 0) & (y <= H - 1)
        if ok.mean() > 0.15 and g.cycles < 0.9 * np.pi * rho:
            v = ndi.map_coordinates(img, [y[ok], x[ok]], order=1)
            acc += np.sum((v - v.mean()) * np.exp(-1j * g.phase(phi[ok])))
        rho *= 1.08
    g.psi0 = float(np.mod(g.psi0 + np.angle(acc), 2 * np.pi))
    return g


def detect_coherent(img, candidates, cycles=None, min_ratio=100.0):
    """Geometry from the coherent count over the center candidates, or None."""
    best = None
    for cx, cy, _ in candidates:
        h = _harmonics(img, cx, cy)
        n = cycles if cycles and cycles <= 200 else int(np.argmax(h[8:])) + 8
        if best is None or h[n] > best[0]:
            best = (float(h[n]), cx, cy, n)
    if best is None or best[0] < min_ratio:
        return None
    ratio, cx, cy, n = best
    # a center a few px off moves the peak to a neighboring harmonic: tune the center for each and compare
    tries = [_tune(img, Geometry(cx, cy, k, np.eye(2), 1), tilt=False)
             for k in ([n] if cycles else range(max(8, n - 2), n + 3))]
    g = max(tries, key=lambda q: spoke_evidence(img, q))
    g = _tune(img, g, center=False)
    if g.aspect() > MAX_ASPECT:
        return None
    g.notes.append(f"spoke count from the harmonics of all radii together ({ratio:.0f} x the background)")
    return _set_phase(img, g)


def symmetry_centers(img: np.ndarray, peaks=3):
    """Centers from the star's symmetry, for spokes too faint or too fine for their edges to vote. Half a turn maps a
    star onto itself (an even number of spoke pairs) or onto its negative (odd), so the image without its shading,
    correlated with itself turned by 180 degrees, peaks at twice the center. Every pixel counts, so noise averages out."""
    H, W = img.shape
    out = []
    for sigma in (8.0, 30.0):
        d = img - ndi.gaussian_filter(img, sigma)
        s = np.sqrt(ndi.gaussian_filter(d * d, 2 * sigma)) + 1e-9
        d = np.clip(d / np.maximum(s, 0.3 * np.percentile(s, 95)), -3, 3)     # dust and borders don't dominate
        for smooth in (1.0, 2.5):
            F = np.fft.rfft2(ndi.gaussian_filter(d, smooth), (2 * H, 2 * W))
            c = np.abs(np.fft.irfft2(F * F, (2 * H, 2 * W)))                  # index = x + x' = twice the center
            for _ in range(peaks):
                iy, ix = np.unravel_index(int(np.argmax(c)), c.shape)
                if 0 < iy < 2 * H - 2 and 0 < ix < 2 * W - 2:
                    q = []
                    for a, b, m in ((c[iy - 1, ix], c[iy + 1, ix], iy), (c[iy, ix - 1], c[iy, ix + 1], ix)):
                        den = a - 2 * c[iy, ix] + b
                        q.append((m + (0.5 * (a - b) / den if den < 0 else 0.0)) / 2)
                    if all(math.hypot(q[1] - o[0], q[0] - o[1]) > 0.75 for o in out):
                        out.append((q[1], q[0]))
                c[max(0, iy - 12):iy + 13, max(0, ix - 12):ix + 13] = 0
    return out


def detect_symmetric(img, cycles=None):
    """Geometry around the centers of symmetry, or None. Each is looked at within windows of several sizes: around a
    small star, the empty rest of the field would only add noise."""
    H, W = img.shape
    best = None
    for cx, cy in symmetry_centers(img):
        for half in (50, 100, 200, 400, max(H, W)):
            x0, y0 = max(0, int(cx) - half), max(0, int(cy) - half)
            crop = img[y0:int(cy) + half + 1, x0:int(cx) + half + 1]
            if min(crop.shape) < 40:
                continue
            h = _harmonics(crop, cx - x0, cy - y0)
            # spokes are resolved only beyond a radius of 1.2 N / pi: a window that hardly reaches it holds a few
            # corner pixels of them, which are in phase by chance (on bar targets, with 150 or more "spokes")
            top = min(200, int(half * math.pi / (1.2 * WINDOW_REACH)))
            n = cycles if cycles and cycles <= 200 else int(np.argmax(h[8:top + 1])) + 8
            if n <= top and (best is None or h[n] > best[0]):
                best = (float(h[n]), x0, y0, crop, cx - x0, cy - y0)
            if crop.shape == img.shape:
                break
    if best is None or best[0] < 40:
        return None
    _, x0, y0, crop, cx, cy = best
    g = detect_coherent(crop, [(cx, cy, None)], cycles, min_ratio=40.0)
    if g is None:
        return None
    g.coherence = spoke_coherence(crop, g)
    g.cx, g.cy = g.cx + x0, g.cy + y0
    g.notes.append("center from the star's symmetry: the spokes are too faint or too fine to follow one by one")
    return g


def detect(img: np.ndarray, noise: float | None = None, cycles: int | None = None) -> Geometry:
    """The star's geometry. Two independent ways to count the spokes: edge by edge around circles, and by adding up
    their harmonic over all radii. The first is taken when its spokes are in phase all over the star; else both are
    tried, on every center candidate, and the most coherent geometry wins. An image whose best geometry is not
    coherent holds no star."""
    if noise is None:
        noise = estimate_noise(img)
    cands = center_candidates(img)
    err, pool = None, []

    def add(q):
        # (followed edges that miss the fitted angles by half a radian of phase are not spokes)
        if q is not None and q.aspect() < MAX_ASPECT and q.edge_rms < 0.5:
            q.coherence = spoke_coherence(img, q)
            pool.append((q.coherence, q))
            return pool[-1][0]
        return 0.0
    try:
        if add(_detect_edges(img, noise, cands, cycles)) > 0.95:
            return _larger_star(img, noise, cands, cycles, pool[0][1])
    except RuntimeError as e:
        err = e
    add(detect_coherent(img, cands, cycles))
    if not pool or max(q[0] for q in pool) < 0.95:
        for c in cands[:6]:
            try:
                add(_detect_edges(img, noise, [c], cycles))
            except RuntimeError:
                pass
    top = max((q[0] for q in pool), default=0.0)
    if top < MIN_COHERENCE:
        g = detect_symmetric(img, cycles)
        if g is not None and g.aspect() < MAX_ASPECT and g.coherence >= MIN_FAINT_COHERENCE \
                and g.cycles >= MIN_FAINT_CYCLES:
            return g
        raise err or RuntimeError("no sector star found (what repeats around the best center is not radial spokes)")
    good = [q[1] for q in pool if q[0] > top - 0.03]
    return max(good, key=lambda q: spoke_evidence(img, q)) if len(good) > 1 else good[0]


def _larger_star(img, noise, cands, cycles, g) -> Geometry:
    """The largest star of a slide that has several: g, unless another center candidate holds one that explains far more of
    the image. (With dirt on the large star, a small clean one beside it can have the more regular circles.)"""
    apart = max(20.0, 0.04 * max(img.shape))
    best, have = g, None
    others = []
    for c in cands:
        if all(math.hypot(c[0] - q[0], c[1] - q[1]) > apart for q in [(g.cx, g.cy), *others]):
            others.append(c)
    for c in others[:2]:
        try:
            q = _detect_edges(img, noise, [c], cycles)
        except RuntimeError:
            continue
        if q.aspect() >= MAX_ASPECT or q.edge_rms >= 0.5 or math.hypot(q.cx - g.cx, q.cy - g.cy) <= apart:
            continue
        q.coherence = spoke_coherence(img, q)
        if q.coherence > 0.9:
            have = spoke_evidence(img, best) if have is None else have
            new = spoke_evidence(img, q)
            if new > 1.5 * have:
                best, have = q, new
    if best is not g:
        best.notes.append("several stars in view: the largest was read")
    return best


def _detect_edges(img, noise, cands, cycles=None) -> Geometry:
    # the center candidate around which the most circles agree on one spoke count
    best = None
    for cx, cy, cinfo in cands:
        N, rows = count_cycles(img, cx, cy, None, noise)
        if cycles:
            N = cycles
        score = sum(1 for r in rows if r[1] == N and r[3] < 0.5) if N else 0
        if best is None or score > best[0]:
            best = (score, cx, cy, cinfo, N, rows)
    if best is None:
        raise RuntimeError("no sector star found (no edges in the image)")
    score, cx, cy, cinfo, N, rows = best
    if N is None or score < 5:
        # no whole circle (or only a few) shows the spokes: a star larger than the field, read from partial arcs,
        # if they agree on more radii
        g = detect_arcs(img, noise, cands, cycles)
        if g is not None and (N is None or g.arc_rows > score):
            return g
    if N is None:
        raise RuntimeError("no sector star found (no circle around the center shows a regular spoke pattern)")
    if not any(r[1] == N for r in rows):
        raise RuntimeError(f"no circle around the center shows {N} spoke pairs clearly")
    cx2, cy2, it = refine_center(img, cx, cy, N, rows)
    if it and math.hypot(cx2 - cx, cy2 - cy) > 0.01:
        N2, rows2 = count_cycles(img, cx2, cy2, None, noise)
        if any(r[1] == N for r in rows2) and sum(r[1] == N for r in rows2) >= 0.8 * sum(r[1] == N for r in rows):
            cx, cy, rows = cx2, cy2, rows2
    phi_k, dir_k = edge_angles(rows, N)
    fit = fit_angle_map(phi_k, dir_k, N) if phi_k is not None else None
    if fit is None:
        raise RuntimeError("could not fit the spoke angles")
    B, flip, psi0, rms = fit
    g = Geometry(cx, cy, N, B, flip, psi0, rms)
    g.notes.append(f"center from {cinfo['inliers']} radial edge pixels")
    return g


def estimate_noise(img):
    """Robust per-pixel noise (MAD of the Laplacian-like residual)."""
    r = img[1:-1, 1:-1] - 0.25 * (img[:-2, 1:-1] + img[2:, 1:-1] + img[1:-1, :-2] + img[1:-1, 2:])
    return float(1.4826 * np.median(np.abs(r - np.median(r))) / math.sqrt(1.25))
