/**
 * Chapter: Seidel versus Zernike: one wavefront, two descriptions.
 */
import { Try } from '../walks/tries';
import { useMemo, useState } from 'react';
import { Slider, Segmented, Tex, Kind, useAnimation } from '../../ui/controls';
import { BarChart } from '../../viz/BarChart';
import { LinePlot } from '../../viz/LinePlot';
import { Heatmap } from '../../viz/Heatmap';
import { AtLevel, Callout, ExploreButton, LessonBlock, References, REFS, T } from '../kit';
import { PupilRescaleFig } from '../figures';
import { MiniMap, diskGrid, zfun } from '../maps';
import { EXACT_DECOMPOSITION } from '../../engine/classical';
import { projectZernike, diskStats } from '../../engine/quadrature';
import { modesUpTo, osaIndex, zernikeName, normFactor } from '../../engine/zernike';
import { TERM_META } from './Seidel';
import { fmt } from '../../viz/format';

const TERMS = ['W040', 'W131', 'W222', 'W220', 'W311'] as const;
const KLM: Record<string, [number, number]> = { W040: [4, 0], W131: [3, 1], W222: [2, 2], W220: [2, 0], W311: [1, 1] };

export function DecompositionAnimator({ initial = 'W040' }: { initial?: string }) {
  const [term, setTerm] = useState<string>(initial);
  const [shown, setShown] = useState(99);
  const [removed, setRemoved] = useState<Record<string, boolean>>({});
  const [play, setPlay] = useState(false);
  const [, setClock] = useState(0);
  const comps = EXACT_DECOMPOSITION[term];
  useAnimation(play, 1, (dt) => setClock((c) => {
    const nc = c + dt;
    const k = Math.floor(nc / 1.1);
    if (k > comps.length) { setPlay(false); setShown(99); return 0; }
    setShown(k);
    return nc;
  }));
  const [l, m] = KLM[term];
  const orig = (r: number, t: number) => r ** l * Math.cos(t) ** m;
  const key = (c: { n: number; m: number }) => `${c.n},${c.m}`;
  const active = comps.filter((c, i) => i < shown && !removed[key(c)]);
  const sum = (r: number, t: number) => active.reduce((s, c) => s + c.c * zfun(c.n, c.m)(r, t), 0);
  const rmsOrig = diskStats(orig).rms;
  const rmsSum = diskStats(sum).rms;
  const isRemovable = (c: { n: number; m: number }) => c.n === 0 || c.n === 1 || (c.n === 2 && c.m === 0);
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented small value={term} onChange={(v) => { setTerm(v); setRemoved({}); setShown(99); }} options={TERMS.map((t) => ({ value: t, label: TERM_META[t].name }))} />
        <button className="btn primary" onClick={() => { setShown(0); setClock(0); setPlay(true); }}>▶ Animate the decomposition</button>
        <button className="btn" onClick={() => setRemoved(Object.fromEntries(comps.filter(isRemovable).map((c) => [key(c), true])))}>Remove piston, tilt and defocus</button>
        <button className="btn" onClick={() => setRemoved({})}>Restore all</button>
      </div>
      <div className="eq-box"><Tex block>{`\\rho^{${l}}${m === 0 ? '' : m === 1 ? '\\cos\\theta' : `\\cos^{${m}}\\theta`} = ${comps.map((c) => `${c.frac}\\,Z_{${c.n}}^{${c.m}}`).join(' + ')}\\quad\\text{(unnormalized)}`}</Tex></div>
      <div className="build-row">
        <div className="build-cell"><MiniMap f={orig} deps={[term]} size={120} vmax={1} title={`${TERM_META[term].name} (classical)`} /></div>
        <div className="build-op">=</div>
        {comps.map((c, i) => (
          <div key={key(c)} className={`build-cell comp ${i < shown ? 'in' : 'out'} ${removed[key(c)] ? 'removed' : ''}`}>
            <MiniMap f={(r, t) => c.c * zfun(c.n, c.m)(r, t)} deps={[term, i]} size={92} vmax={1} title={`${fmt(c.c, 3)} Z${c.n}^${c.m}`} />
            <div className="cap">{zernikeName(c.n, c.m)}</div>
            {isRemovable(c) && <label className="small"><input type="checkbox" checked={!!removed[key(c)]} onChange={(e) => setRemoved({ ...removed, [key(c)]: e.target.checked })} /> remove</label>}
          </div>
        ))}
        <div className="build-op">→</div>
        <div className="build-cell"><MiniMap f={sum} deps={[term, shown, JSON.stringify(removed)]} size={120} vmax={1} title="what remains" /></div>
      </div>
      <div className="inline-stats"><span>RMS of the classical term: {fmt(rmsOrig, 4)}</span><span>RMS of what remains: {fmt(rmsSum, 4)}</span><span>ratio {fmt(rmsOrig ? rmsSum / rmsOrig : 0, 3)}</span></div>
      <p className="note">Common color scale. Piston changes nothing in the image; tilt only moves it; defocus (Z₂⁰) is removed by refocusing. What remains is the part that actually degrades the image. For spherical aberration it is ⅙Z₄⁰, whose RMS is one quarter of that of ρ⁴: that is the classical "balanced" spherical aberration. <Kind k="exact" /></p>
    </div>
  );
}

function EquivalenceTable() {
  return (
    <table className="data equivalence">
      <thead><tr><th>Seidel term (H = 1)</th><th>Zernike decomposition (unnormalized)</th><th>highest n</th><th>after removing piston/tilt/defocus</th></tr></thead>
      <tbody>
        {TERMS.map((t) => {
          const comps = EXACT_DECOMPOSITION[t];
          const [l, m] = KLM[t];
          const left = comps.filter((c) => !(c.n === 0 || c.n === 1 || (c.n === 2 && c.m === 0)));
          return (
            <tr key={t}>
              <td><b>{TERM_META[t].name}</b> <Tex>{`\\rho^{${l}}${m ? (m === 1 ? '\\cos\\theta' : `\\cos^{${m}}\\theta`) : ''}`}</Tex></td>
              <td><Tex>{comps.map((c) => `${c.frac}Z_{${c.n}}^{${c.m}}`).join(' + ')}</Tex></td>
              <td>{Math.max(...comps.map((c) => c.n))}</td>
              <td>{left.length ? <Tex>{left.map((c) => `${c.frac}Z_{${c.n}}^{${c.m}}`).join(' + ')}</Tex> : <span className="muted">nothing (no image blur)</span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function NormalizationChange() {
  const [s, setS] = useState(0.7);
  const [dx, setDx] = useState(0);
  const [conv, setConv] = useState<'normalized' | 'unnormalized'>('unnormalized');
  const W = (x: number, y: number) => (x * x + y * y) ** 2; // fixed physical wavefront ρ⁴ on the original pupil
  const coeffs = useMemo(() => projectZernike((r, t) => W(dx + s * r * Math.cos(t), s * r * Math.sin(t)), 4, conv), [s, dx, conv]);
  const ref = useMemo(() => projectZernike((r) => r ** 4, 4, conv), [conv]);
  const data = useMemo(() => diskGrid((r) => r ** 4, 72), []);
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="New pupil radius / original" value={s} min={0.2} max={1} step={0.01} onChange={(v) => { setS(v); setDx(Math.min(dx, 1 - v)); }} />
        <Slider label="Decenter of the new pupil" value={dx} min={0} max={1 - s} step={0.01} onChange={setDx} />
        <Segmented small value={conv} onChange={setConv} options={[{ value: 'unnormalized', label: 'unnormalized' }, { value: 'normalized', label: 'normalized (RMS)' }]} />
      </div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <Heatmap data={data} nx={72} ny={72} cmap="coolwarm" symmetric extent={[-1, 1, -1, 1]} colorbar={false} maxWidth={220} title="physical wavefront (unchanged)" smooth
          overlay={{ circles: [{ x: dx, y: 0, r: s, color: '#111', dash: true, label: 'new pupil' }] }} />
        <div style={{ flex: '1 1 300px' }}>
          <BarChart height={170} yLabel={`coefficient (${conv})`} bars={modesUpTo(4).map(({ n, m }) => ({ label: `Z${n}^${m}`, value: coeffs[osaIndex(n, m)], ghost: ref[osaIndex(n, m)], color: m === 0 ? 'var(--accent)' : 'var(--accent2)', title: `${zernikeName(n, m)}: ${fmt(coeffs[osaIndex(n, m)])}` }))} />
          <div className="inline-stats"><span>Z₄⁰: {fmt(coeffs[osaIndex(4, 0)], 4)} (= ⅙·s⁴ = {fmt((conv === 'normalized' ? 1 / normFactor(4, 0) : 1) * s ** 4 / 6, 4)} when centered)</span></div>
        </div>
      </div>
      <p className="note">Dashed bars: the coefficients over the original pupil. Nothing about the light changed; only the circle used to define ρ. Shrinking it scales Z₄⁰ as s⁴; decentering it makes coma, astigmatism and tilt appear from pure spherical aberration. <Kind k="exact" /></p>
    </div>
  );
}

function ThreeRepresentations() {
  const [a4, setA4] = useState(1);
  const [a2, setA2] = useState(-1);
  const [a0, setA0] = useState(0);
  const f = (r: number) => a4 * r ** 4 + a2 * r * r + a0;
  const un = projectZernike((r) => f(r), 4, 'unnormalized');
  const no = projectZernike((r) => f(r), 4, 'normalized');
  const sym = [[4, 0], [2, 0], [0, 0]] as const;
  const rs = Array.from({ length: 51 }, (_, i) => i / 50);
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="ρ⁴ coefficient" value={a4} min={-2} max={2} step={0.05} unit="λ" onChange={setA4} />
        <Slider label="ρ² coefficient" value={a2} min={-2} max={2} step={0.05} unit="λ" onChange={setA2} />
        <Slider label="constant" value={a0} min={-1} max={1} step={0.05} unit="λ" onChange={setA0} />
      </div>
      <div className="cols cols-2">
        <LinePlot height={170} xLabel="ρ" yLabel="W (λ)" series={[{ x: rs, y: rs.map(f), label: 'W(ρ)' }]} legend="none" />
        <table className="data">
          <thead><tr><th>representation</th><th>ρ⁴ / Z₄⁰</th><th>ρ² / Z₂⁰</th><th>1 / Z₀⁰</th></tr></thead>
          <tbody>
            <tr><td>power series (Seidel style)</td><td>{fmt(a4)}</td><td>{fmt(a2)}</td><td>{fmt(a0)}</td></tr>
            <tr><td>Zernike, unnormalized (edge value)</td>{sym.map(([n, m]) => <td key={n}>{fmt(un[osaIndex(n, m)], 4)}</td>)}</tr>
            <tr><td>Zernike, normalized (RMS)</td>{sym.map(([n, m]) => <td key={n}>{fmt(no[osaIndex(n, m)], 4)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="note">Three tables, one wavefront. Try ρ⁴ = 1, ρ² = −1: the "balanced" spherical aberration has a zero Z₂⁰ coefficient. The RMS wavefront error equals √(sum of squared normalized coefficients, excluding piston) = {fmt(Math.sqrt(no.reduce((s, c, j) => s + (j === 0 ? 0 : c * c), 0)), 4)} λ only in the normalized column. <Kind k="exact" /></p>
    </div>
  );
}

export default function SeidelZernikeChapter() {
  return (
    <>
      <LessonBlock title="Are Seidel and Zernike describing different aberrations?" kind="exact" id="same-thing">
        <p>No. They are two ways of writing the same wavefront. <T id="seidel">Seidel</T> (classical) terms come from expanding the lens's behavior in powers of field and pupil coordinates; they describe how aberrations arise and scale. <T id="zernike">Zernike</T> polynomials are an orthogonal basis on the pupil disk; they describe a wavefront at one field point in independent, RMS-additive pieces.</p>
        <Try id="same-thing" />
        <DecompositionAnimator />
        <Callout kind="key">Primary spherical aberration is third order in ray language (ρ³), fourth degree as a wavefront (ρ⁴), and its highest Zernike radial order is n = 4, together with n = 2 (defocus) and n = 0 (piston) components.</Callout>
      </LessonBlock>
      <LessonBlock title="All five primary terms" kind="exact" id="all-five">
        <p>Read each row from left to right: one Seidel term, then the Zernike modes it is made of. The first mode is the aberration itself. The others are focus, tilt or a constant, which you could remove by moving the sensor.</p>
        <EquivalenceTable />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\rho^4=\\tfrac16R_4^0+\\tfrac12R_2^0+\\tfrac13,\\qquad \\rho^3\\cos\\theta=\\tfrac13R_3^1\\cos\\theta+\\tfrac23\\rho\\cos\\theta,\\qquad \\rho^2\\cos^2\\theta=\\tfrac12\\rho^2\\cos2\\theta+\\tfrac14R_2^0+\\tfrac14"}</Tex></div>
          <p>with R₄⁰ = 6ρ⁴ − 6ρ² + 1, R₃¹ = 3ρ³ − 2ρ, R₂⁰ = 2ρ² − 1. Each Seidel term splits into its own Zernike mode plus lower-order modes (defocus, tilt, piston) that a change of focus or image position removes.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="Same physical wavefront, different coefficients" kind="exact" id="pupil-change">
        <PupilRescaleFig />
        <Try id="pupil-change" />
        <NormalizationChange />
        <ExploreButton module="scaling" label="Open aperture scaling" preset={(A) => { A.classical.W040 = A.wavelength; A.apertureMode = 'physical'; A.system.apertureKind = 'EPD'; A.system.apertureValue = 8; A.referenceEPD = 12.5; }} />
      </LessonBlock>
      <LessonBlock title="Power series, unnormalized and normalized Zernikes" kind="exact" id="normalized">
        <p>Three programs can print three different lists of numbers for the same lens. Change the wavefront once and watch all three lists: the picture is always the same, only the way of writing it changes. A normalized coefficient has the advantage that it is directly the RMS of its mode.</p>
        <Try id="normalized" />
        <ThreeRepresentations />
        <AtLevel min="math">
          <table className="calc-table">
            <thead><tr><th>Term</th><th>RMS as written</th><th>RMS at best focus / position</th><th>what is balanced out</th></tr></thead>
            <tbody>
              <tr><td>spherical W₀₄₀ρ⁴</td><td>0.298 W₀₄₀</td><td>0.0745 W₀₄₀ = W₀₄₀/√180</td><td>defocus W₀₂₀ = −W₀₄₀</td></tr>
              <tr><td>coma W₁₃₁Hρ³cos θ</td><td>0.354 W₁₃₁H</td><td>0.118 W₁₃₁H = W₁₃₁H/√72</td><td>tilt −⅔W₁₃₁H</td></tr>
              <tr><td>astigmatism W₂₂₂H²ρ²cos²θ</td><td>0.250 W₂₂₂H²</td><td>0.204 W₂₂₂H² = W₂₂₂H²/√24</td><td>defocus −½W₂₂₂H²</td></tr>
            </tbody>
          </table>
          <p className="small">These follow from the expansions above: drop the lower-order Zernike terms and take the normalized coefficient of what remains (Z₄⁰ = √5R₄⁰, Z₃¹ = √8R₃¹cos θ, Z₂² = √6ρ²cos 2θ).</p>
        </AtLevel>
      </LessonBlock>
      <AtLevel min="advanced">
        <LessonBlock title="When to use which" id="when">
          <p>Use classical coefficients to reason about a design: how aberrations change with field, stop position and aperture, and which surfaces contribute (Seidel sums). Use Zernike coefficients to describe a measured or simulated wavefront at one field point: they are orthogonal, so the RMS is the root-sum-square of the coefficients and fitting one term does not change the others. The decomposition is exact for any classical term (Gauss quadrature in this application); it holds only on the full circular pupil used for normalization.</p>
          <References items={[REFS.wyant, REFS.mahajan, REFS.born, REFS.sasian]} />
        </LessonBlock>
      </AtLevel>
      <ExploreButton module="svz" label="Open the Seidel ↔ Zernike module" preset={(A) => { A.classical.W040 = A.wavelength; }} />
    </>
  );
}

