/**
 * Animated explainers for femtosecond lasers in two-photon microscopy:
 *  1. a wave packet flying through a pre-compressor and the microscope's glass: dispersion, chirp,
 *     broadening and the loss of peak power (exact Gaussian-pulse propagation with GDD);
 *  2. continuous versus pulsed light with the same average power: equal energy, huge peak, and the
 *     two-photon excitations they produce (rate ∝ P²);
 *  3. the repetition rate in time: pulses, fluorescence decay, and a beam scanning pixels that count photons.
 * Drawn on a canvas in slow motion; colors and sizes are not to scale (the text says by how much).
 */
import { useEffect, useRef, useState } from 'react';
import { Kind, Segmented, Slider, Toggle } from '../../ui/controls';
import { broadenedFs, steadyState, TP } from './twophoton';

type Scene = 'dispersion' | 'peak' | 'rep';

/* ───────── helpers ───────── */
const LN2 = Math.LN2;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a), 0, 1);
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function poisson(mean: number, r: () => number) { const L = Math.exp(-mean); let k = 0, p = 1; do { k++; p *= r(); } while (p > L && k < 50); return k - 1; }

interface Theme { fg: string; muted: string; border: string; bg: string; panel: string }
function theme(el: HTMLElement): Theme {
  const cs = getComputedStyle(el);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  return { fg: v('--fg', '#222'), muted: v('--muted', '#777'), border: v('--border', '#ccc'), bg: v('--bg', '#fff'), panel: v('--panel', v('--bg', '#fff')) };
}

/** Field of a Gaussian pulse after group-delay dispersion φ2 (fs²): returns |E| envelope, phase ψ and instantaneous frequency offset (rad/fs) at time t (fs). */
export function chirpedField(t: number, tau0: number, phi2: number) {
  const T0 = tau0 / (2 * Math.sqrt(LN2)); // intensity FWHM τ0 ⇒ |E| = exp(−t²/2T0²)
  const q2 = T0 ** 4 + phi2 * phi2; // |q|² with q = T0² + iφ2
  const amp = Math.pow(T0 ** 4 / q2, 0.25) * Math.exp((-t * t * T0 * T0) / (2 * q2));
  const psi = (t * t * phi2) / (2 * q2);
  return { amp, psi, dOmega: (t * phi2) / q2, T: Math.sqrt(q2) / T0 };
}

/* ───────── scene 1: dispersion ───────── */
interface DispProps { tau: number; gdd: number; precomp: boolean }
function drawDispersion(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, p: DispProps, th: Theme) {
  const narrow = W < 480;
  const X = { laser: Math.max(0.08 * W, 46), pc0: 0.18 * W, pc1: 0.32 * W, g0: 0.48 * W, g1: 0.68 * W, focus: 0.93 * W };
  const Y0 = H * 0.5;
  const cycle = 7; // seconds per pass
  const u = (t % cycle) / cycle;
  const xc = X.laser + u * (W * 1.08 - X.laser);
  const pcG = p.precomp ? -p.gdd : 0;
  const phi2 = pcG * ramp(xc, X.pc0, X.pc1) + p.gdd * ramp(xc, X.g0, X.g1);
  const tauMax = broadenedFs(p.tau, p.gdd); // longest the pulse gets on the way
  const pxPerFs = Math.max(30 / p.tau, Math.min(0.55, (W * 0.3) / tauMax));

  // optics
  ctx.lineWidth = 1;
  ctx.fillStyle = th.fg; ctx.strokeStyle = th.border;
  ctx.fillRect(4, Y0 - 16, X.laser - 10, 32);
  ctx.fillStyle = th.bg; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('laser', (X.laser - 6) / 2 + 2, Y0 + 4);
  ctx.fillStyle = th.muted; ctx.font = '11px system-ui, sans-serif';
  if (p.precomp) {
    ctx.strokeStyle = th.muted; ctx.fillStyle = 'rgba(120,140,200,0.15)';
    const prism = (x: number, up: boolean) => { ctx.beginPath(); ctx.moveTo(x - 16, up ? Y0 + 40 : Y0 - 40); ctx.lineTo(x + 16, up ? Y0 + 40 : Y0 - 40); ctx.lineTo(x, up ? Y0 - 30 : Y0 + 30); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    prism(X.pc0 + 14, true); prism(X.pc1 - 14, false);
    ctx.fillStyle = th.muted; ctx.fillText('pre-compressor', (X.pc0 + X.pc1) / 2, Y0 - 52);
    ctx.fillText(`−${p.gdd.toFixed(0)} fs²`, (X.pc0 + X.pc1) / 2, Y0 + 58);
  }
  ctx.fillStyle = 'rgba(120,170,230,0.18)'; ctx.strokeStyle = 'rgba(80,130,200,0.6)';
  ctx.fillRect(X.g0, Y0 - 46, X.g1 - X.g0, 92); ctx.strokeRect(X.g0, Y0 - 46, X.g1 - X.g0, 92);
  ctx.fillStyle = th.muted; ctx.fillText('glass: objective + scan optics', (X.g0 + X.g1) / 2, Y0 - 52);
  ctx.fillText(`+${p.gdd.toFixed(0)} fs²`, (X.g0 + X.g1) / 2, Y0 + 58);
  // focus
  ctx.strokeStyle = th.muted; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(X.focus - 30, Y0 - 34); ctx.lineTo(X.focus, Y0); ctx.lineTo(X.focus - 30, Y0 + 34); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = th.fg; ctx.beginPath(); ctx.arc(X.focus, Y0, 3, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = th.muted; ctx.fillText('sample', X.focus, Y0 + 50);
  // axis
  ctx.strokeStyle = th.border; ctx.beginPath(); ctx.moveTo(X.laser, Y0); ctx.lineTo(W, Y0); ctx.stroke();

  // the packet
  const f = chirpedField(0, p.tau, phi2);
  const halfPx = Math.min(W, 2.2 * f.T * pxPerFs);
  const strength = Math.abs(phi2) / (Math.abs(phi2) + (p.tau / (2 * Math.sqrt(LN2))) ** 2); // 0 = unchirped
  const omegaVis = (2 * Math.PI) / 12; // one carrier cycle per 12 fs (real: 3 fs at 920 nm)
  const A = H * 0.3;
  const T0 = p.tau / (2 * Math.sqrt(LN2));
  ctx.save(); ctx.beginPath(); ctx.rect(X.laser + 1, 0, W, H); ctx.clip();
  // intensity envelope
  ctx.beginPath();
  for (let px = -halfPx; px <= halfPx; px += 1.5) {
    const tt = -px / pxPerFs, e = chirpedField(tt, p.tau, phi2);
    const y = Y0 - A * e.amp * e.amp; if (px === -halfPx) ctx.moveTo(xc + px, y); else ctx.lineTo(xc + px, y);
  }
  ctx.lineTo(xc + halfPx, Y0); ctx.lineTo(xc - halfPx, Y0); ctx.closePath();
  ctx.fillStyle = 'rgba(200,60,70,0.10)'; ctx.fill();
  // carrier, colored by instantaneous frequency
  let prev: [number, number] | null = null;
  for (let px = -halfPx; px <= halfPx; px += 1) {
    const tt = -px / pxPerFs, e = chirpedField(tt, p.tau, phi2);
    const y = Y0 - A * e.amp * Math.cos(omegaVis * tt + e.psi * 6 - t * 6);
    if (prev) {
      const uu = clamp((e.dOmega * T0) / 1.6, -1, 1); // −1 red … +1 blue
      const hue = ((uu + 1) / 2) * 230; // red → green → blue
      ctx.strokeStyle = strength < 0.04 ? th.fg : `hsl(${hue.toFixed(0)}, ${Math.round(40 + 55 * strength)}%, 50%)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(xc + px, y); ctx.stroke();
    }
    prev = [xc + px, y];
  }

  ctx.restore();
  // readout
  const tauNow = broadenedFs(p.tau, phi2);
  const fs = narrow ? 11 : 12;
  ctx.textAlign = 'left'; ctx.fillStyle = th.fg; ctx.font = `600 ${fs}px system-ui, sans-serif`;
  ctx.fillText(`pulse length ${tauNow.toFixed(0)} fs`, 8, 16);
  ctx.font = `${fs}px system-ui, sans-serif`; ctx.fillStyle = th.muted;
  const gddTxt = `dispersion so far ${phi2 >= 0 ? '+' : '−'}${Math.abs(phi2).toFixed(0)} fs²`, pkTxt = `peak power ${(100 * p.tau / tauNow).toFixed(0)}%  ·  two-photon signal ${(100 * p.tau / tauNow).toFixed(0)}%`;
  if (narrow) { ctx.fillText(gddTxt, 8, 31); ctx.fillText(pkTxt, 8, 45); } else ctx.fillText(`${gddTxt}  ·  ${pkTxt}`, 8, 32);
  const chirpTxt = strength < 0.04 ? 'all colors together: unchirped' : phi2 > 0 ? 'red leads, blue lags: positive chirp' : 'blue leads, red lags: negative chirp';
  if (narrow) { ctx.fillText(chirpTxt, 8, H - 8); ctx.fillText('travels left → right', 8, H - 22); }
  else { ctx.textAlign = 'right'; ctx.fillText(chirpTxt, W - 8, H - 8); ctx.textAlign = 'left'; ctx.fillText('→ direction of travel', 8, H - 8); }
}

/* ───────── scene 2: peak vs average ───────── */
interface PeakProps { power: number; duty: number }
interface PeakState { cw: number; pulsed: number; flashes: { lane: 0 | 1; i: number; t: number }[] }
const DOTS = (() => { const r = rng(91); return Array.from({ length: 40 }, () => ({ x: (r() - 0.5) * 2, y: (r() - 0.5) * 2 })).filter((d) => d.x * d.x + d.y * d.y < 0.9); })();
function drawPeak(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, dt: number, p: PeakProps, st: PeakState, th: Theme, r: () => number) {
  const lanes = [H * 0.3, H * 0.76];
  const R = Math.min(H * 0.15, W * 0.08), xf = W - 2 * R - 14, x0 = Math.max(0.12 * W, 58), v = W * 0.16; // px per second
  const spacing = W * 0.2, slab = spacing * p.duty;
  const hCw = 3 * p.power, hPk = hCw / p.duty;
  const kRate = 1.2; // excitations per second for the CW lane at power 1
  ctx.font = '11px system-ui, sans-serif';
  for (let L = 0; L < 2; L++) {
    const Y = lanes[L];
    ctx.fillStyle = th.fg; ctx.fillRect(6, Y - 14, x0 - 14, 28);
    ctx.fillStyle = th.bg; ctx.textAlign = 'center'; ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(L === 0 ? 'CW' : 'pulsed', (x0 - 8) / 2 + 3, Y + 4); ctx.font = '11px system-ui, sans-serif';
    ctx.strokeStyle = th.border; ctx.beginPath(); ctx.moveTo(x0, Y); ctx.lineTo(xf, Y); ctx.stroke();
    // beam
    let inFocus = 0;
    if (L === 0) {
      ctx.fillStyle = 'rgba(200,60,70,0.85)'; ctx.fillRect(x0, Y - hCw, xf - x0, hCw);
      inFocus = p.power;
    } else {
      const off = (t * v) % spacing;
      for (let x = x0 - spacing + off; x < xf; x += spacing) {
        const a = Math.max(x, x0), b = Math.min(x + slab, xf);
        if (b > a) { ctx.fillStyle = 'rgba(200,60,70,0.9)'; ctx.fillRect(a, Y - Math.min(hPk, H * 0.36), b - a, Math.min(hPk, H * 0.36)); }
        if (x <= xf && x + slab >= xf - 1) inFocus = p.power / p.duty;
      }
      if (hPk > H * 0.36) { ctx.fillStyle = th.muted; ctx.textAlign = 'left'; ctx.fillText(`(really ×${(1 / p.duty).toFixed(0)} taller than CW)`, x0 + 4, Y - H * 0.36 - 4); }
    }
    // sample with fluorophores
    const cx = xf + R + 6;
    ctx.strokeStyle = th.muted; ctx.beginPath(); ctx.arc(cx, Y, R, 0, 2 * Math.PI); ctx.stroke();
    // excitations: rate ∝ P(t)²
    const rate = kRate * inFocus * inFocus;
    const nEx = dt > 0 ? poisson(rate * dt, r) : 0; // excitations are random events: Poisson per frame
    for (let k = 0; k < nEx; k++) { st.flashes.push({ lane: L as 0 | 1, i: Math.floor(r() * DOTS.length), t }); if (L === 0) st.cw++; else st.pulsed++; }
    for (const d of DOTS) { ctx.fillStyle = th.border; ctx.beginPath(); ctx.arc(cx + d.x * R * 0.85, Y + d.y * R * 0.85, 2.2, 0, 2 * Math.PI); ctx.fill(); }
    for (const fl of st.flashes) if (fl.lane === L) {
      const age = t - fl.t, d = DOTS[fl.i];
      if (age < 0.6) { ctx.fillStyle = `rgba(40,200,90,${1 - age / 0.6})`; ctx.beginPath(); ctx.arc(cx + d.x * R * 0.85, Y + d.y * R * 0.85, 3 + 6 * (1 - age / 0.6), 0, 2 * Math.PI); ctx.fill(); }
    }
    // labels
    ctx.textAlign = 'left'; ctx.fillStyle = th.fg; ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(`${W < 480 ? '2P' : 'two-photon'} excitations: ${L === 0 ? st.cw : st.pulsed}`, x0, Y + 22);
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = th.muted;
    const narrowP = W < 480;
    ctx.fillText(L === 0 ? `${narrowP ? 'avg' : 'average power'} ${p.power.toFixed(1)}  ·  peak ${p.power.toFixed(1)}` : `${narrowP ? 'avg' : 'average power'} ${p.power.toFixed(1)}  ·  peak ${(p.power / p.duty).toFixed(1)}${narrowP ? '' : `  (on ${(p.duty * 100).toFixed(1)}% of the time)`}`, x0, Y + 36);
  }
  st.flashes = st.flashes.filter((f) => t - f.t < 0.6);
  ctx.textAlign = 'right'; ctx.fillStyle = th.muted;
  ctx.fillText(W < 480 ? 'same red area = same energy' : 'same red area = same energy = same heating', W - 8, 14);
}

/* ───────── scene 3: repetition rate ───────── */
interface RepProps { rep: number }
interface RepState { tNs: number; px: number[]; cur: number; lastPulse: number; flashes: number[] }
const NPX = 12, DWELL_NS = 40;
/** The trace always shows about 2.5 pulse periods (at least 50 ns), crossing the screen in about 7 s. */
export const repWindowNs = (rep: number) => Math.max(50, 2.5 * (1000 / rep));
const nsPerS = (rep: number) => repWindowNs(rep) / 7;
function drawRep(ctx: CanvasRenderingContext2D, W: number, H: number, dtS: number, p: RepProps, st: RepState, th: Theme, r: () => number) {
  const T = 1000 / p.rep;
  // same average power: excitation per pulse ∝ 1/f², with p = 0.1 at 80 MHz
  const pp = 0.1 * (80 / p.rep) ** 2;
  const ss = steadyState(pp, T);
  const photonsPerPulse = 9 * ss.emittedPerPulse; // illustrative detection scale
  const WINDOW_NS = repWindowNs(p.rep);
  const dtNs = dtS * nsPerS(p.rep);
  const tPrev = st.tNs; st.tNs += dtNs;
  // pulses that arrived in this frame
  for (let k = Math.floor(tPrev / T) + 1; k * T <= st.tNs; k++) {
    st.lastPulse = k * T; st.flashes.push(k * T);
    const pix = Math.floor((k * T) / DWELL_NS) % NPX;
    if (pix !== st.cur) { if (pix === 0) st.px = Array(NPX).fill(0); st.cur = pix; }
    st.px[pix] += poisson(photonsPerPulse, r);
  }
  const pixNow = Math.floor(st.tNs / DWELL_NS) % NPX;
  if (pixNow !== st.cur) { if (pixNow === 0) st.px = Array(NPX).fill(0); st.cur = pixNow; }
  st.flashes = st.flashes.filter((f) => st.tNs - f < WINDOW_NS);

  // oscilloscope: last WINDOW_NS ns, newest at the right
  const ox0 = 40, ox1 = W - 10, oy0 = 26, oy1 = H * 0.5;
  const Xn = (tn: number) => ox1 - ((st.tNs - tn) / WINDOW_NS) * (ox1 - ox0);
  ctx.strokeStyle = th.border; ctx.strokeRect(ox0, oy0, ox1 - ox0, oy1 - oy0);
  ctx.fillStyle = th.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('glow', 4, oy0 + 12);
  ctx.textAlign = 'right'; ctx.fillText(`${WINDOW_NS.toFixed(0)} ns ago`, ox0 + 52, oy1 + 12); ctx.fillText('now', ox1, oy1 + 12);
  // fluorescence curve
  ctx.beginPath(); ctx.moveTo(ox0, oy1);
  const scale = (oy1 - oy0 - 6) / Math.max(0.12, ss.excited);
  for (let x = ox0; x <= ox1; x += 1.5) {
    const tn = st.tNs - ((ox1 - x) / (ox1 - ox0)) * WINDOW_NS;
    const since = tn >= 0 ? tn - Math.floor(tn / T) * T : Infinity;
    const g = tn >= 0 && tn >= T * 0 ? ss.excited * Math.exp(-since / TP.lifetimeNs) : 0;
    ctx.lineTo(x, oy1 - g * scale);
  }
  ctx.lineTo(ox1, oy1); ctx.closePath(); ctx.fillStyle = 'rgba(46,158,91,0.35)'; ctx.fill();
  ctx.strokeStyle = 'rgba(46,158,91,0.9)'; ctx.stroke();
  for (const f of st.flashes) { const x = Xn(f); if (x >= ox0) { ctx.strokeStyle = 'rgba(200,50,60,0.95)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, oy0); ctx.lineTo(x, oy1); ctx.stroke(); ctx.lineWidth = 1; } }

  // pixel row with the scanning beam
  const py = H * 0.68, pw = (W - 60) / NPX, ph = Math.min(40, pw);
  const vmax = Math.max(4, photonsPerPulse * (DWELL_NS / T) * 1.6);
  for (let i = 0; i < NPX; i++) {
    const v = st.px[i] ?? 0, done = i < st.cur || (i === st.cur);
    const g = Math.round(255 * clamp(v / vmax, 0, 1));
    ctx.fillStyle = done ? `rgb(${Math.round(g * 0.35)},${g},${Math.round(g * 0.45)})` : th.panel;
    ctx.fillRect(30 + i * pw, py, pw - 2, ph);
    ctx.strokeStyle = th.border; ctx.strokeRect(30 + i * pw, py, pw - 2, ph);
    if (done) { ctx.fillStyle = g > 140 ? '#000' : '#fff'; ctx.textAlign = 'center'; ctx.font = '11px system-ui, sans-serif'; ctx.fillText(String(v), 30 + i * pw + pw / 2 - 1, py + ph / 2 + 4); }
  }
  const frac = (st.tNs % DWELL_NS) / DWELL_NS;
  const bx = 30 + (st.cur + frac) * pw;
  const sincePulse = st.tNs - st.lastPulse;
  ctx.fillStyle = sincePulse < 1.2 ? 'rgba(200,50,60,0.95)' : 'rgba(200,50,60,0.35)';
  ctx.beginPath(); ctx.moveTo(bx - 7, py - 14); ctx.lineTo(bx + 7, py - 14); ctx.lineTo(bx, py - 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = th.muted; ctx.textAlign = 'left';
  ctx.fillText(W < 480 ? `${DWELL_NS} ns pixels: ${(DWELL_NS / T).toFixed(DWELL_NS / T < 10 ? 1 : 0)} pulses each; numbers = photons` : `beam scanning: ${DWELL_NS} ns per pixel → ${(DWELL_NS / T).toFixed(DWELL_NS / T < 10 ? 1 : 0)} pulses per pixel; numbers are detected photons`, 30, py + ph + 16);
  ctx.textAlign = 'right'; ctx.fillStyle = th.fg; ctx.font = `600 ${W < 480 ? 11 : 12}px system-ui, sans-serif`;
  ctx.fillText(`${p.rep.toFixed(0)} MHz: a pulse every ${T >= 100 ? T.toFixed(0) : T.toFixed(1)} ns${W < 480 ? '' : ` · each excites ${(ss.excited * 100).toFixed(ss.excited < 0.1 ? 1 : 0)}%`}`, W - 10, 16);
  if (W < 480) { ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = th.muted; ctx.textAlign = 'left'; ctx.fillText(`each pulse excites ${(ss.excited * 100).toFixed(ss.excited < 0.1 ? 1 : 0)}%`, 30, py - 18); }
}

/* ───────── component ───────── */
export function PulseAnimations() {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [scene, setScene] = useState<Scene>('dispersion');
  const [playing, setPlaying] = useState(!reduce);
  const [speed, setSpeed] = useState(1);
  const [tau, setTau] = useState(50);
  const [gdd, setGdd] = useState(8000);
  const [precomp, setPrecomp] = useState(false);
  const [power, setPower] = useState(1);
  const [duty, setDuty] = useState(0.05);
  const [rep, setRep] = useState(80);
  const [resetKey, setResetKey] = useState(0);
  const wrap = useRef<HTMLDivElement>(null), cvs = useRef<HTMLCanvasElement>(null);
  const params = useRef({ scene, speed, tau, gdd, precomp, power, duty, rep, playing });
  params.current = { scene, speed, tau, gdd, precomp, power, duty, rep, playing };

  useEffect(() => {
    const c = cvs.current!, w = wrap.current!;
    const ctx = c.getContext('2d')!;
    let W = 600, H = 260, raf = 0, last = performance.now(), t = 0;
    const r = rng(2024);
    const peak: PeakState = { cw: 0, pulsed: 0, flashes: [] };
    const repSt: RepState = { tNs: 0, px: Array(NPX).fill(0), cur: 0, lastPulse: -1e9, flashes: [] };
    let th = theme(w);
    const size = () => {
      W = Math.max(280, w.clientWidth); H = W < 480 ? 300 : 260;
      const dpr = window.devicePixelRatio || 1;
      c.width = W * dpr; c.height = H * dpr; c.style.width = `${W}px`; c.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); th = theme(w);
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(w);
    const mo = new MutationObserver(() => { th = theme(w); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const frame = (now: number) => {
      const P = params.current;
      const dt = P.playing ? Math.min(0.05, (now - last) / 1000) * P.speed : 0;
      last = now; t += dt;
      ctx.clearRect(0, 0, W, H);
      if (P.scene === 'dispersion') drawDispersion(ctx, W, H, t, { tau: P.tau, gdd: P.gdd, precomp: P.precomp }, th);
      else if (P.scene === 'peak') drawPeak(ctx, W, H, t, dt, { power: P.power, duty: P.duty }, peak, th, r);
      else drawRep(ctx, W, H, dt, { rep: P.rep }, repSt, th, r);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); };
  }, [resetKey]);

  const realGain = 1 / (80e6 * 100e-15);
  return (
    <div className="demo micro panim">
      <div className="row tight panim-bar">
        <Segmented small value={scene} onChange={(v) => { setScene(v); setResetKey((k) => k + 1); }} options={[
          { value: 'dispersion', label: '1 · Pulse and dispersion' },
          { value: 'peak', label: '2 · Peak vs average power' },
          { value: 'rep', label: '3 · Repetition rate' },
        ]} />
        <button className="btn" onClick={() => setPlaying((v) => !v)} aria-pressed={playing}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn" onClick={() => setResetKey((k) => k + 1)}>↺ Restart</button>
      </div>
      <div ref={wrap} className="panim-canvas"><canvas ref={cvs} role="img" aria-label={scene === 'dispersion' ? 'animation of a light pulse spreading in glass' : scene === 'peak' ? 'animation comparing continuous and pulsed light' : 'animation of a pulse train and a scanning beam'} /></div>
      <div className="cols cols-3">
        <Slider label="Animation speed" value={speed} min={0.25} max={2} step={0.05} unit="×" onChange={setSpeed} />
        {scene === 'dispersion' && <>
          <Slider label="Pulse length out of the laser" value={tau} min={20} max={300} log unit="fs" onChange={setTau} />
          <div>
            <Slider label="Dispersion of the glass (GDD)" value={gdd} min={0} max={20000} step={500} unit="fs²" onChange={setGdd} />
            <Toggle label="Add a pre-compressor (negative GDD)" value={precomp} onChange={setPrecomp} />
          </div>
        </>}
        {scene === 'peak' && <>
          <Slider label="Average power (both lasers)" value={power} min={0.5} max={2} step={0.05} unit="×" onChange={(v) => { setPower(v); }} />
          <Slider label="Pulse length (fraction of the time on)" value={duty} min={0.03} max={0.5} log digits={3} onChange={setDuty} />
        </>}
        {scene === 'rep' && <Slider label="Repetition rate (same average power)" value={rep} min={2} max={250} log unit="MHz" onChange={setRep} />}
      </div>
      <p className="note">
        {scene === 'dispersion' && <>Slow motion, with the carrier drawn about 4× too slow (a 920 nm wave oscillates every 3 fs). The colors show the instantaneous frequency: a short pulse carries many colors at once; glass slows blue more than red, so red runs ahead and the pulse stretches. Its energy is unchanged, so its peak power, and the two-photon signal (∝ 1/τ), drop. A pre-compressor (prism pair or chirped mirrors) puts blue first, so the glass brings the colors back together exactly at the sample. Shorter pulses have more colors and stretch faster: try 20 fs. <Kind k="exact" /></>}
        {scene === 'peak' && <>Both lasers deliver the same energy every second: the red areas are equal, so they heat the sample equally. The pulsed laser packs it into short, tall bursts. The two-photon rate goes as the square of the instantaneous power, so during each burst it is (1/{duty.toFixed(2)})² times higher, for {(duty * 100).toFixed(0)}% of the time: overall ×{(1 / duty).toFixed(0)} more excitations. Here the laser is on {(duty * 100).toFixed(1)}% of the time; a real 80 MHz, 100 fs laser is on 0.0008% of the time, a ×{realGain.toLocaleString('en-US', { maximumFractionDigits: 0 })} gain. <Kind k="illustrative" /></>}
        {scene === 'rep' && <>Slow motion: 1 ns of real time takes {(7 / repWindowNs(rep)).toFixed(rep < 20 ? 3 : 2)} s. Each red line is a pulse; the green glow decays with the {TP.lifetimeNs} ns fluorescence lifetime. At the same average power, fewer pulses means stronger pulses (excitation per pulse ∝ 1/f²) and more signal, until each pulse excites nearly every molecule (try 4 MHz) and some pixels get no pulse at all. Above ~200 MHz the next pulse comes before the glow has faded. Real pixels last ~0.1–2 µs (8–160 pulses at 80 MHz); this row uses {DWELL_NS} ns pixels so you can follow each pulse. <Kind k="illustrative" /></>}
      </p>
    </div>
  );
}
