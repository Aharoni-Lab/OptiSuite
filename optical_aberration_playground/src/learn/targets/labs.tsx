/** Test-target labs: all slides under one microscope, the slide chooser, and the "find the fault" game. */
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { Verdict } from '../basics/ui';
import { card, CARDS, fault, FAULTS, QUESTIONS, SEES, SEES_WORD, type Sees } from './data';
import type { FaultId, Scope, TargetId } from './model';
import { PERFECT, PhotoPic, Readout, SlidePic } from './views';

const Badge = ({ v }: { v: Sees }) => <span className={`tt-badge ${v}`}><i aria-hidden="true">{{ yes: '●', part: '◐', no: '○' }[v]}</i> {SEES_WORD[v]}</span>;

function Freq({ f, setF }: { f: string; setF: (v: '100' | '200' | '400') => void }) {
  return <div className="bx-ctl"><span>Fineness of the ruling (one per slide)</span><Segmented small value={f as '200'} onChange={setF} options={['100', '200', '400'].map((v) => ({ value: v as '200', label: `${v} lp/mm` }))} /></div>;
}

const Thumb = memo(function Thumb({ t, scope, on, pick }: { t: TargetId; scope: Scope; on: boolean; pick: (t: TargetId) => void }) {
  const v = scope.fault === 'none' ? null : SEES[t][scope.fault][0];
  return (
    <button className={`tt-thumb ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => pick(t)} title={card(t).name}>
      <PhotoPic t={t} scope={scope} bare title={null} /><b>{card(t).short}</b>{v && <span className={`tt-badge ${v}`} aria-label={SEES_WORD[v]}>{{ yes: '● clear', part: '◐ partly', no: '○ missed' }[v]}</span>}
    </button>
  );
});

/** One microscope, nine slides: change the microscope and see what each slide tells you. */
export function TargetLab() {
  const [t, setT] = useState<TargetId>('usaf'), [fl, setFl] = useState<FaultId>('none'), [amts, setAmts] = useState<Partial<Record<FaultId, number>>>({}), [na, setNa] = useState(0.25), [f, setF] = useState<'100' | '200' | '400'>('200');
  const F = fault(fl), amt = amts[fl] ?? F.amt;
  const scope = useMemo<Scope>(() => ({ na, fault: fl, amt }), [na, fl, amt]), late = useDeferredValue(scope);
  const small = fl !== 'none' && (fl === 'pixels' ? amt < 3 : Math.abs(amt) < 0.5 * F.amt), see = fl === 'none' ? null : SEES[t][fl];
  return (
    <div className="demo tt-lab">
      <div className="bx-ctl"><span><b>1.</b> What is wrong with the microscope?</span><Segmented small value={fl} onChange={setFl} options={FAULTS.map((q) => ({ value: q.id, label: q.name }))} /></div>
      <div className="cols cols-2">
        {fl === 'none' ? <div className="small muted">This is a perfect lens. Only diffraction blurs the image.</div> : <Slider label={fl === 'pixels' ? 'Camera pixel, at the sample' : F.label} unit={fl === 'distortion' ? '%' : fl === 'pixels' ? 'µm' : 'λ'} digits={fl === 'distortion' ? 0 : fl === 'pixels' ? 1 : 2} value={fl === 'distortion' ? 100 * amt : fl === 'pixels' ? 0.3 * amt : amt} min={fl === 'distortion' ? -9 : fl === 'pixels' ? 0.3 : F.min} max={fl === 'distortion' ? 9 : fl === 'pixels' ? 1.5 : F.max} step={fl === 'distortion' ? 1 : fl === 'pixels' ? 0.3 : F.step} onChange={(v) => setAmts((a) => ({ ...a, [fl]: fl === 'distortion' ? v / 100 : fl === 'pixels' ? Math.round(v / 0.3) : v }))} />}
        <Slider label={t === 'richardson' ? 'NA of the lens (5 times this for the Richardson slide)' : 'NA of the lens'} value={na} min={0.1} max={0.28} step={0.01} digits={2} onChange={setNa} />
      </div>
      <div className="bx-ctl"><span><b>2.</b> Put a slide on the stage</span></div>
      <div className="tt-strip" role="group" aria-label="The nine slides on this microscope">{CARDS.map((c) => <Thumb key={c.id} t={c.id} scope={late} on={c.id === t} pick={setT} />)}</div>
      {t === 'ronchi' && <Freq f={f} setF={setF} />}
      <div className="tt-three">
        <SlidePic t={t} f={+f} /><PhotoPic t={t} scope={scope} f={+f} />
        <div className="tt-read"><div className="tt-cap">What you read from the photo</div><Readout t={t} scope={scope} f={+f} /></div>
      </div>
      <Verdict>{see ? small ? <><b>A weak fault.</b> Move the slider further to see what each slide makes of it.</> : <><Badge v={see[0]} /> {see[1]}</> : <><b>{card(t).name}.</b> {card(t).out}. Now choose a fault above and compare the nine photos.</>}</Verdict>
      <p className="note">Simulated photos of a 72 µm wide field in green light (550 nm), without noise. The lens blur is computed from the pupil, and every number is measured from the photo, not taken from the settings. Distortion and soft corners are exaggerated. Light is treated as incoherent. Bars count as visible when their contrast is at least 20%. The Richardson slide is a simplified drawing, not the real layout, on a microscope with 5 times the NA. <Kind k="numerical" /></p>
    </div>
  );
}

/** Pick a question, get the slide, and see a photo from a good and from a faulty microscope. */
export function TargetChooser() {
  const [id, setId] = useState(QUESTIONS[0].id), [k, setK] = useState(0);
  const q = QUESTIONS.find((x) => x.id === id)!, t = q.best[Math.min(k, q.best.length - 1)][0], fl = q.fault ?? 'defocus';
  const bad = useMemo<Scope>(() => ({ na: 0.25, fault: fl, amt: fault(fl).amt }), [fl]), good = useMemo(() => PERFECT(bad), [bad]);
  return (
    <div className="demo tt-choose">
      <div className="bx-ctl"><span><b>What do you want to know?</b></span></div>
      <div className="bx-chips">{QUESTIONS.map((x) => <button key={x.id} className={x.id === id ? 'on' : ''} aria-pressed={x.id === id} onClick={() => { setId(x.id); setK(0); }}>{x.q}</button>)}</div>
      <div className="tt-pick">
        <div>
          <div className="tt-cap">Take one of these, best first</div>
          <ol className="tt-best">{q.best.map(([b, why], i) => <li key={b}><button className={i === k ? 'on' : ''} aria-pressed={i === k} onClick={() => setK(i)}><b>{card(b).name}</b><span>{why}</span></button></li>)}</ol>
          <p><b>What you get:</b> {q.get}</p>
          <p><b>Watch out:</b> {q.care}</p>
        </div>
        <div>
          <div className="tt-cap">Would you notice “{fault(fl).name}”?</div>
          <div className="tt-pair"><PhotoPic t={t} scope={good} bare marks={false} title={<>{card(t).short}, good microscope</>} /><PhotoPic t={t} scope={bad} bare title={<>{card(t).short}, {fault(fl).name}</>} />
            {q.miss && <><PhotoPic t={q.miss} scope={good} bare marks={false} title={<>{card(q.miss).short}, good microscope</>} /><PhotoPic t={q.miss} scope={bad} bare marks={false} title={<>{card(q.miss).short}, {fault(fl).name}</>} /></>}</div>
          <p className="small"><b>Top:</b> {fl === 'none' ? '' : SEES[t][fl][1]}{q.miss && fl !== 'none' && <><br /><b>Bottom, a poor choice here:</b> {SEES[q.miss][fl][1]}</>}</p>
        </div>
      </div>
    </div>
  );
}

/** One card per slide: what it is, how to read it, pros and cons. */
export function TargetCards() {
  const [t, setT] = useState<TargetId>('usaf'), c = card(t);
  return (
    <div className="demo tt-cards">
      <Segmented small value={t} onChange={setT} options={CARDS.map((x) => ({ value: x.id, label: x.short }))} />
      <div className="tt-card">
        <SlidePic t={t} title={c.name} />
        <div>
          <p>{c.is}</p>
          <p><b>How to read it.</b> {c.read}</p>
          <p className="tt-out"><b>You get:</b> {c.out}.</p>
          <div className="tt-pc"><div className="pro"><b>Good at</b><ul>{c.pros.map((x) => <li key={x}>{x}</li>)}</ul></div><div className="con"><b>Weak at</b><ul>{c.cons.map((x) => <li key={x}>{x}</li>)}</ul></div></div>
          <p><b>Tip.</b> {c.tip}</p>
        </div>
      </div>
    </div>
  );
}

/** All faults against all slides. */
export function SeesTable() {
  const fs = FAULTS.filter((f) => f.id !== 'none');
  return (
    <div className="tt-scroll"><table className="calc-table tt-table">
      <thead><tr><th>Slide</th>{fs.map((f) => <th key={f.id}>{f.name}</th>)}</tr></thead>
      <tbody>{CARDS.map((c) => <tr key={c.id}><td><b>{c.name}</b></td>{fs.map((f) => { const [v, why] = SEES[c.id][f.id as Exclude<FaultId, 'none'>]; return <td key={f.id} title={why}><span className={`tt-badge ${v}`}>{{ yes: '● clear', part: '◐ partly', no: '○ missed' }[v]}</span></td>; })}</tr>)}</tbody>
    </table></div>
  );
}

/* ---------- game ---------- */

const CASES = FAULTS.map((f) => f.id);
const shuffled = () => { const a = [...CASES]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Slides that name this fault on their own. */
const clear = (f: FaultId) => (f === 'none' ? [] : CARDS.filter((c) => SEES[c.id][f][0] === 'yes'));

/** A microscope with one hidden fault. Take as few photos as you can, then name it. */
export function FaultGame() {
  const [order, setOrder] = useState(shuffled), [k, setK] = useState(0), [taken, setTaken] = useState<TargetId[]>([]), [cur, setCur] = useState<TargetId | null>(null), [ans, setAns] = useState<FaultId | null>(null), [score, setScore] = useState({ right: 0, photos: 0 });
  const hid = order[k], done = k >= order.length;
  const scope = useMemo<Scope>(() => ({ na: 0.25, fault: hid ?? 'none', amt: fault(hid ?? 'none').amt }), [hid]);
  const take = (t: TargetId) => { if (!taken.includes(t)) setTaken([...taken, t]); setCur(t); };
  const answer = (f: FaultId) => { if (ans) return; setAns(f); setScore((s) => ({ right: s.right + (f === hid ? 1 : 0), photos: s.photos + taken.length })); };
  const next = () => { setK(k + 1); setTaken([]); setCur(null); setAns(null); };
  const again = () => { setOrder(shuffled()); setK(0); setTaken([]); setCur(null); setAns(null); setScore({ right: 0, photos: 0 }); };
  if (done) return <div className="demo tt-game"><h4>You found {score.right} of {order.length} faults with {score.photos} photos.</h4><p>{score.right === order.length ? score.photos <= 2 * order.length ? 'Excellent: the right slides, and no wasted photos.' : 'All correct. Next time, try to need fewer photos.' : 'Look again at the table of slides and faults above, then try once more.'}</p><button className="btn primary" onClick={again}>Play again</button></div>;
  const good = clear(hid);
  return (
    <div className="demo tt-game">
      <div className="tt-head"><b>Microscope {k + 1} of {order.length}</b><span className="muted">{score.right} right so far · {taken.length} {taken.length === 1 ? 'photo' : 'photos'} of this one</span></div>
      <div className="bx-ctl"><span><b>1.</b> Take a photo of a slide. Fewer photos are better.</span><div className="tt-takes">{CARDS.map((c) => <button key={c.id} className={`btn ${cur === c.id ? 'primary' : ''}`} aria-pressed={taken.includes(c.id)} onClick={() => take(c.id)}>{taken.includes(c.id) ? '✓ ' : ''}{c.short}</button>)}</div></div>
      {cur ? <div className="tt-three"><SlidePic t={cur} /><PhotoPic t={cur} scope={scope} marks={false} /><div className="tt-read"><div className="tt-cap">What you read from the photo</div><Readout t={cur} scope={scope} /></div></div> : <div className="tt-empty">No photo yet. Which slide would you try first?</div>}
      <div className="bx-ctl"><span><b>2.</b> What is wrong?</span><div className="tt-takes">{FAULTS.map((f) => <button key={f.id} disabled={!taken.length && !ans} className={`btn ${ans ? (f.id === hid ? 'tt-right' : f.id === ans ? 'tt-wrong' : '') : ''}`} onClick={() => answer(f.id)}>{f.name}</button>)}</div></div>
      {ans && <div role="status"><Verdict><b>{ans === hid ? 'Right.' : `Not quite: it was “${fault(hid).name}”.`}</b> {hid === 'none' ? 'Every reading matches the perfect lens. To be sure, you need more than one slide: one for sharpness, one for the corners and distortion.' : <>Slides that show it clearly: {good.map((c) => c.short).join(', ')}. {cur && <><b>{card(cur).short}:</b> {SEES[cur][hid][1]}</>}</>}</Verdict><button className="btn primary" onClick={next}>{k + 1 < order.length ? 'Next microscope →' : 'See your result'}</button></div>}
    </div>
  );
}
