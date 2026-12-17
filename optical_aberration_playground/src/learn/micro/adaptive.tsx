/**
 * Adaptive optics: the sample distorts the wavefront more the deeper you image; a deformable mirror adds
 * the opposite shape. Measure the distortion with a Shack–Hartmann sensor, cancel it by hand with the
 * mirror's Zernike modes, or let a sensorless algorithm find it from images alone.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { AO_MODES, AO_N, aoPSF, sampleAberration, sensorlessPass, shackHartmann } from './restore';

const CROP = 16; // PSF crop half-width in samples

function crop(psf: Float64Array, half: number) {
  const n = 2 * half, out = new Float64Array(n * n), c = AO_N / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = psf[(c - half + y) * AO_N + (c - half + x)];
  return out;
}

/** Bead field convolved with the PSF (small, direct sum over a sparse set of beads). */
function beadImage(psf: Float64Array) {
  const n = 64, out = new Float64Array(n * n), c = AO_N / 2;
  const beads = [[14, 16], [40, 12], [24, 34], [50, 40], [12, 50], [34, 54], [29, 30]];
  for (const [bx, by] of beads) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = c + (x - bx), py = c + (y - by);
    if (px >= 0 && py >= 0 && px < AO_N && py < AO_N) out[y * n + x] += psf[py * AO_N + px];
  }
  return out;
}

export function AdaptiveOpticsLab() {
  const [depth, setDepth] = useState(150);
  const [dm, setDm] = useState([0, 0, 0, 0]);
  const [view, setView] = useState<'sensor' | 'wavefront'>('sensor');
  const [log, setLog] = useState<string | null>(null);
  const aberr = useMemo(() => sampleAberration(depth), [depth]);
  const residual = aberr.map((a, i) => a + dm[i]);
  const before = useMemo(() => aoPSF(aberr), [aberr]);
  const after = useMemo(() => aoPSF(residual), [residual.join(',')]);
  const perfect = useMemo(() => aoPSF([0, 0, 0, 0]), []);
  const sh = shackHartmann(residual);
  const rms = Math.hypot(...residual);
  const peakRef = perfect.psf[(AO_N / 2) * AO_N + AO_N / 2];
  const beadsAfter = useMemo(() => beadImage(after.psf), [after]);
  const beadsBefore = useMemo(() => beadImage(before.psf), [before]);
  const bMax = useMemo(() => Math.max(...beadImage(perfect.psf)), [perfect]);
  const auto = () => {
    let d = dm.slice(), meas = 0;
    for (let k = 0; k < 3; k++) { const r = sensorlessPass(aberr, d); d = r.dm; meas += r.measurements; }
    setDm(d.map((v) => Math.round(v * 1000) / 1000));
    setLog(`Sensorless correction: ${meas} test images, 3 passes over ${AO_MODES.length} modes.`);
  };
  const sensor = () => { setDm(aberr.map((a) => -a)); setLog('Wavefront sensor: the Shack–Hartmann spots give the slopes, the slopes give the Zernike coefficients, and the mirror applies the opposite shape. One measurement.'); };
  const S = 140, sc = 5; // sensor drawing size, spot displacement (px per wave of slope across the pupil radius)
  return (
    <div className="demo micro">
      <Slider label="Imaging depth in tissue" value={depth} min={0} max={400} step={5} unit="µm" onChange={(v) => { setDepth(v); setLog(null); }} />
      <div className="row tight">
        <button className="btn" onClick={sensor}>Correct with a wavefront sensor</button>
        <button className="btn" onClick={auto}>Correct sensorless (from images)</button>
        <button className="btn" onClick={() => { setDm([0, 0, 0, 0]); setLog(null); }}>Flatten mirror</button>
      </div>
      {log && <p className="note">{log}</p>}
      <div className="cols cols-2">
        {AO_MODES.map((m, i) => (
          <Slider key={m.name} label={`Mirror: ${m.name} Z(${m.n},${m.m}) — sample adds ${aberr[i].toFixed(2)}`} value={dm[i]} min={-1} max={1} step={0.005} unit="λ" onChange={(v) => { const d = dm.slice(); d[i] = v; setDm(d); setLog(null); }} />
        ))}
      </div>
      <div className="lf-row">
        <div className="lf-tile">
          <Segmented small value={view} onChange={setView} options={[{ value: 'sensor', label: 'Shack–Hartmann' }, { value: 'wavefront', label: 'Wavefront' }]} />
          {view === 'wavefront'
            ? <Heatmap data={after.W} nx={AO_N} ny={AO_N} cmap="coolwarm" vmin={-Math.max(0.3, 2.5 * rms)} vmax={Math.max(0.3, 2.5 * rms)} colorbar={false} axes={false} origin="upper" maxWidth={200} />
            : <figure className="fig sh-fig">
                <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Shack–Hartmann sensor spots: displaced spots mean a tilted wavefront locally">
                  <rect x={0} y={0} width={S} height={S} className="img-bg" />
                  <circle cx={S / 2} cy={S / 2} r={S / 2 - 2} className="sh-pupil" />
                  {sh.map((s, k) => { const cx = S / 2 + (s.x * (S / 2 - 6)), cy = S / 2 - (s.y * (S / 2 - 6)); return <g key={k}>
                    <rect x={cx - 7} y={cy - 7} width={14} height={14} className="sh-cell" />
                    <circle cx={cx + Math.max(-7, Math.min(7, sc * s.sx))} cy={cy - Math.max(-7, Math.min(7, sc * s.sy))} r={1.8} className="sh-spot" />
                  </g>; })}
                </svg>
              </figure>}
          <span>{view === 'sensor' ? 'Each lenslet focuses a spot; a spot shifts in proportion to the local wavefront tilt.' : 'Residual wavefront in the pupil (sample + mirror).'}</span>
        </div>
        <div className="lf-tile">
          <Heatmap data={crop(after.psf, CROP)} nx={2 * CROP} ny={2 * CROP} cmap="inferno" vmin={0} vmax={peakRef} colorbar={false} axes={false} origin="upper" maxWidth={200} />
          <span>Focal spot (PSF), same scale as a perfect one. Strehl <b>{after.strehl.toFixed(2)}</b> (uncorrected {before.strehl.toFixed(2)})</span>
        </div>
        <div className="lf-tile">
          <Heatmap data={beadsAfter} nx={64} ny={64} cmap="gray" vmin={0} vmax={bMax} colorbar={false} axes={false} origin="upper" maxWidth={200} />
          <span>Beads, corrected. Uncorrected brightness: {(100 * Math.max(...beadsBefore) / bMax).toFixed(0)}% of ideal; now {(100 * Math.max(...beadsAfter) / bMax).toFixed(0)}%.</span>
        </div>
      </div>
      <p className="note">Residual RMS wavefront error {rms.toFixed(3)} λ (Maréchal: diffraction-limited below ≈ 0.07 λ, Strehl ≈ 0.8). In two-photon imaging the signal scales roughly as Strehl², so correction pays twice. Aberration amounts are illustrative: spherical from refractive-index mismatch grows with depth; astigmatism, coma and trefoil from tissue structure. <Kind k="numerical" /> <Kind k="illustrative" /></p>
    </div>
  );
}
