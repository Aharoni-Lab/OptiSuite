/** Lattice light-sheet lab: choose the pattern in the pupil, see the beam end-on and from the side, and what the camera keeps. */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { C } from '../basics/ui';
import { DET, detection, endView, gaussianLength, sheetPupil, sheetStats, sideView, swept, type Col, type SheetKind } from './lattice';

/** The back pupil of the illumination objective: where the light enters. */
export function PupilFig({ P, ring, size = 150 }: { P: Col[]; ring?: [number, number]; size?: number }) {
  const R = 60, S = R / 0.65, top = Math.max(...P.flatMap((c) => c.s.map(([, a]) => a)));
  const w = P.length > 3 ? 0.021 * S : 4;
  return (
    <svg viewBox="-66 -66 132 132" width={size} style={{ maxWidth: '100%' }} role="img" aria-label="Pattern of light in the pupil of the illumination objective">
      <circle r={R} fill="var(--bg)" stroke="var(--muted)" />
      {ring && ring.map((r) => <circle key={r} r={r * S} fill="none" stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={0.8} />)}
      {P.map((c) => (c.ky ? [-1, 1] : [1]).map((sy) => c.s.filter((_, i) => c.s.length < 3 || i % 2 === 0).map(([kz, a]) => [-1, 1].map((sz) => (
        c.s.length < 3 ? <circle key={`${c.ky}${sy}${kz}${sz}`} cx={sy * c.ky * S} cy={sz * kz * S} r={4} fill={C.blue} />
          : <rect key={`${c.ky}${sy}${kz}${sz}`} x={sy * c.ky * S - w / 2} y={sz * kz * S - 0.55} width={w} height={1.1} fill={C.blue} opacity={(a / top) * (Math.abs(kz) * S > R ? 0 : 1)} />
      )))))}
    </svg>
  );
}

const NAMES: Record<SheetKind, string> = { gaussian: 'Gaussian', bessel: 'Bessel, swept', square: 'Square lattice', hex: 'Hexagonal lattice' };
const um = (v: number) => (v < 10 ? v.toFixed(2) : v.toFixed(0));

export function LatticeLab() {
  const [kind, setKind] = useState<SheetKind>('hex');
  const [gna, setGna] = useState(0.2), [na, setNa] = useState(0.55), [ring, setRing] = useState(0.06);
  const [moving, setMoving] = useState(true);
  const gauss = kind === 'gaussian';
  const P = useMemo(() => sheetPupil({ kind, na: gauss ? gna : na, ring }), [kind, gauss, gna, na, ring]);
  const st = useMemo(() => sheetStats(P, kind), [P, kind]);
  const end = useMemo(() => endView(P, 4, moving), [P, moving]);
  const side = useMemo(() => sideView(P, 30, 4, moving), [P, moving]);
  const prof = useMemo(() => { const z = Array.from({ length: 201 }, (_, i) => -4 + i * 0.04), p0 = swept(P, 0, 0); return { z, s: z.map((v) => swept(P, 0, v) / p0) }; }, [P]);
  const sameLength = Math.sqrt(st.length / gaussianLength(1));
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={kind} onChange={setKind} options={(['gaussian', 'bessel', 'square', 'hex'] as SheetKind[]).map((k) => ({ value: k, label: NAMES[k] }))} />
        <Segmented small value={moving ? 'm' : 's'} onChange={(v) => setMoving(v === 'm')} options={[{ value: 'm', label: 'Moving (camera average)' }, { value: 's', label: 'Frozen (one instant)' }]} />
      </div>
      <div className="cols cols-2">
        {gauss ? <Slider label="NA of the sheet (higher → thinner)" value={gna} min={0.08} max={0.4} step={0.01} onChange={setGna} />
          : <><Slider label="Outer NA of the ring (higher → finer)" value={na} min={0.35} max={0.6} step={0.01} onChange={setNa} /><Slider label="Width of the ring (thinner → longer)" value={ring} min={0.03} max={0.15} step={0.01} onChange={setRing} /></>}
      </div>
      <div className="ls-views">
        <figure><figcaption>Light in the pupil</figcaption><PupilFig P={P} ring={gauss ? undefined : [na - ring, na]} /></figure>
        <Heatmap data={end} nx={101} ny={101} cmap="inferno" vmin={0} vmax={1} extent={[-4, 4, -4, 4]} maxWidth={250} colorbar={false} title="End view: along the beam" xLabel="y (µm)" yLabel="z: depth (µm)" />
        <Heatmap data={side} nx={121} ny={81} cmap="inferno" vmin={0} vmax={1} extent={[-30, 30, -4, 4]} aspect={0.52} maxWidth={390} colorbar={false} title="Side view: light travels to the right" xLabel="x (µm)" yLabel="z: depth (µm)" />
      </div>
      <LinePlot height={200} xLabel="z: depth (µm)" yLabel="relative" legend="tr" yRange={[0, 1.1]} series={[
        { x: prof.z, y: prof.s, label: 'light sheet (average)', color: C.blue, width: 2 },
        { x: prof.z, y: prof.z.map(detection), label: 'seen by the camera objective', color: C.green, dash: '5 3' },
        { x: prof.z, y: prof.z.map((z, i) => prof.s[i] * detection(z)), label: 'recorded: the product', color: C.red, width: 2.4 },
      ]} />
      <table className="calc-table">
        <tbody>
          <tr><td>Thickness of the central layer</td><td><b>{um(st.thickness)} µm</b></td><td>It stays bright over</td><td><b>{um(st.length)} µm</b></td></tr>
          <tr><td>A Gaussian sheet that long is</td><td><b>{um(sameLength)} µm</b> thick</td><td>Strongest side band</td><td><b>{st.side < 0.005 ? 'none' : `${(100 * st.side).toFixed(0)}%`}</b> of the center</td></tr>
          <tr><td>Share of the light within the camera’s focal depth</td><td><b>{(100 * st.inFocus).toFixed(0)}%</b></td><td>Brightest spot at one instant</td><td><b>{st.peak < 10 ? st.peak.toFixed(1) : st.peak.toFixed(0)}×</b> the average</td></tr>
        </tbody>
      </table>
      <p className="note">488 nm light in water; camera objective NA {DET.na}. Thickness and length are full widths at half maximum. The peak of a single swept Bessel beam assumes a 50 µm wide field. Scalar model without scattering; the height of the lattice spots in the pupil is fixed. <Kind k="numerical" /></p>
    </div>
  );
}
