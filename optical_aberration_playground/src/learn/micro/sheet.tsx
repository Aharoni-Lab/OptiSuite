/**
 * Light-sheet lab: the sheet seen from the side (where the light goes), what the camera records from a
 * thick sample of fluorescent objects, and the trade-off between sheet thickness and field of view.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { LS, beadSample, besselSheetProfile, cameraImage, detectionDOF, gaussianSheet, inFocusFraction, interpProfile, rayleighRange, sheetFWHM } from './lightsheet';

type Mode = 'widefield' | 'gaussian' | 'bessel';
const ZS = Array.from({ length: 601 }, (_, i) => -30 + i * 0.1);
let besselCache: number[] | null = null;
const bessel = () => (besselCache ??= besselSheetProfile(ZS));
const BEADS = beadSample(900);

export function LightSheetLab() {
  const [mode, setMode] = useState<Mode>('gaussian');
  const [w0, setW0] = useState(2);
  const exc = useMemo<(x: number, z: number) => number>(() => {
    if (mode === 'widefield') return () => 1;
    if (mode === 'bessel') { const b = bessel(); return (_x, z) => interpProfile(ZS, b, z); }
    return (x, z) => gaussianSheet(x, z, w0);
  }, [mode, w0]);
  const half = LS.fovUm / 2, zMax = 15, nx = 200, nz = 61;
  const side = useMemo(() => {
    const d = new Float64Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) d[j * nx + i] = exc(-half + ((i + 0.5) / nx) * 2 * half, -zMax + (j / (nz - 1)) * 2 * zMax);
    return d;
  }, [exc, half]);
  // shown with gamma 0.5 so the dim, spread-out haze is visible next to sharp in-focus objects
  const cam = useMemo(() => cameraImage(BEADS, exc).map(Math.sqrt), [exc]);
  const camMax = useMemo(() => { const s = [...cam].sort((a, b) => a - b); return s[Math.floor(s.length * 0.998)] || 1; }, [cam]);
  const dof = detectionDOF();
  const xR = rayleighRange(w0);
  const fCenter = inFocusFraction(exc, 0), fEdge = inFocusFraction(exc, 0.9 * half);
  const pz = ZS.filter((z) => Math.abs(z) <= 12);
  const overlay = {
    lines: [
      { x1: -half, y1: dof / 2, x2: half, y2: dof / 2, color: '#5dff9a', dash: true },
      { x1: -half, y1: -dof / 2, x2: half, y2: -dof / 2, color: '#5dff9a', dash: true },
      ...(mode === 'gaussian' && xR < half ? [-xR, xR].map((x) => ({ x1: x, y1: -zMax, x2: x, y2: zMax, color: '#fff', dash: true })) : []),
    ],
    texts: [{ x: -half + 4, y: dof / 2 + 1.2, text: 'detection depth of field', color: '#5dff9a' }],
  };
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={mode} onChange={setMode} options={[{ value: 'widefield', label: 'Widefield (epi)' }, { value: 'gaussian', label: 'Gaussian light sheet' }, { value: 'bessel', label: 'Bessel sheet (scanned)' }]} />
      </div>
      {mode === 'gaussian' && <Slider label="Sheet waist w₀ (focus the cylindrical lens harder → thinner)" value={w0} min={0.5} max={8} step={0.1} unit="µm" onChange={setW0} />}
      <Heatmap data={side} nx={nx} ny={nz} cmap="inferno" vmin={0} vmax={1} extent={[-half, half, -zMax, zMax]} aspect={0.3} maxWidth={620} xLabel="x: along the sheet (µm) → light enters from the left" yLabel="z: depth (µm)" title="Side view: where the excitation light goes" colorbar={false} overlay={overlay} />
      <div className="cols cols-2">
        <Heatmap data={cam} nx={160} ny={80} cmap="gray" vmin={0} vmax={camMax} extent={[-half, half, -half / 2, half / 2]} maxWidth={420} xLabel="x (µm)" yLabel="y (µm)" title="Camera image (focus at z = 0, gamma 0.5)" colorbar={false} />
        <LinePlot height={190} xLabel="z: depth (µm)" yLabel="excitation" legend="tr" series={[
          ...(mode === 'gaussian' ? [
            { x: pz, y: pz.map((z) => gaussianSheet(0, z, w0)), label: 'center of the field', color: '#f0b400', width: 2.2 },
            { x: pz, y: pz.map((z) => gaussianSheet(0.9 * half, z, w0)), label: `edge (x = ${(0.9 * half).toFixed(0)} µm)`, color: '#d9532c', dash: '4 3' },
          ] : mode === 'bessel' ? [{ x: pz, y: pz.map((z) => interpProfile(ZS, bessel(), z)), label: 'scanned Bessel (any x)', color: '#7b5cc4', width: 2.2 }]
            : [{ x: pz, y: pz.map(() => 1), label: 'epi: the whole depth', color: 'var(--muted)', width: 2.2 }]),
        ]} vlines={[{ x: -dof / 2, label: '', color: '#2e9e5b', dash: '3 3' }, { x: dof / 2, label: 'DOF', color: '#2e9e5b', dash: '3 3' }]} yRange={[0, 1.1]} />
      </div>
      <div className="nyq-verdict">
        {mode === 'gaussian' && <>
          <span>Sheet thickness (FWHM): {sheetFWHM(0, w0).toFixed(1)} µm at the center, {sheetFWHM(0.9 * half, w0).toFixed(1)} µm at the edge</span>
          <span>Usable field (2x<sub>R</sub>): {(2 * xR).toFixed(0)} µm</span>
        </>}
        <span className={fCenter > 0.5 ? 'ok' : 'bad'}>In-focus share of the light: {(100 * fCenter).toFixed(0)}% at the center, {(100 * fEdge).toFixed(0)}% at the edge</span>
      </div>
      <p className="note">
        {mode === 'widefield' && <>Epi illumination lights the whole 60 µm-thick sample, so every object adds light; most of what reaches the camera is out-of-focus haze, and every plane bleaches while you image one.</>}
        {mode === 'gaussian' && <>The sheet is thinnest at its waist and widens over the Rayleigh length x<sub>R</sub> = πw₀²n/λ. A thin sheet gives crisp sectioning only in a narrow stripe; a thicker one covers the whole field but lights more than the detection depth of field ({dof.toFixed(1)} µm). Halving the thickness quarters the field: it is the same trade-off as NA versus depth of focus, turned on its side.</>}
        {mode === 'bessel' && <>A Bessel beam keeps a thin core over a long distance, but its rings carry most of the energy. Scanned to make a sheet, they light a broad skirt above and below the plane: long field, poor sectioning. Two-photon excitation suppresses the skirt. The next section turns this beam into a lattice.</>}
        {' '}Sample: fluorescent objects scattered through ±30 µm; detection NA {LS.detNA}, λ = {LS.lambdaUm * 1000} nm, water. <Kind k="numerical" />
      </p>
    </div>
  );
}
