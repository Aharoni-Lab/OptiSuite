/**
 * Collapsible right-hand learning companion for the workspace. It pairs every finished computation
 * with the configuration it was computed for (Bundle.cfgKey) and explains the difference from the
 * previous one with explainChange(); explainState() describes the current numbers.
 */
import { useEffect, useRef, useState } from 'react';
import type { Bundle } from '../engine/compute';
import type { OpticalConfig } from '../engine/config';
import { useLearn } from './learnStore';
import { explainChange, explainState, type Explanation, type Link, type Snap } from './companionLogic';
import { useOpenChapter, useOpenExperiment } from './HelpDrawer';

function LinkChips({ links }: { links: Link[] }) {
  const openChapter = useOpenChapter();
  const openExperiment = useOpenExperiment();
  const openDrawer = useLearn((s) => s.openDrawer);
  if (!links.length) return null;
  return (
    <div className="comp-links">
      {links.map((l) => (
        <button key={l.label} className="chip on" onClick={() => {
          if (l.chapter) openChapter(l.chapter);
          else if (l.experiment) openExperiment(l.experiment);
          else if (l.term) openDrawer({ kind: 'term', id: l.term });
        }}>{l.chapter ? '📖 ' : l.experiment ? '⚗ ' : ''}{l.label}</button>
      ))}
    </div>
  );
}

function ChangeView({ e, open }: { e: Explanation; open: boolean }) {
  const [showSame, setShowSame] = useState(false);
  return (
    <details className="comp-change" open={open}>
      <summary>{e.title}</summary>
      {e.inputs.length > 0 && (
        <table className="comp-table"><tbody>
          {e.inputs.map((r, i) => <tr key={i}><td>{r.label}</td><td>{r.from ? <>{r.from} → </> : null}<b>{r.to}</b></td></tr>)}
        </tbody></table>
      )}
      {e.why.map((w, i) => <p key={i}>{w}</p>)}
      {e.changed.length > 0 && (
        <>
          <div className="comp-sub">Results that changed</div>
          <table className="comp-table"><tbody>
            {e.changed.map((r, i) => <tr key={i}><td>{r.label}</td><td>{r.from} → <b>{r.to}</b> <span className="muted">{r.factor}</span></td></tr>)}
          </tbody></table>
        </>
      )}
      {e.unchanged.length > 0 && (
        <button className="linkbtn small" onClick={() => setShowSame(!showSame)}>{showSame ? '▾' : '▸'} {e.unchanged.length} results stayed the same (within 0.5 %)</button>
      )}
      {showSame && <p className="small muted">{e.unchanged.join(' · ')}</p>}
      <LinkChips links={e.links} />
    </details>
  );
}

export function Companion({ cfg, b, busy }: { cfg: OpticalConfig; b: Bundle | null; busy: boolean }) {
  const open = useLearn((s) => s.companionOpen);
  const setOpen = useLearn((s) => s.setCompanionOpen);
  const prev = useRef<Snap | null>(null);
  const [cur, setCur] = useState<Snap | null>(null);
  const [history, setHistory] = useState<Explanation[]>([]);
  useEffect(() => {
    if (!b || busy || b.cfgKey !== JSON.stringify(cfg)) return; // only pair results with the inputs they belong to
    const snap: Snap = { cfg: JSON.parse(b.cfgKey), m: b.metrics, z: b.zfit.coeffs, epd: b.sys.epDiameter };
    const p = prev.current;
    if (p && JSON.stringify(p.cfg) === b.cfgKey) return;
    if (p) {
      const e = explainChange(p, snap);
      if (e) setHistory((h) => [e, ...h].slice(0, 5));
    }
    prev.current = snap;
    setCur(snap);
  }, [b, busy, cfg]);

  if (!open) {
    return (
      <aside className="companion collapsed" aria-label="Learning companion (collapsed)">
        <button className="comp-tab" onClick={() => setOpen(true)} title="Open the learning companion: explains the current numbers and your last change">
          <span aria-hidden>◂</span><span className="comp-tab-label">Learning companion</span>
        </button>
      </aside>
    );
  }
  const st = cur ? explainState(cur) : null;
  return (
    <aside className="companion" aria-label="Learning companion" data-tour="companion">
      <header className="comp-head">
        <b>Learning companion</b>
        <button className="icon" onClick={() => setOpen(false)} title="Collapse" aria-label="Collapse the learning companion">▸</button>
      </header>
      <p className="small muted comp-intro">Explains configuration {cfg.name} from the values just computed. Change anything on the left to see what changed and why.</p>
      {busy && <div className="small muted">computing…</div>}
      <section aria-live="polite">
        <div className="comp-sub">Last change</div>
        {history.length === 0
          ? <p className="small muted">No change yet. Try the f-number, the field position or a coefficient.</p>
          : history.map((e, i) => <ChangeView key={history.length - i} e={e} open={i === 0} />)}
      </section>
      {st && (
        <section>
          <div className="comp-sub">Right now</div>
          <p className={`comp-verdict`}>{st.verdict}</p>
          <dl className="comp-state">
            {st.lines.map((l) => <div key={l.label}><dt>{l.label}</dt><dd>{l.text}</dd></div>)}
          </dl>
          <LinkChips links={st.links} />
        </section>
      )}
      <p className="note">Deterministic explanations generated from the engine’s results; scalar diffraction model, see Assumptions.</p>
    </aside>
  );
}
