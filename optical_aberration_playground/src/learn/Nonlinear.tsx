/**
 * A brief, visual overview of nonlinear optics for the families-of-optics overview: what "nonlinear"
 * means (the polarization stops following the field), the new frequencies that appear, and a gallery of
 * the processes that matter in practice, each drawn as a photon-energy diagram.
 */
import { chNum } from './chapters';
import { useMemo, useState, type ReactNode } from 'react';
import { Kind, Segmented, Slider, Tex } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { BarChart } from '../viz/BarChart';
import { T } from './kit';

export type Medium = 'chi2' | 'chi3';
/** Material constants (dimensionless, field in units where the nonlinear terms matter near E = 1). */
export const CHI = { chi2: { c1: 1, c2: 0.6, c3: 0.05 }, chi3: { c1: 1, c2: 0, c3: 0.35 } };

/** Polarization P(E) = χ1 E + χ2 E² + χ3 E³ (scaled). */
export const polarization = (E: number, m: Medium) => { const c = CHI[m]; return c.c1 * E + c.c2 * E * E + c.c3 * E * E * E; };

/** Amplitudes of the DC, ω, 2ω and 3ω components of P for a drive E = A cos ωt (exact for a cubic response). */
export function harmonics(A: number, m: Medium) {
  const c = CHI[m];
  return { dc: (c.c2 * A * A) / 2, w1: c.c1 * A + (3 * c.c3 * A ** 3) / 4, w2: (c.c2 * A * A) / 2, w3: (c.c3 * A ** 3) / 4 };
}

const TS = Array.from({ length: 241 }, (_, i) => (i / 240) * 2);

export function NonlinearResponse() {
  const [m, setM] = useState<Medium>('chi2');
  const [A, setA] = useState(0.8);
  const E = TS.map((t) => A * Math.cos(2 * Math.PI * t));
  const P = E.map((e) => polarization(e, m));
  const linear = E.map((e) => CHI[m].c1 * e);
  const h = harmonics(A, m);
  const ref = Math.max(1e-9, Math.abs(h.w1));
  const bars = [
    { label: 'DC', value: Math.abs(h.dc) / ref, color: '#888' },
    { label: 'ω (input)', value: Math.abs(h.w1) / ref, color: '#d9532c' },
    { label: '2ω', value: Math.abs(h.w2) / ref, color: '#2e9e5b' },
    { label: '3ω', value: Math.abs(h.w3) / ref, color: '#6a4bc4' },
  ];
  const Es = useMemo(() => Array.from({ length: 81 }, (_, i) => -1 + i / 40), []);
  return (
    <div className="demo nlo-demo">
      <div className="row tight">
        <Segmented small value={m} onChange={setM} options={[{ value: 'chi2', label: 'χ⁽²⁾ crystal (no inversion symmetry: BBO, KTP, collagen)' }, { value: 'chi3', label: 'χ⁽³⁾ only (glass, water, any medium)' }]} />
      </div>
      <Slider label="Light field strength (intensity ∝ square)" value={A} min={0.05} max={1} step={0.01} onChange={setA} />
      <div className="nlo-plots">
        <LinePlot height={170} title="Material response P(E)" xLabel="field E" yLabel="polarization P" legend="tl" series={[
          { x: Es, y: Es.map((e) => CHI[m].c1 * e), label: 'linear', color: 'var(--muted)', dash: '4 3' },
          { x: Es, y: Es.map((e) => polarization(e, m)), label: 'actual', color: '#2f6fdb', width: 2.2 },
        ]} vlines={[{ x: -A, label: '', color: '#d9532c' }, { x: A, label: '', color: '#d9532c' }]} />
        <LinePlot height={170} title="Response in time" xLabel="time (optical periods)" yLabel="P" legend="tl" series={[
          { x: TS, y: linear, label: 'linear response', color: 'var(--muted)', dash: '4 3' },
          { x: TS, y: P, label: 'actual response', color: '#2f6fdb', width: 2.2 },
        ]} />
        <div>
          <div className="small muted nlo-bar-title">Re-radiated frequencies (vs ω)</div>
          <BarChart bars={bars} height={150} />
        </div>
      </div>
      <p className="note">At everyday intensities the response is a straight line and light just passes through at its own color (P ∝ E: all of the rest of this course). With strong enough fields (focused pulsed lasers) the curve bends, the oscillation is distorted, and a distorted periodic wave contains harmonics: the material re-radiates light at 2ω and 3ω. The 2ω amplitude grows as E², so its power grows as I²: double the intensity, four times the second harmonic. A crystal with inversion symmetry (glass, water) has χ⁽²⁾ = 0: its curve is odd, so only odd harmonics appear. <Kind k="illustrative" /></p>
    </div>
  );
}

/** Photon-energy diagram: arrows between energy levels (in units of the input photon), drawn to scale. */
interface Arrow { x: number; from: number; to: number; c: string }
function EnergyFig({ arrows, real = [], virtual = [], label }: { arrows: Arrow[]; real?: number[]; virtual?: number[]; label: string }) {
  const base = 72, sc = 64 / 2.2, Y = (e: number) => base - e * sc;
  return (
    <svg viewBox="0 0 90 82" className="nlo-fig" role="img" aria-label={label}>
      {[0, ...real].map((l, i) => <line key={'r' + i} x1={6} y1={Y(l)} x2={84} y2={Y(l)} className="nlo-level" />)}
      {virtual.map((l, i) => <line key={'v' + i} x1={6} y1={Y(l)} x2={84} y2={Y(l)} className="nlo-virtual" />)}
      {arrows.map((a, i) => {
        const y1 = Y(a.from), y2 = Y(a.to), dir = y2 < y1 ? -1 : 1;
        return <g key={i}><line x1={a.x} y1={y1} x2={a.x} y2={y2 - dir * 3} stroke={a.c} strokeWidth={2.2} /><polygon points={`${a.x - 3},${y2 - dir * 4} ${a.x + 3},${y2 - dir * 4} ${a.x},${y2}`} fill={a.c} /></g>;
      })}
    </svg>
  );
}

const RED = '#d9532c', IR = '#8b1e1e', GREEN = '#2e9e5b', BLUE = '#2f6fdb', VIOLET = '#6a4bc4';
const PROCESSES: { name: string; order: string; fig: ReactNode; what: ReactNode; where: ReactNode }[] = [
  { name: 'Second-harmonic generation', order: 'χ⁽²⁾', fig: <EnergyFig label="two photons of frequency omega combine into one of 2 omega" virtual={[1, 2]} arrows={[{ x: 22, from: 0, to: 1, c: RED }, { x: 22, from: 1, to: 2, c: RED }, { x: 58, from: 2, to: 0, c: GREEN }]} />,
    what: <>Two photons of ω merge into one of 2ω: infrared in, half the wavelength out.</>, where: <>Green laser pointers (1064 → 532 nm); SHG microscopy of collagen, muscle and microtubules without labels.</> },
  { name: 'Sum- and difference-frequency', order: 'χ⁽²⁾', fig: <EnergyFig label="photons omega 1 and omega 2 combine into omega 3" virtual={[1.2, 2]} arrows={[{ x: 22, from: 0, to: 1.2, c: RED }, { x: 22, from: 1.2, to: 2, c: IR }, { x: 58, from: 2, to: 0, c: BLUE }]} />,
    what: <>ω₁ + ω₂ → ω₃ (or ω₁ − ω₂): mixing two colors into a new one.</>, where: <>UV and mid-infrared sources; frequency combs; upconversion detection.</> },
  { name: 'Parametric amplification (OPA/OPO)', order: 'χ⁽²⁾', fig: <EnergyFig label="a pump photon splits into signal and idler photons" virtual={[2, 0.75]} arrows={[{ x: 22, from: 0, to: 2, c: BLUE }, { x: 58, from: 2, to: 0.75, c: RED }, { x: 58, from: 0.75, to: 0, c: IR }]} />,
    what: <>A pump photon splits into a signal and an idler photon, in any ratio set by phase matching.</>, where: <>Widely tunable lasers for multiphoton microscopy and spectroscopy; entangled photon pairs.</> },
  { name: 'Kerr effect and self-focusing', order: 'χ⁽³⁾', fig: <svg viewBox="0 0 90 82" className="nlo-fig" role="img" aria-label="An intense beam raises the refractive index where it is brightest and focuses itself"><defs><linearGradient id="nlo-kerr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={RED} stopOpacity="0.1" /><stop offset="0.5" stopColor={RED} stopOpacity="0.85" /><stop offset="1" stopColor={RED} stopOpacity="0.1" /></linearGradient></defs><path d="M6,22 C40,24 60,38 84,40 L84,42 C60,44 40,58 6,60 Z" fill="url(#nlo-kerr)" /><text x={45} y={76} textAnchor="middle" fontSize={8} className="nlo-t">n = n₀ + n₂I</text></svg>,
    what: <>The index rises where the light is brightest, n = n₀ + n₂I: the beam's own center acts as a lens, and a pulse chirps its own phase.</>, where: <>Kerr-lens mode locking of Ti:sapphire femtosecond lasers; self-phase modulation and supercontinuum "white-light" lasers; damage limits.</> },
  { name: 'Two- and three-photon absorption', order: 'χ⁽³⁾ (Im)', fig: <EnergyFig label="two infrared photons absorbed together, one visible photon emitted" real={[2, 1.75]} virtual={[1]} arrows={[{ x: 22, from: 0, to: 1, c: IR }, { x: 22, from: 1, to: 2, c: IR }, { x: 58, from: 2, to: 1.75, c: '#999' }, { x: 58, from: 1.75, to: 0, c: GREEN }]} />,
    what: <>Two photons are absorbed together through a virtual state; the rate goes as I², so it happens only at a focus.</>, where: <>Two- and three-photon microscopy deep in tissue (Chapter {chNum('microscopy-methods')}); 3D lithography.</> },
  { name: 'Coherent Raman (CARS / SRS)', order: 'χ⁽³⁾', fig: <EnergyFig label="pump up, Stokes down to a vibrational level, pump up again, anti-Stokes photon out" real={[0.4]} virtual={[1.4, 1.8]} arrows={[{ x: 16, from: 0, to: 1.4, c: RED }, { x: 32, from: 1.4, to: 0.4, c: IR }, { x: 48, from: 0.4, to: 1.8, c: RED }, { x: 68, from: 1.8, to: 0, c: VIOLET }]} />,
    what: <>Two beams whose frequency difference matches a molecular vibration drive it coherently, and a new color appears.</>, where: <>Label-free chemical imaging of lipids, proteins and drugs in cells and tissue.</> },
];

export function NonlinearOverview() {
  return (
    <div className="nlo">
      <p>Everything in the families above assumes the material responds in proportion to the light: double the field, double the response. That is <i>linear</i> optics, and it is why light of one color stays that color. In a strong enough field the response bends: <T id="nonlinear-optics">nonlinear optics</T>. It is not a separate model of light but electromagnetic optics with a material whose polarization depends on the field's strength.</p>
      <div className="eq-box"><Tex block>{"P=\\varepsilon_0\\big(\\chi^{(1)}E+\\chi^{(2)}E^2+\\chi^{(3)}E^3+\\dots\\big)"}</Tex></div>
      <NonlinearResponse />
      <h4>The processes that matter</h4>
      <p className="small muted">Energy diagrams: arrows up are photons put in, arrows down are photons that come out, lengths proportional to photon energy (ħω). Dashed: a virtual level, not a real state of the material.</p>
      <div className="nlo-grid">
        {PROCESSES.map((p) => (
          <div key={p.name} className="nlo-card">
            {p.fig}
            <div>
              <div className="nlo-name">{p.name} <span className="nlo-order">{p.order}</span></div>
              <div className="small">{p.what}</div>
              <div className="small muted">Used in: {p.where}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="note">Why it takes lasers: the nonlinear terms become comparable to the linear one only when the light field approaches the fields that bind electrons in atoms (about 10¹¹ V/m). Femtosecond pulses focused by an objective reach 10¹¹–10¹³ W/cm², enough for χ⁽³⁾ effects; χ⁽²⁾ crystals convert efficiently at much lower intensity if the waves stay in step (phase matching: the generated wave and the driving polarization must travel at the same speed, arranged with birefringence or periodic poling).</p>
    </div>
  );
}
