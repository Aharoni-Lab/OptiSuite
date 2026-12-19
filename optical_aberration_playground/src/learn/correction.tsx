/**
 * How lens designers correct aberrations: lens bending (thin-lens Seidel sums), the achromatic
 * doublet (Sellmeier glass data), and a table of correction tools.
 */
import { useMemo, useState } from 'react';
import { Kind, Slider } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { fmt } from '../viz/format';

/**
 * Thin-lens Seidel coefficients in air with the stop at the lens (Welford, Aberrations of Optical
 * Systems, §7.4): shape factor B = (c1 + c2)/(c1 − c2), conjugate factor C = (u + u′)/(u − u′)
 * (C = −1 for an object at infinity). Returned without the prefactors y⁴K³/4 and y²K²H/2.
 */
export function thinLensSeidel(n: number, B: number, C: number) {
  const sI = (n / (n - 1)) ** 2 + ((n + 2) / (n * (n - 1) ** 2)) * B * B + ((4 * (n + 1)) / (n * (n - 1))) * B * C + ((3 * n + 2) / n) * C * C;
  const sII = -(((n + 1) / (n * (n - 1))) * B + ((2 * n + 1) / n) * C);
  return { sI, sII };
}
/** Shape factor of minimum spherical aberration, and of zero coma. */
export const bestFormB = (n: number, C: number) => (-2 * (n * n - 1) * C) / (n + 2);
export const zeroComaB = (n: number, C: number) => (-(2 * n + 1) * (n - 1) * C) / (n + 1);

export function BendingLab() {
  const [n, setN] = useState(1.517);
  const [B, setB] = useState(0);
  const [C, setC] = useState(-1);
  const Bs = useMemo(() => Array.from({ length: 161 }, (_, i) => -3 + (6 * i) / 160), []);
  const cur = thinLensSeidel(n, B, C);
  const bBest = bestFormB(n, C), bComa = zeroComaB(n, C);
  // a 100 mm f/4 lens at 550 nm: W040 = S_I/8 with S_I = (y⁴K³/4)·sI
  const y = 12.5, K = 0.01;
  const w040Waves = ((y ** 4 * K ** 3) / 4 * cur.sI / 8) / 0.00055;
  // lens drawing from the curvatures
  const dc = K / (n - 1), c1 = ((B + 1) / 2) * dc, c2 = ((B - 1) / 2) * dc;
  const sag = (c: number, h: number) => (c === 0 ? 0 : (1 - Math.sqrt(Math.max(0, 1 - c * c * h * h))) / c);
  const hs = Array.from({ length: 41 }, (_, i) => -20 + i);
  const sx = 2.2, sy = 2.6, X0 = 70, Y0 = 70;
  const t0 = Math.max(0, sag(c1, 20) - sag(c2, 20)) + 1.5;
  const front = hs.map((h) => `${(X0 + sag(c1, h) * sx).toFixed(1)},${(Y0 - h * sy).toFixed(1)}`);
  const back = hs.slice().reverse().map((h) => `${(X0 + (t0 + sag(c2, h)) * sx).toFixed(1)},${(Y0 - h * sy).toFixed(1)}`);
  const name = Math.abs(B) < 0.08 ? 'equi-convex' : Math.abs(B - 1) < 0.08 ? 'plano-convex, curved side first' : Math.abs(B + 1) < 0.08 ? 'plano-convex, flat side first' : B > 1 ? 'meniscus (positive)' : B < -1 ? 'meniscus, reversed' : 'biconvex';
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Shape factor B (bending)" value={B} min={-3} max={3} step={0.01} onChange={setB} />
        <Slider label="Refractive index n" value={n} min={1.45} max={2} step={0.001} digits={3} onChange={setN} />
        <Slider label="Conjugate factor C (−1: object at infinity, 0: 1:1)" value={C} min={-2} max={0} step={0.01} onChange={setC} />
      </div>
      <div className="row tight">
        <button className="btn" onClick={() => setB(bBest)}>best form for spherical (B = {fmt(bBest, 3)})</button>
        <button className="btn" onClick={() => setB(bComa)}>zero coma (B = {fmt(bComa, 3)})</button>
      </div>
      <div className="cols cols-12">
        <figure className="fig bend-fig">
          <svg viewBox="0 0 180 150" role="img" aria-label="Shape of the lens for the chosen bending">
            <line x1={4} y1={Y0} x2={176} y2={Y0} className="axis" />
            <polygon points={[...front, ...back].join(' ')} className="fn-lens" />
            <text x={4} y={14} className="tiny">light →</text>
            <text x={90} y={146} textAnchor="middle" className="tiny">{name}</text>
          </svg>
        </figure>
        <LinePlot height={200} xLabel="shape factor B" yLabel="relative Seidel sum" yRange={[-15, 40]} series={[
          { x: Bs, y: Bs.map((b) => thinLensSeidel(n, b, C).sI), label: 'spherical S_I', color: '#d9532c', width: 2 },
          { x: Bs, y: Bs.map((b) => 4 * thinLensSeidel(n, b, C).sII), label: 'coma S_II (×4)', color: '#2f6fdb', width: 2 },
          { x: [B], y: [cur.sI], scatter: true, color: '#d9532c' }, { x: [B], y: [4 * cur.sII], scatter: true, color: '#2f6fdb' },
        ]} hlines={[{ y: 0, color: 'var(--muted)' }]} vlines={[{ x: B, color: 'var(--fg)', dash: '3 3' }]} legend="tr" />
      </div>
      <div className="inline-stats">
        <span>spherical {fmt(cur.sI, 3)} (minimum {fmt(thinLensSeidel(n, bBest, C).sI, 3)})</span>
        <span>coma {fmt(cur.sII, 3)}</span>
        <span>a 100 mm f/4 singlet of this shape: W₀₄₀ ≈ <b>{fmt(w040Waves, 3)} waves</b></span>
      </div>
      <p className="note">Bending changes the shape of a lens without changing its focal length. The spherical aberration is a parabola in B that never reaches zero for a single positive lens: the best form, nearly plano-convex with the curved side toward the distant object, only minimizes it. Coma is linear in B and crosses zero close to the same shape, so a well-bent singlet is nearly free of coma. A higher index lowers the whole curve. <Kind k="exact" /> (thin-lens third-order theory, stop at the lens)</p>
    </div>
  );
}

/* ------------------------------------------------------------------ achromat */

/** Sellmeier index (λ in µm) for Schott N-BK7 (crown) and F2 (flint). */
const SELL = {
  bk7: { B: [1.03961212, 0.231792344, 1.01046945], C: [0.00600069867, 0.0200179144, 103.560653] },
  f2: { B: [1.34533359, 0.209073176, 0.937357162], C: [0.00997743871, 0.0470450767, 111.886764] },
};
export function sellmeier(glass: keyof typeof SELL, lam: number) {
  const g = SELL[glass], l2 = lam * lam;
  return Math.sqrt(1 + g.B.reduce((a, b, i) => a + (b * l2) / (l2 - g.C[i]), 0));
}
export const abbe = (glass: keyof typeof SELL) => (sellmeier(glass, 0.5876) - 1) / (sellmeier(glass, 0.4861) - sellmeier(glass, 0.6563));

/** Focal length (mm) versus wavelength for a singlet and for a thin achromatic doublet of focal length f. */
export function chromaticFocus(f: number) {
  const nd1 = sellmeier('bk7', 0.5876), nd2 = sellmeier('f2', 0.5876), V1 = abbe('bk7'), V2 = abbe('f2');
  const phi = 1 / f, p1 = (phi * V1) / (V1 - V2), p2 = (-phi * V2) / (V1 - V2);
  const k1 = p1 / (nd1 - 1), k2 = p2 / (nd2 - 1), ks = phi / (nd1 - 1);
  return {
    singlet: (lam: number) => 1 / ((sellmeier('bk7', lam) - 1) * ks),
    doublet: (lam: number) => 1 / ((sellmeier('bk7', lam) - 1) * k1 + (sellmeier('f2', lam) - 1) * k2),
    V1, V2, f1: 1 / p1, f2: 1 / p2,
  };
}

export function AchromatLab() {
  const [f, setF] = useState(100);
  const [N, setN] = useState(4);
  const cf = useMemo(() => chromaticFocus(f), [f]);
  const lams = useMemo(() => Array.from({ length: 121 }, (_, i) => 0.43 + (0.27 * i) / 120), []);
  const d0s = cf.singlet(0.5876), d0d = cf.doublet(0.5876);
  const dof = 2 * 0.55 * N * N; // ±λN²·2 total diffraction depth of focus, µm
  const sFC = (cf.singlet(0.4861) - cf.singlet(0.6563)) * 1000, dFC = (cf.doublet(0.4861) - cf.doublet(0.6563)) * 1000;
  const dSpread = (Math.max(...lams.map(cf.doublet)) - Math.min(...lams.map(cf.doublet))) * 1000;
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Focal length" value={f} min={20} max={500} log unit="mm" onChange={setF} />
        <Slider label="f-number (for the depth of focus)" value={N} min={1.4} max={16} log onChange={setN} />
      </div>
      <LinePlot height={220} xLabel="wavelength (nm)" yLabel="focus shift (µm)" series={[
        { x: lams.map((l) => l * 1000), y: lams.map((l) => (cf.singlet(l) - d0s) * 1000), label: 'BK7 singlet', color: '#d9532c', width: 2 },
        { x: lams.map((l) => l * 1000), y: lams.map((l) => (cf.doublet(l) - d0d) * 1000), label: 'BK7 + F2 achromat', color: '#2f6fdb', width: 2 },
      ]} hlines={[{ y: dof / 2, color: '#2e9e5b', dash: '4 3', label: 'depth of focus' }, { y: -dof / 2, color: '#2e9e5b', dash: '4 3' }]} legend="tr" />
      <table className="calc-table">
        <tbody>
          <tr><td>Abbe numbers (dispersion: lower = more)</td><td>N-BK7 V = {fmt(cf.V1, 3)}, F2 V = {fmt(cf.V2, 3)}</td></tr>
          <tr><td>Achromat elements</td><td>crown f₁ = {fmt(cf.f1, 3)} mm (positive), flint f₂ = {fmt(cf.f2, 3)} mm (negative)</td></tr>
          <tr><td>Blue (486 nm) to red (656 nm) focus difference</td><td>singlet {fmt(sFC, 3)} µm (≈ f/V) · achromat <b>{fmt(dFC, 3)} µm</b></td></tr>
          <tr><td>Achromat residual over 430–700 nm (secondary spectrum)</td><td>{fmt(dSpread, 3)} µm, compared with a depth of focus of ±{fmt(dof / 2, 3)} µm at f/{fmt(N, 2)}</td></tr>
        </tbody>
      </table>
      <p className="note">Glass bends blue light more than red, so a single lens focuses each color at a different distance (longitudinal chromatic aberration ≈ f/V). An achromat cements a strong positive lens of low-dispersion crown glass to a weaker negative lens of high-dispersion flint: their color errors cancel at two wavelengths while their powers do not. What remains is a small parabola, the secondary spectrum; apochromats remove it with special glasses. <Kind k="exact" /> (thin lenses, Schott Sellmeier data)</p>
    </div>
  );
}

/* ------------------------------------------------------------------ the toolbox */

const AB = ['Spherical', 'Coma', 'Astigmatism', 'Field curvature', 'Distortion', 'Chromatic'];
const TOOLS: { tool: string; how: string; fix: string }[] = [
  { tool: 'Lens bending', how: 'change the shape of a lens, keep its power', fix: '◐●····' },
  { tool: 'Splitting the power', how: 'two weaker lenses instead of one strong lens: each bends the rays less', fix: '●◐····' },
  { tool: 'Higher-index glass', how: 'flatter surfaces for the same power; smaller Petzval sum φ/n', fix: '◐◐·◐··' },
  { tool: 'Doublets (two glasses)', how: 'crown + flint, cemented or air-spaced', fix: '●●···●' },
  { tool: 'Stop position and symmetry', how: 'stop between symmetric groups cancels odd aberrations', fix: '·●◐·●●' },
  { tool: 'Aspheric surfaces', how: 'one non-spherical surface can cancel spherical aberration; away from the stop it also acts on field terms', fix: '●◐◐·◐·' },
  { tool: 'Field flattener', how: 'a negative lens near the image cancels the Petzval curvature', fix: '···●◐·' },
  { tool: 'Stopping down', how: 'smaller aperture: spherical ∝ ρ⁴ falls fastest; costs light and resolution', fix: '●◐◐◐··' },
  { tool: 'Refocusing (balancing)', how: 'choose the best focus: a little defocus cancels part of spherical or astigmatism', fix: '◐·◐◐··' },
  { tool: 'Software', how: 'remap pixels after capture', fix: '····●◐' },
  { tool: 'Adaptive optics, deconvolution', how: 'measure and undo errors from the sample or the atmosphere (see the microscopy chapter)', fix: '●●●◐··' },
];

export function CorrectionTable() {
  const sym = (c: string) => (c === '●' ? <span className="corr-full" title="main tool">●</span> : c === '◐' ? <span className="corr-part" title="helps">◐</span> : <span className="corr-none">·</span>);
  return (
    <div className="table-scroll">
      <table className="calc-table corr-table">
        <thead><tr><th>Tool</th>{AB.map((a) => <th key={a}>{a}</th>)}<th>How</th></tr></thead>
        <tbody>{TOOLS.map((t) => <tr key={t.tool}><td>{t.tool}</td>{[...t.fix].map((c, i) => <td key={i} className="corr-cell">{sym(c)}</td>)}<td className="small">{t.how}</td></tr>)}</tbody>
      </table>
      <p className="note">● main tool for that aberration · ◐ helps or trades it · · little effect. Software also corrects lateral color (a magnification difference between colors) but not longitudinal color. <Kind k="illustrative" /></p>
    </div>
  );
}
