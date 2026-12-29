/**
 * Fundamentals ("Learn optics"): an interactive textbook built on the computation engine.
 */
import { Fragment, Suspense, useEffect, useRef, useState } from 'react';
import { useLearn, LEVELS } from './learnStore';
import { CHAPTERS, PARTS, PART_QUESTIONS, chapterById, chNum } from './chapters';
import { ConfusionsPage, CONFUSIONS } from './Confusions';
import { GlossarySearch, TermView } from './HelpDrawer';
import { GLOSSARY, glossaryById } from './glossary';
import { OpticsOverview } from './OpticsOverview';
import { Segmented } from '../ui/controls';
import { ChapterEnd, ChapterGoals, Outline, SectionBar, SectionNav, useSections } from './ChapterAids';
import { LOOKALIKES } from './lookalikes/data';
import { LookalikesPage } from './lookalikes/LookalikesPage';
import { SearchButton } from './SiteSearch';
import { useTour } from './Tour';
import { FieldPupilFigure } from './figures';
import { OrderCounter } from './OrderCounter';
import { AberrationIntro } from './aberrationIntro';
import { T } from './kit';
import { GAMES, GamesPage } from './games/GamesPage';

export default function Learn() {
  const page = useLearn((s) => s.page);
  const go = useLearn((s) => s.go);
  const visited = useLearn((s) => s.visited);
  const main = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!(page.kind === 'chapter' && page.section)) main.current?.scrollTo?.({ top: 0 }); }, [page]);
  // on a narrow screen the chapter list folds away behind one button, and closes after a choice
  const [listOpen, setListOpen] = useState(false);
  useEffect(() => { setListOpen(false); }, [page]);
  const here = page.kind === 'chapter' ? `${chNum(page.id)}. ${chapterById(page.id)?.title ?? ''}` : { home: 'Overview', order: 'What does “order” mean?', lookalikes: 'Easily confused', confusions: 'Common questions', games: 'Optics games', glossary: 'Glossary' }[page.kind];
  const navItem = (active: boolean, label: React.ReactNode, onClick: () => void, extra?: React.ReactNode, key?: string) => (
    <button key={key} className={`learn-nav-item ${active ? 'on' : ''}`} onClick={onClick}>{label}{extra}</button>
  );
  return (
    <div className="learn">
      <button className="learn-nav-toggle" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}><span>{here}</span><span className="muted">All chapters {listOpen ? '▴' : '▾'}</span></button>
      <nav className={`learn-nav ${listOpen ? 'open' : ''}`} aria-label="Fundamentals">
        <SearchButton wide />
        {navItem(page.kind === 'home', <span>Overview</span>, () => go({ kind: 'home' }))}
        {navItem(page.kind === 'order', <span><span className="star" aria-hidden>★</span> What does “order” mean?</span>, () => go({ kind: 'order' }))}
        <div className="learn-nav-head">Chapters</div>
        {PARTS.map((pt) => (
          <Fragment key={pt.name}>
            <div className="learn-nav-part">{pt.name}</div>
            {pt.chapters.map((c) => navItem(page.kind === 'chapter' && page.id === c.id,
              <><span className="num">{c.num}</span><span>{c.title}</span></>, () => go({ kind: 'chapter', id: c.id }),
              visited.includes(c.id) ? <span className="seen" title="visited">✓</span> : null, c.id))}
          </Fragment>
        ))}
        <div className="learn-nav-head">Tell them apart</div>
        {navItem(page.kind === 'lookalikes', <span>Easily confused <span className="muted">({LOOKALIKES.length})</span></span>, () => go({ kind: 'lookalikes' }))}
        {navItem(page.kind === 'confusions', <span>Common questions <span className="muted">({CONFUSIONS.length})</span></span>, () => go({ kind: 'confusions' }))}
        <div className="learn-nav-head">Practice</div>
        {navItem(page.kind === 'games', <span>Optics games <span className="muted">({GAMES.length})</span></span>, () => go({ kind: 'games' }))}
        <div className="learn-nav-head">Reference</div>
        {navItem(page.kind === 'glossary', <span>Glossary</span>, () => go({ kind: 'glossary' }))}
        <div className="learn-progress small muted">{visited.length} of {CHAPTERS.length} chapters visited · saved in this browser</div>
      </nav>
      <div className="learn-main" ref={main}>
        {page.kind === 'home' && <Home />}
        {page.kind === 'order' && <OrderPage />}
        {page.kind === 'chapter' && <ChapterPage key={page.id} id={page.id} section={page.section} />}
        {page.kind === 'lookalikes' && <LookalikesPage focus={page.id} />}
        {page.kind === 'confusions' && <><h1 className="learn-title">Common questions, answered</h1><ConfusionsPage focus={page.id} /></>}
        {page.kind === 'glossary' && <GlossaryPage id={page.id} />}
        {page.kind === 'games' && <GamesPage key={page.id ?? 'hub'} id={page.id} />}
      </div>
    </div>
  );
}

function LevelSwitch() {
  const level = useLearn((s) => s.level);
  const setLevel = useLearn((s) => s.setLevel);
  const box = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState({ shown: 0, hidden: 0, math: 0, advanced: 0 });
  const changed = useRef(false);
  // count the depth-gated blocks in this chapter after each change, and flash the ones just revealed
  useEffect(() => {
    const t = setTimeout(() => {
      const root = box.current?.closest('.chapter');
      if (!root) return;
      const shown = [...root.querySelectorAll<HTMLElement>('.at-level')];
      const hidden = root.querySelectorAll('.at-level-stub').length;
      const all = [...root.querySelectorAll<HTMLElement>('[data-level]')];
      setCount({ shown: shown.length, hidden, math: all.filter((e) => e.dataset.level === 'math').length, advanced: all.filter((e) => e.dataset.level === 'advanced').length });
      if (changed.current) shown.forEach((e) => { e.classList.remove('at-flash'); void e.offsetWidth; e.classList.add('at-flash'); });
    }, 80);
    return () => clearTimeout(t);
  }, [level]);
  const jump = () => {
    const root = box.current?.closest('.chapter');
    const main = box.current?.closest('.learn-main');
    if (!root || !main) return;
    const top = main.getBoundingClientRect().top + 60;
    const blocks = [...root.querySelectorAll<HTMLElement>('.at-level')].filter((e) => e.offsetParent !== null);
    const next = blocks.find((e) => e.getBoundingClientRect().top > top + 4) ?? blocks[0];
    next?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    next?.classList.remove('at-flash'); void next?.offsetWidth; next?.classList.add('at-flash');
  };
  const choose = (l: typeof level) => { changed.current = true; setLevel(l); };
  return (
    <div className="level-switch" ref={box} title="How much mathematical detail to show">
      <span className="small muted">Depth</span>
      <Segmented value={level} onChange={choose} options={LEVELS.map((l) => ({ value: l.value, label: l.label, title: l.title }))} />
      {count.math + count.advanced > 0 && (
        <div className="level-count small">
          {level === 'intuition'
            ? <>{count.hidden} deeper {count.hidden === 1 ? 'block' : 'blocks'} hidden in this chapter</>
            : <>{count.shown} {count.shown === 1 ? 'block' : 'blocks'} shown{count.hidden ? `, ${count.hidden} more at Advanced` : ''} <button className="link-btn" onClick={jump}>next ↓</button></>}
        </div>
      )}
    </div>
  );
}

const mainPane = () => document.querySelector<HTMLElement>('.learn-main');

/** Scrolls to a section once the lazily loaded chapter has rendered; repeats briefly while figures above it settle. */
function useDeepLink(section?: string) {
  const page = useLearn((s) => s.page);
  useEffect(() => {
    if (!section) return;
    let n = 0, stop = false;
    const cancel = () => { stop = true; };
    const t = setInterval(() => { if (stop || n++ > 12) { clearInterval(t); return; } document.getElementById(section)?.scrollIntoView({ block: 'start' }); }, 120);
    window.addEventListener('wheel', cancel, { once: true, passive: true }); window.addEventListener('touchstart', cancel, { once: true, passive: true }); window.addEventListener('keydown', cancel, { once: true });
    return () => { clearInterval(t); window.removeEventListener('wheel', cancel); window.removeEventListener('touchstart', cancel); window.removeEventListener('keydown', cancel); };
  }, [section, page]);
}

function ChapterPage({ id, section }: { id: string; section?: string }) {
  const c = chapterById(id);
  const go = useLearn((s) => s.go);
  const reading = useLearn((s) => s.reading), setReading = useLearn((s) => s.setReading);
  const page = useLearn((s) => s.page);
  const root = useRef<HTMLElement>(null);
  const { items, cur: scrolled } = useSections(root, mainPane);
  const steps = reading === 'steps';
  // one section at a time: the section shown, set by the buttons, the outline or a link into the chapter
  const [chosen, setChosen] = useState(section ?? '');
  useEffect(() => { if (section) setChosen(section); }, [section, page]);
  const cur = steps ? (items.some((i) => i.id === chosen) ? chosen : items[0]?.id ?? '') : scrolled;
  const first = items.length === 0 || cur === items[0].id, last = items.length === 0 || cur === items[items.length - 1].id;
  useDeepLink(steps ? undefined : section);
  const onGo = (sid: string) => {
    if (!steps) { document.getElementById(sid)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    setChosen(sid);
    requestAnimationFrame(() => { const m = mainPane(), bar = root.current?.querySelector('.ch-secbar'); if (m && bar) m.scrollTo?.({ top: Math.max(0, m.scrollTop + bar.getBoundingClientRect().top - m.getBoundingClientRect().top - 8) }); });
  };
  // links inside a chapter ("#star-test") work in both reading modes
  const inner = (e: React.MouseEvent) => { const h = (e.target as HTMLElement).closest?.('a[href^="#"]')?.getAttribute('href')?.slice(1); if (h && items.some((i) => i.id === h)) { e.preventDefault(); onGo(h); } };
  const switchReading = (r: 'steps' | 'page') => { const k = cur; setReading(r); setChosen(k); if (r === 'page') setTimeout(() => document.getElementById(k)?.scrollIntoView({ block: 'start' }), 60); };
  if (!c) return <p>Unknown chapter.</p>;
  const C = c.component;
  const next = CHAPTERS.find((x) => x.num === c.num + 1);
  const prev = CHAPTERS.find((x) => x.num === c.num - 1);
  return (
    <div className="chapter-layout">
    <article className={`chapter ${steps ? 'ch-steps' : ''} ${first ? 'is-first' : ''} ${last ? 'is-last' : ''}`} data-chapter={c.id} ref={root} onClick={inner}>
      {steps && cur && <style>{`.chapter.ch-steps .lesson-block:not(#${cur}), .chapter.ch-steps .tp-part:not(:has(+ #${cur})) { display: none; }`}</style>}
      <header className="chapter-head">
        <div>
          <div className="chapter-num">Chapter {c.num} · {c.part}</div>
          <h1 className="learn-title">{c.title}</h1>
          <p className="lead">{c.summary}</p>
        </div>
        <div className="ch-view">
          <LevelSwitch />
          <div className="ch-reading"><span className="small muted">Show</span><Segmented small value={reading} onChange={switchReading} options={[{ value: 'steps', label: 'One section at a time' }, { value: 'page', label: 'Whole page' }]} /></div>
        </div>
      </header>
      {(!steps || first) && <ChapterGoals c={c} />}
      {steps && <SectionBar items={items} cur={cur} onGo={onGo} />}
      <Suspense fallback={<div className="placeholder big">Loading chapter…</div>}>
        <C />
        <ChapterEnd id={c.id} />
      </Suspense>
      {steps && <SectionNav items={items} cur={cur} onGo={onGo} />}
      <footer className="chapter-foot">
        {prev ? <button className="btn" onClick={() => go({ kind: 'chapter', id: prev.id })}>← {prev.num}. {prev.title}</button> : <span />}
        {next ? <button className="btn primary" onClick={() => go({ kind: 'chapter', id: next.id })}>{next.num}. {next.title} →</button>
          : <button className="btn primary" onClick={() => go({ kind: 'lookalikes' })}>Test yourself: easily confused topics →</button>}
      </footer>
    </article>
    <Outline items={items} cur={cur} onGo={onGo} />
    </div>
  );
}

function Home() {
  const go = useLearn((s) => s.go);
  const visited = useLearn((s) => s.visited);
  const startTour = useTour((s) => s.start);
  const next = CHAPTERS.find((c) => !visited.includes(c.id)) ?? CHAPTERS[0], started = visited.some((v) => chapterById(v));
  return (
    <div className="learn-home">
      <h1 className="learn-title">Learn optics, from a ray of light to a telescope</h1>
      <p className="lead">{CHAPTERS.length} interactive chapters in {PARTS.length} parts. Every figure is computed by the same tested engine as the workspace, and most of them react to you. Each chapter has three depths: Intuition, Mathematics and Advanced.</p>
      <div className="row tight">
        <button className="btn primary" onClick={() => go({ kind: 'chapter', id: next.id })}>{started ? `Continue: ${next.num}. ${next.title}` : 'Start with Chapter 1'}</button>
        <button className="btn" onClick={() => startTour()}>Take the guided tour of the workspace</button>
      </div>
      <h2 className="home-h2">The course</h2>
      {PARTS.map((pt, i) => (
      <section key={pt.name} className="home-part-sec">
      <h3 className="home-part">Part {i + 1} · {pt.name}</h3>
      <p className="home-part-q">{PART_QUESTIONS[pt.name]}</p>
      <ol className="chapter-cards" start={pt.chapters[0].num}>
        {pt.chapters.map((c) => (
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
      </section>
      ))}
      <h2 className="home-h2">Other ways in</h2>
      <div className="home-ways">
        <button className="chapter-card" onClick={() => go({ kind: 'lookalikes' })}><span className="t">Easily confused</span><span className="s">{LOOKALIKES.length} sets of look-alike topics side by side, with a picture quiz.</span></button>
        <button className="chapter-card" onClick={() => go({ kind: 'confusions' })}><span className="t">Common questions</span><span className="s">{CONFUSIONS.length} questions, each answered with a live demonstration.</span></button>
        <button className="chapter-card" onClick={() => go({ kind: 'games' })}><span className="t">Optics games</span><span className="s">{GAMES.length} short games that train your intuition.</span></button>
        <button className="chapter-card" onClick={() => go({ kind: 'glossary' })}><span className="t">Glossary</span><span className="s">{GLOSSARY.length} terms with drawings and formulas.</span></button>
      </div>
      <section className="ab-section" aria-labelledby="ab-title">
        <h2 id="ab-title">A first look: what is an aberration?</h2>
        <p>A perfect lens turns the light from one object point into a spherical wave that collapses onto a single image point: every ray arrives at the same place. An <T id="aberration">aberration</T> is any departure from that. The real wavefront is not quite a sphere, so the rays miss the point and the image blurs. Aberrations come from the lens itself, not from defects in manufacturing: spherical surfaces and the bending of light by refraction simply do not bring every ray to one point, and the error grows with the aperture and the field.</p>
        <p>Optical designers describe the error with one function, the <b><T id="wavefront-error">wavefront error</T></b> W: the distance, usually in waves, between the real wavefront and the ideal sphere at each point of the pupil. The rays travel perpendicular to the wavefront, so where W is steep, the rays go astray; the ray error is the slope of W.</p>
        <h3>From aberrations to orders</h3>
        <p>W depends smoothly on where a ray crosses the pupil (ρ) and where the object point sits in the field (H), so it can be written as a sum of powers of ρ and H. Sorting the terms by their total power, the <i>degree</i>, gives a ladder. Each rung is usually smaller in a real lens, and harder to correct. Pick a term:</p>
        <AberrationIntro />
        <p>Because the ray error is the slope of W, it has one power less: the degree-4 Seidel terms make ray errors that grow as the cube of the aperture, which is why they are called <i>third-order</i> aberrations. That is the first of three different counts of “order”.</p>
      </section>
      <section className="featured" aria-labelledby="featured-title">
        <h2 id="featured-title">One word, three meanings</h2>
        <p className="small">“Third-order”, “fourth-degree” and “Zernike order 4” are three different counts of the same equation. Count the powers yourself:</p>
        <OrderCounter compact />
        <button className="linkbtn small" onClick={() => go({ kind: 'chapter', id: 'orders' })}>The full story is in Chapter {chNum('orders')} →</button>
      </section>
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
        <button className="btn primary" onClick={() => go({ kind: 'chapter', id: 'orders' })}>Chapter {chNum('orders')}: the full explanation →</button>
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
