/**
 * Overview page: what an aberration is, before any talk of "order". A side view of a lens
 * focusing light, with the ideal and the real wavefront and a spot at the paraxial image plane, driven
 * by a ladder of wavefront terms sorted by degree (piston, tilt and defocus, the five Seidel terms,
 * fifth order). Schematic: the shapes are exaggerated so the differences can be seen.
 */
import { useState } from 'react';
import { fmt } from '../viz/format';
import { chNum } from './chapters';

export type AbMode = 'perfect' | 'tilt' | 'defocus' | 'spherical' | 'coma' | 'fifth';

/** Wavefront error W(px, py) on the unit pupil (illustrative units, peak ≈ 1). */
export function abW(mode: AbMode, px: number, py: number): number {
  const r2 = px * px + py * py;
  switch (mode) {
    case 'tilt': return py;
    case 'defocus': return r2;
    case 'spherical': return r2 * r2;
    case 'coma': return r2 * py;
    case 'fifth': return r2 * r2 * r2;
    default: return 0;
  }
}

/**
 * Transverse ray error at the paraxial image plane, ε ∝ −∇W (one power of the pupil lower than W):
 * the reason a degree-4 wavefront term is a third-order ray aberration.
 */
export function abRayError(mode: AbMode, px: number, py: number): [number, number] {
  const h = 1e-5;
  const gx = (abW(mode, px + h, py) - abW(mode, px - h, py)) / (2 * h);
  const gy = (abW(mode, px, py + h) - abW(mode, px, py - h)) / (2 * h);
  return [-gx, -gy];
}

interface Rung { degree: number; ray: string; name: string; modes: { id: AbMode; label: string }[]; text: string }
const ladder = (): Rung[] => [
  { degree: 0, ray: '—', name: 'Piston', modes: [{ id: 'perfect', label: 'perfect lens' }], text: 'A constant delay of the whole wave. It changes nothing you can see: the perfect lens is the reference.' },
  { degree: 2, ray: 'first order (paraxial)', name: 'Tilt and defocus', modes: [{ id: 'tilt', label: 'tilt' }, { id: 'defocus', label: 'defocus' }], text: `The wavefront is still a perfect sphere, just centered somewhere else. The image stays sharp but moves sideways or along the axis, so moving the sensor fixes it. These terms are the paraxial (Gaussian) optics of Chapter ${chNum('apertures')}, not aberrations of image quality.` },
  { degree: 4, ray: 'third order (Seidel)', name: 'The five primary aberrations', modes: [{ id: 'spherical', label: 'spherical' }, { id: 'coma', label: 'coma' }], text: `The first terms that bend the wavefront out of a sphere, so no sensor position gives a point. There are five: spherical aberration, coma, astigmatism, field curvature and distortion. Two are shown here; all five are in Chapter ${chNum('seidel')}.` },
  { degree: 6, ray: 'fifth order', name: 'Higher-order aberrations', modes: [{ id: 'fifth', label: 'fifth-order spherical' }], text: 'Steeper at the edge of the pupil and usually much smaller. They matter in fast (high-NA) and wide-field lenses, and after the third-order terms have been corrected.' },
];

const RAY = '#2f6fdb', WAVE = '#e07a1f';

export function AberrationIntro() {
  const [mode, setMode] = useState<AbMode>('spherical');
  const W = 560, H = 230, cy = 115, lx = 80, F = 330, R = 82, rows = 9;
  const scale: Record<AbMode, number> = { perfect: 0, tilt: 16, defocus: 9, spherical: 6, coma: 7, fifth: 5 };
  const k = scale[mode];
  // meridional rays: from the lens at height y to the paraxial image plane at height εy
  const rays = Array.from({ length: rows }, (_, i) => {
    const rho = -1 + (2 * i) / (rows - 1), y = rho * R, ey = abRayError(mode, 0, rho)[1] * k;
    const x2 = lx + F + 95, t = (x2 - lx) / F;
    return { rho, pts: `${-10 + lx - 60},${cy - y} ${lx},${cy - y} ${x2},${cy - (y + (ey - y) * t)}` };
  });
  // ideal wavefront: an arc around the paraxial focus; real one: shifted along each ray by W (exaggerated)
  const r0 = 245, wk = 22;
  const arc = (withW: boolean) => Array.from({ length: 41 }, (_, i) => {
    const rho = -1 + i / 20, y = rho * R, dx = F, dy = -y, L = Math.hypot(dx, dy);
    const along = L - r0 + (withW ? abW(mode, 0, rho) * wk : 0);
    return [lx + (dx / L) * along, cy - (y + (dy / L) * along)] as [number, number];
  });
  const ideal = arc(false), real = arc(true);
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  // spot at the paraxial image plane, for rays filling the whole pupil
  const spot: [number, number][] = [];
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const px = i / 8, py = j / 8; if (px * px + py * py > 1) continue;
    const [ex, ey] = abRayError(mode, px, py); spot.push([ex * k * 1.6, ey * k * 1.6]);
  }
  const LADDER = ladder();
  const rung = LADDER.find((r) => r.modes.some((m) => m.id === mode))!;
  const pv = mode === 'perfect' ? 0 : 1;
  return (
    <div className="ab-intro">
      <div className="ab-figs">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Rays and wavefronts behind a lens, ideal and aberrated" className="ab-side">
          <line x1={6} x2={W - 6} y1={cy} y2={cy} className="ab-axis" />
          {rays.map((r, i) => <polyline key={i} points={r.pts} fill="none" stroke={RAY} strokeWidth={1.1} opacity={0.8} />)}
          <path d={`M${lx},${cy - R - 12} Q${lx + 16},${cy} ${lx},${cy + R + 12} Q${lx - 16},${cy} ${lx},${cy - R - 12}`} className="ab-lens" />
          <polygon points={pts([...ideal, ...[...real].reverse()])} fill={WAVE} opacity={0.25} />
          <polyline points={pts(ideal)} fill="none" stroke="var(--muted)" strokeDasharray="4 3" strokeWidth={1.2} />
          <polyline points={pts(real)} fill="none" stroke={WAVE} strokeWidth={2.2} />
          <line x1={lx + F} x2={lx + F} y1={cy - 70} y2={cy + 70} className="ab-plane" />
          <text x={lx + F} y={cy + 84} textAnchor="middle" className="ab-tiny">ideal image point</text>
          <text x={lx} y={cy - R - 18} textAnchor="middle" className="ab-tiny">lens</text>
          <text x={ideal[40][0] + 14} y={ideal[40][1] - 6} className="ab-tiny">{mode === 'perfect' ? 'wavefront: a perfect sphere' : 'dashed: ideal sphere · orange: real wavefront'}</text>
          <text x={10} y={H - 8} className="ab-tiny">schematic, wavefront and ray errors exaggerated</text>
        </svg>
        <svg viewBox="-60 -60 120 130" role="img" aria-label="Spot at the ideal image plane" className="ab-spot">
          <rect x={-56} y={-56} width={112} height={112} rx={8} className="ab-spotbg" />
          <line x1={-50} x2={50} y1={0} y2={0} className="ab-cross" /><line y1={-50} y2={50} x1={0} x2={0} className="ab-cross" />
          {spot.map(([x, y], i) => <circle key={i} cx={x} cy={-y} r={1.3} fill={RAY} />)}
          <text x={0} y={68} textAnchor="middle" className="ab-tiny">spot at the ideal image point</text>
        </svg>
      </div>
      <p className="ab-caption"><b>{rung.name}.</b> {rung.text} {mode !== 'perfect' && <>Peak wavefront error shown: {fmt(pv)} (arbitrary units); the orange band is W.</>}</p>
      <table className="ab-ladder">
        <thead><tr><th title="Total power of pupil ρ and field H in the term">Degree of W</th><th>Name</th><th>Ray error</th><th>Show</th></tr></thead>
        <tbody>
          {LADDER.map((r) => (
            <tr key={r.degree} className={r === rung ? 'on' : ''}>
              <td className="deg">{r.degree}</td>
              <td>{r.name}</td>
              <td>{r.ray}</td>
              <td>{r.modes.map((m) => <button key={m.id} className={`chip ${m.id === mode ? 'on' : ''}`} aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>{m.label}</button>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="ab-foot muted">Degree: the total power of the pupil coordinate ρ and the field coordinate H in a term of W. For example, coma W₁₃₁ H ρ³ cos θ has degree 1 + 3 = 4.</p>
    </div>
  );
}
