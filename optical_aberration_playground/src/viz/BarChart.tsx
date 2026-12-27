import { useEffect, useRef, useState } from 'react';
import { fmt, niceTicks } from './format';

export interface Bar { label: string; value: number; color?: string; title?: string; group?: string; ghost?: number }

/** Signed vertical bar chart (SVG). `ghost` draws a hollow comparison bar behind each value. */
export function BarChart({ bars, height = 170, yLabel, onClickBar, highlight }: { bars: Bar[]; height?: number; yLabel?: string; onClickBar?: (i: number) => void; highlight?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(320);
  const [hov, setHov] = useState<number | null>(null);
  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver((e) => setW(Math.floor(e[0].contentRect.width)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  const m = { l: 44, r: 6, t: 14, b: 34 };
  const pw = Math.max(0, W - m.l - m.r), ph = height - m.t - m.b;
  let mx = 0;
  for (const b of bars) mx = Math.max(mx, Math.abs(b.value), Math.abs(b.ghost ?? 0));
  if (mx === 0) mx = 1;
  const Y = (v: number) => m.t + ph / 2 - (v / mx) * (ph / 2) * 0.95;
  const bw = pw / Math.max(1, bars.length);
  const ticks = niceTicks(-mx, mx, 4);
  return (
    <div ref={wrap} style={{ width: '100%', position: 'relative' }}>
      <svg width={W} height={height} className="plot-svg">
        <style>{`.plot-svg text{font:10px ui-sans-serif,system-ui,sans-serif;fill:var(--muted)}`}</style>
        {ticks.map((t) => (
          <g key={t}><line x1={m.l} x2={m.l + pw} y1={Y(t)} y2={Y(t)} stroke="var(--grid)" /><text x={m.l - 4} y={Y(t) + 3} textAnchor="end">{fmt(t)}</text></g>
        ))}
        <line x1={m.l} x2={m.l + pw} y1={Y(0)} y2={Y(0)} stroke="var(--muted)" />
        {bars.map((b, i) => {
          const x = m.l + i * bw;
          const y0 = Y(0), y1 = Y(b.value);
          return (
            <g key={i} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)} onClick={() => onClickBar?.(i)} style={{ cursor: onClickBar ? 'pointer' : 'default' }}>
              <rect x={x} y={m.t} width={bw} height={ph} fill={highlight === i ? 'var(--hl)' : 'transparent'} />
              {b.ghost !== undefined && <rect x={x + bw * 0.12} width={bw * 0.76} y={Math.min(y0, Y(b.ghost))} height={Math.abs(Y(b.ghost) - y0)} fill="none" stroke="var(--muted)" strokeDasharray="2 2" />}
              <rect x={x + bw * 0.2} width={bw * 0.6} y={Math.min(y0, y1)} height={Math.max(0.5, Math.abs(y1 - y0))} fill={b.color ?? 'var(--accent)'} />
              {bars.length <= 48 && <text x={x + bw / 2} y={height - m.b + 12} textAnchor="middle" transform={bars.length > 16 ? `rotate(-60 ${x + bw / 2} ${height - m.b + 12})` : undefined} style={{ fontSize: bars.length > 24 ? 8 : 10 }}>{b.label}</text>}
            </g>
          );
        })}
        {yLabel && <text transform={`translate(10,${m.t + ph / 2}) rotate(-90)`} textAnchor="middle" style={{ fill: 'var(--fg)' }}>{yLabel}</text>}
      </svg>
      {hov !== null && <div className="readout">{bars[hov].title ?? bars[hov].label}: {fmt(bars[hov].value, 4)}{bars[hov].ghost !== undefined ? ` (ref ${fmt(bars[hov].ghost!, 4)})` : ''}</div>}
    </div>
  );
}
