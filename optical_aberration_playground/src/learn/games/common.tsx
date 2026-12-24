/**
 * Shared pieces of the optics games: best scores and practice memory in localStorage, the game header,
 * and small canvas renderers for PSFs, camera frames and wavefront maps.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Segmented } from '../../ui/controls';
import { LEVEL_NAMES, type GameLevel, type WFn } from './logic';

const KEY = 'oap-games';
interface Saved { best: Record<string, number>; misses: Record<string, number> }
const load = (): Saved => {
  try { return { best: {}, misses: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { best: {}, misses: {} }; }
};
const save = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } };

export function getBest(game: string, level: GameLevel) { return load().best[`${game}:${level}`] ?? 0; }
/** Record a finished game; returns true for a new best score. */
export function recordScore(game: string, level: GameLevel, score: number) {
  const s = load(), k = `${game}:${level}`;
  if (score <= (s.best[k] ?? 0)) return false;
  s.best[k] = score; save(s); return true;
}
export function getMisses(game: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(load().misses)) if (k.startsWith(`${game}:`)) out[k.slice(game.length + 1)] = v;
  return out;
}
/** Missed items come back more often; correct answers slowly retire them. */
export function noteAnswer(game: string, item: string, correct: boolean) {
  const s = load(), k = `${game}:${item}`;
  s.misses[k] = Math.max(0, (s.misses[k] ?? 0) + (correct ? -0.5 : 2));
  save(s);
}

export function GameHead({ title, level, setLevel, round, rounds, score, game, extra }: {
  title: string; level: GameLevel; setLevel: (l: GameLevel) => void; round?: number; rounds?: number; score: number; game: string; extra?: ReactNode;
}) {
  return (
    <div className="gm-head">
      <h2>{title}</h2>
      <Segmented small value={String(level)} onChange={(v) => setLevel(Number(v) as GameLevel)} options={LEVEL_NAMES.map((n, i) => ({ value: String(i), label: n }))} />
      <div className="gm-stats">
        {rounds !== undefined && <span>Round <b>{Math.min(round ?? 0, rounds)}</b>/{rounds}</span>}
        <span>Score <b>{score}</b></span>
        <span className="muted">Best {getBest(game, level)}</span>
        {extra}
      </div>
    </div>
  );
}

/** Pop-in number that flashes when it changes. */
export function Pop({ children, k }: { children: ReactNode; k: string | number }) {
  return <span key={k} className="gm-pop">{children}</span>;
}

export function FinalCard({ score, max, best, onAgain, children, goal }: { score: number; max: number; best: boolean; onAgain: () => void; children?: ReactNode; goal?: boolean }) {
  const frac = score / max;
  const stars = frac >= 0.9 ? 3 : frac >= 0.65 ? 2 : frac >= 0.35 ? 1 : 0;
  return (
    <div className="gm-final">
      <div className="gm-stars" aria-label={`${stars} of 3 stars`}>{[0, 1, 2].map((i) => <span key={i} className={i < stars ? 'on' : ''}>★</span>)}</div>
      <div className="gm-final-score">{score} <span className="muted">{goal ? `· 3 stars at ${Math.round(max * 0.9)}` : `/ ${max}`}</span></div>
      {best && <div className="gm-best">New best score</div>}
      {children}
      <button className="btn primary" onClick={onAgain}>Play again</button>
    </div>
  );
}

type Cmap = 'gray' | 'fire';
const fire = (v: number): [number, number, number] => [Math.min(255, 255 * v * 2.2), Math.min(255, 255 * Math.max(0, v * 1.6 - 0.3)), Math.min(255, 255 * Math.max(0, v * 2 - 1))];

/** Draw a w×h array as an image; values are divided by vmax (default: the maximum) and raised to `gamma`. */
export function ImgCanvas({ data, w, h, size = 200, gamma = 1, vmax, vmin = 0, cmap = 'fire', pixelated = false, label }: {
  data: ArrayLike<number>; w: number; h: number; size?: number; gamma?: number; vmax?: number; vmin?: number; cmap?: Cmap; pixelated?: boolean; label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    c.width = w; c.height = h;
    const ctx = c.getContext('2d')!; const im = ctx.createImageData(w, h);
    let mx = vmax ?? 0;
    if (vmax === undefined) for (let i = 0; i < w * h; i++) mx = Math.max(mx, data[i]);
    const span = Math.max(1e-12, mx - vmin);
    for (let i = 0; i < w * h; i++) {
      const v = Math.pow(Math.max(0, Math.min(1, (data[i] - vmin) / span)), gamma);
      const [r, g, b] = cmap === 'fire' ? fire(v) : [255 * v, 255 * v, 255 * v];
      im.data[4 * i] = r; im.data[4 * i + 1] = g; im.data[4 * i + 2] = b; im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
  }, [data, w, h, gamma, vmax, vmin, cmap]);
  return <canvas ref={ref} className={`gm-canvas ${pixelated ? 'px' : ''}`} style={{ width: size, height: (size * h) / w }} role="img" aria-label={label ?? 'image'} />;
}

/** Wavefront map on the unit disk, blue (behind) to red (ahead). */
export function WaveCanvas({ W, size = 110, n = 64 }: { W: WFn; size?: number; n?: number }) {
  const [data] = useState(() => {
    const d = new Float64Array(n * n); let mx = 1e-9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (2 * i + 1) / n - 1, y = 1 - (2 * j + 1) / n, r = Math.hypot(x, y);
      const v = r <= 1 ? W(r, Math.atan2(y, x)) : NaN; d[j * n + i] = v; if (r <= 1) mx = Math.max(mx, Math.abs(v));
    }
    return { d, mx };
  });
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    c.width = n; c.height = n;
    const ctx = c.getContext('2d')!; const im = ctx.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const v = data.d[i];
      if (Number.isNaN(v)) continue;
      const t = v / data.mx; // −1 … 1
      const r = t > 0 ? 255 : 255 * (1 + t), g = 255 * (1 - Math.abs(t)) * 0.95 + 10, b = t < 0 ? 255 : 255 * (1 - t);
      im.data[4 * i] = r; im.data[4 * i + 1] = g; im.data[4 * i + 2] = b; im.data[4 * i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
  }, [data, n]);
  return <canvas ref={ref} className="gm-canvas wave" style={{ width: size, height: size }} role="img" aria-label="wavefront map" />;
}

/* ------------------------------------------------------------ arcade games ------------------------------------------------------------ */

/** requestAnimationFrame loop while `running`; dt in seconds, capped so a background tab does not jump. */
export function useLoop(running: boolean, step: (dt: number, t: number) => void) {
  const ref = useRef(step);
  useLayoutEffect(() => { ref.current = step; });
  useEffect(() => {
    if (!running) return;
    let raf = 0, last = performance.now(), t = 0;
    const f = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = Math.max(last, now); t += dt;
      ref.current(dt, t); raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

/** A crisp canvas with a fixed logical size (w×h) that scales to its container; returns logical pointer coordinates. */
export function useArcadeCanvas(w: number, h: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr; c.height = h * dpr;
    c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, [w, h]);
  const ctx = () => ref.current?.getContext('2d') ?? null;
  const point = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
  };
  return { ref, ctx, point };
}

/** Keys currently held down (lowercase `key` values), active only while `on`. */
export function useKeys(on: boolean, onPress?: (k: string) => void) {
  const keys = useRef(new Set<string>());
  const press = useRef(onPress);
  useLayoutEffect(() => { press.current = onPress; });
  useEffect(() => {
    if (!on) return;
    const game = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ']);
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (game.has(k)) e.preventDefault();
      if (!keys.current.has(k)) press.current?.(k);
      keys.current.add(k);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); keys.current.clear(); };
  }, [on]);
  return keys;
}

/** Floating score texts on a canvas. */
export interface Popup { x: number; y: number; text: string; t: number; color: string }
export function drawPopups(ctx: CanvasRenderingContext2D, pops: Popup[], dt: number) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt; p.y -= 30 * dt;
    if (p.t > 1.2) { pops.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, 1 - p.t / 1.2);
    ctx.fillStyle = p.color; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

/** The start / game-over overlay shown over an arcade canvas. */
export function ArcadeOverlay({ children }: { children: ReactNode }) {
  return <div className="arc-overlay">{children}</div>;
}

/* ------------------------------------------------------------ sounds ------------------------------------------------------------ */

let audio: AudioContext | null = null;
const soundOn = () => { try { return localStorage.getItem('oap-games-sound') !== 'off'; } catch { return true; } };
/** A short synthesized sound: 'buzz' for a touch, 'ding' for success, 'pop' for a hit. Silent if muted or unsupported. */
export function sfx(kind: 'buzz' | 'ding' | 'pop') {
  if (!soundOn()) return;
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = kind === 'buzz' ? 'square' : 'sine';
    o.frequency.setValueAtTime(kind === 'buzz' ? 110 : kind === 'ding' ? 880 : 520, t);
    if (kind === 'ding') o.frequency.setValueAtTime(1320, t + 0.09);
    g.gain.setValueAtTime(kind === 'buzz' ? 0.06 : 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'buzz' ? 0.22 : 0.25));
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.3);
  } catch { /* no audio */ }
}
export function SoundToggle() {
  const [on, setOn] = useState(soundOn);
  return (
    <button className="linkbtn small" aria-pressed={on} onClick={() => { const v = !on; setOn(v); try { localStorage.setItem('oap-games-sound', v ? 'on' : 'off'); } catch { /* storage unavailable */ } }}>
      {on ? 'Sound on' : 'Sound off'}
    </button>
  );
}
