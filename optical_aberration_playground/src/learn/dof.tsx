/**
 * Depth of field (object side) and depth of focus (image side): a schematic, a camera calculator
 * with the blur-circle curve, and the microscope form with the resolution–depth trade-off.
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Select, Slider } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import { SENSOR_FORMATS, airyDiameter, blurDiameter, defaultCoC, depthOfField, depthOfFocus, microDof, thinLens } from './lensMath';

export function DofFig() {
  const xL = 250, Y = 95, ap = 46, f = 60;
  const pts = [{ s: 140, c: 'near' }, { s: 180, c: 'focus' }, { s: 240, c: 'far' }].map((p) => ({ ...p, v: (f * p.s) / (p.s - f) }));
  const vS = pts[1].v, xs = xL + vS;
  return (
    <figure className="fig dof-fig">
      <svg viewBox="0 0 480 200" role="img" aria-label="Depth of field on the object side and depth of focus on the image side">
        <line x1={4} y1={Y} x2={476} y2={Y} className="axis" />
        {pts.map((p) => {
          const xo = xL - p.s, xi = xL + p.v;
          const yAt = (x: number) => (ap * (xi - x)) / p.v; // height of the converging cone
          return (
            <g key={p.c} className={`dof-${p.c}`}>
              <polyline points={`${xo},${Y} ${xL},${Y - ap} ${xi},${Y} ${xi + 18},${Y + yAt(xi + 18) * -1}`} />
              <polyline points={`${xo},${Y} ${xL},${Y + ap} ${xi},${Y} ${xi + 18},${Y - yAt(xi + 18) * -1}`} />
              <circle cx={xo} cy={Y} r={3} />
              {p.c !== 'focus' && <line x1={xs} y1={Y - Math.abs(yAt(xs))} x2={xs} y2={Y + Math.abs(yAt(xs))} className="dof-blur" />}
            </g>
          );
        })}
        <ellipse cx={xL} cy={Y} rx={5} ry={ap + 4} className="lens" />
        <line x1={xs} y1={Y - 40} x2={xs} y2={Y + 40} className="sensor-line" />
        <text x={xs + 4} y={Y - 34} className="tiny">sensor</text>
        <text x={xL - 240} y={Y + 16} className="tiny dof-far-t">far</text><text x={xL - 180} y={Y + 16} className="tiny dof-focus-t">focused</text><text x={xL - 140} y={Y + 16} className="tiny dof-near-t">near</text>
        <line x1={xL - 240} y1={Y + 62} x2={xL - 140} y2={Y + 62} className="dim" />
        <text x={xL - 240} y={Y + 76} className="tiny"><tspan fontWeight={600}>depth of field</tspan>: object distances that look sharp</text>
        <line x1={xs - 7} y1={Y + 50} x2={xs + 7} y2={Y + 50} className="dim" />
        <text x={476} y={Y + 76} textAnchor="end" className="tiny"><tspan fontWeight={600}>depth of focus</tspan>: sensor shift allowed</text>
        <text x={xs + 42} y={Y + 4} className="tiny">blur ≤ c</text>
      </svg>
      <figcaption>Points at other distances focus in front of or behind the sensor and make a small disk on it. As long as that disk is smaller than the acceptable blur c (the <b>circle of confusion</b>), they look sharp. The range of <b>object</b> distances that meet this is the depth of field; the range of <b>sensor</b> positions for one object is the depth of focus. <span className="fig-kind">Schematic, not to scale.</span></figcaption>
    </figure>
  );
}

const STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
const lenM = (mm: number) => (!isFinite(mm) ? '∞' : mm >= 1000 ? `${fmt(mm / 1000, 3)} m` : `${fmt(mm, 3)} mm`);

function CameraDof() {
  const [fid, setFid] = useState('ff');
  const [f, setF] = useState(50);
  const [N, setN] = useState(4);
  const [sM, setSM] = useState(3);
  const S = SENSOR_FORMATS.find((x) => x.id === fid)!;
  const c = defaultCoC(S);
  const s = Math.max(sM * 1000, f * 1.2);
  const d = depthOfField(f, N, c, s);
  const { m } = thinLens(f, s);
  const airy = airyDiameter(0.55, N * (1 + m)) / 1000; // mm
  const xs = useMemo(() => Array.from({ length: 240 }, (_, i) => Math.max(f * 1.1, s / 6) * Math.pow((s * 30) / Math.max(f * 1.1, s / 6), i / 239)), [f, s]);
  return (
    <>
      <div className="cols cols-2">
        <Select label="Sensor (sets the circle of confusion = diagonal/1500)" value={fid} onChange={setFid} options={SENSOR_FORMATS.map((x) => ({ value: x.id, label: x.name }))} />
        <Slider label="Focal length f" value={f} min={10} max={400} log unit="mm" onChange={setF} />
        <Slider label="f-number N" value={N} min={1.4} max={22} log onChange={setN} />
        <Slider label="Focused at" value={sM} min={0.2} max={50} log unit="m" onChange={setSM} />
      </div>
      <LinePlot height={210} logX logY xLabel="object distance (m)" yLabel="blur on the sensor (µm)" yRange={[0.5, 2000]} series={[
        { x: xs.map((x) => x / 1000), y: xs.map((x) => Math.max(0.5, blurDiameter(f, N, s, x) * 1000)), label: 'defocus blur', color: '#2f6fdb', width: 2 },
      ]} hlines={[{ y: c * 1000, label: `c = ${fmt(c * 1000, 3)} µm`, color: '#2e9e5b' }, { y: airy * 1000, label: `Airy Ø ${fmt(airy * 1000, 3)} µm`, color: '#d9532c', dash: '4 3' }]}
        vlines={[{ x: d.near / 1000, label: 'near', color: '#2e9e5b', dash: '3 3' }, ...(isFinite(d.far) ? [{ x: d.far / 1000, label: 'far', color: '#2e9e5b', dash: '3 3' }] : []), { x: s / 1000, label: 'focus', color: 'var(--fg)' }]} legend="none" />
      <div className="inline-stats">
        <span>sharp from <b>{lenM(d.near)}</b> to <b>{lenM(d.far)}</b></span>
        <span>depth of field = {lenM(d.total)}{isFinite(d.far) ? ` (${fmt((100 * (s - d.near)) / d.total, 2)}% in front of the focus)` : ''}</span>
        <span>hyperfocal distance H = {lenM(d.H)} <button className="linkbtn" onClick={() => setSM(d.H / 1000)}>focus there</button></span>
        <span>depth of focus at the sensor = ±{fmt(depthOfFocus(N, c, m) * 500, 3)} µm</span>
        <span>aperture diameter D = f/N = {fmt(f / N, 3)} mm</span>
      </div>
      {airy > c && <div className="warn small">⚠ At f/{fmt(N, 2)} the diffraction spot ({fmt(airy * 1000, 3)} µm) is larger than the circle of confusion: stopping down further gives more depth but a softer image everywhere.</div>}
      <table className="calc-table">
        <thead><tr><th>f-number</th><th>Aperture Ø</th><th>Light</th><th>Depth of field</th><th>Airy Ø (diffraction)</th><th>Finest detail 1/(λN)</th></tr></thead>
        <tbody>{STOPS.map((n) => { const q = depthOfField(f, n, c, s); return (
          <tr key={n} className={Math.abs(n - N) / N < 0.06 ? 'fn-answer' : ''}><td>f/{n}</td><td>{fmt(f / n, 3)} mm</td><td>{fmt((1.4 / n) ** 2, 2)}</td><td>{lenM(q.total)}</td><td>{fmt(airyDiameter(0.55, n * (1 + m)), 3)} µm</td><td>{fmt(1000 / (0.55 * n * (1 + m)), 3)} lp/mm</td></tr>); })}</tbody>
      </table>
      <p className="note">The blur curve is the thin-lens disk diameter f²|x − s|/(N x (s − f)); it touches zero at the focus and stays below c between the near and far limits. Each stop down (×√2 in N) halves the light, roughly ×1.4 the depth of field, and ×1.4 the diffraction spot. <Kind k="exact" /> (geometric; c is a convention for prints viewed at normal distance)</p>
    </>
  );
}

const STD = [{ M: 4, na: 0.13, n: 1 }, { M: 10, na: 0.3, n: 1 }, { M: 20, na: 0.5, n: 1 }, { M: 40, na: 0.75, n: 1 }, { M: 25, na: 1.05, n: 1.333 }, { M: 60, na: 1.4, n: 1.515 }];

function MicroDof() {
  const [na, setNa] = useState(0.75);
  const [M, setM] = useState(40);
  const [n, setN] = useState(1);
  const [pix, setPix] = useState(6.5);
  const lam = 0.52;
  const wave = (lam * n) / (na * na), geo = (n * pix) / (M * na), tot = wave + geo;
  const nas = useMemo(() => Array.from({ length: 120 }, (_, i) => 0.05 * Math.pow((n * 0.98) / 0.05, i / 119)), [n]);
  return (
    <>
      <div className="cols cols-2">
        <Slider label="NA" value={na} min={0.05} max={n * 0.98} step={0.01} onChange={setNa} />
        <Slider label="Magnification" value={M} min={2} max={100} log unit="×" onChange={setM} />
        <div className="row tight"><span className="small muted">Immersion</span><Segmented small value={String(n) as '1' | '1.333' | '1.515'} onChange={(v) => { setN(Number(v)); setNa(Math.min(na, Number(v) * 0.98)); }} options={[{ value: '1', label: 'air' }, { value: '1.333', label: 'water' }, { value: '1.515', label: 'oil' }]} /></div>
        <Slider label="Camera pixel" value={pix} min={2} max={16} step={0.1} unit="µm" onChange={setPix} />
      </div>
      <LinePlot height={220} logX logY xLabel="lateral resolution 0.61λ/NA (nm)" yLabel="depth of field (µm)" series={[
        { x: nas.map((a) => (610 * lam) / a), y: nas.map((a) => microDof(lam, n, a, M, pix)), label: `${M.toFixed(0)}×, n = ${n}`, color: '#2f6fdb', width: 2 },
        { x: nas.map((a) => (610 * lam) / a), y: nas.map((a) => (lam * n) / (a * a)), label: 'wave term only λn/NA²', color: 'var(--muted)', dash: '4 3' },
        { x: STD.map((o) => (610 * lam) / o.na), y: STD.map((o) => microDof(lam, o.n, o.na, o.M, pix)), label: 'standard objectives', scatter: true, color: '#d9532c' },
        { x: [(610 * lam) / na], y: [tot], label: 'yours', scatter: true, color: '#2e9e5b' },
      ]} legend="tl" />
      <div className="inline-stats">
        <span>resolution {fmt((610 * lam) / na, 3)} nm</span>
        <span>depth of field = λn/NA² + n·e/(M·NA) = {fmt(wave, 3)} + {fmt(geo, 3)} = <b>{fmt(tot, 3)} µm</b></span>
        <span>depth of focus at the camera ≈ DoF·M²/n = {fmt((tot * M * M) / n / 1000, 3)} mm</span>
      </div>
      <p className="note">Better resolution means a thinner in-focus slice: the wave term goes as 1/NA², the resolution as 1/NA, so the depth of field scales as the square of the resolvable distance. Standard objectives (orange) all lie close to that line. The camera term n·e/(M·NA) is the depth over which the blur stays within one pixel. <Kind k="approx" /> (Inoué & Spring; Shillaber)</p>
    </>
  );
}

export function DofLab() {
  const [mode, setMode] = useState<'camera' | 'micro'>('camera');
  return (
    <div className="demo">
      <div className="row tight"><Segmented value={mode} onChange={setMode} options={[{ value: 'camera', label: 'camera lens' }, { value: 'micro', label: 'microscope objective' }]} /></div>
      {mode === 'camera' ? <CameraDof /> : <MicroDof />}
    </div>
  );
}
