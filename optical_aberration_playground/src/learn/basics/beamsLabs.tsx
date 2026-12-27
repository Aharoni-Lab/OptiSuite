/** Demos of the "Light sources and laser beams" chapter. Physics in beamsLogic.ts. */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { fmt } from '../../viz/format';
import { airyIntensity, beamRadius, coupling, divergence, etendue, focusedWaist, fwhm, powerInside, rayleighRange, spotFwhm, transmitted, truncatedSpot, wavefrontRadius } from './beamsLogic';
import { coherenceLength } from './interferenceLogic';
import { C, Dim, Draw, Facts, Split, Verdict, path, type Pt } from './ui';

const SOURCES = {
  lamp: { name: 'halogen lamp', d: 4, half: 90, lam: 0.6, dlam: 0.3, spec: (l: number) => { const t = 3200, x = 14388 / (l * t), y = 14388 / (0.905 * t); return (l ** -5 / (Math.exp(x) - 1)) / (0.905 ** -5 / (Math.exp(y) - 1)); }, use: 'even, steady white light; most of its power is infrared heat' },
  led: { name: 'LED', d: 1, half: 90, lam: 0.53, dlam: 0.03, spec: (l: number) => Math.exp(-4 * Math.LN2 * ((l - 0.53) / 0.03) ** 2), use: 'one color, cheap and long-lived; fluorescence, machine vision, displays' },
  sld: { name: 'superluminescent diode', d: 0.003, half: 15, lam: 0.84, dlam: 0.05, spec: (l: number) => Math.exp(-4 * Math.LN2 * ((l - 0.84) / 0.05) ** 2), use: 'focuses like a laser but has short coherence: OCT, fiber gyroscopes' },
  laser: { name: 'laser', d: 0.8, half: 0.03, lam: 0.633, dlam: 1e-6, spec: (l: number) => Math.exp(-(((l - 0.633) / 0.0025) ** 2)), use: 'one direction and one color: focusing, interferometry, scanning' },
};
type Src = keyof typeof SOURCES;
export function SourceLab() {
  const [s, setS] = useState<Src>('led'), S = SOURCES[s], l = Array.from({ length: 701 }, (_, i) => 0.4 + i * 0.001), G = etendue(S.d, S.half), gl = etendue(SOURCES.laser.d, SOURCES.laser.half);
  const a = Math.min(82, S.half), n = 9, sz = s === 'lamp' ? 34 : s === 'led' ? 20 : s === 'sld' ? 4 : 10;
  return (
    <div className="demo">
      <div className="bx-ctl"><span>Source</span><Segmented value={s} onChange={setS} options={(Object.keys(SOURCES) as Src[]).map((k) => ({ value: k, label: SOURCES[k].name }))} /></div>
      <div className="bx-two">
        <Draw w={300} h={190} label={`Directions in which a ${S.name} sends light`}>
          <rect x={30} y={95 - sz / 2} width={8} height={sz} fill={C.gold} rx={2} />
          {Array.from({ length: n }, (_, i) => { const t = ((-a + (2 * a * i) / (n - 1)) * Math.PI) / 180, y0 = 95 + (s === 'laser' ? ((i / (n - 1)) - 0.5) * sz : 0); return <line key={i} x1={40} y1={y0} x2={40 + 230 * Math.cos(t)} y2={y0 + Math.max(-90, Math.min(90, 230 * Math.sin(t)))} stroke={C.gold} strokeWidth={1.6} opacity={s === 'laser' ? 1 : 0.35 + 0.65 * Math.cos(t)} />; })}
          <text x={290} y={184} textAnchor="end" className="m">not to scale</text>
        </Draw>
        <LinePlot height={190} xLabel="wavelength (nm)" yLabel="spectrum" yRange={[0, 1.05]} xRange={[400, 1100]} legend="none" series={[{ x: l.map((v) => v * 1000), y: l.map(S.spec), color: C.purple }]} />
      </div>
      <Facts items={[['Spectral width', S.dlam < 1e-4 ? '0.001 nm' : `${fmt(S.dlam * 1000, 2)} nm`], ['Coherence length', S.dlam < 1e-4 ? `${fmt(coherenceLength(S.lam, S.dlam) / 1e4, 2)} cm` : `${fmt(coherenceLength(S.lam, S.dlam), 2)} µm`], ['Étendue compared with the laser', s === 'laser' ? '1 (the least possible, about λ²)' : G / gl < 100 ? `about ${fmt(G / gl, 2)}×` : <>about 10<sup>{Math.round(Math.log10(G / gl))}</sup> times larger</>]]} />
      <Verdict><b>{S.name[0].toUpperCase() + S.name.slice(1)}:</b> {S.use}.</Verdict>
    </div>
  );
}

/** Radiant intensity, irradiance and radiance of one small source while the distance changes. */
export function RadiometryLab() {
  const [r, setR] = useState(1), [d, setD] = useState(20);
  const P = 1, I = P / Math.PI, A = (Math.PI * (d / 1000) ** 2) / 4, L = I / A, E = I / (r * r), om = A / (r * r), X = 60, xs = X + r * 140, h = 24;
  return (
    <div className="demo">
      <Split fig={
        <Draw w={520} h={210} label="A small lamp lights a sensor at an adjustable distance">
          {[1, 2, 3].map((k) => <path key={k} d={`M${X + k * 140 * Math.cos(0.7)},${105 - Math.min(100, k * 140 * Math.sin(0.7))} Q${X + k * 160},105 ${X + k * 140 * Math.cos(0.7)},${105 + Math.min(100, k * 140 * Math.sin(0.7))}`} fill="none" stroke="var(--border)" />)}
          <circle cx={X} cy={105} r={5 + d / 5} fill={C.gold} /><text x={X} y={188} textAnchor="middle">lamp</text>
          <polygon points={path([[X, 105], [xs, 105 - h], [xs, 105 + h]])} fill={C.gold} opacity={0.12 + 0.5 / (r * r + 0.5)} />
          <rect x={xs} y={105 - h} width={7} height={2 * h} fill={C.green} /><text x={Math.min(480, xs)} y={150} textAnchor="middle">sensor</text>
          <Dim x1={X} x2={xs} y={28}>r = {r.toFixed(1)} m</Dim>
        </Draw>
      }>
        <Slider label="Distance to the sensor" value={r} min={0.5} max={3} step={0.1} digits={1} unit="m" onChange={setR} />
        <Slider label="Diameter of the lamp (same 1 W)" value={d} min={5} max={60} step={1} digits={0} unit="mm" onChange={setD} />
      </Split>
      <table className="calc-table bx-radio"><thead><tr><th>Quantity</th><th>Question it answers</th><th>Now</th><th>With distance</th></tr></thead><tbody>
        <tr><td><b>Radiant flux</b> Φ</td><td>How much light in total?</td><td className="num">{P} W</td><td>same</td></tr>
        <tr><td><b>Radiant intensity</b> I</td><td>How much into this direction?</td><td className="num">{fmt(I, 3)} W/sr</td><td>same</td></tr>
        <tr><td><b>Irradiance</b> E</td><td>How much lands on each square meter?</td><td className="num">{fmt(E, 3)} W/m²</td><td>falls as 1/r²</td></tr>
        <tr><td><b>Radiance</b> L</td><td>How bright does the lamp itself look?</td><td className="num">{fmt(L, 3)} W/(m²·sr)</td><td>same: E and the apparent size {fmt(om * 1e6, 3)} µsr shrink together</td></tr>
      </tbody></table>
    </div>
  );
}

const TARGETS = { fiber: { name: 'single-mode fiber', d: 0.008, half: 7 }, multi: { name: '1 mm fiber, NA 0.5', d: 1, half: 30 }, slm: { name: '10 mm chip, f/3', d: 12, half: 9.5 } };
/** Try to squeeze an LED into a small or slow target: a lens trades size for angle, never both. */
export function EtendueLab() {
  const [m, setM] = useState(3), [t, setT] = useState<keyof typeof TARGETS>('multi');
  const half = 60, d = 1, sinO = Math.sin((half * Math.PI) / 180) / m, ok = sinO < 0.98, ho = (Math.asin(Math.min(0.98, sinO)) * 180) / Math.PI, T = TARGETS[t];
  const fA = Math.min(1, (T.d / (d * m)) ** 2), fO = Math.min(1, (Math.sin((T.half * Math.PI) / 180) / sinO) ** 2), eff = fA * fO, best = coupling(etendue(d, half), etendue(T.d, T.half));
  const L = 200, xi = 420, hs = 10, hi = Math.min(80, hs * m), lensH = 78;
  return (
    <div className="demo">
      <Draw w={520} h={210} max={760} label="A lens images an LED onto a target: a larger image has a narrower cone">
        <line x1={0} x2={520} y1={100} y2={100} className="ax" />
        <rect x={62} y={100 - hs} width={7} height={2 * hs} fill={C.gold} /><text x={66} y={196} textAnchor="middle">LED, 1 mm</text>
        <polygon points={path([[69, 100], [L, 100 - lensH], [xi, 100], [L, 100 + lensH]])} fill={C.gold} opacity={0.2} />
        <ellipse cx={L} cy={100} rx={9} ry={lensH + 6} fill={C.blue} fillOpacity={0.16} stroke={C.blue} />
        <rect x={xi} y={100 - hi} width={7} height={2 * hi} fill={C.gold} opacity={0.7} /><text x={xi} y={196} textAnchor="middle">image, {m.toFixed(1)} mm</text>
        <text x={98} y={96} >±{half}°</text><text x={xi - 12} y={92} textAnchor="end">±{ho.toFixed(0)}°</text>
      </Draw>
      <div className="cols cols-2">
        <Slider label="Magnification of the lens" value={m} min={1} max={15} step={0.1} digits={1} unit="×" onChange={setM} />
        <div className="bx-ctl"><span>Target</span><Segmented small value={t} onChange={setT} options={(Object.keys(TARGETS) as (keyof typeof TARGETS)[]).map((k) => ({ value: k, label: TARGETS[k].name }))} /></div>
      </div>
      <Facts items={[['Étendue of the image', `${fmt(ok ? etendue(d * m, ho) : etendue(d, half), 3)} mm²·sr (same as the LED)`], ['Fits the target’s size', `${fmt(100 * fA, 2)}%`], ['Fits its acceptance angle', `${fmt(100 * fO, 2)}%`], ['Gets in', `${fmt(100 * eff, 2)}% (best possible ${fmt(100 * best, 2)}%)`]]} />
      <Verdict>{best < 0.01 ? 'No lens can put more than a tiny part of an LED’s light into a single-mode fiber: the fiber’s étendue is far too small. Use a laser.' : best > 0.99 ? 'The target’s étendue is larger than the LED’s, so with the right magnification all of the light fits.' : 'Magnify less and the light arrives too steeply; magnify more and the image is too big. The best result is the ratio of the two étendues.'}</Verdict>
    </div>
  );
}

/** Waist, Rayleigh range, divergence and wavefront curvature of a Gaussian beam. */
export function GaussianBeamLab() {
  const [w0, setW0] = useState(20), [z, setZ] = useState(1.5), [M2, setM2] = useState(1);
  const lam = 0.633, zR = rayleighRange(w0, lam, M2) / 1000, w = beamRadius(w0, z * 1000, lam, M2), R = wavefrontRadius(w0, z * 1000, lam, M2) / 1000, Z = 8, kx = 250 / Z, ky = 0.42;
  const edge = (s: number): Pt[] => Array.from({ length: 121 }, (_, i) => { const q = -Z + (2 * Z * i) / 120; return [260 + q * kx, 100 - s * ky * beamRadius(w0, q * 1000, lam, M2)]; });
  const xz = 260 + z * kx, front = (q: number) => { const wq = beamRadius(w0, q * 1000, lam, M2) * ky, rq = wavefrontRadius(w0, q * 1000, lam, M2) / 1000 * kx; const bow = Math.abs(rq) > 1e5 ? 0 : (wq * wq) / (2 * rq) * 2.2; return `M${260 + q * kx - bow},${100 - wq} Q${260 + q * kx + bow},100 ${260 + q * kx - bow},${100 + wq}`; };
  return (
    <div className="demo">
      <Draw w={520} h={214} max={820} label="Side view of a Gaussian beam around its waist">
        <defs><clipPath id="bx-gb"><rect width={520} height={200} /></clipPath></defs>
        <g clipPath="url(#bx-gb)">
          <rect x={260 - zR * kx} y={0} width={2 * zR * kx} height={200} fill={C.green} opacity={0.08} />
          <polygon points={path([...edge(1), ...edge(-1).reverse()])} fill={C.red} opacity={0.18} /><polyline points={path(edge(1))} fill="none" stroke={C.red} strokeWidth={2} /><polyline points={path(edge(-1))} fill="none" stroke={C.red} strokeWidth={2} />
          {[-6, -4, -2, 0, 2, 4, 6].map((q) => <path key={q} d={front(q)} fill="none" stroke={C.blue} strokeWidth={1.3} />)}
          <line x1={0} x2={520} y1={100} y2={100} className="ax" /><line x1={xz} x2={xz} y1={100 - w * ky} y2={100 + w * ky} stroke="currentColor" strokeWidth={2} />
        </g>
        <text x={260} y={16} textAnchor="middle" style={{ fill: C.green }}>within ±zR: nearly parallel</text><text x={8} y={210} className="m">−{Z} mm</text><text x={512} y={210} textAnchor="end" className="m">+{Z} mm (height stretched)</text>
      </Draw>
      <div className="cols cols-3">
        <Slider label="Waist radius w₀" value={w0} min={8} max={40} step={0.5} digits={1} unit="µm" onChange={setW0} />
        <Slider label="Look at z" value={z} min={-8} max={8} step={0.1} digits={1} unit="mm" onChange={setZ} />
        <Slider label="Beam quality M²" value={M2} min={1} max={4} step={0.1} digits={1} onChange={setM2} />
      </div>
      <Facts items={[['Rayleigh range zR', `${fmt(zR, 3)} mm`], ['Beam radius here', `${fmt(w, 3)} µm`], ['Wavefront radius here', isFinite(R) ? `${fmt(Math.abs(R), 3)} mm` : '∞ (flat)'], ['Far-field half-angle', `${fmt(divergence(w0, lam, M2) * 1000, 3)} mrad`]]} />
      <Verdict>Halve the waist: the beam spreads twice as fast and stays narrow for only a quarter of the distance. Wavefronts are flat at the waist and most curved at z = ±zR.</Verdict>
    </div>
  );
}

/** One profile, four numbers that are all called "beam width". */
export function BeamWidthLab() {
  const [r, setR] = useState(1), x = Array.from({ length: 241 }, (_, i) => -2.4 + i * 0.02), g = (v: number) => Math.exp(-2 * v * v), F = fwhm(1);
  return (
    <div className="demo">
      <LinePlot height={210} xLabel="distance from the center (in units of w)" yLabel="intensity" yRange={[0, 1.05]} legend="none" series={[{ x, y: x.map(g), color: C.red }, { x: [-F / 2, F / 2], y: [0.5, 0.5], color: C.blue, width: 3 }, { x: [-1, 1], y: [0.1353, 0.1353], color: C.green, width: 3 }]} vlines={[{ x: -r, color: C.gold }, { x: r, color: C.gold }]} hlines={[{ y: 0.5, label: 'FWHM = 1.18 w', color: C.blue }, { y: 0.1353, label: '1/e² diameter = 2w', color: C.green }]} />
      <div className="cols cols-2"><Slider label="Radius of a pinhole around the beam" value={r} min={0.1} max={2.3} step={0.01} digits={2} unit="w" onChange={setR} /><Facts items={[['Power through the pinhole', `${fmt(100 * powerInside(r, 1), 3)}%`]]} /></div>
      <Verdict>{r < 0.65 ? 'A pinhole as wide as the FWHM passes only half of the power.' : r < 1.2 ? 'The 1/e² width holds 86.5% of the power, not all of it.' : r < 1.6 ? 'A clear diameter of 3w (radius 1.5w) passes 98.9%: a common rule for lens sizes.' : 'Beyond twice the 1/e² radius almost nothing is lost.'}</Verdict>
    </div>
  );
}

/** Fill the lens more or less: focus size against lost power. */
export function FocusLaserLab() {
  const [fill, setFill] = useState(1), x = useMemo(() => Array.from({ length: 161 }, (_, i) => -1.6 + i * 0.02), []);
  const y = useMemo(() => x.map((v) => truncatedSpot(Math.abs(v), fill)), [x, fill]), pk = Math.max(...y), wd = spotFwhm(fill), f = 10, a = 5, w = fill * a;
  const airy = x.map((v) => airyIntensity(v)), beam = (v: number) => Math.exp(-2 * (v / fill) ** 2);
  return (
    <div className="demo">
      <div className="bx-two">
        <Draw w={300} h={200} label="A laser beam fills part or all of a lens">
          {Array.from({ length: 41 }, (_, i) => { const v = -2 + i * 0.1, o = beam(v), yy = 95 + v * 42; return Math.abs(v) <= 1.0001 ? <polyline key={i} points={path([[6, yy], [130, yy], [280, 95]])} fill="none" stroke={C.red} opacity={o} strokeWidth={2.4} /> : <line key={i} x1={6} x2={124} y1={yy} y2={yy} stroke={C.red} opacity={o} strokeWidth={2.4} />; })}
          <ellipse cx={130} cy={95} rx={9} ry={45} fill={C.blue} fillOpacity={0.25} stroke={C.blue} /><rect x={126} y={2} width={8} height={48} fill="currentColor" /><rect x={126} y={140} width={8} height={48} fill="currentColor" />
          <text x={292} y={120} textAnchor="end">focus</text>
        </Draw>
        <LinePlot height={200} xLabel="position at the focus (λ/NA)" yLabel="relative intensity" yRange={[0, 1.05]} legend="tr" series={[{ x, y: y.map((v) => v / pk), color: C.red, label: 'this beam' }, { x, y: airy, color: C.gray, dash: '4 3', label: 'fully filled (Airy)' }]} />
      </div>
      <Slider label="Beam radius ÷ lens radius (fill factor)" value={fill} min={0.3} max={3} step={0.05} digits={2} onChange={setFill} />
      <Facts items={[['Focus width (FWHM)', `${fmt(wd, 3)} λ/NA`], ['Light through the lens', `${fmt(100 * transmitted(fill), 3)}%`], ['w₀ from λf/(πw), f = 10 mm, 633 nm', `${fmt(focusedWaist(w * 1000, f * 1000, 0.633), 3)} µm${fill > 0.6 ? ' (too optimistic: the lens cuts the beam)' : ''}`]]} />
      <Verdict>{fill < 0.6 ? 'Underfilled: all of the light passes, but only the middle of the lens is used, so the focus is wide.' : fill < 1.3 ? 'A good compromise: most of the light and nearly the smallest focus.' : 'Overfilled: the smallest focus the lens can make, paid for with light lost at the rim.'}</Verdict>
    </div>
  );
}
