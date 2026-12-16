/**
 * Deconvolution: the microscope multiplies the object's spectrum by the OTF and adds noise; undoing that
 * means dividing by the OTF, which also amplifies noise where the OTF is small. Compare the naive inverse,
 * the Wiener filter and Richardson–Lucy on the same noisy image.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { DN, acquire, deconScene, gaussianOTF, restorationError, richardsonLucy, wiener } from './restore';

type Method = 'inverse' | 'wiener' | 'rl';
const TRUTH = deconScene();

export function DeconvolutionLab() {
  const [blur, setBlur] = useState(2.2);
  const [photons, setPhotons] = useState(200);
  const [method, setMethod] = useState<Method>('rl');
  const [K, setK] = useState(0.02);
  const [iters, setIters] = useState(25);
  const otf = useMemo(() => gaussianOTF(blur), [blur]);
  const img = useMemo(() => acquire(TRUTH, otf, photons), [otf, photons]);
  const est = useMemo(() => (method === 'inverse' ? wiener(img, otf, 0) : method === 'wiener' ? wiener(img, otf, K) : richardsonLucy(img, otf, iters)), [img, otf, method, K, iters]);
  const errRaw = restorationError(img, TRUTH), errEst = restorationError(est, TRUTH);
  const range = (a: Float64Array) => { const s = Array.from(a).sort((x, y) => x - y); return [s[Math.floor(0.005 * s.length)], s[Math.floor(0.999 * s.length)]] as const; };
  const [r0, r1] = range(img), [e0, e1] = range(est);
  // radial frequency response: OTF and the restoration filter for the Wiener/inverse cases
  const fs = useMemo(() => Array.from({ length: 65 }, (_, i) => i / 128), []);
  const H = (f: number) => Math.exp(-2 * Math.PI * Math.PI * blur * blur * f * f);
  const noiseLevel = 1 / Math.sqrt(photons); // relative noise in the spectrum (schematic)
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={method} onChange={setMethod} options={[{ value: 'inverse', label: 'Naive inverse' }, { value: 'wiener', label: 'Wiener' }, { value: 'rl', label: 'Richardson–Lucy' }]} />
      </div>
      <div className="cols cols-3">
        <Slider label="Blur (PSF σ)" value={blur} min={1} max={4} step={0.1} unit="px" onChange={setBlur} />
        <Slider label="Photons at the brightest point" value={photons} min={10} max={10000} log onChange={(v) => setPhotons(Math.round(v))} />
        {method === 'wiener' && <Slider label="Regularization K" value={K} min={0.0005} max={0.5} log onChange={setK} />}
        {method === 'rl' && <Slider label="Iterations" value={iters} min={1} max={80} step={1} onChange={(v) => setIters(Math.round(v))} />}
      </div>
      <div className="lf-row">
        <div className="lf-tile"><Heatmap data={TRUTH} nx={DN} ny={DN} cmap="gray" vmin={0} vmax={1} colorbar={false} axes={false} origin="upper" maxWidth={220} /><span>The sample (truth)</span></div>
        <div className="lf-tile"><Heatmap data={img} nx={DN} ny={DN} cmap="gray" vmin={r0} vmax={r1} colorbar={false} axes={false} origin="upper" maxWidth={220} /><span>Recorded: blurred + noise · error {(100 * errRaw).toFixed(0)}%</span></div>
        <div className="lf-tile"><Heatmap data={est} nx={DN} ny={DN} cmap="gray" vmin={Math.max(e0, method === 'rl' ? 0 : e0)} vmax={e1} colorbar={false} axes={false} origin="upper" maxWidth={220} /><span>Deconvolved · error <b className={errEst < errRaw ? 'good-text' : 'warn'}>{(100 * errEst).toFixed(0)}%</b></span></div>
      </div>
      <div className="micro-2col">
        <LinePlot height={190} logY xLabel="spatial frequency (cycles/pixel)" yLabel="gain" series={[
          { x: fs, y: fs.map(H), label: 'OTF: what the microscope passes', color: '#2f6fdb', width: 2 },
          { x: fs, y: fs.map(() => noiseLevel), label: 'noise floor (relative)', color: 'var(--muted)', dash: '3 3' },
          ...(method !== 'rl' ? [{ x: fs, y: fs.map((f) => { const h = H(f), k = method === 'inverse' ? 1e-9 : K; return Math.max(1e-3, h / (h * h + k)); }), label: method === 'inverse' ? 'inverse filter 1/OTF' : 'Wiener filter', color: '#d9532c', width: 2 }] : []),
        ]} yRange={[1e-3, 1e3]} legend="bl" />
        <div className="grin-why">
          {method === 'inverse' && <p><b>Naive inverse.</b> Divide the spectrum by the OTF. Where the OTF is tiny (fine detail), the noise there is divided by a tiny number too: the noise explodes and buries the image. Deconvolution can never recover frequencies the OTF removed entirely.</p>}
          {method === 'wiener' && <p><b>Wiener filter.</b> Boost frequencies only where signal beats noise: H*/(|H|² + K). Small K restores more detail and more noise; large K is safe but blurry. The best K is the noise-to-signal power ratio. Fast (one division in Fourier space), but it can produce negative values and ringing.</p>}
          {method === 'rl' && <p><b>Richardson–Lucy.</b> Start from a flat guess; blur it with the PSF, compare with the data, and multiply the guess by the back-projected ratio. It is the maximum-likelihood answer for photon (Poisson) noise and never goes negative. Few iterations: still blurry. Too many: noise grows into speckles. Stop early or regularize.</p>}
          <p>Deconvolution works only if the PSF is known (measured with beads, or computed). Widefield 3D stacks gain the most: out-of-focus light is reassigned to where it came from.</p>
        </div>
      </div>
      <p className="note">Error: RMS difference from the truth after best scaling. Gaussian PSF, Poisson + read noise, periodic boundaries. <Kind k="numerical" /></p>
    </div>
  );
}
