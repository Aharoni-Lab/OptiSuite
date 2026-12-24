/**
 * Maxwell's equations, one hands-on picture per law, then light itself: a live 1D simulation in which
 * E and B update each other (Faraday and Ampère–Maxwell, leapfrogged on a Yee grid) and a traveling
 * wave appears. Turning off Maxwell's displacement term ε₀∂E/∂t stops the wave.
 */
import { useMemo, useRef, useState } from 'react';
import { Kind, Segmented, Slider, Tex, useAnimation } from '../ui/controls';
import { CrossingBeamsPart } from './crossingBeams';

type P = [number, number];
type LawId = 'gauss-e' | 'gauss-b' | 'faraday' | 'ampere';

const LAWS: { id: LawId; name: string; eq: string; words: string }[] = [
  { id: 'gauss-e', name: "Gauss's law", eq: '\\nabla\\cdot\\mathbf E = \\frac{\\rho}{\\varepsilon_0}', words: 'Electric field lines start on positive charges and end on negative ones. Count the lines leaving any closed surface: you get the charge inside.' },
  { id: 'gauss-b', name: 'No magnetic charges', eq: '\\nabla\\cdot\\mathbf B = 0', words: 'Magnetic field lines never start or end; they close on themselves. Whatever enters a closed surface also leaves it.' },
  { id: 'faraday', name: "Faraday's law", eq: '\\nabla\\times\\mathbf E = -\\frac{\\partial \\mathbf B}{\\partial t}', words: 'A changing magnetic field makes the electric field curl around it. A steady one does nothing. (Generators and transformers.)' },
  { id: 'ampere', name: 'Ampère–Maxwell law', eq: '\\nabla\\times\\mathbf B = \\mu_0\\mathbf J + \\mu_0\\varepsilon_0\\frac{\\partial \\mathbf E}{\\partial t}', words: "Currents make the magnetic field curl around them, and so does a changing electric field: Maxwell's addition, the term that makes light possible." },
];

const ROT = (a: number): P => [Math.cos(a), Math.sin(a)];
function Arrow({ at, dir, len = 8, cls }: { at: P; dir: P; len?: number; cls: string }) {
  const [x, y] = at, [dx, dy] = dir, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  const tip: P = [x + ux * len / 2, y + uy * len / 2], back: P = [x - ux * len / 2, y - uy * len / 2];
  const w = Math.min(4, len * 0.45);
  return <polygon points={`${tip[0]},${tip[1]} ${back[0] - uy * w},${back[1] + ux * w} ${back[0] + uy * w},${back[1] - ux * w}`} className={cls} />;
}

/* ───────── 1. Gauss: count lines through a loop ───────── */
function GaussE() {
  const [q, setQ] = useState(2);
  const [ox, setOx] = useState(170);
  const C: P = [170, 100], O: P = [ox, 100], R = 46, per = 6;
  const n = Math.abs(q) * per;
  const lines = Array.from({ length: n }, (_, k) => (2 * Math.PI * k) / n + 0.21);
  let out = 0, inn = 0;
  const marks: { p: P; out: boolean }[] = [];
  for (const a of lines) {
    const u = ROT(a), d: P = [C[0] - O[0], C[1] - O[1]];
    const b = u[0] * d[0] + u[1] * d[1], c = d[0] * d[0] + d[1] * d[1] - R * R, disc = b * b - c;
    if (disc <= 0) continue;
    for (const t of [-b - Math.sqrt(disc), -b + Math.sqrt(disc)]) {
      if (t < 9 || t > 400) continue;
      const leaving = t + b > 0; // moving along u, distance from O increases
      const isOut = q > 0 ? leaving : !leaving;
      if (isOut) out++; else inn++;
      marks.push({ p: [C[0] + u[0] * t, C[1] + u[1] * t], out: isOut });
    }
  }
  const inside = Math.hypot(C[0] - O[0], C[1] - O[1]) < R;
  return (
    <div>
      <div className="cols cols-2">
        <Slider label="Charge (units)" value={q} min={-3} max={3} step={1} onChange={(v) => setQ(Math.round(v))} />
        <Slider label="Move the closed loop" value={ox} min={40} max={300} step={1} onChange={setOx} />
      </div>
      <figure className="fig mx-fig">
        <svg viewBox="0 0 340 200" role="img" aria-label="Electric field lines of a charge crossing a closed loop">
          <defs><clipPath id="mx-clip-e"><rect x={0} y={0} width={340} height={200} /></clipPath></defs>
          <g clipPath="url(#mx-clip-e)">
            {lines.map((a) => { const u = ROT(a); return <g key={a}><line x1={C[0] + u[0] * 9} y1={C[1] + u[1] * 9} x2={C[0] + u[0] * 400} y2={C[1] + u[1] * 400} className="mx-eline" /><Arrow at={[C[0] + u[0] * 30, C[1] + u[1] * 30]} dir={q > 0 ? u : [-u[0], -u[1]]} cls="mx-e-f" /></g>; })}
          </g>
          <circle cx={O[0]} cy={O[1]} r={R} className="mx-loop" />
          {marks.map((m, i) => <circle key={i} cx={m.p[0]} cy={m.p[1]} r={2.6} className={m.out ? 'mx-out' : 'mx-in'} />)}
          <circle cx={C[0]} cy={C[1]} r={9} className={q > 0 ? 'mx-pos' : q < 0 ? 'mx-neg' : 'mx-zero'} />
          <text x={C[0]} y={C[1] + 3.5} textAnchor="middle" className="mx-sign">{q > 0 ? '+' : q < 0 ? '−' : '0'}</text>
          <text x={O[0]} y={O[1] - R - 5} textAnchor="middle" className="tiny">closed surface</text>
        </svg>
        <figcaption><span className="mx-out-k">●</span> line leaving: {out} · <span className="mx-in-k">●</span> line entering: {inn} · net {out - inn} = {per} × (charge inside = {inside ? q : 0}). Move the loop off the charge: every line that enters also leaves. <span className="fig-kind">Field lines drawn {per} per unit charge.</span></figcaption>
      </figure>
    </div>
  );
}

/* ───────── 2. No magnetic charges: dipole lines through a loop ───────── */
function GaussB() {
  const [ox, setOx] = useState(215);
  const [oy, setOy] = useState(80);
  const C: P = [170, 100], O: P = [ox, oy], R = 38;
  const loops = useMemo(() => {
    const out: P[][] = [];
    for (const L of [24, 40, 60, 86]) for (const s of [1, -1]) {
      const pts: P[] = [];
      for (let i = 0; i <= 120; i++) { const th = (Math.PI * i) / 120; const r = L * Math.sin(th) ** 2; pts.push([C[0] + 1.55 * r * Math.cos(th), C[1] - s * r * Math.sin(th)]); }
      out.push(pts);
    }
    return out;
  }, []);
  let out = 0, inn = 0;
  const marks: { p: P; out: boolean }[] = [];
  for (const pts of loops) for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const da = Math.hypot(a[0] - O[0], a[1] - O[1]) - R, db = Math.hypot(b[0] - O[0], b[1] - O[1]) - R;
    if (da < 0 && db >= 0) { out++; marks.push({ p: b, out: true }); } else if (da >= 0 && db < 0) { inn++; marks.push({ p: b, out: false }); }
  }
  return (
    <div>
      <div className="cols cols-2">
        <Slider label="Loop left–right" value={ox} min={40} max={300} step={1} onChange={setOx} />
        <Slider label="Loop up–down" value={oy} min={40} max={160} step={1} onChange={setOy} />
      </div>
      <figure className="fig mx-fig">
        <svg viewBox="0 0 340 200" role="img" aria-label="Magnetic field lines of a bar magnet: closed loops">
          {loops.map((pts, i) => <g key={i}><polyline points={pts.map((p) => p.join(',')).join(' ')} className="mx-bline" /><Arrow at={pts[60]} dir={[pts[61][0] - pts[59][0], pts[61][1] - pts[59][1]]} cls="mx-b-f" /></g>)}
          <rect x={C[0] - 26} y={C[1] - 7} width={26} height={14} className="mx-mag-s" />
          <rect x={C[0]} y={C[1] - 7} width={26} height={14} className="mx-mag-n" />
          <text x={C[0] - 13} y={C[1] + 3.5} textAnchor="middle" className="mx-sign">S</text>
          <text x={C[0] + 13} y={C[1] + 3.5} textAnchor="middle" className="mx-sign">N</text>
          <circle cx={O[0]} cy={O[1]} r={R} className="mx-loop" />
          {marks.map((m, i) => <circle key={i} cx={m.p[0]} cy={m.p[1]} r={2.6} className={m.out ? 'mx-out' : 'mx-in'} />)}
        </svg>
        <figcaption><span className="mx-out-k">●</span> leaving: {out} · <span className="mx-in-k">●</span> entering: {inn} · net {out - inn}. Wherever you put the loop, even around one pole, the net is zero: field lines are closed (inside the magnet they run from S to N). Cutting a magnet gives two magnets, never a lone pole. <span className="fig-kind">Schematic.</span></figcaption>
      </figure>
    </div>
  );
}

/* ───────── 3. Faraday: a changing B makes E curl ───────── */
function Faraday() {
  const [w, setW] = useState(1.5);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  useAnimation(playing, 1, (dt) => setT((x) => x + dt));
  const B = Math.sin(w * t), dB = w * Math.cos(w * t), emf = -dB;
  const cx = 104, cy = 100, R = 62;
  const grid: P[] = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j <= 5) grid.push([cx + i * 20, cy + j * 20]);
  const hist = Array.from({ length: 80 }, (_, i) => t - (79 - i) * 0.05);
  const scaleDB = Math.max(1, 3);
  return (
    <div>
      <div className="row tight">
        <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <div style={{ flex: 1, minWidth: 200 }}><Slider label="How fast B changes (ω)" value={w} min={0} max={3} step={0.05} onChange={setW} /></div>
      </div>
      <figure className="fig mx-fig">
        <svg viewBox="0 0 340 200" role="img" aria-label="A changing magnetic field through a loop induces a circulating electric field">
          {grid.map(([x, y]) => {
            const s = Math.abs(B) * 6.5;
            return B >= 0
              ? <g key={`${x},${y}`}><circle cx={x} cy={y} r={s} className="mx-bmark" /><circle cx={x} cy={y} r={Math.min(1.4, s)} className="mx-b-f" /></g>
              : <g key={`${x},${y}`} className="mx-bmark-x"><line x1={x - s * 0.7} y1={y - s * 0.7} x2={x + s * 0.7} y2={y + s * 0.7} /><line x1={x - s * 0.7} y1={y + s * 0.7} x2={x + s * 0.7} y2={y - s * 0.7} /><circle cx={x} cy={y} r={s} className="mx-bmark" /></g>;
          })}
          <circle cx={cx} cy={cy} r={R} className="mx-loop" />
          {Array.from({ length: 10 }, (_, k) => {
            const a = (2 * Math.PI * k) / 10, p: P = [cx + R * Math.cos(a), cy - R * Math.sin(a)];
            const len = Math.abs(emf) / scaleDB * 22;
            const dir: P = [-Math.sin(a) * Math.sign(emf), -Math.cos(a) * Math.sign(emf)];
            return len > 1 ? <Arrow key={k} at={p} dir={dir} len={len} cls="mx-e-f" /> : null;
          })}
          <text x={cx} y={cy + R + 16} textAnchor="middle" className="tiny">{B >= 0 ? 'B out of the page (⊙)' : 'B into the page (⊗)'}</text>
          {/* traces */}
          <g transform="translate(196 40)">
            <line x1={0} y1={50} x2={136} y2={50} className="axis-solid" />
            <polyline points={hist.map((tt, i) => `${i * 1.7},${50 - 36 * Math.sin(w * tt)}`).join(' ')} className="mx-trace-b" />
            <polyline points={hist.map((tt, i) => `${i * 1.7},${50 + (36 / scaleDB) * w * Math.cos(w * tt)}`).join(' ')} className="mx-trace-e" />
            <text x={0} y={-6} className="tiny c-r">B through the loop</text>
            <text x={0} y={112} className="tiny c-mr">E around it = −dB/dt</text>
          </g>
        </svg>
        <figcaption>{w === 0 ? 'B is steady: no electric field is induced, however strong B is.' : `The E arrows follow the rate of change of B, not B itself: largest when B crosses zero, zero when B peaks. Their direction opposes the change (Lenz's law). Faster change (larger ω) → stronger E.`} <span className="fig-kind">Schematic.</span></figcaption>
      </figure>
    </div>
  );
}

/* ───────── 4. Ampère–Maxwell: the charging capacitor ───────── */
function AmpereMaxwell() {
  const [I, setI] = useState(1);
  const [lx, setLx] = useState(70);
  const [maxwell, setMaxwell] = useState(true);
  const y = 100, p1 = 140, p2 = 200; // plates shorter than the loop: it encloses all of the E flux
  const inGap = lx > p1 && lx < p2;
  const through = inGap ? 0 : I;
  const disp = inGap && maxwell ? I : 0;
  const Bmag = through + disp;
  const arrowsLen = Math.abs(Bmag) * 12;
  return (
    <div>
      <div className="cols cols-2">
        <Slider label="Current I charging the capacitor" value={I} min={-1.5} max={1.5} step={0.05} onChange={setI} />
        <Slider label="Move the loop along the wire" value={lx} min={30} max={310} step={1} onChange={setLx} />
      </div>
      <label className="ctl check"><input type="checkbox" checked={maxwell} onChange={(e) => setMaxwell(e.target.checked)} /> Include Maxwell's term ε₀∂E/∂t</label>
      <figure className="fig mx-fig">
        <svg viewBox="0 0 340 200" role="img" aria-label="Magnetic field around a wire and around the gap of a charging capacitor">
          <line x1={8} y1={y} x2={p1} y2={y} className="mx-wire" />
          <line x1={p2} y1={y} x2={332} y2={y} className="mx-wire" />
          <line x1={p1} y1={y - 28} x2={p1} y2={y + 28} className="mx-plate" />
          <line x1={p2} y1={y - 28} x2={p2} y2={y + 28} className="mx-plate" />
          {I !== 0 && [40, 100, 250, 300].map((x) => <Arrow key={x} at={[x, y]} dir={[Math.sign(I), 0]} len={9} cls="mx-cur-f" />)}
          {I !== 0 && [-20, -10, 0, 10, 20].map((d) => <g key={d}><line x1={p1 + 4} y1={y + d} x2={p2 - 4} y2={y + d} className="mx-eline" /><Arrow at={[(p1 + p2) / 2, y + d]} dir={[Math.sign(I), 0]} len={7} cls="mx-e-f" /></g>)}
          <text x={(p1 + p2) / 2} y={y - 46} textAnchor="middle" className="tiny c-mr">E growing</text>
          <text x={60} y={y - 8} textAnchor="middle" className="tiny">current I</text>
          {/* the loop, seen at an angle */}
          <ellipse cx={lx} cy={y} rx={11} ry={38} className="mx-loop" />
          {arrowsLen > 0.5 && <>
            <Arrow at={[lx, y - 38]} dir={[0 - 1 * Math.sign(Bmag), 0]} len={Math.min(18, arrowsLen)} cls="mx-b-f" />
            <Arrow at={[lx, y + 38]} dir={[Math.sign(Bmag), 0]} len={Math.min(18, arrowsLen)} cls="mx-b-f" />
          </>}
          <text x={lx} y={y + 56} textAnchor="middle" className="tiny c-r">B around the loop {Math.abs(Bmag) < 1e-9 ? '= 0' : `∝ ${Math.abs(Bmag).toFixed(2)}`}</text>
          {inGap && !maxwell && Math.abs(I) > 0 && <text x={170} y={190} textAnchor="middle" className="mx-warn">Contradiction: B would vanish just by sliding the loop into the gap</text>}
        </svg>
        <figcaption>Through the loop: current {through.toFixed(2)}{inGap ? `, changing E flux ε₀ dΦ_E/dt = ${(maxwell ? I : 0).toFixed(2)}${maxwell ? '' : ' (ignored)'}` : ''}. Around the wire, the current makes B curl. In the gap no charge flows, yet {maxwell ? 'the growing E makes exactly the same B: the circuit stays consistent.' : 'without Maxwell\'s term nothing would make B there.'} <span className="fig-kind">Schematic.</span></figcaption>
      </figure>
    </div>
  );
}

/* ───────── light from Maxwell: 1D leapfrog (Yee) simulation ───────── */
export const N = 320, SRC = 40, SLAB0 = 190, SLAB1 = 260;

export class Yee1D {
  e = new Float64Array(N); h = new Float64Array(N); epsR = new Float64Array(N).fill(1); t = 0;
  setIndex(n: number) { this.epsR.fill(1); for (let i = SLAB0; i < SLAB1; i++) this.epsR[i] = n * n; }
  reset() { this.e.fill(0); this.h.fill(0); this.t = 0; }
  /** Faraday: B changes where E has a slope. Right boundary: simple absorbing condition (valid in vacuum at Courant number 1). */
  stepB() { const { e, h } = this; h[N - 1] = h[N - 2]; for (let m = 0; m < N - 1; m++) h[m] += e[m + 1] - e[m]; }
  /** Ampère–Maxwell: E changes where B has a slope (only if the ε₀∂E/∂t term is kept). */
  stepE(maxwell: boolean, source: (t: number) => number) {
    const { e, h, epsR } = this;
    if (maxwell) { e[0] = e[1]; for (let m = 1; m < N; m++) e[m] += (h[m] - h[m - 1]) / epsR[m]; }
    e[SRC] += source(this.t);
    this.t++;
  }
}

function LightFromMaxwell() {
  const sim = useRef<Yee1D | null>(null);
  if (!sim.current) { sim.current = new Yee1D(); sim.current.setIndex(1.5); }
  const [, force] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [mode, setMode] = useState<'pulse' | 'wave'>('pulse');
  const [n, setN] = useState(1.5);
  const [maxwell, setMaxwell] = useState(true);
  const [last, setLast] = useState<'B' | 'E' | 'both'>('both');
  const t0 = useRef(0);
  const source = (t: number) => {
    const tt = t - t0.current;
    if (mode === 'pulse') return Math.exp(-((((tt % 480) - 30) / 9) ** 2)); // a new pulse every 480 steps
    return Math.min(1, tt / 60) * 0.5 * Math.sin((2 * Math.PI * tt) / 40);
  };
  const acc = useRef(0);
  useAnimation(playing, 1, (dt) => {
    acc.current += dt * 90; // grid steps per second
    const k = Math.min(6, Math.floor(acc.current));
    acc.current -= k;
    for (let i = 0; i < k; i++) { sim.current!.stepB(); sim.current!.stepE(maxwell, source); }
    if (k) { setLast('both'); force((x) => x + 1); }
  });
  const restart = (m = mode) => { sim.current!.reset(); t0.current = 0; setMode(m); force((x) => x + 1); };
  const halfStep = () => {
    setPlaying(false);
    if (last === 'B') { sim.current!.stepE(maxwell, source); setLast('E'); } else { sim.current!.stepB(); setLast('B'); }
    force((x) => x + 1);
  };
  const s = sim.current;
  const xs = (i: number) => 14 + (i / (N - 1)) * 316;
  const lane = (arr: Float64Array, y0: number, amp: number) => {
    const pts: string[] = [];
    for (let i = 0; i < N; i += 2) pts.push(`${xs(i).toFixed(1)},${(y0 - Math.max(-1.6, Math.min(1.6, arr[i])) * amp).toFixed(1)}`);
    return pts.join(' ');
  };
  const R = ((n - 1) / (n + 1)) ** 2;
  const c = 1 / Math.sqrt(1.25663706212e-6 * 8.8541878128e-12); // CODATA 2018 μ₀, ε₀
  return (
    <div className="demo light-sim">
      <div className="row tight">
        <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="btn small" onClick={halfStep} title="Advance half a step: alternately Faraday (B) and Ampère–Maxwell (E)">Half step</button>
        <Segmented small value={mode} onChange={(m) => restart(m)} options={[{ value: 'pulse', label: 'Pulse' }, { value: 'wave', label: 'Continuous wave' }]} />
        <button className="btn small" onClick={() => restart()}>Restart</button>
      </div>
      <div className="cols cols-2">
        <Slider label="Refractive index of the glass slab" value={n} min={1} max={3} step={0.05} onChange={(v) => { setN(v); s.setIndex(v); }} />
        <label className="ctl check"><input type="checkbox" checked={maxwell} onChange={(e) => { setMaxwell(e.target.checked); restart(); }} /> Keep Maxwell's term ε₀∂E/∂t</label>
      </div>
      <div className="mx-sim-eqs">
        <div className={`mx-eq ${last !== 'E' ? 'on' : ''}`}><Tex>{'\\frac{\\partial B}{\\partial t} = -\\frac{\\partial E}{\\partial x}'}</Tex><span>Faraday: B changes where E has a slope</span></div>
        <div className={`mx-eq ${last !== 'B' ? 'on' : ''} ${maxwell ? '' : 'off'}`}><Tex>{'\\varepsilon\\frac{\\partial E}{\\partial t} = -\\frac{1}{\\mu_0}\\frac{\\partial B}{\\partial x}'}</Tex><span>Ampère–Maxwell: E changes where B has a slope{maxwell ? '' : ' (switched off)'}</span></div>
      </div>
      <figure className="fig mx-fig">
        <svg viewBox="0 0 340 190" role="img" aria-label="Electric and magnetic fields along a line, updating each other into a traveling wave">
          <rect x={xs(SLAB0)} y={8} width={xs(SLAB1) - xs(SLAB0)} height={164} className="mx-slab" opacity={n > 1.001 ? 1 : 0.25} />
          <text x={(xs(SLAB0) + xs(SLAB1)) / 2} y={184} textAnchor="middle" className="tiny">glass, n = {n.toFixed(2)}</text>
          <line x1={14} y1={50} x2={330} y2={50} className="axis-solid faint-axis" />
          <line x1={14} y1={130} x2={330} y2={130} className="axis-solid faint-axis" />
          <polyline points={lane(s.e, 50, 30)} className="mx-trace-e" />
          <polyline points={lane(s.h, 130, 30)} className="mx-trace-b" />
          <text x={16} y={16} className="tiny c-mr">E (electric)</text>
          <text x={16} y={96} className="tiny c-r">B (magnetic)</text>
          <line x1={xs(SRC)} y1={8} x2={xs(SRC)} y2={172} className="ring" />
          <text x={xs(SRC)} y={184} textAnchor="middle" className="tiny">source</text>
        </svg>
        <figcaption>{maxwell
          ? <>E and B take turns: each one changes where the other has a slope, so the disturbance moves on by itself at c (one grid cell per step), and in the glass at c/n = {(1 / n).toFixed(2)} c, wavelength shortened by n. At each surface a fraction ((n−1)/(n+1))² = {(100 * R).toFixed(1)}% is reflected. From the constants, c = 1/√(μ₀ε₀) = {Math.round(c).toLocaleString('en-US')} m/s.</>
          : <>Without ε₀∂E/∂t, E has no law that changes it: E stays where the source puts it, B just piles up beside it, and <b>nothing travels</b>. Maxwell's term is what turns electricity and magnetism into light.</>} <span className="fig-kind">Yee leapfrog simulation in normalized units (Courant number 1).</span></figcaption>
      </figure>
    </div>
  );
}

export function MaxwellSection() {
  const [law, setLaw] = useState<LawId>('gauss-e');
  const L = LAWS.find((l) => l.id === law)!;
  return (
    <div className="maxwell">
      <h3>Maxwell's equations, by hand</h3>
      <p>Four laws describe every electric and magnetic field, and therefore all of light. Click one to play with it.</p>
      <div className="mx-laws" role="tablist">
        {LAWS.map((l, i) => (
          <button key={l.id} role="tab" aria-selected={law === l.id} className={`mx-law ${law === l.id ? 'on' : ''}`} onClick={() => setLaw(l.id)}>
            <span className="mx-num">{i + 1}</span><span className="mx-name">{l.name}</span><Tex>{l.eq}</Tex>
          </button>
        ))}
      </div>
      <div className="demo">
        <p className="simple">{L.words}</p>
        {law === 'gauss-e' && <GaussE />}
        {law === 'gauss-b' && <GaussB />}
        {law === 'faraday' && <Faraday />}
        {law === 'ampere' && <AmpereMaxwell />}
        <p className="note">Pictures of the laws in their integral form (flux through a closed surface, circulation around a loop). <Kind k="exact" /> for the laws; drawings <Kind k="illustrative" /></p>
      </div>
      <h3>Put laws 3 and 4 together: light</h3>
      <p>In empty space there are no charges or currents, so only Faraday and Ampère–Maxwell remain, and they feed each other. Watch a pulse launch itself:</p>
      <LightFromMaxwell />
      <CrossingBeamsPart />
    </div>
  );
}
