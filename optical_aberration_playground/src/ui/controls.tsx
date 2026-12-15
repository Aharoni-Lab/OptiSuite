import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import katex from 'katex';
import { fmt } from '../viz/format';
import { exportPlot } from '../viz/exporters';

export function Tex({ children, block = false, className }: { children: string; block?: boolean; className?: string }) {
  const html = useMemo(() => {
    try { return katex.renderToString(children, { displayMode: block, throwOnError: false, trust: true, strict: false }); }
    catch { return children; }
  }, [children, block]);
  return <span className={`tex ${block ? 'tex-block' : ''} ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Info({ children }: { children: ReactNode }) {
  return (
    <span className="info" tabIndex={0}>
      i<span className="info-pop">{children}</span>
    </span>
  );
}

export interface SliderProps {
  label: ReactNode; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; unit?: string; info?: ReactNode; color?: string;
  log?: boolean; disabled?: boolean; digits?: number; title?: string;
}

/** Compact labelled slider with an editable number field. */
export function Slider(p: SliderProps) {
  const step = p.step ?? (p.max - p.min) / 200;
  const [text, setText] = useState<string | null>(null);
  const toPos = (v: number) => (p.log ? Math.log10(v) : v);
  const fromPos = (v: number) => (p.log ? Math.pow(10, v) : v);
  return (
    <div className={`ctl slider ${p.disabled ? 'disabled' : ''}`} title={p.title}>
      <label style={p.color ? { borderLeft: `3px solid ${p.color}`, paddingLeft: 5 } : undefined}>
        {p.label}{p.info && <Info>{p.info}</Info>}
      </label>
      <input
        type="range" min={toPos(p.min)} max={toPos(p.max)} step={p.log ? (toPos(p.max) - toPos(p.min)) / 300 : step}
        value={toPos(Math.min(p.max, Math.max(p.min, p.value)))} disabled={p.disabled}
        onChange={(e) => p.onChange(roundTo(fromPos(Number(e.target.value)), p.log ? undefined : step))}
        onDoubleClick={() => p.onChange(Math.min(p.max, Math.max(p.min, 0)))}
      />
      <input
        className="num" value={text ?? (p.digits !== undefined ? p.value.toFixed(p.digits) : fmt(p.value, 4))} disabled={p.disabled}
        onFocus={(e) => { setText(e.target.value); e.target.select(); }}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { if (text !== null) { const v = Number(text); if (isFinite(v)) p.onChange(v); } setText(null); }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
      {p.unit && <span className="unit">{p.unit}</span>}
    </div>
  );
}

function roundTo(v: number, step?: number) {
  if (!step) return Number(v.toPrecision(4));
  const d = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  return Number(v.toFixed(Math.min(8, d)));
}

export function Select<T extends string | number>(p: { label?: ReactNode; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; info?: ReactNode }) {
  return (
    <div className="ctl select">
      {p.label && <label>{p.label}{p.info && <Info>{p.info}</Info>}</label>}
      <select value={String(p.value)} onChange={(e) => { const o = p.options.find((x) => String(x.value) === e.target.value); if (o) p.onChange(o.value); }}>
        {p.options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function Segmented<T extends string>(p: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className={`segmented ${p.small ? 'small' : ''}`}>
      {p.options.map((o) => (
        <button key={o.value} className={o.value === p.value ? 'on' : ''} onClick={() => p.onChange(o.value)} title={o.title}>{o.label}</button>
      ))}
    </div>
  );
}

export function Toggle(p: { label: ReactNode; value: boolean; onChange: (v: boolean) => void; info?: ReactNode }) {
  return (
    <label className="ctl toggle">
      <input type="checkbox" checked={p.value} onChange={(e) => p.onChange(e.target.checked)} />
      <span>{p.label}</span>{p.info && <Info>{p.info}</Info>}
    </label>
  );
}

export function Section({ title, children, open = true, right }: { title: ReactNode; children: ReactNode; open?: boolean; right?: ReactNode }) {
  const [o, setO] = useState(open);
  return (
    <div className={`section ${o ? 'open' : ''}`}>
      <div className="section-head" onClick={() => setO(!o)}>
        <span className="caret">{o ? '▾' : '▸'}</span><span>{title}</span>
        {right && <span className="section-right" onClick={(e) => e.stopPropagation()}>{right}</span>}
      </div>
      {o && <div className="section-body">{children}</div>}
    </div>
  );
}

/** Expandable explanation block (math, derivations, assumptions). */
export function Explain({ title = 'Explanation', children, open = false }: { title?: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="explain" open={open}>
      <summary>{title}</summary>
      <div className="explain-body">{children}</div>
    </details>
  );
}

/** Hooks installed by the learning layer so any panel can offer contextual help. */
type HelpHooks = { resolve: (title: string) => string | null; open: (id: string) => void };
let helpHooks: HelpHooks | null = null;
export function registerHelp(h: HelpHooks) { helpHooks = h; }

export interface PanelProps {
  title: ReactNode; children: ReactNode; info?: ReactNode; actions?: ReactNode;
  id?: string; className?: string; exportName?: string; busy?: boolean;
  onExpand?: () => void; expanded?: boolean;
  draggable?: boolean; onDragStart?: () => void; onDropOn?: () => void;
  tag?: string;
  /** help entry id; false disables the help button; default: resolved from the title */
  help?: string | false;
  /** stable id for the guided tour (data-panel attribute) */
  dataId?: string;
}

export function Panel(p: PanelProps) {
  const body = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const helpId = p.help === false ? null : p.help ?? (typeof p.title === 'string' ? helpHooks?.resolve(p.title) ?? null : null);
  return (
    <section
      data-panel={p.dataId ?? helpId ?? undefined}
      className={`panel ${p.className ?? ''} ${p.expanded ? 'expanded' : ''} ${over ? 'drop-over' : ''}`}
      onDragOver={(e) => { if (p.onDropOn) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); p.onDropOn?.(); }}
    >
      <header className="panel-head" draggable={p.draggable} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'panel'); p.onDragStart?.(); }}>
        {p.draggable && <span className="grip" title="Drag to rearrange">⋮⋮</span>}
        <h3>{p.title}</h3>
        {p.tag && <span className="tag">{p.tag}</span>}
        {p.info && <Info>{p.info}</Info>}
        {helpId && <button className="help-btn" aria-label="Help for this panel" title="What does this panel show? (help)" onClick={() => helpHooks?.open(helpId)}>?</button>}
        {p.busy && <span className="spinner" title="computing" />}
        <span className="spacer" />
        {p.actions}
        {p.exportName && (
          <>
            <button className="icon" title="Export PNG" onClick={() => body.current && exportPlot(body.current, p.exportName!, 'png')}>PNG</button>
            {body.current?.querySelector('svg.plot-svg') && <button className="icon" title="Export SVG (vector)" onClick={() => body.current && exportPlot(body.current, p.exportName!, 'svg')}>SVG</button>}
          </>
        )}
        {p.onExpand && <button className="icon" title={p.expanded ? 'Restore' : 'Full screen'} onClick={p.onExpand}>{p.expanded ? '✕' : '⤢'}</button>}
      </header>
      <div className="panel-body" ref={body}>{p.children}</div>
    </section>
  );
}

export function Stat({ label, value, unit, info, emph }: { label: ReactNode; value: string; unit?: string; info?: ReactNode; emph?: boolean }) {
  return (
    <div className={`stat ${emph ? 'emph' : ''}`}>
      <span className="stat-label">{label}{info && <Info>{info}</Info>}</span>
      <span className="stat-value">{value}{unit && <span className="unit"> {unit}</span>}</span>
    </div>
  );
}

export function Kind({ k }: { k: 'exact' | 'approx' | 'illustrative' | 'measured' | 'numerical' }) {
  const t = { exact: 'exact relation', approx: 'physical approximation', illustrative: 'illustrative / schematic', measured: 'measured', numerical: 'numerical result' }[k];
  return <span className={`kind kind-${k}`} title={t}>{t}</span>;
}

/** Re-render-friendly animation clock for "play" buttons. */
export function useAnimation(playing: boolean, speed: number, onTick: (dt: number) => void) {
  const cb = useRef(onTick);
  cb.current = onTick;
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(), f = 0;
    const loop = (t: number) => { cb.current(((t - last) / 1000) * speed); last = t; f = requestAnimationFrame(loop); };
    f = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(f);
  }, [playing, speed]);
}
