/**
 * Guided lesson player: one idea per step, one figure that changes smoothly from step to step, and only the
 * control that matters now. `draw(s)` gets the animated position s (0 … last step), so a figure can fade parts
 * in with `on(s, k)` and move them with `mix`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface Ask { q: ReactNode; a: string[]; right: number; why: ReactNode }
export interface Step { t: string; d: ReactNode; ctl?: ReactNode; ask?: Ask }

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** 0 before step k, 1 from step k on. */
export const on = (s: number, k: number) => clamp(s - k + 1);
/** 1 only at step k. */
export const at = (s: number, k: number) => clamp(1 - Math.abs(s - k));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Interpolates a list with one value per step. */
export const along = (s: number, v: number[]) => { const i = Math.min(v.length - 1, Math.floor(s)), j = Math.min(v.length - 1, i + 1); return mix(v[i], v[j], clamp(s - i)); };

/** One value per step with a default, which the control of that step can change; the figure glides between them. */
export function useVals(defaults: number[]): [number[], (k: number, v: number) => void] {
  const [own, setOwn] = useState<Record<number, number>>({});
  return [defaults.map((d, k) => own[k] ?? d), (k, v) => setOwn((o) => ({ ...o, [k]: v }))];
}

/** No gliding for readers who prefer less motion, nor in a hidden tab, where animation frames do not run. */
const still = () => typeof matchMedia === 'undefined' || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

function Question({ ask }: { ask: Ask }) {
  const [pick, setPick] = useState<number | null>(null);
  return (
    <div className="wk-ask">
      <div><b>What do you expect?</b> {ask.q}</div>
      <div className="wk-opts">{ask.a.map((o, k) => <button key={o} aria-pressed={pick === k} className={pick === null ? '' : k === ask.right ? 'right' : k === pick ? 'wrong' : ''} onClick={() => setPick(k)}>{o}</button>)}</div>
      {pick !== null && <p role="status">{pick === ask.right ? <b>Right. </b> : <b>Not quite. </b>}{ask.why}</p>}
    </div>
  );
}

export function Walk({ title, steps, draw, note }: { title: string; steps: Step[]; draw: (s: number, i: number) => ReactNode; note?: ReactNode }) {
  const [i, setI] = useState(0), [s, setS] = useState(0);
  const cur = useRef(0);
  useEffect(() => {
    if (still() || Math.abs(cur.current - i) > 1.01) { cur.current = i; setS(i); return; }
    const from = cur.current, t0 = performance.now(), T = 750;
    let f = 0;
    const loop = (t: number) => { const k = clamp((t - t0) / T), e = k * k * (3 - 2 * k); cur.current = mix(from, i, e); setS(cur.current); if (k < 1) f = requestAnimationFrame(loop); };
    f = requestAnimationFrame(loop);
    // a browser that holds back animation frames still ends at the right picture
    const end = setTimeout(() => { cancelAnimationFrame(f); cur.current = i; setS(i); }, T + 200);
    return () => { cancelAnimationFrame(f); clearTimeout(end); };
  }, [i]);
  const n = steps.length, st = steps[i], go = (k: number) => setI(clamp(k, 0, n - 1));
  const key = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };
  return (
    <section className="wk" aria-label={`Guided lesson: ${title}`} onKeyDown={key}>
      <header><span className="wk-tag">Step by step</span><b>{title}</b></header>
      <div className="wk-body">
        <div className="wk-fig">{draw(s, i)}</div>
        <div className="wk-text">
          <div aria-live="polite"><h4><span className="wk-n">{i + 1}</span>{st.t}</h4><div className="wk-d">{st.d}</div></div>
          {st.ctl && <div className="wk-ctl"><span className="wk-hand">Your turn</span>{st.ctl}</div>}
          {st.ask && <Question key={i} ask={st.ask} />}
        </div>
      </div>
      <footer>
        <button className="btn" disabled={i === 0} onClick={() => go(i - 1)}>← Back</button>
        <div className="wk-dots">{steps.map((x, k) => <button key={k} aria-label={`Step ${k + 1}: ${x.t}`} aria-current={k === i ? 'step' : undefined} title={x.t} className={k === i ? 'on' : k < i ? 'done' : ''} onClick={() => go(k)} />)}</div>
        {i < n - 1 ? <button className="btn primary" onClick={() => go(i + 1)}>Next →</button> : <button className="btn" onClick={() => go(0)}>↺ Start again</button>}
      </footer>
      {note && <p className="note">{note}</p>}
    </section>
  );
}

/** Reference material that is useful but not needed to follow the lesson: closed until asked for. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  return <details className="fold"><summary>{title}</summary><div>{children}</div></details>;
}
