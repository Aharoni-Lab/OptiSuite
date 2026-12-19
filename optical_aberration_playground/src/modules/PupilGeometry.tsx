/**
 * Pupil geometry: shapes, illumination, custom masks; their PSF/MTF and the loss of Zernike orthogonality.
 */
import { T } from '../learn/kit';
import { useRef, useState } from 'react';
import { useBundle } from '../state/useBundle';
import { useWorker } from '../worker/client';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { Panel, Explain, Kind, Stat, Select } from '../ui/controls';
import { PupilControls, useUpd } from './Sidebar';
import { encodeMask } from '../engine/pupil';
import { modesUpTo, zernikeName } from '../engine/zernike';
import { fmt } from '../viz/format';

export default function PupilGeometry() {
  const [cfg, update] = useUpd();
  const { data: b, busy } = useBundle();
  const [nMax, setNMax] = useState(4);
  const fileRef = useRef<HTMLInputElement>(null);
  const ana = useWorker<any>('pupil-ana', 'pupilAnalysis', { cfg, nMax, n: 80 }, JSON.stringify(cfg.pupil) + cfg.apodization + nMax + cfg.system.apertureValue, true, 80);
  const K = ana.data?.K ?? 0;
  let offMax = 0;
  if (ana.data) for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) if (i !== j) offMax = Math.max(offMax, Math.abs(ana.data.G[i * K + j]));
  const Gflip = ana.data ? (() => { const o = new Float64Array(K * K); for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) o[(K - 1 - i) * K + j] = ana.data.G[i * K + j]; return o; })() : null;
  const modes = modesUpTo(nMax);

  const upload = async (f: File) => {
    const img = new Image();
    img.src = URL.createObjectURL(f);
    await img.decode();
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, S, S);
    const d = ctx.getImageData(0, 0, S, S).data;
    const bytes = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) bytes[i] = Math.round(0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]);
    update((cc) => { cc.pupil.shape = 'custom'; cc.pupil.customMask = { size: S, data: encodeMask(bytes) }; });
  };

  return (
    <div className="module">
      <h2 className="module-title">Pupil geometry</h2>
      <p className="lead">The <T id="pupil">pupil</T> amplitude A(x, y) shapes <T id="diffraction">diffraction</T> directly: the <T id="psf">PSF</T> is |<T id="fourier-transform">F</T>{'{A·e^{i2πW/λ}}'}|² and the <T id="mtf">MTF</T> is the normalized <T id="autocorrelation">autocorrelation</T> of the pupil. Standard <T id="zernike">Zernikes</T> are <T id="orthogonality">orthogonal</T> only over a uniformly weighted full circle; on other pupils their <T id="orthogonality">Gram matrix</T> is no longer the identity.</p>
      <div className="cols cols-12">
        <Panel title="Pupil">
          <PupilControls />
          <div className="row tight">
            <button className="btn" onClick={() => fileRef.current?.click()}>Upload grayscale mask…</button>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
          </div>
          <p className="note">The image is resampled to 128 × 128 and mapped onto the square [−1, 1]² (white = transmitting). It stays in this browser and in exported JSON files.</p>
          {b && (
            <div className="stats">
              <Stat label="Transmitted area / full circle" value={fmt(areaFraction(b.amp, b.pupilN))} />
              <Stat label="Strehl (relative to the same pupil)" value={fmt(b.metrics.strehl)} />
              <Stat label="EE80 radius" value={fmt(b.metrics.ee80)} unit="µm" />
            </div>
          )}
        </Panel>
        <div className="cols cols-2">
          <Panel title="Pupil amplitude" busy={busy}>
            {b && <Heatmap data={b.amp} nx={b.pupilN} ny={b.pupilN} cmap="gray" vmin={0} extent={[-1, 1, -1, 1]} cLabel="A" maxWidth={300} overlay={{ circles: [{ x: 0, y: 0, r: 1, color: '#e0663a', dash: true }] }} />}
          </Panel>
          <Panel title="PSF (log scale)">
            {b && <Heatmap data={b.psf.data.map((v) => v / b.psf.peakIdeal)} nx={b.psf.n} ny={b.psf.n} cmap="inferno" log logDecades={5} extent={[-b.psf.n * b.psf.dx / 2, b.psf.n * b.psf.dx / 2, -b.psf.n * b.psf.dx / 2, b.psf.n * b.psf.dx / 2]} xLabel="x (µm)" yLabel="y (µm)" cLabel="I/I_peak (log)" maxWidth={300} />}
          </Panel>
          <Panel title="2D MTF">
            {b && <Heatmap data={b.mtf.map} nx={b.mtf.n} ny={b.mtf.n} cmap="viridis" vmin={0} vmax={1} extent={[-(b.mtf.n - 1) / 2 * b.mtf.df * 1000, (b.mtf.n - 1) / 2 * b.mtf.df * 1000, -(b.mtf.n - 1) / 2 * b.mtf.df * 1000, (b.mtf.n - 1) / 2 * b.mtf.df * 1000]} xLabel="f_x (c/mm)" yLabel="f_y (c/mm)" cLabel="MTF" maxWidth={300} />}
          </Panel>
          <Panel title="MTF cuts vs the full circular pupil">
            {b && <LinePlot height={220} xLabel="cycles/mm" yLabel="MTF" yRange={[0, 1.02]} series={[{ x: b.mtf.f.map((v) => v * 1000), y: b.mtf.dlAnalytic, label: 'full circle (analytic)', color: 'var(--muted)', dash: '4 3' }, { x: b.mtf.f.map((v) => v * 1000), y: b.mtf.ideal, label: 'this pupil, no aberration' }, { x: b.mtf.f.map((v) => v * 1000), y: b.mtf.T, label: 'this pupil + aberrations (T)' }]} />}
          </Panel>
        </div>
      </div>
      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="Gram matrix of standard Zernikes over this pupil" info="G_pq = Σ w Z_p Z_q / Σ w over the pupil samples, weight w = A². Identity ⇔ orthonormal." busy={ana.busy}
          actions={<Select value={nMax} onChange={setNMax} options={[2, 3, 4, 5, 6].map((v) => ({ value: v, label: `n ≤ ${v}` }))} />}>
          {Gflip && <Heatmap data={Gflip} nx={K} ny={K} cmap="coolwarm" vmin={-1.2} vmax={1.2} axes={false} title={`largest off-diagonal |G| = ${fmt(offMax)}`} maxWidth={330} />}
          <p className="note">On the full uniform circle every off-diagonal element is 0 (up to sampling error). An obscuration, a rectangle, vignetting or Gaussian illumination couples the polynomials: e.g. on an annulus piston, defocus and spherical aberration overlap, so fitting fewer terms changes the coefficients of the others. <Kind k="numerical" /></p>
        </Panel>
        <Panel title="Orthonormalized basis for this pupil (Gram–Schmidt)" info="Weighted Gram–Schmidt of the standard Zernikes in OSA order over the pupil samples. On an annulus this gives the annular Zernike polynomials (up to sign and normalization).">
          <div className="thumb-grid">
            {ana.data?.modes.map((m: Float64Array, i: number) => (
              <div key={i}>
                <Heatmap data={m} nx={80} ny={80} cmap="coolwarm" symmetric axes={false} colorbar={false} maxWidth={90} />
                <div className="cap">{modes[i] ? `Q${i} ← Z${modes[i].n}^${modes[i].m}` : `Q${i}`}{ana.data.dependent[i] ? ' (dependent)' : ''}</div>
              </div>
            ))}
          </div>
          <Explain title="How it is computed">
            <p>Each standard Zernike sampled over the pupil is made orthogonal to all earlier ones (weighted inner product ⟨f, g⟩ = Σ A² f g / Σ A²) and normalized to unit RMS. Fitting a wavefront with these Q-polynomials gives coefficients that do not change when more terms are added, just as standard Zernikes do on the full circle. Q-modes that vanish (e.g. sine terms on a 1-D slit) are marked dependent. Mode names refer to the standard Zernike each one was built from: {modes.slice(0, 6).map((m) => zernikeName(m.n, m.m)).join(', ')}, …</p>
          </Explain>
        </Panel>
      </div>
    </div>
  );
}

function areaFraction(a: Float64Array, n: number) {
  let s = 0, c = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -1 + (2 * (j + 0.5)) / n, y = -1 + (2 * (i + 0.5)) / n;
    if (a[i * n + j] > 0) s += 1;
    if (x * x + y * y <= 1) c += 1;
  }
  return s / c;
}
