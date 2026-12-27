/**
 * the sensors chapter, other kinds of image sensors: CCD versus CMOS readout (animated), rolling versus global
 * shutter (simulated propeller), event cameras (a live DVS simulation next to a frame camera and an
 * x–t plot), and a gallery of special sensors. The math lives in sensorTypesLogic.ts (tested).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Kind, Segmented, Slider, Tex, Toggle } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import { useArcadeCanvas, useLoop } from './games/common';
import { AtLevel, Callout, LessonBlock, T } from './kit';
import * as S from './sensorTypesLogic';

/* ------------------------------------------------------------------ shared animation helpers */

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** True while the element is on screen (always true where IntersectionObserver is missing). */
function useOnScreen(ref: RefObject<Element | null>) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => setOn(es.some((e) => e.isIntersecting)), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return on;
}

/** Play state that starts paused for prefers-reduced-motion and only runs while the demo is visible. */
function usePlay() {
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const box = useRef<HTMLDivElement>(null);
  const visible = useOnScreen(box);
  return { playing, setPlaying, box, running: playing && visible };
}

function PlayButton({ playing, onClick }: { playing: boolean; onClick: () => void }) {
  return <button className="btn primary st-play" aria-pressed={playing} onClick={onClick}>{playing ? '❚❚ Pause' : '▶ Play'}</button>;
}

/** A small low-resolution RGBA buffer blitted (pixelated) onto a larger canvas. */
class PixBuf {
  c: HTMLCanvasElement | null = null; ctx: CanvasRenderingContext2D | null = null; img: ImageData | null = null;
  constructor(public w: number, public h: number) {
    if (typeof document === 'undefined') return;
    this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h;
    this.ctx = this.c.getContext('2d');
    this.img = this.ctx ? this.ctx.createImageData(w, h) : null;
  }
  set(i: number, r: number, g: number, b: number) { const d = this.img?.data; if (!d) return; d[4 * i] = r; d[4 * i + 1] = g; d[4 * i + 2] = b; d[4 * i + 3] = 255; }
  blit(dst: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    if (!this.ctx || !this.img || !this.c) return;
    this.ctx.putImageData(this.img, 0, 0);
    dst.imageSmoothingEnabled = false;
    dst.drawImage(this.c, x, y, w, h);
  }
}
const usePixBuf = (w: number, h: number) => { const r = useRef<PixBuf | null>(null); if (!r.current) r.current = new PixBuf(w, h); return r.current; };

/* ================================================================== 1. CCD versus CMOS readout */

const RC = 5;
// charge in each pixel (row 0 at the top): a small smiling face, so the read-out image is recognizable
const CHARGE = [
  0.15, 0.9, 0.15, 0.9, 0.15,
  0.15, 0.9, 0.15, 0.9, 0.15,
  0.15, 0.15, 0.15, 0.15, 0.15,
  0.9, 0.15, 0.15, 0.15, 0.9,
  0.15, 0.9, 0.9, 0.9, 0.15,
];
const ease = (f: number) => f * f * (3 - 2 * f);
const CELL = 28, GX = 14, GY = 24;
const cx = (x: number) => GX + CELL * x + CELL / 2;
const REG_Y = GY + RC * CELL + 8; // top of the serial register / column ADCs
const cyCcd = (y: number) => (y <= RC - 1 ? GY + CELL * y + CELL / 2 : GY + CELL * (RC - 1) + CELL / 2 + (y - (RC - 1)) * (REG_Y + 12 - (GY + CELL * (RC - 1) + CELL / 2)));
const gray = (q: number) => { const v = Math.round(30 + 215 * q); return `rgb(${v},${v},${v})`; };

function OutImage({ read, x = 200, y = 44 }: { read: boolean[]; x?: number; y?: number }) {
  return (
    <g>
      <text x={x + 25} y={y - 6} textAnchor="middle" className="tiny">output image</text>
      {CHARGE.map((q, i) => <rect key={i} x={x + (i % RC) * 10} y={y + Math.floor(i / RC) * 10} width={10} height={10} className="st-outcell" style={read[i] ? { fill: gray(q) } : undefined} />)}
    </g>
  );
}

function CcdFig({ s }: { s: number }) {
  const k = Math.floor(s), f = ease(s - k);
  const per = RC + 1, sub = k % per, done = k >= S.ccdSteps(RC, RC);
  const pos = CHARGE.map((_, i) => S.ccdPacketPos(Math.floor(i / RC), i % RC, RC, RC, k, f));
  const phase = done ? 'all pixels read' : sub === 0 ? 'parallel shift: every row moves down one' : `serial shift ${sub} of ${RC}: the register moves one pixel to the amplifier`;
  return (
    <figure className="fig st-fig">
      <svg viewBox="0 0 260 248" role="img" aria-label="CCD readout: charge packets shift row by row into a serial register and out through one amplifier">
        <text x={4} y={12} className="fig-title">CCD: the charge moves</text>
        <rect x={GX - 3} y={GY - 3} width={RC * CELL + 6} height={RC * CELL + 6} rx={3} className={`st-area ${!done && sub === 0 ? 'on' : ''}`} />
        {CHARGE.map((_, i) => <rect key={i} x={GX + (i % RC) * CELL + 1} y={GY + Math.floor(i / RC) * CELL + 1} width={CELL - 2} height={CELL - 2} rx={2} className="st-cell" />)}
        <rect x={GX - 3} y={REG_Y} width={RC * CELL + 6} height={24} rx={3} className={`st-reg ${!done && sub > 0 ? 'on' : ''}`} />
        {Array.from({ length: RC }, (_, c) => <rect key={c} x={GX + c * CELL + 1} y={REG_Y + 2} width={CELL - 2} height={20} rx={2} className="st-cell" />)}
        <text x={GX + (RC * CELL) / 2} y={REG_Y + 36} textAnchor="middle" className="tiny">serial (horizontal) register</text>
        <polygon points={`${GX + RC * CELL + 6},${REG_Y + 2} ${GX + RC * CELL + 6},${REG_Y + 22} ${GX + RC * CELL + 26},${REG_Y + 12}`} className="st-amp" />
        <text x={GX + RC * CELL + 16} y={REG_Y + 50} textAnchor="middle" className="tiny">the one amplifier</text>
        <path d={`M ${GX + RC * CELL + 26} ${REG_Y + 12} H 225 V 96`} className="st-wire" />
        {pos.map((p, i) => !p.read && <circle key={i} cx={cx(p.x)} cy={cyCcd(p.y)} r={3 + 8 * Math.sqrt(CHARGE[i])} className="st-packet" />)}
        <OutImage read={pos.map((p) => p.read)} />
        <text x={4} y={244} className="tiny">{phase}</text>
      </svg>
    </figure>
  );
}

function CmosFig({ s }: { s: number }) {
  const k = Math.floor(s), f = ease(s - k), row = Math.min(RC, k);
  const read = CHARGE.map((_, i) => Math.floor(i / RC) < row);
  const phase = row >= RC ? 'all rows read: waiting for the CCD' : `row ${row + 1} selected: all ${RC} columns convert at once`;
  return (
    <figure className="fig st-fig">
      <svg viewBox="0 0 260 248" role="img" aria-label="CMOS readout: each pixel has its own amplifier; one row at a time is connected to column ADCs that convert in parallel">
        <text x={4} y={12} className="fig-title">CMOS: an amplifier in every pixel</text>
        {row < RC && <rect x={GX - 3} y={GY + row * CELL} width={RC * CELL + 6} height={CELL} rx={3} className="st-rowsel" />}
        {CHARGE.map((q, i) => {
          const r = Math.floor(i / RC), c = i % RC, x = GX + c * CELL, y = GY + r * CELL;
          return (
            <g key={i}>
              <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={2} className="st-cell" />
              <polygon points={`${x + 19},${y + 17} ${x + 19},${y + 25} ${x + 25},${y + 21}`} className="st-amp" />
              {!read[i] && !(r === row && f > 0.15) && <circle cx={x + 11} cy={y + 12} r={2 + 6 * Math.sqrt(q)} className="st-packet" />}
            </g>
          );
        })}
        {Array.from({ length: RC }, (_, c) => <line key={c} x1={GX + c * CELL + 25} y1={GY} x2={GX + c * CELL + 25} y2={REG_Y} className="st-wire" />)}
        {Array.from({ length: RC }, (_, c) => <g key={c}><rect x={GX + c * CELL + 3} y={REG_Y} width={CELL - 6} height={20} rx={2} className="st-adc" /><text x={GX + c * CELL + CELL / 2} y={REG_Y + 13} textAnchor="middle" className="tiny">ADC</text></g>)}
        {row < RC && f > 0.15 && CHARGE.slice(row * RC, row * RC + RC).map((q, c) => (
          <circle key={c} cx={GX + c * CELL + 25} cy={GY + row * CELL + 21 + (REG_Y - GY - row * CELL - 21) * Math.min(1, (f - 0.15) / 0.85)} r={2 + 3 * Math.sqrt(q)} className="st-signal" />
        ))}
        <text x={GX + (RC * CELL) / 2} y={REG_Y + 36} textAnchor="middle" className="tiny">column ADCs (one per column)</text>
        <path d={`M ${GX + RC * CELL} ${REG_Y + 10} H 225 V 96`} className="st-wire" />
        <text x={6} y={GY + RC * CELL / 2} className="tiny" transform={`rotate(-90 ${6} ${GY + (RC * CELL) / 2})`} textAnchor="middle">row select</text>
        <OutImage read={read} />
        <text x={4} y={244} className="tiny">{phase}</text>
      </svg>
    </figure>
  );
}

export function CcdCmosReadout() {
  const { playing, setPlaying, box, running } = usePlay();
  const [s, setS] = useState(0);
  const total = S.ccdSteps(RC, RC);
  useLoop(running, (dt) => setS((v) => (v + dt * 3 > total + 2.5 ? 0 : v + dt * 3)));
  const k = Math.floor(s);
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <PlayButton playing={playing} onClick={() => setPlaying(!playing)} />
        <button className="btn" onClick={() => setS(Math.min(total, Math.floor(s) + 1))}>Step ▸</button>
        <button className="btn" onClick={() => setS(0)}>Restart</button>
        <span className="small muted">Same clock for both: one CCD transfer = one CMOS row time.</span>
      </div>
      <div className="st-pair">
        <CcdFig s={s} />
        <CmosFig s={s} />
      </div>
      <div className="st-stats">
        <span>CCD: <b>{S.ccdPixelsRead(RC, RC, k)}</b>/{RC * RC} pixels after {Math.min(k, total)} transfers (needs {total})</span>
        <span>CMOS: <b>{S.cmosPixelsRead(RC, RC, k)}</b>/{RC * RC} pixels after {Math.min(k, RC)} row times (needs {RC})</span>
      </div>
      <p className="note">Packet size ∝ √charge. In a CCD every packet is passed hand to hand ("bucket brigade") through up to R + C transfers, each with a charge-transfer efficiency of about 0.99999, and converted by one amplifier. In CMOS the charge is converted to a voltage inside the pixel; a row-select switch connects one row at a time to the column lines. <Kind k="illustrative" /></p>
    </div>
  );
}

/** SNR versus photons per pixel for CCD, sCMOS and EMCCD: why electron multiplication wins only in the dimmest light. */
export function SensorSnrPlot() {
  const [gain, setGain] = useState(300);
  const N = useMemo(() => Array.from({ length: 120 }, (_, i) => Math.pow(10, -0.5 + (i / 119) * 4.5)), []);
  const ccd = N.map((n) => S.snrWithGain(n, 0.9, 6));
  const scmos = N.map((n) => S.snrWithGain(n, 0.95, 1.6));
  const em = N.map((n) => S.snrWithGain(n, 0.95, 50, gain));
  const ideal = N.map((n) => Math.sqrt(n));
  // the photon level below which the EMCCD beats the sCMOS
  let cross = NaN;
  for (let i = 1; i < N.length; i++) if (em[i - 1] >= scmos[i - 1] && em[i] < scmos[i]) cross = N[i];
  return (
    <div className="demo">
      <div className="cols cols-2"><Slider label="EM gain" value={gain} min={1} max={1000} log onChange={setGain} info="Gain of the electron-multiplying register. 1 = an ordinary CCD readout with 50 e⁻ read noise." /></div>
      <LinePlot height={220} logX logY xLabel="photons per pixel per frame" yLabel="SNR" series={[
        { x: N, y: ideal, label: 'perfect detector (QE 1, no noise)', color: 'var(--muted)', dash: '4 3' },
        { x: N, y: ccd, label: 'cooled CCD (QE 0.9, 6 e⁻)', color: '#7b5cc4' },
        { x: N, y: scmos, label: 'BSI sCMOS (QE 0.95, 1.6 e⁻)', color: '#2f6fdb', width: 2 },
        { x: N, y: em, label: `EMCCD (QE 0.95, gain ${Math.round(gain)}, F² = ${gain > 1 ? 2 : 1})`, color: '#d9532c', width: 2 },
      ]} legend="tl" />
      <p className="note">{Number.isFinite(cross) ? <>The EMCCD gives the higher SNR below about <b>{fmt(cross, 2)} photons per pixel</b>; above that its excess noise (like halving the QE) makes the sCMOS better.</> : <>At this gain the EMCCD never beats the sCMOS: the read noise is not divided enough.</>} Dark current neglected. <Kind k="exact" /></p>
    </div>
  );
}

/* ================================================================== 2. rolling versus global shutter */

const RS_N = 96, RS_SIZE = 140, RS_SWEEP = 1.8, RS_HOLD = 0.9;
type RsObj = 'propeller' | 'car';

/** Scene value (0…1, then shaded) at (u, v) ∈ [−1, 1]² at time t. */
function rsScene(obj: RsObj, u: number, v: number, t: number, speed: number, blades: number) {
  if (obj === 'propeller') return S.propellerCovered(u / 0.9, v / 0.9, 2 * Math.PI * speed * t, blades) ? 1 : 0;
  // a car with a tall pole on it, moving right at `speed` frame widths per second, wrapping around
  const span = 3.2, x0 = -1.6 + ((((speed * 2 * t) % span) + span) % span);
  const du = u - x0;
  const body = Math.abs(du) < 0.42 && v > 0.25 && v < 0.6;
  const cab = Math.abs(du + 0.05) < 0.24 && v > 0.05 && v <= 0.25;
  const pole = Math.abs(du - 0.3) < 0.035 && v > -0.85 && v <= 0.25;
  const wheel = Math.hypot(du - 0.26, v - 0.62) < 0.1 || Math.hypot(du + 0.26, v - 0.62) < 0.1;
  return body || cab || pole || wheel ? 1 : 0;
}

export function RollingShutterLab() {
  const { playing, setPlaying, box, running } = usePlay();
  const [obj, setObj] = useState<RsObj>('propeller');
  const [readoutMs, setReadout] = useState(20);
  const [speed, setSpeed] = useState(8);
  const [blades, setBlades] = useState(3);
  const [flash, setFlash] = useState(false);
  const { ref, ctx } = useArcadeCanvas(480, 156);
  const bufs = [usePixBuf(RS_N, RS_N), usePixBuf(RS_N, RS_N), usePixBuf(RS_N, RS_N)];
  const st = useRef({ ph: 0, t0: 0.0123 });
  const readout = readoutMs / 1000;

  const draw = useCallback(() => {
    const c = ctx(); if (!c) return;
    const { ph, t0 } = st.current;
    const tau = t0 + Math.min(1, ph / RS_SWEEP) * readout;
    const tFlash = t0 + 0.62 * readout, tExp = 0.25 * readout;
    const shade = (on: number, row: number, lit: boolean, b: PixBuf, i: number) => {
      const sky = [186 + (row / RS_N) * 40, 208 + (row / RS_N) * 30, 236 + (row / RS_N) * 8];
      let col = on ? [32, 44, 64] : sky;
      if (lit) col = col.map((v) => v + (255 - v) * 0.55);
      b.set(i, col[0], col[1], col[2]);
    };
    const tG = t0 + readout / 2;
    for (let j = 0; j < RS_N; j++) {
      const v = (2 * j + 1) / RS_N - 1, tr = S.rowTime(j, RS_N, readout, t0);
      const captured = tr <= tau || ph >= RS_SWEEP;
      for (let i = 0; i < RS_N; i++) {
        const u = (2 * i + 1) / RS_N - 1, k = j * RS_N + i;
        shade(rsScene(obj, u, v, tau, speed, blades), j, flash && Math.abs(tau - tFlash) < 0.04 * readout, bufs[0], k);
        shade(rsScene(obj, u, v, tG, speed, blades), j, flash && Math.abs(tG - tFlash) <= tExp / 2, bufs[1], k);
        if (captured) shade(rsScene(obj, u, v, tr, speed, blades), j, flash && Math.abs(tr - tFlash) <= tExp / 2, bufs[2], k);
        else bufs[2].set(k, 42, 47, 56);
      }
    }
    c.clearRect(0, 0, 480, 156);
    bufs.forEach((b, n) => b.blit(c, 10 + n * 160, 8, RS_SIZE, RS_SIZE));
    if (ph < RS_SWEEP) {
      const y = 8 + (Math.min(1, ph / RS_SWEEP)) * RS_SIZE;
      c.strokeStyle = '#ff4d3d'; c.lineWidth = 2;
      for (const x of [10, 330]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + RS_SIZE, y); c.stroke(); }
    }
  }, [ctx, obj, readout, speed, blades, flash]); // eslint-disable-line react-hooks/exhaustive-deps

  useLoop(running, (dt) => {
    const s = st.current; s.ph += dt;
    if (s.ph > RS_SWEEP + RS_HOLD) { s.ph = 0; s.t0 += readout * 1.37 + 0.0173; }
    draw();
  });
  useEffect(() => { draw(); }, [draw]);

  const skew = S.rollingSkewDeg(speed, readout);
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <PlayButton playing={playing} onClick={() => setPlaying(!playing)} />
        <Segmented value={obj} onChange={setObj} options={[{ value: 'propeller', label: 'Spinning propeller' }, { value: 'car', label: 'Passing car' }]} />
        <Toggle label="Flash during the readout" value={flash} onChange={setFlash} />
      </div>
      <div className="cols cols-3">
        <Slider label="Readout time (top to bottom)" value={readoutMs} min={0.5} max={60} log unit="ms" onChange={setReadout} />
        <Slider label={obj === 'propeller' ? 'Propeller speed' : 'Car speed'} value={speed} min={0.5} max={60} log unit={obj === 'propeller' ? 'rev/s' : 'widths/s'} onChange={setSpeed} />
        {obj === 'propeller' && <Slider label="Blades" value={blades} min={2} max={6} step={1} digits={0} onChange={setBlades} />}
      </div>
      <div className="st-canvas-wrap"><canvas ref={ref} className="st-canvas" role="img" aria-label="A moving object, its global-shutter picture and its rolling-shutter picture" /></div>
      <div className="st-tri small"><span>Scene, slowed down (red line: the row being read)</span><span>Global shutter: all rows at once</span><span>Rolling shutter: row by row</span></div>
      <div className="st-stats">
        {obj === 'propeller'
          ? <span>The propeller turns <b>{fmt(skew, 3)}°</b> while the frame is read ({fmt(skew / 360, 2)} turns).</span>
          : <span>A vertical pole leans by <b>{fmt(S.rollingShear(speed, readout) * 100, 3)}%</b> of the frame width from top to bottom.</span>}
        <span>Row time {fmt((readout / RS_N) * 1e6, 3)} µs for this {RS_N}-row sensor ({fmt((readout / 3000) * 1e6, 3)} µs for a 3000-row one).</span>
      </div>
      <p className="note">The exposure is taken as very short, so there is no motion blur: the distortion is purely from rows being exposed at different times. With the flash on, each row is exposed for a quarter of the readout time and only the rows exposing at the flash instant are lit. <Kind k="numerical" /></p>
    </div>
  );
}

/* ================================================================== 3. event cameras */

const EW = 64, EH = 48, XT_ROWS = 96, EPS = 1e-3, BA_RATE = 0.5;
type EvObj = 'dot' | 'bar';
const BG = (() => {
  const b = new Float32Array(EW * EH);
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++)
    b[y * EW + x] = 0.27 + 0.09 * Math.sin(0.33 * x + 0.21 * y) * Math.cos(0.19 * y - 0.07 * x) + 0.05 * Math.sin(0.8 * x + 1) * Math.sin(0.65 * y) + 0.04 * Math.cos(0.11 * (x - y));
  return b;
})();
const OBJ = {
  dot: { I: 1, hx: 6.5, hy: 6.5, pos: (v: number, t: number) => { const w = v / 15; return { x: 32 + 15 * Math.cos(w * t), y: 24 + 15 * Math.sin(w * t) }; }, cov: (dx: number, dy: number) => 1 - S.smoothstep(3.8, 5.2, Math.hypot(dx, dy)) },
  bar: { I: 0.03, hx: 4, hy: 14.5, pos: (v: number, t: number) => { const span = EW + 16; return { x: -8 + ((((v * t) % span) + span) % span), y: 24 }; }, cov: (dx: number, dy: number) => (1 - S.smoothstep(2, 3.4, Math.abs(dx))) * (1 - S.smoothstep(12, 13.4, Math.abs(dy))) },
};
const randn = () => { let u = 0; while (u === 0) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
const poisson = (m: number) => { if (m > 30) return Math.max(0, Math.round(m + Math.sqrt(m) * randn())); let k = 0, p = Math.random(); const L = Math.exp(-m); while (p > L) { k++; p *= Math.random(); } return k; };

interface EvSim {
  t: number; ref: Float32Array; prev: Float32Array; thr: Float32Array; lastT: Float64Array; lastP: Int8Array;
  acc: Float32Array; expT: number; frameK: number; shown: Float32Array; xtOn: Float32Array; xtOff: Float32Array;
  topBin: number; binDt: number; frames: number[]; hist: { dt: number; n: number }[]; total: number;
}
function newSim(obj: EvObj, speed: number, binDt: number): EvSim {
  const o = OBJ[obj], p = o.pos(speed, 0);
  const shown = new Float32Array(EW * EH), ref = new Float32Array(EW * EH);
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
    const i = y * EW + x, I = BG[i] + (o.I - BG[i]) * o.cov(x - p.x, y - p.y);
    shown[i] = I; ref[i] = Math.log(I + EPS);
  }
  return {
    t: 0, ref, prev: ref.slice(), thr: new Float32Array(EW * EH), lastT: new Float64Array(EW * EH).fill(-1e9), lastP: new Int8Array(EW * EH),
    acc: new Float32Array(EW * EH), expT: 0, frameK: 0, shown, xtOn: new Float32Array(EW * XT_ROWS), xtOff: new Float32Array(EW * XT_ROWS),
    topBin: 0, binDt, frames: [], hist: [], total: 0,
  };
}

export function EventCameraLab() {
  const { playing, setPlaying, box, running } = usePlay();
  const [obj, setObj] = useState<EvObj>('dot');
  const [C, setC] = useState(0.2);
  const [speed, setSpeed] = useState(150);
  const [fps, setFps] = useState(30);
  const [win, setWin] = useState(30);
  const [noise, setNoise] = useState(true);
  const [slow, setSlow] = useState(false);
  const [stats, setStats] = useState({ rate: 0, total: 0 });
  const frameCv = useArcadeCanvas(256, 192), evCv = useArcadeCanvas(256, 192), xtCv = useArcadeCanvas(256, 192);
  const fBuf = usePixBuf(EW, EH), eBuf = usePixBuf(EW, EH), xBuf = usePixBuf(EW, XT_ROWS);
  const slowF = slow ? 0.1 : 1;
  const binDt = (0.3 * slowF) / XT_ROWS;
  const sim = useRef<EvSim>(newSim('dot', 150, binDt));
  const statT = useRef(0);

  // restart on a new object or time base; new thresholds when C or noise change
  useEffect(() => { sim.current = newSim(obj, speed, binDt); }, [obj, binDt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const s = sim.current; for (let i = 0; i < s.thr.length; i++) s.thr[i] = noise ? Math.max(0.3 * C, C * (1 + 0.1 * randn())) : C; }, [C, noise, obj, binDt]);
  useEffect(() => { const s = sim.current; s.frameK = Math.ceil(s.t * fps); s.acc.fill(0); s.expT = 0; }, [fps]);

  const step = (dtSim: number) => {
    const s = sim.current, o = OBJ[obj];
    const Tf = 1 / fps, Te = 0.5 * Tf;
    const nSub = Math.min(64, Math.max(1, Math.ceil((speed * dtSim) / 0.4), Math.ceil(dtSim / (Te / 2))));
    const h = dtSim / nSub;
    const newTop = Math.floor((s.t + dtSim) / s.binDt), shift = newTop - s.topBin;
    if (shift > 0) {
      for (const a of [s.xtOn, s.xtOff]) { if (shift >= XT_ROWS) a.fill(0); else { a.copyWithin(shift * EW, 0, (XT_ROWS - shift) * EW); a.fill(0, 0, shift * EW); } }
      s.topBin = newTop;
    }
    let n = 0, ta = s.t;
    const record = (i: number, p: 1 | -1, te: number) => {
      s.lastT[i] = te; s.lastP[i] = p; n++;
      const row = s.topBin - Math.floor(te / s.binDt);
      if (row >= 0 && row < XT_ROWS) (p > 0 ? s.xtOn : s.xtOff)[row * EW + (i % EW)] += 1;
    };
    const emit = (i: number, p: 1 | -1, frac: number) => record(i, p, ta + frac * h);
    let prevPos = o.pos(speed, s.t);
    for (let k = 0; k < nSub; k++) {
      ta = s.t + k * h; const tb = ta + h;
      const pos = o.pos(speed, tb);
      const x0 = Math.max(0, Math.floor(Math.min(prevPos.x, pos.x) - o.hx)), x1 = Math.min(EW - 1, Math.ceil(Math.max(prevPos.x, pos.x) + o.hx));
      const y0 = Math.max(0, Math.floor(Math.min(prevPos.y, pos.y) - o.hy)), y1 = Math.min(EH - 1, Math.ceil(Math.max(prevPos.y, pos.y) + o.hy));
      const fStart = s.frameK * Tf, w = Math.max(0, Math.min(tb, fStart + Te) - Math.max(ta, fStart));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * EW + x, I = BG[i] + (o.I - BG[i]) * o.cov(x - pos.x, y - pos.y);
        S.dvsPixel(s.ref, s.prev, i, Math.log(I + EPS), s.thr[i], emit);
        if (w > 0) s.acc[i] += (I - BG[i]) * w;
      }
      s.expT += w;
      while (tb >= (s.frameK + 1) * Tf) {
        if (s.expT > 0) for (let i = 0; i < EW * EH; i++) s.shown[i] = BG[i] + s.acc[i] / s.expT;
        s.frames.push(s.frameK * Tf + Te / 2); s.frameK++; s.acc.fill(0); s.expT = 0;
      }
      prevPos = pos;
    }
    if (noise) { const m = poisson(BA_RATE * EW * EH * dtSim); for (let j = 0; j < m; j++) record(Math.floor(Math.random() * EW * EH), Math.random() < 0.5 ? 1 : -1, s.t + Math.random() * dtSim); }
    s.t += dtSim; s.total += n;
    s.hist.push({ dt: dtSim, n });
    let span = 0; for (let j = s.hist.length - 1; j >= 0; j--) { span += s.hist[j].dt; if (span > 0.5 * slowF + 0.05) { s.hist.splice(0, j); break; } }
    s.frames = s.frames.filter((tf) => s.topBin - Math.floor(tf / s.binDt) < XT_ROWS);
  };

  const draw = () => {
    const s = sim.current, w = (win / 1000) * slowF;
    for (let i = 0; i < EW * EH; i++) { const g = 255 * Math.pow(Math.min(1, Math.max(0, s.shown[i])), 1 / 2.2); fBuf.set(i, g, g, g); }
    for (let i = 0; i < EW * EH; i++) {
      const age = s.t - s.lastT[i], a = age < w ? 1 - age / w : 0;
      const [r, g, b] = s.lastP[i] > 0 ? [70, 185, 255] : [255, 84, 70];
      eBuf.set(i, 26 + (r - 26) * a, 30 + (g - 30) * a, 37 + (b - 37) * a);
    }
    for (let i = 0; i < EW * XT_ROWS; i++) {
      const on = Math.min(1, s.xtOn[i] / 2), off = Math.min(1, s.xtOff[i] / 2);
      xBuf.set(i, Math.min(255, 26 + 229 * off + 44 * on), Math.min(255, 30 + 54 * off + 155 * on), Math.min(255, 37 + 33 * off + 218 * on));
    }
    const fc = frameCv.ctx(), ec = evCv.ctx(), xc = xtCv.ctx();
    if (fc) fBuf.blit(fc, 0, 0, 256, 192);
    if (ec) eBuf.blit(ec, 0, 0, 256, 192);
    if (xc) {
      xBuf.blit(xc, 0, 0, 256, 192);
      xc.strokeStyle = 'rgba(235,240,250,0.45)'; xc.lineWidth = 1; xc.setLineDash?.([4, 3]);
      for (const tf of s.frames) { const y = (s.topBin - Math.floor(tf / s.binDt) + 0.5) * 2; xc.beginPath(); xc.moveTo(0, y); xc.lineTo(256, y); xc.stroke(); }
      xc.setLineDash?.([]);
    }
  };

  useLoop(running, (dt) => {
    step(dt * slowF); draw();
    statT.current += dt;
    if (statT.current > 0.25) {
      statT.current = 0;
      const hs = sim.current.hist, T = hs.reduce((a, b) => a + b.dt, 0), N = hs.reduce((a, b) => a + b.n, 0);
      setStats({ rate: T > 0 ? N / T : 0, total: sim.current.total });
    }
  });
  useEffect(() => { draw(); }); // keep the still picture current when paused

  const frameBits = S.frameBitsPerSec(EW, EH, fps), evBits = S.eventBitsPerSec(stats.rate);
  const blurPx = (speed * 0.5) / fps;
  return (
    <div className="demo" ref={box}>
      <div className="row tight">
        <PlayButton playing={playing} onClick={() => setPlaying(!playing)} />
        <button className="btn" onClick={() => { step(0.01 * slowF); draw(); setStats((v) => ({ ...v, total: sim.current.total })); }}>Advance {slow ? '1' : '10'} ms</button>
        <Segmented value={obj} onChange={setObj} options={[{ value: 'dot', label: 'Orbiting bright dot' }, { value: 'bar', label: 'Dark bar passing' }]} />
        <Toggle label="Sensor noise" value={noise} onChange={setNoise} info={`Background-activity events (${BA_RATE} per pixel per second) and a 10% pixel-to-pixel spread of the threshold C.`} />
        <Toggle label="Slow motion (×0.1)" value={slow} onChange={setSlow} />
      </div>
      <div className="cols cols-2">
        <Slider label="Contrast threshold C" value={C} min={0.05} max={0.8} step={0.01} digits={2} unit="log units" onChange={setC} info="An event fires when ln I has changed by C since the pixel's last event: C = 0.2 is a 22% change in brightness." />
        <Slider label="Object speed" value={speed} min={10} max={1000} log unit="px/s" onChange={setSpeed} />
        <Slider label="Frame camera rate" value={fps} min={2} max={240} log unit="fps" onChange={setFps} info="Exposure is half the frame period (a 180° shutter)." />
        <Slider label="Event display window" value={win} min={3} max={200} log unit="ms" onChange={setWin} info="How long an event stays visible (fading) on the event display." />
      </div>
      <div className="st-ev-grid">
        <div><canvas ref={frameCv.ref} className="st-canvas" role="img" aria-label="Frame camera picture with motion blur" /><div className="st-cap"><b>(a) Frame camera</b>, {fmt(fps, 3)} fps, exposure {fmt(500 / fps, 3)} ms: blur ≈ {fmt(blurPx, 2)} px; nothing is seen between frames.</div></div>
        <div><canvas ref={evCv.ref} className="st-canvas" role="img" aria-label="Event stream: ON events in blue, OFF events in red, fading with age" /><div className="st-cap"><b>(b) Event camera</b>: <span className="st-on">● ON</span> (brighter) and <span className="st-off">● OFF</span> (darker) events of the last {fmt(win, 3)} ms. The static background is invisible.</div></div>
        <div><canvas ref={xtCv.ref} className="st-canvas" role="img" aria-label="Space-time plot: event x position against time; dashed lines mark frame-camera exposures" /><div className="st-cap"><b>(c) Space–time (x–t)</b>: every event at its column x (→) and time (↓, newest on top, {fmt(300 * slowF, 3)} ms tall). Dashed lines: frame exposures. The slope of a trace is the speed.</div></div>
      </div>
      <div className="st-stats">
        <span>Events: <b>{Math.round(stats.rate).toLocaleString('en-US')}</b> /s → <b>{fmt(evBits / 1000, 3)}</b> kbit/s at 32 bit per event</span>
        <span>Frames: {EW}×{EH} px × {fmt(fps, 3)} fps × 8 bit = <b>{fmt(frameBits / 1000, 3)}</b> kbit/s, whatever the scene does</span>
        <span>Total events: {stats.total.toLocaleString('en-US')}</span>
      </div>
      <p className="note">A {EW}×{EH}-pixel simulation of an ideal DVS pixel (logarithmic, asynchronous, exact event timing between simulation sub-steps; no refractory period or photoreceptor bandwidth limit). Rates are per simulated second. Try a fast object with a low frame rate, a high threshold, or the bar with noise off: then a still scene produces no data at all. <Kind k="numerical" /></p>
    </div>
  );
}

/** One pixel's log intensity and the events it fires: the event condition, drawn exactly. */
export function EventPixelFig() {
  const [C, setC] = useState(0.25);
  const { t, I } = useMemo(() => {
    const t = Array.from({ length: 400 }, (_, k) => k / 399);
    const I = t.map((x) => Math.exp(0.15 + 1.1 * Math.exp(-(((x - 0.3) / 0.09) ** 2)) - 0.7 * S.smoothstep(0.55, 0.75, x) + 0.12 * Math.sin(18 * x)));
    return { t, I };
  }, []);
  const ev = useMemo(() => S.eventsFromSeries(t, I, C), [t, I, C]);
  const X = (x: number) => 40 + x * 420, Y = (l: number) => 120 - l * 60;
  const pts = t.map((x, k) => `${X(x).toFixed(1)},${Y(Math.log(I[k])).toFixed(1)}`).join(' ');
  // the reference level that each event leaves behind
  let ref = Math.log(I[0]);
  const steps: string[] = [`${X(0)},${Y(ref)}`];
  for (const e of ev) { steps.push(`${X(e.t)},${Y(ref)}`); ref += e.p * C; steps.push(`${X(e.t)},${Y(ref)}`); }
  steps.push(`${X(1)},${Y(ref)}`);
  return (
    <div className="demo">
      <figure className="fig fig-wide st-fig">
        <svg viewBox="0 0 480 220" role="img" aria-label="Log intensity of one pixel over time, its stepped reference level and the ON and OFF events it fires">
          <line x1={40} y1={175} x2={465} y2={175} className="st-axis" /><text x={466} y={186} textAnchor="end" className="tiny">time →</text>
          <text x={14} y={100} textAnchor="middle" className="tiny" transform="rotate(-90 14 100)">log intensity</text>
          <polyline points={steps.join(' ')} className="st-refline" />
          <polyline points={pts} className="st-logi" />
          {ev.map((e, k) => <line key={k} x1={X(e.t)} y1={e.p > 0 ? 196 : 184} x2={X(e.t)} y2={e.p > 0 ? 184 : 196} className={e.p > 0 ? 'st-evon' : 'st-evoff'} markerEnd={`url(#st-ah-${e.p > 0 ? 'on' : 'off'})`} />)}
          <defs>
            <marker id="st-ah-on" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L10,5 L0,10 z" className="st-evon-h" /></marker>
            <marker id="st-ah-off" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L10,5 L0,10 z" className="st-evoff-h" /></marker>
          </defs>
          <text x={40} y={212} className="tiny">events: <tspan className="st-on">▲ ON</tspan> = brighter by C, <tspan className="st-off">▼ OFF</tspan> = darker by C · {ev.filter((e) => e.p > 0).length} ON, {ev.filter((e) => e.p < 0).length} OFF</text>
          <text x={40} y={14} className="tiny"><tspan className="st-logi-t">━ log I(t)</tspan>  <tspan className="st-ref-t">━ reference level (moves by ±C at each event)</tspan></text>
        </svg>
        <figcaption>One event-camera pixel. It remembers the log intensity at its last event (stepped line) and fires a new event the moment the present value has moved C away, then moves its reference by C. Fast changes give dense events, slow drifts give sparse ones, a constant value gives none. <span className="fig-kind">Exact for an ideal pixel.</span></figcaption>
      </figure>
      <div className="cols cols-2"><Slider label="Contrast threshold C" value={C} min={0.05} max={0.6} step={0.01} digits={2} unit="log units" onChange={setC} /></div>
    </div>
  );
}

/* ================================================================== 4. gallery of other sensors */

function Icon({ children, label }: { children: ReactNode; label: string }) {
  return <svg className="st-icon" viewBox="0 0 72 56" role="img" aria-label={label}>{children}</svg>;
}
const ICONS: Record<string, ReactNode> = {
  spad: (
    <Icon label="SPAD: one photon triggers an avalanche, giving a digital pulse">
      {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={4 + c * 11} y={8 + r * 11} width={10} height={10} rx={2} className={r === 1 && c === 1 ? 'st-i-hot' : 'st-i-cell'} />))}
      <path d="M 25 2 q 3 -3 6 0 t 6 0" className="st-i-photon" />
      <path d="M 42 40 H 48 V 16 H 50 V 40 H 56 V 22 H 58 V 40 H 70" className="st-i-line" />
      <text x={54} y={52} textAnchor="middle" className="st-i-t">counts</text>
    </Icon>
  ),
  tof: (
    <Icon label="Time of flight: a light pulse goes out and comes back delayed">
      <rect x={2} y={18} width={12} height={20} rx={2} className="st-i-cell" />
      <rect x={60} y={10} width={8} height={36} rx={1} className="st-i-obj" />
      <path d="M 14 24 H 58" className="st-i-ray" markerEnd="url(#st-i-ah)" /><path d="M 58 32 H 16" className="st-i-ray" markerEnd="url(#st-i-ah)" />
      <defs><marker id="st-i-ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L10,5 L0,10 z" className="st-i-ahead" /></marker></defs>
      <path d="M 4 52 H 10 V 44 H 14 V 52 H 30 V 44 H 34 V 52 H 50" className="st-i-line" />
      <text x={36} y={16} textAnchor="middle" className="st-i-t">d = c t / 2</text>
    </Icon>
  ),
  bayer: (
    <Icon label="Bayer mosaic of red, green and blue filters">
      {Array.from({ length: 16 }, (_, k) => { const r = Math.floor(k / 4), c = k % 4; const col = r % 2 === 0 ? (c % 2 === 0 ? '#e0453a' : '#3fae4a') : (c % 2 === 0 ? '#3fae4a' : '#2f6fdb'); return <rect key={k} x={14 + c * 11} y={4 + r * 11} width={10.5} height={10.5} style={{ fill: col }} />; })}
    </Icon>
  ),
  stacked: (
    <Icon label="Stacked photodiodes: blue absorbed near the surface, red deepest">
      <rect x={10} y={6} width={52} height={12} style={{ fill: '#2f6fdb' }} /><rect x={10} y={20} width={52} height={12} style={{ fill: '#3fae4a' }} /><rect x={10} y={34} width={52} height={12} style={{ fill: '#e0453a' }} />
      <text x={36} y={15} textAnchor="middle" className="st-i-tw">~0.2 µm</text><text x={36} y={29} textAnchor="middle" className="st-i-tw">~0.6 µm</text><text x={36} y={43} textAnchor="middle" className="st-i-tw">~2 µm</text>
    </Icon>
  ),
  wheel: (
    <Icon label="Filter wheel in front of a monochrome sensor">
      {['#e0453a', '#3fae4a', '#2f6fdb', '#9a6ad6', '#e0b33a', '#8a8f99'].map((col, k) => { const a0 = (k * Math.PI) / 3, a1 = a0 + Math.PI / 3; return <path key={k} d={`M 26 28 L ${26 + 22 * Math.cos(a0)} ${28 + 22 * Math.sin(a0)} A 22 22 0 0 1 ${26 + 22 * Math.cos(a1)} ${28 + 22 * Math.sin(a1)} Z`} style={{ fill: col, opacity: 0.85 }} />; })}
      <circle cx={26} cy={28} r={4} className="st-i-cell" />
      <rect x={54} y={14} width={12} height={28} className="st-i-mono" />
    </Icon>
  ),
  polar: (
    <Icon label="2×2 super-pixel of micro-polarizers at 0, 45, 90 and 135 degrees">
      {[0, 45, 135, 90].map((a, k) => { const x = 18 + (k % 2) * 18, y = 6 + Math.floor(k / 2) * 18; return (
        <g key={a}><clipPath id={`st-pc${k}`}><rect x={x} y={y} width={17} height={17} /></clipPath><rect x={x} y={y} width={17} height={17} className="st-i-cell" />
          <g clipPath={`url(#st-pc${k})`}><g transform={`rotate(${-a} ${x + 8.5} ${y + 8.5})`}>{[-6, -3, 0, 3, 6].map((o) => <line key={o} x1={x + 8.5 + o} y1={y - 2} x2={x + 8.5 + o} y2={y + 19} className="st-i-wire" />)}</g></g>
        </g>); })}
      <rect x={18} y={6} width={36} height={36} className="st-i-frame" />
      <text x={36} y={53} textAnchor="middle" className="st-i-t">4 angles</text>
    </Icon>
  ),
  line: (
    <Icon label="Line-scan camera: one row of pixels, the object moves past">
      <rect x={6} y={8} width={60} height={30} rx={2} className="st-i-obj" />
      {Array.from({ length: 12 }, (_, k) => <rect key={k} x={6 + k * 5} y={21} width={4.4} height={4} className="st-i-hot" />)}
      <path d="M 36 52 V 42" className="st-i-ray" markerEnd="url(#st-i-ah2)" />
      <defs><marker id="st-i-ah2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L10,5 L0,10 z" className="st-i-ahead" /></marker></defs>
      <text x={44} y={52} className="st-i-t">motion</text>
    </Icon>
  ),
  ingaas: (
    <Icon label="InGaAs sensor: a light-absorbing InGaAs layer bump-bonded onto a silicon readout chip">
      <rect x={6} y={6} width={60} height={14} className="st-i-ingaas" /><text x={36} y={16} textAnchor="middle" className="st-i-tw">InGaAs</text>
      {Array.from({ length: 7 }, (_, k) => <circle key={k} cx={11 + k * 8.4} cy={25} r={3} className="st-i-bump" />)}
      <rect x={6} y={30} width={60} height={14} className="st-i-si" /><text x={36} y={40} textAnchor="middle" className="st-i-tw">Si readout</text>
      <text x={36} y={54} textAnchor="middle" className="st-i-t">0.9–1.7 µm</text>
    </Icon>
  ),
  bolo: (
    <Icon label="Microbolometer: a thin membrane on thin legs above the substrate heats up when it absorbs infrared">
      <path d="M 14 4 q 3 -3 6 0 t 6 0 t 6 0" className="st-i-heat" /><path d="M 40 4 q 3 -3 6 0 t 6 0 t 6 0" className="st-i-heat" />
      <rect x={12} y={14} width={48} height={5} className="st-i-membrane" />
      <path d="M 14 19 L 10 38 M 58 19 L 62 38" className="st-i-line" />
      <rect x={4} y={38} width={64} height={10} className="st-i-si" />
      <text x={36} y={33} textAnchor="middle" className="st-i-t">gap ≈ λ/4</text>
    </Icon>
  ),
  pmt: (
    <Icon label="Photomultiplier tube: photocathode, chain of dynodes, anode">
      <rect x={2} y={10} width={68} height={36} rx={14} className="st-i-tube" />
      <line x1={8} y1={16} x2={8} y2={40} className="st-i-cathode" />
      {[0, 1, 2, 3, 4].map((k) => <line key={k} x1={18 + k * 9} y1={k % 2 ? 18 : 38} x2={24 + k * 9} y2={k % 2 ? 18 : 38} className="st-i-dyn" />)}
      <path d="M 8 28 L 21 37 L 30 19 L 39 37 L 48 19 L 57 37 L 64 28" className="st-i-ecas" />
      <line x1={64} y1={20} x2={64} y2={36} className="st-i-dyn" />
      <text x={36} y={54} textAnchor="middle" className="st-i-t">gain ~10⁶</text>
    </Icon>
  ),
};

const GALLERY: { key: string; title: ReactNode; body: ReactNode }[] = [
  { key: 'spad', title: <><T id="spad">SPAD arrays</T>: counting single photons</>, body: <>A single-photon avalanche diode is biased above breakdown (Geiger mode): one photo-electron triggers a self-sustaining avalanche, a digital pulse timed to tens of picoseconds, after which a quench circuit resets it (dead time of about 10–100 ns). Arrays of SPADs count photons with no read noise at all and time-stamp them for lidar and fluorescence-lifetime imaging; dark counts, afterpulsing, crosstalk and a lower fill factor are the price.</> },
  { key: 'tof', title: <><T id="time-of-flight">Time-of-flight</T> depth sensors</>, body: <>Each pixel measures distance from the delay of light from a synchronized source. Direct ToF times the returning pulse (usually with SPADs): 1 ns of round trip is 15 cm. Indirect ToF modulates the light at 20–200 MHz and measures the phase φ of the return in each pixel: d = cφ/(4πf), which repeats every c/(2f) (7.5 m at 20 MHz). Sunlight, multipath and dark or shiny surfaces are the usual errors.</> },
  { key: 'bayer', title: <>Color: the <T id="bayer-filter">Bayer mosaic</T></>, body: <>A 2×2 pattern of red, two green and blue filters over the pixels; demosaicing interpolates the two missing colors at every pixel. Simple and single-shot, but each filter throws away about two-thirds of the light and colors are sampled more coarsely than the pixel pitch (color aliasing).</> },
  { key: 'stacked', title: <>Color: stacked photodiodes (Foveon-style)</>, body: <>Silicon absorbs short wavelengths near the surface and long wavelengths deeper, so three photodiodes stacked in depth record three colors at every pixel without a mosaic. The depth responses overlap strongly, so turning them into RGB amplifies noise, especially in dim light.</> },
  { key: 'wheel', title: <>Color: monochrome + filter wheel</>, body: <>A monochrome sensor takes one exposure per filter. Every channel has full resolution and the filters can be chosen freely (fluorescence emission bands, narrow astronomical lines), but the channels are taken at different times, so moving scenes show color fringes.</> },
  { key: 'polar', title: <>Polarization sensors</>, body: <>Wire-grid micro-polarizers at 0°, 45°, 90° and 135° on a 2×2 super-pixel measure the linear Stokes parameters S₀ = (I₀ + I₄₅ + I₉₀ + I₁₃₅)/2, S₁ = I₀ − I₉₀, S₂ = I₄₅ − I₁₃₅ in one shot, giving the degree and angle of linear polarization. Used for stress birefringence, glare removal, surface normals and transparent objects; circular polarization needs an extra retarder.</> },
  { key: 'line', title: <>Line-scan cameras</>, body: <>A single row (or a few rows) of pixels, read at 10–200 kHz; the second image dimension comes from moving the object (a web of paper or steel, a conveyor, a document) or the camera (pushbroom satellites). TDI (time-delay-integration) versions shift the charge in step with the motion to collect many times more light without blur.</> },
  { key: 'ingaas', title: <>InGaAs SWIR sensors</>, body: <>Silicon is transparent beyond about 1.1 µm (its 1.12 eV bandgap). InGaAs, with a 0.75 eV gap, absorbs out to about 1.7 µm (2.6 µm in extended versions); the InGaAs photodiode array is bump-bonded onto a silicon readout chip. Used to see through silicon wafers, sort by moisture and plastic type, image through haze, and for NIR-II in-vivo fluorescence; dark current is higher, so these sensors are usually thermoelectrically cooled.</> },
  { key: 'bolo', title: <>Thermal <T id="microbolometer">microbolometers</T></>, body: <>An uncooled thermal camera absorbs 8–14 µm radiation in a thin membrane (vanadium oxide or amorphous silicon) suspended on thin legs over the readout chip; the membrane warms by millikelvin and its resistance changes. No photons are counted, so it sees heat in total darkness through germanium or chalcogenide lenses, with a noise-equivalent temperature difference around 30–50 mK and a thermal time constant near 10 ms (moving things smear).</> },
  { key: 'pmt', title: <><T id="pmt">Photomultiplier tubes</T></>, body: <>A photocathode emits an electron per detected photon (QE 20–45%); 8–12 dynodes each multiply it by secondary emission, for a total gain of 10⁵–10⁷ in nanoseconds. A PMT has one "pixel": point-scanning confocal and two-photon microscopes, flow cytometers and spectrometers build the image or spectrum by scanning. Hybrid detectors and silicon photomultipliers (SiPM, arrays of SPADs) do the same job in solid state.</> },
];

export function SensorGallery() {
  return (
    <div className="st-cards">
      {GALLERY.map((g) => (
        <div key={g.key} className="st-card">
          <div className="st-card-icon">{ICONS[g.key]}</div>
          <div><div className="st-card-title">{g.title}</div><div className="st-card-body">{g.body}</div></div>
        </div>
      ))}
    </div>
  );
}

export function SensorComparisonTable() {
  const rows: [ReactNode, string, string, string, string][] = [
    [<>CMOS / <T id="scmos">sCMOS</T> frame camera</>, 'photons integrated per pixel per frame', 'frame period, ~1–30 ms', '60–90 dB (dual-gain sCMOS ~90 dB)', 'phones, machine vision, widefield and light-sheet microscopy'],
    [<T id="ccd">CCD</T>, 'same, read through one or a few amplifiers', 'readout 0.1–10 s for large chips', '70–90 dB', 'astronomy (large, uniform, very low dark current), legacy scientific'],
    [<T id="emccd">EMCCD</T>, 'same, multiplied before readout', 'frame, ~10–100 fps', 'reduced at high EM gain', 'single-molecule and photon-starved imaging'],
    [<T id="event-camera">Event camera (DVS)</T>, 'changes of log intensity, as (x, y, t, polarity)', 'µs time stamps; latency ~10 µs–1 ms (slower in dim light)', '> 120 dB', 'high-speed tracking, robotics, automotive, flicker and vibration analysis'],
    [<T id="spad">SPAD array</T>, 'arrival time of single photons', '~10–100 ps jitter', 'photon counting; limited by dead time and dark counts', 'lidar, fluorescence lifetime (FLIM), quantum optics'],
    [<T id="time-of-flight">ToF depth sensor</T>, 'distance per pixel', '~30–60 depth frames/s', 'range mm to tens of m', 'face unlock, robotics, AR, gesture'],
    ['Polarization sensor', 'intensity behind 4 polarizer angles → degree and angle of polarization', 'frame', 'as CMOS', 'stress, glare, surface shape, machine vision'],
    ['Line-scan', 'one line; 2D by motion', 'line rates 10–200 kHz', 'as CMOS/CCD', 'web and conveyor inspection, document scanners, pushbroom satellites'],
    ['InGaAs (SWIR)', 'photons at 0.9–1.7 µm', 'frame, up to kHz with windowing', '~60–70 dB', 'silicon inspection, sorting, NIR-II bio-imaging, telecom'],
    [<T id="microbolometer">Microbolometer (LWIR)</T>, 'temperature rise from absorbed 8–14 µm radiation', 'thermal time constant ~10 ms; 9–60 fps', 'NETD ~30–50 mK', 'thermography, night vision, firefighting, building inspection'],
    [<T id="pmt">PMT</T>, 'photon flux at one point (single channel)', 'ns', 'single photons up to ~µA anode current', 'confocal and two-photon microscopes, spectroscopy, flow cytometry'],
  ];
  return (
    <div className="table-scroll">
      <table className="calc-table st-table">
        <thead><tr><th>Sensor</th><th>What it measures</th><th>Time resolution / latency</th><th>Dynamic range</th><th>Typical use</th></tr></thead>
        <tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
      <p className="note">Typical orders of magnitude for each class; individual products differ widely. <Kind k="measured" /></p>
    </div>
  );
}

/* ================================================================== lesson text, imported by Ch11Sensors */

export const SENSOR_TYPE_REFS = [
  'W. S. Boyle and G. E. Smith, "Charge coupled semiconductor devices," Bell Syst. Tech. J. 49, 587–593 (1970).',
  'E. R. Fossum, "CMOS image sensors: electronic camera-on-a-chip," IEEE Trans. Electron Devices 44, 1689–1698 (1997).',
  'P. Lichtsteiner, C. Posch and T. Delbruck, "A 128×128 120 dB 15 µs latency asynchronous temporal contrast vision sensor," IEEE J. Solid-State Circuits 43, 566–576 (2008).',
  'G. Gallego et al., "Event-based vision: a survey," IEEE Trans. Pattern Anal. Mach. Intell. 44, 154–180 (2022).',
  'C. Bruschini, H. Homulle, I. M. Antolovic, S. Burri and E. Charbon, "Single-photon avalanche diode imagers in biophotonics: review and outlook," Light Sci. Appl. 8, 87 (2019).',
];

export function SensorTypeSections() {
  return (
    <>
      <LessonBlock title="CCD and CMOS: how the charge gets out" kind="illustrative" id="ccd-cmos">
        <p>Every pixel collects photo-electrons in the same way; sensors differ in how that charge is read. In a <T id="ccd">CCD</T> (charge-coupled device) the packets of charge themselves are moved: clock voltages on the gates shift every row down by one into a serial register, which then shifts its packets one by one into a single output amplifier, like a bucket brigade. In a <T id="cmos-sensor">CMOS</T> sensor (an active-pixel sensor) every pixel has its own amplifier; a row-select switch connects one whole row at a time to column lines, and an ADC at the foot of every column converts the row in parallel.</p>
        <CcdCmosReadout />
        <table className="calc-table">
          <thead><tr><th /><th>CCD</th><th>CMOS</th></tr></thead>
          <tbody>
            <tr><td>Charge to voltage</td><td>once, in one (or a few) output amplifiers</td><td>in every pixel</td></tr>
            <tr><td>Readout</td><td>serial: all pixels through one node, ~1–20 Mpixel/s per output</td><td>row-parallel, column ADCs: 100s of Mpixel/s to Gpixel/s</td></tr>
            <tr><td>Uniformity</td><td>excellent (one amplifier)</td><td>per-pixel and per-column offsets, corrected on chip and by calibration</td></tr>
            <tr><td>Shutter</td><td>global (interline or frame transfer)</td><td>usually rolling; global versions exist</td></tr>
            <tr><td>Power, integration</td><td>high clock voltages, separate electronics</td><td>low power, ADCs and logic on the chip</td></tr>
          </tbody>
        </table>
        <p><b>Scientific CMOS (<T id="scmos">sCMOS</T>)</b> brought CMOS to microscopy: large pixels (6.5–11 µm), read noise of 1–2 e⁻ at 100 frames/s, and two gains read at once and merged for a high dynamic range. <b><T id="emccd">EMCCD</T></b>s add a long "gain register" to a CCD: at each of several hundred stages a high clock voltage gives every electron about a 1% chance of knocking out another (impact ionization), for a gain of up to ~1000 before the amplifier. Read noise is then divided by the gain and becomes negligible, so even single photons stand out; but the random gain adds an <b>excess noise factor F = √2</b>, which acts like halving the QE. Use EMCCDs only when there are just a few photons per pixel; above that, a good sCMOS wins.</p>
        <SensorSnrPlot />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\text{SNR}_{\\text{EMCCD}}=\\frac{\\text{QE}\\,N}{\\sqrt{F^2\\left(\\text{QE}\\,N+D\\,t\\right)+\\sigma_r^2/G^2}},\\qquad F^2=2\\ (G\\gg1),\\qquad \\text{CTE}^{\\,R+C}\\approx1-(R+C)(1-\\text{CTE})"}</Tex></div>
          <p>With a gain G of a few hundred, 50 e⁻ of read noise becomes 0.1–0.2 e⁻, but every signal electron counts as two in the variance. A charge-transfer efficiency (CTE) of 0.99999 still loses up to 8% of a packet that crosses a 4096 × 4096 CCD (8192 transfers), which is why CTE is specified with five or six nines.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>A modern CMOS pixel has four transistors (4T): a pinned photodiode, a transfer gate to a floating diffusion, a reset switch, a source follower and a row select. Correlated double sampling (reading the floating diffusion just after reset and again after the transfer, and subtracting) removes the reset (kTC) noise, which is what brought CMOS read noise below 1–2 e⁻. Photon-number-resolving "qCMOS" sensors reach ~0.3 e⁻, small enough to count photons without electron multiplication. CCDs remain in astronomy for their uniformity and very low dark current when deeply cooled; back-illuminated, deep-depletion CCDs keep high QE into the near infrared.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Rolling and global shutters" kind="numerical" id="rolling-shutter">
        <p>Most CMOS sensors use a <T id="rolling-shutter">rolling shutter</T>: they cannot read all rows at once, so they start and stop each row's exposure a line time (a few µs) after the row above. Every row is exposed equally long, but at a different moment: the whole frame is spread over the readout time, 5–30 ms in typical phones and cameras. A <T id="global-shutter">global shutter</T> starts and ends the exposure of all pixels together and stores the charge in the pixel until it is read.</p>
        <RollingShutterLab />
        <ul>
          <li><b>Skew and bending</b>: vertical edges of a moving object lean; spinning propellers turn into curved, detached blades.</li>
          <li><b>Wobble ("jello")</b>: vibration of a hand-held or drone camera makes the picture shimmer.</li>
          <li><b>Flash and flicker banding</b>: a flash shorter than the readout lights only the rows that are exposing at that instant, giving a bright band; mains-powered lights flickering at 100 or 120 Hz give horizontal stripes.</li>
        </ul>
        <Callout kind="key" title="Using a rolling shutter on purpose">In microscopy the light can be synchronized with the rolling rows: a scanned light sheet or a confocal slit that moves in step with the active rows rejects out-of-focus light (sCMOS "light-sheet mode"). And illumination pulsed only while all rows are exposing (the overlap window at long exposures) gives a global-shutter result from a rolling sensor.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"t_{\\text{row}}(y)=t_0+y\\,t_{\\text{line}},\\qquad t_{\\text{readout}}=H\\,t_{\\text{line}},\\qquad x_{\\text{image}}(y)=x_0+v_x\\,t_{\\text{line}}\\,y,\\qquad \\Delta\\theta=2\\pi f_{\\text{rot}}\\,t_{\\text{readout}}"}</Tex></div>
          <p>A point moving horizontally at v<sub>x</sub> (pixels per second) is recorded v<sub>x</sub>t<sub>line</sub> pixels further on every row: a vertical edge becomes a line with slope v<sub>x</sub>t<sub>line</sub>. A propeller at f<sub>rot</sub> turns by Δθ between the first and last rows.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Global-shutter CMOS pixels need an extra storage node (a memory diode or capacitor) shielded from light: more transistors, smaller photodiodes or more noise, and a finite parasitic light sensitivity (light leaking into the storage node during readout). Stacked sensors with on-chip memory shorten the rolling readout to a few milliseconds, which shrinks the artifacts without a global shutter.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Event cameras: pixels that report only changes" kind="numerical" id="event-camera">
        <p>An <T id="event-camera">event camera</T> (dynamic vision sensor, DVS) has no frames and no exposure time. Each pixel works on its own, continuously: it converts its light to the logarithm of the intensity, remembers the value at its last event, and as soon as the log intensity has risen or fallen by more than a contrast threshold C (typically 10–50%) it emits an <b>event</b>: its address (x, y), a time stamp t with microsecond resolution, and a polarity (ON for brighter, OFF for darker). Then it resets its reference and waits again.</p>
        <EventPixelFig />
        <p>The result is a sparse stream of events produced only where and when something changes. Compare it with a conventional camera below.</p>
        <EventCameraLab />
        <table className="calc-table">
          <thead><tr><th>Advantages</th><th>Limitations</th></tr></thead>
          <tbody>
            <tr><td><b>Microsecond time resolution and latency</b>: no waiting for the next frame; ideal for fast motion and closed-loop control.</td><td><b>No absolute intensity</b>: only changes; a still scene in front of a still camera is invisible (hybrid sensors add frames or exposure measurement).</td></tr>
            <tr><td><b>High <T id="dynamic-range">dynamic range</T> (&gt; 120 dB)</b>: the logarithmic pixel and the absence of a common exposure let one pixel look at the sun while its neighbor sees shadow.</td><td><b>Noise events</b>: leakage and shot noise produce background events, worse in dim light; thresholds vary from pixel to pixel.</td></tr>
            <tr><td><b>No motion blur</b>: there is no integration time to smear the edge.</td><td><b>Bandwidth depends on the scene</b>: a busy, flickering or shaking scene can generate more data than a frame camera and saturate the readout.</td></tr>
            <tr><td><b>Very little data and power for static scenes</b>: only the changes are transmitted.</td><td><b>New algorithms</b>: events are not images; they are processed one by one, as time surfaces, or binned into frames or voxel grids for neural networks (including spiking ones).</td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"L(\\mathbf{x},t)=\\ln I(\\mathbf{x},t),\\qquad \\big|L(\\mathbf{x}_k,t_k)-L(\\mathbf{x}_k,t_{\\text{last}})\\big|\\ \\ge\\ C\\ \\Rightarrow\\ e_k=(x_k,y_k,t_k,p_k),\\quad p_k=\\operatorname{sign}\\Delta L"}</Tex></div>
          <p>Using the logarithm means that the event depends on the relative change ΔI/I ≈ C, not on the absolute brightness: the same edge gives the same events in sunlight and in shade. Summing the events of a pixel recovers its log intensity up to a constant, L(t) ≈ L(0) + C Σ p<sub>k</sub>, which is how images are reconstructed (with drift from noise and threshold mismatch).</p>
          <div className="eq-box"><Tex block>{"L(\\mathbf{x}+\\mathbf{v}\\,\\Delta t,\\,t+\\Delta t)=L(\\mathbf{x},t)\\ \\Rightarrow\\ \\frac{\\partial L}{\\partial t}=-\\nabla L\\cdot\\mathbf{v},\\qquad \\Delta L\\approx-\\nabla L\\cdot\\mathbf{v}\\,\\Delta t=\\pm C\\ \\Rightarrow\\ r=\\frac{|\\nabla L\\cdot\\mathbf{v}|}{C}"}</Tex></div>
          <p>This is the brightness-constancy equation of optical flow: a pattern moving at velocity <b>v</b> fires events at a rate r proportional to its log-intensity gradient along the motion and to the speed, and inversely proportional to C. Only the component of v along ∇L is observed (the aperture problem). In the x–t plot an edge leaves a line whose slope is its speed; fitting planes to events in (x, y, t) gives the local flow directly.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The pixel circuit (Lichtsteiner, Posch and Delbruck, 2008) is a logarithmic photoreceptor (a transistor in subthreshold), a switched-capacitor differencing amplifier and two comparators for ON and OFF; an arbiter puts the events on a shared bus in address-event representation. Real pixels have a refractory period, and a photoreceptor bandwidth that falls in dim light (latency from ~10 µs in bright light to milliseconds in the dark). Variants: DAVIS adds a conventional frame readout to the same pixels; ATIS measures absolute intensity after each change from the time it takes to integrate a fixed charge. Applications in optics labs include particle-tracking velocimetry, vibration and flicker measurement, eye tracking, and event-based single-molecule localization microscopy, where blinking fluorophores produce events.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="A gallery of other sensors" kind="illustrative" id="sensor-gallery">
        <p>Beyond the color or monochrome frame camera, sensors are built to measure other things about light: single photons and their arrival times, distance, color without a mosaic, polarization, wavelengths that silicon cannot see, and heat.</p>
        <SensorGallery />
        <SensorComparisonTable />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"d_{\\text{dToF}}=\\frac{c\\,\\Delta t}{2},\\qquad d_{\\text{iToF}}=\\frac{c\\,\\varphi}{4\\pi f_{\\text{mod}}},\\qquad d_{\\max}=\\frac{c}{2f_{\\text{mod}}},\\qquad \\text{DoLP}=\\frac{\\sqrt{S_1^2+S_2^2}}{S_0},\\qquad \\text{AoLP}=\\tfrac12\\operatorname{atan2}(S_2,S_1)"}</Tex></div>
          <p>The cut-off wavelength of a photodiode follows from its bandgap, λ<sub>c</sub> = hc/E<sub>g</sub> ≈ 1.24 µm·eV / E<sub>g</sub>: 1.1 µm for silicon (1.12 eV), 1.7 µm for InGaAs (0.75 eV). Thermal sensors have no cut-off of this kind: they respond to absorbed power.</p>
        </AtLevel>
      </LessonBlock>
    </>
  );
}
