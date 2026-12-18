"""
Finding a sector star in an image: its centre, its number of cycles (spoke pairs), how the target's angles map
to the image's (rotation, mirror, tilt), and which radii hold the spokes.

Centre. Every spoke edge is a straight line through the centre, and stays one under rotation, tilt and
perspective. So each edge pixel, with its gradient direction n, says "the centre c satisfies n·(c − p) = 0".
A Hough-style vote over those lines gives a first centre; a robust least-squares fit of the same equations
(Tukey weights, shrinking scale) refines it to a small fraction of a pixel. Edges that are not radial (the
outer circle, a centre disk, scale circles, dust, the frame) leave the fit as outliers.

Cycles. Around a circle the spokes give a periodic profile; after removing the slow part (illumination), the
number of dark/bright transitions is 2N. This is counted at many radii and the most common answer wins.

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
# centre
# --------------------------------------------------------------------------------------------------

def _gradients(img, sigma=1.0):
    g = ndi.gaussian_filter(img, sigma)
    gx = ndi.sobel(g, 1) / 8
    gy = ndi.sobel(g, 0) / 8
    return gx, gy


def find_centre(img: np.ndarray, rng_seed=0):
    H, W = img.shape
    gx, gy = _gradients(img, 1.0)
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
    L = math.hypot(W, H)
    u = np.arange(-L, L, cell / 2)
    for a in range(0, len(xs), 4000):
        sl = slice(a, a + 4000)
        px = xs[sl, None] - ny[sl, None] * u[None]
        py = ys[sl, None] + nx[sl, None] * u[None]
        ok = (px >= 0) & (px < W) & (py >= 0) & (py < H)
        idx = (py[ok] // cell).astype(int) * gw + (px[ok] // cell).astype(int)
        acc += np.bincount(idx, minlength=gw * gh)
    acc = ndi.gaussian_filter(acc.reshape(gh, gw), 1.0)
    iy, ix = np.unravel_index(np.argmax(acc), acc.shape)
    c = np.array([(ix + 0.5) * cell, (iy + 0.5) * cell])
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
    return float(c[0]), float(c[1]), {"edge_pixels": int(len(xs)), "inliers": int(inl.sum()),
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


def count_cycles(img, cx, cy, r_max, noise):
    H, W = img.shape
    r_full = min(cx, cy, W - 1 - cx, H - 1 - cy) - 2
    r_hi = min(r_full, r_max) if r_max else r_full
    radii = np.geomspace(max(8.0, 0.04 * r_hi), max(10.0, r_hi), 28)
    rows = []
    for rho in radii:
        phi, v = circle_profile(img, cx, cy, rho)
        tr, a, d = _transitions(phi, v)
        if a < 6 * noise or len(tr) < 8 or len(tr) % 2:
            continue
        ang = np.sort([t[0] for t in tr])
        gaps = np.diff(np.r_[ang, ang[0] + 2 * np.pi])
        cv = np.std(gaps) / np.mean(gaps)
        rows.append((rho, len(tr) // 2, a, cv, tr))
    if not rows:
        return None, rows
    cnt = {}
    for rho, n, a, cv, _ in rows:
        if cv < 0.5:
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


def detect(img: np.ndarray, noise: float | None = None, cycles: int | None = None) -> Geometry:
    H, W = img.shape
    if noise is None:
        noise = estimate_noise(img)
    cx, cy, cinfo = find_centre(img)
    N, rows = count_cycles(img, cx, cy, None, noise)
    if cycles:
        N = cycles
    if N is None:
        raise RuntimeError("no sector star found (no circle around the centre shows a regular spoke pattern)")
    if not any(r[1] == N for r in rows):
        raise RuntimeError(f"no circle around the centre shows {N} spoke pairs clearly")
    phi_k, dir_k = edge_angles(rows, N)
    fit = fit_angle_map(phi_k, dir_k, N)
    if fit is None:
        raise RuntimeError("could not fit the spoke angles")
    B, flip, psi0, rms = fit
    g = Geometry(cx, cy, N, B, flip, psi0, rms)
    g.notes.append(f"centre from {cinfo['inliers']} radial edge pixels")
    return g


def estimate_noise(img):
    """Robust per-pixel noise (MAD of the Laplacian-like residual)."""
    r = img[1:-1, 1:-1] - 0.25 * (img[:-2, 1:-1] + img[2:, 1:-1] + img[1:-1, :-2] + img[1:-1, 2:])
    return float(1.4826 * np.median(np.abs(r - np.median(r))) / math.sqrt(1.25))
