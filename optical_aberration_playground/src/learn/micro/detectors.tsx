/**
 * the microscopy chapter, part 7: detectors. The same dim fluorescent scene recorded by a PMT, an sCMOS, an EMCCD, a
 * SPAD array and a miniscope CMOS, with noise simulated from each device's quantum efficiency, read
 * noise, gain noise and dark signal; SNR curves; and a sketch of how each one turns a photon into a number.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { DETECTORS, type Detector, emGain, gauss, poisson, rng, snr } from './physics';

const NPX = 40;
/** A small "cell" scene: a soma, two dendrites and puncta, values 0..1. */
const SCENE = (() => {
  const a = new Float64Array(NPX * NPX);
  for (let y = 0; y < NPX; y++) for (let x = 0; x < NPX; x++) {
    let v = 0.04;
    const r = Math.hypot(x - 15, y - 18);
    if (r < 6.5) v = r > 4.6 ? 1 : 0.45; // soma: bright rim, dimmer core
    const d1 = Math.abs((y - 18) - 0.55 * (x - 15)); if (x > 20 && x < 38 && d1 < 1.2) v = Math.max(v, 0.6);
    const d2 = Math.abs((x - 15) + 0.3 * (y - 18)); if (y > 24 && y < 39 && d2 < 1) v = Math.max(v, 0.5);
    a[y * NPX + x] = v;
  }
  for (const [px, py] of [[30, 8], [33, 12], [8, 34], [5, 8]]) a[py * NPX + px] = 1;
  return a;
})();

function record(d: Detector, photons: number, seed: number) {
  const r = rng(seed), out = new Float64Array(NPX * NPX);
  for (let i = 0; i < out.length; i++) {
    const e = poisson(r, d.qe * photons * SCENE[i] + d.dark);
    let s: number;
    if (d.id === 'emccd') s = emGain(r, e, 300) / 300;
    else if (d.excess > 1) s = e + Math.sqrt((d.excess ** 2 - 1) * e) * gauss(r);
    else s = e;
    out[i] = s + d.readNoise * gauss(r);
  }
  return out;
}

function HowItWorks({ id }: { id: string }) {
  if (id === 'pmt') return (
    <svg viewBox="0 0 340 120" role="img" aria-label="Photomultiplier tube: one photoelectron multiplied by a chain of dynodes">
      <rect x={30} y={20} width={280} height={80} rx={30} className="det-body" />
      <line x1={40} y1={30} x2={40} y2={90} className="cathode" /><text x={44} y={112} className="tiny">photocathode</text>
      <path d="M2,60 q4,-6 8,0 q4,6 8,0 q4,-6 8,0" className="photon-w" /><text x={2} y={48} className="tiny">photon</text>
      {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={70 + k * 36} y={k % 2 ? 72 : 38} width={22} height={6} className="dynode" />)}
      {[0, 1, 2, 3, 4, 5].map((k) => Array.from({ length: Math.min(9, 3 ** Math.min(k, 2)) }, (_, j) => <circle key={`${k}-${j}`} cx={66 + k * 36 + j * 3} cy={(k % 2 ? 66 : 50) + (j % 3) * 2} r={1.3} className="electron" />))}
      <text x={170} y={16} textAnchor="middle" className="tiny">each dynode: ×3–5 electrons → ×10⁶ in total</text>
      <rect x={290} y={50} width={6} height={20} className="dynode" /><text x={250} y={112} className="tiny">anode → pulse</text>
    </svg>
  );
  if (id === 'spad') return (
    <svg viewBox="0 0 340 120" role="img" aria-label="Single-photon avalanche diode array: each photon triggers a digital avalanche">
      {Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => <g key={`${i}${j}`}><rect x={20 + i * 30} y={14 + j * 24} width={26} height={20} className="pix-frame" /><circle cx={33 + i * 30} cy={24 + j * 24} r={6} className="spad-diode" /></g>))}
      <text x={20} y={114} className="tiny">active area (circles) &lt; pixel: fill factor</text>
      <path d="M150,30 l20,0 l0,-14 l6,0 l0,14 l40,0" className="pulse-trace" />
      <text x={150} y={50} className="tiny">photon → avalanche → digital "1"</text>
      <path d="M150,80 l14,0 l0,-14 l4,0 l0,14 l26,0 l0,-14 l4,0 l0,14 l30,0" className="pulse-trace" />
      <text x={150} y={98} className="tiny">counter + timer (~50 ps): photon arrival times</text>
      <text x={150} y={112} className="tiny">dead time ~10–100 ns after each count</text>
    </svg>
  );
  if (id === 'emccd') return (
    <svg viewBox="0 0 340 120" role="img" aria-label="EMCCD: charge passes through a gain register before readout">
      {Array.from({ length: 3 }, (_, i) => Array.from({ length: 3 }, (_, j) => <rect key={`${i}${j}`} x={14 + i * 22} y={14 + j * 22} width={20} height={20} className="pix-frame" />))}
      <text x={14} y={92} className="tiny">image area</text>
      {Array.from({ length: 12 }, (_, k) => <rect key={k} x={90 + k * 18} y={48} width={16} height={18} className="gain-cell" opacity={0.25 + k * 0.06} />)}
      {Array.from({ length: 12 }, (_, k) => <circle key={`e${k}`} cx={98 + k * 18} cy={57} r={1 + k * 0.45} className="electron" />)}
      <text x={190} y={40} textAnchor="middle" className="tiny">gain register: hundreds of stages, ~1% gain each → ×300</text>
      <text x={190} y={86} textAnchor="middle" className="tiny">then a noisy amplifier, now negligible after the gain</text>
    </svg>
  );
  return (
    <svg viewBox="0 0 340 120" role="img" aria-label="CMOS camera pixel: photodiode, charge well and its own amplifier">
      {Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => <rect key={`${i}${j}`} x={14 + i * 24} y={10 + j * 24} width={22} height={22} className="pix-frame" />))}
      <text x={14} y={114} className="tiny">millions of pixels</text>
      <path d="M150,20 L150,80 Q150,92 162,92 L198,92 Q210,92 210,80 L210,20" className="well" />
      {Array.from({ length: 14 }, (_, k) => <circle key={k} cx={158 + (k % 6) * 9} cy={86 - Math.floor(k / 6) * 9} r={2.4} className="electron" />)}
      <text x={180} y={14} textAnchor="middle" className="tiny">photoelectrons fill a well</text>
      <path d="M216,60 l20,-10 l0,20 z" className="amp" /><text x={244} y={58} className="tiny">per-pixel amplifier</text>
      <text x={244} y={72} className="tiny">+ read noise (±{id === 'cmos' ? '3' : '1.5'} e⁻)</text>
      <text x={244} y={86} className="tiny">→ ADC → number</text>
    </svg>
  );
}

export function DetectorLab() {
  const [photons, setPhotons] = useState(10);
  const [sel, setSel] = useState('scmos');
  const imgs = useMemo(() => DETECTORS.map((d, k) => record(d, photons, 100 + k)), [photons]);
  const ns = useMemo(() => Array.from({ length: 80 }, (_, i) => Math.pow(10, -1 + (i / 79) * 4)), []);
  const d = DETECTORS.find((x) => x.id === sel)!;
  return (
    <div className="demo micro">
      <Slider label="Photons reaching the brightest pixel" value={photons} min={0.3} max={3000} log onChange={setPhotons} />
      <div className="det-tiles">
        {DETECTORS.map((det, k) => {
          const peak = det.qe * photons + 3 * Math.sqrt(det.qe * photons + det.readNoise ** 2 + 1);
          return (
            <button key={det.id} className={`det-tile ${sel === det.id ? 'on' : ''}`} onClick={() => setSel(det.id)}>
              <Heatmap data={imgs[k]} nx={NPX} ny={NPX} cmap="gray" vmin={0} vmax={peak} colorbar={false} axes={false} origin="upper" maxWidth={150} />
              <span><b>{det.name}</b><br />SNR {snr(det, photons).toFixed(1)}</span>
            </button>
          );
        })}
      </div>
      <p className="note">Same scene, same photons, five detectors. Noise sources: photon shot noise √N (unavoidable), read noise (per readout), gain noise (PMT, EMCCD) and dark signal. Click a tile. <Kind k="numerical" /> Detector values are typical, not of a specific product. <Kind k="illustrative" /></p>
      <div className="micro-2col">
        <LinePlot height={210} logX logY xLabel="photons per pixel" yLabel="SNR" series={[
          ...DETECTORS.map((x) => ({ x: ns, y: ns.map((n) => Math.max(1e-3, snr(x, n))), label: x.name, width: x.id === sel ? 2.6 : 1.2 })),
          { x: ns, y: ns.map((n) => Math.sqrt(n)), label: 'perfect detector √N', dash: '3 3', color: 'var(--muted)' },
        ]} vlines={[{ x: photons, color: '#d9532c' }]} yRange={[0.01, 200]} legend="tl" />
        <div>
          <figure className="fig"><HowItWorks id={d.id} /><figcaption><b>{d.name}.</b> {d.note} QE {Math.round(100 * d.qe)}% · read noise {d.readNoise} e⁻ · excess noise F = {d.excess.toFixed(2)}.</figcaption></figure>
        </div>
      </div>
      <div className="eq-box small">SNR = QE·N / √( F²·(QE·N + dark) + σ_read² ). In the dark, read noise dominates (EMCCD, SPAD and PMT win); in bright light, QE dominates (sCMOS wins).</div>
    </div>
  );
}

export function DetectorTable() {
  return (
    <table className="calc-table modality-table">
      <thead><tr><th>Detector</th><th>Pixels</th><th>QE</th><th>Read noise</th><th>Best for</th></tr></thead>
      <tbody>
        <tr><td>PMT (GaAsP)</td><td>1 (scanned)</td><td>~40%</td><td>~0 (gain ×10⁶)</td><td>confocal, two-photon: fast point detection</td></tr>
        <tr><td>Hybrid detector (HyD)</td><td>1</td><td>~45%</td><td>~0, low excess noise</td><td>photon counting, FLIM in scanning systems</td></tr>
        <tr><td>sCMOS</td><td>4–10 M</td><td>~70–95%</td><td>~1–2 e⁻</td><td>widefield, light sheet, SMLM: fast and large</td></tr>
        <tr><td>EMCCD</td><td>~0.25–1 M</td><td>~95%</td><td>&lt;1 e⁻ effective, F ≈ √2</td><td>extremely low light</td></tr>
        <tr><td>SPAD array</td><td>~10³–10⁶</td><td>~10–50% (fill factor)</td><td>0 (digital)</td><td>single photons with ps timing: FLIM, correlation, quantum imaging</td></tr>
        <tr><td>Consumer CMOS</td><td>~0.3–5 M</td><td>~50–70%</td><td>~2–5 e⁻</td><td>miniscopes: small, light, low power</td></tr>
      </tbody>
    </table>
  );
}

export function DetectorKindSwitch({ value, onChange }: { value: 'point' | 'camera'; onChange: (v: 'point' | 'camera') => void }) {
  return <Segmented small value={value} onChange={onChange} options={[{ value: 'point', label: 'Point detector' }, { value: 'camera', label: 'Camera' }]} />;
}
