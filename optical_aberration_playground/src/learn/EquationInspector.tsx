/**
 * Interactive equation inspector: an equation split into selectable parts (variables, exponents,
 * coefficients, operators) that may be grouped into terms. Hovering previews a part, clicking (or
 * Enter/Space) pins it. The caller supplies the explanation of each part and, optionally, a linked
 * visualization that reacts to the active part.
 */
import { useState, type ReactNode } from 'react';
import { Tex } from '../ui/controls';

export interface EqPart {
  id: string;
  tex: string;
  /** id of the term this part belongs to (terms are selectable as a whole) */
  term?: string;
  /** operators and punctuation that cannot be selected */
  fixed?: boolean;
}
export interface EqTerm { id: string; label: string }
export interface EqInfo { title: string; body: ReactNode; kind?: 'variable' | 'exponent' | 'coefficient' | 'function' | 'term' | 'equation' }

export interface EquationInspectorProps {
  parts: EqPart[];
  terms?: EqTerm[];
  info: Record<string, EqInfo>;
  /** controlled selection (optional) */
  active?: string | null;
  onActiveChange?: (id: string | null) => void;
  /** visual linked to the active part id */
  visual?: (active: string | null) => ReactNode;
  prompt?: ReactNode;
  className?: string;
}

export function EquationInspector(p: EquationInspectorProps) {
  const [pinnedLocal, setPinnedLocal] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const pinned = p.active !== undefined ? p.active : pinnedLocal;
  const pin = (id: string | null) => { if (p.onActiveChange) p.onActiveChange(id); if (p.active === undefined) setPinnedLocal(id); };
  const shown = hover ?? pinned;
  const termOf = (id: string | null) => (id ? p.parts.find((x) => x.id === id)?.term ?? (p.terms?.some((t) => t.id === id) ? id : undefined) : undefined);
  const activeTerm = termOf(shown);

  // group consecutive parts by term
  const groups: { term?: string; parts: EqPart[] }[] = [];
  for (const part of p.parts) {
    const last = groups[groups.length - 1];
    if (last && part.term && last.term === part.term) last.parts.push(part);
    else groups.push({ term: part.term, parts: [part] });
  }
  const partEl = (part: EqPart) => {
    if (part.fixed) return <span key={part.id} className="eq-fixed"><Tex>{part.tex}</Tex></span>;
    const isShown = shown === part.id, isPinned = pinned === part.id;
    return (
      <span key={part.id} role="button" tabIndex={0} aria-pressed={isPinned} aria-label={p.info[part.id]?.title ?? part.id} data-part={part.id}
        className={`eq-part ${isShown ? 'on' : ''} ${isPinned ? 'pinned' : ''}`}
        onMouseEnter={() => setHover(part.id)} onMouseLeave={() => setHover(null)}
        onFocus={() => setHover(part.id)} onBlur={() => setHover(null)}
        onClick={(e) => { e.stopPropagation(); pin(isPinned ? null : part.id); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pin(isPinned ? null : part.id); } }}>
        <Tex>{part.tex}</Tex>
      </span>
    );
  };
  const info = shown ? p.info[shown] : null;
  return (
    <div className={`eq-inspector ${p.className ?? ''}`}>
      {p.prompt && <div className="eq-prompt">{p.prompt}</div>}
      <div className="eq-line">
        {groups.map((g, i) => {
          if (!g.term) return g.parts.map(partEl);
          const t = p.terms?.find((x) => x.id === g.term);
          const on = activeTerm === g.term;
          return (
            <span key={`g${i}`} className={`eq-term ${on ? 'on' : ''} ${pinned === g.term ? 'pinned' : ''}`} data-term={g.term}>
              <span className="eq-term-parts">{g.parts.map(partEl)}</span>
              {t && (
                <span role="button" tabIndex={0} className="eq-term-label" aria-pressed={pinned === g.term} data-part={g.term}
                  onMouseEnter={() => setHover(g.term!)} onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(g.term!)} onBlur={() => setHover(null)}
                  onClick={() => pin(pinned === g.term ? null : g.term!)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pin(pinned === g.term ? null : g.term!); } }}>
                  {t.label}
                </span>
              )}
            </span>
          );
        })}
      </div>
      <div className="eq-detail" aria-live="polite">
        {info ? (
          <>
            <div className="eq-detail-title">{info.kind && <span className="eq-kind">{info.kind}</span>}{info.title}{pinned === shown && <span className="eq-pin" title="Pinned: click again to release">pinned</span>}</div>
            <div className="eq-detail-body">{info.body}</div>
          </>
        ) : <div className="muted small">Hover over any symbol, exponent or term (or select it with Tab and Enter) to see what it means. Click to pin.</div>}
      </div>
      {p.visual && <div className="eq-visual">{p.visual(shown)}</div>}
    </div>
  );
}
