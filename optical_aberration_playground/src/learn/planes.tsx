/**
 * Figures and animations for the apertures chapter: the meridional (tangential) and sagittal planes in 3D, with
 * the two line foci of astigmatism; a magnification lab (lateral, longitudinal, angular) with a
 * wiggling object; radial versus tangential magnification under distortion; an afocal telescope;
 * and a compact summary figure. Physics in planesLogic.ts.
 */
import { useRef, useState, type ReactNode } from 'react';
import { Segmented, Slider, Toggle } from '../ui/controls';
import { fmt } from '../viz/format';
import { useLoop } from './games/common';
import { useReducedMotion } from './lenses';
import { distortPoint, distortionMagnifications, imageDistance, magnifications, magnifyingPower, telescope } from './planesLogic';

const TAN = '#2f6fdb', SAG = '#e07a1f', CHIEF = 'var(--fg)';
const pts = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function Fig({ w, h, label, caption, children, wide }: { w: number; h: number; label: string; caption?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <figure className={`pl-fig ${wide ? 'pl-wide' : ''}`}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>{children}</svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

function Play({ on, set, reduce }: { on: boolean; set: (v: boolean) => void; reduce: boolean }) {
  return <button className="btn" onClick={() => set(!on)} title={reduce && !on ? 'Your system asks for reduced motion; press to play anyway' : undefined}>{on ? '❚❚ Pause' : '▶ Play'}</button>;
}

/* ------------------------------------------------------------------ 1. meridional and sagittal planes */

type Show = 'both' | 'meridional' | 'sagittal';

/**
 * A lens seen in perspective with an off-axis object point. The meridional plane contains the axis
 * and the object point and turns with it; the sagittal plane contains the chief ray and is
 * perpendicular to the meridional one. With astigmatism the two fans focus at different distances
 * and each focus is a line.
 */
export function PlanesAnim() {
  const reduce = useReducedMotion();
  const [phi, setPhi] = useState(35);
  const [playing, setPlaying] = useState(!reduce);
  const [show, setShow] = useState<Show>('both');
  const [astig, setAstig] = useState(false);
  const [field, setField] = useState(0.8);
  useLoop(playing, (dt) => setPhi((p) => (p + dt * 25) % 360));
  const W = 700, H = 300;
  // 3D: x along the optical axis, (y, z) transverse; oblique projection
  const cx = 275, cy = 150, k = 0.42, ca = Math.cos(Math.PI / 6), sa = Math.sin(Math.PI / 6);
  const P = (x: number, y: number, z: number): [number, number] => [cx + x + k * z * ca, cy - y - k * z * sa];
  const R = 62, L = 200, Lp = 230, hObj = 70 * field;
  const ph = (phi * Math.PI) / 180, d = [Math.cos(ph), Math.sin(ph)], e = [-Math.sin(ph), Math.cos(ph)];
  const obj: [number, number, number] = [-L, hObj * d[0], hObj * d[1]];
  const m = -Lp / L;
  const img: [number, number, number] = [Lp, m * hObj * d[0], m * hObj * d[1]];
  const dT = astig ? -34 : 0, dS = astig ? 26 : 0; // focus shifts along the chief ray (in x)
  const onChief = (x: number): [number, number, number] => [x, (img[1] * x) / Lp, (img[2] * x) / Lp];
  const fT = onChief(Lp + dT), fS = onChief(Lp + dS);
  const xEnd = Lp + 70;
  const fan = (dir: number[], focus: [number, number, number]) => [-1, -0.5, 0, 0.5, 1].map((r) => {
    const lp: [number, number, number] = [0, r * R * dir[0], r * R * dir[1]];
    const t = (xEnd - 0) / (focus[0] - 0);
    const end: [number, number, number] = [xEnd, lp[1] + (focus[1] - lp[1]) * t, lp[2] + (focus[2] - lp[2]) * t];
    return [P(...obj), P(...lp), P(...end)] as [number, number][];
  });
  const ring = Array.from({ length: 49 }, (_, i) => { const t = (i / 48) * 2 * Math.PI; return P(0, R * Math.cos(t), R * Math.sin(t)); });
  const xa = -L - 30, xb = xEnd;
  const merid = [P(xa, (R + 25) * d[0], (R + 25) * d[1]), P(xb, (R + 25) * d[0], (R + 25) * d[1]), P(xb, -(R + 25) * d[0], -(R + 25) * d[1]), P(xa, -(R + 25) * d[0], -(R + 25) * d[1])];
  const sagW = R + 18;
  const c1 = onChief(xEnd);
  // chief ray line through the object point and lens center, extended both ways
  const chiefA = obj, chiefB = onChief(xEnd);
  const sagQuad = [P(obj[0] - 20, obj[1] + sagW * e[0], obj[2] + sagW * e[1]), P(c1[0], c1[1] + sagW * e[0], c1[2] + sagW * e[1]), P(c1[0], c1[1] - sagW * e[0], c1[2] - sagW * e[1]), P(obj[0] - 20, obj[1] - sagW * e[0], obj[2] - sagW * e[1])];
  // line foci (astigmatism): at the T focus the sagittal rays are still spread, along e; at the S focus the tangential rays are spread, along d
  const spreadAt = (x: number, focusX: number) => R * Math.abs(1 - x / focusX);
  const lineT = spreadAt(fT[0], fS[0]), lineS = spreadAt(fS[0], fT[0]);
  const showM = show !== 'sagittal', showS = show !== 'meridional';
  // inset: looking along the axis
  const ix = 640, iy = 120, ir = 42;
  return (
    <div className="demo">
      <div className="row tight">
        <Play on={playing} set={setPlaying} reduce={reduce} />
        <Segmented value={show} onChange={setShow} options={[{ value: 'both', label: 'both planes' }, { value: 'meridional', label: 'meridional (tangential)' }, { value: 'sagittal', label: 'sagittal' }]} />
        <Toggle label="add astigmatism" value={astig} onChange={setAstig} />
      </div>
      <div className="cols cols-2">
        <Slider label="Object point direction around the axis" value={Math.round(phi)} min={0} max={359} step={1} unit="°" onChange={(v) => { setPlaying(false); setPhi(v); }} />
        <Slider label="Field height (0 = on axis)" value={field} min={0} max={1} step={0.01} onChange={setField} />
      </div>
      <Fig wide w={W} h={H} label="Lens in perspective with the meridional and sagittal planes of an off-axis object point"
        caption={<>The <b style={{ color: TAN }}>meridional plane</b> contains the optical axis and the object point, so it turns as the point moves around the axis. The <b style={{ color: SAG }}>sagittal plane</b> contains the chief ray and is perpendicular to the meridional plane. {field < 0.02 ? 'On axis every plane through the axis is meridional: there is no preferred direction, and the two fans behave the same.' : astig ? 'With astigmatism the tangential fan focuses first, to a line perpendicular to the meridional plane; the sagittal fan focuses later, to a line pointing at the axis (radial).' : 'Without aberrations both fans meet at the same image point.'}</>}>
        <line x1={P(-L - 40, 0, 0)[0]} y1={P(-L - 40, 0, 0)[1]} x2={P(xEnd + 10, 0, 0)[0]} y2={P(xEnd + 10, 0, 0)[1]} className="pl-axis" />
        <text x={P(-L - 40, 0, 0)[0]} y={P(-L - 40, 0, 0)[1] + 12} className="pl-tiny">optical axis</text>
        {showM && <polygon points={pts(merid)} fill={TAN} opacity={0.1} stroke={TAN} strokeOpacity={0.4} />}
        {showS && field > 0.02 && <polygon points={pts(sagQuad)} fill={SAG} opacity={0.1} stroke={SAG} strokeOpacity={0.4} />}
        <polygon points={pts(ring)} className="pl-lens" />
        {showM && fan(d, fT).map((r, i) => <polyline key={`t${i}`} points={pts(r)} fill="none" stroke={TAN} strokeWidth={1.3} opacity={0.85} />)}
        {showS && fan(e, fS).map((r, i) => <polyline key={`s${i}`} points={pts(r)} fill="none" stroke={SAG} strokeWidth={1.3} opacity={0.85} />)}
        <line x1={P(...chiefA)[0]} y1={P(...chiefA)[1]} x2={P(...chiefB)[0]} y2={P(...chiefB)[1]} stroke={CHIEF} strokeWidth={1.4} strokeDasharray="5 3" />
        <circle cx={P(...obj)[0]} cy={P(...obj)[1]} r={4} fill="var(--fg)" />
        <text x={P(...obj)[0] - 6} y={P(...obj)[1] - 8} textAnchor="end" className="pl-small">object point</text>
        {astig && field > 0.02 ? <>
          {showM && <line x1={P(fT[0], fT[1] + lineT * e[0], fT[2] + lineT * e[1])[0]} y1={P(fT[0], fT[1] + lineT * e[0], fT[2] + lineT * e[1])[1]} x2={P(fT[0], fT[1] - lineT * e[0], fT[2] - lineT * e[1])[0]} y2={P(fT[0], fT[1] - lineT * e[0], fT[2] - lineT * e[1])[1]} stroke={TAN} strokeWidth={4} strokeLinecap="round" />}
          {showS && <line x1={P(fS[0], fS[1] + lineS * d[0], fS[2] + lineS * d[1])[0]} y1={P(fS[0], fS[1] + lineS * d[0], fS[2] + lineS * d[1])[1]} x2={P(fS[0], fS[1] - lineS * d[0], fS[2] - lineS * d[1])[0]} y2={P(fS[0], fS[1] - lineS * d[0], fS[2] - lineS * d[1])[1]} stroke={SAG} strokeWidth={4} strokeLinecap="round" />}
          {showM && <text x={P(...fT)[0] - 4} y={P(...fT)[1] + 26} textAnchor="end" className="pl-small" fill={TAN}>T focus</text>}
          {showS && <text x={P(...fS)[0] + 6} y={P(...fS)[1] + 26} className="pl-small" fill={SAG}>S focus</text>}
        </> : <circle cx={P(...img)[0]} cy={P(...img)[1]} r={3.5} fill="var(--fg)" />}
        <text x={P(0, R, 0)[0]} y={P(0, R, 0)[1] - 8} textAnchor="middle" className="pl-tiny">lens (stop)</text>
        {/* inset: view along the axis */}
        <g>
          <circle cx={ix} cy={iy} r={ir} className="pl-inset" />
          <text x={ix} y={iy - ir - 6} textAnchor="middle" className="pl-tiny">looking along the axis</text>
          {showM && <line x1={ix - ir * d[0]} y1={iy + ir * d[1]} x2={ix + ir * d[0]} y2={iy - ir * d[1]} stroke={TAN} strokeWidth={2.5} />}
          {showS && field > 0.02 && <line x1={ix - ir * e[0]} y1={iy + ir * e[1]} x2={ix + ir * e[0]} y2={iy - ir * e[1]} stroke={SAG} strokeWidth={2.5} />}
          <circle cx={ix} cy={iy} r={2} fill="var(--muted)" />
          <circle cx={ix + ir * 0.75 * field * d[0]} cy={iy - ir * 0.75 * field * d[1]} r={4} fill="var(--fg)" />
          <text x={ix} y={iy + ir + 13} textAnchor="middle" className="pl-tiny">dot: object point</text>
          <text x={ix} y={iy + ir + 24} textAnchor="middle" className="pl-tiny">lines: the two planes</text>
        </g>
      </Fig>
    </div>
  );
}

/* ------------------------------------------------------------------ 2. magnification lab */

type Preset = 'camera' | 'macro' | 'unit' | 'microscope' | 'magnifier';
const PRESETS: { value: Preset; label: string; s: number; note: string }[] = [
  { value: 'camera', label: 'camera (far object)', s: 12, note: 'A camera images a distant scene onto a small sensor: m is small, so the longitudinal magnification m² is tiny. A whole room of depth squeezes into a fraction of a millimeter at the sensor, which is why a camera focused at a few meters keeps a deep range sharp, and why focusing the lens needs only a small movement.' },
  { value: 'unit', label: '1 : 1 (s = 2f)', s: 2, note: 'At s = 2f the image is the same size and inverted (m = −1): lateral, longitudinal and angular magnifications all have magnitude 1. A small box keeps its proportions.' },
  { value: 'macro', label: 'macro (m ≈ −3)', s: 1.33, note: 'Beyond 1 : 1 the image grows faster along the axis than sideways: a 1 mm deep insect becomes about 9 mm deep at the sensor while it is only 3× bigger across. That is the very shallow depth of field of macro photography.' },
  { value: 'microscope', label: 'microscope objective (m = −20)', s: 1.05, note: 'An objective magnifies laterally by 20, so axially by 400: move the sample 1 µm and the image moves 0.4 mm. Depth in the sample is stretched enormously at the image, which is why a camera sees only a thin optical section, and why refocusing the sample by micrometers is enough.' },
  { value: 'magnifier', label: 'magnifier (s < f)', s: 0.6, note: 'Inside the focal length the image is virtual (on the object side), upright and enlarged. Magnifying glasses and eyepieces work this way; for them the useful number is the magnifying power, 250 mm / f.' },
];

export function MagnificationLab() {
  const reduce = useReducedMotion();
  const [preset, setPreset] = useState<Preset>('unit');
  const [sRel, setSRel] = useState(2);
  const [wiggle, setWiggle] = useState(false);
  const t = useRef(0);
  const [dzNow, setDzNow] = useState(0);
  useLoop(wiggle, (dt) => { t.current += dt; setDzNow(Math.sin(t.current * 2.2)); });
  const f = 1, s0 = sRel;
  const r0 = magnifications(s0, f);
  // keep the image depth and the image wiggle inside the figure: shrink the object depth when m² is large
  const fit = Math.max(0.05, Math.min(Math.abs(r0.sp), 30));
  const dz = Math.min(0.12, (0.35 * fit) / r0.longitudinal);
  const amp = Math.min(0.04 * Math.min(1, Math.abs(s0 - f) / 0.2), (0.15 * fit) / r0.longitudinal); // object wiggle amplitude (units of f)
  const s = s0 - (wiggle ? amp * dzNow : 0);
  const r = magnifications(s, f);
  const sp = r.sp, virt = sp < 0;
  const W = 560, H = 250, cy = 125;
  // horizontal scale: object (left) and image (right or virtual left) both visible
  const left = Math.max(s0 + 0.15, virt ? -r0.sp + 0.2 : 0), right = virt ? 0.6 : Math.min(r0.sp, 30) + (r0.longitudinal * dz) / 2 + 0.4;
  const sx = (W - 40) / (left + right), ox = 20 + left * sx;
  const X = (z: number) => ox + z * sx;
  // object: a small box of height h and depth dz (in f units)
  const h = 0.35;
  const hImg = r.lateral * h, dzImg = r.longitudinal * dz;
  const vmax = Math.max(h, Math.abs(r0.lateral * h));
  const sy = Math.min(95 / vmax, 260);
  const Y = (y: number) => cy - y * sy;
  const objBox = { x0: X(-s - dz / 2), x1: X(-s + dz / 2), y: Y(h) };
  const imgZ = sp; // image of the box center
  const imgBox = { x0: X(imgZ - dzImg / 2), x1: X(imgZ + dzImg / 2), yTop: Y(hImg) };
  // marginal ray from the axial object point to the lens edge
  const yl = 0.55 * (95 / sy) * 0.9;
  const p = PRESETS.find((q) => q.value === preset);
  const fmtx = (v: number) => (Math.abs(v) >= 1000 || (Math.abs(v) < 0.01 && v !== 0) ? v.toExponential(1) : fmt(v, 3));
  return (
    <div className="demo">
      <div className="row tight"><Segmented value={preset} onChange={(v) => { setPreset(v); setSRel(PRESETS.find((q) => q.value === v)!.s); }} options={PRESETS.map((q) => ({ value: q.value, label: q.label }))} /></div>
      <div className="row tight">
        <div style={{ flex: '1 1 300px' }}><Slider label="Object distance s (in focal lengths)" value={sRel} min={0.3} max={15} step={0.01} log onChange={(v) => { setSRel(v); }} /></div>
        <button className="btn" onClick={() => setWiggle(!wiggle)} title={reduce && !wiggle ? 'Your system asks for reduced motion; press to play anyway' : undefined}>{wiggle ? '❚❚ Stop' : '▶ Wiggle the object along the axis'}</button>
      </div>
      <Fig wide w={W} h={H} label="Thin lens forming the image of a small box: lateral size scales by m, depth by m squared">
        <line x1={10} x2={W - 10} y1={cy} y2={cy} className="pl-axis" />
        <path d={`M${X(0)},${cy - 110} Q${X(0) + 9},${cy} ${X(0)},${cy + 110} Q${X(0) - 9},${cy} ${X(0)},${cy - 110}`} className="pl-lens" />
        {[-1, 1].map((sgn) => <g key={sgn}><circle cx={X(sgn * f)} cy={cy} r={2.5} fill="var(--muted)" /><text x={X(sgn * f)} y={cy + 13} textAnchor="middle" className="pl-tiny">{sgn < 0 ? 'F' : 'F′'}</text></g>)}
        {/* object box */}
        <rect x={objBox.x0} y={objBox.y} width={Math.max(1.5, objBox.x1 - objBox.x0)} height={cy - objBox.y} className="pl-obj" />
        <text x={(objBox.x0 + objBox.x1) / 2} y={objBox.y - 6} textAnchor="middle" className="pl-small">object</text>
        {/* image box (inverted if m < 0) */}
        {Number.isFinite(sp) && <>
          <rect x={Math.min(imgBox.x0, imgBox.x1)} y={Math.min(cy, imgBox.yTop)} width={Math.max(1.5, Math.abs(imgBox.x1 - imgBox.x0))} height={Math.max(1, Math.abs(cy - imgBox.yTop))} className={`pl-img ${virt ? 'virt' : ''}`} />
          <text x={Math.max(130, Math.min(X(imgZ), W - 150))} y={hImg < 0 ? imgBox.yTop + 14 : cy + 24} textAnchor="middle" className="pl-small">{virt ? 'virtual image' : 'image'}: {fmtx(Math.abs(r0.lateral))}× taller, {fmtx(r0.longitudinal)}× deeper</text>
        </>}
        {/* marginal ray and angles */}
        <polyline points={pts([[X(-s), cy], [X(0), Y(yl)], virt ? [X(0) + 60, Y(yl + (60 / sx) * (yl / -sp))] : [X(sp), cy]])} fill="none" stroke={TAN} strokeWidth={1.2} />
        {virt && <line x1={X(0)} y1={Y(yl)} x2={X(sp)} y2={cy} stroke={TAN} strokeDasharray="3 3" strokeWidth={1} />}
        <text x={X(-s) + 16} y={cy - 4} className="pl-tiny" fill={TAN}>u</text>
        {!virt && <text x={X(sp) - 18} y={cy - 4} className="pl-tiny" fill={TAN}>u′</text>}
        <text x={10} y={16} className="pl-tiny">heights drawn ×{fmt(sy / sx, 2)} relative to distances · box depth (along the axis) {fmtx(dz)} f · height (across it) {h} f</text>
      </Fig>
      <table className="calc-table">
        <tbody>
          <tr><td><b>Lateral</b> (= transverse) m = h′/h = −s′/s</td><td><b>{fmtx(r0.lateral)}</b></td><td className="muted">sizes across the axis: the box is {fmt(Math.abs(r0.lateral), 3)}× {Math.abs(r0.lateral) >= 1 ? 'taller' : 'as tall'}{r0.lateral < 0 ? ', inverted' : ', upright'}</td></tr>
          <tr><td><b>Longitudinal</b> (= axial) dz′/dz = m²</td><td><b>{fmtx(r0.longitudinal)}</b></td><td className="muted">depths along the axis: the box is {fmtx(r0.longitudinal)}× deeper; always positive (object and image move the same way)</td></tr>
          <tr><td><b>Angular</b> u′/u = 1/m</td><td><b>{fmtx(r0.angular)}</b></td><td className="muted">ray angles at the axial points: m × (1/m) = 1, the Lagrange invariant at work</td></tr>
          <tr><td>Image distance s′</td><td>{Number.isFinite(r0.sp) ? `${fmtx(r0.sp)} f` : '∞'}</td><td className="muted">{wiggle ? `object moving ±${fmt(amp, 2)} f → image moving about ±${fmtx(amp * r0.longitudinal)} f` : 'press “Wiggle” to move the object along the axis'}</td></tr>
        </tbody>
      </table>
      {p && Math.abs(sRel - p.s) < 1e-6 && <p className="pl-story">{p.note}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ 3. radial versus tangential magnification */

export function RadialTangentialFig() {
  const [D, setD] = useState(-0.12);
  const W = 520, H = 250, S = 105, gx = 130, gy = 125;
  const grid: [number, number][][] = [];
  for (let i = -4; i <= 4; i++) {
    const a: [number, number][] = [], b: [number, number][] = [];
    for (let j = -20; j <= 20; j++) { a.push([i / 4, j / 20]); b.push([j / 20, i / 4]); }
    grid.push(a, b);
  }
  const map = (cx: number, [x, y]: [number, number], dd: number): [number, number] => { const [u, v] = distortPoint(x / Math.SQRT2 * 1.4, y / Math.SQRT2 * 1.4, dd); return [cx + (u * S) / 1.4, gy - (v * S) / 1.4]; };
  const sq = (cx: number, dd: number) => { const c = 0.7, w = 0.12; const corners: [number, number][] = [[c - w, -w], [c + w, -w], [c + w, w], [c - w, w]]; const out: [number, number][] = []; for (let k = 0; k < 4; k++) { const [a0, b0] = corners[k], [a1, b1] = corners[(k + 1) % 4]; for (let t = 0; t <= 8; t++) out.push(map(cx, [a0 + ((a1 - a0) * t) / 8, b0 + ((b1 - b0) * t) / 8], dd)); } return out; };
  const mags = distortionMagnifications(D, 0.7);
  return (
    <div className="demo">
      <Slider label="Distortion at full field (− barrel, + pincushion)" value={Math.round(D * 100)} min={-25} max={25} step={1} unit="%" onChange={(v) => setD(v / 100)} />
      <Fig wide w={W} h={H} label="A square grid and a small square imaged without and with distortion">
        {[[gx, 0, 'no distortion'], [W - gx, D, D < 0 ? 'barrel distortion' : D > 0 ? 'pincushion distortion' : 'no distortion']].map(([cx, dd, lab]) => (
          <g key={String(lab) + cx}>
            {grid.map((l, i) => <polyline key={i} points={pts(l.map((p) => map(cx as number, p, dd as number)))} className="pl-grid" />)}
            <polygon points={pts(sq(cx as number, dd as number))} fill={SAG} opacity={0.75} />
            <text x={cx as number} y={H - 6} textAnchor="middle" className="pl-small">{lab as string}</text>
          </g>
        ))}
        <text x={W / 2} y={16} textAnchor="middle" className="pl-tiny">the orange square sits at 70% of the field, on the horizontal axis</text>
      </Fig>
      <table className="calc-table">
        <tbody>
          <tr><td><b>Tangential</b> magnification (around the axis) h′/h</td><td><b>{fmt(mags.tangential, 3)} m</b></td><td className="muted">sets the square's height (the direction around the center)</td></tr>
          <tr><td><b>Radial</b> magnification (along the radius) dh′/dh</td><td><b>{fmt(mags.radial, 3)} m</b></td><td className="muted">sets its width (the direction pointing at the center); it changes three times faster with field</td></tr>
        </tbody>
      </table>
      <p className="note">{Math.abs(D) < 0.005 ? 'Without distortion the two are equal and equal to the lateral magnification: small shapes keep their proportions everywhere.' : D < 0 ? 'Barrel distortion: the radial magnification drops faster than the tangential one, so shapes near the edge are squashed toward the center (the fisheye look).' : 'Pincushion distortion: the radial magnification grows faster, so shapes near the edge are stretched outward.'} The lateral magnification m is the value both share on the axis.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 4. afocal telescope / beam expander */

export function TelescopeFig() {
  const [kind, setKind] = useState<'binocular' | 'expander'>('binocular');
  const [theta, setTheta] = useState(1);
  const f1 = kind === 'binocular' ? 160 : 40, f2 = kind === 'binocular' ? 20 : 200;
  const tl = telescope(f1, f2);
  const W = 560, H = 200, cy = 100, scale = (W - 120) / (f1 + f2), x1 = 60, x2 = x1 + f1 * scale;
  const D = kind === 'binocular' ? 70 : 22, th = (theta * Math.PI) / 180;
  const thOut = Math.atan(Math.tan(th) * Math.abs(tl.angular)) * Math.sign(tl.angular);
  const rays = [-1, -0.5, 0, 0.5, 1].map((r) => {
    const yIn = (r * D) / 2;
    const yF = f1 * scale * Math.tan(th); // height in the shared focal plane (same for all parallel rays)
    const fx = x1 + f1 * scale;
    const yEye = yF + ((yF - yIn) / (f1 * scale)) * (f2 * scale);
    const x0 = 10, y0 = yIn - (x1 - x0) * Math.tan(th);
    const xe = W - 10, ye = yEye + (xe - x2) * Math.tan(-thOut) * -1;
    return [[x0, cy - y0], [x1, cy - yIn], [fx, cy - yF], [x2, cy - yEye], [xe, cy - ye]] as [number, number][];
  });
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented value={kind} onChange={setKind} options={[{ value: 'binocular', label: 'telescope / binocular (8×)' }, { value: 'expander', label: 'laser beam expander (5×)' }]} />
      </div>
      <Slider label="Angle of the incoming light" value={theta} min={-4} max={4} step={0.1} unit="°" onChange={setTheta} />
      <Fig wide w={W} h={H} label="Afocal telescope: two lenses separated by the sum of their focal lengths">
        <line x1={6} x2={W - 6} y1={cy} y2={cy} className="pl-axis" />
        {[[x1, D / 2 + 14, `f₁ = ${f1}`], [x2, Math.max(D * tl.beam, 14) / 2 + 14, `f₂ = ${f2}`]].map(([x, hh, lab]) => (
          <g key={String(lab)}><path d={`M${x},${cy - (hh as number)} Q${(x as number) + 7},${cy} ${x},${cy + (hh as number)} Q${(x as number) - 7},${cy} ${x},${cy - (hh as number)}`} className="pl-lens" /><text x={x as number} y={cy - (hh as number) - 5} textAnchor="middle" className="pl-tiny">{lab as string} mm</text></g>
        ))}
        {rays.map((r, i) => <polyline key={i} points={pts(r)} fill="none" stroke={TAN} strokeWidth={1.2} opacity={0.85} />)}
        <circle cx={rays[0][2][0]} cy={rays[0][2][1]} r={3} fill={SAG} />
        <text x={rays[0][2][0]} y={cy + Math.max(D, D * tl.beam) / 2 + 26} textAnchor="middle" className="pl-tiny">shared focal plane</text>
        <text x={10} y={H - 8} className="pl-tiny">in: beam Ø {D} at {fmt(theta, 2)}°</text>
        <text x={W - 10} y={H - 8} textAnchor="end" className="pl-tiny">out: Ø {fmt(D * tl.beam, 3)} at {fmt((thOut * 180) / Math.PI, 3)}°</text>
      </Fig>
      <table className="calc-table">
        <tbody>
          <tr><td><b>Angular</b> magnification θ′/θ = −f₁/f₂</td><td><b>{fmt(tl.angular, 3)}</b></td><td className="muted">{kind === 'binocular' ? 'what a telescope is rated by: an 8× binocular makes the angle between two stars 8× larger' : 'the beam leaves 5× less divergent (and its pointing errors 5× smaller)'}</td></tr>
          <tr><td>Beam diameter ratio D′/D = f₂/f₁</td><td><b>{fmt(tl.beam, 3)}</b></td><td className="muted">the lateral magnification of the beam; their product is −1, so one cannot grow without the other shrinking</td></tr>
        </tbody>
      </table>
      <p className="note">A telescope has no lateral magnification for objects at infinity (the image is at infinity too), so it is rated by angle. A simple magnifier is rated by its magnifying power, 250 mm / f: a {fmt(25)} mm loupe is {fmt(magnifyingPower(25))}×.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ 5. summary figure (glossary and confusions) */

export function MagnificationTypesFig() {
  const W = 360, H = 150, cy = 92, lx = 150;
  const sp = imageDistance(1.5, 1); // 3 f
  const sx = 40, X = (z: number) => lx + z * sx;
  const h = 0.5, dz = 0.25, m = -sp / 1.5;
  return (
    <figure className="pl-fig">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Object box and its image: height scales by m, depth by m squared, ray angle by 1 over m">
        <line x1={6} x2={W - 6} y1={cy} y2={cy} className="pl-axis" />
        <path d={`M${X(0)},${cy - 58} Q${X(0) + 6},${cy} ${X(0)},${cy + 58} Q${X(0) - 6},${cy} ${X(0)},${cy - 58}`} className="pl-lens" />
        <rect x={X(-1.5 - dz / 2)} y={cy - h * 40} width={dz * sx} height={h * 40} className="pl-obj" />
        <rect x={X(sp - (m * m * dz) / 2)} y={cy} width={m * m * dz * sx} height={-m * h * 40} className="pl-img" />
        <polyline points={pts([[X(-1.5), cy], [X(0), cy - 40], [X(sp), cy]])} fill="none" stroke={TAN} strokeWidth={1.1} />
        <text x={X(-1.5)} y={cy - h * 40 - 6} textAnchor="middle" className="pl-small">h, Δz</text>
        <text x={X(sp)} y={cy - m * h * 40 + 13} textAnchor="middle" className="pl-small">m·h, m²·Δz</text>
        <text x={X(-1.5) + 18} y={cy - 3} className="pl-tiny" fill={TAN}>u</text>
        <text x={X(sp) - 28} y={cy - 3} className="pl-tiny" fill={TAN}>u′ = u/m</text>
        <text x={8} y={14} className="pl-tiny">m = −2: twice as tall, four times as deep, half the angle</text>
      </svg>
      <figcaption>Lateral magnification m scales sizes across the axis, longitudinal magnification m² scales depths along it, and angular magnification 1/m scales ray angles. Schematic; thin lens in air.</figcaption>
    </figure>
  );
}
