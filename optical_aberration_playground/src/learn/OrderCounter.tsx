/**
 * The meanings of "order": a counting game with tokens.
 *
 * Each Seidel term W_klm H^k ρ^l cos^m θ is drawn as k field tokens (H), l pupil tokens (ρ) and,
 * where present, an angle factor (cos θ). Each "lens" counts a different subset of the tokens:
 *   1. wavefront degree      = every H and every ρ        = k + l
 *   2. ray-aberration order  = take the slope ∂/∂ρ first  = k + l − 1
 *   3. Zernike radial order  = fix the object point; only ρ = l (the highest n present)
 * All numbers come from the engine's tables via seidelRows(); orderCounts() is tested.
 */
import { useEffect, useState } from 'react';
import { seidelRows, numberingOf, type SeidelRow } from './data';
import { Slider } from '../ui/controls';
import { fmt } from '../viz/format';

export type Lens = 'degree' | 'ray' | 'zernike';

export const LENSES: { id: Lens; num: number; label: string; rule: string; how: string }[] = [
  { id: 'degree', num: 1, label: 'Wavefront degree', rule: 'count every H and every ρ  →  k + l',
    how: 'Classical wavefront language counts the powers of both variables: the field H (where the object point is) and the pupil ρ (which ray).' },
  { id: 'ray', num: 2, label: 'Ray-aberration order', rule: 'take the slope ∂W/∂ρ first (one ρ is used up)  →  k + l − 1',
    how: 'A ray’s error on the image is set by the slope of the wavefront across the pupil. Taking that slope removes one power of ρ, then everything left is counted.' },
  { id: 'zernike', num: 3, label: 'Zernike radial order n', rule: 'fix the object point (H becomes a number); count only ρ  →  n = l',
    how: 'Zernike polynomials describe the wavefront of one object point across the pupil. H is fixed, so H^k is just a constant multiplier: only the pupil powers are counted.' },
];

/** The ray error left after ∂/∂ρ, as plain text (magnitude, field along +y). */
const RAY_RESULT: Record<string, string> = { W040: 'ρ³', W131: 'H ρ²', W222: 'H² ρ', W220: 'H² ρ', W311: 'H³' };
const RAY_NOTE: Record<string, string> = {
  W040: 'grows as ρ³: outer rays miss most',
  W131: 'grows as ρ²: comet-shaped flare',
  W222: 'linear in ρ: two line foci',
  W220: 'linear in ρ: a defocus',
  W311: 'no ρ left: every ray shifts equally, so no blur',
};

export interface OrderCount { key: string; degree: number; rayOrder: number; zernikeN: number; zernikeM: number }

/** The three counts for each Seidel term (k + l, k + l − 1, l), plus the highest azimuthal order. */
export function orderCounts(rows: SeidelRow[] = seidelRows()): OrderCount[] {
  return rows.map((r) => ({
    key: r.key,
    degree: r.fieldPower + r.pupilPower,
    rayOrder: r.fieldPower + r.pupilPower - 1,
    zernikeN: r.pupilPower,
    zernikeM: r.cosPower,
  }));
}

const SUP = ['⁰', '¹', '²', '³', '⁴'];
const Z = (n: number, m: number) => `Z${String(n).split('').map((d) => '₀₁₂₃₄₅₆₇₈₉'[+d]).join('')}${m < 0 ? '⁻' : ''}${SUP[Math.abs(m)]}`;

function Tokens({ r, lens, H, rowIndex }: { r: SeidelRow; lens: Lens; H: number; rowIndex: number }) {
  let n = 0;
  const badge = (counted: boolean) => (counted ? ++n : 0);
  const delay = (i: number) => ({ ['--d' as string]: `${rowIndex * 60 + i * 110}ms` });
  const hs = Array.from({ length: r.fieldPower }, (_, i) => i);
  const rs = Array.from({ length: r.pupilPower }, (_, i) => i);
  return (
    <span className="oc-tokens" aria-hidden>
      {hs.map((i) => {
        const counted = lens !== 'zernike';
        const b = badge(counted);
        return (
          <span key={`h${i}`} className={`oc-tok oc-h ${counted ? 'counted' : 'fixed'}`} style={delay(i)} title={counted ? 'a power of the field H: counted' : `H is fixed at ${H}: just a number`}>
            {lens === 'zernike' ? fmt(H, 2) : 'H'}{b > 0 && <i>{b}</i>}
          </span>
        );
      })}
      {lens === 'zernike' && r.fieldPower > 0 && <span className="oc-times">×</span>}
      {rs.map((i) => {
        const removed = lens === 'ray' && i === rs.length - 1;
        const b = badge(!removed);
        return (
          <span key={`r${i}`} className={`oc-tok oc-r ${removed ? 'removed' : 'counted'}`} style={delay(r.fieldPower + i)} title={removed ? 'used up by the slope ∂/∂ρ' : 'a power of the pupil ρ: counted'}>
            ρ{b > 0 && <i>{b}</i>}{removed && <em>∂/∂ρ</em>}
          </span>
        );
      })}
      {r.cosPower > 0 && <span className="oc-tok oc-a" title="An angle factor, not a power of H or ρ: never counted in these orders (it sets the Zernike azimuthal order m)">cos{r.cosPower > 1 ? '²' : ''}θ</span>}
    </span>
  );
}

function resultText(r: SeidelRow, lens: Lens): string {
  if (lens === 'degree') return `${r.fieldPower} power${r.fieldPower === 1 ? '' : 's'} of H + ${r.pupilPower} of ρ = ${r.fieldPower + r.pupilPower}`;
  if (lens === 'ray') return `ray error ε ∝ ${RAY_RESULT[r.key]} · ${RAY_NOTE[r.key]}`;
  const zs = [...r.zernikeTerms].sort((a, b) => b.n - a.n).map((z) => Z(z.n, z.m));
  return `contains ${zs.join(' + ')}`;
}

export function OrderCounter({ compact = false }: { compact?: boolean }) {
  const rows = seidelRows();
  const counts = orderCounts(rows);
  const [lens, setLens] = useState<Lens>('degree');
  const [playing, setPlaying] = useState(false);
  const [H, setH] = useState(0.5);
  const [extra, setExtra] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setLens((l) => LENSES[(LENSES.findIndex((x) => x.id === l) + 1) % LENSES.length].id), 3200);
    return () => clearInterval(t);
  }, [playing]);
  const L = LENSES.find((x) => x.id === lens)!;
  const vals = counts.map((c) => (lens === 'degree' ? c.degree : lens === 'ray' ? c.rayOrder : c.zernikeN));
  const allSame = vals.every((v) => v === vals[0]);
  return (
    <div className={`order-counter ${compact ? 'compact' : ''}`} data-lens={lens}>
      <div className="oc-legend small">
        <span><span className="oc-tok oc-h mini">H</span><span>field: <i>where</i> the object point is (0 = center, 1 = edge of the field)</span></span>
        <span><span className="oc-tok oc-r mini">ρ</span><span>pupil: <i>which ray</i> (0 = center, 1 = edge of the pupil)</span></span>
        <span><span className="oc-tok oc-a mini">cos θ</span><span>direction around the pupil: an angle, never counted as a power</span></span>
      </div>

      <div className="oc-lenses" role="tablist" aria-label="What to count">
        {LENSES.map((l) => (
          <button key={l.id} role="tab" aria-selected={l.id === lens} className={`oc-lens ${l.id === lens ? 'on' : ''}`} onClick={() => { setPlaying(false); setLens(l.id); }}>
            <span className="n">{l.num}</span><span className="t">{l.label}</span>
          </button>
        ))}
        <button className="btn oc-play" onClick={() => setPlaying(!playing)} aria-pressed={playing}>{playing ? '❚❚ Pause' : '▶ Play all three'}</button>
      </div>

      <p className="oc-how">{L.how} <span className="oc-rule">Rule: {L.rule}</span></p>

      <table className="oc-grid">
        <thead><tr><th>Seidel term</th><th>its powers</th><th className="oc-count-h">{L.label}</th><th>what that means</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key} data-row={r.key}>
              <td><b>{r.name}</b><div className="muted small">{r.key}: k = {r.fieldPower}, l = {r.pupilPower}</div></td>
              <td><Tokens key={lens} r={r} lens={lens} H={H} rowIndex={i} /></td>
              <td><span key={lens + vals[i]} className={`oc-count ${allSame ? 'same' : 'differs'}`} data-count={vals[i]}>{vals[i]}</span></td>
              <td className="small">{resultText(r, lens)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className={`oc-verdict ${allSame ? 'same' : 'differs'}`} aria-live="polite">
        {lens === 'degree' && <><b>All five have degree 4.</b> Counting both H and ρ, every Seidel term is a fourth-degree wavefront term.</>}
        {lens === 'ray' && <><b>All five are third order.</b> That is why they are called the <i>third-order</i> (Seidel, primary) aberrations: the name comes from the ray errors, not the wavefront.</>}
        {lens === 'zernike' && <><b>Now they differ: 4, 3, 2, 2, 1.</b> The field powers no longer count, so the same "third-order" family spreads over Zernike orders n = 4 (spherical) down to n = 1 (distortion is a pure tilt).</>}
      </div>

      {lens === 'zernike' && (
        <div className="oc-fix">
          <Slider label="Fix the object point at H =" value={H} min={0} max={1} step={0.05} onChange={setH} />
          <p className="small muted">Move H: the H tokens are only a multiplier (coma at H = {fmt(H, 2)} is {fmt(H, 2)} × ρ³cos θ). The <i>shape</i> across the pupil, and therefore the Zernike order, does not change. At H = 0 every term except spherical vanishes.</p>
        </div>
      )}

      <button className="linkbtn small" onClick={() => setExtra(!extra)} aria-expanded={extra}>{extra ? '▾' : '▸'} Two more labels that are <i>not</i> these orders: azimuthal order m and the sequential index j</button>
      {extra && (
        <div className="oc-extra small">
          <p><b>Zernike azimuthal order m</b> counts how many times the pattern repeats around the pupil; it comes from the angle factor, never from H or ρ. Coma and distortion carry cos θ (m = 1), astigmatism cos²θ = ½(1 + cos 2θ) (m = 2 and 0), spherical and field curvature none (m = 0).</p>
          <p><b>Sequential index j</b> is only a position in a list, and each convention orders the list differently, so the same polynomial gets different numbers:</p>
          <table className="data">
            <thead><tr><th>highest Zernike term</th><th>(n, m)</th><th>OSA/ANSI j (from 0)</th><th>Noll j (from 1)</th><th>Fringe j</th></tr></thead>
            <tbody>{rows.map((r) => {
              const top = [...r.zernikeTerms].sort((a, b) => b.n - a.n || Math.abs(b.m) - Math.abs(a.m))[0];
              const num = numberingOf(top.n, top.m)!;
              return <tr key={r.key}><td>{r.name}: {Z(top.n, top.m)}</td><td>({top.n}, {top.m})</td><td>{num.osa}</td><td>{num.noll}</td><td>{num.fringe ?? '—'}</td></tr>;
            })}</tbody>
          </table>
          <p className="muted">Always report (n, m) and the normalization alongside any j. Zernike terms shown with the field along +y (cosine terms).</p>
        </div>
      )}
      <p className="note">Exact bookkeeping of the Hopkins expansion; the token picture is a counting aid, not a diagram of light.</p>
    </div>
  );
}
