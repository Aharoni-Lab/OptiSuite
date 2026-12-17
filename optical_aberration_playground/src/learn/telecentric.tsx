/**
 * Telecentricity, made visible. One thin lens (focal length F) and an aperture stop that can sit in
 * front of the lens (p < 0) or behind it (p > 0). Every ray is traced from an object point through a
 * chosen point of the stop, so the chief ray (through the stop center) and the edge rays follow for any
 * stop position. Where the chief rays are parallel to the axis in object space, magnification does not
 * depend on object distance (object-side telecentric: stop at the back focal point); where they are
 * parallel in image space, it does not depend on sensor position (image-side: stop at the front focal point).
 */
import { useState } from 'react';
import { Kind, Segmented, Slider } from '../ui/controls';

export const TF = 60; // focal length (drawing units)
const Z_NEAR = 110, Z_FAR = 170, H = 20;

export interface TRay { xs: number[]; ys: number[] }
/**
 * Ray from an object point (distance z in front of the lens, height h) through height `a` in the stop
 * at position p (p > 0 behind the lens, p < 0 in front). Returns the slope before the lens, the height
 * at the lens and the slope after it.
 */
export function rayThroughStop(z: number, h: number, p: number, a: number, f = TF) {
  let u: number;
  if (p < 0) u = (a - h) / (z + p); // straight line to the stop at x = p (requires z > −p)
  else u = (a - h * (1 - p / f)) / (z * (1 - p / f) + p); // refracted at the lens, then through x = p
  const yl = h + u * z;
  return { u, yl, u2: u - yl / f };
}
/** Height at x (> 0, behind the lens) of the ray through stop height a. */
export const heightAt = (z: number, h: number, p: number, a: number, x: number, f = TF) => { const r = rayThroughStop(z, h, p, a, f); return r.yl + r.u2 * x; };
/** Paraxial image distance of an object at z. */
export const imageDist = (z: number, f = TF) => (z * f) / (z - f);

/** Where the entrance pupil is (x coordinate; −Infinity/+Infinity when at infinity). */
export function entrancePupil(p: number, f = TF) {
  if (p <= 0) return p;
  if (Math.abs(p - f) < 1e-6) return Infinity;
  return -(p * f) / (p - f); // image of the stop seen from the object side: real in front (p > f) or virtual behind (p < f)
}
/** Where the exit pupil is (x coordinate behind the lens; Infinity when at infinity). */
export function exitPupil(p: number, f = TF) {
  if (p >= 0) return p;
  const d = -p;
  if (Math.abs(d - f) < 1e-6) return Infinity;
  return (d * f) / (d - f);
}

/** Apparent size (chief-ray height at the sensor) of the far object relative to the near one. */
export function sizeRatio(p: number, sensorX: number, f = TF) {
  return heightAt(Z_FAR, H, p, 0, sensorX, f) / heightAt(Z_NEAR, H, p, 0, sensorX, f);
}

type Kind_ = 'ento' | 'object' | 'hyper' | 'image';
const PRESETS: { value: Kind_; label: string; p: number }[] = [
  { value: 'ento', label: 'Ordinary lens', p: 0 },
  { value: 'object', label: 'Object-side telecentric', p: TF },
  { value: 'hyper', label: 'Hypercentric', p: 1.18 * TF },
  { value: 'image', label: 'Image-side telecentric', p: -TF },
];
export function classify(p: number, f = TF): { name: string; cls: string } {
  if (Math.abs(p - f) < 2) return { name: 'object-side telecentric: entrance pupil at infinity', cls: 'ok' };
  if (Math.abs(p + f) < 2) return { name: 'image-side telecentric: exit pupil at infinity', cls: 'ok' };
  if (p > f) return { name: 'hypercentric: entrance pupil in front of the objects', cls: 'warn' };
  return { name: 'entocentric (ordinary perspective)', cls: '' };
}

const LX = 190; // lens x position in the drawing
const OBJ_COLORS = ['#2f6fdb', '#d9532c'];

export function TelecentricLab({ compact = false }: { compact?: boolean }) {
  const [p, setP] = useState(0);
  const [shift, setShift] = useState(0);
  const preset = PRESETS.find((q) => Math.abs(q.p - p) < 1e-6)?.value ?? '';
  const sensor = imageDist(Z_NEAR) + shift;
  const a = 7; // stop half-opening
  const kind = classify(p);
  const ratio = sizeRatio(p, sensor);
  // sensitivity: % change of image size for a 1% change of object distance, and for 1 unit of sensor shift
  const dz = (heightAt(Z_NEAR * 1.01, H, p, 0, sensor) / heightAt(Z_NEAR, H, p, 0, sensor) - 1) * 100;
  const ds = (heightAt(Z_NEAR, H, p, 0, sensor + 5) / heightAt(Z_NEAR, H, p, 0, sensor) - 1) * 100;
  const X = (x: number) => LX + x, Y = (y: number) => 95 - y * 1.6;
  const ep = entrancePupil(p), xp = exitPupil(p);
  const rays = [Z_NEAR, Z_FAR].map((z, k) => {
    const pts = (s: number) => {
      const r = rayThroughStop(z, H, p, s);
      const xEnd = Math.max(sensor, 150) + 8;
      return [[-z, H], [0, r.yl], [xEnd, r.yl + r.u2 * xEnd]] as [number, number][];
    };
    return { k, z, chief: pts(0), edges: [pts(a), pts(-a)], hs: heightAt(z, H, p, 0, sensor), blur: [heightAt(z, H, p, a, sensor), heightAt(z, H, p, -a, sensor)] };
  });
  const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const fmtPupil = (v: number, side: 'object' | 'image') => !isFinite(v) ? 'at infinity' : side === 'object'
    ? (v < -1 ? `${(-v / TF).toFixed(1)} f in front of the lens` : v > 1 ? `virtual, ${(v / TF).toFixed(1)} f behind the lens` : 'at the lens')
    : (v > 1 ? `${(v / TF).toFixed(1)} f behind the lens` : v < -1 ? `virtual, ${(-v / TF).toFixed(1)} f in front` : 'at the lens');

  // camera view: a hollow tube (rims at Z_NEAR and Z_FAR, radius R) and two identical plates
  const R = 14, s0 = 1.9 / Math.abs(heightAt(Z_NEAR, 1, p, 0, sensor) || 1);
  const rim = (z: number) => Math.abs(heightAt(z, R, p, 0, sensor)) * s0;
  const rN = rim(Z_NEAR), rF = rim(Z_FAR);
  const wall = rF < rN - 0.5 ? 'inner wall visible: perspective' : rF > rN + 0.5 ? 'outer wall visible: you see around the object' : 'walls invisible: only the end face';
  const plate = (z: number) => Math.abs(heightAt(z, 8, p, 0, sensor)) * s0;

  return (
    <div className={`demo tele${compact ? ' compact' : ''}`}>
      <div className="row tight">
        <Segmented small value={preset as Kind_} onChange={(v) => { setP(PRESETS.find((q) => q.value === v)!.p); }} options={PRESETS.map((q) => ({ value: q.value, label: q.label }))} />
      </div>
      <div className="cols cols-2">
        <Slider label="Aperture stop position (− in front of the lens, + behind)" value={p / TF} min={-1.4} max={1.5} step={0.01} unit="f" onChange={(v) => setP(Math.abs(v - 1) < 0.02 ? TF : Math.abs(v + 1) < 0.02 ? -TF : Math.abs(v) < 0.02 ? 0 : v * TF)} />
        {!compact && <Slider label="Sensor shift (defocus)" value={shift} min={-20} max={20} step={1} onChange={setShift} />}
      </div>
      <figure className="fig tele-fig">
        <svg viewBox="0 0 360 190" role="img" aria-label="Chief rays from a near and a far object through a lens and an aperture stop">
          <line x1={0} y1={Y(0)} x2={360} y2={Y(0)} className="axis" />
          {[TF, -TF].map((x) => <g key={x}><circle cx={X(x)} cy={Y(0)} r={1.8} className="tele-focal" /><text x={X(x)} y={Y(0) + 11} textAnchor="middle" className="tiny">{x > 0 ? "F′" : 'F'}</text></g>)}
          {rays.map((r) => <g key={r.k}>
            <line x1={X(-r.z)} y1={Y(0)} x2={X(-r.z)} y2={Y(H)} stroke={OBJ_COLORS[r.k]} className="tele-obj" markerEnd="" />
            <polygon points={`${X(-r.z) - 3},${Y(H) + 4} ${X(-r.z)},${Y(H)} ${X(-r.z) + 3},${Y(H) + 4}`} fill={OBJ_COLORS[r.k]} />
            <text x={X(-r.z)} y={Y(0) + 11} textAnchor="middle" className="tiny">{r.k ? 'far' : 'near'}</text>
            {r.edges.map((e, i) => <path key={i} d={path(e)} stroke={OBJ_COLORS[r.k]} className="tele-edge" />)}
            <path d={path(r.chief)} stroke={OBJ_COLORS[r.k]} className="tele-chief" />
            <line x1={X(sensor) - 3} y1={Y(r.blur[0])} x2={X(sensor) - 3 - r.k * 3} y2={Y(r.blur[1])} stroke={OBJ_COLORS[r.k]} className="tele-blur" />
            <circle cx={X(sensor)} cy={Y(r.hs)} r={2.4} fill={OBJ_COLORS[r.k]} />
          </g>)}
          <ellipse cx={X(0)} cy={Y(0)} rx={3.5} ry={44} className="lens" />
          <g className="tele-stop"><line x1={X(p)} y1={Y(40)} x2={X(p)} y2={Y(a)} /><line x1={X(p)} y1={Y(-a)} x2={X(p)} y2={Y(-40)} /></g>
          <text x={X(p)} y={Y(40) - 4} textAnchor="middle" className="tiny">stop</text>
          <line x1={X(sensor)} y1={Y(42)} x2={X(sensor)} y2={Y(-42)} className="tele-sensor" /><text x={X(sensor)} y={Y(-42) + 10} textAnchor="middle" className="tiny">sensor</text>
          {p > 1 && isFinite(ep) && ep < -2 && ep > -LX && <g><circle cx={X(ep)} cy={Y(0)} r={3} className="tele-ep" /><text x={X(ep)} y={Y(0) - 6} textAnchor="middle" className="tiny">entrance pupil</text></g>}
        </svg>
        <figcaption>Thick lines: chief rays (through the center of the stop); thin: the edges of each bundle. Dots on the sensor: where each object's image is measured (the center of its blur). <span className="fig-kind">Paraxial thin lens; heights ×1.6.</span></figcaption>
      </figure>
      <div className="tele-out">
        <figure className="fig tele-cam">
          <svg viewBox="-50 -32 100 64" role="img" aria-label="What the camera sees: a hollow tube viewed end-on and two identical plates at different distances">
            <rect x={-50} y={-32} width={100} height={64} className="tele-cam-bg" />
            <g transform="translate(-20,0)">
              <circle r={rN} className="tele-wall" />
              <circle r={Math.min(rN, rF)} className="tele-hole" />
              {Array.from({ length: 12 }, (_, i) => { const t = (i * Math.PI) / 6; return <line key={i} x1={rN * Math.cos(t)} y1={rN * Math.sin(t)} x2={rF * Math.cos(t)} y2={rF * Math.sin(t)} className="tele-wall-line" />; })}
              <circle r={rF} className="tele-rim far" /><circle r={rN} className="tele-rim near" />
              <text y={29} textAnchor="middle" className="cam-label" fontSize={4.2}>tube, end-on</text>
            </g>
            <g transform="translate(26,0)">
              <rect x={-plate(Z_NEAR) / 2 - 8} y={-plate(Z_NEAR) / 2} width={plate(Z_NEAR)} height={plate(Z_NEAR)} fill={OBJ_COLORS[0]} />
              <rect x={-plate(Z_FAR) / 2 + 8} y={-plate(Z_FAR) / 2} width={plate(Z_FAR)} height={plate(Z_FAR)} fill={OBJ_COLORS[1]} />
              <text y={29} textAnchor="middle" className="cam-label" fontSize={4.2}>same plates, near · far</text>
            </g>
          </svg>
          <figcaption>Camera view. {wall}.</figcaption>
        </figure>
        <div className="tele-read">
          <div className={`tele-kind ${kind.cls}`}>{kind.name}</div>
          <table className="calc-table">
            <tbody>
              <tr><td>Entrance pupil</td><td>{fmtPupil(ep, 'object')}</td></tr>
              <tr><td>Exit pupil</td><td>{fmtPupil(xp, 'image')}</td></tr>
              <tr><td>Far object looks</td><td>{(100 * ratio).toFixed(0)}% the size of the near one</td></tr>
              <tr><td>Object 1% farther</td><td>image size {dz >= 0 ? '+' : ''}{dz.toFixed(2)}%</td></tr>
              {!compact && <tr><td>Sensor moved back 5</td><td>image size {ds >= 0 ? '+' : ''}{ds.toFixed(2)}%</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {!compact && <p className="note">Move the stop to F′ (object-side telecentric): every chief ray enters parallel to the axis, the far object looks exactly as big as the near one, and the tube shows no inner wall, because the lens sees an orthographic projection. Move it to F (image-side telecentric): the chief rays leave parallel, so moving the sensor blurs the image without changing its size. A real telecentric lens must be at least as wide as the object it measures. <Kind k="exact" /></p>}
    </div>
  );
}

