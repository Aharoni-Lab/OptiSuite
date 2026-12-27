/** Parts every chapter page shares: goals and prerequisites, the "On this page" outline, the quiz and look-alike links. */
import { useEffect, useMemo, useState, type RefObject } from 'react';
import { chapterById, chNum, type Chapter } from './chapters';
import { QUIZ, type QuizItem } from './quiz';
import { useLearn } from './learnStore';
import { lookalikesFor } from './lookalikes/data';

export function ChapterGoals({ c }: { c: Chapter }) {
  const go = useLearn((s) => s.go);
  return (
    <div className="ch-goals">
      <div><b>After this chapter you can</b><ul>{c.goals.map((g) => <li key={g}>{g}</li>)}</ul></div>
      {c.needs.length > 0 && <div className="ch-needs"><b>Builds on</b>{c.needs.map((n) => <button key={n} className="linkbtn small" onClick={() => go({ kind: 'chapter', id: n })}>{chNum(n)}. {chapterById(n)?.title}</button>)}</div>}
    </div>
  );
}

const headingText = (s: Element) => { const h = s.querySelector('h3')?.cloneNode(true) as HTMLElement | undefined; h?.querySelectorAll('.kind, .tp-step').forEach((k) => k.remove()); return h?.textContent?.trim() ?? ''; };
export interface Sec { id: string; title: string }
/** Reads the sections from the rendered chapter, so the list always matches the depth level, and follows the scroll position. */
export function useSections(root: RefObject<HTMLElement | null>, scroller: () => HTMLElement | null) {
  const [items, setItems] = useState<Sec[]>([]), [cur, setCur] = useState('');
  useEffect(() => {
    const el = root.current, sc = scroller();
    if (!el || !sc) return;
    const secs = () => [...el.querySelectorAll<HTMLElement>('.lesson-block[id]')];
    const read = () => { const n = secs().map((s) => ({ id: s.id, title: headingText(s) })); setItems((o) => (JSON.stringify(o) === JSON.stringify(n) ? o : n)); };
    const spy = () => { const top = sc.getBoundingClientRect().top + 120; let id = ''; for (const s of secs()) if (s.getBoundingClientRect().top <= top) id = s.id; setCur(id); };
    read(); spy();
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(read);
    mo?.observe(el, { childList: true, subtree: true });
    sc.addEventListener('scroll', spy, { passive: true });
    return () => { mo?.disconnect(); sc.removeEventListener('scroll', spy); };
  }, [root, scroller]);
  return { items, cur };
}

/** Where the reader is in a chapter shown one section at a time. */
export function SectionBar({ items, cur, onGo }: { items: Sec[]; cur: string; onGo: (id: string) => void }) {
  const k = items.findIndex((i) => i.id === cur);
  if (items.length < 2 || k < 0) return null;
  return (
    <div className="ch-secbar" role="group" aria-label="Sections of this chapter">
      <span>Section {k + 1} of {items.length}</span>
      <div>{items.map((i, j) => <button key={i.id} title={i.title} aria-label={`Section ${j + 1}: ${i.title}`} aria-current={j === k ? 'step' : undefined} className={j === k ? 'on' : j < k ? 'done' : ''} onClick={() => onGo(i.id)} />)}</div>
    </div>
  );
}
export function SectionNav({ items, cur, onGo }: { items: Sec[]; cur: string; onGo: (id: string) => void }) {
  const k = items.findIndex((i) => i.id === cur);
  if (items.length < 2 || k < 0) return null;
  const p = items[k - 1], n = items[k + 1];
  return (
    <nav className="ch-secnav" aria-label="Previous and next section">
      {p ? <button className="btn" onClick={() => onGo(p.id)}>← <span>{p.title}</span></button> : <span />}
      {n && <button className="btn primary" onClick={() => onGo(n.id)}><span>Next: {n.title}</span> →</button>}
    </nav>
  );
}

export function Outline({ items, cur, onGo }: { items: Sec[]; cur: string; onGo: (id: string) => void }) {
  if (items.length < 2) return null;
  return (
    <nav className="ch-outline" aria-label="On this page">
      <details open={typeof window !== 'undefined' && window.innerWidth >= 1240}>
        <summary>On this page</summary>
        <ol>{items.map((i) => <li key={i.id} className={i.id === cur ? 'on' : ''}><button aria-current={i.id === cur ? 'location' : undefined} onClick={() => onGo(i.id)}>{i.title}</button></li>)}</ol>
      </details>
    </nav>
  );
}

/** Stable display order, so the right answer is not always first and does not move between visits. */
const order = (item: QuizItem) => { let h = 7; for (const ch of item.q) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const n = item.a.length, k = h % n, idx = item.a.map((_, i) => (i + k) % n); return h & 64 ? idx : idx.reverse(); };
function Question({ item, n }: { item: QuizItem; n: number }) {
  const [pick, setPick] = useState<number | null>(null);
  const idx = useMemo(() => order(item), [item]);
  return (
    <div className="qz">
      <div className="qz-q"><span className="tp-check-n">{n}</span>{item.q}</div>
      <div className="qz-a">{idx.map((k) => <button key={k} aria-pressed={pick === k} className={pick === null ? '' : k === pick ? (k === 0 ? 'right' : 'wrong') : pick === 0 ? '' : ''} onClick={() => setPick(k)}>{item.a[k]}</button>)}</div>
      {pick !== null && <p className="qz-why" role="status">{pick === 0 ? <><b>Right.</b> {item.why}</> : <><b>Not quite.</b> Try another answer.</>}</p>}
    </div>
  );
}

export function ChapterEnd({ id }: { id: string }) {
  const go = useLearn((s) => s.go);
  const quiz = QUIZ[id], sets = lookalikesFor(id);
  return (
    <>
      {quiz && <section className="lesson-block" id="check-yourself"><h3>Check yourself</h3>{quiz.map((q, i) => <Question key={q.q} item={q} n={i + 1} />)}</section>}
      {sets.length > 0 && <section className="ch-pairs"><b>Easily confused in this chapter</b><div>{sets.map((l) => <button key={l.id} className="chip on" onClick={() => go({ kind: 'lookalikes', id: l.id })}>{l.title}</button>)}</div></section>}
    </>
  );
}
