/** Demos of the "Lenses and images" chapter. Physics in imagesLogic.ts. */
import { useState } from 'react';
import { Segmented, Slider } from '../../ui/controls';
import { fmt } from '../../viz/format';
import { wavelengthColor } from '../glossaryViz2';
import { bentLens, brewsterAngle, cauchy, criticalAngle, fresnel, prismDeviation, refract, thickLens, thinImage } from './imagesLogic';
import { C, Dim, Draw, Facts, RayLine, Split, Thing, Verdict, lensPath, path, type Pt } from './ui';

const rad = Math.PI / 180;
const MEDIA = { air: { n: 1, name: 'air' }, water: { n: 1.33, name: 'water' }, glass: { n: 1.52, name: 'glass' }, diamond: { n: 2.42, name: 'diamond' } };
type Medium = keyof typeof MEDIA;
const mediaOpts = (Object.keys(MEDIA) as Medium[]).map((k) => ({ value: k, label: MEDIA[k].name }));

/** One ray at a flat interface: refraction, partial reflection, and total internal reflection. */
export function RefractionLab() {
  const [a, setA] = useState<Medium>('air'), [b, setB] = useState<Medium>('glass'), [ang, setAng] = useState(45);
  const n1 = MEDIA[a].n, n2 = MEDIA[b].n, t = refract(n1, n2, ang), crit = criticalAngle(n1, n2);
  const { Rs, Rp } = fresnel(n1, n2, ang), R = (Rs + Rp) / 2;
  const cx = 250, cy = 150, L = 135, at = (deg: number, up: boolean, right: boolean): Pt => [cx + (right ? 1 : -1) * L * Math.sin(deg * rad), cy + (up ? -1 : 1) * L * Math.cos(deg * rad)];
  const arc = (deg: number, up: boolean, right: boolean, r: number) => { const x = cx + (right ? 1 : -1) * r * Math.sin(deg * rad), y = cy + (up ? -1 : 1) * r * Math.cos(deg * rad); return `M${cx},${cy + (up ? -r : r)} A${r},${r} 0 0 ${up === right ? 1 : 0} ${x},${y}`; };
  return (
    <div className="demo">
      <Split fig={
        <Draw w={500} h={300} label="A ray meets the boundary between two materials: part is reflected and part is refracted">
          <rect x={0} y={0} width={500} height={cy} fill={C.blue} opacity={0.05 + (n1 - 1) * 0.16} />
          <rect x={0} y={cy} width={500} height={150} fill={C.blue} opacity={0.05 + (n2 - 1) * 0.16} />
          <line x1={0} x2={500} y1={cy} y2={cy} stroke="currentColor" strokeWidth={1.2} />
          <line x1={cx} x2={cx} y1={8} y2={292} className="ax" />
          <text x={cx + 6} y={18} className="m">normal</text>
          <text x={10} y={cy - 10}>{MEDIA[a].name}, n = {n1}</text><text x={10} y={cy + 20}>{MEDIA[b].name}, n = {n2}</text>
          {crit !== null && <><line x1={cx} y1={cy} x2={at(crit, true, false)[0]} y2={at(crit, true, false)[1]} stroke={C.gold} strokeDasharray="3 3" /><text x={at(crit, true, false)[0] - 4} y={at(crit, true, false)[1] - 5} textAnchor="end" style={{ fill: C.gold }}>critical angle</text></>}
          <RayLine pts={[at(ang, true, false), [cx, cy]]} color={C.red} width={3} />
          <RayLine pts={[[cx, cy], at(ang, true, true)]} color={C.red} width={3} opacity={0.12 + 0.88 * R} />
          {t !== null && <RayLine pts={[[cx, cy], at(t, false, true)]} color={C.red} width={3} opacity={0.12 + 0.88 * (1 - R)} />}
          <path d={arc(ang, true, false, 40)} fill="none" stroke="currentColor" />
          {t !== null && t > 3 && <path d={arc(t, false, true, 46)} fill="none" stroke="currentColor" />}
          <text x={at(ang, true, true)[0] + 6} y={Math.max(30, at(ang, true, true)[1])} className="m">reflected {fmt(100 * R, 2)}%</text>
          {t !== null && <text x={at(t, false, true)[0] + 8} y={at(t, false, true)[1] - 2} className="m">refracted {fmt(100 * (1 - R), 3)}%</text>}
        </Draw>
      }>
        <div className="bx-ctl"><span>Light comes from</span><Segmented small value={a} onChange={setA} options={mediaOpts} /></div>
        <div className="bx-ctl"><span>and enters</span><Segmented small value={b} onChange={setB} options={mediaOpts} /></div>
        <button className="btn" onClick={() => { setA(b); setB(a); }}>⇅ Swap the materials</button>
        <Slider label="Angle of incidence" value={ang} min={0} max={89} step={0.5} digits={1} unit="°" onChange={setAng} />
        <Facts items={[['Refracted angle', t === null ? 'none' : `${t.toFixed(1)}°`], ['Critical angle', crit === null ? 'none (into a denser material)' : `${crit.toFixed(1)}°`], ['Brewster’s angle', `${brewsterAngle(n1, n2).toFixed(1)}°`]]} />
        <Verdict>{n1 === n2 ? 'Same index on both sides: the boundary is invisible.' : t === null ? 'Total internal reflection: no light gets through. The surface is a perfect mirror.' : n1 < n2 ? 'Into the denser material: the ray bends toward the normal.' : 'Into the thinner material: the ray bends away from the normal.'}</Verdict>
      </Split>
    </div>
  );
}

const GLASS = { crown: { n: 1.5168, V: 64.2, name: 'crown (N-BK7)' }, flint: { n: 1.7283, V: 28.4, name: 'dense flint (SF10)' } };
const COLORS = [0.65, 0.59, 0.55, 0.5, 0.45, 0.42];
/** A prism splits white light; every ray is traced with the real index of the glass. */
export function PrismLab() {
  const [g, setG] = useState<keyof typeof GLASS>('flint'), [i, setI] = useState(60);
  const G = GLASS[g], s = 190, h = (s * Math.sqrt(3)) / 2, x0 = 150, yb = 212, apex: Pt = [x0 + s / 2, yb - h];
  const entry: Pt = [x0 + s / 4, yb - h / 2], dirIn = (-30 + i) * rad;
  const start: Pt = [entry[0] - 170 * Math.cos(dirIn), entry[1] + 170 * Math.sin(dirIn)];
  const rays = COLORS.map((l) => {
    const n = cauchy(G.n, G.V, l), r1 = refract(1, n, i)!, th = (-30 + r1) * rad, e = refract(n, 1, 60 - r1);
    // intersection with the right-hand face: apex + u (cos −60°, …)
    const d: Pt = [Math.cos(th), -Math.sin(th)], f: Pt = [0.5, Math.sqrt(3) / 2];
    const det = d[0] * -f[1] + d[1] * f[0], u = ((apex[0] - entry[0]) * -f[1] + (apex[1] - entry[1]) * f[0]) / det;
    const p: Pt = [entry[0] + u * d[0], entry[1] + u * d[1]];
    const o = e === null ? null : (30 - e) * rad;
    return { l, p, out: o === null ? null : ([p[0] + 230 * Math.cos(o), p[1] - 230 * Math.sin(o)] as Pt), dev: prismDeviation(n, 60, i) };
  });
  const red = rays[0].dev, vio = rays[rays.length - 1].dev;
  return (
    <div className="demo">
      <Split fig={
        <Draw w={500} h={260} label="White light split into colors by a glass prism">
          <defs><clipPath id="bx-prism"><rect width={500} height={260} /></clipPath></defs>
          <polygon points={path([[x0, yb], [x0 + s, yb], apex])} fill={C.blue} opacity={0.14} /><polygon points={path([[x0, yb], [x0 + s, yb], apex])} fill="none" stroke={C.blue} strokeWidth={1.4} />
          <g clipPath="url(#bx-prism)">
            <RayLine pts={[start, entry]} color="currentColor" width={4} />
            {rays.map((r) => <g key={r.l}><polyline points={path([entry, r.p])} fill="none" stroke={wavelengthColor(r.l * 1000)} strokeWidth={1.6} />{r.out && <polyline points={path([r.p, r.out])} fill="none" stroke={wavelengthColor(r.l * 1000)} strokeWidth={3} />}</g>)}
          </g>
          <text x={14} y={22}>white light in</text><text x={486} y={22} textAnchor="end">red bends least, violet most</text>
        </Draw>
      }>
        <div className="bx-ctl"><span>Glass</span><Segmented small value={g} onChange={setG} options={[{ value: 'crown', label: GLASS.crown.name }, { value: 'flint', label: GLASS.flint.name }]} /></div>
        <Slider label="Angle of incidence" value={i} min={45} max={80} step={0.5} digits={1} unit="°" onChange={setI} />
        <Facts items={[['Red (650 nm) turned by', red === null ? 'totally reflected' : `${red.toFixed(1)}°`], ['Violet (420 nm) turned by', vio === null ? 'totally reflected' : `${vio.toFixed(1)}°`], ['Color spread', red === null || vio === null ? '—' : `${(vio - red).toFixed(1)}°`], ['Abbe number V', G.V]]} />
        <Verdict>Low Abbe number means strong dispersion. A lens is a stack of thin prisms, so the same spread appears in lenses as chromatic aberration.</Verdict>
      </Split>
    </div>
  );
}

const CASES: { name: string; f: number; s: number; use: string }[] = [
  { name: 'Far away', f: 50, s: 195, use: 'camera, eye' }, { name: 'At 2f', f: 50, s: 100, use: '1:1 copy, relay' }, { name: 'Between f and 2f', f: 50, s: 75, use: 'projector, microscope objective' },
  { name: 'Inside f', f: 50, s: 28, use: 'magnifying glass, eyepiece' }, { name: 'Diverging lens', f: -50, s: 90, use: 'glasses for nearsighted eyes, viewfinder' },
];
/** Move the object and see where the image forms, and whether it is real or virtual. */
export function ImageFinderLab() {
  const [f, setF] = useState(50), [s, setS] = useState(100);
  const im = thinImage(f, s), k = 1.25, X = 262, Y = 140, h = 26;
  const xo = X - s * k, xi = X + im.si * k, yo = Y - h, yi = Y + (isFinite(im.m) ? -im.m * h : 0), far = 540;
  const seen = isFinite(im.si) && xi > 6 && xi < 514 && Math.abs(im.m) * h < 128;
  // slope after the lens of a ray from the object tip that meets the lens at height y (px)
  const out = (yl: number): Pt[] => { const y = Y - yl, slope = (y - h) / (s * k) - y / (f * k); return [[xo, yo], [X, yl], [far, yl - slope * (far - X)]]; };
  const yF = Math.abs(s - f) < 0.5 ? null : Y + (h * f) / (s - f); // aimed at (or through) the front focus
  const rays: [number, string][] = [[yo, C.red], [Y, C.green], ...(yF !== null && Math.abs(yF - Y) < 105 ? [[yF, C.purple] as [number, string]] : [])];
  const pick = (c: typeof CASES[number]) => { setF(c.f); setS(c.s); };
  return (
    <div className="demo">
      <div className="bx-chips">{CASES.map((c) => <button key={c.name} className={f === c.f && s === c.s ? 'on' : ''} onClick={() => pick(c)}><b>{c.name}</b><span>{c.use}</span></button>)}</div>
      <Draw w={520} h={280} max={760} label="Object, lens and image with three construction rays">
        <defs><clipPath id="bx-img"><rect width={520} height={280} /></clipPath></defs>
        <line x1={0} x2={520} y1={Y} y2={Y} className="ax" />
        <polygon points={f > 0 ? lensPath(X - 6, Y, 1 / 520, -1 / 520, 12, 110) : lensPath(X - 3, Y, -1 / 560, 1 / 560, 6, 110)} fill={C.blue} fillOpacity={0.16} stroke={C.blue} />
        {[-1, 1].map((d) => <g key={d}><circle cx={X + d * 50 * k} cy={Y} r={3} fill="currentColor" /><text x={X + d * 50 * k} y={Y + 17} textAnchor="middle">{(d > 0) === (f > 0) ? 'F′' : 'F'}</text></g>)}
        <g clipPath="url(#bx-img)">
          {rays.map(([yl, c]) => { const r = out(yl); return <g key={c}><RayLine pts={r} color={c} head={null} />{im.si < 0 && isFinite(im.si) && <polyline points={path([r[1], [xi, yi]])} fill="none" stroke={c} strokeDasharray="4 4" opacity={0.6} />}</g>; })}
          <Thing x={xo} y0={Y} y1={yo} />
          {isFinite(im.si) && <Thing x={xi} y0={Y} y1={yi} color={im.real ? C.gold : C.gray} dash={!im.real} />}
        </g>
        <text x={Math.max(26, xo)} y={yo - 8} textAnchor="middle">object</text>
        {seen && <text x={Math.min(478, Math.max(44, xi))} y={im.upright ? yi - 8 : yi + 16} textAnchor="middle" style={{ fill: im.real ? C.gold : C.gray, fontWeight: 600 }}>{im.real ? 'real image' : 'virtual image'}</text>}
        {!seen && <text x={512} y={20} textAnchor="end" className="m">{isFinite(im.si) ? (im.si > 0 ? 'image beyond the drawing →' : '← virtual image beyond the drawing') : 'rays leave parallel: image at infinity'}</text>}
      </Draw>
      <div className="cols cols-2">
        <Slider label="Object distance s" value={s} min={15} max={200} step={1} digits={0} unit="mm" onChange={setS} />
        <Facts items={[['Image distance s′', isFinite(im.si) ? `${fmt(im.si, 4)} mm` : '∞'], ['Magnification m', isFinite(im.m) ? `${fmt(im.m, 3)}×` : '∞']]} />
      </div>
      <Verdict>{!isFinite(im.si) ? 'The object sits exactly in the focal plane, so the light leaves as a parallel beam and never forms an image. This is how a collimator works.'
        : im.real ? <><b>Real image</b>, upside down, {Math.abs(im.m) > 1.02 ? 'enlarged' : Math.abs(im.m) < 0.98 ? 'reduced' : 'the same size'}. The rays really meet there, so a screen or a sensor would show it.</>
        : <><b>Virtual image</b>, upright, {im.m > 1 ? 'enlarged' : 'reduced'}. The rays only seem to come from there (dashed). A screen there shows nothing, but an eye looking into the lens sees it.</>}</Verdict>
    </div>
  );
}

/** Bend and thicken a lens of fixed focal length: the principal planes move, and with them the back focal distance. */
export function FocalDistancesLab() {
  const [q, setQ] = useState(1), [t, setT] = useState(16);
  const f = 100, n = 1.52, { c1, c2 } = bentLens(q, f, n, t), L = thickLens(c1, c2, n, t), k = 2.7, X = 120, Y = 108, hh = 62;
  const xb = X + t * k, xF = xb + L.bfd * k, xH = xb + L.Hp * k, xHf = X + L.H * k, y = Y - 40;
  const shape = Math.abs(q) < 0.1 ? 'symmetric' : Math.abs(Math.abs(q) - 1) < 0.1 ? 'flat on one side' : Math.abs(q) > 1 ? 'meniscus' : 'unequal curves';
  return (
    <div className="demo">
      <Draw w={520} h={232} max={760} label="Thick lens with its principal planes, effective focal length and back focal distance">
        <line x1={0} x2={520} y1={Y} y2={Y} className="ax" />
        <polygon points={lensPath(X, Y, c1 / k, c2 / k, t * k, hh)} fill={C.blue} fillOpacity={0.16} stroke={C.blue} />
        <line x1={xHf} x2={xHf} y1={Y - 74} y2={Y + 66} stroke={C.gray} strokeDasharray="4 3" /><line x1={xH} x2={xH} y1={Y - 74} y2={Y + 66} stroke={C.purple} strokeDasharray="4 3" strokeWidth={1.6} />
        <text x={xHf - 4} y={Y - 80} textAnchor="end" className="m">H</text><text x={xH + 4} y={Y - 80} style={{ fill: C.purple }}>H′</text>
        <polyline points={path([[10, y], [xH, y], [xF, Y]])} fill="none" stroke={C.red} strokeWidth={1.8} /><polyline points={path([[10, 2 * Y - y], [xH, 2 * Y - y], [xF, Y]])} fill="none" stroke={C.red} strokeWidth={1.8} opacity={0.5} />
        <circle cx={xF} cy={Y} r={3.5} fill={C.red} /><text x={xF + 6} y={Y - 7}>F′</text>
        <Dim x1={xH} x2={xF} y={Y + 80} color={C.purple}>EFL = {L.efl.toFixed(0)} mm, from H′</Dim>
        <Dim x1={xb} x2={xF} y={Y + 108} color={C.green}>BFD = {L.bfd.toFixed(1)} mm, from the glass</Dim>
      </Draw>
      <div className="cols cols-2">
        <Slider label="Lens shape (bending)" value={q} min={-2.5} max={2.5} step={0.1} digits={1} onChange={setQ} />
        <Slider label="Center thickness" value={t} min={4} max={24} step={1} digits={0} unit="mm" onChange={setT} />
      </div>
      <Verdict>Shape: {shape}. The focal length stays 100 mm, but the distance from the glass to the focus is {L.bfd.toFixed(1)} mm. A ray traced through the glass leaves as if it had bent once, at H′.</Verdict>
    </div>
  );
}
