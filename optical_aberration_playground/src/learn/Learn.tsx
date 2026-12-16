/**
 * Fundamentals ("Learn optics"): an interactive textbook built on the computation engine.
 */
import { Suspense, useEffect, useRef } from 'react';
import { useLearn, LEVELS } from './learnStore';
import { CHAPTERS, chapterById } from './chapters';
import { ConfusionsPage, CONFUSIONS } from './Confusions';
import { GlossarySearch, TermView } from './HelpDrawer';
import { glossaryById } from './glossary';
import { OpticsOverview } from './OpticsOverview';
import { Segmented } from '../ui/controls';
import { useTour } from './Tour';
import { FieldPupilFigure } from './figures';
import { OrderCounter } from './OrderCounter';

export default function Learn() {
  const page = useLearn((s) => s.page);
  const go = useLearn((s) => s.go);
  const visited = useLearn((s) => s.visited);
  const main = useRef<HTMLDivElement>(null);
  useEffect(() => { main.current?.scrollTo({ top: 0 }); }, [page]);
  const navItem = (active: boolean, label: React.ReactNode, onClick: () => void, extra?: React.ReactNode, key?: string) => (
    <button key={key} className={`learn-nav-item ${active ? 'on' : ''}`} onClick={onClick}>{label}{extra}</button>
  );
  return (
    <div className="learn">
      <nav className="learn-nav" aria-label="Fundamentals">
        {navItem(page.kind === 'home', <span>Overview</span>, () => go({ kind: 'home' }))}
        {navItem(page.kind === 'order', <span><span className="star" aria-hidden>★</span> What does “order” mean?</span>, () => go({ kind: 'order' }))}
        <div className="learn-nav-head">Chapters</div>
        {CHAPTERS.map((c) => navItem(page.kind === 'chapter' && page.id === c.id,
          <><span className="num">{c.num}</span><span>{c.title}</span></>, () => go({ kind: 'chapter', id: c.id }),
          visited.includes(c.id) ? <span className="seen" title="visited">✓</span> : null, c.id))}
        <div className="learn-nav-head">Reference</div>
        {navItem(page.kind === 'confusions', <span>Common confusions <span className="muted">({CONFUSIONS.length})</span></span>, () => go({ kind: 'confusions' }))}
        {navItem(page.kind === 'glossary', <span>Glossary</span>, () => go({ kind: 'glossary' }))}
        <div className="learn-progress small muted">{visited.length} of {CHAPTERS.length} chapters visited · saved in this browser</div>
      </nav>
      <div className="learn-main" ref={main}>
        {page.kind === 'home' && <Home />}
        {page.kind === 'order' && <OrderPage />}
        {page.kind === 'chapter' && <ChapterPage id={page.id} />}
        {page.kind === 'confusions' && <><h1 className="learn-title">Common confusions</h1><ConfusionsPage focus={page.id} /></>}
        {page.kind === 'glossary' && <GlossaryPage id={page.id} />}
      </div>
    </div>
  );
}

function LevelSwitch() {
  const level = useLearn((s) => s.level);
  const setLevel = useLearn((s) => s.setLevel);
  return (
    <div className="level-switch" title="How much mathematical detail to show">
      <span className="small muted">Depth</span>
      <Segmented value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l.value, label: l.label, title: l.title }))} />
    </div>
  );
}

function ChapterPage({ id }: { id: string }) {
  const c = chapterById(id);
  const go = useLearn((s) => s.go);
  if (!c) return <p>Unknown chapter.</p>;
  const C = c.component;
  const next = CHAPTERS.find((x) => x.num === c.num + 1);
  const prev = CHAPTERS.find((x) => x.num === c.num - 1);
  return (
    <article className="chapter" data-chapter={c.id}>
      <header className="chapter-head">
        <div>
          <div className="chapter-num">Chapter {c.num}</div>
          <h1 className="learn-title">{c.title}</h1>
          <p className="lead">{c.summary}</p>
        </div>
        <LevelSwitch />
      </header>
      <Suspense fallback={<div className="placeholder big">Loading chapter…</div>}>
        <C />
      </Suspense>
      <footer className="chapter-foot">
        {prev ? <button className="btn" onClick={() => go({ kind: 'chapter', id: prev.id })}>← {prev.num}. {prev.title}</button> : <span />}
        {next ? <button className="btn primary" onClick={() => go({ kind: 'chapter', id: next.id })}>{next.num}. {next.title} →</button>
          : <button className="btn primary" onClick={() => go({ kind: 'confusions' })}>Test yourself: common confusions →</button>}
      </footer>
    </article>
  );
}

function Home() {
  const go = useLearn((s) => s.go);
  const visited = useLearn((s) => s.visited);
  const startTour = useTour((s) => s.start);
  return (
    <div className="learn-home">
      <h1 className="learn-title">Fundamentals of optical aberrations</h1>
      <p className="lead">An interactive path from rays and wavefronts to Seidel and Zernike aberrations, the PSF, the MTF and the choice of aperture. Every figure is computed by the same validated engine as the scientific workspace; each lesson opens its configuration there with one click. Choose a depth (Intuition, Mathematics, Advanced) in each chapter.</p>
      <div className="row tight">
        <button className="btn primary" onClick={() => go({ kind: 'chapter', id: CHAPTERS[0].id })}>Start with Chapter 1</button>
        <button className="btn" onClick={() => startTour()}>Take the guided tour of the workspace</button>
        <button className="btn" onClick={() => go({ kind: 'confusions' })}>Common confusions</button>
      </div>
      <section className="featured" aria-labelledby="featured-title">
        <h2 id="featured-title">Start here: one word, three meanings</h2>
        <p className="small">“Third-order”, “fourth-degree” and “Zernike order 4” are three different counts of the same equation. Count the powers yourself:</p>
        <OrderCounter compact />
        <button className="linkbtn small" onClick={() => go({ kind: 'chapter', id: 'orders' })}>The full story is in Chapter 3 →</button>
      </section>
      <h2 className="home-h2">Chapters</h2>
      <ol className="chapter-cards">
        {CHAPTERS.map((c) => (
          <li key={c.id}>
            <button className={`chapter-card ${visited.includes(c.id) ? 'seen' : ''}`} onClick={() => go({ kind: 'chapter', id: c.id })}>
              <span className="num">{c.num}</span>
              <span className="t">{c.title}</span>
              <span className="s">{c.summary}</span>
              {visited.includes(c.id) && <span className="seen">✓ visited</span>}
            </button>
          </li>
        ))}
      </ol>
      <p className="note">Legend used throughout: <span className="kind kind-exact">exact relation</span> <span className="kind kind-approx">physical approximation</span> <span className="kind kind-numerical">numerical result</span> <span className="kind kind-illustrative">illustrative / schematic</span>. Underlined terms open the glossary.</p>
    </div>
  );
}

function OrderPage() {
  const go = useLearn((s) => s.go);
  return (
    <article className="chapter">
      <h1 className="learn-title">What does “order” mean?</h1>
      <p className="lead">The five Seidel aberrations are called <i>third-order</i>, written as <i>fourth-degree</i> wavefront terms, and contain Zernike polynomials of <i>orders 1 to 4</i>. These are not contradictions: each is a different count of the powers in the same five terms. Pick what to count.</p>
      <FieldPupilFigure />
      <OrderCounter />
      <div className="row tight">
        <button className="btn primary" onClick={() => go({ kind: 'chapter', id: 'orders' })}>Chapter 3: the full explanation →</button>
        <button className="btn" onClick={() => go({ kind: 'confusions', id: 'third-n3' })}>Related confusion: is third order Zernike n = 3?</button>
      </div>
    </article>
  );
}

function GlossaryPage({ id }: { id?: string }) {
  const go = useLearn((s) => s.go);
  const e = id ? glossaryById(id) : undefined;
  return (
    <div className="glossary-page">
      <h1 className="learn-title">Glossary</h1>
      <details className="overview-details" open={!e} key={e ? 'term' : 'none'}>
        <summary>Overview: the families of optics and Maxwell's equations</summary>
        <OpticsOverview />
      </details>
      <h2 className="glossary-h">All terms</h2>
      <div className="glossary-layout">
        <GlossarySearch onPick={(x) => go({ kind: 'glossary', id: x })} />
        <div>{e ? <TermView e={e} inDrawer={false} /> : <p className="muted">Pick a term. The glossary is also available from every page with the “Glossary” button in the top bar.</p>}</div>
      </div>
    </div>
  );
}
