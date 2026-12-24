/**
 * Buzz beam: the buzz-wire game, with a laser beam as the wire. Steer a ring along a folded beam from start
 * to finish without letting the beam touch the ring. The beam is a Gaussian beam: lenses squeeze it to a
 * waist and it spreads again, so where it is wide there is little room for a shaky hand.
 */
import { chNum } from '../chapters';
import { useMemo, useRef, useState } from 'react';
import { useLearn } from '../learnStore';
import { ArcadeOverlay, FinalCard, GameHead, SoundToggle, drawPopups, recordScore, sfx, useArcadeCanvas, useLoop, type Popup } from './common';
import { BEAM_LEVELS, beamRing, beamSamples, beamTouches, nearestSample, type BeamSample } from './arcade2';
import type { V2 } from './arcade';
import type { GameLevel } from './logic';

const W = 640, H = 400;
const GOAL = [2200, 2300, 2400];

/** Local minima of the beam radius: the waists. */
const waists = (smp: BeamSample[]) => smp.filter((p, i) => i > 3 && i < smp.length - 4 && p.w < smp[i - 3].w && p.w <= smp[i + 3].w && p.w < 0.6 * Math.max(smp[i - 25]?.w ?? 0, smp[i + 25]?.w ?? 0));

export function BuzzBeam() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [result, setResult] = useState({ score: 0, time: 0, touches: 0, best: false });
  const L = BEAM_LEVELS[level];
  const smp = useMemo(() => beamSamples(L), [L]);
  const R = useMemo(() => beamRing(L, smp), [L, smp]);
  const wl = useMemo(() => {
    const out: { p: BeamSample; i: number }[] = [];
    for (const p of waists(smp)) { const i = smp.indexOf(p); if (!out.some((o) => Math.abs(o.i - i) < 30)) out.push({ p, i }); }
    return out;
  }, [smp]);
  const cv = useArcadeCanvas(W, H);
  const fresh = () => ({ pos: null as V2 | null, armed: false, t: 0, progress: 0, touches: 0, touching: false, cool: 0, lost: false, shake: 0, pops: [] as Popup[], seen: new Set<string>() });
  const st = useRef(fresh());

  const start = () => { st.current = fresh(); setPhase('play'); };
  const changeLevel = (l: GameLevel) => { setLevel(l); setPhase('ready'); };

  useLoop(phase === 'play', (dt, time) => {
    const s = st.current, ctx = cv.ctx(); if (!ctx) return;
    s.cool = Math.max(0, s.cool - dt); s.shake = Math.max(0, s.shake - dt);
    const n = smp.length;
    if (!s.armed) {
      if (s.pos && Math.hypot(s.pos.x - smp[0].x, s.pos.y - smp[0].y) < R * 0.6) { s.armed = true; sfx('pop'); }
    } else {
      s.t += dt;
      const p = s.pos;
      const near = p ? nearestSample(smp, p, s.progress) : { i: s.progress, d: Infinity };
      const w = smp[Math.max(0, near.i)].w;
      if (s.lost) {
        if (p && Math.hypot(p.x - smp[s.progress].x, p.y - smp[s.progress].y) < R - smp[s.progress].w) { s.lost = false; }
      } else if (near.d > R + 6) {
        s.lost = true; s.touches++; s.cool = 0.7; s.shake = 0.3; sfx('buzz');
        s.pops.push({ x: smp[s.progress].x, y: smp[s.progress].y - R - 6, text: 'Off the beam! Come back here', t: 0, color: '#ff8a8a' });
      } else {
        s.touching = beamTouches(near.d, w, R);
        if (s.touching) {
          if (s.cool <= 0) { s.touches++; s.cool = 0.7; s.shake = 0.25; sfx('buzz'); }
        } else s.progress = Math.max(s.progress, near.i);
      }
      // what the beam is doing here
      for (const ln of L.lenses) {
        const k = `l${ln.at}`;
        if (!s.seen.has(k) && smp[s.progress].s >= ln.at) { s.seen.add(k); s.pops.push({ x: smp[s.progress].x, y: smp[s.progress].y - R - 10, text: ln.f > 0 ? `converging lens: f = ${ln.f}` : `diverging lens: f = ${ln.f}`, t: 0, color: '#9fd0ff' }); }
      }
      for (const wv of wl) {
        const k = `w${wv.i}`;
        if (!s.seen.has(k) && s.progress >= wv.i) { s.seen.add(k); s.pops.push({ x: wv.p.x, y: wv.p.y + R + 22, text: `waist: w₀ = ${wv.p.w.toFixed(1)} px`, t: 0, color: '#ffd84d' }); }
      }
      if (s.progress >= n - 3) {
        sfx('ding');
        const score = Math.max(0, Math.round(2000 + 40 * (L.par - s.t) - 120 * s.touches));
        const best = recordScore('buzz', level, score);
        setResult({ score, time: s.t, touches: s.touches, best }); setPhase('over');
      }
    }
    draw(ctx, s, dt, time);
  });

  const draw = (ctx: CanvasRenderingContext2D, s: typeof st.current, dt: number, time: number) => {
    ctx.save();
    if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 8 * s.shake / 0.3, (Math.random() - 0.5) * 8 * s.shake / 0.3);
    ctx.fillStyle = s.cool > 0.45 ? '#2a0f18' : '#0a0f1f'; ctx.fillRect(-10, -10, W + 20, H + 20);
    // grid
    ctx.strokeStyle = '#121a30'; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // the beam band (1/e² radius) with a bright core
    const band = (scale: number, fill: string) => {
      ctx.beginPath();
      smp.forEach((p, i) => { const x = p.x - p.ty * p.w * scale, y = p.y + p.tx * p.w * scale; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      for (let i = smp.length - 1; i >= 0; i--) { const p = smp[i]; ctx.lineTo(p.x + p.ty * p.w * scale, p.y - p.tx * p.w * scale); }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    band(1, 'rgba(255,40,60,0.22)'); band(0.55, 'rgba(255,60,70,0.35)'); band(0.2, 'rgba(255,170,170,0.6)');
    // the part already done
    ctx.strokeStyle = 'rgba(125,255,176,0.8)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= s.progress; i++) (i ? ctx.lineTo(smp[i].x, smp[i].y) : ctx.moveTo(smp[i].x, smp[i].y));
    ctx.stroke();
    // mirrors at the corners
    L.verts.slice(1, -1).forEach((v, k) => {
      const a = L.verts[k], b = L.verts[k + 2];
      const ti = { x: v.x - a.x, y: v.y - a.y }, to = { x: b.x - v.x, y: b.y - v.y }, li = Math.hypot(ti.x, ti.y), lo = Math.hypot(to.x, to.y);
      const nx = to.x / lo - ti.x / li, ny = to.y / lo - ti.y / li, nl = Math.hypot(nx, ny), mx = -ny / nl, my = nx / nl;
      ctx.strokeStyle = '#d7dde8'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(v.x - mx * 34 - (nx / nl) * 4, v.y - my * 34 - (ny / nl) * 4); ctx.lineTo(v.x + mx * 34 - (nx / nl) * 4, v.y + my * 34 - (ny / nl) * 4); ctx.stroke();
    });
    // lenses
    for (const ln of L.lenses) {
      const i = Math.min(smp.length - 1, Math.round(ln.at / 2)), p = smp[i], h = R + 6, nx = -p.ty, ny = p.tx;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(ny, nx));
      ctx.fillStyle = ln.f > 0 ? 'rgba(120,200,255,0.45)' : 'rgba(255,190,120,0.45)';
      ctx.beginPath();
      if (ln.f > 0) { ctx.moveTo(-h, 0); ctx.quadraticCurveTo(0, 9, h, 0); ctx.quadraticCurveTo(0, -9, -h, 0); }
      else { ctx.moveTo(-h, -8); ctx.quadraticCurveTo(0, -1, h, -8); ctx.lineTo(h, 8); ctx.quadraticCurveTo(0, 1, -h, 8); ctx.closePath(); }
      ctx.fill(); ctx.restore();
      ctx.fillStyle = '#9fb0d0'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(ln.label, p.x + nx * (h + 12), p.y + ny * (h + 12) + 4); ctx.textAlign = 'left';
    }
    // start and finish pads
    const pad = (p: BeamSample, txt: string, c: string) => { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = c; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(txt, p.x, p.y - R - 6); ctx.textAlign = 'left'; };
    pad(smp[0], s.armed ? 'START' : 'Put the ring here', s.armed ? '#56649a' : `rgba(125,255,176,${0.6 + 0.4 * Math.sin(time * 6)})`);
    pad(smp[smp.length - 1], 'FINISH', '#ffd84d');
    if (s.lost) { const p = smp[s.progress]; ctx.strokeStyle = `rgba(255,138,138,${0.6 + 0.4 * Math.sin(time * 10)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, 2 * Math.PI); ctx.stroke(); }
    // the ring (the wand)
    if (s.pos) {
      const c = s.touching || s.lost ? '#ff5a5a' : s.armed ? '#7dffb0' : '#c8d2e6';
      ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.shadowColor = c; ctx.shadowBlur = s.touching ? 18 : 8;
      ctx.beginPath(); ctx.arc(s.pos.x, s.pos.y, R, 0, 2 * Math.PI); ctx.stroke(); ctx.shadowBlur = 0;
      ctx.strokeStyle = '#8f9bb3'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(s.pos.x + R * 0.71, s.pos.y + R * 0.71); ctx.lineTo(s.pos.x + R * 0.71 + 40, s.pos.y + R * 0.71 + 40); ctx.stroke();
    }
    ctx.restore();
    // HUD
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`${s.t.toFixed(1)} s`, 12, 22);
    ctx.fillStyle = s.touches ? '#ff8a8a' : '#7dffb0'; ctx.fillText(`touches ${s.touches}`, 80, 22);
    ctx.fillStyle = '#26304a'; ctx.fillRect(200, 13, 200, 8);
    ctx.fillStyle = '#7dffb0'; ctx.fillRect(200, 13, (200 * s.progress) / (smp.length - 1), 8);
    ctx.fillStyle = '#8f9bb3'; ctx.font = '11px system-ui, sans-serif'; ctx.fillText(`par ${L.par} s`, 410, 21);
    drawPopups(ctx, s.pops, dt);
  };

  const move = (e: React.PointerEvent) => { st.current.pos = cv.point(e); };
  const leave = () => { st.current.pos = null; };

  return (
    <div className="gm arc">
      <GameHead title="Buzz beam" level={level} setLevel={changeLevel} score={phase === 'over' ? result.score : 0} game="buzz" extra={<SoundToggle />} />
      <p className="gm-q">The buzz-wire game, with a laser beam as the wire. Move the ring from START to FINISH without letting the beam touch it. The beam narrows at every focus and spreads after it, so the wide parts need the steadiest hand.</p>
      <div className="arc-stage">
        <canvas ref={cv.ref} className="arc-canvas" style={{ aspectRatio: `${W} / ${H}`, cursor: phase === 'play' ? 'none' : 'default' }} onPointerMove={move} onPointerDown={move} onPointerLeave={leave} role="img" aria-label="Buzz beam: a ring to steer along a laser beam" />
        {phase === 'ready' && (
          <ArcadeOverlay>
            <h3>{L.name}</h3>
            <p>{L.tip}</p>
            <p className="muted small">Put the ring on the START circle to begin the clock. Each touch costs points; par is {L.par} s. On a touch screen, drag the ring.</p>
            <button className="btn primary" onClick={start}>Start</button>
          </ArcadeOverlay>
        )}
        {phase === 'over' && (
          <ArcadeOverlay>
            <FinalCard score={result.score} max={GOAL[level]} best={result.best} goal onAgain={start}>
              <p className="small">{result.time.toFixed(1)} s (par {L.par} s), {result.touches === 0 ? 'without a single touch' : `${result.touches} touch${result.touches > 1 ? 'es' : ''}`}.</p>
            </FinalCard>
          </ArcadeOverlay>
        )}
      </div>
      <p className="note">The band is the beam's 1/e² radius w(z), from Gaussian-beam (ABCD) propagation through thin lenses: a waist w₀ spreads as w = w₀√(1 + (z/z_R)²) with Rayleigh range z_R = πw₀²/λ, and a lens of focal length f focuses a beam of radius w to w₀ ≈ λf/(πw). The wavelength is drawn about 100× too large so the waists show. Background in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'wavefronts' })}>Chapter {chNum('wavefronts')}</button>.</p>
    </div>
  );
}
