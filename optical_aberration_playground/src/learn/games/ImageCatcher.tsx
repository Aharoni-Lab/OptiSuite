/**
 * Image catcher: an arcade game about the thin-lens equation. Subjects pop up in front of a lens; slide the
 * screen to where their image forms and snap the picture before they leave. When the subject is inside the
 * focal length there is no real image to catch: call it a magnifier instead.
 */
import { chNum } from '../chapters';
import { useRef, useState } from 'react';
import { useLearn } from '../learnStore';
import { ArcadeOverlay, FinalCard, GameHead, SoundToggle, drawPopups, recordScore, sfx, useArcadeCanvas, useKeys, useLoop, type Popup } from './common';
import { CATCH, CATCH_RULES, blurSpot, catchSubject, imageOf, snapSharpness } from './arcade2';
import type { GameLevel } from './logic';

const W = 640, H = 360, LX = CATCH.lensX, AY = CATCH.axisY, LIFE = [7, 5.5, 4.5];
const GOAL = [2400, 2600, 2400];
const ICONS = ['candle', 'tree', 'arrow', 'flower'] as const;
interface Subj { f: number; so: number; h: number; age: number; icon: typeof ICONS[number] }
interface Reveal { s: Subj; t: number; x: number; ok: boolean; virtual: boolean }

export function ImageCatcher() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [result, setResult] = useState({ score: 0, caught: 0, total: 0, best: false });
  const cv = useArcadeCanvas(W, H);
  const rule = CATCH_RULES[level];
  const newSubj = (): Subj => ({ ...catchSubject(level, Math.random), age: 0, icon: ICONS[Math.floor(Math.random() * ICONS.length)] });
  const fresh = () => ({ x: 200, time: rule.time as number, score: 0, streak: 0, caught: 0, total: 1, subj: newSubj(), gap: 0, reveal: null as Reveal | null, pops: [] as Popup[] });
  const st = useRef(fresh());
  const start = () => { st.current = fresh(); setPhase('play'); };
  const changeLevel = (l: GameLevel) => { setLevel(l); setPhase('ready'); };

  const answer = (virtualCall: boolean) => {
    const s = st.current; if (phase !== 'play' || !s.subj || s.gap > 0) return;
    const sub = s.subj, im = imageOf(sub.f, sub.so), life = LIFE[level];
    if (virtualCall !== !im.real) {
      s.score = Math.max(0, s.score - 30); s.streak = 0; sfx('buzz');
      s.pops.push({ x: virtualCall ? 120 : LX + s.x, y: 60, text: virtualCall ? 'There is a real image: catch it!' : 'Inside f: no real image. Magnifier!', t: 0, color: '#ff8a8a' });
      return;
    }
    const sharp = virtualCall ? 1 : snapSharpness(s.x, im.si);
    if (!virtualCall && sharp < 0.5) {
      s.score = Math.max(0, s.score - 20); s.streak = 0; sfx('buzz');
      s.pops.push({ x: LX + s.x, y: 60, text: `Blurry (${blurSpot(s.x, im.si).toFixed(0)} px spot)`, t: 0, color: '#ff8a8a' });
      return;
    }
    s.streak++; s.caught++;
    const pts = Math.round((100 * sharp + 80 * Math.max(0, 1 - sub.age / life)) * (1 + 0.25 * Math.min(4, s.streak - 1)));
    s.score += pts; sfx('ding');
    s.pops.push({ x: virtualCall ? 120 : LX + s.x, y: 60, text: `${virtualCall ? 'Magnifier! ' : sharp > 0.9 ? 'Sharp! ' : ''}+${pts}${s.streak > 1 ? ` ×${(1 + 0.25 * Math.min(4, s.streak - 1)).toFixed(2)}` : ''}`, t: 0, color: '#ffd84d' });
    s.reveal = { s: sub, t: 0, x: s.x, ok: true, virtual: virtualCall }; s.gap = 1.3;
  };
  const keys = useKeys(phase === 'play', (k) => { if (k === ' ' || k === 'enter') answer(false); if (k === 'm' || k === 'v') answer(true); });

  useLoop(phase === 'play', (dt, t) => {
    const s = st.current, ctx = cv.ctx(); if (!ctx) return;
    s.time -= dt;
    const k = keys.current; if (k.has('arrowleft')) s.x -= 120 * dt; if (k.has('arrowright')) s.x += 120 * dt;
    s.x = Math.max(20, Math.min(CATCH.screenMax, s.x));
    if (s.gap > 0) {
      s.gap -= dt;
      if (s.gap <= 0) { s.subj = newSubj(); s.total++; s.reveal = null; }
    } else {
      const sub = s.subj; sub.age += dt;
      if (rule.drift) sub.so = Math.max(sub.f * 1.02, sub.so - rule.drift * dt * (imageOf(sub.f, sub.so).real ? 1 : 0));
      if (imageOf(sub.f, sub.so).real && imageOf(sub.f, sub.so).si > CATCH.screenMax + 30) sub.age = 99;
      if (sub.age > LIFE[level]) {
        s.streak = 0; sfx('buzz');
        s.pops.push({ x: LX - sub.so, y: AY - 70, text: 'Missed!', t: 0, color: '#ff8a8a' });
        s.reveal = { s: { ...sub }, t: 0, x: s.x, ok: false, virtual: !imageOf(sub.f, sub.so).real }; s.gap = 1.6;
      }
    }
    draw(ctx, s, dt, t);
    if (s.time <= 0) {
      const best = recordScore('catcher', level, Math.round(s.score));
      setResult({ score: Math.round(s.score), caught: s.caught, total: s.total, best }); setPhase('over');
    }
  });

  const drawSubject = (ctx: CanvasRenderingContext2D, x: number, base: number, h: number, icon: Subj['icon'], alpha = 1, dashed = false) => {
    // h > 0 points up (an upright object), h < 0 down (an inverted image)
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, base); ctx.scale(1, h / 30);
    ctx.lineWidth = 2 / Math.max(0.3, Math.abs(h / 30)); if (dashed) ctx.setLineDash([4, 3]);
    const col = icon === 'candle' ? '#ffd84d' : icon === 'tree' ? '#2fd08a' : icon === 'flower' ? '#f25f9a' : '#7fb2ff';
    ctx.strokeStyle = col; ctx.fillStyle = col;
    if (icon === 'candle') { ctx.strokeRect(-4, -22, 8, 22); ctx.beginPath(); ctx.ellipse(0, -27, 3.5, 6, 0, 0, 2 * Math.PI); dashed ? ctx.stroke() : ctx.fill(); }
    else if (icon === 'tree') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -12); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(0, -30); ctx.lineTo(11, -12); ctx.closePath(); dashed ? ctx.stroke() : ctx.fill(); }
    else if (icon === 'flower') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -20); ctx.stroke(); for (let i = 0; i < 5; i++) { const a = (i * 2 * Math.PI) / 5; ctx.beginPath(); ctx.arc(5 * Math.cos(a), -25 + 5 * Math.sin(a), 3.5, 0, 2 * Math.PI); dashed ? ctx.stroke() : ctx.fill(); } }
    else { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(0, -30); ctx.lineTo(6, -22); ctx.stroke(); }
    ctx.restore();
  };

  const draw = (ctx: CanvasRenderingContext2D, s: typeof st.current, dt: number, t: number) => {
    const sub = s.reveal?.s ?? s.subj, im = imageOf(sub.f, sub.so);
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#2a3354'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, AY); ctx.lineTo(W, AY); ctx.stroke(); ctx.setLineDash([]);
    // focal points
    ctx.fillStyle = '#9fb0d0'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.arc(LX + sg * sub.f, AY, 3, 0, 2 * Math.PI); ctx.fill(); ctx.fillText(sg < 0 ? 'F' : 'F′', LX + sg * sub.f, AY + 16); }
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.arc(LX + 2 * sg * sub.f, AY, 2, 0, 2 * Math.PI); ctx.fill(); ctx.fillText(sg < 0 ? '2F' : '2F′', LX + 2 * sg * sub.f, AY + 16); }
    // lens
    ctx.fillStyle = 'rgba(120,200,255,0.45)'; ctx.beginPath(); ctx.moveTo(LX, AY - CATCH.D / 2 - 8); ctx.quadraticCurveTo(LX + 14, AY, LX, AY + CATCH.D / 2 + 8); ctx.quadraticCurveTo(LX - 14, AY, LX, AY - CATCH.D / 2 - 8); ctx.fill();
    ctx.fillStyle = '#c8d2e6'; ctx.fillText(`f = ${sub.f.toFixed(0)}`, LX, AY - CATCH.D / 2 - 14);
    // subject and its distance
    const ox = LX - sub.so, fade = s.reveal ? 1 : Math.min(1, sub.age * 4) * (sub.age > LIFE[level] - 1 ? Math.max(0.2, LIFE[level] - sub.age) : 1);
    drawSubject(ctx, ox, AY, sub.h, sub.icon, fade);
    ctx.fillStyle = '#c8d2e6'; ctx.fillText(`s = ${sub.so.toFixed(0)}`, ox, AY + 34);
    if (!s.reveal) { // time left for this subject
      ctx.fillStyle = '#26304a'; ctx.fillRect(ox - 20, AY + 40, 40, 4); ctx.fillStyle = '#ffd84d'; ctx.fillRect(ox - 20, AY + 40, 40 * Math.max(0, 1 - sub.age / LIFE[level]), 4);
    }
    // the light from the subject's tip through the lens
    const tipY = AY - sub.h;
    ctx.strokeStyle = 'rgba(255,216,77,0.25)'; ctx.lineWidth = 1;
    for (const e of [-CATCH.D / 2, 0, CATCH.D / 2]) { ctx.beginPath(); ctx.moveTo(ox, tipY); ctx.lineTo(LX, AY + e); ctx.stroke(); }
    // the screen
    const sx = LX + s.x, spot = im.real ? blurSpot(s.x, im.si) : 999;
    ctx.fillStyle = '#d7dde8'; ctx.fillRect(sx - 2, AY - 90, 4, 180);
    ctx.fillStyle = '#8f9bb3'; ctx.fillText(`screen s′ = ${s.x.toFixed(0)}`, sx, AY + 106);
    // reveal: principal rays and the image
    if (s.reveal) {
      const rv = s.reveal; rv.t += dt;
      const a = Math.min(1, rv.t * 3);
      ctx.globalAlpha = a; ctx.lineWidth = 1.5;
      if (im.real) {
        const ix = LX + im.si, iy = AY - sub.h * im.m;
        ctx.strokeStyle = '#ffd84d';
        ctx.beginPath(); ctx.moveTo(ox, tipY); ctx.lineTo(LX, tipY); ctx.lineTo(ix, iy); ctx.stroke(); // parallel → through F′
        ctx.beginPath(); ctx.moveTo(ox, tipY); ctx.lineTo(ix, iy); ctx.stroke(); // through the center
        ctx.beginPath(); ctx.moveTo(ox, tipY); ctx.lineTo(LX, iy); ctx.lineTo(ix, iy); ctx.stroke(); // through F → parallel
        drawSubject(ctx, ix, AY, sub.h * im.m, sub.icon, a);
        ctx.fillStyle = '#ffd84d'; ctx.fillText(`image s′ = ${im.si.toFixed(0)}, m = ${im.m.toFixed(2)}`, ix, AY + 122);
      } else {
        const ix = LX + im.si, iy = AY - sub.h * im.m;
        ctx.strokeStyle = '#ffd84d';
        ctx.beginPath(); ctx.moveTo(ox, tipY); ctx.lineTo(LX, tipY); ctx.lineTo(LX + 260, tipY + ((AY - tipY) / sub.f) * 260); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox, tipY); ctx.lineTo(LX + 260, tipY + (sub.h / sub.so) * (LX + 260 - ox)); ctx.stroke();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,216,77,0.7)';
        ctx.beginPath(); ctx.moveTo(LX, tipY); ctx.lineTo(ix, iy); ctx.moveTo(ox, tipY); ctx.lineTo(ix, iy); ctx.stroke(); ctx.setLineDash([]);
        drawSubject(ctx, ix, AY, sub.h * im.m, sub.icon, a, true);
        ctx.fillStyle = '#ffd84d'; ctx.fillText(`virtual image, upright, m = ${im.m.toFixed(1)}`, Math.max(90, ix), AY + 122);
      }
      ctx.globalAlpha = 1;
    }
    // what the screen shows
    const BX = 488, BY = 14, BW = 140, BH = 120;
    ctx.fillStyle = '#000'; ctx.fillRect(BX, BY, BW, BH); ctx.strokeStyle = '#2a3354'; ctx.strokeRect(BX, BY, BW, BH);
    ctx.save(); ctx.beginPath(); ctx.rect(BX, BY, BW, BH); ctx.clip();
    if (spot < 60) {
      ctx.filter = `blur(${(spot / 2.5).toFixed(1)}px)`;
      const m = im.m, scale = Math.max(-2.5, Math.min(2.5, m));
      drawSubject(ctx, BX + BW / 2, BY + BH / 2 + (scale < 0 ? -scale * 15 : 0) - 0, sub.h * scale * 0.9, sub.icon, Math.min(1, 6 / Math.max(1, spot) + 0.35));
      ctx.filter = 'none';
    } else {
      const g = ctx.createRadialGradient(BX + BW / 2, BY + BH / 2, 0, BX + BW / 2, BY + BH / 2, 70); g.addColorStop(0, 'rgba(255,230,160,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(BX, BY, BW, BH);
    }
    ctx.restore();
    ctx.fillStyle = '#8f9bb3'; ctx.textAlign = 'center'; ctx.fillText('on the screen', BX + BW / 2, BY + BH + 13);
    // HUD
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`Score ${Math.round(s.score)}`, 12, 22);
    if (s.streak > 1) { ctx.fillStyle = '#ffd84d'; ctx.fillText(`streak ${s.streak}`, 112, 22); }
    ctx.fillStyle = s.time < 10 ? '#ff6b6b' : '#fff'; ctx.fillText(`${Math.max(0, s.time).toFixed(0)} s`, 12, 42);
    if (level === 0 && !s.reveal) { ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#9fb0d0'; ctx.fillText('1/s + 1/s′ = 1/f', 12, H - 12); }
    void t;
    drawPopups(ctx, s.pops, dt);
  };

  const move = (e: React.PointerEvent) => { if (phase === 'play') st.current.x = Math.max(20, Math.min(CATCH.screenMax, cv.point(e).x - LX)); };

  return (
    <div className="gm arc">
      <GameHead title="Image catcher" level={level} setLevel={changeLevel} score={phase === 'over' ? result.score : 0} game="catcher" extra={<SoundToggle />} />
      <p className="gm-q">Slide the screen (mouse, drag or ← →) to where the image forms and snap it (click or Space) before the subject leaves. Subject inside the focal length? There is no real image: press <b>M</b> or the magnifier button.</p>
      <div className="arc-stage">
        <canvas ref={cv.ref} className="arc-canvas" style={{ aspectRatio: `${W} / ${H}`, cursor: phase === 'play' ? 'ew-resize' : 'default' }} onPointerMove={move} onPointerDown={(e) => { move(e); if (e.pointerType === 'mouse') answer(false); }} role="img" aria-label="Image catcher: a lens, a subject and a movable screen" />
        {phase === 'ready' && (
          <ArcadeOverlay>
            <h3>{rule.name}</h3>
            <p>{[
              'Every subject is farther than the focal length, so its image is real and upside down. Closer subjects image farther away and bigger; at 2F the image is the same size.',
              'The focal length changes from subject to subject, and some subjects are inside f: those make an upright, virtual image you can only see through the lens, like a magnifying glass.',
              'Subjects walk toward the lens, so their image runs away from it. Catch them fast.',
            ][level]}</p>
            <p className="muted small">{rule.time} seconds. Sharp, fast snaps in a row build a streak. A blurry snap or a wrong call costs points.</p>
            <button className="btn primary" onClick={start}>Start</button>
          </ArcadeOverlay>
        )}
        {phase === 'over' && (
          <ArcadeOverlay>
            <FinalCard score={result.score} max={GOAL[level]} best={result.best} goal onAgain={start}>
              <p className="small">Caught {result.caught} of {result.total} subjects.</p>
            </FinalCard>
          </ArcadeOverlay>
        )}
      </div>
      {phase === 'play' && (
        <div className="arc-buttons">
          <button className="btn primary" onClick={() => answer(false)}>Snap (Space)</button>
          <button className="btn" onClick={() => answer(true)}>No real image: magnifier (M)</button>
        </div>
      )}
      <p className="note">Thin lens: 1/s + 1/s′ = 1/f, magnification m = −s′/s. A screen a distance Δ from the image sees a blur spot D·Δ/s′ (lens diameter D), so a far image is more forgiving: its depth of focus is larger. Background in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'apertures' })}>Chapter {chNum('apertures')}</button> and <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'specs' })}>Chapter {chNum('specs')}</button>.</p>
    </div>
  );
}
