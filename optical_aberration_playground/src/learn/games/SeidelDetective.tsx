/**
 * Seidel detective: an arcade game. A star image keeps degrading as aberrations creep in; read the point
 * image, work out which Seidel aberration is to blame, and cancel it with the correction pads before the
 * image quality runs out. A real-time diffraction PSF (one FFT per frame) is the only clue at Advanced.
 */
import { chNum } from '../chapters';
import { useMemo, useRef, useState } from 'react';
import { useLearn } from '../learnStore';
import { ArcadeOverlay, FinalCard, GameHead, drawPopups, recordScore, useArcadeCanvas, useKeys, useLoop, type Popup } from './common';
import { makePsfRenderer, seidelCase, seidelStrehl, SEIDEL_ACTIVE, SEIDEL_RULES, SEIDEL_TERMS, SEIDEL_TIME, type SeidelId } from './arcade';
import { zernike } from '../../engine/zernike';
import type { GameLevel } from './logic';

const W = 640, H = 360, RANGE = 0.3, CLAMP = 0.28;
const GOAL = [3200, 2900, 2500];
const PSF = { x: 16, y: 16, s: 328 };
const PADS = { astig: { x: 425, y: 92, r: 54 }, coma: { x: 563, y: 92, r: 54 } };
const BARS = { defocus: { y: 222, x0: 372, x1: 616 }, sph: { y: 284, x0: 372, x1: 616 } };
const CLUE: Record<SeidelId, string> = {
  defocus: 'Defocus (W₀₂₀): a round, symmetric blur',
  astig0: 'Astigmatism (W₂₂₂): a line or cross along 0°/90°',
  astig45: 'Astigmatism (W₂₂₂): a line or cross along ±45°',
  comaX: 'Coma (W₁₃₁): a comet flaring sideways',
  comaY: 'Coma (W₁₃₁): a comet flaring up or down',
  sph: 'Spherical (W₀₄₀): a bright core in a wide halo',
};
const idx = (id: SeidelId) => SEIDEL_TERMS.findIndex((t) => t.id === id);
const randn = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

type Ctl = 'astig' | 'coma' | 'defocus' | 'sph';
const CTL_TERMS: Record<Ctl, SeidelId[]> = { astig: ['astig0', 'astig45'], coma: ['comaX', 'comaY'], defocus: ['defocus'], sph: ['sph'] };

export function SeidelDetective() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [result, setResult] = useState({ score: 0, cases: 0, opened: 0, best: false, survived: true });
  const cv = useArcadeCanvas(W, H);
  const R = useMemo(() => makePsfRenderer(), []);
  const off = useMemo(() => { const c = document.createElement('canvas'); c.width = R.w; c.height = R.w; return c; }, [R]);
  const wmap = useMemo(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 40; return c; }, []);
  const fresh = () => ({ a: [0, 0, 0, 0, 0, 0], c: [0, 0, 0, 0, 0, 0], score: 0, health: 100, time: SEIDEL_TIME, next: 1.5, culprit: null as null | { id: SeidelId; drift: number; t: number; ok: number; open: boolean }, last: undefined as SeidelId | undefined, cases: 0, opened: 0, pops: [] as Popup[], flash: 0, drag: null as Ctl | null });
  const st = useRef(fresh());
  const active = SEIDEL_ACTIVE[level];
  const enabled = (c: Ctl) => CTL_TERMS[c].some((t) => active.includes(t));

  const start = () => { st.current = fresh(); setPhase('play'); };
  const changeLevel = (l: GameLevel) => { setLevel(l); setPhase('ready'); };
  const keys = useKeys(phase === 'play');

  const setFromPointer = (ctl: Ctl, p: { x: number; y: number }) => {
    const s = st.current;
    if (ctl === 'astig' || ctl === 'coma') {
      const P = PADS[ctl]; let dx = (p.x - P.x) / P.r, dy = -(p.y - P.y) / P.r; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      const [ix, iy] = CTL_TERMS[ctl].map(idx); s.c[ix] = dx * RANGE; s.c[iy] = dy * RANGE;
    } else {
      const B = BARS[ctl]; s.c[idx(CTL_TERMS[ctl][0])] = Math.max(-1, Math.min(1, ((p.x - B.x0) / (B.x1 - B.x0)) * 2 - 1)) * RANGE;
    }
  };
  const hitCtl = (p: { x: number; y: number }): Ctl | null => {
    for (const k of ['astig', 'coma'] as const) if (enabled(k) && Math.hypot(p.x - PADS[k].x, p.y - PADS[k].y) < PADS[k].r + 12) return k;
    for (const k of ['defocus', 'sph'] as const) if (enabled(k) && Math.abs(p.y - BARS[k].y) < 18 && p.x > BARS[k].x0 - 12 && p.x < BARS[k].x1 + 12) return k;
    return null;
  };

  useLoop(phase === 'play', (dt, t) => {
    const s = st.current, ctx = cv.ctx(); if (!ctx) return;
    const rule = SEIDEL_RULES[level];
    s.time -= dt; s.flash = Math.max(0, s.flash - dt);
    // keyboard
    const k = keys.current, rate = 0.22 * dt, nudge = (id: SeidelId, v: number) => { if (active.includes(id)) { const i = idx(id); s.c[i] = Math.max(-RANGE, Math.min(RANGE, s.c[i] + v * rate)); } };
    if (k.has('arrowright')) nudge('astig0', 1); if (k.has('arrowleft')) nudge('astig0', -1);
    if (k.has('arrowup')) nudge('astig45', 1); if (k.has('arrowdown')) nudge('astig45', -1);
    if (k.has('d')) nudge('comaX', 1); if (k.has('a')) nudge('comaX', -1);
    if (k.has('w')) nudge('comaY', 1); if (k.has('s')) nudge('comaY', -1);
    if (k.has('e')) nudge('defocus', 1); if (k.has('q')) nudge('defocus', -1);
    if (k.has('x')) nudge('sph', 1); if (k.has('z')) nudge('sph', -1);
    // the aberrations wander, and a culprit keeps drifting
    for (const id of active) { const i = idx(id); s.a[i] += rule.noise * randn() * Math.sqrt(dt) * 4; }
    if (s.culprit) { const i = idx(s.culprit.id); s.a[i] += s.culprit.drift * dt; s.culprit.t += dt; }
    for (let i = 0; i < 6; i++) s.a[i] = Math.max(-CLAMP, Math.min(CLAMP, s.a[i]));
    s.next -= dt;
    if (s.next <= 0) {
      const c = seidelCase(level, Math.random, s.last), i = idx(c.id);
      s.a[i] = Math.max(-CLAMP, Math.min(CLAMP, s.a[i] + c.jump));
      s.culprit = { id: c.id, drift: c.drift, t: 0, ok: 0, open: true }; s.last = c.id; s.next = c.next; s.opened++; s.flash = 1.2;
    }
    const res = s.a.map((v, i) => (active.includes(SEIDEL_TERMS[i].id) ? v + s.c[i] : 0));
    if (s.culprit?.open) {
      const i = idx(s.culprit.id);
      s.culprit.ok = Math.abs(res[i]) < 0.035 ? s.culprit.ok + dt : 0;
      if (s.culprit.ok > 0.4) {
        const bonus = Math.round(Math.max(40, 260 - 45 * s.culprit.t));
        s.score += bonus; s.cases++; s.culprit.open = false;
        s.pops.push({ x: PSF.x + PSF.s / 2, y: PSF.y + 60, text: `Case closed! +${bonus}`, t: 0, color: '#7dffb0' });
        s.pops.push({ x: PSF.x + PSF.s / 2, y: PSF.y + 82, text: CLUE[s.culprit.id], t: 0, color: '#e8f0ff' });
      }
    }
    const strehl = seidelStrehl(res);
    s.score += strehl * strehl * 25 * dt;
    s.health = strehl < 0.35 ? s.health - 16 * dt : Math.min(100, s.health + 4 * dt);
    draw(ctx, s, res, strehl, dt, t);
    if (s.time <= 0 || s.health <= 0) {
      const survived = s.health > 0, final = Math.round(s.score + (survived ? 5 * s.health : 0));
      const best = recordScore('detective', level, final);
      setResult({ score: final, cases: s.cases, opened: s.opened, best, survived }); setPhase('over');
    }
  });

  const draw = (ctx: CanvasRenderingContext2D, s: typeof st.current, res: number[], strehl: number, dt: number, t: number) => {
    ctx.fillStyle = '#0d1226'; ctx.fillRect(0, 0, W, H);
    // the star
    const psf = R.render(res), oc = off.getContext('2d')!, im = oc.createImageData(R.w, R.w);
    for (let i = 0; i < psf.length; i++) {
      const v = Math.pow(Math.min(1, psf[i]), 0.42);
      im.data[4 * i] = Math.min(255, 255 * v * 2.1); im.data[4 * i + 1] = Math.min(255, 255 * Math.max(0, v * 1.6 - 0.3)); im.data[4 * i + 2] = Math.min(255, 255 * Math.max(0, v * 2 - 1)); im.data[4 * i + 3] = 255;
    }
    oc.putImageData(im, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(off, PSF.x, PSF.y, PSF.s, PSF.s);
    ctx.strokeStyle = s.flash > 0 && Math.sin(t * 25) > 0 ? '#ff5a5a' : '#2a3558'; ctx.lineWidth = 2; ctx.strokeRect(PSF.x, PSF.y, PSF.s, PSF.s);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`Score ${Math.round(s.score)}`, PSF.x + 8, PSF.y + 20);
    ctx.textAlign = 'right'; ctx.fillStyle = s.time < 10 ? '#ff6b6b' : '#fff'; ctx.fillText(`${Math.max(0, s.time).toFixed(0)} s`, PSF.x + PSF.s - 8, PSF.y + 20); ctx.textAlign = 'left';
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = strehl > 0.8 ? '#7dffb0' : strehl > 0.35 ? '#ffd84d' : '#ff6b6b';
    ctx.fillText(`Strehl ${strehl.toFixed(2)}`, PSF.x + 8, PSF.y + PSF.s - 26);
    // image-quality meter
    ctx.fillStyle = '#26304a'; ctx.fillRect(PSF.x + 8, PSF.y + PSF.s - 18, PSF.s - 16, 8);
    ctx.fillStyle = s.health > 50 ? '#2fd08a' : s.health > 25 ? '#ffd84d' : '#ff5a5a'; ctx.fillRect(PSF.x + 8, PSF.y + PSF.s - 18, ((PSF.s - 16) * Math.max(0, s.health)) / 100, 8);
    if (s.flash > 0) { ctx.fillStyle = '#ff8a8a'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('New case: something changed!', PSF.x + PSF.s / 2, PSF.y + 44); ctx.textAlign = 'left'; }
    // Intermediate hint: the residual wavefront
    if (SEIDEL_RULES[level].hints === 'wave') {
      const wc = wmap.getContext('2d')!, wi = wc.createImageData(40, 40);
      let mx = 0.05; const vals = new Float64Array(1600);
      for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) {
        const x = (2 * i + 1) / 40 - 1, y = 1 - (2 * j + 1) / 40, r = Math.hypot(x, y); if (r > 1) { vals[j * 40 + i] = NaN; continue; }
        const th = Math.atan2(y, x); let v = 0; SEIDEL_TERMS.forEach((tm, k) => { if (res[k]) v += res[k] * zernike(tm.n, tm.m, r, th); });
        vals[j * 40 + i] = v; mx = Math.max(mx, Math.abs(v));
      }
      for (let i = 0; i < 1600; i++) {
        const v = vals[i]; if (Number.isNaN(v)) continue; const q = v / mx;
        wi.data[4 * i] = q > 0 ? 255 : 255 * (1 + q); wi.data[4 * i + 1] = 255 * (1 - Math.abs(q)) * 0.95 + 10; wi.data[4 * i + 2] = q < 0 ? 255 : 255 * (1 - q); wi.data[4 * i + 3] = 255;
      }
      wc.putImageData(wi, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.arc(PSF.x + PSF.s - 40, PSF.y + 66, 30, 0, 2 * Math.PI); ctx.clip(); ctx.drawImage(wmap, PSF.x + PSF.s - 70, PSF.y + 36, 60, 60); ctx.restore();
      ctx.fillStyle = '#aab4c8'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('wavefront', PSF.x + PSF.s - 40, PSF.y + 108); ctx.textAlign = 'left';
    }
    // controls
    const showGhost = SEIDEL_RULES[level].hints === 'bars';
    const label = (txt: string, x: number, y: number, on: boolean) => { ctx.fillStyle = on ? '#dfe6f5' : '#5a6480'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(txt, x, y); ctx.textAlign = 'left'; };
    for (const k of ['astig', 'coma'] as const) {
      const P = PADS[k], on = enabled(k), [ix, iy] = CTL_TERMS[k].map(idx);
      ctx.fillStyle = on ? '#18203a' : '#121629'; ctx.beginPath(); ctx.arc(P.x, P.y, P.r, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = on ? '#3b4a7a' : '#232a44'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(P.x - P.r, P.y); ctx.lineTo(P.x + P.r, P.y); ctx.moveTo(P.x, P.y - P.r); ctx.lineTo(P.x, P.y + P.r); ctx.stroke();
      label(k === 'astig' ? 'Astigmatism' : 'Coma', P.x, P.y - P.r - 8, on);
      label(k === 'astig' ? '0° ↔ · 45° ↕' : 'x ↔ · y ↕', P.x, P.y + P.r + 15, on);
      if (!on) { label('locked', P.x, P.y + 4, false); continue; }
      if (showGhost) { ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(125,255,176,0.7)'; ctx.beginPath(); ctx.arc(P.x - (s.a[ix] / RANGE) * P.r, P.y + (s.a[iy] / RANGE) * P.r, 9, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = s.drag === k ? '#ffd84d' : '#7fb2ff'; ctx.beginPath(); ctx.arc(P.x + (s.c[ix] / RANGE) * P.r, P.y - (s.c[iy] / RANGE) * P.r, 8, 0, 2 * Math.PI); ctx.fill();
    }
    for (const k of ['defocus', 'sph'] as const) {
      const B = BARS[k], on = enabled(k), i = idx(CTL_TERMS[k][0]), xm = (B.x0 + B.x1) / 2, half = (B.x1 - B.x0) / 2;
      label(k === 'defocus' ? 'Defocus' : 'Spherical', xm, B.y - 14, on);
      ctx.strokeStyle = on ? '#3b4a7a' : '#232a44'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(B.x0, B.y); ctx.lineTo(B.x1, B.y); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.strokeStyle = on ? '#56649a' : '#232a44'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xm, B.y - 7); ctx.lineTo(xm, B.y + 7); ctx.stroke();
      if (!on) { label('locked', xm, B.y + 20, false); continue; }
      if (showGhost) { ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(125,255,176,0.7)'; ctx.beginPath(); ctx.arc(xm - (s.a[i] / RANGE) * half, B.y, 9, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = s.drag === k ? '#ffd84d' : '#7fb2ff'; ctx.beginPath(); ctx.arc(xm + (s.c[i] / RANGE) * half, B.y, 8, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.fillStyle = '#7f8aa8'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`Cases closed ${s.cases} of ${s.opened}`, 494, 334);
    ctx.textAlign = 'left';
    drawPopups(ctx, s.pops, dt);
  };

  const down = (e: React.PointerEvent) => {
    if (phase !== 'play') return;
    const p = cv.point(e), ctl = hitCtl(p); if (!ctl) return;
    st.current.drag = ctl; (e.target as Element).setPointerCapture?.(e.pointerId); setFromPointer(ctl, p);
  };
  const move = (e: React.PointerEvent) => { const d = st.current.drag; if (phase === 'play' && d) setFromPointer(d, cv.point(e)); };
  const up = () => { st.current.drag = null; };

  return (
    <div className="gm arc">
      <GameHead title="Seidel detective" level={level} setLevel={changeLevel} score={phase === 'over' ? result.score : 0} game="detective" />
      <p className="gm-q">Aberrations keep creeping into this telescope. Read the star, work out which one is to blame, and drag the matching pad to cancel it. Keep the star sharp until the clock runs out.</p>
      <div className="arc-stage">
        <canvas ref={cv.ref} className="arc-canvas" style={{ aspectRatio: `${W} / ${H}` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img" aria-label="Seidel detective: star image and correction pads" />
        {phase === 'ready' && (
          <ArcadeOverlay>
            <h3>{['Rookie: defocus and astigmatism', 'Inspector: + coma', 'Chief: + spherical, no hints'][level]}</h3>
            <p>{['A dashed green ring shows where each pad must go. Learn what each blur looks like as you fix it.', 'No rings now: the small wavefront map shows the shape of the error.', 'Only the star is left to go on. Cases come faster.'][level]}</p>
            <p className="muted small">Every {['6–9', '4.5–7', '3.5–5.5'][level]} s a new aberration jumps in and keeps drifting. Close each case fast for a bonus; if the Strehl ratio stays below 0.35 the image-quality bar drains.</p>
            <div className="arc-keys"><span>Keys:</span><kbd>← → ↑ ↓</kbd> astigmatism <kbd>W A S D</kbd> coma <kbd>Q E</kbd> defocus <kbd>Z X</kbd> spherical</div>
            <button className="btn primary" onClick={start} style={{ marginTop: 8 }}>Start</button>
          </ArcadeOverlay>
        )}
        {phase === 'over' && (
          <ArcadeOverlay>
            <FinalCard score={result.score} max={GOAL[level]} best={result.best} goal onAgain={start}>
              <p className="small">{result.survived ? 'The image survived.' : 'The image quality ran out.'} {result.cases} of {result.opened} cases closed.</p>
            </FinalCard>
          </ArcadeOverlay>
        )}
      </div>
      <p className="note">Each pad adds the opposite Zernike mode (normalized, up to ±{RANGE} waves RMS), like a deformable mirror in adaptive optics. The modes are orthogonal, so the Strehl ratio is about exp(−(2πσ)²) with σ the RMS of what is left. Learn the shapes in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'seidel' })}>Chapter {chNum('seidel')}</button> and <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'zernike' })}>Chapter {chNum('zernike')}</button>.</p>
    </div>
  );
}
