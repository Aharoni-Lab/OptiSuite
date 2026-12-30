/**
 * the microscopy chapter, part 4: fluorescence, one- and two-photon excitation, lasers, and why pulses and long
 * wavelengths matter. Energy diagrams, power laws, a pulse-train calculator, depth in tissue and the
 * filter cube.
 */
import { fmt } from '../../viz/format';
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider, Tex } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { ballistic, photonEv, pulseTrain } from './physics';

/** Approximate visible color of a wavelength, for drawing arrows. */
export function waveColor(nm: number) {
  if (nm > 700) return '#b0303a';
  const stops: [number, number[]][] = [[400, [120, 60, 200]], [450, [40, 90, 230]], [490, [20, 170, 200]], [520, [40, 180, 70]], [570, [210, 200, 30]], [600, [240, 140, 30]], [650, [230, 50, 40]], [700, [180, 30, 40]]];
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, ca] = stops[i], [b, cb] = stops[i + 1];
    if (nm <= b) { const t = Math.max(0, (nm - a) / (b - a)); const c = ca.map((v, k) => Math.round(v + t * (cb[k] - v))); return `rgb(${c.join(',')})`; }
  }
  return 'rgb(120,60,200)';
}

function Arrow({ x, y1, y2, color, wavy, label, dash }: { x: number; y1: number; y2: number; color: string; wavy?: boolean; label?: string; dash?: boolean }) {
  const up = y2 < y1, h = 6 * (up ? 1 : -1);
  const path = wavy
    ? Array.from({ length: 25 }, (_, i) => { const t = i / 24; return `${i ? 'L' : 'M'}${x + 4 * Math.sin(t * 6 * Math.PI)},${y1 + (y2 - y1 + h) * t}`; }).join(' ')
    : `M${x},${y1} L${x},${y2 + h}`;
  return (
    <g>
      <path d={path} stroke={color} strokeWidth={2.4} fill="none" strokeDasharray={dash ? '3 3' : undefined} />
      <polygon points={`${x},${y2} ${x - 5},${y2 + h} ${x + 5},${y2 + h}`} fill={color} />
      {label && <text x={x + 8} y={(y1 + y2) / 2} className="tiny">{label}</text>}
    </g>
  );
}

export function Jablonski() {
  const [mode, setMode] = useState<'one' | 'two'>('one');
  const [ex1, setEx1] = useState(488);
  const ex2 = 2 * ex1 - 50; // a typical two-photon wavelength is a bit less than double
  const em = ex1 + 30;
  const S0 = 200, eScale = 56; // px per eV
  const yOf = (ev: number) => S0 - ev * eScale;
  const e1 = photonEv(ex1), eEm = photonEv(em), e2 = photonEv(ex2);
  const e00 = (e1 + eEm) / 2; // 0–0 transition: absorption and emission mirror each other
  const vib = [0, 0.08, 0.16, 0.24, 0.32]; // vibrational sublevels (eV), schematic
  const top = mode === 'one' ? e1 : 2 * e2; // where excitation lands
  const X0 = 40, X1 = 290;
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={mode} onChange={setMode} options={[{ value: 'one', label: 'One-photon' }, { value: 'two', label: 'Two-photon' }]} />
        <div style={{ flex: 1, minWidth: 220 }}><Slider label="One-photon excitation wavelength" value={ex1} min={405} max={640} step={1} unit="nm" onChange={setEx1} /></div>
      </div>
      <figure className="fig">
        <svg viewBox="0 0 340 212" role="img" aria-label="Energy-level diagram of fluorescence by one- and two-photon excitation">
          {vib.map((d) => <line key={`g${d}`} x1={X0} y1={yOf(d)} x2={X1} y2={yOf(d)} className={d ? 'lvl sub' : 'lvl'} />)}
          {vib.map((d) => <line key={`e${d}`} x1={X0} y1={yOf(e00 + d)} x2={X1} y2={yOf(e00 + d)} className={d ? 'lvl sub' : 'lvl'} />)}
          <text x={X1 + 4} y={yOf(0) + 3} className="tiny">S₀ ground</text>
          <text x={X1 + 4} y={yOf(e00) + 3} className="tiny">S₁ excited</text>
          {mode === 'one'
            ? <Arrow x={90} y1={yOf(0)} y2={yOf(e1)} color={waveColor(ex1)} label={`${ex1} nm · ${e1.toFixed(2)} eV`} />
            : <>
                <Arrow x={90} y1={yOf(0)} y2={yOf(e2)} color={waveColor(ex2)} label={`${ex2} nm · ${e2.toFixed(2)} eV`} />
                <line x1={60} y1={yOf(e2)} x2={128} y2={yOf(e2)} className="virtual" /><text x={132} y={yOf(e2) + 3} className="tiny">virtual state (~fs)</text>
                <Arrow x={90} y1={yOf(e2)} y2={yOf(2 * e2)} color={waveColor(ex2)} label={`+ ${e2.toFixed(2)} eV = ${(2 * e2).toFixed(2)} eV`} />
              </>}
          <path d={`M180,${yOf(top)} q6,${(yOf(e00) - yOf(top)) / 4} 0,${(yOf(e00) - yOf(top)) / 2} q-6,${(yOf(e00) - yOf(top)) / 4} 0,${(yOf(e00) - yOf(top)) / 2}`} className="relax" />
          <text x={180} y={yOf(Math.max(top, e00 + 0.32)) - 6} textAnchor="middle" className="tiny">relaxes (ps)</text>
          <Arrow x={250} y1={yOf(e00)} y2={yOf(e00 - eEm)} color={waveColor(em)} wavy label={`${em} nm`} />
          <text x={262} y={yOf(e00 + 0.32) - 6} textAnchor="middle" className="tiny">fluorescence (ns)</text>
        </svg>
        <figcaption>{mode === 'one'
          ? <>One photon of {ex1} nm lifts the molecule to its excited state; it loses a little energy, then emits a redder photon ({em} nm). The color difference is the <b>Stokes shift</b>, which lets filters separate the faint emission from the bright excitation.</>
          : <>Two infrared photons of {ex2} nm, absorbed within ~1 fs of each other, together supply the energy of one visible photon. Emission is the same as with one-photon excitation; only the way in differs. Because both photons must arrive together, the rate grows with intensity squared.</>} <span className="fig-kind">Schematic energies; emission and two-photon wavelengths are typical.</span></figcaption>
      </figure>
    </div>
  );
}

export function PowerLaw() {
  const [p, setP] = useState(10);
  const ps = useMemo(() => Array.from({ length: 60 }, (_, i) => Math.pow(10, -0.5 + (i / 59) * 2.5)), []);
  return (
    <div className="demo micro">
      <Slider label="Laser power" value={p} min={0.3} max={100} log unit="mW" onChange={setP} />
      <LinePlot height={190} logX logY xLabel="laser power (mW)" yLabel="signal (relative)" series={[
        { x: ps, y: ps.map((v) => v / 10), label: 'one-photon ∝ P', color: '#2b7bd6' },
        { x: ps, y: ps.map((v) => (v / 10) ** 2), label: 'two-photon ∝ P²', color: '#b0303a' },
      ]} vlines={[{ x: p, color: '#d9532c' }]} legend="tl" />
      <p className="note">Double the power: one-photon signal ×2, two-photon ×4. At {p.toFixed(1)} mW the two-photon signal is {((p / 10) ** 2).toFixed(2)}× its value at 10 mW. The same square law is why two-photon excitation happens only at the focus, where light is most concentrated. <Kind k="exact" /></p>
    </div>
  );
}

export function PulseCalculator() {
  const [avg, setAvg] = useState(50);
  const [rep, setRep] = useState(80);
  const [tau, setTau] = useState(100);
  const t = pulseTrain(avg / 1000, rep * 1e6, tau * 1e-15);
  const period = 1000 / rep; // ns
  return (
    <div className="demo micro">
      <div className="cols cols-3">
        <Slider label="Average power" value={avg} min={1} max={300} unit="mW" onChange={setAvg} />
        <Slider label="Repetition rate" value={rep} min={1} max={200} unit="MHz" onChange={setRep} />
        <Slider label="Pulse width" value={tau} min={30} max={1000} log unit="fs" onChange={setTau} />
      </div>
      <figure className="fig">
        <svg viewBox="0 0 340 114" role="img" aria-label="A pulsed laser concentrates its average power into short pulses">
          <line x1={10} y1={90} x2={330} y2={90} className="axis-solid" />
          <line x1={10} y1={84} x2={330} y2={84} className="cw-line" />
          <text x={330} y={108} textAnchor="end" className="tiny">blue: continuous laser, same average power</text>
          {[0, 1, 2, 3].map((k) => <rect key={k} x={30 + k * 85} y={22} width={2.5} height={68} className="pulse" />)}
          <line x1={30} y1={100} x2={115} y2={100} className="dim" /><text x={72} y={108} textAnchor="middle" className="tiny">{period.toFixed(1)} ns between pulses</text>
          <text x={10} y={12} className="tiny">pulses {tau} fs long (not to scale: the gaps are {Number((period * 1e6 / tau).toPrecision(2)).toLocaleString('en-US')} times longer)</text>
        </svg>
      </figure>
      <table className="calc-table">
        <tbody>
          <tr><td>Duty cycle (on-time fraction)</td><td className="num">{fmt(t.duty, 2)}</td><td>repetition rate × pulse width</td></tr>
          <tr><td>Peak power</td><td className="num">{t.peakPowerW >= 1000 ? `${(t.peakPowerW / 1000).toFixed(1)} kW` : `${t.peakPowerW.toFixed(0)} W`}</td><td>average ÷ duty cycle</td></tr>
          <tr><td>Two-photon signal vs CW</td><td className="num">×{Number(t.twoPhotonGain.toPrecision(3)).toLocaleString('en-US')}</td><td>signal ∝ ⟨P²⟩ = <Tex>{'\\bar P^2'}</Tex> / duty cycle</td></tr>
        </tbody>
      </table>
      <p className="note">Same average power, so the same heating, but each pulse is a {t.peakPowerW >= 1000 ? 'kilowatt' : 'watt-level'} burst: the P² process becomes about {Number(t.twoPhotonGain.toPrecision(2)).toLocaleString('en-US')} times stronger. That is why two-photon microscopes use mode-locked femtosecond lasers (Ti:sapphire, ~80 MHz, ~100 fs). Pulse-shape factors of order 0.6 are ignored. <Kind k="approx" /></p>
    </div>
  );
}

export function DepthInTissue() {
  const [depth, setDepth] = useState(300);
  const zs = useMemo(() => Array.from({ length: 121 }, (_, i) => i * 10), []);
  // Order-of-magnitude scattering lengths in mouse cortex (illustrative)
  const L = [{ nm: 488, ls: 60, label: 'one-photon, 488 nm' }, { nm: 920, ls: 180, label: 'two-photon, 920 nm' }, { nm: 1300, ls: 300, label: 'three-photon, 1300 nm' }];
  return (
    <div className="demo micro">
      <Slider label="Imaging depth" value={depth} min={0} max={1200} step={10} unit="µm" onChange={setDepth} />
      <LinePlot height={190} logY xLabel="depth in brain tissue (µm)" yLabel="unscattered light" series={L.map((l) => ({ x: zs, y: zs.map((z) => Math.max(1e-9, ballistic(z, l.ls))), label: l.label, color: waveColor(l.nm) }))} vlines={[{ x: depth, color: '#d9532c' }]} yRange={[1e-9, 1]} legend="bl" />
      <p className="note">At {depth} µm the focus still receives {L.map((l) => `${(100 * ballistic(depth, l.ls)).toPrecision(2)}%`).join(', ')} of the light unscattered. Longer wavelengths scatter less, and with two- or three-photon excitation scattered light is too weak to excite anything, so the section stays clean; one-photon images blur into scattered background. Scattering lengths ({L.map((l) => l.ls).join(', ')} µm) are typical orders of magnitude. <Kind k="illustrative" /></p>
    </div>
  );
}

/** Smooth spectra for drawing (log-normal-like). Shapes are illustrative, not measured. */
const spec = (peak: number, wL: number, wR: number) => (nm: number) => Math.exp(-0.5 * ((nm - peak) / (nm < peak ? wL : wR)) ** 2);

export function FilterCube() {
  const [dichroic, setDichroic] = useState(495);
  const [emC, setEmC] = useState(525);
  const [emW, setEmW] = useState(50);
  const exSpec = spec(488, 30, 12), emSpec = spec(510, 12, 32);
  const nms = useMemo(() => Array.from({ length: 301 }, (_, i) => 400 + i), []);
  const exBand = [470 - 20, 470 + 20], emBand = [emC - emW / 2, emC + emW / 2];
  const passEm = (nm: number) => nm >= emBand[0] && nm <= emBand[1] && nm > dichroic;
  const total = nms.reduce((s, nm) => s + emSpec(nm), 0);
  const kept = nms.reduce((s, nm) => s + (passEm(nm) ? emSpec(nm) : 0), 0);
  const leak = exBand[1] > emBand[0] && exBand[1] > dichroic;
  return (
    <div className="demo micro">
      <div className="cols cols-3">
        <Slider label="Dichroic edge" value={dichroic} min={460} max={540} step={1} unit="nm" onChange={setDichroic} />
        <Slider label="Emission filter center" value={emC} min={490} max={600} step={1} unit="nm" onChange={setEmC} />
        <Slider label="Emission filter width" value={emW} min={10} max={120} step={1} unit="nm" onChange={setEmW} />
      </div>
      <LinePlot height={190} xLabel="wavelength (nm)" yLabel="relative" series={[
        { x: nms, y: nms.map(exSpec), label: 'excitation spectrum', color: '#2b7bd6', area: true },
        { x: nms, y: nms.map(emSpec), label: 'emission spectrum', color: '#22a35a', area: true },
        { x: nms, y: nms.map((nm) => (nm >= exBand[0] && nm <= exBand[1] ? 0.98 : 0)), label: 'excitation filter 470/40', color: '#2f6fdb', dash: '4 2' },
        { x: nms, y: nms.map((nm) => (passEm(nm) ? 0.9 : 0)), label: `emission filter ${emC}/${emW} (after dichroic)`, color: '#1a7a4a', dash: '2 2' },
      ]} vlines={[{ x: dichroic, label: 'dichroic', color: 'var(--muted)' }]} yRange={[0, 1.1]} xRange={[400, 700]} legend="tr" />
      <p className="note">The dichroic mirror reflects excitation toward the sample and passes the redder emission to the detector; the emission filter removes what is left. Collected: <b>{(100 * kept / total).toFixed(0)}%</b> of the emission.{leak ? ' Warning: the excitation band overlaps the detection band, so laser or lamp light would leak to the detector.' : ''} Spectra are smooth GFP-like shapes for illustration. <Kind k="illustrative" /></p>
    </div>
  );
}

export function LaserTable() {
  const rows: [string, string, string, string][] = [
    ['Diode / DPSS (continuous)', '405, 445, 488, 561, 640 nm …', 'CW, mW to ~1 W', 'widefield, confocal, TIRF, light sheet, STED depletion (775 nm)'],
    ['LED (not a laser)', 'broad bands', 'CW, incoherent', 'widefield and miniscopes: cheap, stable, no speckle'],
    ['Ti:sapphire (mode-locked)', 'tunable ~690–1080 nm', '~80 MHz, ~100 fs, ~1–3 W', 'two-photon imaging'],
    ['Femtosecond fiber laser', 'fixed, e.g. 920 or 1040 nm', '~80 MHz, ~100 fs', 'compact two-photon imaging (GCaMP at 920 nm)'],
    ['OPO / OPA', '1300 or 1700 nm', 'MHz down to kHz, high pulse energy', 'three-photon imaging deep in tissue'],
  ];
  return (
    <table className="calc-table modality-table">
      <thead><tr><th>Light source</th><th>Wavelengths</th><th>Time structure, power</th><th>Typical use</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}
