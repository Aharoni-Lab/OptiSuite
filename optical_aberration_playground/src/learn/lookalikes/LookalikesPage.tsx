/** "Easily confused": look-alike topics side by side, plus a picture quiz over the same drawings. */
import { useEffect, useMemo, useState } from 'react';
import { Segmented } from '../../ui/controls';
import { chNum, chapterById } from '../chapters';
import { useLearn } from '../learnStore';
import { T } from '../kit';
import { sectionTitle } from '../sections';
import { LOOKALIKES, TOPICS, type Lookalike } from './data';
import { F } from './figs';

export function LookalikeCard({ l }: { l: Lookalike }) {
  const go = useLearn((s) => s.go);
  return (
    <section className="la-card" id={`la-${l.id}`} aria-labelledby={`la-${l.id}-t`}>
      <h3 id={`la-${l.id}-t`}>{l.title}</h3>
      <p className="la-why">{l.why}</p>
      <div className="la-table-wrap">
        <table className={`la-table n${l.items.length}`}>
          <thead><tr><th className="la-corner" aria-label="feature" />{l.items.map((it) => (
            <th key={it.name} scope="col">{F[it.fig]()}<div className="la-name">{it.term ? <T id={it.term}>{it.name}</T> : it.name}</div><div className="la-is">{it.is}</div></th>
          ))}</tr></thead>
          <tbody>{l.rows.map(([h, ...cells]) => <tr key={h}><th scope="row">{h}</th>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="la-tell"><b>How to tell:</b> {l.tell}</p>
      <div className="la-links">{l.see.map(([c, s]) => <button key={c + (s ?? '')} className="linkbtn small" onClick={() => go({ kind: 'chapter', id: c, section: s })}>Ch. {chNum(c)}{`: ${s ? sectionTitle(c, s) : chapterById(c)?.title}`} →</button>)}</div>
    </section>
  );
}

interface Question { set: Lookalike; answer: number }
const shuffle = <A,>(a: A[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const ROUND = 10;
export function LookalikeQuiz() {
  const make = (): Question[] => shuffle(LOOKALIKES).slice(0, ROUND).map((set) => ({ set, answer: Math.floor(Math.random() * set.items.length) }));
  const [qs, setQs] = useState(make), [i, setI] = useState(0), [pick, setPick] = useState<number | null>(null), [score, setScore] = useState(0);
  const again = () => { setQs(make()); setI(0); setPick(null); setScore(0); };
  if (i >= qs.length) return (
    <div className="la-quiz"><h3>{score} of {qs.length} right</h3><p>{score === qs.length ? 'Every pair told apart.' : 'The sets you missed are worth another look in the side-by-side view.'}</p><button className="btn primary" onClick={again}>Play another round</button></div>
  );
  const q = qs[i], it = q.set.items[q.answer];
  return (
    <div className="la-quiz">
      <div className="small muted">Question {i + 1} of {qs.length} · {score} right so far</div>
      <h3>Which one is this?</h3>
      <div className="la-quiz-fig">{F[it.fig]()}</div>
      <div className="la-opts">{q.set.items.map((o, k) => (
        <button key={o.name} className={`btn ${pick === null ? '' : k === q.answer ? 'right' : k === pick ? 'wrong' : ''}`} disabled={pick !== null} onClick={() => { setPick(k); if (k === q.answer) setScore(score + 1); }}>{o.name}</button>
      ))}</div>
      {pick !== null && <div role="status"><p><b>{pick === q.answer ? 'Yes.' : `No, this is: ${it.name}.`}</b> {it.is}</p><p className="la-tell"><b>How to tell:</b> {q.set.tell}</p><button className="btn primary" onClick={() => { setI(i + 1); setPick(null); }}>{i + 1 < qs.length ? 'Next' : 'See the result'}</button></div>}
    </div>
  );
}

export function LookalikesPage({ focus }: { focus?: string }) {
  const [mode, setMode] = useState<'read' | 'quiz'>('read');
  const groups = useMemo(() => TOPICS.map((t) => ({ t, sets: LOOKALIKES.filter((l) => l.topic === t) })), []);
  const jump = (id: string) => document.getElementById(`la-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  useEffect(() => { if (focus) { const r = requestAnimationFrame(() => document.getElementById(`la-${focus}`)?.scrollIntoView({ block: 'start' })); return () => cancelAnimationFrame(r); } }, [focus]);
  return (
    <div className="lookalikes">
      <h1 className="learn-title">Easily confused</h1>
      <p className="lead">{LOOKALIKES.length} sets of topics that look or sound alike, side by side, with one quick test for telling them apart.</p>
      <Segmented value={mode} onChange={setMode} options={[{ value: 'read', label: 'Side by side' }, { value: 'quiz', label: 'Picture quiz' }]} />
      {mode === 'quiz' ? <LookalikeQuiz /> : <>
        <nav className="la-index" aria-label="Sets on this page">{groups.map((g) => <div key={g.t}><b>{g.t}</b>{g.sets.map((l) => <button key={l.id} className="linkbtn small" onClick={() => jump(l.id)}>{l.title}</button>)}</div>)}</nav>
        {groups.map((g) => <div key={g.t}><h2 className="home-h2">{g.t}</h2>{g.sets.map((l) => <LookalikeCard key={l.id} l={l} />)}</div>)}
      </>}
    </div>
  );
}
