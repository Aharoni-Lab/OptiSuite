/**
 * Snell shooter: an arcade game. Aim a laser through water, glass blocks, prisms and a lens to hit moving
 * targets before the clock runs out. The beam is traced with Snell's law and total internal reflection.
 */
import { chNum } from '../chapters';
import { useRef, useState } from 'react';
import { useLearn } from '../learnStore';
import { ArcadeOverlay, FinalCard, GameHead, drawPopups, recordScore, useArcadeCanvas, useKeys, useLoop, type Popup } from './common';
import { pathHits, shooterLevel, traceRay, SHOOTER_H as H, SHOOTER_W as W, type RayPath, type V2 } from './arcade';
import type { GameLevel } from './logic';

interface Target { x: number; y: number; vx: number; vy: number; r: number; zone: number; dead: number; wob: number }
interface Beam { path: RayPath; t: number; hit: boolean }
const GOAL = [3600, 2600, 1500];

export function SnellShooter() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [result, setResult] = useState({ score: 0, hits: 0, shots: 0, tir: 0, best: false });
  const L = shooterLevel(level);
  const cv = useArcadeCanvas(W, H);
  const st = useRef({ aim: Math.PI / 2, score: 0, combo: 0, hits: 0, shots: 0, tir: 0, time: L.time, cool: 0, targets: [] as Target[], beams: [] as Beam[], pops: [] as Popup[] });

  const spawn = (zone: number): Target => {
    const z = L.zones[zone], a = Math.random() * 2 * Math.PI, sp = L.speed * (0.6 + 0.8 * Math.random());
    return { x: z.x0 + 20 + Math.random() * (z.x1 - z.x0 - 40), y: z.y0 + 10 + Math.random() * (z.y1 - z.y0 - 20), vx: sp * Math.cos(a), vy: 0.35 * sp * Math.sin(a), r: 13, zone, dead: 0, wob: Math.random() * 6 };
  };
  const start = (lv = level) => {
    const LL = shooterLevel(lv);
    st.current = { aim: lv === 0 ? Math.PI / 2 : -Math.PI / 2, score: 0, combo: 0, hits: 0, shots: 0, tir: 0, time: LL.time, cool: 0, targets: [], beams: [], pops: [] };
    for (let i = 0; i < LL.targets; i++) st.current.targets.push(spawn(LL.zones.length > 1 && i === LL.targets - 1 ? 1 : 0));
    setPhase('play');
  };
  const changeLevel = (l: GameLevel) => { setLevel(l); setPhase('ready'); };

  const fire = () => {
    const s = st.current;
    if (phase !== 'play' || s.cool > 0) return;
    s.cool = 0.32; s.shots++;
    const path = traceRay(L.scene, L.turret, { x: Math.cos(s.aim), y: Math.sin(s.aim) });
    if (path.tir.length) { s.tir++; for (const q of path.tir) s.pops.push({ x: q.x, y: q.y - 6, text: 'TIR', t: 0.3, color: '#7fe3ff' }); }
    let hit = false;
    for (const tg of s.targets) {
      if (tg.dead > 0) continue;
      if (pathHits(path.pts, tg, tg.r + 2) >= 0) {
        hit = true; s.hits++; s.combo++;
        const pts = (tg.zone === 1 ? 60 : 100) + 25 * Math.min(s.combo - 1, 8) + (path.tir.length ? 50 : 0);
        s.score += pts; tg.dead = 0.7;
        s.pops.push({ x: tg.x, y: tg.y - 14, text: `+${pts}${s.combo > 1 ? ` ×${s.combo}` : ''}`, t: 0, color: '#ffd84d' });
      }
    }
    if (!hit) { s.combo = 0; }
    s.beams.push({ path, t: 0, hit });
  };

  const keys = useKeys(phase === 'play', (k) => { if (k === ' ' || k === 'enter') fire(); });

  useLoop(phase === 'play', (dt, t) => {
    const s = st.current, ctx = cv.ctx(); if (!ctx) return;
    s.time -= dt; s.cool = Math.max(0, s.cool - dt);
    const k = keys.current, turn = (k.has('arrowleft') || k.has('a') ? -1 : 0) + (k.has('arrowright') || k.has('d') ? 1 : 0);
    if (turn) s.aim += turn * 1.4 * dt * (level === 0 ? -1 : 1);
    for (const tg of s.targets) {
      if (tg.dead > 0) { tg.dead -= dt; if (tg.dead <= 0) Object.assign(tg, spawn(tg.zone)); continue; }
      const z = L.zones[tg.zone];
      tg.x += tg.vx * dt; tg.y += tg.vy * dt;
      if (tg.x < z.x0 + tg.r || tg.x > z.x1 - tg.r) { tg.vx *= -1; tg.x = Math.max(z.x0 + tg.r, Math.min(z.x1 - tg.r, tg.x)); }
      if (tg.y < z.y0 + tg.r || tg.y > z.y1 - tg.r) { tg.vy *= -1; tg.y = Math.max(z.y0 + tg.r, Math.min(z.y1 - tg.r, tg.y)); }
    }
    draw(ctx, s, dt, t);
    if (s.time <= 0) {
      const best = recordScore('shooter', level, s.score);
      setResult({ score: s.score, hits: s.hits, shots: s.shots, tir: s.tir, best }); setPhase('over');
    }
  });

  const draw = (ctx: CanvasRenderingContext2D, s: typeof st.current, dt: number, t: number) => {
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1430'); g.addColorStop(1, '#141a2e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // media
    for (const m of L.scene.media) {
      ctx.beginPath(); m.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
      ctx.fillStyle = m.name === 'water' ? 'rgba(40,120,220,0.32)' : 'rgba(140,220,255,0.18)'; ctx.fill();
      ctx.strokeStyle = 'rgba(160,220,255,0.75)'; ctx.lineWidth = 1.5; ctx.stroke();
      const cx = m.pts.reduce((a, p) => a + p.x, 0) / m.pts.length, cy = m.pts.reduce((a, p) => a + p.y, 0) / m.pts.length;
      ctx.fillStyle = 'rgba(200,235,255,0.8)'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(m.name === 'water' ? `water · n = ${m.n}` : `n = ${m.n}`, m.name === 'water' ? W - 70 : cx, m.name === 'water' ? H - 10 : cy + 4); ctx.textAlign = 'left';
    }
    if (level === 0) { // ripples on the water surface
      ctx.strokeStyle = 'rgba(160,220,255,0.35)'; ctx.beginPath();
      for (let x = 0; x <= W; x += 8) ctx.lineTo(x, 150 + 1.5 * Math.sin(x / 18 + t * 2));
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (const m of L.scene.mirrors) { ctx.strokeStyle = '#d7dde8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(m.a.x, m.a.y); ctx.lineTo(m.b.x, m.b.y); ctx.stroke(); }
    for (const w of L.scene.walls) { ctx.strokeStyle = '#59606e'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(w.a.x, w.a.y); ctx.lineTo(w.b.x, w.b.y); ctx.stroke(); }
    // targets
    for (const tg of s.targets) {
      const fish = level === 0 && tg.zone === 0;
      if (tg.dead > 0) { // burst
        const k = 1 - tg.dead / 0.7; ctx.strokeStyle = `rgba(255,216,77,${1 - k})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r + 22 * k, 0, 2 * Math.PI); ctx.stroke(); continue;
      }
      ctx.save(); ctx.translate(tg.x, tg.y);
      if (fish) {
        if (tg.vx < 0) ctx.scale(-1, 1);
        ctx.rotate(0.08 * Math.sin(t * 6 + tg.wob));
        ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.ellipse(0, 0, tg.r, tg.r * 0.6, 0, 0, 2 * Math.PI); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-tg.r + 2, 0); ctx.lineTo(-tg.r - 9, -7); ctx.lineTo(-tg.r - 9, 7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.arc(tg.r * 0.45, -2, 2, 0, 2 * Math.PI); ctx.fill();
      } else {
        const pulse = 1 + 0.08 * Math.sin(t * 5 + tg.wob);
        ctx.fillStyle = tg.zone === 1 ? '#f25f9a' : '#ffd84d';
        ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(0, 0, tg.r * pulse, 0, 2 * Math.PI); ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = '#0b1430'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, tg.r * 0.55, 0, 2 * Math.PI); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 2, 0, 2 * Math.PI); ctx.fillStyle = '#0b1430'; ctx.fill();
      }
      ctx.restore();
    }
    // aim preview: straight until the first surface (Beginner/Intermediate)
    const aimDir: V2 = { x: Math.cos(s.aim), y: Math.sin(s.aim) };
    if (L.preview === 'first') {
      const pv = traceRay(L.scene, L.turret, aimDir, 1);
      ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(255,90,90,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(pv.pts[0].x, pv.pts[0].y); ctx.lineTo(pv.pts[1].x, pv.pts[1].y); ctx.stroke(); ctx.setLineDash([]);
    }
    // beams
    for (let i = s.beams.length - 1; i >= 0; i--) {
      const b = s.beams[i]; b.t += dt;
      if (b.t > 0.6) { s.beams.splice(i, 1); continue; }
      const a = 1 - b.t / 0.6;
      ctx.strokeStyle = `rgba(255,60,60,${a})`; ctx.lineWidth = 3; ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = 14;
      ctx.beginPath(); b.path.pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = `rgba(255,230,230,${a})`; ctx.lineWidth = 1; ctx.stroke();
      if (level === 0 && b.path.pts.length > 2 && b.t < 0.6) { // the normal and the two angles at the water
        const p = b.path.pts[1], d1 = Math.atan2(Math.abs(p.x - b.path.pts[0].x), p.y - b.path.pts[0].y), q = b.path.pts[2], d2 = Math.atan2(Math.abs(q.x - p.x), q.y - p.y);
        ctx.setLineDash([3, 3]); ctx.strokeStyle = `rgba(255,255,255,${0.7 * a})`; ctx.beginPath(); ctx.moveTo(p.x, p.y - 40); ctx.lineTo(p.x, p.y + 40); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.font = '12px system-ui, sans-serif';
        ctx.fillText(`θ₁ ${(d1 * 180 / Math.PI).toFixed(0)}° → θ₂ ${(d2 * 180 / Math.PI).toFixed(0)}°`, p.x + 8, p.y - 8);
      }
    }
    // turret
    ctx.save(); ctx.translate(L.turret.x, L.turret.y); ctx.rotate(s.aim);
    ctx.fillStyle = '#c9d2e3'; ctx.fillRect(0, -5, 26, 10); ctx.fillStyle = '#ff3b30'; ctx.fillRect(24, -3, 4, 6);
    ctx.restore();
    ctx.fillStyle = '#8f9bb3'; ctx.beginPath(); ctx.arc(L.turret.x, L.turret.y, 13, 0, 2 * Math.PI); ctx.fill();
    // HUD
    drawPopups(ctx, s.pops, dt);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif';
    const hudY = level === 0 ? H - 12 : 20;
    ctx.fillText(`Score ${s.score}`, 12, hudY);
    if (s.combo > 1) { ctx.fillStyle = '#ffd84d'; ctx.fillText(`combo ×${s.combo}`, 110, hudY); }
    ctx.fillStyle = s.time < 10 ? '#ff6b6b' : '#fff'; ctx.textAlign = 'right';
    ctx.fillText(`${Math.max(0, s.time).toFixed(0)} s`, W - 12, level === 0 ? 20 : 20); ctx.textAlign = 'left';
  };

  const onMove = (e: React.PointerEvent) => {
    if (phase !== 'play') return;
    const p = cv.point(e); st.current.aim = Math.atan2(p.y - L.turret.y, p.x - L.turret.x);
  };

  return (
    <div className="gm arc">
      <GameHead title="Snell shooter" level={level} setLevel={changeLevel} score={phase === 'over' ? result.score : 0} game="shooter" />
      <p className="gm-q">Aim the laser with the mouse (or ← →) and click (or Space) to fire. The beam bends at every surface, so aim where the light will go, not where the target is.</p>
      <div className="arc-stage">
        <canvas ref={cv.ref} className="arc-canvas" style={{ aspectRatio: `${W} / ${H}`, cursor: phase === 'play' ? 'crosshair' : 'default' }}
          onPointerMove={onMove} onPointerDown={(e) => { onMove(e); fire(); }} role="img" aria-label="Snell shooter arena" />
        {phase === 'ready' && (
          <ArcadeOverlay>
            <h3>{['The pond', 'The glass garden', 'The vault'][level]}</h3>
            <p>{L.tip}</p>
            <p className="muted small">{L.time} seconds. Hits in a row build a combo; a shot that uses total internal reflection earns a bonus.</p>
            <button className="btn primary" onClick={() => start()}>Start</button>
          </ArcadeOverlay>
        )}
        {phase === 'over' && (
          <ArcadeOverlay>
            <FinalCard score={result.score} max={GOAL[level]} best={result.best} goal onAgain={() => start()}>
              <p className="small">{result.hits} hits from {result.shots} shots ({result.shots ? Math.round((100 * result.hits) / result.shots) : 0}% accuracy){result.tir ? ` · ${result.tir} shots with total internal reflection` : ''}.</p>
            </FinalCard>
          </ArcadeOverlay>
        )}
      </div>
      <p className="note">At each surface n₁ sin θ₁ = n₂ sin θ₂ (θ from the normal). Going from glass or water into air beyond the critical angle sin θc = 1/n (48.8° for water, 41.8° for n = 1.5) no light leaves: it is totally reflected. Background in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'wavefronts' })}>Chapter {chNum('wavefronts')}</button>.</p>
    </div>
  );
}
