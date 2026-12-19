/**
 * Shared pieces of the optics games: best scores and practice memory in localStorage, the game header,
 * and small canvas renderers for PSFs, camera frames and wavefront maps.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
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

export function FinalCard({ score, max, best, onAgain, children }: { score: number; max: number; best: boolean; onAgain: () => void; children?: ReactNode }) {
  const frac = score / max;
  const stars = frac >= 0.9 ? 3 : frac >= 0.65 ? 2 : frac >= 0.35 ? 1 : 0;
  return (
    <div className="gm-final">
      <div className="gm-stars" aria-label={`${stars} of 3 stars`}>{[0, 1, 2].map((i) => <span key={i} className={i < stars ? 'on' : ''}>★</span>)}</div>
      <div className="gm-final-score">{score} <span className="muted">/ {max}</span></div>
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
