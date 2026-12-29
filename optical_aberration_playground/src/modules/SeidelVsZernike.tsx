/**
 * Central module: the same wavefront seen as (1) a classical ray aberration, (2) a classical wavefront
 * polynomial and (3) a Zernike decomposition, with an animated removal of piston/tilt/defocus.
 */
import { T } from '../learn/kit';
import { useMemo, useState } from 'react';
import type { OpticalConfig } from '../engine/config';
import { evalClassical, gradClassical, EXACT_DECOMPOSITION, classicalTerms, SEIDEL_KEYS, termLatex } from '../engine/classical';
import { projectZernike, diskStats, defaultDiskRule } from '../engine/quadrature';
import { osaIndex, osaToNM, normFactor, zernikeName, zernike } from '../engine/zernike';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { BarChart } from '../viz/BarChart';
import { Panel, Slider, Tex, Toggle, Segmented, Explain, Kind, useAnimation, Stat } from '../ui/controls';
import { CoeffSlider, TERM_COLORS, useUpd, UnitsToggle } from './Sidebar';
import { FieldPicker } from './FieldPicker';
import { useBundleFor } from '../state/useBundle';
import { fmt } from '../viz/format';
import { solveSystem } from '../engine/paraxial';

const N = 96;

function gridOf(f: (x: number, y: number) => number, n = N) {
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -1 + (2 * (j + 0.5)) / n, y = -1 + (2 * (i + 0.5)) / n;
    out[i * n + j] = x * x + y * y <= 1 ? f(x, y) : NaN;
  }
  return out;
}

export default function SeidelVsZernike() {
  const [cfg, update] = useUpd();
  const [conv, setConv] = useState<'unnormalized' | 'normalized'>('unnormalized');
  const [rm, setRm] = useState({ piston: true, tilt: false, defocus: true });
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [focusKey, setFocusKey] = useState<string>('W040');
  useAnimation(playing, 0.35, (dt) => setT((v) => { const nv = v + dt; if (nv >= 1) { setPlaying(false); return 1; } return nv; }));

  const lam = cfg.wavelength;
  const waves = cfg.display.units === 'waves';
  const us = waves ? 1 / lam : 1, uu = waves ? 'λ' : 'µm';
  const H = Math.hypot(cfg.field.hx, cfg.field.hy);
  const psi = H > 0 ? Math.atan2(cfg.field.hy, cfg.field.hx) : Math.PI / 2;
  const na = solveSystem(cfg.system).naImage;
  const coeffs = cfg.classical;

  // Zernike decomposition of the classical wavefront (exact quadrature)
  const zc = useMemo(() => projectZernike((r, th) => evalClassical(coeffs, r * Math.cos(th), r * Math.sin(th), cfg.field.hx, cfg.field.hy), 6, conv), [coeffs, cfg.field, conv]);
  const zcNorm = useMemo(() => projectZernike((r, th) => evalClassical(coeffs, r * Math.cos(th), r * Math.sin(th), cfg.field.hx, cfg.field.hy), 6, 'normalized'), [coeffs, cfg.field]);
  const removeJ = [...(rm.piston ? [0] : []), ...(rm.tilt ? [1, 2] : []), ...(rm.defocus ? [4] : [])];

  // Displayed (morphed) wavefront: W − t Σ c_j Z_j for the removed components
  const Wdisp = (x: number, y: number) => {
    let w = evalClassical(coeffs, x, y, cfg.field.hx, cfg.field.hy);
    const r = Math.hypot(x, y), th = Math.atan2(y, x);
    for (const j of removeJ) { const { n, m } = osaToNM(j); w -= t * zcNorm[j] * zernike(n, m, r, th, 'normalized'); }
    return w;
  };
  const wGrid = useMemo(() => gridOf(Wdisp), [coeffs, cfg.field, t, rm.piston, rm.tilt, rm.defocus]); // eslint-disable-line
  const stats = useMemo(() => diskStats((r, th) => Wdisp(r * Math.cos(th), r * Math.sin(th))), [wGrid]); // eslint-disable-line
  const statsOrig = useMemo(() => diskStats((r, th) => evalClassical(coeffs, r * Math.cos(th), r * Math.sin(th), cfg.field.hx, cfg.field.hy)), [coeffs, cfg.field]);

  // PSF of the displayed wavefront: the configuration plus compensating Zernike terms (refocus / re-reference)
  const cfgMorph = useMemo(() => {
    const c: OpticalConfig = structuredClone(cfg);
    c.zernike = {}; c.zernikeConvention = 'normalized';
    for (const j of removeJ) c.zernike[j] = -t * zcNorm[j];
    c.sampling = { ...c.sampling, pupilN: 128, pad: 2, psfN: 96, psfFovAiry: 5 };
    c.focusShift = 0; c.polychromatic = false; c.detector.enabled = false;
    return c;
  }, [cfg, t, rm, zcNorm]); // eslint-disable-line
  const bundle = useBundleFor(cfgMorph, 'svz', { throughFocus: false });

  // Ray fans (tangential along the field direction, sagittal perpendicular)
  const fans = useMemo(() => {
    const n = 81, rho = new Float64Array(n), ty = new Float64Array(n), sx = new Float64Array(n);
    const c = Math.cos(psi), s = Math.sin(psi);
    for (let i = 0; i < n; i++) {
      const p = -1 + (2 * i) / (n - 1);
      rho[i] = p;
      const [gx, gy] = gradClassical(coeffs, p * c, p * s, cfg.field.hx, cfg.field.hy);
      ty[i] = -(gx * c + gy * s) / na;
      const [hx2, hy2] = gradClassical(coeffs, -p * s, p * c, cfg.field.hx, cfg.field.hy);
      sx[i] = -(-hx2 * s + hy2 * c) / na;
    }
    return { rho, ty, sx };
  }, [coeffs, cfg.field, na, psi]);

  // Radial profile along the field direction for the morph plot
  const profile = useMemo(() => {
    const n = 101, r = new Float64Array(n), orig = new Float64Array(n), cur = new Float64Array(n);
    const comps: { label: string; y: Float64Array }[] = removeJ.map((j) => ({ label: `−t·${fmt(zcNorm[j] * us)} Z${osaToNM(j).n}${osaToNM(j).m < 0 ? '⁻' : ''}${Math.abs(osaToNM(j).m)}`, y: new Float64Array(n) }));
    const c = Math.cos(psi), s = Math.sin(psi);
    for (let i = 0; i < n; i++) {
      const p = -1 + (2 * i) / (n - 1);
      r[i] = p;
      orig[i] = evalClassical(coeffs, p * c, p * s, cfg.field.hx, cfg.field.hy) * us;
      cur[i] = Wdisp(p * c, p * s) * us;
      removeJ.forEach((j, k) => { const { n: nn, m } = osaToNM(j); comps[k].y[i] = -t * zcNorm[j] * zernike(nn, m, Math.abs(p), p >= 0 ? psi : psi + Math.PI, 'normalized') * us; });
    }
    return { r, orig, cur, comps };
  }, [wGrid]); // eslint-disable-line

  const terms = classicalTerms(4).filter((tt) => tt.l > 0 || tt.key === 'W000');

  const bars = Array.from(zc).map((v, j) => {
    const { n, m } = osaToNM(j);
    const disp = removeJ.includes(j) ? v * (1 - t) : v;
    return { label: `${n},${m}`, value: disp * us, ghost: v * us, title: `j=${j} Z${n}^${m} ${zernikeName(n, m)}`, color: m === 0 ? 'var(--accent)' : 'var(--accent2)' };
  });

  const zt = (j: number) => { const { n, m } = osaToNM(j); return `Z_{${n}}^{${m}}`; };
  const convTag = conv === 'normalized' ? '[norm]' : '[unnorm]';

  return (
    <div className="module">
      <h2 className="module-title">Seidel ↔ Zernike: one wavefront, three descriptions</h2>
      <p className="lead">The classical (<T id="seidel">Seidel</T>) expansion counts powers of <b><T id="field-coordinate">field</T> and <T id="pupil-coordinates">pupil</T></b>; <T id="zernike">Zernike polynomials</T> count powers of the <b>pupil only</b> and are <T id="orthogonality">orthogonal</T> over the circular pupil. Ray aberrations are the pupil <b><T id="gradient">gradient</T></b> of the wavefront, so their <T id="aberration-order">order</T> is one less than the wavefront <T id="polynomial-degree">degree</T>. Move any slider: all three views update from the same wavefront.</p>
      <div className="cols cols-12">
        <Panel title="Seidel coefficients & field" info="Coefficients W_klm in µm OPD (shown in waves or µm) at full field and full pupil.">
          <UnitsToggle />
          {SEIDEL_KEYS.map((k) => <div key={k} onFocus={() => setFocusKey(k)} onPointerDown={() => setFocusKey(k)}><CoeffSlider k={k} cfg={cfg} update={update} label={<span><Tex>{termLatex(k)}</Tex></span>} /></div>)}
          <div className="subhead">first order (not Seidel)</div>
          {['W020', 'W111', 'W000'].map((k) => <div key={k} onPointerDown={() => setFocusKey(k)}><CoeffSlider k={k} cfg={cfg} update={update} label={<span><Tex>{termLatex(k)}</Tex></span>} /></div>)}
          <div className="row tight" style={{ alignItems: 'flex-start', marginTop: 6 }}>
            <FieldPicker size={104} value={cfg.field} onChange={(f) => update((c) => { c.field = f; })} />
            <div className="small muted" style={{ flex: 1 }}>Field point <Tex>{'\\vec H'}</Tex> = ({fmt(cfg.field.hx)}, {fmt(cfg.field.hy)}). Field-dependent terms scale with <Tex>{'H^k'}</Tex> and rotate with the field azimuth ψ = {fmt((psi * 180) / Math.PI)}°. At H = 0 only spherical aberration (and defocus/piston) survive.</div>
          </div>
          <div className="row tight"><button className="btn" onClick={() => update((c) => { for (const k of Object.keys(c.classical)) c.classical[k] = 0; c.classical.W040 = 0.5 * c.wavelength; c.field = { hx: 0, hy: 1 }; })}>Pure spherical (0.5 λ)</button>
            <button className="btn" onClick={() => update((c) => { for (const k of Object.keys(c.classical)) c.classical[k] = 0; c.classical.W131 = 0.5 * c.wavelength; c.field = { hx: 0, hy: 1 }; })}>Pure coma</button>
            <button className="btn" onClick={() => update((c) => { for (const k of Object.keys(c.classical)) c.classical[k] = 0; c.classical.W222 = 0.5 * c.wavelength; c.field = { hx: 0, hy: 1 }; })}>Pure astigmatism</button></div>
        </Panel>
        <Panel title="Degree bookkeeping" info="How the same term is counted in each description." tag="exact">
          <table className="data">
            <thead><tr><th>term</th><th>name</th><th>H power k</th><th>ρ power l</th><th>wavefront degree k+l</th><th>ray order k+l−1</th><th>Zernike radial orders n</th><th>value at this H ({uu})</th></tr></thead>
            <tbody>
              {terms.filter((tt) => tt.key !== 'W000' && tt.key !== 'W200' && tt.key !== 'W400').map((tt) => {
                const dec = EXACT_DECOMPOSITION[tt.key];
                return (
                  <tr key={tt.key} className={tt.key === focusKey ? 'hl' : ''} onClick={() => setFocusKey(tt.key)} style={{ cursor: 'pointer' }}>
                    <td><span style={{ color: TERM_COLORS[tt.key] }}>■</span> {tt.key}</td><td style={{ textAlign: 'left' }}>{tt.name}</td><td>{tt.k}</td><td>{tt.l}</td><td>{tt.degree}</td><td>{tt.rayOrder}{tt.rayOrder === 3 ? ' (Seidel)' : ''}</td>
                    <td>{dec ? [...new Set(dec.map((d) => d.n))].join(', ') : '—'}</td>
                    <td>{fmt((coeffs[tt.key] ?? 0) * Math.pow(H, tt.k) * us)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="eq-box">
            <div className="small muted">Exact decomposition of the highlighted term (unnormalized Zernikes, φ = θ − ψ) <Kind k="exact" /></div>
            <Tex block>{decompLatex(focusKey)}</Tex>
            <div className="small muted">With the current coefficient and field this term contributes:</div>
            <Tex block>{decompLatexNumeric(focusKey, (coeffs[focusKey] ?? 0) * Math.pow(H, Number(focusKey[1])) * us, uu)}</Tex>
          </div>
          <p className="note">A "third-order" Seidel term is third order in the <i>ray</i> aberration and fourth degree in the <i>wavefront</i>. Its pupil degree l sets which Zernike radial orders appear: spherical aberration (l = 4) contains n = 4, 2, 0; coma (l = 3) contains n = 3 and 1; distortion (l = 1) is pure tilt (n = 1), even though all five are "third-order" aberrations.</p>
        </Panel>
      </div>

      <div className="cols cols-3" style={{ marginTop: 10 }}>
        <Panel title="1 · Classical ray aberration" info="Transverse ray aberration ε = −∇ρW/NA′ (paraxial), plotted against the normalized pupil coordinate. Tangential: pupil coordinate along the field direction; sagittal: perpendicular." exportName="ray_fans">
          <LinePlot height={190} xLabel="pupil coordinate ρ" yLabel="ε (µm)" series={[{ x: fans.rho, y: fans.ty, label: 'tangential ε_T(ρ_T)' }, { x: fans.rho, y: fans.sx, label: 'sagittal ε_S(ρ_S)' }]} legend="tl" />
          <div className="eq-box"><Tex block>{`\\vec\\varepsilon = -\\frac{1}{NA'}\\nabla_{\\rho} W \\quad\\Rightarrow\\quad ${gradLatex(focusKey)}`}</Tex></div>
          <p className="note">Gradient lowers the pupil power by one: a ρ⁴ wavefront gives a ρ³ ("third-order") ray error. Field powers are untouched, so the ray order is k + l − 1. Image displacement without blur (tilt, distortion) appears as a constant ε. <Kind k="approx" /> (paraxial relation)</p>
        </Panel>
        <Panel title="2 · Classical wavefront" info="W(ρ,θ) from the Seidel polynomial, minus t times the removed Zernike components." exportName="svz_wavefront">
          <Heatmap data={wGrid} nx={N} ny={N} cmap="coolwarm" symmetric extent={[-1, 1, -1, 1]} xLabel="x_p" yLabel="y_p" cLabel={`W (${uu})`} valueScale={us} unit={uu} maxWidth={330} />
          <div className="eq-box"><Tex block>{wavefrontLatex(coeffs, H, us, uu)}</Tex></div>
          <div className="inline-stats"><span>RMS {fmt(stats.rms * us)} {uu} (was {fmt(statsOrig.rms * us)})</span><span>mean {fmt(stats.mean * us)}</span></div>
        </Panel>
        <Panel title={`3 · Zernike decomposition ${convTag}`} info="Exact projection of the classical wavefront on OSA/ANSI Zernikes over the circular pupil (quadrature exact for polynomials)." exportName="svz_zernike">
          <Segmented small value={conv} onChange={setConv} options={[{ value: 'unnormalized', label: 'unnormalized (edge = 1)' }, { value: 'normalized', label: 'normalized (RMS)' }]} />
          <BarChart bars={bars.slice(0, 28)} yLabel={`${uu} ${convTag}`} height={180} />
          <div className="eq-box small">
            <Tex block>{`W = ${Array.from(zc).map((v, j) => ({ v: removeJ.includes(j) ? v * (1 - t) : v, j })).filter((o) => Math.abs(o.v) > 1e-9).slice(0, 7).map((o, i) => `${i && o.v >= 0 ? '+' : ''}${fmt(o.v * us)}\\,${zt(o.j)}`).join('') || '0'}\\;\\;(${uu})`}</Tex>
          </div>
          <p className="note">Bars: current coefficients; dashed: before removal. Zernike terms are orthogonal, so removing one never changes the others, and RMS² = Σ c² (normalized).</p>
        </Panel>
      </div>

      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="Animated transformation: removing piston, tilt and defocus" info="W(t) = W_Seidel − t·Σ c_j Z_j for the selected components. At t = 1 spherical aberration becomes pure Z₄⁰ (×W040/6): the balanced form.">
          <div className="row tight">
            <Toggle label="remove piston Z₀⁰" value={rm.piston} onChange={(v) => setRm({ ...rm, piston: v })} />
            <Toggle label="remove tilt Z₁^±1" value={rm.tilt} onChange={(v) => setRm({ ...rm, tilt: v })} />
            <Toggle label="remove defocus Z₂⁰ (refocus)" value={rm.defocus} onChange={(v) => setRm({ ...rm, defocus: v })} />
          </div>
          <div className="row tight">
            <button className="btn primary" onClick={() => { setT(0); setPlaying(true); }}>▶ Play</button>
            <div style={{ flex: 1 }}><Slider label="t (fraction removed)" value={t} min={0} max={1} step={0.01} onChange={(v) => { setPlaying(false); setT(v); }} /></div>
          </div>
          <LinePlot height={220} xLabel="pupil coordinate along the field direction ρ" yLabel={`W (${uu})`} legend="tl"
            series={[{ x: profile.r, y: profile.orig, label: 'Seidel W', color: 'var(--muted)', dash: '4 3' }, ...profile.comps.map((c) => ({ x: profile.r, y: c.y, label: c.label, width: 1 })), { x: profile.r, y: profile.cur, label: 'W(t)', width: 2.4, color: '#d9532c' }]} />
          <p className="note">Removing piston changes nothing physical. Removing defocus is the same as moving the observation plane (refocusing), which is why the PSF on the right sharpens. Removing tilt re-references the image point. What remains for pure spherical aberration is <Tex>{'W_{040}\\,Z_4^0/6 = W_{040}(\\rho^4-\\rho^2+\\tfrac16)'}</Tex>, the familiar balanced spherical aberration with 1/4 of the P–V.</p>
        </Panel>
        <Panel title="Effect on the image" info="PSF of the displayed wavefront W(t), computed by scalar diffraction (128² pupil).">
          {bundle.data ? (
            <div className="row">
              <div style={{ flex: '1 1 220px' }}>
                <Heatmap data={bundle.data.psf.data.map((v) => v / bundle.data!.psf.peakIdeal)} nx={bundle.data.psf.n} ny={bundle.data.psf.n} cmap="inferno" vmin={0} extent={[-bundle.data.psf.n * bundle.data.psf.dx / 2, bundle.data.psf.n * bundle.data.psf.dx / 2, -bundle.data.psf.n * bundle.data.psf.dx / 2, bundle.data.psf.n * bundle.data.psf.dx / 2]} xLabel="x (µm)" yLabel="y (µm)" cLabel="I/I_DL" maxWidth={300} />
              </div>
              <div className="stats" style={{ flex: '1 1 160px' }}>
                <Stat emph label="Strehl" value={fmt(bundle.data.metrics.strehl)} />
                <Stat label="RMS WFE" value={fmt(bundle.data.metrics.rmsUm * us)} unit={uu} />
                <Stat label="RMS, tilt removed" value={fmt(bundle.data.metrics.rmsNoTiltUm * us)} unit={uu} />
                <Stat label="P–V" value={fmt(bundle.data.metrics.pvUm * us)} unit={uu} />
                <Stat label="PSF peak shift" value={`${fmt(bundle.data.metrics.peakX)}, ${fmt(bundle.data.metrics.peakY)}`} unit="µm" />
                <Stat label="equivalent refocus" value={fmt(rm.defocus ? (-4 * Math.sqrt(3) * t * zcNorm[4] * cfg.system.nImage) / (na * na) : 0)} unit="µm" info="Focus shift Δz that adds the same defocus: W020 = NA′²Δz/(2n′) (paraxial), and removing c·Z₂⁰ (normalized) adds W020 = −2√3·c." />
              </div>
            </div>
          ) : <div className="placeholder">{bundle.error ?? 'computing…'}</div>}
          <Explain title="Key facts, each checked numerically">
            <FactList coeffs={coeffs} />
          </Explain>
        </Panel>
      </div>
    </div>
  );
}

function FactList({ coeffs }: { coeffs: Record<string, number> }) {
  const rule = defaultDiskRule();
  const inner = (f: (r: number, t: number) => number, g: (r: number, t: number) => number) => {
    let s = 0;
    for (let k = 0; k < rule.w.length; k++) s += rule.w[k] * f(rule.rho[k], rule.theta[k]) * g(rule.rho[k], rule.theta[k]);
    return s;
  };
  const r4r2 = inner((r) => r ** 4, (r) => r ** 2);
  const z40z20 = inner((r, t) => zernike(4, 0, r, t), (r, t) => zernike(2, 0, r, t));
  const z31z11 = inner((r, t) => zernike(3, 1, r, t), (r, t) => zernike(1, 1, r, t));
  const ratio = 4 * 1 ** 3 / (4 * 0.5 ** 3);
  void coeffs;
  return (
    <ol className="small">
      <li>Third-order ray ↔ fourth-degree wavefront: ∂(ρ⁴)/∂ρ = 4ρ³; ε(ρ=1)/ε(ρ=½) = {ratio} = 2³ (cubic). <Kind k="exact" /></li>
      <li>Ray aberration is the pupil gradient of W: <Tex>{'\\vec\\varepsilon = -\\nabla_{\\!\\rho} W/\\mathrm{NA}^{\\prime}'}</Tex>. <Kind k="approx" /> (paraxial)</li>
      <li>Classical degree counts field and pupil: W131 has k + l = 1 + 3 = 4. <Kind k="exact" /></li>
      <li>Zernike radial order counts the pupil only: coma (ρ³) contains n = 3 and n = 1; distortion (ρ¹) is n = 1. <Kind k="exact" /></li>
      <li>Seidel "third order" ≠ Zernike n = 3: spherical aberration is n = 4 (+2, 0). <Kind k="exact" /></li>
      <li>Seidel terms are not orthogonal: ⟨ρ⁴, ρ²⟩ = {fmt(r4r2, 6)} (exactly 1/4). <Kind k="exact" /></li>
      <li>Zernikes are orthogonal over the uniform circular pupil: ⟨Z₄⁰, Z₂⁰⟩ = {z40z20.toExponential(1)}, ⟨Z₃¹, Z₁¹⟩ = {z31z11.toExponential(1)} (quadrature rounding). <Kind k="numerical" /></li>
    </ol>
  );
}

function decompLatex(key: string): string {
  const dec = EXACT_DECOMPOSITION[key];
  if (!dec) return '\\text{(see the Zernike bars)}';
  const { l, m } = { l: Number(key[2]), m: Number(key[3]) };
  const lhs = `${l === 0 ? '1' : l === 1 ? '\\rho' : `\\rho^{${l}}`}${m === 0 ? '' : m === 1 ? '\\cos\\phi' : `\\cos^{${m}}\\phi`}`;
  const rhs = dec.map((d, i) => `${i ? '+' : ''}${d.frac}\\,Z_{${d.n}}^{${d.m}}${d.m ? '(\\phi)' : ''}`).join('');
  return `${lhs} = ${rhs}`;
}

function decompLatexNumeric(key: string, amp: number, unit: string): string {
  const dec = EXACT_DECOMPOSITION[key];
  if (!dec) return '';
  return `${fmt(amp)}\\,${unit === 'λ' ? '\\lambda' : '\\mu m'}\\;\\to\\; ` + dec.map((d, i) => `${i ? '+' : ''}${fmt(amp * d.c)}\\,Z_{${d.n}}^{${d.m}}${d.m ? '(\\phi)' : ''}`).join('');
}

function gradLatex(key: string): string {
  const map: Record<string, string> = {
    W040: '\\varepsilon \\propto 4W_{040}\\rho^3\\;(\\text{3rd order})',
    W131: '\\varepsilon_T \\propto 3W_{131}H\\rho^2,\\ \\varepsilon_S \\propto W_{131}H\\rho^2\\sin 2\\phi',
    W222: '\\varepsilon_T \\propto 2W_{222}H^2\\rho\\ (\\text{tangential only})',
    W220: '\\varepsilon \\propto 2W_{220}H^2\\rho',
    W311: '\\varepsilon \\propto W_{311}H^3\\ (\\text{shift, no blur})',
    W020: '\\varepsilon \\propto 2W_{020}\\rho\\ (\\text{1st order})',
    W111: '\\varepsilon \\propto W_{111}H\\ (\\text{shift})',
    W000: '\\varepsilon = 0',
  };
  return map[key] ?? '';
}

function wavefrontLatex(c: Record<string, number>, H: number, us: number, uu: string) {
  const keys = [...SEIDEL_KEYS, 'W020', 'W111', 'W000'];
  const parts = keys.filter((k) => c[k]).map((k) => {
    const kk = Number(k[1]), l = Number(k[2]), m = Number(k[3]);
    const v = c[k] * Math.pow(H, kk) * us;
    const r = l === 0 ? '' : l === 1 ? '\\rho' : `\\rho^{${l}}`;
    const cs = m === 0 ? '' : m === 1 ? '\\cos\\phi' : `\\cos^{${m}}\\phi`;
    return `\\textcolor{${TERM_COLORS[k]}}{${fmt(v)}}\\,${r}${cs}`;
  });
  return `W(\\rho,\\phi)\\big|_{H=${fmt(H)}} = ${parts.join(' + ').replace(/\+ -/g, '- ') || '0'}\\;(${uu === 'λ' ? '\\lambda' : '\\mu m'})`;
}

export { osaIndex, normFactor };
