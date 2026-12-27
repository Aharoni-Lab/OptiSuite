/** The dialog of the site-wide search; loaded the first time it opens. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { useLearn } from './learnStore';
import { search, type Hit } from './search';

const TRY = ['etendue', 'coma', 'depth of field', 'coherence', 'pixel size', 'polarizer'];
export default function SearchDialog({ close }: { close: () => void }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null);
  const go = useLearn((s) => s.go), drawer = useLearn((s) => s.openDrawer), setModule = useStore((s) => s.setModule);
  const hits = useMemo(() => search(q), [q]);
  useEffect(() => { const back = document.activeElement as HTMLElement | null; input.current?.focus(); return () => back?.focus?.(); }, []);
  useEffect(() => { list.current?.children[i]?.scrollIntoView?.({ block: 'nearest' }); }, [i]);
  const pick = (h?: Hit) => { if (!h) return; if (h.module) setModule(h.module); else if (h.page) { go(h.page); setModule('learn'); } drawer(null); close(); };
  return (
    <div className="search-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="search-box" role="dialog" aria-modal="true" aria-label="Search everything">
        <input ref={input} value={q} placeholder="Search chapters, terms, comparisons, labs…" aria-label="Search" role="combobox" aria-expanded={hits.length > 0} aria-controls="search-hits" aria-activedescendant={hits.length ? `hit-${i}` : undefined}
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.stopPropagation(); close(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(hits.length - 1, i + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)); }
            else if (e.key === 'Enter') pick(hits[i]);
            else if (e.key === 'Tab') e.preventDefault();
          }} />
        {q.trim() === '' ? <div className="search-try"><span className="muted small">Try</span>{TRY.map((t) => <button key={t} className="chip" onClick={() => { setQ(t); input.current?.focus(); }}>{t}</button>)}</div>
          : hits.length === 0 ? <p className="muted search-none">Nothing found for “{q}”. Try a single word.</p>
          : <ul id="search-hits" role="listbox" ref={list}>{hits.map((h, k) => (
            <li key={`${h.kind}${h.title}${h.sub}`} id={`hit-${k}`} role="option" aria-selected={k === i} className={k === i ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => pick(h)}><span className="hit-k">{h.kind}</span><span className="hit-t">{h.title}</span><span className="hit-s">{h.sub}</span></li>
          ))}</ul>}
      </div>
    </div>
  );
}
