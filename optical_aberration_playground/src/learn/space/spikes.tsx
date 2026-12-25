/**
 * Diffraction-spike demos: build a spider strut by strut (one rule), then Hubble, Webb and Roman side by
 * side with every strut and mirror edge in the color of the spike it makes. Logic in spikeLogic.ts.
 */
import { useMemo, useState } from 'react';
import { Segmented, Slider } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { SCOPES, broadbandStar, evenStruts, hexCenters, spikeLines, strutPupil, type SpikeLine, type SpikeScope } from './spikeLogic';

const N = 256, D = 100, HALF = 96;
const COLORS = ['#3b8cff', '#f59e0b', '#17b890', '#ee5fa7', '#9b7bff', '#19c3dc'];
const rad = (d: number) => (d * Math.PI) / 180;

function starImage(struts: number[], hex: boolean, obsc: number) {
  const img = broadbandStar(strutPupil(N, D, struts, { hex, obsc }));
  const m = 2 * HALF, out = new Float64Array(m * m), o = N / 2 - HALF;
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) out[y * m + x] = img[(y + o) * N + x + o];
  return out;
}

/** Front view of the mirror. Struts and hexagon edges take the color of the spike line they feed. */
function MirrorView({ lines, hex, obsc, sel, onPick, label }: { lines: SpikeLine[]; hex: boolean; obsc: number; sel: number | null; onPick?: (i: number) => void; label: string }) {
  const R = 88, a = R / 4;
  const op = (i: number) => (sel === null || sel === i ? 1 : 0.15);
  return (
    <svg viewBox="-100 -100 200 200" className="spk-mirror" role="img" aria-label={label}>
      {hex
        ? hexCenters(a).map(([x, y], k) => <polygon key={k} className="spk-glass" points={Array.from({ length: 6 }, (_, v) => `${(x + (a - 1.4) * Math.cos(rad(60 * v))).toFixed(2)},${(-y + (a - 1.4) * Math.sin(rad(60 * v))).toFixed(2)}`).join(' ')} />)
        : <circle r={R} className="spk-glass" />}
      {hex && lines.map((l, i) => l.hexEdge !== undefined && (
        <g key={i} stroke={COLORS[i]} strokeWidth={sel === i ? 3 : 1.8} opacity={op(i)}>
          {hexCenters(a).flatMap(([x, y], k) => [1, -1].map((s) => {
            // the two edges of this segment that run along hexEdge sit at ± the apothem, perpendicular to it
            const e = rad(l.hexEdge!), ap = s * ((a - 1.4) * Math.sqrt(3)) / 2, h = (a - 1.4) / 2;
            const mx = x - ap * Math.sin(e), my = y + ap * Math.cos(e);
            return <line key={`${k}${s}`} x1={mx - h * Math.cos(e)} y1={-(my - h * Math.sin(e))} x2={mx + h * Math.cos(e)} y2={-(my + h * Math.sin(e))} />;
          }))}
        </g>
      ))}
      {lines.map((l, i) => l.struts.map((t) => {
        const p = { x1: 0, y1: 0, x2: (hex ? 94 : R) * Math.cos(rad(t)), y2: -(hex ? 94 : R) * Math.sin(rad(t)) };
        return (
          <g key={t} opacity={op(i)} onClick={onPick && (() => onPick(i))} style={onPick && { cursor: 'pointer' }}>
            <line {...p} stroke="transparent" strokeWidth={16} />
            <line {...p} className="spk-strut-edge" />
            <line {...p} stroke={COLORS[i]} strokeWidth={4} />
          </g>
        );
      }))}
      <circle r={hex ? 9 : obsc * R} className="spk-secondary" />
    </svg>
  );
}

/** Computed star image, with a colored tick at both ends of each spike line. */
function StarView({ img, lines, sel }: { img: Float64Array; lines: SpikeLine[]; sel: number | null }) {
  const overlay = lines.flatMap((l, i) => (sel === null || sel === i ? [0, 180].map((flip) => {
    const c = Math.cos(rad(l.axis + flip)), s = Math.sin(rad(l.axis + flip)), r0 = sel === i ? 0.22 : 0.86;
    return { x1: r0 * c, y1: r0 * s, x2: 0.97 * c, y2: 0.97 * s, color: COLORS[i], width: sel === i ? 1.5 : 4, dash: sel === i };
  }) : []));
  return <Heatmap data={img} nx={2 * HALF} ny={2 * HALF} extent={[-1, 1, -1, 1]} cmap="inferno" log logDecades={5.7} vmin={0} vmax={1} colorbar={false} axes={false} origin="upper" maxWidth={240} smooth overlay={{ lines: overlay }} />;
}

/* ------------------------------------------------------------------ the rule */

export function SpikeRuleLab() {
  const [n, setN] = useState(1);
  const [rot, setRot] = useState(90);
  const struts = useMemo(() => evenStruts(n, rot), [n, rot]);
  const lines = useMemo(() => spikeLines(struts), [struts]);
  const img = useMemo(() => starImage(struts, false, 0.2), [struts]);
  const k = lines.length;
  return (
    <div className="demo">
      <div className="spk-ctl">
        <div><div className="small muted">Number of struts, evenly spaced</div><Segmented value={String(n)} onChange={(v) => setN(+v)} options={[0, 1, 2, 3, 4, 5, 6].map((v) => ({ value: String(v), label: String(v) }))} /></div>
        <div style={{ flex: '1 1 220px' }}><Slider label="Turn the struts" value={rot} min={0} max={180} step={1} digits={0} unit="°" onChange={setRot} /></div>
      </div>
      <div className="sp-pair">
        <figure className="spk-fig"><MirrorView lines={lines} hex={false} obsc={0.2} sel={null} label={`Mirror with ${n} struts`} /><figcaption>front of the telescope</figcaption></figure>
        <figure className="spk-fig"><StarView img={img} lines={lines} sel={null} /><figcaption>computed star image (log brightness)</figcaption></figure>
        <div className="spk-sum" aria-live="polite">
          <div><b>{n}</b> strut{n === 1 ? '' : 's'}</div>
          <div><b>{k}</b> different direction{k === 1 ? '' : 's'}{k < n && <span className="muted"> (opposite struts are parallel)</span>}</div>
          <div className="spk-big">{k === 0 ? 'no spikes, only faint rings' : <>2 × {k} = <b>{2 * k} spikes</b></>}</div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ three telescopes */

const INFO: Record<SpikeScope['id'], { name: string; mirror: string; sum: string; why: string; part: (l: SpikeLine) => [chip: string, text: string] }> = {
  hubble: {
    name: 'Hubble', mirror: 'round 2.4 m mirror, 4 struts',
    sum: '4 struts → 2 directions', why: 'Opposite struts are parallel, so they share a spike line.',
    part: (l) => (l.axis === 0
      ? ['top + bottom struts', 'The top and bottom struts are both vertical, so both spread light left and right, onto the same line.']
      : ['left + right struts', 'The left and right struts are both horizontal, so both spread light up and down, onto the same line.']),
  },
  webb: {
    name: 'Webb', mirror: '18 hexagons, 6.5 m, 3 struts',
    sum: '3 struts + hexagon edges → 4 directions', why: 'Struts and hexagon edges have 3 directions each. The two slanted struts are parallel to hexagon edges, so 2 are shared: 3 + 3 − 2 = 4.',
    part: (l) => (l.hexEdge === undefined
      ? ['vertical strut', 'No hexagon edge is vertical, so this strut has a spike line to itself: the faint horizontal pair.']
      : l.struts.length === 0
        ? ['flat hexagon edges', 'The flat top and bottom edges of all 18 segments spread light up and down. No strut is needed.']
        : [`lower-${l.struts[0] === 240 ? 'left' : 'right'} strut + edges`, `The lower-${l.struts[0] === 240 ? 'left' : 'right'} strut is parallel to one set of slanted hexagon edges, so strut and edges feed the same spike line.`]),
  },
  roman: {
    name: 'Roman', mirror: 'round 2.4 m mirror, 6 struts',
    sum: '6 struts → 6 directions', why: 'The struts come in three narrow V shapes. No two are parallel, so nothing is shared.',
    part: (l) => {
      const t = l.struts[0], v = t < 180 ? 'top' : t < 270 ? 'lower-left' : 'lower-right';
      return [`${v} V, strut ${[82, 202, 322].includes(t) ? 1 : 2}`, `This strut of the ${v} V is parallel to no other strut, so its spike line is its own. Its partner in the V makes the line next to it.`];
    },
  },
};

export function SpikeCompareLab() {
  const [pick, setPick] = useState<{ id: string; i: number } | null>(null);
  const cards = useMemo(() => SCOPES.map((s) => ({ s, lines: spikeLines(s.struts, s.hex), img: starImage(s.struts, s.hex, s.obsc) })), []);
  return (
    <div className="demo">
      <div className="spk-cards">
        {cards.map(({ s, lines, img }) => {
          const info = INFO[s.id], sel = pick?.id === s.id ? pick.i : null;
          const toggle = (i: number) => setPick(sel === i ? null : { id: s.id, i });
          return (
            <section key={s.id} className="spk-card">
              <h4>{info.name}</h4>
              <div className="small muted">{info.mirror}</div>
              <MirrorView lines={lines} hex={s.hex} obsc={s.obsc} sel={sel} onPick={toggle} label={`Front view of ${info.name}: ${info.mirror}`} />
              <StarView img={img} lines={lines} sel={sel} />
              <div className="spk-big"><b>{2 * lines.length} spikes</b></div>
              <div className="small">{info.sum}, × 2</div>
              <div className="spk-chips">
                {lines.map((l, i) => <button key={l.axis} aria-pressed={sel === i} className={sel === i ? 'on' : ''} onClick={() => toggle(i)}><span className="spk-dot" style={{ background: COLORS[i] }} />{info.part(l)[0]}</button>)}
              </div>
              <p className="spk-why" aria-live="polite">{sel === null ? info.why : info.part(lines[sel])[1]}</p>
            </section>
          );
        })}
      </div>
      <p className="note">Top: front view. Bottom: star image computed from that shape through a wide filter, log brightness. A part and the spike it makes have the same color. Strut widths and angles are approximate.</p>
    </div>
  );
}
