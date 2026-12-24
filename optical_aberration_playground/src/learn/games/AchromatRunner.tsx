/**
 * Achromat runner: an arcade game. A camera sensor drifts back and forth; keep every color of the image
 * focused on it. Move the mouse left/right to set the lens power and up/down to mix in flint glass: a
 * singlet can focus only one color at a time, a crown + flint doublet can bring several together.
 */
import { chNum } from '../chapters';
import { useEffect, useRef, useState } from 'react';
import { useLearn } from '../learnStore';
import { ArcadeOverlay, FinalCard, GameHead, drawPopups, recordScore, useArcadeCanvas, useKeys, useLoop, type Popup } from './common';
import { ACHRO_COLORS, ACHRO_F, ACHRO_RULES, ACHRO_S, achromatSharpness, doubletFocus, glassV, sensorPath, type GlassId } from './arcade';
import type { GameLevel } from './logic';

const W = 640, H = 400, LX = 52, AY = 108, BEAM = 62, ZMAX = 135, ZOOM = 90;
const X = (z: number) => LX + (z / ZMAX) * (W - LX - 30);
const GOAL = [2400, 2800, 3000];
const STRIP = { y0: 226, y1: 300 };

export function AchromatRunner() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [result, setResult] = useState({ score: 0, sharpTime: 0, best: false });
  const cv = useArcadeCanvas(W, H);
  const fresh = () => ({ f: 100, s: 0, score: 0, time: ACHRO_RULES[level].time as number, streak: 0, sharpTime: 0, pair: 0, swapIn: ACHRO_RULES[level].swap as number, flash: 0, seed: Math.random() * 6, t: 0, pops: [] as Popup[] });
  const st = useRef(fresh());
  const start = () => { st.current = fresh(); setPhase('play'); setTimeout(() => grab(), 0); };
  const changeLevel = (l: GameLevel) => { setLevel(l); setPhase('ready'); };
  const keys = useKeys(phase === 'play');

  useLoop(phase === 'play', (dt) => {
    const s = st.current, ctx = cv.ctx(); if (!ctx) return;
    const rule = ACHRO_RULES[level];
    s.time -= dt; s.t += dt; s.flash = Math.max(0, s.flash - dt);
    const k = keys.current;
    if (k.has('arrowleft')) s.f -= 15 * dt; if (k.has('arrowright')) s.f += 15 * dt;
    if (k.has('arrowup')) s.s += 0.6 * dt; if (k.has('arrowdown')) s.s -= 0.6 * dt;
    s.f = Math.max(ACHRO_F[0], Math.min(ACHRO_F[1], s.f)); s.s = Math.max(ACHRO_S[0], Math.min(ACHRO_S[1], s.s));
    if (rule.swap) {
      s.swapIn -= dt;
      if (s.swapIn <= 0) { s.pair = (s.pair + 1) % rule.glasses.length; s.swapIn = rule.swap; s.flash = 2; }
    }
    const [crown, flint] = rule.glasses[s.pair] as unknown as [GlassId, GlassId];
    const sensor = sensorPath(s.t, rule.speed, s.seed);
    const foci = rule.colors.map((i) => doubletFocus(crown, flint, s.f, s.s, ACHRO_COLORS[i].lam));
    const q = achromatSharpness(foci, sensor, rule.tol);
    if (q.sharp > 0.7) { s.streak += dt; s.sharpTime += dt; } else s.streak = 0;
    const mult = 1 + Math.min(2, Math.floor(s.streak / 3));
    const before = Math.floor(s.score / 500);
    s.score += q.sharp * 20 * mult * dt;
    if (Math.floor(s.score / 500) > before) s.pops.push({ x: X(sensor), y: AY - 76, text: `${Math.floor(s.score / 500) * 500}!`, t: 0, color: '#ffd84d' });
    draw(ctx, s, crown, flint, sensor, foci, q, mult, dt);
    if (s.time <= 0) {
      const final = Math.round(s.score), best = recordScore('achromat', level, final);
      setResult({ score: final, sharpTime: s.sharpTime, best }); setPhase('over');
    }
  });

  const draw = (ctx: CanvasRenderingContext2D, s: typeof st.current, crown: GlassId, flint: GlassId, sensor: number, foci: number[], q: ReturnType<typeof achromatSharpness>, mult: number, dt: number) => {
    const rule = ACHRO_RULES[level];
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, W, H);
    // axis
    ctx.strokeStyle = '#2a3354'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, AY); ctx.lineTo(W, AY); ctx.stroke(); ctx.setLineDash([]);
    // incoming white beam
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, AY - BEAM, LX, 2 * BEAM);
    // colored rays to their foci and beyond
    ctx.globalCompositeOperation = 'lighter';
    rule.colors.forEach((ci, j) => {
      const fx = X(foci[j]), c = ACHRO_COLORS[ci].css;
      ctx.strokeStyle = c; ctx.globalAlpha = 0.85; ctx.lineWidth = 1.6;
      for (const sgn of [-1, 1]) {
        const y0 = AY + sgn * BEAM, slope = (AY - y0) / (fx - LX), xe = W;
        ctx.beginPath(); ctx.moveTo(LX, y0); ctx.lineTo(xe, y0 + slope * (xe - LX)); ctx.stroke();
      }
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // the doublet: element thickness shows each power
    const P = 1 / s.f, p2 = s.s * P, p1 = P - p2, k = 1100;
    const t1 = Math.max(2, Math.abs(p1) * k), t2 = Math.max(2, Math.abs(p2) * k);
    const lens = (x: number, t: number, pos: boolean, fill: string) => {
      ctx.fillStyle = fill; ctx.beginPath();
      if (pos) { ctx.moveTo(x, AY - BEAM - 8); ctx.quadraticCurveTo(x + t, AY, x, AY + BEAM + 8); ctx.quadraticCurveTo(x - t, AY, x, AY - BEAM - 8); }
      else { ctx.moveTo(x - t / 2 - 2, AY - BEAM - 8); ctx.lineTo(x + t / 2 + 2, AY - BEAM - 8); ctx.quadraticCurveTo(x - 1, AY, x + t / 2 + 2, AY + BEAM + 8); ctx.lineTo(x - t / 2 - 2, AY + BEAM + 8); ctx.quadraticCurveTo(x + 1, AY, x - t / 2 - 2, AY - BEAM - 8); }
      ctx.fill();
    };
    lens(LX - 6, t1, p1 >= 0, 'rgba(120,200,255,0.55)');
    if (Math.abs(p2) > 1e-5) lens(LX + 6 + t2 / 4, t2, p2 >= 0, 'rgba(255,190,120,0.55)');
    ctx.fillStyle = '#9fb0d0'; ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(crown, 6, AY + BEAM + 26); ctx.fillStyle = '#ffcf99'; ctx.fillText(Math.abs(p2) > 1e-5 ? flint : 'no flint', 6, AY + BEAM + 40);
    // your focus (the d line) on the axis
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); const fx0 = X(s.f); ctx.moveTo(fx0, AY - 7); ctx.lineTo(fx0 + 5, AY); ctx.lineTo(fx0, AY + 7); ctx.lineTo(fx0 - 5, AY); ctx.closePath(); ctx.fill();
    // the sensor
    const sx = X(sensor), good = q.sharp > 0.7;
    ctx.fillStyle = good ? '#2fd08a' : '#8f9bb3'; if (good) { ctx.shadowColor = '#2fd08a'; ctx.shadowBlur = 16; }
    ctx.fillRect(sx - 3, AY - 68, 6, 136); ctx.shadowBlur = 0;
    ctx.fillStyle = '#c8d2e6'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('camera', sx, AY + 84);
    // focus zoom strip
    const cx = W / 2;
    ctx.fillStyle = '#121a33'; ctx.fillRect(10, STRIP.y0, W - 20, STRIP.y1 - STRIP.y0);
    ctx.fillStyle = good ? 'rgba(47,208,138,0.28)' : 'rgba(47,208,138,0.14)'; ctx.fillRect(cx - rule.tol * ZOOM, STRIP.y0, 2 * rule.tol * ZOOM, STRIP.y1 - STRIP.y0);
    ctx.fillStyle = '#8f9bb3'; ctx.fillRect(cx - 1, STRIP.y0, 2, STRIP.y1 - STRIP.y0);
    ctx.fillStyle = '#8f9bb3'; ctx.textAlign = 'left'; ctx.fillText(`focus zoom ×${(ZOOM / ((W - LX - 30) / ZMAX)).toFixed(0)} around the camera · green band: sharp enough`, 16, STRIP.y0 + 13);
    rule.colors.forEach((ci, j) => {
      const e = foci[j] - sensor, x = cx + e * ZOOM, c = ACHRO_COLORS[ci].css, y = STRIP.y0 + 30 + j * 11;
      ctx.fillStyle = c; ctx.strokeStyle = c;
      if (x < 16 || x > W - 16) { ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = x < 16 ? 'left' : 'right'; ctx.fillText(x < 16 ? '◀' : '▶', x < 16 ? 14 : W - 14, y + 4); ctx.textAlign = 'left'; return; }
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fill();
    });
    // bottom panel
    const spread = Math.max(...foci) - Math.min(...foci);
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`Score ${Math.round(s.score)}`, 14, 328);
    if (mult > 1) { ctx.fillStyle = '#ffd84d'; ctx.fillText(`×${mult}`, 130, 328); }
    ctx.fillStyle = s.time < 10 ? '#ff6b6b' : '#fff'; ctx.fillText(`${Math.max(0, s.time).toFixed(0)} s`, 190, 328);
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#c8d2e6';
    ctx.fillText(`f = ${s.f.toFixed(1)} mm · flint share ${s.s.toFixed(2)} · color spread ${spread < 0.1 ? (spread * 1000).toFixed(0) + ' µm' : spread.toFixed(2) + ' mm'}`, 14, 350);
    ctx.fillStyle = '#8f9bb3';
    ctx.fillText(`${crown} (V ${glassV(crown).toFixed(0)}) + ${flint} (V ${glassV(flint).toFixed(0)})`, 14, 370);
    if (level === 0) {
      const blue = foci[0], red = foci[foci.length - 1];
      ctx.fillStyle = '#ffd84d';
      ctx.fillText(Math.abs(blue - red) < rule.tol * 0.6 ? 'Colors together: now just follow the camera.' : blue < red ? 'Blue focuses short of red: move the mouse down (more flint).' : 'Blue focuses beyond red: move the mouse up (less flint).', 14, 390);
    }
    if (s.flash > 0) { ctx.fillStyle = '#ff8a8a'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`New glass: ${crown} + ${flint}. Rebalance!`, W / 2, 20); ctx.textAlign = 'left'; }
    // the spot on the camera
    const SX = 575, SY = 352;
    ctx.fillStyle = '#000'; ctx.fillRect(SX - 44, SY - 44, 88, 88);
    ctx.globalCompositeOperation = 'lighter';
    rule.colors.forEach((ci, j) => {
      const r = Math.min(40, 2.5 + Math.abs(foci[j] - sensor) * 0.12 * 140);
      const g = ctx.createRadialGradient(SX, SY, 0, SX, SY, r); g.addColorStop(0, ACHRO_COLORS[ci].css); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = Math.min(1, 6 / r + 0.25); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(SX, SY, r, 0, 2 * Math.PI); ctx.fill();
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#8f9bb3'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textAlign = 'left'; ctx.fillText('spot on the camera', SX - 41, SY - 33);
    drawPopups(ctx, s.pops, dt);
  };

  // The mouse works like a focus knob: relative moves give fine control. Click captures it (Esc frees it); dragging works too.
  const locked = () => document.pointerLockElement === cv.ref.current;
  const last = useRef<{ x: number; y: number } | null>(null);
  const onMove = (e: React.PointerEvent) => {
    const isLocked = locked(), prev = last.current;
    last.current = { x: e.clientX, y: e.clientY };
    if (phase !== 'play' || !(isLocked || e.buttons)) return;
    const dx = isLocked ? e.movementX : prev ? e.clientX - prev.x : 0, dy = isLocked ? e.movementY : prev ? e.clientY - prev.y : 0;
    const s = st.current;
    s.f = Math.max(ACHRO_F[0], Math.min(ACHRO_F[1], s.f + dx * 0.03));
    s.s = Math.max(ACHRO_S[0], Math.min(ACHRO_S[1], s.s - dy * 0.006));
  };
  const grab = (e?: React.PointerEvent) => {
    if (e) last.current = { x: e.clientX, y: e.clientY }; if (phase === 'play' && !locked()) { try { const r = cv.ref.current?.requestPointerLock?.() as unknown; if (r instanceof Promise) r.catch(() => undefined); } catch { /* not available: dragging still works */ } } };
  useEffect(() => { if (phase !== 'play' && locked()) document.exitPointerLock?.(); });

  return (
    <div className="gm arc">
      <GameHead title="Achromat runner" level={level} setLevel={changeLevel} score={phase === 'over' ? result.score : 0} game="achromat" />
      <p className="gm-q">The camera keeps moving. Keep every color focused on it. Click the game to take the mouse (Esc gives it back): move <b>left/right</b> to move the focus and <b>up/down</b> to trade crown glass for flint glass. Dragging and the arrow keys work too.</p>
      <div className="arc-stage">
        <canvas ref={cv.ref} className="arc-canvas" style={{ aspectRatio: `${W} / ${H}`, cursor: phase === 'play' ? 'grab' : 'default' }} onPointerMove={onMove} onPointerDown={(e) => grab(e)} role="img" aria-label="Achromat runner: colored rays focused by a doublet onto a moving camera" />
        {phase === 'ready' && (
          <ArcadeOverlay>
            <h3>{['Your first achromat', 'Glass swaps', 'Four colors and the secondary spectrum'][level]}</h3>
            <p>{[
              'You start with a single crown lens: glass bends blue more than red, so the colors focus at different places. Mix in a negative flint element until they come together, then follow the camera.',
              'Every 15 s the shop swaps a glass. A flint with a lower Abbe number V needs less of it; a low-dispersion crown (N-FK51A) changes the balance too.',
              'Violet joins in and the band is tight. Two glasses can join only two colors exactly; the rest (the secondary spectrum) is smallest with the right glass pair.',
            ][level]}</p>
            <p className="muted small">{ACHRO_RULES[level].time} seconds. Staying sharp builds a ×2 then ×3 multiplier.</p>
            <button className="btn primary" onClick={start}>Start</button>
          </ArcadeOverlay>
        )}
        {phase === 'over' && (
          <ArcadeOverlay>
            <FinalCard score={result.score} max={GOAL[level]} best={result.best} goal onAgain={start}>
              <p className="small">Sharp on the camera for {result.sharpTime.toFixed(0)} of {ACHRO_RULES[level].time} s.</p>
            </FinalCard>
          </ArcadeOverlay>
        )}
      </div>
      <p className="note">Thin lenses in contact: 1/f(λ) = φ₁(n₁(λ) − 1)/(n₁d − 1) + φ₂(n₂(λ) − 1)/(n₂d − 1), with Sellmeier indices of real Schott glasses. Blue and red meet when φ₂/φ = −V₂/(V₁ − V₂). Background in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'correcting' })}>Chapter {chNum('correcting')}: correcting aberrations</button>.</p>
    </div>
  );
}
