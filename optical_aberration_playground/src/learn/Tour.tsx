/**
 * Guided tour overlay (spotlight + instruction card) and the first-visit welcome dialog.
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { create } from 'zustand';
import { useStore, type ModuleId } from '../state/store';
import type { OpticalConfig } from '../engine/config';
import { TOUR_STEPS, type TourApi } from './tourSteps';
import { useLearn } from './learnStore';

interface TourState {
  active: boolean; step: number; phase: 'running' | 'exit' | 'done';
  snapshot: { configs: Record<'A' | 'B', OpticalConfig>; module: ModuleId } | null;
  start: () => void; goTo: (i: number) => void; next: () => void; back: () => void;
  requestExit: () => void; finish: () => void; close: (restore: boolean) => void; restart: () => void;
  /** where the user dragged the card; null = placed automatically next to the highlighted element */
  cardPos: { left: number; top: number } | null;
  setCardPos: (p: { left: number; top: number } | null) => void;
}

const api = (): TourApi => ({
  get: () => useStore.getState().configs,
  update: (fn, id) => useStore.getState().update(fn, id ?? 'A'),
  replace: (cfg, id) => useStore.getState().replace(cfg, id),
});

function enterStep(i: number) {
  const s = TOUR_STEPS[i];
  const st = useStore.getState();
  if (st.module !== s.module) st.setModule(s.module);
  st.setActive('A');
  if (st.expanded) st.setExpanded(null);
  s.enter?.(api());
}

export const useTour = create<TourState>((set, get) => ({
  active: false, step: 0, phase: 'running', snapshot: null, cardPos: null,
  setCardPos: (cardPos) => set({ cardPos }),
  start: () => {
    const st = useStore.getState();
    set({ active: true, step: 0, phase: 'running', cardPos: null, snapshot: { configs: structuredClone(st.configs), module: st.module } });
    useLearn.getState().openDrawer(null);
    if (useLearn.getState().welcomeOpen) useLearn.getState().setWelcome(false);
    enterStep(0);
  },
  goTo: (i) => { const cur = get().step; set({ step: i, phase: 'running' }); if (i > cur) enterStep(i); else { const st = useStore.getState(); if (st.module !== TOUR_STEPS[i].module) st.setModule(TOUR_STEPS[i].module); } },
  next: () => { const i = get().step; if (i >= TOUR_STEPS.length - 1) get().finish(); else get().goTo(i + 1); },
  back: () => { const i = get().step; if (i > 0) get().goTo(i - 1); },
  requestExit: () => set({ phase: 'exit' }),
  finish: () => { useLearn.getState().setTourDone(true); set({ phase: 'done' }); },
  close: (restore) => {
    const snap = get().snapshot;
    if (restore && snap) { const st = useStore.getState(); st.replace(snap.configs.A, 'A'); st.replace(snap.configs.B, 'B'); st.setModule(snap.module); }
    set({ active: false, phase: 'running', snapshot: null });
  },
  restart: () => { set({ step: 0, phase: 'running', cardPos: null }); enterStep(0); },
}));

function useTargetRect(selector: string | null, step: number) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (!selector) { setRect(null); return; }
    let raf = 0, scrolls = 0, lastScroll = 0, last = '';
    const tick = () => {
      const el = document.querySelector(selector);
      if (el) {
        let r = el.getBoundingClientRect();
        // Panels above the target can change height while the step's configuration is computed,
        // which stops a smooth scroll short: scroll again while the target is still mostly hidden.
        const phone = window.innerWidth < 600;
        const visible = Math.min(r.bottom, phone ? window.innerHeight * 0.55 : window.innerHeight) - Math.max(r.top, 44);
        const now = performance.now();
        if (visible < Math.min(r.height, 160) && scrolls < 6 && now - lastScroll > (scrolls ? 700 : 0)) {
          el.scrollIntoView({ block: phone || r.height > window.innerHeight - 120 ? 'start' : 'center', behavior: scrolls ? 'auto' : 'smooth' });
          scrolls++; lastScroll = now; r = el.getBoundingClientRect();
        }
        const k = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
        if (k !== last) { last = k; setRect(r); }
      } else if (last !== 'none') { last = 'none'; setRect(null); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const userScrolled = () => { scrolls = 99; }; // never fight a user who scrolls on purpose
    window.addEventListener('wheel', userScrolled, { passive: true });
    window.addEventListener('touchmove', userScrolled, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('wheel', userScrolled); window.removeEventListener('touchmove', userScrolled); };
  }, [selector, step]);
  return rect;
}

/**
 * Place the instruction card where it covers as little of the highlighted element as possible,
 * and above all not its header row, where panel controls (log, tabs, units) live.
 */
export function placeCard(rect: { left: number; top: number; right: number; bottom: number } | null, h: number, vw = window.innerWidth, vh = window.innerHeight) {
  const W = Math.min(360, vw - 16), m = 12, minTop = 50;
  if (vw < 600) {
    // phones: a full-width sheet at most 45 % of the height, on the half of the screen away from the target
    const maxH = Math.round(vh * 0.45), H = Math.min(h, maxH);
    const targetLow = rect ? (Math.max(rect.top, 0) + Math.min(rect.bottom, vh)) / 2 > vh / 2 : false;
    return { left: 8, top: targetLow ? minTop : vh - H - 8, W: vw - 16, maxH };
  }
  const clampX = (x: number) => Math.min(Math.max(8, x), vw - W - 8);
  const clampY = (y: number) => Math.min(Math.max(minTop, y), Math.max(minTop, vh - h - 8));
  if (!rect) return { left: vw - W - 16, top: 60, W, maxH: undefined as number | undefined };
  const cands = [
    { left: rect.right + m, top: rect.top }, { left: rect.left - W - m, top: rect.top },
    { left: rect.left, top: rect.bottom + m }, { left: rect.left, top: rect.top - h - m },
    { left: vw - W - 8, top: vh - h - 8 }, { left: 8, top: vh - h - 8 }, { left: vw - W - 8, top: minTop },
  ].map((c) => ({ left: clampX(c.left), top: clampY(c.top) }));
  const overlap = (c: { left: number; top: number }, r: { left: number; top: number; right: number; bottom: number }) =>
    Math.max(0, Math.min(c.left + W, r.right) - Math.max(c.left, r.left)) * Math.max(0, Math.min(c.top + h, r.bottom) - Math.max(c.top, r.top));
  const header = { ...rect, bottom: Math.min(rect.bottom, rect.top + 44) };
  let best = cands[0], bestCost = Infinity;
  for (const c of cands) { const cost = overlap(c, rect) + 50 * overlap(c, header); if (cost < bestCost - 1) { best = c; bestCost = cost; } }
  return { ...best, W, maxH: undefined as number | undefined };
}

/** Keep a dragged card fully inside the window (below the top bar). */
export function clampCardPos(p: { left: number; top: number }, w: number, h: number, vw = window.innerWidth, vh = window.innerHeight) {
  return {
    left: Math.min(Math.max(8, p.left), Math.max(8, vw - w - 8)),
    top: Math.min(Math.max(44, p.top), Math.max(44, vh - Math.min(h, vh - 52) - 8)),
  };
}

export function TourOverlay() {
  const t = useTour();
  const cfgA = useStore((s) => s.configs.A);
  const step = TOUR_STEPS[t.step];
  const rect = useTargetRect(t.active && t.phase === 'running' ? step.target : null, t.step);
  const [cardH, setCardH] = useState(340);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    // keep a dragged card on screen when the window shrinks
    const r = () => { const p = useTour.getState().cardPos; if (p) useTour.getState().setCardPos(clampCardPos(p, 360, cardH)); };
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, [cardH]);
  const cardRef = (el: HTMLDivElement | null) => { if (el && Math.abs(el.offsetHeight - cardH) > 4) setCardH(el.offsetHeight); };
  useEffect(() => {
    if (!t.active) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') useTour.getState().requestExit(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [t.active]);
  if (!t.active) return null;
  if (t.phase !== 'running') {
    const done = t.phase === 'done';
    return (
      <div className="tour-modal-back">
        <div className="tour-card center" role="dialog" aria-label={done ? 'Tour complete' : 'Leave the tour'}>
          <h3>{done ? 'Tour complete' : 'Leave the guided tour?'}</h3>
          <p>{done ? 'You followed one wavefront from a perfect lens through defocus, spherical aberration, its Zernike decomposition, balancing, and stopping down.' : 'You can come back to it at any time with the “Tour” button in the top bar.'}</p>
          <p>The tour changed configurations A and B. Restore the configurations you had before it started?</p>
          <div className="row tight">
            <button className="btn primary" onClick={() => t.close(true)}>Restore my configuration</button>
            <button className="btn" onClick={() => t.close(false)}>Keep the tour configuration</button>
            {done && <button className="btn" onClick={() => { t.close(false); useLearn.getState().go({ kind: 'chapter', id: 'wavefronts' }); useStore.getState().setModule('learn'); }}>Continue with Fundamentals →</button>}
            {!done && <button className="btn" onClick={() => useTour.setState({ phase: 'running' })}>Back to the tour</button>}
          </div>
        </div>
      </div>
    );
  }
  const ok = step.check ? step.check(cfgA) : true;
  const pad = 6;
  const placed = placeCard(rect, cardH);
  let { left, top } = placed;
  const { W, maxH } = placed;
  if (step.cardAt && window.innerWidth >= 600) { left = step.cardAt === 'bottom-left' ? 16 : window.innerWidth - W - 16; top = Math.max(50, window.innerHeight - cardH - 16); }
  if (t.cardPos) ({ left, top } = clampCardPos(t.cardPos, W, cardH));
  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const handle = e.currentTarget;
    try { handle.setPointerCapture(e.pointerId); } catch { /* capture is optional */ }
    const dx = e.clientX - left, dy = e.clientY - top;
    setDragging(true);
    const move = (ev: PointerEvent) => t.setCardPos(clampCardPos({ left: ev.clientX - dx, top: ev.clientY - dy }, W, cardH));
    const up = () => { setDragging(false); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const nudge = (e: React.KeyboardEvent) => {
    const d = e.shiftKey ? 60 : 20;
    const v = ({ ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] } as Record<string, number[]>)[e.key];
    if (!v) return;
    e.preventDefault();
    t.setCardPos(clampCardPos({ left: left + v[0], top: top + v[1] }, W, cardH));
  };
  return (
    <>
      {rect ? (() => {
        const x0 = Math.max(0, rect.left - pad), y0 = Math.max(0, rect.top - pad), x1 = rect.right + pad, y1 = rect.bottom + pad;
        return (
          <>
            <div className="tour-shade" style={{ left: 0, top: 0, right: 0, height: y0 }} />
            <div className="tour-shade" style={{ left: 0, top: y1, right: 0, bottom: 0 }} />
            <div className="tour-shade" style={{ left: 0, top: y0, width: x0, height: y1 - y0 }} />
            <div className="tour-shade" style={{ left: x1, top: y0, right: 0, height: y1 - y0 }} />
            <div className="tour-spot" style={{ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }} />
          </>
        );
      })() : <div className="tour-dim" />}
      <div className={`tour-card ${dragging ? 'dragging' : ''}`} ref={cardRef} style={{ left, top, width: W, ...(maxH ? { maxHeight: maxH } : {}) }} role="dialog" aria-label={`Tour step ${t.step + 1}`} data-tour-step={step.id}>
        <div className="tour-handle" onPointerDown={startDrag} onKeyDown={nudge} tabIndex={0} role="toolbar"
          aria-label="Move the tour window: drag, or use the arrow keys" title="Drag to move this window (or focus it and use the arrow keys)">
          <span className="grip" aria-hidden="true">⠿</span>
          <div className="tour-progress">Step {t.step + 1} of {TOUR_STEPS.length}<span className="bar"><span style={{ width: `${((t.step + 1) / TOUR_STEPS.length) * 100}%` }} /></span></div>
          {t.cardPos && <button className="linkbtn small" onClick={() => t.setCardPos(null)} title="Place the window next to the highlighted element again">auto-place</button>}
        </div>
        <h3>{step.title}</h3>
        <div className="tour-sec"><span className="lbl">What you see</span>{step.what}</div>
        <div className="tour-sec"><span className="lbl">Why it matters</span>{step.why}</div>
        {step.todo && (
          <div className={`tour-sec todo ${ok ? 'ok' : ''}`}><span className="lbl">{ok ? '✓ Done' : 'Your turn'}</span>{step.todo}
            {!ok && step.doIt && <button className="linkbtn" onClick={() => step.doIt!(api())}>Do it for me</button>}
          </div>
        )}
        <div className="tour-sec"><span className="lbl">Expect</span>{step.expect}</div>
        {ok && step.because && <div className="tour-sec because"><span className="lbl">Why it happens</span>{step.because}</div>}
        <div className="tour-buttons">
          <button className="btn" onClick={t.back} disabled={t.step === 0}>Back</button>
          <button className="btn primary" onClick={t.next} disabled={!ok} title={ok ? '' : 'Complete the step first, or Skip it'}>{t.step === TOUR_STEPS.length - 1 ? 'Finish' : 'Next'}</button>
          {!ok && <button className="btn" onClick={t.next}>Skip step</button>}
          <span className="spacer" />
          <button className="icon" onClick={t.restart} title="Restart from step 1">Restart</button>
          <button className="icon" onClick={t.requestExit} title="Exit the tour (Esc)">Exit</button>
        </div>
      </div>
    </>
  );
}

export function Welcome() {
  const open = useLearn((s) => s.welcomeOpen);
  const setWelcome = useLearn((s) => s.setWelcome);
  const go = useLearn((s) => s.go);
  const setModule = useStore((s) => s.setModule);
  const start = useTour((s) => s.start);
  if (!open) return null;
  const choose = (f: () => void) => { setWelcome(false); f(); };
  return (
    <div className="tour-modal-back">
      <div className="welcome" role="dialog" aria-label="Welcome">
        <button className="icon close" onClick={() => setWelcome(false)} aria-label="Close">✕</button>
        <h2>Welcome to the Optical Aberration Playground</h2>
        <p className="muted">Wavefronts, Seidel and Zernike aberrations, PSF, MTF and imaging, all computed live. How would you like to start?</p>
        <div className="welcome-options">
          <button onClick={() => choose(start)} data-choice="new">
            <b>I am new to optical aberrations</b><span>A 10-step guided experiment on the real workspace (about 5 minutes), then the Fundamentals chapters.</span>
          </button>
          <button onClick={() => choose(() => { go({ kind: 'home' }); setModule('learn'); })} data-choice="basics">
            <b>I understand the basics and want to explore</b><span>Open Fundamentals: interactive chapters, look-alike topics side by side, games and the glossary.</span>
          </button>
          <button onClick={() => choose(() => setModule('workspace'))} data-choice="advanced">
            <b>Take me directly to the advanced workspace</b><span>Help (?) icons on every panel and the glossary stay one click away.</span>
          </button>
        </div>
        <p className="small muted">Nothing is required. This choice is remembered in this browser; the tour and Fundamentals are always available from the top bar.</p>
      </div>
    </div>
  );
}
