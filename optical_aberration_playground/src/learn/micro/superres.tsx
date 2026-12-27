/**
 * the microscopy chapter, part 6: getting past the diffraction limit. STED (switch off the rim of the spot), single-
 * molecule localization (find the center of each blink), SIM (shift high frequencies into the passband)
 * and expansion (make the sample bigger).
 */
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { gauss, localizationPrecision, psfSigma, rng, stedResolution } from './physics';

const LAMBDA = 640, NA = 1.4;

function Sted() {
  const [z, setZ] = useState(20);
  const [sep, setSep] = useState(90);
  const d0 = LAMBDA / (2 * NA);
  const xs = useMemo(() => Array.from({ length: 401 }, (_, i) => -400 + 2 * i), []);
  const exc = (x: number) => Math.exp(-4 * Math.LN2 * (x / d0) ** 2);
  const a = 0.62 * d0;
  const donut = (x: number) => (x / a) ** 2 * Math.exp(1 - (x / a) ** 2);
  const eff = (x: number) => exc(x) * Math.exp(-Math.LN2 * z * donut(x));
  const fwhm = (f: (x: number) => number) => { const m = f(0); let x = 0; while (x < 400 && f(x) > m / 2) x += 0.5; return 2 * x; };
  const dEff = fwhm(eff), dTheory = stedResolution(LAMBDA, NA, z);
  const norm = (f: (x: number) => number) => { const m = Math.max(...xs.map(f)); return xs.map((x) => f(x) / m); };
  const two = (f: (x: number) => number) => { const g = (x: number) => f(x - sep / 2) + f(x + sep / 2); const m = Math.max(...xs.map(g)); return xs.map((x) => g(x) / m); };
  return (
    <div>
      <div className="cols cols-2">
        <Slider label="Depletion power I / I_sat" value={z} min={0} max={100} step={1} onChange={setZ} />
        <Slider label="Two molecules, separation" value={sep} min={20} max={300} step={5} unit="nm" onChange={setSep} />
      </div>
      <div className="micro-2col">
        <LinePlot height={180} xLabel="position (nm)" yLabel="relative" title="One molecule" series={[
          { x: xs, y: norm(exc), label: 'excitation spot', color: '#2b7bd6', dash: '4 3' },
          { x: xs, y: xs.map((x) => (z > 0 ? donut(x) : 0)), label: 'STED donut (shape)', color: '#b0303a' },
          { x: xs, y: norm(eff), label: 'still fluorescent', color: '#22a35a', width: 2.4 },
        ]} yRange={[0, 1.1]} legend="tr" />
        <LinePlot height={180} xLabel="position (nm)" yLabel="image" title={`Two molecules ${sep} nm apart`} series={[
          { x: xs, y: two(exc), label: 'confocal', color: '#2b7bd6', dash: '4 3' },
          { x: xs, y: two(eff), label: 'STED', color: '#22a35a', width: 2.4 },
        ]} yRange={[0, 1.1]} legend="tr" />
      </div>
      <p className="note">A red donut-shaped beam forces molecules on the rim of the spot back to the ground state by stimulated emission before they can fluoresce. The stronger it is, the smaller the region left glowing: FWHM {dEff.toFixed(0)} nm here (formula λ/(2NA√(1+I/I_sat)) = {dTheory.toFixed(0)} nm), from {d0.toFixed(0)} nm. The spot is then scanned like a confocal. <Kind k="approx" /></p>
    </div>
  );
}

function Smlm() {
  const [photons, setPhotons] = useState(1000);
  const [nLoc, setNLoc] = useState(1500);
  const [gap, setGap] = useState(70);
  const blurId = `b${useId().replace(/:/g, '')}`;
  const sigma = psfSigma(LAMBDA, NA); // nm
  const prec = localizationPrecision(sigma, photons);
  const s = 0.3; // px per nm, 600 nm field → 180 px
  const lines = [[-gap / 2, -1], [gap / 2, 1]] as const;
  const locs = useMemo(() => {
    const r = rng(31), out: [number, number][] = [];
    for (let i = 0; i < nLoc; i++) {
      const [x0] = lines[i % 2], y = (r() - 0.5) * 520;
      out.push([x0 + y * 0.18 + prec * gauss(r), y + prec * gauss(r)]);
    }
    return out;
  }, [nLoc, prec, gap]);
  const frame = useMemo(() => { const r = rng(77), out: [number, number][] = []; for (let i = 0; i < 5; i++) { const [x0] = lines[i % 2], y = (r() - 0.5) * 520; out.push([x0 + y * 0.18, y]); } return out; }, [gap]);
  const P = (x: number, y: number) => [100 + x * s, 100 + y * s];
  const panel = (title: string, body: ReactNode) => (
    <svg viewBox="0 0 200 214" role="img" aria-label={title}>
      <rect x={0} y={0} width={200} height={200} className="img-bg" />
      {body}
      <text x={100} y={212} textAnchor="middle" className="tiny">{title}</text>
    </svg>
  );
  return (
    <div>
      <div className="cols cols-3">
        <Slider label="Photons per blink" value={photons} min={50} max={10000} log onChange={(v) => setPhotons(Math.round(v))} />
        <Slider label="Localizations collected" value={nLoc} min={20} max={5000} log onChange={(v) => setNLoc(Math.round(v))} />
        <Slider label="Gap between the two filaments" value={gap} min={20} max={250} step={5} unit="nm" onChange={setGap} />
      </div>
      <div className="smlm-panels">
        {panel('widefield: all on, blurred', <>
          <defs><filter id={blurId} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={sigma * s * 0.5} /></filter></defs>
          <g filter={`url(#${blurId})`}>{lines.map(([x0], i) => { const [xa, ya] = P(x0 - 260 * 0.18, -260), [xb, yb] = P(x0 + 260 * 0.18, 260); return <line key={i} x1={xa} y1={ya} x2={xb} y2={yb} className="filament" strokeWidth={2 * sigma * s} opacity={0.55} />; })}</g>
        </>)}
        {panel('one frame: a few blink', <>
          <g filter={`url(#${blurId})`}>{frame.map(([x, y], i) => { const [px, py] = P(x, y); return <circle key={i} cx={px} cy={py} r={sigma * s} className="blink" opacity={0.8} />; })}</g>
          {frame.map(([x, y], i) => { const [px, py] = P(x, y); return <g key={i} className="fit-cross"><line x1={px - 4} y1={py} x2={px + 4} y2={py} /><line x1={px} y1={py - 4} x2={px} y2={py + 4} /></g>; })}
        </>)}
        {panel(`${nLoc} localizations`, <>{locs.map(([x, y], i) => { const [px, py] = P(x, y); return <circle key={i} cx={px} cy={py} r={0.9} className="loc" />; })}</>)}
      </div>
      <p className="note">Photoswitchable dyes are kept dark except for a sparse few per frame, so their blurred spots do not overlap. Each spot's center can be found far more precisely than its size: σ/√N = {sigma.toFixed(0)}/√{photons} = <b>{prec.toFixed(1)} nm</b>. Thousands of frames of centers draw the structure (PALM, STORM, DNA-PAINT). The filaments {gap} nm apart are {gap > 2.5 * prec ? 'resolved' : 'not yet resolved'}, but only if enough localizations are collected. <Kind k="numerical" /> Background and pixelation ignored. <Kind k="approx" /></p>
    </div>
  );
}

function Sim() {
  const [kp, setKp] = useState(0.9);
  const [orient, setOrient] = useState(3);
  const R = 46, c = 100;
  const shifts: [number, number][] = [];
  for (let k = 0; k < orient; k++) { const a = (k * Math.PI) / orient + 0.3; shifts.push([Math.cos(a) * kp * R, Math.sin(a) * kp * R], [-Math.cos(a) * kp * R, -Math.sin(a) * kp * R]); }
  const fObj = 1.5, fIll = kp; // object frequency vs cutoff (units of the cutoff)
  const beat = Math.abs(fObj - fIll);
  return (
    <div>
      <div className="cols cols-2">
        <Slider label="Illumination stripe frequency (× cutoff)" value={kp} min={0.2} max={1} step={0.05} onChange={setKp} />
        <Slider label="Stripe orientations" value={orient} min={1} max={3} step={1} onChange={(v) => setOrient(Math.round(v))} />
      </div>
      <div className="micro-2col">
        <figure className="fig sq">
          <svg viewBox="0 0 200 200" role="img" aria-label="Spatial frequencies a microscope passes, extended by structured illumination">
            {shifts.map(([dx, dy], i) => <circle key={i} cx={c + dx} cy={c + dy} r={R} className="otf-shift" />)}
            <circle cx={c} cy={c} r={R} className="otf" />
            <circle cx={c} cy={c} r={R * (1 + kp)} className="otf-ext" />
            <text x={c} y={c + 3} textAnchor="middle" className="tiny">passband</text>
            <text x={c} y={c - R * (1 + kp) - 4} textAnchor="middle" className="tiny">reach ×{(1 + kp).toFixed(2)}</text>
          </svg>
          <figcaption>Frequency space. A microscope passes only frequencies inside the circle (cutoff 2NA/λ). Stripes of frequency k shift copies of the passband by ±k; {orient} orientation{orient > 1 ? 's' : ''} fill out a disk up to {(1 + kp).toFixed(2)}× the cutoff. <span className="fig-kind">Schematic.</span></figcaption>
        </figure>
        <figure className="fig sq">
          <svg viewBox="0 0 200 208" role="img" aria-label="Moiré: fine sample detail times illumination stripes gives a coarse visible pattern">
            {Array.from({ length: 60 }, (_, i) => <line key={`o${i}`} x1={i * (200 / (fObj * 40))} y1={0} x2={i * (200 / (fObj * 40))} y2={100} className="grating-o" />)}
            {Array.from({ length: 60 }, (_, i) => <line key={`i${i}`} x1={i * (200 / (fIll * 40))} y1={0} x2={i * (200 / (fIll * 40))} y2={100} className="grating-i" />)}
            <text x={100} y={112} textAnchor="middle" className="tiny">sample detail (black) × stripes (red)</text>
            {Array.from({ length: 200 }, (_, i) => <rect key={i} x={i} y={120} width={1.05} height={60} className="moire" opacity={0.5 + 0.5 * Math.cos((2 * Math.PI * beat * 40 * i) / 200)} />)}
            <text x={100} y={192} textAnchor="middle" className="tiny">what passes: a coarser moiré at</text><text x={100} y={203} textAnchor="middle" className="tiny">|{fObj} − {fIll.toFixed(2)}| = {beat.toFixed(2)} × cutoff</text>
          </svg>
          <figcaption>Detail finer than the cutoff ({fObj}×) is invisible on its own, but multiplied by known stripes it makes a coarse moiré that does pass. Images at several stripe phases and angles let the computer move it back to where it belongs. <span className="fig-kind">Schematic.</span></figcaption>
        </figure>
      </div>
      <p className="note">Linear SIM doubles the resolution at most (stripes themselves must pass the optics, k ≤ cutoff): about 120 nm, with ordinary dyes and camera speed. <Kind k="exact" /></p>
    </div>
  );
}

function Expansion() {
  const [f, setF] = useState(4);
  const sep = 60, blur = 250; // nm
  const s = 0.45; // px per nm before expansion... drawn so 1× fits
  const d = sep * f * s * 0.5;
  return (
    <div>
      <Slider label="Expansion factor" value={f} min={1} max={20} step={0.5} unit="×" onChange={setF} />
      <figure className="fig">
        <svg viewBox="0 0 340 130" role="img" aria-label="Two molecules pulled apart by expanding the gel, viewed with the same diffraction blur">
          <rect x={0} y={0} width={340} height={110} className="img-bg" />
          {[-1, 1].map((sg) => <circle key={sg} cx={170 + sg * Math.min(150, d)} cy={55} r={blur * s * 0.25} className="exp-blur" />)}
          {[-1, 1].map((sg) => <circle key={`d${sg}`} cx={170 + sg * Math.min(150, d)} cy={55} r={2.5} className="exp-dot" />)}
          <text x={170} y={124} textAnchor="middle" className="tiny">{sep} nm apart → {sep * f} nm after ×{f} expansion; blur stays {blur} nm</text>
        </svg>
        <figcaption>Expansion microscopy anchors the labels into a swellable gel, digests the tissue and adds water: everything moves apart ~4× (or ~10–20× with iterated protocols) while the microscope's blur stays the same. Effective resolution ≈ {blur} nm / {f} = <b>{(blur / f).toFixed(0)} nm</b> on an ordinary microscope. <span className="fig-kind">Schematic.</span></figcaption>
      </figure>
    </div>
  );
}

export function SuperResolution() {
  const [m, setM] = useState<'sted' | 'smlm' | 'sim' | 'exm'>('smlm');
  return (
    <div className="demo micro">
      <Segmented small value={m} onChange={setM} options={[{ value: 'smlm', label: 'PALM / STORM' }, { value: 'sted', label: 'STED' }, { value: 'sim', label: 'SIM' }, { value: 'exm', label: 'Expansion' }]} />
      {m === 'sted' && <Sted />}
      {m === 'smlm' && <Smlm />}
      {m === 'sim' && <Sim />}
      {m === 'exm' && <Expansion />}
    </div>
  );
}

export function SuperResTable() {
  const rows: [string, string, string, string][] = [
    ['Confocal / widefield', '~250 nm (λ/2NA)', 'fast', 'any dye'],
    ['SIM', '~120 nm', 'fast (9–15 raw frames per image)', 'ordinary dyes; sensitive to artifacts'],
    ['STED', '~30–80 nm', 'scanning', 'robust dyes, strong depletion laser'],
    ['PALM / STORM / DNA-PAINT', '~10–30 nm', 'slow (thousands of frames)', 'switchable dyes, fixed samples mostly'],
    ['MINFLUX', '~2–5 nm', 'slow, small fields', 'switchable dyes, special instrument'],
    ['Expansion (4×–20×)', '~60 nm down to ~15 nm', 'any microscope', 'fixed tissue, gel chemistry'],
  ];
  return (
    <table className="calc-table modality-table">
      <thead><tr><th>Method</th><th>Typical resolution</th><th>Speed</th><th>Requirements</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}
