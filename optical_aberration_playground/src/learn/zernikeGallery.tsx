/**
 * What each Zernike aberration does: for every mode up to n = 4, the wavefront, the ray spot diagram
 * (rays deviate by the slope of W) and the diffraction PSF (|FT of the pupil|²), all at the same RMS
 * amplitude and on the same scale, with the name and a typical cause.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../ui/controls';
import { Heatmap } from '../viz/Heatmap';
import { fft2d } from '../engine/fft';
import { zernike, zernikeName } from '../engine/zernike';
import { MiniMap } from './maps';

export const GN = 128;
const GR = 16; // pupil radius in samples → Airy radius 0.61·GN/GR ≈ 4.9 px
export const AIRY = (0.61 * GN) / GR;
const HALF = 16; // PSF crop half-width (≈ 3.3 Airy radii)

/** PSF of a single normalized Zernike mode with RMS `waves`; centered crop (2·HALF+1)², normalized to the perfect peak, plus Strehl. */
export function modePSF(n: number, m: number, waves: number) {
  const re = new Float64Array(GN * GN), im = new Float64Array(GN * GN);
  for (let y = -GR; y <= GR; y++) for (let x = -GR; x <= GR; x++) {
    const rho = Math.hypot(x, y) / GR;
    if (rho > 1) continue;
    const ph = 2 * Math.PI * waves * zernike(n, m, rho, Math.atan2(y, x), 'normalized');
    const i = ((y + GN) % GN) * GN + ((x + GN) % GN);
    re[i] = Math.cos(ph); im[i] = Math.sin(ph);
  }
  let area = 0;
  for (let i = 0; i < re.length; i++) if (re[i] || im[i]) area++;
  fft2d(re, im, GN, -1);
  const peak0 = area * area;
  const w = 2 * HALF + 1, crop = new Float64Array(w * w);
  let mx = 0;
  for (let y = -HALF; y <= HALF; y++) for (let x = -HALF; x <= HALF; x++) {
    const i = ((y + GN) % GN) * GN + ((x + GN) % GN), v = (re[i] * re[i] + im[i] * im[i]) / peak0;
    crop[(y + HALF) * w + (x + HALF)] = v; mx = Math.max(mx, v);
  }
  // Strehl: on-axis value of the (tilt-free) PSF; for tilt modes the peak just moves, so use the maximum
  return { psf: crop, w, strehl: n === 1 ? mx : crop[HALF * w + HALF] };
}

/** Ray spot: transverse ray errors ε = −∇W/NA′ for a grid of pupil points, in Airy radii (0.61λ/NA′). */
export function modeSpot(n: number, m: number, waves: number, rings = 9, perRing = 24) {
  const pts: [number, number][] = [];
  const h = 1e-4, W = (x: number, y: number) => waves * zernike(n, m, Math.min(1, Math.hypot(x, y)), Math.atan2(y, x), 'normalized');
  for (let r = 1; r <= rings; r++) {
    const rho = r / rings;
    for (let k = 0; k < perRing; k++) {
      const t = (2 * Math.PI * k) / perRing, x = rho * Math.cos(t), y = rho * Math.sin(t);
      const gx = (W(x + h, y) - W(x - h, y)) / (2 * h), gy = (W(x, y + h) - W(x, y - h)) / (2 * h);
      pts.push([-gx / 0.61, -gy / 0.61]);
    }
  }
  return pts;
}

interface ModeInfo { n: number; m: number; seidel: string; cause: string }
export const MODES: ModeInfo[] = [
  { n: 1, m: -1, seidel: 'distortion / image shift', cause: 'a wedge or tilted element, or simply where the point is in the field' },
  { n: 1, m: 1, seidel: 'distortion / image shift', cause: 'a wedge or tilted element, or simply where the point is in the field' },
  { n: 2, m: -2, seidel: 'astigmatism (oblique)', cause: 'a toric or stressed surface, a tilted plate or lens' },
  { n: 2, m: 0, seidel: 'defocus (and field curvature)', cause: 'the sensor is not at the focus; a curved image surface off axis' },
  { n: 2, m: 2, seidel: 'astigmatism W₂₂₂', cause: 'off-axis field points; cylindrical error; the human eye' },
  { n: 3, m: -3, seidel: 'none (higher order)', cause: 'three-point mounting stress, gravity sag of mirrors' },
  { n: 3, m: -1, seidel: 'coma W₁₃₁', cause: 'off-axis field points; a decentered or tilted element' },
  { n: 3, m: 1, seidel: 'coma W₁₃₁', cause: 'off-axis field points; a decentered or tilted element' },
  { n: 3, m: 3, seidel: 'none (higher order)', cause: 'three-point mounting stress, gravity sag of mirrors' },
  { n: 4, m: -4, seidel: 'none (higher order)', cause: 'four-point mounts, polishing marks' },
  { n: 4, m: -2, seidel: 'secondary astigmatism (fifth order)', cause: 'large fields, residual of astigmatism correction' },
  { n: 4, m: 0, seidel: 'spherical aberration W₀₄₀', cause: 'spherical surfaces; wrong coverslip thickness; refractive-index mismatch in tissue' },
  { n: 4, m: 2, seidel: 'secondary astigmatism (fifth order)', cause: 'large fields, residual of astigmatism correction' },
  { n: 4, m: 4, seidel: 'none (higher order)', cause: 'four-point mounts, polishing marks' },
];

function Spot({ n, m, waves }: { n: number; m: number; waves: number }) {
  const pts = useMemo(() => modeSpot(n, m, waves), [n, m, waves]);
  const S = 3.3; // half-width in Airy radii, same as the PSF crop
  const X = (v: number) => 50 + (v / S) * 50;
  return (
    <svg viewBox="0 0 100 100" className="zg-spot" role="img" aria-label={`ray spot diagram of ${zernikeName(n, m)}`}>
      <rect width={100} height={100} className="zg-spot-bg" />
      <circle cx={50} cy={50} r={50 / S} className="zg-airy" />
      {pts.map(([x, y], i) => Math.abs(x) < S && Math.abs(y) < S && <circle key={i} cx={X(x)} cy={X(-y)} r={0.9} className="zg-dot" />)}
    </svg>
  );
}

export function ZernikeGallery() {
  const [waves, setWaves] = useState(0.15);
  const [view, setView] = useState<'all' | 'wave' | 'spot' | 'psf'>('all');
  const psfs = useMemo(() => MODES.map((md) => modePSF(md.n, md.m, waves)), [waves]);
  const rows = [1, 2, 3, 4];
  return (
    <div className="demo zg">
      <div className="cols cols-2">
        <Slider label="Amount of each aberration (RMS)" value={waves} min={0} max={0.4} step={0.01} unit="waves" onChange={setWaves} />
        <div className="row tight"><Segmented small value={view} onChange={setView} options={[{ value: 'all', label: 'All three' }, { value: 'wave', label: 'Wavefront' }, { value: 'spot', label: 'Rays' }, { value: 'psf', label: 'PSF' }]} /></div>
      </div>
      {rows.map((n) => (
        <div key={n} className="zg-row">
          <div className="zg-row-label">n = {n}</div>
          <div className="zg-cards">
            {MODES.map((md, k) => md.n !== n ? null : (
              <div key={k} className="zg-card" data-mode={`${md.n},${md.m}`}>
                <div className="zg-name">{zernikeName(md.n, md.m)} <span className="muted">Z<sub>{md.n}</sub><sup>{md.m}</sup></span></div>
                <div className="zg-tiles">
                  {(view === 'all' || view === 'wave') && <div className="zg-tile" style={{ width: view === 'all' ? 70 : 120 }}><MiniMap f={(r, t) => zernike(md.n, md.m, r, t, 'normalized')} n={48} size={view === 'all' ? 70 : 120} deps={[md.n, md.m]} /></div>}
                  {(view === 'all' || view === 'spot') && <div className="zg-tile" style={{ width: view === 'all' ? 70 : 120 }}><Spot n={md.n} m={md.m} waves={waves} /></div>}
                  {(view === 'all' || view === 'psf') && <div className="zg-tile" style={{ width: view === 'all' ? 70 : 120 }}><Heatmap data={psfs[k].psf.map(Math.sqrt)} nx={psfs[k].w} ny={psfs[k].w} cmap="inferno" vmin={0} vmax={1} colorbar={false} axes={false} maxWidth={view === 'all' ? 70 : 120} smooth /></div>}
                </div>
                <div className="zg-meta small"><b>Strehl {psfs[k].strehl.toFixed(2)}</b> · Seidel: {md.seidel}</div>
                <div className="zg-cause small muted">{md.cause}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="note">Each tile is the same scale: ±3.3 Airy radii (the circle in the ray view is the Airy radius). Wavefront: red ahead, blue behind. Rays: where rays from a 9 × 24 grid of pupil points land (geometric optics, ε = −∇W/NA′). PSF: the diffraction image of a point (square-root brightness so the wings show), normalized to a perfect lens. At small amounts the rays all fall inside the Airy disk and the PSF barely changes: the lens is diffraction-limited (Strehl ≥ 0.8 below about 0.07 waves RMS, for any mode). Tilt never blurs: it only moves the image. <Kind k="numerical" /></p>
    </div>
  );
}
