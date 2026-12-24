/**
 * Phased-array defender: an arcade game about interference. A row of antennas sends one beam whose
 * direction is set only by the phase step between neighbors. Steer it onto falling meteors and hold to
 * burn them. More antennas make a narrower, stronger beam; spacing wider than λ/2 adds grating lobes that
 * can hit your own satellites. The wave field is computed live from the antennas.
 */
import { chNum } from '../chapters';
import { useMemo, useRef, useState } from 'react';
import { useLearn } from '../learnStore';
import { ArcadeOverlay, FinalCard, GameHead, SoundToggle, drawPopups, recordScore, sfx, useArcadeCanvas, useKeys, useLoop, type Popup } from './common';
import { ARRAY_RULES, arrayFactor, gratingLobes, steerPhase } from './arcade2';
import type { GameLevel } from './logic';

const W = 640, H = 400, AX = 320, AYA = 384, LAM = 14, CELL = 5, GW = W / CELL, GH = Math.floor(380 / CELL);
const GOAL = [2600, 3000, 2600];
interface Rock { x: number; y: number; vx: number; vy: number; hp: number; r: number; spin: number }
interface Sat { x: number; y: number; vx: number; dmg: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number }
const ang = (x: number, y: number) => Math.atan2(x - AX, AYA - y);

export function PhasedArray() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [result, setResult] = useState({ score: 0, kills: 0, best: false, friendly: 0 });
  const rule = ARRAY_RULES[level];
  const cv = useArcadeCanvas(W, H);
  // per-antenna phasors e^{ikr}/√r on the display grid
  const field = useMemo(() => {
    const N = rule.N, xs = Array.from({ length: N }, (_, n) => AX + (n - (N - 1) / 2) * rule.d * LAM), k = (2 * Math.PI) / LAM;
    const cr = xs.map(() => new Float32Array(GW * GH)), ci = xs.map(() => new Float32Array(GW * GH)), rc = new Float32Array(GW * GH);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL, c = j * GW + i;
      rc[c] = Math.max(LAM, Math.hypot(x - AX, y - AYA));
      xs.forEach((ex, n) => { const r = Math.max(3, Math.hypot(x - ex, y - AYA)), a = 1 / Math.sqrt(r / LAM); cr[n][c] = a * Math.cos(k * r); ci[n][c] = a * Math.sin(k * r); });
    }
    const off = document.createElement('canvas'); off.width = GW; off.height = GH;
    return { xs, cr, ci, rc, off };
  }, [rule]);
  const fresh = () => ({ th: 0, firing: false, time: rule.time as number, score: 0, kills: 0, shields: 3, spawn: 1, every: rule.spawn as number, rocks: [] as Rock[], sats: Array.from({ length: rule.sats }, (_, i) => ({ x: 120 + 400 * i, y: 110 + 70 * i, vx: (i ? -1 : 1) * 32, dmg: 0 })) as Sat[], sparks: [] as Spark[], pops: [] as Popup[], friendly: 0, hurt: 0 });
  const st = useRef(fresh());
  const start = () => { st.current = fresh(); setPhase('play'); };
  const changeLevel = (l: GameLevel) => { setLevel(l); setPhase('ready'); };
  const keys = useKeys(phase === 'play');

  useLoop(phase === 'play', (dt, t) => {
    const s = st.current, ctx = cv.ctx(); if (!ctx) return;
    s.time -= dt; s.hurt = Math.max(0, s.hurt - dt);
    const k = keys.current;
    if (k.has('arrowleft') || k.has('a')) s.th -= 1.1 * dt; if (k.has('arrowright') || k.has('d')) s.th += 1.1 * dt;
    s.th = Math.max(-1.4, Math.min(1.4, s.th));
    const firing = s.firing || k.has(' ');
    const phi = steerPhase(rule.d, s.th), burn = (1.3 * rule.N) / 4;
    // meteors
    s.spawn -= dt;
    if (s.spawn <= 0) {
      s.every = Math.max(0.7, s.every * 0.97); s.spawn = s.every * (0.6 + 0.8 * Math.random());
      const x = 40 + Math.random() * (W - 80), sp = rule.speed * (0.8 + 0.5 * Math.random());
      s.rocks.push({ x, y: -12, vx: (AX - x) * 0.04 * Math.random(), vy: sp, hp: 1, r: 9 + Math.random() * 5, spin: Math.random() * 6 });
    }
    for (let i = s.rocks.length - 1; i >= 0; i--) {
      const r = s.rocks[i]; r.x += r.vx * dt; r.y += r.vy * dt; r.spin += dt;
      if (firing && r.y > 0) r.hp -= arrayFactor(rule.N, rule.d, phi, ang(r.x, r.y)) * burn * dt;
      if (r.hp <= 0) {
        const pts = Math.round(60 + 120 * Math.max(0, 1 - r.y / 360)); s.score += pts; s.kills++; sfx('pop');
        s.pops.push({ x: r.x, y: r.y - 10, text: `+${pts}`, t: 0, color: '#ffd84d' });
        for (let q = 0; q < 12; q++) { const a = Math.random() * 2 * Math.PI, v = 40 + 80 * Math.random(); s.sparks.push({ x: r.x, y: r.y, vx: v * Math.cos(a), vy: v * Math.sin(a), t: 0 }); }
        s.rocks.splice(i, 1);
      } else if (r.y > AYA - 20) {
        s.shields--; s.hurt = 0.5; sfx('buzz'); s.rocks.splice(i, 1);
        s.pops.push({ x: r.x, y: AYA - 40, text: 'Shield hit!', t: 0, color: '#ff8a8a' });
      }
    }
    // friendly satellites
    for (const sat of s.sats) {
      sat.x += sat.vx * dt; if (sat.x < 30 || sat.x > W - 30) sat.vx *= -1;
      const a = firing ? arrayFactor(rule.N, rule.d, phi, ang(sat.x, sat.y)) : 0;
      sat.dmg = a > 0.3 ? sat.dmg + a * 1.4 * dt : Math.max(0, sat.dmg - 0.3 * dt);
      if (sat.dmg >= 1) {
        s.score = Math.max(0, s.score - 150); s.friendly++; sat.dmg = 0; sfx('buzz');
        s.pops.push({ x: sat.x, y: sat.y - 16, text: 'Friendly fire! −150', t: 0, color: '#ff8a8a' });
        sat.x = sat.vx > 0 ? 40 : W - 40;
      }
    }
    for (let i = s.sparks.length - 1; i >= 0; i--) { const p = s.sparks[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t > 0.6) s.sparks.splice(i, 1); }
    draw(ctx, s, phi, firing, dt, t);
    if (s.time <= 0 || s.shields <= 0) {
      const final = Math.round(s.score + (s.shields > 0 ? 150 * s.shields : 0)), best = recordScore('array', level, final);
      setResult({ score: final, kills: s.kills, best, friendly: s.friendly }); setPhase('over');
    }
  });

  const draw = (ctx: CanvasRenderingContext2D, s: typeof st.current, phi: number, firing: boolean, dt: number, t: number) => {
    // the wave field: brightness from the intensity, ripples from the phase
    const { cr, ci, rc, off } = field, N = rule.N, oc = off.getContext('2d')!, im = oc.createImageData(GW, GH);
    // e^{ikr} falls behind by k·x·sin θ for an antenna at x, so the feed phase −nφ lines the waves up at θ0
    const pr = Array.from({ length: N }, (_, n) => Math.cos(n * phi)), pi = Array.from({ length: N }, (_, n) => -Math.sin(n * phi));
    const wt = t * 9, power = firing ? 1 : 0.38;
    for (let c = 0; c < GW * GH; c++) {
      let er = 0, ei = 0;
      for (let n = 0; n < N; n++) { er += pr[n] * cr[n][c] - pi[n] * ci[n][c]; ei += pr[n] * ci[n][c] + pi[n] * cr[n][c]; }
      // |E|² falls as 1/r; times r/λ and over N² it is about the array factor (1 at the beam peak)
      const amp = Math.min(1, Math.sqrt(((er * er + ei * ei) * (rc[c] / LAM)) / (N * N * 1.2)));
      const ripple = 0.55 + 0.45 * Math.cos(Math.atan2(ei, er) - wt);
      const v = amp * ripple * power;
      im.data[4 * c] = 14 + 150 * v; im.data[4 * c + 1] = 18 + 237 * v; im.data[4 * c + 2] = 40 + 215 * v; im.data[4 * c + 3] = 255;
    }
    oc.putImageData(im, 0, 0);
    ctx.save();
    if (s.hurt > 0) ctx.translate((Math.random() - 0.5) * 10 * s.hurt, (Math.random() - 0.5) * 10 * s.hurt);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(off, 0, 0, GW * CELL, GH * CELL);
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, GH * CELL, W, H - GH * CELL);
    // beam directions
    const ray = (a: number, c: string, lab?: string) => {
      ctx.strokeStyle = c; ctx.setLineDash([5, 6]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(AX, AYA); ctx.lineTo(AX + 420 * Math.sin(a), AYA - 420 * Math.cos(a)); ctx.stroke(); ctx.setLineDash([]);
      if (lab) { ctx.fillStyle = c; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(lab, AX + 250 * Math.sin(a), AYA - 250 * Math.cos(a)); ctx.textAlign = 'left'; }
    };
    if (level < 2) ray(s.th, 'rgba(255,255,255,0.35)');
    if (level === 2) for (const g of gratingLobes(rule.d, s.th)) ray(g, 'rgba(255,138,138,0.7)', 'grating lobe');
    // satellites
    for (const sat of s.sats) {
      ctx.save(); ctx.translate(sat.x, sat.y);
      ctx.fillStyle = '#7fb2ff'; ctx.fillRect(-16, -4, 10, 8); ctx.fillRect(6, -4, 10, 8); ctx.fillStyle = '#e8f0ff'; ctx.fillRect(-5, -6, 10, 12);
      if (sat.dmg > 0.05) { ctx.strokeStyle = `rgba(255,90,90,${0.4 + 0.6 * sat.dmg})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 2 * Math.PI * sat.dmg); ctx.stroke(); }
      ctx.restore();
    }
    // meteors
    for (const r of s.rocks) {
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.spin);
      const heat = 1 - r.hp;
      ctx.fillStyle = `rgb(${120 + 135 * heat},${100 + 40 * heat},${90 - 60 * heat})`;
      ctx.beginPath(); for (let q = 0; q < 7; q++) { const a = (q * 2 * Math.PI) / 7, rr = r.r * (0.8 + 0.25 * Math.sin(q * 2.3)); q ? ctx.lineTo(rr * Math.cos(a), rr * Math.sin(a)) : ctx.moveTo(rr * Math.cos(a), rr * Math.sin(a)); } ctx.closePath(); ctx.fill();
      if (heat > 0.05) { ctx.shadowColor = '#ff8a3c'; ctx.shadowBlur = 12 * heat; ctx.strokeStyle = '#ffb36b'; ctx.stroke(); ctx.shadowBlur = 0; }
      ctx.restore();
    }
    for (const p of s.sparks) { ctx.fillStyle = `rgba(255,200,90,${1 - p.t / 0.6})`; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
    ctx.restore();
    // the antennas and their phases
    field.xs.forEach((x, n) => {
      const ph = ((((n * phi) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      ctx.fillStyle = `hsl(${(ph * 180) / Math.PI},80%,60%)`; ctx.fillRect(x - 2, AYA - 4, 4, 12);
    });
    ctx.fillStyle = '#8f9bb3'; ctx.fillRect(AX - 90, AYA + 8, 180, 3);
    // HUD
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.fillText(`Score ${Math.round(s.score)}`, 12, 22);
    ctx.fillStyle = s.time < 10 ? '#ff6b6b' : '#fff'; ctx.textAlign = 'right'; ctx.fillText(`${Math.max(0, s.time).toFixed(0)} s`, W - 12, 22);
    ctx.fillStyle = '#ff8a8a'; ctx.fillText('♥'.repeat(Math.max(0, s.shields)), W - 12, 42); ctx.textAlign = 'left';
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#c8d2e6';
    const deg = (v: number) => `${((v * 180) / Math.PI).toFixed(0)}°`;
    ctx.fillText(`${N} antennas · spacing ${rule.d}λ · beam at ${deg(s.th)} · phase step ${deg(((phi % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI)}`, 12, 42);
    if (!firing) { ctx.fillStyle = '#9fb0d0'; ctx.textAlign = 'right'; ctx.fillText('hold to fire', W - 12, 60); ctx.textAlign = 'left'; }
    drawPopups(ctx, s.pops, dt);
  };

  const aim = (e: React.PointerEvent) => { if (phase !== 'play') return; const p = cv.point(e); st.current.th = Math.max(-1.4, Math.min(1.4, ang(p.x, Math.min(p.y, AYA - 10)))); };

  return (
    <div className="gm arc">
      <GameHead title="Phased-array defender" level={level} setLevel={changeLevel} score={phase === 'over' ? result.score : 0} game="array" extra={<SoundToggle />} />
      <p className="gm-q">Nothing moves in a phased array: the beam turns because each antenna is fed a little later than its neighbor. Point with the mouse (or ← →) and hold the button (or Space) to burn meteors before they hit your shields.</p>
      <div className="arc-stage">
        <canvas ref={cv.ref} className="arc-canvas" style={{ aspectRatio: `${W} / ${H}`, cursor: phase === 'play' ? 'crosshair' : 'default' }}
          onPointerMove={aim} onPointerDown={(e) => { aim(e); st.current.firing = true; }} onPointerUp={() => { st.current.firing = false; }} onPointerLeave={() => { st.current.firing = false; }} onPointerCancel={() => { st.current.firing = false; }}
          role="img" aria-label="Phased-array defender: an antenna array and its wave field" />
        {phase === 'ready' && (
          <ArcadeOverlay>
            <h3>{rule.name}</h3>
            <p>{[
              'Four antenna elements half a wavelength apart make a wide beam: easy to aim, slow to burn.',
              'Eight elements make the beam twice as narrow and twice as strong: you burn faster, but you have to aim better.',
              'The elements are now 1.25λ apart. The beam is narrower still, but extra beams, grating lobes, appear wherever sin θ = sin θ₀ ± λ/d. Don’t burn your own satellites.',
            ][level]}</p>
            <p className="muted small">{rule.time} seconds, 3 shields. A meteor burned high up scores more.</p>
            <button className="btn primary" onClick={start}>Start</button>
          </ArcadeOverlay>
        )}
        {phase === 'over' && (
          <ArcadeOverlay>
            <FinalCard score={result.score} max={GOAL[level]} best={result.best} goal onAgain={start}>
              <p className="small">{result.kills} meteors burned{result.friendly ? `, ${result.friendly} friendly-fire hit${result.friendly > 1 ? 's' : ''}` : ''}.</p>
            </FinalCard>
          </ArcadeOverlay>
        )}
      </div>
      <p className="note">The waves from N antennas spaced d apart add in phase where 2πd·sin θ/λ + φ = 0 (mod 2π), so a phase step φ = −2πd·sin θ₀/λ points the beam at θ₀. The array factor |sin(Nψ/2)/(N sin(ψ/2))|² has a main lobe about 0.89λ/(Nd) wide, and with d &gt; λ/2 it repeats as grating lobes. The same physics shapes diffraction gratings, radar and ultrasound arrays, and spatial light modulators. Background in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'wavefronts' })}>Chapter {chNum('wavefronts')}</button>.</p>
    </div>
  );
}
