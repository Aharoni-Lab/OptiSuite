/** Demos of the polarization chapter. Jones calculus in polarizationLogic.ts, Fresnel equations in imagesLogic.ts. */
import { useState } from 'react';
import { Segmented, Slider, useAnimation } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { fmt } from '../../viz/format';
import { brewsterAngle, criticalAngle, fresnel } from './imagesLogic';
import { describe, ellipse, fieldAt, linear, malusChain, polarizer, power, state, waveplate, type Jones } from './polarizationLogic';
import { C, Draw, Facts, RayLine, Split, Verdict, path, type Pt } from './ui';

function useWave() {
  const [t, setT] = useState(0), [play, setPlay] = useState(true);
  useAnimation(play, 1, (dt) => setT((v) => v + dt));
  return { wt: t * 2.2, button: <button className="btn" onClick={() => setPlay(!play)}>{play ? 'Pause' : 'Run'}</button> };
}

/** The path of the field tip seen head-on, with the momentary field vector. */
function Tip({ j, wt, cx, cy, r, color = C.red, axis }: { j: Jones; wt: number; cx: number; cy: number; r: number; color?: string; axis?: { deg: number; name: string; color: string } }) {
  const pts: Pt[] = Array.from({ length: 73 }, (_, i) => { const [x, y] = fieldAt(j, (i / 72) * 2 * Math.PI); return [cx + r * x, cy - r * y]; });
  const [x, y] = fieldAt(j, wt), ax = axis && [Math.cos((axis.deg * Math.PI) / 180), Math.sin((axis.deg * Math.PI) / 180)];
  return (
    <g>
      <circle cx={cx} cy={cy} r={r * 1.12} fill="var(--panel2)" stroke="var(--border)" />
      <line x1={cx - r} x2={cx + r} y1={cy} y2={cy} className="ax" /><line x1={cx} x2={cx} y1={cy - r} y2={cy + r} className="ax" />
      {ax && <><line x1={cx - 1.1 * r * ax[0]} y1={cy + 1.1 * r * ax[1]} x2={cx + 1.1 * r * ax[0]} y2={cy - 1.1 * r * ax[1]} stroke={axis.color} strokeWidth={2.5} strokeDasharray="6 4" /></>}
      <polyline points={path(pts)} fill="none" stroke={color} strokeWidth={2} opacity={0.55} />
      <line x1={cx} y1={cy} x2={cx + r * x} y2={cy - r * y} stroke={color} strokeWidth={3} /><circle cx={cx + r * x} cy={cy - r * y} r={4} fill={color} />
    </g>
  );
}

const PRESETS: { name: string; ax: number; ay: number; ph: number }[] = [
  { name: 'horizontal', ax: 1, ay: 0, ph: 0 }, { name: 'linear 45°', ax: 0.707, ay: 0.707, ph: 0 }, { name: 'circular', ax: 0.707, ay: 0.707, ph: 90 }, { name: 'other circular', ax: 0.707, ay: 0.707, ph: -90 }, { name: 'elliptical', ax: 0.85, ay: 0.527, ph: 60 },
];
/** Percent without rounding noise: anything below a millionth counts as zero. */
const pct = (v: number, d = 3) => (Math.abs(v) < 1e-6 ? '0' : fmt(100 * v, d));

/** Build any polarization from a horizontal and a vertical wave. */
export function PolarizationLab() {
  const [p, setP] = useState(PRESETS[2]), { wt, button } = useWave();
  const j = state(p.ax, p.ay, p.ph), n = 90;
  const helix = Array.from({ length: n + 1 }, (_, i) => { const z = i / n, [x, y] = fieldAt(j, wt - z * 4 * Math.PI); return { z, x, y }; });
  const P3 = (z: number, x: number, y: number): Pt => [30 + 270 * z + 26 * x, 118 - 14 * x - 46 * y];
  return (
    <div className="demo">
      <div className="bx-chips">{PRESETS.map((q) => <button key={q.name} className={q === p ? 'on' : ''} onClick={() => setP(q)}><b>{q.name}</b></button>)}</div>
      <Split fig={
        <Draw w={520} h={230} label="The electric field along the beam and seen head-on">
          <line x1={30} x2={312} y1={118} y2={118} className="ax" /><text x={30} y={222} className="m">along the beam, light travels to the right →</text>
          {helix.filter((_, i) => i % 3 === 0).map((h) => { const a = P3(h.z, 0, 0), b = P3(h.z, h.x, h.y); return <line key={h.z} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={C.red} opacity={0.35} />; })}
          <polyline points={path(helix.map((h) => P3(h.z, h.x, h.y)))} fill="none" stroke={C.red} strokeWidth={2.2} />
          <Tip j={j} wt={wt - 4 * Math.PI} cx={425} cy={110} r={74} /><text x={425} y={222} textAnchor="middle" className="m">seen head-on</text>
        </Draw>
      }>
        <Slider label="Horizontal amplitude" value={p.ax} min={0} max={1} step={0.01} digits={2} onChange={(v) => setP({ ...p, name: '', ax: v })} />
        <Slider label="Vertical amplitude" value={p.ay} min={0} max={1} step={0.01} digits={2} onChange={(v) => setP({ ...p, name: '', ay: v })} />
        <Slider label="Phase between them" value={p.ph} min={-180} max={180} step={5} digits={0} unit="°" onChange={(v) => setP({ ...p, name: '', ph: v })} />
        {button}
        <Verdict>This light is <b>{describe(j)}</b>.</Verdict>
      </Split>
    </div>
  );
}

/** Unpolarized light through two polarizers, with an optional third in between. */
export function MalusLab() {
  const [mid, setMid] = useState(false), [am, setAm] = useState(45), [a2, setA2] = useState(90);
  const chain = mid ? [0, am, a2] : [0, a2], out = malusChain(chain), xs = mid ? [120, 255, 390] : [120, 390];
  const I = [1, ...chain.map((_, i) => malusChain(chain.slice(0, i + 1)))], pos = [20, ...xs, 505];
  return (
    <div className="demo">
      <Draw w={520} h={190} max={760} label="Light passing through a row of polarizers">
        {I.map((v, i) => <line key={i} x1={pos[i]} x2={pos[i + 1]} y1={90} y2={90} stroke={C.gold} strokeWidth={2 + 20 * v} opacity={v < 1e-4 ? 0 : 0.25 + 0.75 * Math.sqrt(v)} />)}
        {chain.map((a, i) => { const c = (a * Math.PI) / 180; return (
          <g key={i}><ellipse cx={xs[i]} cy={90} rx={26} ry={50} fill="var(--panel)" fillOpacity={0.85} stroke="currentColor" />
            {[-2, -1, 0, 1, 2].map((k) => { const o = k * 9, x = -Math.sin(c) * o, y = -Math.cos(c) * o, L = 26; return <line key={k} x1={xs[i] + (x - L * Math.cos(c)) * 0.52} y1={90 + y + L * Math.sin(c)} x2={xs[i] + (x + L * Math.cos(c)) * 0.52} y2={90 + y - L * Math.sin(c)} stroke={C.blue} strokeWidth={1.4} />; })}
            <text x={xs[i]} y={160} textAnchor="middle">{a}°</text></g>); })}
        {I.map((v, i) => <text key={i} x={i === 0 ? 14 : i === I.length - 1 ? 512 : (pos[i] + pos[i + 1]) / 2} y={28} textAnchor={i === 0 ? 'start' : i === I.length - 1 ? 'end' : 'middle'}>{pct(v, 3)}%</text>)}
        <text x={14} y={182} className="m">unpolarized light in</text>
      </Draw>
      <div className="cols cols-3">
        <div className="bx-ctl"><span>Polarizer in the middle</span><Segmented small value={mid ? 'y' : 'n'} onChange={(v) => setMid(v === 'y')} options={[{ value: 'n', label: 'no' }, { value: 'y', label: 'yes' }]} /></div>
        {mid ? <Slider label="Angle of the middle one" value={am} min={0} max={90} step={1} digits={0} unit="°" onChange={setAm} /> : <span />}
        <Slider label="Angle of the last one" value={a2} min={0} max={180} step={1} digits={0} unit="°" onChange={setA2} />
      </div>
      <Verdict>{out < 1e-3 ? 'Crossed polarizers: nothing gets through. Now put a third one in the middle.' : mid && Math.abs(a2 - 90) < 2 ? `A third polarizer lets ${pct(out, 3)}% through crossed polarizers. It does not just block light: it re-polarizes it along its own axis.` : `${pct(out, 3)}% gets through. The first polarizer passes half of unpolarized light; each later one passes cos² of the angle to the one before.`}</Verdict>
    </div>
  );
}

/** A wave plate turns or converts polarization without absorbing anything; a polarizer absorbs. */
export function WaveplateLab() {
  const [kind, setKind] = useState<'half' | 'quarter' | 'polarizer'>('quarter'), [ang, setAng] = useState(45), { wt, button } = useWave();
  const inp = linear(0), out = kind === 'polarizer' ? polarizer(inp, ang) : waveplate(inp, ang, kind === 'half' ? 0.5 : 0.25), P = power(out);
  return (
    <div className="demo">
      <div className="bx-ctl"><span>Put in the beam</span><Segmented value={kind} onChange={setKind} options={[{ value: 'polarizer', label: 'polarizer' }, { value: 'half', label: 'half-wave plate' }, { value: 'quarter', label: 'quarter-wave plate' }]} /></div>
      <Split fig={
        <Draw w={520} h={200} label="Polarization before and after the element">
          <Tip j={inp} wt={wt} cx={85} cy={90} r={62} color={C.blue} /><text x={85} y={186} textAnchor="middle">in: linear at 0°</text>
          <RayLine pts={[[162, 90], [212, 90]]} color={C.gold} width={3} />
          <rect x={222} y={24} width={76} height={132} rx={6} fill={kind === 'polarizer' ? C.gray : C.purple} fillOpacity={0.18} stroke={kind === 'polarizer' ? C.gray : C.purple} />
          <line x1={260 - 32 * Math.cos((ang * Math.PI) / 180)} y1={90 + 32 * Math.sin((ang * Math.PI) / 180)} x2={260 + 32 * Math.cos((ang * Math.PI) / 180)} y2={90 - 32 * Math.sin((ang * Math.PI) / 180)} stroke={kind === 'polarizer' ? C.gray : C.purple} strokeWidth={3} />
          <text x={260} y={186} textAnchor="middle">axis at {ang}°</text>
          {P > 1e-4 && <RayLine pts={[[308, 90], [352, 90]]} color={C.gold} width={3} opacity={0.2 + 0.8 * P} />}
          <Tip j={out} wt={wt} cx={435} cy={90} r={62} /><text x={435} y={186} textAnchor="middle">out: {describe(out)}</text>
        </Draw>
      }>
        <Slider label="Turn the element" value={ang} min={0} max={90} step={0.5} digits={1} unit="°" onChange={setAng} />
        {button}
        <Facts items={[['Power out', `${pct(P, 3)}%`], ['Ellipticity (0 linear, 45 circular)', `${Math.abs(ellipse(out).chi).toFixed(0)}°`]]} />
        <Verdict>{kind === 'polarizer' ? 'A polarizer keeps only the part of the field along its axis. Power is lost.' : kind === 'half' ? `Turning the half-wave plate by ${ang}° turns the polarization by ${2 * ang}°. No power is lost.` : Math.abs(ang - 45) < 1.5 ? 'With its axis at 45°, a quarter-wave plate turns linear light into circular light. No power is lost.' : ang < 1.5 || ang > 88.5 ? 'Axis parallel or perpendicular to the light: the quarter-wave plate does nothing.' : 'At other angles the light becomes elliptical.'}</Verdict>
      </Split>
    </div>
  );
}

/** Reflection of the two polarizations against angle: Brewster's angle and total internal reflection. */
export function BrewsterLab() {
  const [dir, setDir] = useState<'in' | 'out'>('in'), [mat, setMat] = useState<'water' | 'glass'>('glass'), [a, setA] = useState(56);
  const n = mat === 'glass' ? 1.52 : 1.33, n1 = dir === 'in' ? 1 : n, n2 = dir === 'in' ? n : 1;
  const x = Array.from({ length: 361 }, (_, i) => i / 4), br = brewsterAngle(n1, n2), cr = criticalAngle(n1, n2), now = fresnel(n1, n2, a);
  const dop = (now.Rs - now.Rp) / (now.Rs + now.Rp);
  return (
    <div className="demo">
      <div className="cols cols-2">
        <div className="bx-ctl"><span>Direction</span><Segmented small value={dir} onChange={setDir} options={[{ value: 'in', label: 'air into the material' }, { value: 'out', label: 'from inside, out to air' }]} /></div>
        <div className="bx-ctl"><span>Material</span><Segmented small value={mat} onChange={setMat} options={[{ value: 'glass', label: 'glass' }, { value: 'water', label: 'water' }]} /></div>
      </div>
      <LinePlot height={210} xLabel="angle of incidence (°)" yLabel="reflected (%)" xRange={[0, 90]} yRange={[0, 100]} legend="tl" series={[{ x, y: x.map((v) => 100 * fresnel(n1, n2, v).Rs), color: C.blue, label: 's: field parallel to the surface' }, { x, y: x.map((v) => 100 * fresnel(n1, n2, v).Rp), color: C.red, label: 'p: field in the plane of incidence' }]}
        vlines={[{ x: br, color: C.green, label: 'Brewster' }, ...(cr !== null ? [{ x: cr, color: C.gold, label: 'critical' }] : []), { x: a, color: C.gray }]} />
      <Slider label="Angle of incidence" value={a} min={0} max={89} step={0.5} digits={1} unit="°" onChange={setA} />
      <Facts items={[['s reflected', `${pct(now.Rs, 3)}%`], ['p reflected', `${pct(now.Rp, 2)}%`], ['Reflected light is polarized', `${pct(Math.max(0, dop), 3)}%`]]} />
      <Verdict>{cr !== null && a >= cr ? 'Beyond the critical angle everything is reflected, whatever the polarization.' : Math.abs(a - br) < 1.5 ? 'At Brewster’s angle no p light is reflected, so the reflected glare is fully polarized parallel to the surface.' : a < 10 ? 'Near normal incidence the two polarizations behave the same.' : 'Glare off a flat surface is partly polarized. Polarized sunglasses block it.'}</Verdict>
    </div>
  );
}
