/** Shared pieces of the newer chapter demos: drawing area, arrows, dimension lines and a small list of readouts. */
import type { ReactNode } from 'react';

export const C = { blue: '#2f6fdb', red: '#d9532c', green: '#1a9e77', purple: '#9a5bd6', gold: '#c79a00', gray: '#7d8898' };
export type Pt = [number, number];
export const path = (p: Pt[]) => p.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join(' ');

export function Draw({ w = 520, h, label, children, max }: { w?: number; h: number; label: string; children: ReactNode; max?: number }) {
  return <svg className="bx-svg" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} style={{ maxWidth: Math.min(max ?? w * 1.25, w * 1.3) }}>{children}</svg>;
}

/** Polyline with an arrowhead at the middle of one segment. */
export function RayLine({ pts, color = C.red, dash, width = 1.8, opacity = 1, head = 0 }: { pts: Pt[]; color?: string; dash?: boolean; width?: number; opacity?: number; head?: number | null }) {
  const a = head === null ? null : pts[head], b = head === null ? null : pts[head + 1];
  let tri = null;
  if (a && b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 14) {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const q = (d: number, s: number): Pt => [mx + 6 * d * Math.cos(t + s * 0.45), my + 6 * d * Math.sin(t + s * 0.45)];
    tri = <polygon points={path([[mx + 3 * Math.cos(t), my + 3 * Math.sin(t)], q(-1, 1), q(-1, -1)])} fill={color} />;
  }
  return <g opacity={opacity}><polyline points={path(pts)} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dash ? '5 4' : undefined} />{tri}</g>;
}

/** Upright arrow for an object or an image. */
export function Thing({ x, y0, y1, color = 'currentColor', dash }: { x: number; y0: number; y1: number; color?: string; dash?: boolean }) {
  const s = Math.sign(y1 - y0) || -1, a = Math.min(9, Math.abs(y1 - y0) * 0.5);
  return <g><line x1={x} x2={x} y1={y0} y2={y1 - s * a * 0.6} stroke={color} strokeWidth={3} strokeDasharray={dash ? '4 3' : undefined} /><polygon points={path([[x, y1], [x - a * 0.6, y1 - s * a], [x + a * 0.6, y1 - s * a]])} fill={color} /></g>;
}

/** Horizontal dimension line with a centered label. */
export function Dim({ x1, x2, y, children, color = 'var(--muted)', below }: { x1: number; x2: number; y: number; children: ReactNode; color?: string; below?: boolean }) {
  return <g><line x1={x1} x2={x2} y1={y} y2={y} stroke={color} /><line x1={x1} x2={x1} y1={y - 4} y2={y + 4} stroke={color} /><line x1={x2} x2={x2} y1={y - 4} y2={y + 4} stroke={color} /><text x={(x1 + x2) / 2} y={below ? y + 15 : y - 6} textAnchor="middle" style={{ fill: color }}>{children}</text></g>;
}

/** Outline of a lens-like shape: curvatures c1, c2 (1/px, positive when the center is to the right), center thickness t, half height h. */
export function lensPath(x: number, y: number, c1: number, c2: number, t: number, h: number) {
  const sag = (c: number, r: number) => (Math.abs(c) < 1e-9 ? 0 : (c * r * r) / (1 + Math.sqrt(Math.max(0, 1 - c * c * r * r))));
  // a schematic lens drawn too thin for its height would cross itself at the rim: flatten it just enough
  const bulge = sag(c1, h) - sag(c2, h), k = bulge > t - 1.5 && bulge > 0 ? Math.max(0, t - 1.5) / bulge : 1;
  c1 *= k; c2 *= k;
  const f: string[] = [], b: string[] = [];
  for (let i = -12; i <= 12; i++) { const r = (i / 12) * h; f.push(`${(x + sag(c1, r)).toFixed(2)},${(y + r).toFixed(2)}`); b.unshift(`${(x + t + sag(c2, r)).toFixed(2)},${(y + r).toFixed(2)}`); }
  return [...f, ...b].join(' ');
}

export function Facts({ items }: { items: [label: ReactNode, value: ReactNode][] }) {
  return <dl className="bx-facts" aria-live="polite">{items.map(([l, v], i) => <div key={i}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>;
}

/** Figure on the left, controls and readouts on the right; stacked on narrow screens. */
export function Split({ fig, children }: { fig: ReactNode; children: ReactNode }) {
  return <div className="bx-split"><div>{fig}</div><div className="bx-side">{children}</div></div>;
}
export const Verdict = ({ children }: { children: ReactNode }) => <p className="bx-verdict" aria-live="polite">{children}</p>;
