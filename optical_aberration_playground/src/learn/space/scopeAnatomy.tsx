/**
 * Inside a typical ground telescope: cutaways of an achromatic refractor, an apochromatic refractor,
 * a Newtonian (Dobsonian) reflector and a Schmidt–Cassegrain, with every lens and mirror drawn, the
 * knobs a user turns, an eyepiece chooser and a live "view in the eyepiece" (focus, magnification,
 * true field, and the aberration each design shows: color fringes, coma at the edge).
 */
import { useState, type ReactElement } from 'react';
import { Segmented, Slider } from '../../ui/controls';
import { fmt } from '../../viz/format';
import { T } from '../kit';

type Pt = [number, number];
type Kind = 'achromat' | 'apo' | 'newton' | 'sct';

const GOLD = '#e0a526', GLASS = 'rgba(47,111,219,.16)', FLINT = 'rgba(123,92,196,.28)', ED = 'rgba(26,158,119,.25)', MIRROR = 'currentColor';

interface Scope {
  name: string; d: number; f: number; type: string;
  parts: { what: string; count: string }[];
  lenses: number; mirrors: number;
  knobs: { n: number; name: string; text: string }[];
  look: string;
}
const SCOPES: Record<Kind, Scope> = {
  achromat: {
    name: 'Achromatic refractor', d: 80, f: 600, type: 'lens',
    parts: [{ what: 'Objective', count: '2 lenses: a crown-glass and a flint-glass element (an achromatic doublet)' }, { what: 'Star diagonal', count: '1 flat mirror (or a prism)' }, { what: 'Eyepiece', count: '4 lenses (Plössl) to 6–8 (wide field)' }],
    lenses: 6, mirrors: 1,
    knobs: [
      { n: 1, name: 'Focus knob', text: 'turns a rack-and-pinion or Crayford focuser that slides the eyepiece in and out by a few millimeters.' },
      { n: 2, name: 'Eyepiece', text: 'swap it to change magnification; the telescope itself never changes.' },
      { n: 3, name: 'Star diagonal', text: 'folds the light 90° so you can look down into it comfortably; the image is mirror-reversed.' },
      { n: 4, name: 'Finder scope', text: 'a small, low-power telescope on top, aligned with the main one, to point at things.' },
      { n: 5, name: 'Dew shield', text: 'a tube in front of the lens that slows dew forming on it; refractors rarely need any optical adjustment.' },
    ],
    look: 'Two glasses bring red and blue to almost the same focus, but violet still focuses a little apart: bright stars and the Moon’s edge show a faint purple fringe.',
  },
  apo: {
    name: 'Apochromatic refractor', d: 102, f: 714, type: 'lens',
    parts: [{ what: 'Objective', count: '3 lenses, one of extra-low-dispersion (ED) glass (an apochromatic triplet)' }, { what: 'Field flattener (for photography)', count: 'often 2–4 more lenses' }, { what: 'Star diagonal', count: '1 flat mirror' }, { what: 'Eyepiece', count: '4–8 lenses' }],
    lenses: 7, mirrors: 1,
    knobs: [
      { n: 1, name: 'Focus knob', text: 'a smooth Crayford or rack-and-pinion focuser, often with a 10:1 fine-focus knob for cameras.' },
      { n: 2, name: 'Eyepiece', text: 'swap it to change magnification.' },
      { n: 3, name: 'Star diagonal', text: 'folds the light for comfortable viewing.' },
      { n: 4, name: 'Finder scope', text: 'for pointing.' },
      { n: 5, name: 'Dew shield', text: 'slides out in front of the lens.' },
    ],
    look: 'Three glasses bring three colors to one focus: no visible color fringe. The price is a lens that costs much more per centimeter of aperture.',
  },
  newton: {
    name: 'Newtonian reflector (Dobsonian)', d: 203, f: 1200, type: 'mirror',
    parts: [{ what: 'Primary mirror', count: '1 concave parabolic mirror' }, { what: 'Secondary (diagonal) mirror', count: '1 small flat mirror on a spider, at 45°' }, { what: 'Coma corrector (optional)', count: '2–4 lenses' }, { what: 'Eyepiece', count: '4–8 lenses' }],
    lenses: 4, mirrors: 2,
    knobs: [
      { n: 1, name: 'Focus knob', text: 'on the side of the tube near the top; moves the eyepiece in and out.' },
      { n: 2, name: 'Eyepiece', text: 'sticks out of the side of the tube; swap it to change magnification.' },
      { n: 3, name: 'Collimation screws', text: 'three on the secondary holder and three behind the primary mirror. Mirrors drift out of line when the telescope is moved, so you tilt them back into line with a collimation cap or laser.' },
      { n: 4, name: 'Finder scope', text: 'for pointing.' },
      { n: 5, name: 'Mount', text: 'a Dobsonian is a simple rocker box: push the tube up-down and left-right by hand.' },
    ],
    look: 'A parabolic mirror is perfect on axis, but off axis it shows coma: stars near the edge of the field look like little comets pointing outward, worse at fast focal ratios.',
  },
  sct: {
    name: 'Schmidt–Cassegrain (SCT)', d: 203, f: 2032, type: 'catadioptric',
    parts: [{ what: 'Schmidt corrector plate', count: '1 thin aspheric lens across the front' }, { what: 'Primary mirror', count: '1 concave spherical mirror with a hole in the middle' }, { what: 'Secondary mirror', count: '1 small convex mirror glued to the corrector' }, { what: 'Star diagonal', count: '1 flat mirror' }, { what: 'Eyepiece', count: '4–8 lenses' }],
    lenses: 5, mirrors: 3,
    knobs: [
      { n: 1, name: 'Focus knob', text: 'at the back, it slides the primary mirror back and forth along a central tube; the image can jump slightly (“image shift”).' },
      { n: 2, name: 'Eyepiece', text: 'in the diagonal at the back; swap it to change magnification.' },
      { n: 3, name: 'Collimation screws', text: 'three small screws on the secondary at the front of the corrector.' },
      { n: 4, name: 'Finder scope', text: 'for pointing.' },
      { n: 5, name: 'Dew shield', text: 'the corrector plate dews up easily; a shield or a heater strip keeps it clear.' },
    ],
    look: 'The thin corrector cancels the spherical aberration of the spherical primary, and the folded light path packs a 2 m focal length into a 0.5 m tube. The central obstruction slightly lowers contrast.',
  },
};

interface EP { name: string; fe: number; afov: number; n: number }
const EYEPIECES: EP[] = [
  { name: '32 mm Plössl', fe: 32, afov: 50, n: 4 },
  { name: '25 mm Plössl', fe: 25, afov: 52, n: 4 },
  { name: '10 mm Plössl', fe: 10, afov: 52, n: 4 },
  { name: '6 mm wide-field', fe: 6, afov: 68, n: 6 },
];

/* ------------------------------------------------------------------ geometry helpers */

function reflect(p: Pt, a: Pt, dir: Pt): Pt {
  const L = Math.hypot(dir[0], dir[1]), ux = dir[0] / L, uy = dir[1] / L;
  const d = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy, qx = a[0] + d * ux, qy = a[1] + d * uy;
  return [2 * qx - p[0], 2 * qy - p[1]];
}
/** Fold a polyline at a flat mirror of half-length `half` (line through a along dir). */
function fold(path: Pt[], a: Pt, dir: Pt, half: number): Pt[] {
  const side = (p: Pt) => (p[0] - a[0]) * dir[1] - (p[1] - a[1]) * dir[0];
  const out: Pt[] = [path[0]];
  let crossed = false;
  for (let i = 1; i < path.length; i++) {
    const p0 = path[i - 1], p1 = path[i];
    if (crossed) { out.push(reflect(p1, a, dir)); continue; }
    const s0 = side(p0), s1 = side(p1);
    if (s0 * s1 < 0) {
      const t = s0 / (s0 - s1), q: Pt = [p0[0] + t * (p1[0] - p0[0]), p0[1] + t * (p1[1] - p0[1])];
      if (Math.hypot(q[0] - a[0], q[1] - a[1]) <= half) { out.push(q); crossed = true; out.push(reflect(p1, a, dir)); continue; }
    }
    out.push(p1);
  }
  return out;
}
/** After the (folded, upward-going) focus: rays diverge to the eyepiece, which sends them out (parallel when in focus). */
function tail(path: Pt[], fe: number, dz: number, L: number): Pt[] {
  const F = path[path.length - 1], P = path[path.length - 2];
  const s = (F[0] - P[0]) / (P[1] - F[1]); // lateral slope per unit of upward travel
  const E: Pt = [F[0] + s * (fe + dz), F[1] - (fe + dz)];
  const s2 = -s * dz / fe;
  return [...path, E, [E[0] + s2 * L, E[1] - L]];
}
const poly = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const lensPath = (x: number, c: number, h: number, wl: number, wr: number) => `M${x},${c - h} Q${x - wl},${c} ${x},${c + h} L${x + 1},${c + h} Q${x + 1 + wr},${c} ${x + 1},${c - h} Z`;

/* ------------------------------------------------------------------ drawing of one telescope */

function Cutaway({ kind, ep, dz }: { kind: Kind; ep: EP; dz: number }) {
  const W = 540, H = 262, c = 166, FE = 20, DZ = dz * 5, EYE = 26;
  const rays: Pt[][] = [];
  const parts: ReactElement[] = [];
  const labels: { n: number; x: number; y: number }[] = [];
  let epX = 0, epY = 0;

  if (kind === 'achromat' || kind === 'apo') {
    const x0 = 70, f = 320, F = x0 + f, xd = 368, hs = [-34, -17, 17, 34];
    for (const h of hs) {
      const up = fold([[6, c + h], [x0, c + h], [F, c]], [xd, c], [1, -1], 26);
      rays.push(tail(up, FE, DZ, EYE));
    }
    epX = xd; epY = c - (F - xd) - FE - DZ;
    parts.push(<rect key="tube" x={x0 - 4} y={c - 44} width={xd - x0 - 6} height={88} rx={3} className="sa-tube" />);
    parts.push(<rect key="dew" x={x0 - 40} y={c - 48} width={36} height={96} rx={2} className="sa-tube sa-dew" />);
    parts.push(<rect key="diag" x={xd - 14} y={c - 16} width={28} height={30} rx={3} className="sa-tube" />);
    parts.push(<line key="dm" x1={xd - 12} y1={c + 12} x2={xd + 12} y2={c - 12} stroke={MIRROR} strokeWidth={2.5} />);
    if (kind === 'achromat') {
      parts.push(<path key="l1" d={lensPath(x0 - 3, c, 40, 9, 9)} style={{ fill: GLASS }} stroke="#2f6fdb" />);
      parts.push(<path key="l2" d={`M${x0 + 7},${c - 40} Q${x0 + 1},${c} ${x0 + 7},${c + 40} L${x0 + 11},${c + 40} Q${x0 + 13},${c} ${x0 + 11},${c - 40} Z`} style={{ fill: FLINT }} stroke="#7b5cc4" />);
    } else {
      parts.push(<path key="l1" d={lensPath(x0 - 6, c, 40, 7, 7)} style={{ fill: GLASS }} stroke="#2f6fdb" />);
      parts.push(<path key="l2" d={lensPath(x0 + 4, c, 40, 6, 6)} style={{ fill: ED }} stroke="#1a9e77" />);
      parts.push(<path key="l3" d={`M${x0 + 14},${c - 40} Q${x0 + 9},${c} ${x0 + 14},${c + 40} L${x0 + 18},${c + 40} Q${x0 + 20},${c} ${x0 + 18},${c - 40} Z`} style={{ fill: FLINT }} stroke="#7b5cc4" />);
    }
    parts.push(<rect key="foc" x={xd - 9} y={c - 52} width={18} height={36} className="sa-tube" />);
    parts.push(<circle key="knob" cx={xd - 16} cy={c - 34} r={6} className="sa-knob" />);
    parts.push(<rect key="finder" x={150} y={c - 66} width={70} height={12} rx={3} className="sa-tube" />);
    labels.push({ n: 1, x: xd - 32, y: c - 34 }, { n: 2, x: xd + 26, y: epY + 4 }, { n: 3, x: xd + 26, y: c + 4 }, { n: 4, x: 185, y: c - 76 }, { n: 5, x: x0 - 22, y: c - 56 });
    parts.push(<text key="t1" x={x0 - 40} y={c + 62} className="tiny">objective: {kind === 'achromat' ? '2 lenses' : '3 lenses (green: ED glass)'}</text>);
  } else if (kind === 'newton') {
    const xp = 470, f = 400, F = xp - f, xs = 160, hs = [-38, -24, 24, 38];
    for (const h of hs) {
      const x = xp - (h * h) / (4 * f);
      const up = fold([[6, c + h], [x, c + h], [F, c]], [xs, c], [1, 1], 15);
      rays.push(tail(up, FE, DZ, EYE));
    }
    epX = xs; epY = c - (xs - F) - FE - DZ;
    parts.push(<rect key="tube" x={40} y={c - 48} width={xp - 30} height={96} rx={3} className="sa-tube" />);
    parts.push(<path key="pm" d={Array.from({ length: 21 }, (_, i) => { const y = -44 + (i / 20) * 88; return `${i ? 'L' : 'M'}${(xp - (y * y) / (4 * f)).toFixed(1)},${(c + y).toFixed(1)}`; }).join(' ')} stroke={MIRROR} strokeWidth={4} />);
    parts.push(<line key="sm" x1={xs - 9} y1={c - 9} x2={xs + 9} y2={c + 9} stroke={MIRROR} strokeWidth={3} />);
    parts.push(<line key="spider" x1={xs} y1={c - 48} x2={xs} y2={c - 9} stroke="var(--muted)" strokeWidth={0.8} />);
    parts.push(<rect key="foc" x={xs - 9} y={c - 70} width={18} height={22} className="sa-tube" />);
    parts.push(<circle key="knob" cx={xs + 16} cy={c - 58} r={6} className="sa-knob" />);
    for (const y of [-30, 0, 30]) parts.push(<circle key={`cs${y}`} cx={xp + 12} cy={c + y} r={3} className="sa-knob" />);
    parts.push(<rect key="finder" x={250} y={c - 70} width={70} height={12} rx={3} className="sa-tube" />);
    labels.push({ n: 1, x: xs + 30, y: c - 58 }, { n: 2, x: xs + 26, y: epY + 4 }, { n: 3, x: xp + 28, y: c + 4 }, { n: 4, x: 285, y: c - 80 }, { n: 5, x: 260, y: c + 66 });
    parts.push(<text key="t1" x={xp - 10} y={c + 62} textAnchor="end" className="tiny">parabolic primary mirror</text>);
    parts.push(<text key="t2" x={xs - 14} y={c + 26} textAnchor="end" className="tiny">flat secondary</text>);
    parts.push(<text key="t3" x={260} y={c + 80} textAnchor="middle" className="tiny">rocker-box mount (not drawn)</text>);
  } else {
    const x0 = 90, xp = 330, F1 = xp - 270, xs = 98, xf = 420, xd = 398, hs = [-40, -26, 26, 40];
    for (const h of hs) {
      const x = xp - (h * h) / (4 * 270), yS = c + h * ((xs - F1) / (x - F1));
      const up = fold([[6, c + h], [x0, c + h], [x, c + h], [xs, yS], [xf, c]], [xd, c], [1, -1], 18);
      rays.push(tail(up, FE, DZ, EYE));
    }
    epX = xd; epY = c - (xf - xd) - FE - DZ;
    parts.push(<rect key="tube" x={x0 - 4} y={c - 48} width={xp - x0 + 20} height={96} rx={6} className="sa-tube" />);
    parts.push(<rect key="dew" x={x0 - 44} y={c - 50} width={40} height={100} rx={2} className="sa-tube sa-dew" />);
    parts.push(<path key="corr" d={`M${x0},${c - 46} Q${x0 + 4},${c - 23} ${x0},${c} Q${x0 + 4},${c + 23} ${x0},${c + 46} L${x0 + 3},${c + 46} Q${x0 + 7},${c + 23} ${x0 + 3},${c} Q${x0 + 7},${c - 23} ${x0 + 3},${c - 46} Z`} style={{ fill: GLASS }} stroke="#2f6fdb" />);
    parts.push(<path key="sec" d={`M${xs + 2},${c - 12} Q${xs + 7},${c} ${xs + 2},${c + 12}`} stroke={MIRROR} strokeWidth={3} />);
    for (const sgn of [-1, 1]) parts.push(<path key={`pm${sgn}`} d={Array.from({ length: 11 }, (_, i) => { const y = sgn * (8 + (i / 10) * 36); return `${i ? 'L' : 'M'}${(xp - (y * y) / 1080).toFixed(1)},${(c + y).toFixed(1)}`; }).join(' ')} stroke={MIRROR} strokeWidth={4} />);
    parts.push(<rect key="baffle" x={xp - 40} y={c - 6} width={70} height={12} className="sa-tube" />);
    parts.push(<rect key="diag" x={xd - 14} y={c - 14} width={28} height={28} rx={3} className="sa-tube" />);
    parts.push(<line key="dm" x1={xd - 11} y1={c + 11} x2={xd + 11} y2={c - 11} stroke={MIRROR} strokeWidth={2.5} />);
    parts.push(<circle key="knob" cx={xp + 22} cy={c + 34} r={6} className="sa-knob" />);
    for (const y of [-6, 6]) parts.push(<circle key={`cs${y}`} cx={x0 - 2} cy={c + y} r={2} className="sa-knob" />);
    parts.push(<rect key="finder" x={170} y={c - 70} width={70} height={12} rx={3} className="sa-tube" />);
    labels.push({ n: 1, x: xp + 36, y: c + 38 }, { n: 2, x: xd + 26, y: epY + 4 }, { n: 3, x: x0 - 16, y: c - 60 }, { n: 4, x: 205, y: c - 80 }, { n: 5, x: x0 - 30, y: c + 66 });
    parts.push(<text key="t1" x={x0 + 8} y={c + 62} className="tiny">corrector plate</text>);
    parts.push(<text key="t2" x={xp - 6} y={c - 56} textAnchor="middle" className="tiny">spherical primary</text>);
    parts.push(<text key="t3" x={xs + 10} y={c - 18} className="tiny">convex secondary</text>);
  }
  // eyepiece barrel and its elements (drawn vertically: the light goes up)
  const epH = 8 + ep.n * 5;
  parts.push(<rect key="ep" x={epX - 11} y={epY - epH / 2} width={22} height={epH} rx={3} className="sa-tube sa-ep" />);
  for (let k = 0; k < ep.n; k++) {
    const y = epY - epH / 2 + 6 + k * 5;
    parts.push(<ellipse key={`e${k}`} cx={epX} cy={y} rx={9} ry={1.8} style={{ fill: k % 2 ? FLINT : GLASS }} />);
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cutaway of a ${SCOPES[kind].name} with its lenses, mirrors and controls`}>
      <line x1={0} x2={W} y1={c} y2={c} className="axis" />
      {parts}
      {rays.map((r, i) => <polyline key={i} points={poly(r)} stroke={GOLD} strokeWidth={1.1} strokeOpacity={0.9} />)}
      <text x={epX} y={epY - epH / 2 - EYE - 4} textAnchor="middle" className="tiny">your eye</text>
      {labels.map((l) => <g key={l.n}><circle cx={l.x} cy={l.y - 3} r={7} className="sa-num" /><text x={l.x} y={l.y} textAnchor="middle" className="sa-numt">{l.n}</text></g>)}
    </svg>
  );
}

/* ------------------------------------------------------------------ view in the eyepiece */

const STARS: [number, number, number][] = [[0.05, 0.02, 3], [0.35, -0.2, 2], [-0.42, 0.3, 2.4], [0.7, 0.55, 2], [-0.8, -0.35, 2.2], [0.15, -0.75, 1.8], [-0.2, 0.85, 1.6], [1.1, -0.1, 2], [-1.15, 0.6, 1.8], [0.9, -0.9, 1.6]];

function EyepieceView({ kind, ep, dz, target }: { kind: Kind; ep: EP; dz: number; target: 'moon' | 'stars' }) {
  const s = SCOPES[kind], M = s.f / ep.fe, tfov = ep.afov / M, R = 86, C = 95;
  const blurRad = Math.abs(dz) * (s.d / s.f) / ep.fe; // angular blur in the eyepiece, radians
  const blur = Math.min(14, (blurRad / ((ep.afov * Math.PI) / 360)) * R) / 2 + 0.3;
  const degPx = R / (tfov / 2);
  const coma = kind === 'newton' ? 2.2 : kind === 'sct' ? 0.5 : 0;
  return (
    <svg viewBox="0 0 190 190" role="img" aria-label="What you see in the eyepiece">
      <defs>
        <clipPath id="sa-field"><circle cx={C} cy={C} r={R} /></clipPath>
        <filter id="sa-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={blur} /></filter>
      </defs>
      <circle cx={C} cy={C} r={R} style={{ fill: '#05070d' }} />
      <g clipPath="url(#sa-field)">
        <g filter="url(#sa-blur)">
          {target === 'moon' ? (
            <g>
              {kind === 'achromat' && <circle cx={C} cy={C} r={0.259 * degPx + 1.5} style={{ fill: 'none' }} stroke="#9b6cff" strokeOpacity={0.55} strokeWidth={2.5} />}
              <circle cx={C} cy={C} r={0.259 * degPx} style={{ fill: '#c9c6bd' }} />
              {[[-0.08, -0.06, 0.05], [0.07, 0.04, 0.035], [0.02, 0.12, 0.03], [-0.12, 0.08, 0.025], [0.11, -0.1, 0.04], [-0.02, -0.16, 0.02]].map(([x, y, r], i) => <circle key={i} cx={C + x * degPx} cy={C + y * degPx} r={r * degPx} style={{ fill: '#8f8b82', fillOpacity: 0.7 }} />)}
            </g>
          ) : STARS.map(([x, y, m], i) => {
            const px = C + x * degPx * 0.5, py = C + y * degPx * 0.5, rr = Math.hypot(px - C, py - C) / R, ang = (Math.atan2(py - C, px - C) * 180) / Math.PI;
            return (
              <g key={i} transform={`translate(${px},${py}) rotate(${ang})`}>
                {kind === 'achromat' && m > 2.2 && <circle r={m + 2.5} style={{ fill: '#9b6cff', fillOpacity: 0.3 }} />}
                <ellipse rx={m * 0.7 + coma * rr * rr * 4} ry={m * 0.7} cx={coma * rr * rr * 3} style={{ fill: '#fff', fillOpacity: 0.35 }} />
                <circle r={m * 0.55} style={{ fill: '#fff' }} />
              </g>
            );
          })}
        </g>
      </g>
      <circle cx={C} cy={C} r={R} style={{ fill: 'none' }} stroke="var(--border)" strokeWidth={2} />
    </svg>
  );
}

/* ------------------------------------------------------------------ the lab */

export function ScopeAnatomyLab() {
  const [kind, setKind] = useState<Kind>('newton');
  const [epI, setEpI] = useState(1);
  const [dz, setDz] = useState(1.2);
  const [target, setTarget] = useState<'moon' | 'stars'>('moon');
  const s = SCOPES[kind], ep = EYEPIECES[epI];
  const M = s.f / ep.fe, exitPupil = s.d / M, tfov = ep.afov / M, maxM = 2 * s.d;
  return (
    <div className="demo">
      <Segmented value={kind} onChange={(k) => { setKind(k); setDz(1.2); }} options={[{ value: 'achromat', label: 'Achromatic refractor' }, { value: 'apo', label: 'Apochromatic refractor' }, { value: 'newton', label: 'Newtonian reflector' }, { value: 'sct', label: 'Schmidt–Cassegrain' }]} />
      <div className="small muted" style={{ margin: '6px 0' }}>{s.name}: aperture {s.d} mm, focal length {s.f} mm (f/{fmt(s.f / s.d, 2)}). Glass in the light path with this eyepiece: <b>{s.lenses - 4 + ep.n} lens elements</b> and <b>{s.mirrors} mirror{s.mirrors > 1 ? 's' : ''}</b>.</div>
      <figure className="fig fig-wide sa-fig"><Cutaway kind={kind} ep={ep} dz={dz} /></figure>
      <div className="sa-row">
        <div className="sa-controls">
          <div className="small muted">② Eyepiece (focal length, number of lenses)</div>
          <div className="row tight wrap">{EYEPIECES.map((e, i) => <button key={e.name} className={`chip ${i === epI ? 'on' : ''}`} onClick={() => setEpI(i)}>{e.name}, {e.n} lenses</button>)}</div>
          <Slider label="① Focus knob (eyepiece position from best focus)" value={dz} min={-3} max={3} step={0.05} digits={2} unit="mm" onChange={setDz} />
          <div className="row tight"><button className="btn" onClick={() => setDz(0)}>find focus</button><Segmented small value={target} onChange={setTarget} options={[{ value: 'moon', label: 'Moon' }, { value: 'stars', label: 'star field' }]} /></div>
          <table className="calc-table">
            <tbody>
              <tr><td><T id="angular-magnification">Magnification</T> = f<sub>telescope</sub> / f<sub>eyepiece</sub></td><td><b>{fmt(M, 3)}×</b>{M > maxM ? ' (too much: beyond about 2× the aperture in mm the image only gets bigger and dimmer)' : ''}</td></tr>
              <tr><td>True field of view (eyepiece field / magnification)</td><td><b>{fmt(tfov, 2)}°</b> (the Moon is 0.5°)</td></tr>
              <tr><td><T id="exit-pupil">Exit pupil</T> = aperture / magnification</td><td><b>{fmt(exitPupil, 2)} mm</b>{exitPupil > 7 ? ' (wider than your eye’s pupil: some light is wasted)' : ''}</td></tr>
            </tbody>
          </table>
        </div>
        <figure className="sa-view"><EyepieceView kind={kind} ep={ep} dz={dz} target={target} /><figcaption>view in the eyepiece{Math.abs(dz) > 0.15 ? ': out of focus' : ': in focus'}</figcaption></figure>
      </div>
      <p className="note"><b>What this design shows you:</b> {s.look}</p>
      <div className="sa-legend">
        <div>
          <div className="small muted">What is inside</div>
          <table className="calc-table"><tbody>{s.parts.map((p) => <tr key={p.what}><td>{p.what}</td><td>{p.count}</td></tr>)}</tbody></table>
        </div>
        <div>
          <div className="small muted">What you adjust (numbers on the drawing)</div>
          <ol className="sa-knobs">{s.knobs.map((k) => <li key={k.n}><b>{k.name}:</b> {k.text}</li>)}</ol>
        </div>
      </div>
    </div>
  );
}
