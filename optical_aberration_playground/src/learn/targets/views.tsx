/** Pictures of the test targets and what software reads from each photo. */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { LinePlot } from '../../viz/LinePlot';
import { C, Facts, path, type Pt } from '../basics/ui';
import { card } from './data';
import { crossing, cutoff, DX, drawing, forward, GRATINGS, HALF, photograph, PITCH, readBeads, readCircles, readEdge, readGrid, readRichardson, readRonchi, readRuler, readStar, readUsaf, RICH, SEEN, trueMtf, USAF, W, type Scope, type TargetId } from './model';

export const PERFECT = (s: Scope): Scope => ({ na: s.na, fault: 'none', amt: 0 });

/** Gray image that fills its box, with an SVG layer in µm on top. */
export function Pic({ data, w, title, label, bar, box, children }: { data: ArrayLike<number>; w: number; title?: ReactNode; label: string; bar?: string; box?: [number, number, number]; children?: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    c.width = w; c.height = w;
    const g = c.getContext('2d'); if (!g) return;
    const im = g.createImageData(w, w);
    for (let i = 0; i < w * w; i++) { const v = 255 * Math.max(0, Math.min(1, data[i])); im.data[4 * i] = v; im.data[4 * i + 1] = v; im.data[4 * i + 2] = v; im.data[4 * i + 3] = 255; }
    g.putImageData(im, 0, 0);
  }, [data, w]);
  const [bx, by, bw] = box ?? [-HALF, -HALF, 2 * HALF];
  return (
    <figure className="tt-pic">
      {title && <figcaption>{title}</figcaption>}
      <div>
        <canvas ref={ref} role="img" aria-label={label} style={w < W / 1.5 ? { imageRendering: 'pixelated' } : undefined} />
        <svg viewBox={`${bx} ${by} ${bw} ${bw}`} aria-hidden="true">
          {children}
          {bar && <g fill="#fff"><rect x={HALF - 13.6} y={HALF - 5.6} width={12.6} height={4.8} rx={0.8} fill="#000" opacity={0.72} /><line x1={HALF - 12.3} x2={HALF - 2.3} y1={HALF - 1.8} y2={HALF - 1.8} stroke="#fff" strokeWidth={0.7} /><text x={HALF - 7.3} y={HALF - 2.7} textAnchor="middle" fontSize={2.6} fill="#fff">{bar}</text></g>}
        </svg>
      </div>
    </figure>
  );
}

const barOf = (t: TargetId) => (t === 'richardson' ? `${10 / RICH} µm` : '10 µm');
export function SlidePic({ t, f = 200, title = 'The slide', bare }: { t: TargetId; f?: number; title?: ReactNode; bare?: boolean }) {
  const d = useMemo(() => drawing(t, f), [t, f]);
  return (
    <Pic data={d} w={2 * W} title={title} label={`${card(t).name}: the slide itself`} bar={bare ? undefined : barOf(t)}>
      {!bare && t === 'usaf' && <g fontSize={2.8} fontWeight={600}><g fill={C.blue}><text x={-33.5} y={-30}>group 8</text>{USAF.filter((q) => q.g === 8).map((q) => <text key={q.e} x={q.x - (q.e === 1 ? 3.4 : 4)} y={q.y + 3.2 * q.b}>{q.e}</text>)}</g><g fill={C.red}><text x={13.5} y={25.5}>group 9</text>{USAF.filter((q) => q.g === 9 && q.e < 5).map((q) => <text key={q.e} x={q.x - 3} y={q.y + 3.6 * q.b}>{q.e}</text>)}</g></g>}
      {!bare && t === 'richardson' && <g fontSize={2.3} fill={C.blue} fontWeight={600}>{GRATINGS.map((g) => <text key={g.nm} x={g.x} y={g.y < -15 ? -28 : -1.4} textAnchor="middle">{g.nm} nm</text>)}</g>}
    </Pic>
  );
}

/** The photo; beads are shown with a square-root scale so that faint rings are visible. */
export function PhotoPic({ t, scope, f = 200, title = 'Your photo', bare, marks = true }: { t: TargetId; scope: Scope; f?: number; title?: ReactNode; bare?: boolean; marks?: boolean }) {
  const p = useMemo(() => photograph(t, scope, f), [t, scope, f]);
  const d = useMemo(() => { if (t !== 'beads') return p.data; let m = 0; for (const v of p.data) m = Math.max(m, v); return p.data.map((v) => Math.sqrt(Math.max(0, v) / m)); }, [p, t]);
  const over = useMemo(() => {
    if (bare || !marks) return null;
    if (t === 'usaf') {
      const r = readUsaf(p, scope), box = (q: { x: number; y: number; b: number } | null, dx: number, c: string) => { if (!q) return null; const a = forward(scope, q.x + dx * q.b, q.y), b = forward(scope, q.x + (dx + 5) * q.b, q.y + 5 * q.b); return <rect x={a[0] - 0.7} y={a[1] - 0.7} width={b[0] - a[0] + 1.4} height={b[1] - a[1] + 1.4} fill="none" stroke={c} strokeWidth={0.6} />; };
      return <>{box(r.x, 7, C.blue)}{box(r.y, 0, C.red)}</>;
    }
    if (t === 'grid' && scope.fault === 'distortion') return <g stroke={C.red} strokeWidth={0.35} opacity={0.9}>{[-4, -2, 0, 2, 4].flatMap((k) => [<line key={`a${k}`} x1={-28} x2={28} y1={k * PITCH} y2={k * PITCH} />, <line key={`b${k}`} y1={-28} y2={28} x1={k * PITCH} x2={k * PITCH} />])}</g>;
    return null;
  }, [p, t, scope, bare, marks]);
  return <Pic data={d} w={p.w} title={title} label={`${card(t).name}: simulated photo`} bar={bare ? undefined : barOf(t)}>{over}</Pic>;
}

const lp = (v: number | null, below = 'below 200') => (v === null ? below : `${v.toFixed(0)}`);
const pct = (v: number) => `${(100 * v).toFixed(0)}%`;
const FR = Array.from({ length: 51 }, (_, i) => i * 20);

function CurvePlot({ s, lines, height, limit }: { limit?: boolean; s: Scope; lines: { x: number[]; y: number[]; label: string; color: string; scatter?: boolean; dash?: string }[]; height: number }) {
  const ny = s.fault === 'pixels' && s.amt > 1 ? 500 / (DX * s.amt) : null;
  return <LinePlot height={height} xLabel="fineness (line pairs per mm)" yLabel="contrast" legend="tr" xRange={[0, 960]} yRange={[0, 1.05]}
    vlines={ny && ny < 960 ? [{ x: ny, label: 'Nyquist', color: C.gold }] : undefined}
    hlines={limit ? [{ y: SEEN, label: 'still visible', color: C.gold, dash: '4 3' }] : undefined}
    series={[{ x: FR, y: FR.map((f) => (f < cutoff(s.na) ? trueMtf(PERFECT(s), f, 'x') : 0)), label: 'perfect lens (MTF)', color: C.gray, dash: '4 3' }, ...lines]} />;
}

/** What you read from the photo: a plot and the numbers. */
export function Readout({ t, scope: s, f = 200, height = 190 }: { t: TargetId; scope: Scope; f?: number; height?: number }) {
  const p = useMemo(() => photograph(t, s, f), [t, s, f]);
  return useMemo(() => {
    switch (t) {
      case 'usaf': {
        const r = readUsaf(p, s), say = (q: { g: number; e: number; f: number; b: number } | null) => (q ? `group ${q.g}, element ${q.e} = ${q.f.toFixed(0)} lp/mm` : 'none: coarser than group 8');
        return <>
          <CurvePlot s={s} height={height} limit lines={[{ x: r.bars.map((b) => b.f), y: r.bars.map((b) => b.cx), label: 'upright bars', color: C.blue, scatter: true }, { x: r.bars.map((b) => b.f), y: r.bars.map((b) => b.cy), label: 'lying bars', color: C.red, scatter: true }]} />
          <Facts items={[['Last upright bars you can count', say(r.x)], ['Last lying bars you can count', say(r.y)], ['Width of one such line', r.x || r.y ? `${Math.min(r.x?.b ?? 9, r.y?.b ?? 9).toFixed(2)} µm` : '–']]} />
        </>;
      }
      case 'star': {
        const r = readStar(p);
        return <>
          <CurvePlot s={s} height={height} lines={[{ x: r.f, y: r.x, label: 'upright lines', color: C.blue }, { x: r.f, y: r.y, label: 'lying lines', color: C.red, dash: s.fault === 'astig' || s.fault === 'coma' ? undefined : '6 4' }]} />
          <Facts items={[['MTF50, upright / lying lines', `${lp(crossing(r.f, r.x, 0.5))} / ${lp(crossing(r.f, r.y, 0.5))} lp/mm`], ['MTF10, upright / lying lines', `${lp(crossing(r.f, r.x, 0.1))} / ${lp(crossing(r.f, r.y, 0.1))} lp/mm`]]} />
        </>;
      }
      case 'edge': {
        const r = readEdge(p), k = r.f.map((q, i) => (q <= 1000 ? i : -1)).filter((i) => i >= 0);
        return <>
          <CurvePlot s={s} height={height} lines={[{ x: k.map((i) => r.f[i]), y: k.map((i) => r.m[i]), label: 'from the edge', color: C.blue }]} />
          <Facts items={[['MTF50 across the edge', `${lp(crossing(r.f, r.m, 0.5))} lp/mm`], ['MTF10 across the edge', `${lp(crossing(r.f, r.m, 0.1))} lp/mm`], ['The other direction', 'not measured']]} />
        </>;
      }
      case 'ronchi': {
        const r = readRonchi(p, f), out = [0, 2, 6, 8].reduce((a, i) => a + r[i] / 4, 0);
        return <>
          <svg viewBox="0 0 190 150" className="tt-plot" role="img" aria-label="Contrast in nine parts of the field">{r.map((v, i) => { const x = 35 + (i % 3) * 41, y = 12 + Math.floor(i / 3) * 41; return <g key={i}><rect x={x} y={y} width={39} height={39} rx={3} fill={C.blue} opacity={0.08 + 0.85 * v} /><text x={x + 19.5} y={y + 24} textAnchor="middle" fontSize={11} fill={v > 0.55 ? '#fff' : 'var(--fg)'}>{pct(v)}</text></g>; })}<text x={96} y={147} textAnchor="middle" fontSize={9.5} fill="var(--muted)">contrast in nine parts of the field</text></svg>
          <Facts items={[['Fineness of this slide', `${f} lp/mm, no other`], ['Contrast in the center', pct(r[4])], ['Contrast in the corners', pct(out)]]} />
        </>;
      }
      case 'grid': {
        const g = readGrid(p, s), pts = [...g.points].sort((a, b) => a.r - b.r);
        return <>
          <LinePlot height={height} xLabel="distance from the center (µm)" yLabel="shift outward (%)" legend="none" xRange={[0, 42]} yRange={[-13, 13]} hlines={[{ y: 0, color: C.gray, dash: '4 3' }]} series={[{ x: pts.map((q) => q.r), y: pts.map((q) => 100 * q.d), color: C.red, scatter: true }]} />
          <Facts items={[['Distortion at the edge', `${g.edge > 0.0005 ? '+' : g.edge < -0.0005 ? '−' : ''}${Math.abs(100 * g.edge).toFixed(1)}%${Math.abs(g.edge) < 0.003 ? '' : g.edge > 0 ? ' (pincushion)' : ' (barrel)'}`], ['Pixel size', `${g.pixel.toFixed(3)} µm`], ['Finest detail', 'not measured']]} />
        </>;
      }
      case 'circles': {
        const r = readCircles(p), R = 58, pt = (v: number, k: number): Pt => [95 + R * v * Math.cos((k * Math.PI) / 18), 72 + R * v * Math.sin((k * Math.PI) / 18)], lr = (r[0] + r[18]) / 2, ud = (r[9] + r[27]) / 2;
        return <>
          <svg viewBox="0 0 190 158" className="tt-plot" role="img" aria-label="Contrast of the rings in every direction">{[0.25, 0.5, 0.75, 1].map((v) => <circle key={v} cx={95} cy={72} r={R * v} fill="none" stroke="var(--border)" />)}<polygon points={path(r.map(pt))} fill={C.blue} fillOpacity={0.2} stroke={C.blue} strokeWidth={2} /><text x={95 + R + 4} y={75} fontSize={8.5} fill="var(--muted)">100%</text><text x={95} y={152} textAnchor="middle" fontSize={9.5} fill="var(--muted)">contrast by direction (round = good)</text></svg>
          <Facts items={[['Left and right', pct(lr)], ['Top and bottom', pct(ud)], ['Fineness of the rings', '250 lp/mm, no other']]} />
        </>;
      }
      case 'beads': {
        const b = readBeads(p, s), ref = readBeads(photograph('beads', PERFECT(s)), PERFECT(s)).center.peak;
        return <>
          <div className="tt-zoom"><Zoom t={t} s={s} x={b.center.cx} y={b.center.cy} label="center" /><Zoom t={t} s={s} x={b.corner.cx} y={b.corner.cy} label="corner" /></div>
          <Facts items={[['Width in the center, across × up', `${b.center.x.toFixed(2)} × ${b.center.y.toFixed(2)} µm`], ['Width in the corner, across × up', `${b.corner.x.toFixed(2)} × ${b.corner.y.toFixed(2)} µm`], ['Peak compared with a perfect lens', pct(Math.min(1, b.center.peak / ref))]]} />
        </>;
      }
      case 'ruler': {
        const r = readRuler(p, s), n = p.w, x = Array.from({ length: n }, (_, i) => i), row = Math.floor(((HALF - 3) / (2 * HALF)) * n), y = x.map((i) => p.data[row * n + i]);
        return <>
          <LinePlot height={height} xLabel="pixel number" yLabel="brightness" legend="none" yRange={[0, 1.1]} series={[{ x, y, color: C.blue }]} />
          <Facts items={[['Pixels between the outer marks (60 µm)', (r.marks[6].u - r.marks[0].u).toFixed(1)], ['Pixel size, best fit', `${r.pixel.toFixed(3)} µm`], ['Middle marks only / outer marks only', `${r.middle.toFixed(3)} / ${r.outer.toFixed(3)} µm`]]} />
        </>;
      }
      default: {
        const g = readRichardson(p, s), ok = g.filter((q) => q.c >= SEEN), X = (i: number) => 26 + i * 27;
        return <>
          <svg viewBox="0 0 190 150" className="tt-plot" role="img" aria-label="Contrast of each grating">{g.map((q, i) => <g key={q.nm}><rect x={X(i)} y={118 - 100 * q.c} width={20} height={Math.max(0.5, 100 * q.c)} fill={q.c >= SEEN ? C.blue : C.gray} /><text x={X(i) + 10} y={114 - 100 * q.c} textAnchor="middle" fontSize={9} fill="var(--fg)">{pct(q.c)}</text><text x={X(i) + 10} y={129} textAnchor="middle" fontSize={9} fill="var(--muted)">{q.nm}</text></g>)}<line x1={20} x2={186} y1={98} y2={98} stroke={C.gold} strokeDasharray="4 3" /><text x={95} y={144} textAnchor="middle" fontSize={9.5} fill="var(--muted)">line width in nm (dashed: still visible)</text></svg>
          <Facts items={[['Finest lines you can see', ok.length ? `${ok[ok.length - 1].nm} nm wide` : 'none'], ['Objective for this slide', `NA ${(RICH * s.na).toFixed(2)}`], ['Field', `${((2 * HALF) / RICH).toFixed(0)} µm: ${RICH} times smaller`]]} />
        </>;
      }
    }
  }, [p, t, s, f, height]);
}

/** Close-up of one bead, 8 µm wide. */
function Zoom({ s, x, y, label }: { t: TargetId; s: Scope; x: number; y: number; label: string }) {
  const p = useMemo(() => photograph('beads', s), [s]);
  const [d, n] = useMemo(() => {
    const k = Math.round(9 / p.px), i0 = Math.round((x + HALF) / p.px - 0.5 - k / 2), j0 = Math.round((y + HALF) / p.px - 0.5 - k / 2), o = new Float64Array(k * k); let m = 1e-12;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const a = i0 + i, b = j0 + j, v = a < 0 || b < 0 || a >= p.w || b >= p.w ? 0 : p.data[b * p.w + a]; o[j * k + i] = v; m = Math.max(m, v); }
    return [o.map((v) => Math.sqrt(Math.max(0, v) / m)), k] as const;
  }, [p, x, y]);
  return <Pic data={d} w={n} title={`one point, ${label}`} label={`Close-up of a point in the ${label}`} />;
}
