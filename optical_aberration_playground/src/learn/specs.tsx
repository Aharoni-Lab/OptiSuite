/**
 * Field of view, focal length, working distance and magnification; the spec table that ties
 * magnification, NA, f-number, FOV, resolution and depth of field together.
 */
import { chNum } from './chapters';
import { useState, type ReactElement } from 'react';
import { Kind, Segmented, Select, Slider } from '../ui/controls';
import { fmt } from '../viz/format';
import { SENSOR_FORMATS, angleOfView, cropFactor, diag, microDof, objectDistanceFor, thinLens } from './lensMath';

const len = (mm: number) => (mm >= 1000 ? `${fmt(mm / 1000)} m` : mm >= 1 ? `${fmt(mm)} mm` : `${fmt(mm * 1000)} µm`);

/** Reference objects for the "what fills the frame" view (height in mm). */
const REFS = [
  { name: 'a person (1.75 m)', h: 1750, kind: 'person' },
  { name: 'an A4 page', h: 297, w: 210, kind: 'page' },
  { name: 'a coin (24 mm)', h: 24, kind: 'coin' },
  { name: 'a fruit fly (2.5 mm)', h: 2.5, kind: 'coin' },
  { name: 'a human hair (80 µm wide)', h: 0.08, kind: 'hair' },
  { name: 'a cell (15 µm)', h: 0.015, kind: 'coin' },
] as const;

function FrameView({ wObj, hObj }: { wObj: number; hObj: number }) {
  const W = 220, H = (W * hObj) / wObj, k = W / wObj;
  const ref = REFS.find((r) => (r.kind === 'hair' ? r.h * k * 30 : r.h * k) <= H * 0.85) ?? REFS[REFS.length - 1];
  const rh = ref.h * k, cx = W * 0.62, base = H - 6;
  let shape: ReactElement;
  if (ref.kind === 'person') shape = <g className="fv-ref"><circle cx={cx} cy={base - rh + rh * 0.07} r={rh * 0.07} /><rect x={cx - rh * 0.09} y={base - rh * 0.86} width={rh * 0.18} height={rh * 0.48} rx={rh * 0.04} /><rect x={cx - rh * 0.075} y={base - rh * 0.4} width={rh * 0.06} height={rh * 0.4} /><rect x={cx + rh * 0.015} y={base - rh * 0.4} width={rh * 0.06} height={rh * 0.4} /></g>;
  else if (ref.kind === 'page') shape = <g className="fv-ref page"><rect x={cx - (210 * k) / 2} y={base - rh} width={210 * k} height={rh} />{[0.2, 0.3, 0.4, 0.5, 0.6].map((f) => <line key={f} x1={cx - 80 * k} x2={cx + 80 * k} y1={base - rh + f * rh} y2={base - rh + f * rh} />)}</g>;
  else if (ref.kind === 'hair') shape = <rect x={cx - Math.max(0.6, rh / 2)} y={0} width={Math.max(1.2, rh)} height={H} className="fv-ref" />;
  else shape = <circle cx={cx} cy={H / 2} r={Math.max(1, rh / 2)} className="fv-ref" />;
  return (
    <figure className="fig fv-frame-fig">
      <svg viewBox={`-18 -4 ${W + 36} ${Math.min(240, H) + 30}`} role="img" aria-label="The area of the object that fills the frame">
        <rect x={0} y={0} width={W} height={Math.min(H, 236)} className="fv-frame" />
        <g clipPath="url(#fv-clip)">{shape}</g>
        <defs><clipPath id="fv-clip"><rect x={0} y={0} width={W} height={Math.min(H, 236)} /></clipPath></defs>
        <text x={W / 2} y={Math.min(H, 236) + 14} textAnchor="middle" className="tiny">frame at the object: {len(wObj)} × {len(hObj)} · for scale: {ref.name}</text>
      </svg>
    </figure>
  );
}

export function FovLab() {
  const [fid, setFid] = useState('ff');
  const [f, setF] = useState(50);
  const [sM, setSM] = useState(3);
  const [cmp, setCmp] = useState<'distance' | 'framing'>('distance');
  const S = SENSOR_FORMATS.find((x) => x.id === fid)!;
  const s = sM * 1000;
  const ok = s > f * 1.05;
  const { m, v } = ok ? thinLens(f, s) : { m: NaN, v: NaN };
  const angH = angleOfView(S.w, v), angV = angleOfView(S.h, v), angD = angleOfView(diag(S), v);
  // the comparison lens: twice the focal length
  const f2 = 2 * f;
  const sameDist = s > f2 * 1.05 ? thinLens(f2, s) : null;
  const s2 = objectDistanceFor(f2, m);
  const sameFrame = thinLens(f2, s2);
  const ghost = cmp === 'distance' ? sameDist && { m: sameDist.m, v: sameDist.v, s } : { m: sameFrame.m, v: sameFrame.v, s: s2 };
  // diagram: angles true, distances schematic
  const Wd = 480, Hd = 200, Yc = 100, xL = 300, half = (v0: number) => Math.atan(S.w / 2 / v0);
  const a1 = half(v), dObj = Math.min(cmp === 'framing' ? 120 : 230, 80 / Math.tan(a1)), hObj = dObj * Math.tan(a1);
  const vPx = 56, hImg = vPx * Math.tan(a1);
  const g = ghost && (() => {
    const a2 = half(ghost.v);
    const d2 = cmp === 'framing' ? dObj * (ghost.s / s) : dObj;
    return { d: d2, h: d2 * Math.tan(a2), vpx: vPx * (ghost.v / v), hi: vPx * (ghost.v / v) * Math.tan(a2) };
  })();
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Select label="Sensor" value={fid} onChange={setFid} options={SENSOR_FORMATS.map((x) => ({ value: x.id, label: `${x.name} (${x.w}×${x.h} mm)` }))} />
        <Slider label="Focal length f" value={f} min={4} max={600} log unit="mm" onChange={setF} />
        <Slider label="Object distance (lens to object)" value={sM} min={0.05} max={100} log unit="m" onChange={setSM} />
      </div>
      <div className="row tight"><span className="small muted">Compare with a lens of twice the focal length that keeps</span>
        <Segmented small value={cmp} onChange={setCmp} options={[{ value: 'distance', label: 'the same distance' }, { value: 'framing', label: 'the same framing' }]} />
      </div>
      {!ok ? <div className="warn small">⚠ The object is inside (or too close to) the focal length: no real image. Move it farther away.</div> : (
        <>
          <div className="cols cols-12">
            <figure className="fig fv-fig">
              <svg viewBox={`0 0 ${Wd} ${Hd}`} role="img" aria-label="Field of view cone from the object through the lens to the sensor">
                <line x1={10} y1={Yc} x2={Wd - 10} y2={Yc} className="axis" />
                {g && <g className="fv-ghost">
                  <polygon points={`${xL - g.d},${Yc - g.h} ${xL},${Yc} ${xL - g.d},${Yc + g.h}`} />
                  <line x1={xL - g.d} y1={Yc - g.h} x2={xL - g.d} y2={Yc + g.h} className="fv-obj" />
                  <line x1={xL} y1={Yc} x2={xL + g.vpx} y2={Yc - g.hi} /><line x1={xL} y1={Yc} x2={xL + g.vpx} y2={Yc + g.hi} />
                  <line x1={xL + g.vpx} y1={Yc - g.hi} x2={xL + g.vpx} y2={Yc + g.hi} className="fv-sensor" />
                  <text x={10} y={Hd - 6} className="tiny fv-ghost-t">dashed, 2f: {cmp === 'distance' ? `${len(S.w / ghost!.m)} wide` : `${len(ghost!.s)} away`}</text>
                </g>}
                <polygon points={`${xL - dObj},${Yc - hObj} ${xL},${Yc} ${xL - dObj},${Yc + hObj}`} className="fv-cone" />
                <line x1={xL - dObj} y1={Yc - hObj} x2={xL - dObj} y2={Yc + hObj} className="fv-obj" />
                <line x1={xL} y1={Yc} x2={xL + vPx} y2={Yc - hImg} className="fv-edge" /><line x1={xL} y1={Yc} x2={xL + vPx} y2={Yc + hImg} className="fv-edge" />
                <ellipse cx={xL} cy={Yc} rx={5} ry={34} className="lens" />
                <line x1={xL + vPx} y1={Yc - hImg} x2={xL + vPx} y2={Yc + hImg} className="fv-sensor" />
                <text x={xL - dObj} y={Yc - hObj - 5} textAnchor="middle" className="tiny">object: {len(S.w / m)} wide</text>
                <text x={xL + vPx} y={Yc + Math.max(hImg, g ? g.hi : 0) + 12} textAnchor="middle" className="tiny">sensor {S.w} mm</text>
                <text x={xL + 8} y={Yc - 38} className="tiny">{fmt(angH, 3)}°</text>
                <text x={xL - 8} y={Yc + 50} textAnchor="end" className="tiny">f = {fmt(f)} mm</text>
              </svg>
              <figcaption>Horizontal field of view. Angles are true; the distances are compressed. The dashed outline is the {cmp === 'distance' ? '2f lens at the same distance: half the field, twice the magnification' : '2f lens framing the same area: it has to stand twice as far away'}. <span className="fig-kind">Thin-lens model.</span></figcaption>
            </figure>
            <FrameView wObj={S.w / m} hObj={S.h / m} />
          </div>
          <table className="calc-table">
            <thead><tr><th /><th>f</th><th>Distance</th><th>Field at the object</th><th>Angle (H)</th><th>Magnification</th></tr></thead>
            <tbody>
              <tr className="fn-answer"><td>This lens</td><td>{fmt(f)} mm</td><td>{len(s)}</td><td>{len(S.w / m)} × {len(S.h / m)}</td><td>{fmt(angH, 3)}°</td><td>{fmt(m, 3)}×</td></tr>
              <tr><td>2f, same distance</td><td>{fmt(f2)} mm</td><td>{len(s)}</td><td>{sameDist ? len(S.w / sameDist.m) : '—'}</td><td>{sameDist ? `${fmt(angleOfView(S.w, sameDist.v), 3)}°` : '—'}</td><td>{sameDist ? `${fmt(sameDist.m, 3)}×` : 'too close'}</td></tr>
              <tr><td>2f, same framing</td><td>{fmt(f2)} mm</td><td>{len(s2)}</td><td>{len(S.w / sameFrame.m)}</td><td>{fmt(angleOfView(S.w, sameFrame.v), 3)}°</td><td>{fmt(sameFrame.m, 3)}×</td></tr>
            </tbody>
          </table>
          <div className="inline-stats">
            <span>angle of view H × V (diagonal): {fmt(angH, 3)}° × {fmt(angV, 3)}° ({fmt(angD, 3)}°)</span>
            <span>lens-to-sensor distance v = {fmt(v)} mm ({fmt(v - f, 3)} mm of focusing extension)</span>
            <span>35 mm-equivalent focal length: {fmt(f * cropFactor(S))} mm (crop × {fmt(cropFactor(S), 3)})</span>
          </div>
        </>
      )}
      <p className="note">The field of view is set by the sensor size and the lens-to-sensor distance, which equals f when focused far away. <Kind k="exact" /> (paraxial; real wide-angle lenses with distortion differ slightly)</p>
    </div>
  );
}

/* ------------------------------------------------------------------ the spec table */

const OBJECTIVES = [
  { M: 4, na: 0.13, n: 1, wd: 17, imm: 'air' }, { M: 10, na: 0.3, n: 1, wd: 16, imm: 'air' }, { M: 20, na: 0.5, n: 1, wd: 2.1, imm: 'air' },
  { M: 16, na: 0.8, n: 1.333, wd: 3, imm: 'water dipping' }, { M: 25, na: 1.05, n: 1.333, wd: 2, imm: 'water' },
  { M: 40, na: 0.75, n: 1, wd: 0.66, imm: 'air' }, { M: 60, na: 1.4, n: 1.515, wd: 0.13, imm: 'oil' }, { M: 100, na: 1.45, n: 1.515, wd: 0.13, imm: 'oil' },
];

/** Everything first-order about a microscope objective on a camera (λ in µm, camera pixel and width in µm and mm). */
export function objectiveSpecs(M: number, na: number, n: number, lambda = 0.52, pixelUm = 6.5, sensorMm = 13.3) {
  const res = (0.61 * lambda) / na;
  return {
    fovUm: (sensorMm * 1000) / M, res, dof: microDof(lambda, n, na, M, pixelUm),
    pixelAtSample: pixelUm / M, nyquist: lambda / (4 * na), Nw: M / (2 * na),
    brightness: na ** 4 / (M * M), // epi-fluorescence image brightness ∝ NA⁴/M²
    fObj: 200 / M,
  };
}

export function SpecTable() {
  const [pix, setPix] = useState(6.5);
  const [M, setM] = useState(20);
  const [na, setNa] = useState(0.75);
  const [imm, setImm] = useState<'1' | '1.333' | '1.515'>('1');
  const n = Number(imm);
  const ref = objectiveSpecs(10, 0.3, 1, 0.52, pix).brightness;
  const row = (o: { M: number; na: number; n: number; wd?: number; imm: string }, mine = false) => {
    const s = objectiveSpecs(o.M, o.na, o.n, 0.52, pix);
    const ratio = s.pixelAtSample / s.nyquist;
    return (
      <tr key={`${o.M}-${o.na}-${mine}`} className={mine ? 'fn-answer' : ''}>
        <td>{mine ? 'yours: ' : ''}{o.M}× / {o.na} {o.imm !== 'air' ? `(${o.imm})` : ''}</td>
        <td>{o.wd !== undefined ? `${fmt(o.wd)} mm` : '—'}</td>
        <td>{fmt(s.fObj, 3)} mm</td>
        <td>{s.fovUm >= 1000 ? `${fmt(s.fovUm / 1000, 3)} mm` : `${fmt(s.fovUm, 3)} µm`}</td>
        <td>{fmt(s.res * 1000, 3)} nm</td>
        <td>{fmt(s.dof, 3)} µm</td>
        <td>{fmt(s.pixelAtSample * 1000, 3)} nm <span className={ratio > 1 ? 'bad' : 'good'}>{ratio > 1 ? `under ×${fmt(ratio, 2)}` : `✓ ${fmt(1 / ratio, 2)}× Nyquist`}</span></td>
        <td>f/{fmt(s.Nw, 3)}</td>
        <td>{fmt(s.brightness / ref, 3)}</td>
      </tr>
    );
  };
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Camera pixel size" value={pix} min={2} max={16} step={0.05} unit="µm" onChange={setPix} />
        <Slider label="Your objective: magnification" value={M} min={2} max={100} log unit="×" onChange={setM} />
        <Slider label="Your objective: NA" value={na} min={0.05} max={Math.min(1.49, n * 0.98)} step={0.01} onChange={setNa} />
      </div>
      <div className="row tight"><span className="small muted">Immersion medium</span>
        <Segmented small value={imm} onChange={(v) => { setImm(v); setNa(Math.min(na, Number(v) * 0.98)); }} options={[{ value: '1', label: 'air' }, { value: '1.333', label: 'water' }, { value: '1.515', label: 'oil' }]} />
      </div>
      <div className="table-scroll">
        <table className="calc-table spec-table">
          <thead><tr><th>Objective</th><th>Working distance (typical)</th><th>Focal length (200 mm tube)</th><th>Field on a 13.3 mm sensor</th><th>Resolution 0.61λ/NA</th><th>Depth of field</th><th>Pixel at the sample</th><th>Image-side f/# M/(2NA)</th><th>Brightness vs 10×/0.3</th></tr></thead>
          <tbody>
            {OBJECTIVES.map((o) => row(o))}
            {row({ M, na, n, imm: imm === '1' ? 'air' : imm === '1.333' ? 'water' : 'oil' }, true)}
          </tbody>
        </table>
      </div>
      <p className="note">λ = 520 nm (GFP emission). Working distances are typical catalog values for each class; the rest is computed. Brightness is for epi-fluorescence, ∝ NA⁴/M² (Chapter {chNum('microscopy')}). <Kind k="exact" /> for the formulas, typical values for the working distances.</p>
    </div>
  );
}
