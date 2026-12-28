/**
 * Right-hand drawer: contextual panel help, glossary entries and glossary search.
 */
import { useEffect, useRef, useState } from 'react';
import { useLearn } from './learnStore';
import { useStore } from '../state/store';
import { useBundle } from '../state/useBundle';
import { Tex } from '../ui/controls';
import { helpById, type PanelHelp } from './panelHelp';
import { GLOSSARY, glossaryById, searchGlossary, GlossaryViz, type GlossaryEntry } from './glossary';
import { chapterById } from './chapters';
import { termSection } from './termSections';
import { useExplore, T } from './kit';
import { FIGURES } from './figures';

export const EXPERIMENT_TITLES = [
  'Seidel “third order” vs Zernike n = 4', 'Aperture size and Zernike coefficients', 'Defocus vs spherical aberration', 'Why coma is asymmetric',
  'Two focal planes of astigmatism', 'Distortion without blur', 'Stopping down', 'Higher NA vs real resolution', 'Two wavefronts, one PSF',
  'Same RMS, different image', 'Higher-order classical vs Zernike', 'Pupil shape and orthogonality',
];

export function useOpenChapter() {
  const go = useLearn((s) => s.go);
  const setModule = useStore((s) => s.setModule);
  const close = useLearn((s) => s.openDrawer);
  return (id: string, section?: string) => { go({ kind: 'chapter', id, section }); setModule('learn'); close(null); };
}
/** Opens the glossary page, whose top is the overview of the families of optics. */
export function useOpenOverview() {
  const go = useLearn((s) => s.go);
  const setModule = useStore((s) => s.setModule);
  const close = useLearn((s) => s.openDrawer);
  return () => { go({ kind: 'glossary' }); setModule('learn'); close(null); requestAnimationFrame(() => window.scrollTo({ top: 0 })); };
}
const OVERVIEW_TERMS = new Set(['ray-optics', 'wave-optics', 'fourier-optics', 'electromagnetic-optics', 'quantum-optics', 'maxwell-equations', 'paraxial', 'polarization', 'photon', 'linearity', 'superposition', 'interference', 'coherence', 'intensity', 'poynting-vector']);
export function useOpenExperiment() {
  const setPending = useLearn((s) => s.setPendingExperiment);
  const setModule = useStore((s) => s.setModule);
  const close = useLearn((s) => s.openDrawer);
  return (n: number) => { setPending(n - 1); setModule('experiments'); close(null); };
}

function ChapterLink({ id, section }: { id: string; section?: string }) {
  const open = useOpenChapter();
  const c = chapterById(id);
  if (!c) return null;
  return <button className="chip on" onClick={() => open(id, section)}>Ch. {c.num}: {c.title}</button>;
}

function OverviewLink() {
  const open = useOpenOverview();
  return <button className="chip on" onClick={open}>Overview: families of optics</button>;
}

export function TermView({ e, inDrawer = true }: { e: GlossaryEntry; inDrawer?: boolean }) {
  const explore = useExplore();
  const close = useLearn((s) => s.openDrawer);
  return (
    <div className="term-view" data-term={e.id}>
      <h3>{e.term}</h3>
      {e.aliases && <div className="small muted">also: {e.aliases.join(', ')}</div>}
      <p className="simple">{e.simple}</p>
      <div className="formal"><span className="lbl">Definition</span> {e.formal}</div>
      {e.eq?.map((q, i) => <div key={i} className="eq-box"><Tex block>{q}</Tex></div>)}
      {e.fig && [e.fig].flat().map((f) => FIGURES[f] ? <div key={f} className="term-fig">{FIGURES[f]()}</div> : null)}
      {e.viz && <div className="term-viz"><GlossaryViz kind={e.viz} /></div>}
      {e.misconceptions && e.misconceptions.length > 0 && (
        <div className="callout callout-misconception"><div className="callout-title">Common misconceptions</div><ul>{e.misconceptions.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
      )}
      <div className="related"><span className="lbl">Related</span> {e.related.map((r) => glossaryById(r) ? <T key={r} id={r}>{glossaryById(r)!.term}</T> : null)}</div>
      <div className="row tight">
        {e.chapter && <ChapterLink id={e.chapter} section={termSection(e.id, e.chapter)} />}
        {OVERVIEW_TERMS.has(e.id) && <OverviewLink />}
        {e.experiment && <button className="btn explore" onClick={() => { explore(e.experiment!.preset, e.experiment!.module, `glossary: ${e.term}`); if (inDrawer) close(null); }}>{e.experiment.label} ↗</button>}
      </div>
    </div>
  );
}

function PanelHelpView({ h }: { h: PanelHelp }) {
  const { cfg, data: b } = useBundle();
  const open = useLearn((s) => s.openDrawer);
  const openChapter = useOpenChapter();
  const openExp = useOpenExperiment();
  return (
    <div className="panel-help" data-help={h.id}>
      <h3>{h.title}</h3>
      {h.live && b && <div className="live"><span className="lbl">Right now</span> {h.live(cfg, b)}</div>}
      <section><h4>What this panel represents</h4><p>{h.what}</p></section>
      <section><h4>How to read it</h4><p>{h.read}</p></section>
      <section><h4>Model</h4><p>{h.model}</p></section>
      <section><h4>What changes it</h4><p>{h.params.join(' · ')}</p></section>
      {h.questions && (
        <section><h4>Questions</h4><ul className="qlist">{h.questions.map((q, i) => (
          <li key={i}><button className="linkbtn" onClick={() => (q.term ? open({ kind: 'term', id: q.term }) : openChapter(q.chapter!))}>{q.q}</button></li>
        ))}</ul></section>
      )}
      {h.misconceptions.length > 0 && <div className="callout callout-misconception"><div className="callout-title">Common misconceptions</div><ul>{h.misconceptions.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
      {h.limits.length > 0 && <div className="callout callout-caution"><div className="callout-title">Limitations</div><ul>{h.limits.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
      <section><h4>Fundamentals</h4><div className="row tight">{h.chapters.map((c) => <ChapterLink key={c} id={c} />)}</div></section>
      <section><h4>Terms</h4><div className="related">{h.terms.map((t) => <T key={t} id={t}>{glossaryById(t)?.term ?? t}</T>)}</div></section>
      {h.experiments.length > 0 && <section><h4>Experiments</h4><div className="row tight">{h.experiments.map((n) => <button key={n} className="chip on" onClick={() => openExp(n)}>{n}. {EXPERIMENT_TITLES[n - 1]}</button>)}</div></section>}
    </div>
  );
}

export function GlossarySearch({ onPick, autoFocus }: { onPick: (id: string) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);
  const list = searchGlossary(q);
  return (
    <div className="glossary-search">
      <input ref={ref} className="search" placeholder={`Search ${GLOSSARY.length} terms…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the glossary"
        onKeyDown={(e) => { if (e.key === 'Enter' && list[0]) onPick(list[0].id); }} />
      <ul className="glossary-list">
        {list.map((g) => <li key={g.id}><button onClick={() => onPick(g.id)}><b>{g.term}</b><span>{g.simple}</span></button></li>)}
        {list.length === 0 && <li className="muted small">No match.</li>}
      </ul>
    </div>
  );
}

function OverviewStart() {
  const open = useOpenOverview();
  return (
    <button className="overview-start" onClick={open}>
      <b>Start here: the families of optics →</b>
      <span>Ray, wave, Fourier, electromagnetic and quantum optics: how they nest, which one you need, and Maxwell's equations to play with.</span>
    </button>
  );
}

export function HelpDrawer() {
  const drawer = useLearn((s) => s.drawer);
  const open = useLearn((s) => s.openDrawer);
  const history = useLearn((s) => s.drawerHistory);
  const back = useLearn((s) => s.drawerBack);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && useLearn.getState().drawer) open(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!drawer) return null;
  let body = null;
  if (drawer.kind === 'panel') { const h = helpById(drawer.id); body = h ? <PanelHelpView h={h} /> : <p>No help for this panel yet.</p>; }
  else if (drawer.kind === 'term') { const e = glossaryById(drawer.id); body = e ? <TermView e={e} /> : <p>Unknown term “{drawer.id}”.</p>; }
  else body = <><OverviewStart /><GlossarySearch autoFocus onPick={(id) => open({ kind: 'term', id })} /></>;
  return (
    <aside className="help-drawer" role="dialog" aria-label="Help">
      <header>
        {history.length > 0 && <button className="icon" onClick={back} title="Back">←</button>}
        <b>{drawer.kind === 'panel' ? 'Panel help' : drawer.kind === 'term' ? 'Glossary' : 'Glossary'}</b>
        <span className="spacer" />
        {drawer.kind !== 'glossary' && <button className="icon" onClick={() => open({ kind: 'glossary' })}>Search glossary</button>}
        <button className="icon" onClick={() => open(null)} title="Close (Esc)" aria-label="Close help">✕</button>
      </header>
      <div className="help-body">{body}</div>
    </aside>
  );
}
