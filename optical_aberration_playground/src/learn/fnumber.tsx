/**
 * "N = f/D: which f, which D?" Paraxial trace of a one- or two-element lens with an internal stop.
 * f is the effective focal length (EFL), measured from the rear principal plane P′ to the focus F′, not
 * the back focal distance from the last glass, nor the length of the lens. D is the entrance-pupil
 * diameter (the stop as seen from the front), not the diameter of the front glass.
 */
import { useState } from 'react';
import { Kind, Segmented, Slider } from '../ui/controls';

export interface Layout { f1: number; f2: number; d: number; s: number; front: number; name: string; note: string }
export const LAYOUTS: Record<string, Layout> = {
  thin: { f1: 100, f2: Infinity, d: 0, s: 0, front: 34, name: 'Single thin lens', note: 'The only case where "the focal length" is the distance from the glass to the focus.' },
  telephoto: { f1: 60, f2: -40, d: 35, s: 17, front: 46, name: 'Telephoto', note: 'Positive front group, negative rear group: P′ lies in front of the lens, so the EFL is longer than the lens itself.' },
  retrofocus: { f1: -60, f2: 50, d: 40, s: 20, front: 52, name: 'Retrofocus (wide-angle)', note: 'Negative front group, positive rear group: the focus is far behind the lens (long BFD), leaving room for a mirror or a beamsplitter, but the EFL is short.' },
};

/** Paraxial trace (thin lenses at x = 0 and x = d, stop of radius a at x = s). */
export function traceLayout(L: Layout, a: number) {
  const { f1, f2, d, s } = L;
  // entrance pupil: the stop imaged back through lens 1 (stop at the lens if s = 0)
  const mEP = s === 0 ? 1 : f1 / (f1 - s);
  const xEP = s === 0 ? 0 : -(s * f1) / (s - f1);
  const h = a * mEP; // marginal ray height entering parallel to the axis
  const u1 = -h / f1;
  const y2 = h + u1 * d;
  const u2 = isFinite(f2) ? u1 - y2 / f2 : u1;
  const bfd = -y2 / u2; // last lens → F′
  const xF = d + bfd;
  const efl = -h / u2; // P′ → F′
  const xP = xF - efl;
  return { h, u1, y2, u2, bfd, xF, efl, xP, xEP, dEP: 2 * h, N: efl / (2 * h), na: Math.abs(u2) };
}

export function WhichFocalLength() {
  const [kind, setKind] = useState<keyof typeof LAYOUTS>('telephoto');
  const [a, setA] = useState(9);
  const L = LAYOUTS[kind];
  const t = traceLayout(L, a);
  const xs = Math.min(t.xP, t.xEP, 0) - 30, xe = Math.max(t.xF, L.d) + 18;
  const W = 360, sc = (W - 20) / (xe - xs), X = (x: number) => 10 + (x - xs) * sc, ys = 2.1, Y0 = 98, Y = (y: number) => Y0 - y * ys;
  const wrong = [
    { label: 'BFD / D_EP', v: t.bfd / t.dEP, why: 'the distance from the last glass is not the focal length' },
    { label: 'EFL / D_front', v: t.efl / (2 * L.front), why: 'the front glass is not the pupil' },
    { label: 'lens length / D_EP', v: (L.d + t.bfd) / t.dEP, why: 'the physical length means nothing here' },
  ];
  const lens = (x: number, f: number, half: number) => <g>
    <ellipse cx={X(x)} cy={Y0} rx={4} ry={Math.min(half, 40) * ys} className={f < 0 ? 'fn-lens neg' : 'fn-lens'} />
    <text x={X(x)} y={Y0 + Math.min(half, 40) * ys + 10} textAnchor="middle" className="tiny">{f < 0 ? 'negative' : 'positive'}</text>
  </g>;
  const dim = (x1: number, x2: number, y: number, label: string, cls: string) => <g className={cls}>
    <line x1={X(x1)} y1={y} x2={X(x2)} y2={y} markerStart="url(#fn-arr)" markerEnd="url(#fn-arr)" />
    <line x1={X(x1)} y1={y - 4} x2={X(x1)} y2={y + 4} /><line x1={X(x2)} y1={y - 4} x2={X(x2)} y2={y + 4} />
    <text x={(X(x1) + X(x2)) / 2} y={y - 3} textAnchor="middle">{label}</text>
  </g>;
  const xIn = xs + 4;
  return (
    <div className="demo fn">
      <div className="row tight">
        <Segmented small value={kind} onChange={setKind} options={Object.entries(LAYOUTS).map(([k, v]) => ({ value: k as keyof typeof LAYOUTS, label: v.name }))} />
      </div>
      <Slider label="Aperture stop (iris) radius" value={a} min={3} max={16} step={0.5} onChange={setA} />
      <figure className="fig fn-fig">
        <svg viewBox="0 0 360 210" role="img" aria-label="Marginal ray through a lens system, with the rear principal plane, focal lengths and entrance pupil">
          <defs><marker id="fn-arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="fn-arrhead" /></marker></defs>
          <line x1={0} y1={Y0} x2={360} y2={Y0} className="axis" />
          {lens(0, L.f1, L.front)}
          {isFinite(L.f2) && lens(L.d, L.f2, Math.max(16, Math.abs(t.y2) + 6))}
          {/* stop */}
          <g className="fn-stop"><line x1={X(L.s)} y1={Y(a + 14)} x2={X(L.s)} y2={Y(a)} /><line x1={X(L.s)} y1={Y(-a)} x2={X(L.s)} y2={Y(-a - 14)} /></g>
          <text x={X(L.s)} y={Y(a + 14) - 3} textAnchor="middle" className="tiny">stop</text>
          {/* entrance pupil */}
          <line x1={X(t.xEP)} y1={Y(t.h)} x2={X(t.xEP)} y2={Y(-t.h)} className="fn-ep" />
          <g className="fn-legend"><line x1={8} y1={8} x2={8} y2={18} className="fn-ep" /><text x={14} y={16} className="tiny fn-ep-t">entrance pupil (D<tspan baselineShift="sub" fontSize="6">EP</tspan>): the stop seen from the front</text></g>
          {/* marginal ray */}
          <polyline points={`${X(xIn)},${Y(t.h)} ${X(0)},${Y(t.h)} ${X(L.d)},${Y(t.y2)} ${X(t.xF)},${Y(0)}`} className="fn-ray" />
          {/* extensions meeting at P′ */}
          <line x1={X(0)} y1={Y(t.h)} x2={X(t.xP)} y2={Y(t.h)} className="fn-ext" />
          <line x1={X(L.d)} y1={Y(t.y2)} x2={X(t.xP)} y2={Y(t.h)} className="fn-ext" />
          <line x1={X(t.xP)} y1={Y(t.h + 10)} x2={X(t.xP)} y2={Y(-26)} className="fn-pp" />
          <text x={X(t.xP)} y={Y(t.h + 10) - 3} textAnchor="middle" className="tiny fn-pp-t">P′</text>
          <circle cx={X(t.xF)} cy={Y0} r={2.5} className="fn-f" /><text x={X(t.xF)} y={Y0 - 6} textAnchor="middle" className="tiny">F′</text>
          {dim(t.xP, t.xF, Y(-30), `EFL = f = ${t.efl.toFixed(0)}`, 'fn-dim efl')}
          {dim(L.d, t.xF, Y(-42), `BFD = ${t.bfd.toFixed(0)}`, 'fn-dim bfd')}
        </svg>
        <figcaption>A ray entering parallel at the edge of the entrance pupil. Extend it forward and extend the ray that reaches the focus backward (dashed): they cross at the rear principal plane P′. The focal length in N = f/D is the distance P′ → F′. <span className="fig-kind">Paraxial thin lenses; heights ×{ys}.</span></figcaption>
      </figure>
      <div className="cols cols-2">
        <table className="calc-table">
          <tbody>
            <tr><td>Effective focal length (EFL), P′ → F′</td><td><b>{t.efl.toFixed(1)}</b></td></tr>
            <tr><td>Back focal distance (BFD), last lens → F′</td><td>{t.bfd.toFixed(1)}</td></tr>
            <tr><td>Entrance-pupil diameter D<sub>EP</sub></td><td><b>{t.dEP.toFixed(1)}</b> (stop: {(2 * a).toFixed(1)})</td></tr>
            <tr><td>Front glass diameter</td><td>{(2 * L.front).toFixed(0)}</td></tr>
            <tr className="fn-answer"><td>f-number N = EFL / D<sub>EP</sub></td><td><b>f/{t.N.toFixed(2)}</b></td></tr>
            <tr><td>Image-side NA′ ≈ 1/(2N)</td><td>{(1 / (2 * t.N)).toFixed(3)} (ray angle {t.na.toFixed(3)})</td></tr>
          </tbody>
        </table>
        <div>
          <div className="small muted">Common wrong recipes for the same lens:</div>
          <ul className="fn-wrong small">{wrong.map((w) => <li key={w.label}><s>{w.label} = f/{w.v.toFixed(2)}</s>: {w.why}</li>)}</ul>
          <p className="small">{L.note}</p>
        </div>
      </div>
      <p className="note">N = EFL/D<sub>EP</sub> is defined for an object at infinity. For a near object use the working f-number N<sub>w</sub> ≈ (1 − m/m<sub>p</sub>)N (m: magnification, negative for a real image; m<sub>p</sub>: pupil magnification), which is what sets the image-side cone angle and the diffraction blur. <Kind k="exact" /></p>
    </div>
  );
}
