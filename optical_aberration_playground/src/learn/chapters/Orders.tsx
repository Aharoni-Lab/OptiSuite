/**
 * Chapter: What does aberration order actually mean?
 */
import { Try } from '../walks/tries';
import { SubscriptWalk } from '../walks/aberrations';
import { chNum } from '.';
import { useMemo, useState } from 'react';
import { Slider, Segmented, Tex, Kind, Select } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { AtLevel, Callout, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { MiniMap } from '../maps';
import { FieldPupilFigure } from '../figures';
import { seidelRows, numberingOf, validityReason } from '../data';
import { classicalTerms, termLatex } from '../../engine/classical';
import { projectZernike } from '../../engine/quadrature';
import { modesUpTo, osaIndex, radialLatex, angularLatex, zernikeName } from '../../engine/zernike';
import { fmt } from '../../viz/format';
import { OrderCounter } from '../OrderCounter';

const LAMBDA = 0.55;

function TaylorDemo() {
  const [deg, setDeg] = useState(25);
  const ths = useMemo(() => Array.from({ length: 141 }, (_, i) => (i / 140) * 80), []);
  const rad = (d: number) => (d * Math.PI) / 180;
  const ser = (x: number, k: number) => { let s = 0, t = x; for (let i = 1; i <= k; i += 2) { s += t; t *= (-x * x) / ((i + 1) * (i + 2)); } return s; };
  const x = rad(deg);
  const rows = [1, 3, 5, 7].map((k) => ({ k, v: ser(x, k), err: (ser(x, k) - Math.sin(x)) / Math.sin(x) }));
  return (
    <div className="demo">
      <Slider label="Ray angle θ (marginal-ray angle of an f/1.2 lens is ≈ 23–25°)" value={deg} min={1} max={80} unit="°" onChange={setDeg} />
      <LinePlot height={210} xLabel="ray angle θ (degrees)" yLabel="sin θ" series={[
        { x: ths, y: ths.map((d) => Math.sin(rad(d))), label: 'exact sin θ', width: 2.5 },
        { x: ths, y: ths.map((d) => ser(rad(d), 1)), label: 'θ (first order, paraxial)', dash: '4 3' },
        { x: ths, y: ths.map((d) => ser(rad(d), 3)), label: 'θ − θ³/6 (third order)', dash: '6 2' },
        { x: ths, y: ths.map((d) => ser(rad(d), 5)), label: '… + θ⁵/120 (fifth order)', dash: '2 2' },
      ]} vlines={[{ x: deg, color: '#d9532c' }]} yRange={[0, 1.45]} legend="tl" />
      <table className="data">
        <thead><tr><th>truncated after</th><th>value</th><th>relative error</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.k}><td>θ<sup>{r.k}</sup> ({({ 1: 'first order, paraxial', 3: 'third order', 5: 'fifth order', 7: 'seventh order' } as Record<number, string>)[r.k]})</td><td>{r.v.toFixed(6)}</td><td>{Math.abs(r.err) < 1e-6 ? 'less than 0.0001' : (r.err * 100).toFixed(Math.abs(r.err) < 1e-4 ? 4 : Math.abs(r.err) < 0.01 ? 3 : 1).replace('-', '−')} %</td></tr>)}</tbody>
      </table>
      <p className="note">Refraction follows n sin θ = n′ sin θ′. Replacing sin θ by θ (first order) gives paraxial optics: perfect imaging. The first neglected term is cubic in the ray angle or height; it produces the third-order (Seidel) aberrations. The next, fifth order, and so on. Only odd powers appear because sin θ is an odd function. <Kind k="exact" /></p>
    </div>
  );
}

export function Rho4Demo() {
  const [A, setA] = useState(1);
  const [rho, setRho] = useState(0.7);
  const [na, setNa] = useState(0.1);
  const rs = useMemo(() => Array.from({ length: 101 }, (_, i) => -1 + i / 50), []);
  const W = (r: number) => A * r ** 4;
  const dW = (r: number) => 4 * A * r ** 3;
  const eps = (r: number) => (-dW(r) * LAMBDA) / na; // µm
  const tx = [rho - 0.25, rho + 0.25];
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="A (coefficient of ρ⁴)" value={A} min={-2} max={2} step={0.05} unit="λ" onChange={setA} />
        <Slider label="Cursor position ρ" value={rho} min={-1} max={1} step={0.01} onChange={setRho} />
        <Slider label="Image-side NA′" value={na} min={0.02} max={0.5} onChange={setNa} />
      </div>
      <div className="cols cols-2">
        <LinePlot height={200} title="wavefront W = Aρ⁴ and its tangent" xLabel="pupil coordinate ρ" yLabel="W (waves)" onClick={(x) => setRho(Math.max(-1, Math.min(1, x)))}
          series={[{ x: rs, y: rs.map(W), label: 'W(ρ)', width: 2 }, { x: tx, y: tx.map((t) => W(rho) + dW(rho) * (t - rho)), label: 'slope at cursor', color: '#d9532c' }]}
          vlines={[{ x: rho, color: '#d9532c', dash: '2 2' }]} legend="tl" />
        <LinePlot height={200} title="slope → transverse ray error (ray fan)" xLabel="pupil coordinate ρ" yLabel="ε (µm)" onClick={(x) => setRho(Math.max(-1, Math.min(1, x)))}
          series={[{ x: rs, y: rs.map(eps), label: 'ε = −λ·4Aρ³ / NA′', width: 2, color: '#1a9e77' }]} vlines={[{ x: rho, color: '#d9532c', dash: '2 2' }]} hlines={[{ y: 0, color: 'var(--muted)' }]} legend="tr" />
      </div>
      <div className="inline-stats">
        <span>W = {fmt(W(rho))} λ</span><span>dW/dρ = 4Aρ³ = {fmt(dW(rho))} λ</span><span>ray error ε = {fmt(eps(rho))} µm</span>
        <span>at ρ/2 the error is 1/8 as large (ρ³)</span>
      </div>
      <p className="note">Click either plot to move the cursor. The wavefront grows as ρ⁴ (fourth degree) but the ray error, its slope, grows as ρ³ (third order). Same aberration, two numbers. <Kind k="exact" /> (ε relation to first order in W)</p>
    </div>
  );
}

export function SeidelTable() {
  const rows = seidelRows();
  const [sel, setSel] = useState('W040');
  const r = rows.find((x) => x.key === sel)!;
  const f = (rho: number, th: number) => rho ** r.pupilPower * Math.sin(th) ** r.cosPower; // field along +y: cos φ = sin θ
  return (
    <div className="demo">
      <table className="data seidel-table">
        <thead><tr><th>Aberration</th><th>Field power k</th><th>Pupil power l</th><th>Wavefront degree k + l</th><th>Ray order k + l − 1</th><th>Highest Zernike n</th></tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.key} className={x.key === sel ? 'hl' : ''} onClick={() => setSel(x.key)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSel(x.key)} data-row={x.key}>
              <td><b>{x.name}</b> <span className="muted">{x.key}</span></td><td>{x.fieldPower}</td><td>{x.pupilPower}</td><td>{x.degree}</td><td>{x.rayOrder}</td><td><b>{x.highestZernikeN}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ alignItems: 'flex-start', marginTop: 6 }}>
        <MiniMap f={f} deps={[sel]} title={`${r.name}: pupil dependence at H = 1`} size={150} />
        <div style={{ flex: '1 1 260px' }}>
          <div className="eq-box"><Tex block>{`${termLatex(r.key)} = H^{${r.fieldPower}}\\Big(${r.zernikeTerms.map((z) => `${z.frac}Z_{${z.n}}^{${z.m}}`).join(' + ')}\\Big)`}</Tex></div>
          <p className="small">All five rows have wavefront degree 4 and ray order 3: they are all "third-order" aberrations. Yet their highest Zernike radial order ranges from 4 (spherical) down to 1 (distortion), because Zernike n counts only the pupil power, and the field power k uses up part of the degree. Unnormalized Zernikes, field direction along +y. <Kind k="exact" /></p>
        </div>
      </div>
    </div>
  );
}

type Sys = 'classical' | 'zernike';
export function NumberingTranslator({ initialKey = 'W131' }: { initialKey?: string }) {
  const [mode, setMode] = useState<Sys>('classical');
  const [key, setKey] = useState(initialKey);
  const [n, setN] = useState(4);
  const [m, setM] = useState(0);
  const terms = classicalTerms(6).filter((t) => t.l > 0);
  const t = terms.find((x) => x.key === key)!;
  const content = useMemo(() => {
    const c = projectZernike((rho, th) => rho ** t.l * Math.cos(th) ** t.m, t.l, 'unnormalized');
    return modesUpTo(t.l).map((md) => ({ ...md, c: c[osaIndex(md.n, md.m)] })).filter((x) => Math.abs(x.c) > 1e-9);
  }, [t]);
  const num = numberingOf(n, m);
  return (
    <div className="demo">
      <Segmented small value={mode} onChange={setMode} options={[{ value: 'classical', label: 'start from a classical term' }, { value: 'zernike', label: 'start from a Zernike mode' }]} />
      {mode === 'classical' ? (
        <>
          <Select label="Classical term" value={key} onChange={setKey} options={terms.map((x) => ({ value: x.key, label: `${x.key} · ${x.name}` }))} />
          <table className="props">
            <tbody>
              <tr><td>1. Classical ray-aberration order</td><td><b>{t.rayOrder}</b> (= k + l − 1)</td></tr>
              <tr><td>2. Classical wavefront degree</td><td><b>{t.degree}</b> (= field power k {t.k} + pupil power l {t.l})</td></tr>
              <tr><td>3. Zernike radial orders n it contains</td><td><b>{[...new Set(content.map((x) => x.n))].sort((a, b) => b - a).join(', ')}</b> (highest = pupil power l = {t.l})</td></tr>
              <tr><td>4. Zernike azimuthal orders m</td><td><b>{[...new Set(content.map((x) => Math.abs(x.m)))].sort((a, b) => b - a).join(', ')}</b> (from cos<sup>{t.m}</sup>φ)</td></tr>
              <tr><td>5. Sequential indices of those terms</td><td>{content.map((x) => `Z${x.n}^${x.m}: OSA ${osaIndex(x.n, x.m)}, Noll ${numberingOf(x.n, x.m)!.noll}${numberingOf(x.n, x.m)!.fringe ? `, Fringe ${numberingOf(x.n, x.m)!.fringe}` : ''}`).join(' · ')}</td></tr>
            </tbody>
          </table>
          <div className="eq-box"><Tex block>{`\\rho^{${t.l}}\\cos^{${t.m}}\\theta = ${content.map((x) => `${fmt(x.c, 4)}\\,Z_{${x.n}}^{${x.m}}`).join(' + ').replace(/\+ -/g, '- ')}`}</Tex></div>
        </>
      ) : (
        <>
          <div className="cols cols-2">
            <Slider label="Radial order n" value={n} min={0} max={10} step={1} onChange={(v) => { setN(v); if (Math.abs(m) > v) setM(v % 2 === m % 2 ? m : 0); }} />
            <Slider label="Azimuthal order m" value={m} min={-n} max={n} step={1} onChange={setM} />
          </div>
          {num ? (
            <table className="props">
              <tbody>
                <tr><td>Name</td><td><b>{zernikeName(n, m)}</b></td></tr>
                <tr><td>3. Radial order n</td><td><b>{n}</b>: highest power of ρ</td></tr>
                <tr><td>4. Azimuthal order m</td><td><b>{m}</b>: {m === 0 ? 'rotationally symmetric' : `${Math.abs(m)}-fold pattern, ${m > 0 ? 'cosine' : 'sine'} orientation`}</td></tr>
                <tr><td>5. OSA/ANSI j (0-based)</td><td><b>{num.osa}</b></td></tr>
                <tr><td>5. Noll j (1-based)</td><td><b>{num.noll}</b></td></tr>
                <tr><td>5. Fringe j (37-term set)</td><td><b>{num.fringe ?? '— (outside the Fringe set)'}</b></td></tr>
                <tr><td>Polynomial</td><td><Tex>{`Z_{${n}}^{${m}} = ${num.normFactor === 1 ? '' : `\\sqrt{${Math.round(num.normFactor ** 2)}}\\,`}(${radialLatex(n, Math.abs(m))})\\,${angularLatex(m)}`}</Tex></td></tr>
                <tr><td>1–2. Classical order?</td><td>Not defined: a Zernike mode is a balanced pupil polynomial, not a single field–pupil product. Its highest pupil power is {n}.</td></tr>
              </tbody>
            </table>
          ) : <Callout kind="caution" title="Not a Zernike polynomial">{validityReason(n, m)}</Callout>}
        </>
      )}
    </div>
  );
}

export default function OrdersChapter() {
  return (
    <>
      <LessonBlock title="Polynomials, degree and Taylor expansions" kind="exact" id="degree">
        <p>A polynomial is a sum of powers: 3 + 2x − x³. Its <T id="polynomial-degree">degree</T> is the highest power (here 3). A Taylor expansion writes a smooth function as such a sum; keeping only the first terms is an approximation that is good for small arguments.</p>
        <p>Optics needs one because refraction involves sin θ. Keeping only the first term is <T id="paraxial">paraxial optics</T>; the next terms are the aberrations.</p>
        <Try id="degree" />
        <TaylorDemo />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\sin\\theta=\\theta-\\frac{\\theta^3}{3!}+\\frac{\\theta^5}{5!}-\\dots\\qquad n\\sin\\theta=n'\\sin\\theta'\\ \\Rightarrow\\ \\underbrace{n\\theta=n'\\theta'}_{\\text{first order: paraxial}}\\ +\\ \\underbrace{O(\\theta^3)}_{\\text{third order: Seidel}}\\ +\\ \\underbrace{O(\\theta^5)}_{\\text{fifth order}}"}</Tex></div>
          <p>Only odd powers appear because sin is odd: that is why ray aberrations come in orders 1, 3, 5, 7…, and the "first-order" optics of focal lengths and pupils is exactly the paraxial model.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Third-order rays, fourth-degree wavefronts" kind="exact" id="third-fourth">
        <p>Take the simplest aberration, W = Aρ⁴. Chapter {chNum('wavefronts')} showed that a ray's error is set by the slope of the wavefront. The slope of ρ⁴ is 4ρ³: the <T id="aberration-order">ray aberration</T> is <b>third order</b> while the wavefront is <b>fourth degree</b>.</p>
        <Try id="third-fourth" />
        <Rho4Demo />
        <Callout kind="key">"Third-order spherical aberration" (ray language) and "fourth-degree spherical aberration W₀₄₀ρ⁴" (wavefront language) are the same thing. Classical ray order = wavefront degree − 1.</Callout>
        <AtLevel min="math">
          <p>With H the normalized field coordinate (0 = center, 1 = edge of the field): in a centered, rotationally symmetric system the wavefront can only depend on the rotation invariants <Tex>{'\\vec H\\cdot\\vec H = H^2'}</Tex>, <Tex>{'\\vec\\rho\\cdot\\vec\\rho = \\rho^2'}</Tex>, and <Tex>{'\\vec H\\cdot\\vec\\rho = H\\rho\\cos\\theta'}</Tex>. Every product of these has an even total power in (H, ρ): 2, 4, 6, 8 … Differentiating with respect to ρ removes one power, so the ray aberrations have odd orders 1, 3, 5, 7.</p>
          <div className="eq-box"><Tex block>{'\\begin{gathered}W = \\sum_{a,b,c} W_{klm}\\,(\\vec H\\cdot\\vec H)^a(\\vec\\rho\\cdot\\vec\\rho)^b(\\vec H\\cdot\\vec\\rho)^c,\\\\ k=2a+c,\\ l=2b+c,\\ m=c,\\\\ \\text{degree} = k+l = 2(a+b+c)\\end{gathered}'}</Tex></div>
        </AtLevel>
        <MoreAt level="math" what="why only even degrees appear" />
      </LessonBlock>

      <LessonBlock title="One family, three counts: count the powers yourself" kind="exact" id="three-counts">
        <p><T id="zernike">Zernike polynomials</T> (Chapter {chNum('zernike')}) are a standard set of wavefront shapes over the pupil, labeled by a radial order n (the highest power of ρ) and an azimuthal order m (how many times the pattern repeats around the pupil).</p>
        <p>The five primary (<T id="seidel">Seidel</T>) aberrations, met in detail in Chapter {chNum('seidel')}, are each a product of a power of the field coordinate H and a power of the pupil coordinate ρ. "Order" can mean three different counts of those powers. Switch between them:</p>
        <FieldPupilFigure />
        <SubscriptWalk />
        <OrderCounter />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}W_{klm}H^k\\rho^l\\cos^m\\theta:\\qquad \\text{wavefront degree}=k+l,\\\\ \\text{ray order}=k+l-1,\\\\ \\text{highest Zernike order } n=l,\\quad |m_{\\text{Zernike}}|\\le m\\end{gathered}"}</Tex></div>
          <p>The Zernike order ignores the field power k, because a Zernike expansion describes the wavefront at one field point, where H is just a number.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="The five primary aberrations in every numbering system" kind="exact" id="numbering">
        <AtLevel min="math"><SeidelTable /></AtLevel>
        <Callout kind="misconception" title="Third order ≠ Zernike n = 3, fourth degree ≠ Zernike n = 4">Classical wavefront degree counts the powers of <i>both</i> the field H and the pupil ρ. Zernike radial order n counts only the power of ρ in the pupil. Coma (Hρ³) is classical degree 4 but its highest Zernike order is n = 3; distortion (H³ρ) is degree 4 but only n = 1 (tilt).</Callout>
        <p>Five different numbers get attached to the same term: ray order, wavefront degree, Zernike n, Zernike m, and a sequential index j (OSA, Noll or Fringe). Pick any term and see each:</p>
        <Try id="numbering" />
        <NumberingTranslator />
        <AtLevel min="advanced">
          <p>Sequential indices differ between conventions: Noll (1976) starts at 1 and orders sine/cosine by index parity; OSA/ANSI (Z80.28, Thibos et al. 2002) starts at 0 and orders by m from −n to n; Fringe (University of Arizona) orders by (n+|m|)/2 and is defined only for 37 terms. Always report (n, m), and the normalization, alongside any index.</p>
        </AtLevel>
        <ExploreButton module="seidel" label="Explore the Seidel terms" preset={(A) => { A.classical.W131 = 0.5 * A.wavelength; A.field = { hx: 0, hy: 1 }; }} />
      </LessonBlock>
      <AtLevel min="advanced"><References items={[REFS.hopkins, REFS.welford, REFS.sasian, REFS.noll, REFS.ansi, REFS.thibos, REFS.wyant]} /></AtLevel>
    </>
  );
}
