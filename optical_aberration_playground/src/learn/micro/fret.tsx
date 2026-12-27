/**
 * the microscopy chapter, part 5: FRET and BRET as a molecular ruler. Move the acceptor away from the donor and watch
 * the transfer efficiency 1/(1 + (r/R₀)⁶) and the two emission colors trade places.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { fretEfficiency } from './physics';

export function FretRuler() {
  const [mode, setMode] = useState<'fret' | 'bret'>('fret');
  const [r, setR] = useState(5);
  const [r0, setR0] = useState(5);
  const E = fretEfficiency(r, r0);
  const scale = 20, dx = 70, ax = dx + r * scale;
  const rs = useMemo(() => Array.from({ length: 121 }, (_, i) => 0.5 + i * 0.1), []);
  const donorEm = 1 - E, accEm = E;
  const dCol = '#1aa3c8', aCol = '#d6a400';
  const wavy = (x0: number, y0: number, x1: number, y1: number) => {
    const n = 22, L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
    return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 4 * Math.sin(t * 5 * 2 * Math.PI); return `${i ? 'L' : 'M'}${x0 + ux * L * t - uy * s},${y0 + uy * L * t + ux * s}`; }).join(' ');
  };
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={mode} onChange={setMode} options={[{ value: 'fret', label: 'FRET (light excites the donor)' }, { value: 'bret', label: 'BRET (a reaction excites the donor)' }]} />
      </div>
      <div className="cols cols-2">
        <Slider label="Donor–acceptor distance r" value={r} min={1} max={12} step={0.1} unit="nm" onChange={setR} />
        <Slider label="Förster radius R₀ (pair property)" value={r0} min={3} max={8} step={0.1} unit="nm" onChange={setR0} />
      </div>
      <figure className="fig">
        <svg viewBox="0 0 340 170" role="img" aria-label="Donor and acceptor molecules: energy transfer without a photon">
          {mode === 'fret'
            ? <><path d={wavy(dx - 62, 20, dx - 14, 72)} stroke="#2b7bd6" strokeWidth={2.2} fill="none" /><text x={4} y={14} className="tiny">laser photon excites donor</text></>
            : <><circle cx={dx - 40} cy={44} r={9} className="substrate" /><text x={dx - 40} y={47} textAnchor="middle" className="tiny">S</text><text x={2} y={22} className="tiny">luciferase + substrate: chemical energy</text><path d={`M${dx - 32},${50} L${dx - 18},${64}`} className="react" /></>}
          <circle cx={dx} cy={86} r={16} fill={dCol} opacity={0.85} /><text x={dx} y={90} textAnchor="middle" className="mol-l">{mode === 'fret' ? 'D' : 'Luc'}</text>
          <circle cx={ax} cy={86} r={16} fill={aCol} opacity={0.85} /><text x={ax} y={90} textAnchor="middle" className="mol-l">A</text>
          <line x1={dx} y1={116} x2={ax} y2={116} className="dim" /><text x={(dx + ax) / 2} y={128} textAnchor="middle" className="tiny">r = {r.toFixed(1)} nm</text>
          {E > 0.02 && <path d={`M${dx + 18},86 L${ax - 22},86`} stroke="var(--fg)" strokeWidth={1 + 7 * E} opacity={0.35 + 0.5 * E} markerEnd="url(#fret-head)" />}
          <defs><marker id="fret-head" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="var(--fg)" /></marker></defs>
          {E > 0.02 && <text x={Math.max(130, (dx + ax) / 2)} y={60} textAnchor="middle" className="tiny">{(100 * E).toFixed(0)}% transferred (no photon)</text>}
          {donorEm > 0.02 && <path d={wavy(dx - 6, 102, dx - 40, 160)} stroke={dCol} strokeWidth={1 + 3 * donorEm} fill="none" opacity={0.3 + 0.7 * donorEm} />}
          {accEm > 0.02 && <path d={wavy(ax + 6, 102, ax + 40, 160)} stroke={aCol} strokeWidth={1 + 3 * accEm} fill="none" opacity={0.3 + 0.7 * accEm} />}
          <text x={dx - 44} y={168} className="tiny">donor light</text>
          {ax + 44 < 340 && <text x={Math.min(ax + 10, 290)} y={168} className="tiny">acceptor light</text>}
          {/* emission bars */}
          <g transform="translate(276 2)">
            <rect x={0} y={42 - 38 * donorEm} width={20} height={38 * donorEm} fill={dCol} />
            <rect x={28} y={42 - 38 * accEm} width={20} height={38 * accEm} fill={aCol} />
            <line x1={-4} y1={42} x2={52} y2={42} className="axis-solid" />
            <text x={10} y={52} textAnchor="middle" className="tiny">D</text><text x={38} y={52} textAnchor="middle" className="tiny">A</text>
          </g>
        </svg>
        <figcaption>The excited donor hands its energy to a nearby acceptor through near-field dipole coupling, without emitting a photon. The acceptor then glows in its own color. The ratio of acceptor to donor light reports the distance. <span className="fig-kind">Schematic; equal quantum yields assumed.</span></figcaption>
      </figure>
      <LinePlot height={170} xLabel="distance r (nm)" yLabel="transfer efficiency E" series={[{ x: rs, y: rs.map((v) => fretEfficiency(v, r0)), label: 'E = 1/(1 + (r/R₀)⁶)' }]} vlines={[{ x: r, color: '#d9532c' }, { x: r0, label: 'R₀', color: 'var(--muted)', dash: '3 3' }]} yRange={[0, 1.05]} legend="tr" />
      <p className="note">{mode === 'fret'
        ? 'FRET needs excitation light, so it brings autofluorescence, bleaching and some direct excitation of the acceptor. It works as a ruler between about 0.5 R₀ and 1.5 R₀ (roughly 2–10 nm): the scale of proteins binding or changing shape. Genetically encoded sensors (for example calcium sensors built from two fluorescent proteins) read out this ratio.'
        : 'In BRET the donor is a luciferase: it is excited by a chemical reaction with its substrate, with no light at all. No excitation light means no autofluorescence, no bleaching by the lamp and no phototoxicity, which suits long recordings and deep tissue; the price is a much dimmer signal and the need to supply substrate.'} The sixth power makes E switch from near 1 to near 0 over a factor of about 2 in distance. <Kind k="exact" /></p>
    </div>
  );
}
