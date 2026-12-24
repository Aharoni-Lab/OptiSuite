/**
 * Find the stop: look at a two-lens system, decide which opening limits the light, then click where you
 * think the entrance (and exit) pupil is. The pupil builder then constructs the answer.
 */
import { chNum } from '../chapters';
import { useMemo, useRef, useState, type MouseEvent } from 'react';
import { fmt } from '../../viz/format';
import { useLearn } from '../learnStore';
import { H, PupilBuilder, W, X, Y, solvePupils, toMmX, type ApId, type PbLens } from '../pupilBuilder';
import { FinalCard, GameHead, recordScore } from './common';
import { makeStopScene, positionPoints, type GameLevel } from './logic';

const ROUNDS = 6;
type Phase = 'stop' | 'ep' | 'xp' | 'reveal';
const AP_NAME: Record<ApId, string> = { stop: 'the iris', l1: 'the rim of L1', l2: 'the rim of L2' };

export function FindTheStop() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [game, setGame] = useState(0);
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [phase, setPhase] = useState<Phase>('stop');
  const [stopGuess, setStopGuess] = useState<ApId | null>(null);
  const [epGuess, setEpGuess] = useState<number | null>(null);
  const [xpGuess, setXpGuess] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [pts, setPts] = useState({ stop: 0, ep: 0, xp: 0 });
  const [best, setBest] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const scene = useMemo(() => makeStopScene(level, Math.random), [level, game, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const sol = useMemo(() => solvePupils(scene), [scene]);
  const finished = round > ROUNDS;
  const perRound = level === 0 ? 100 : level === 1 ? 200 : 300;

  const reset = (l = level) => { setLevel(l); setGame((g) => g + 1); setRound(1); setScore(0); setBest(false); fresh(); };
  const fresh = () => { setPhase('stop'); setStopGuess(null); setEpGuess(null); setXpGuess(null); setPts({ stop: 0, ep: 0, xp: 0 }); };

  const reveal = (ep: number | null, xp: number | null, st: ApId | null) => {
    const p = {
      stop: st === sol.stop.id ? 100 : 0,
      ep: ep === null ? 0 : positionPoints(ep, sol.ep.x),
      xp: xp === null ? 0 : positionPoints(xp, sol.xp.x),
    };
    setPts(p); setScore((s) => s + p.stop + p.ep + p.xp); setPhase('reveal');
  };
  const pickStop = (id: ApId) => {
    if (phase !== 'stop') return;
    setStopGuess(id);
    if (level === 0) reveal(null, null, id); else setPhase('ep');
  };
  const mm = (e: MouseEvent) => {
    const el = svg.current!; const pt = el.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    return Math.round(toMmX(pt.matrixTransform(el.getScreenCTM()!.inverse()).x));
  };
  const click = (e: MouseEvent) => {
    if (phase === 'ep') { const x = mm(e); setEpGuess(x); if (level === 1) reveal(x, null, stopGuess); else setPhase('xp'); }
    else if (phase === 'xp') { const x = mm(e); setXpGuess(x); reveal(epGuess, x, stopGuess); }
  };
  const next = () => {
    if (round === ROUNDS) setBest(recordScore('stop', level, score));
    setRound((r) => r + 1); fresh();
  };

  const lens = (L: PbLens, id: ApId, name: string) => {
    const cx = X(L.x), top = Y(L.r), bot = Y(-L.r), neg = L.f < 0;
    const head = (y: number, up: boolean) => { const s = up !== neg ? -1 : 1; return <path d={`M${cx - 4},${y - 4 * s} L${cx},${y} L${cx + 4},${y - 4 * s}`} className="pb-lens-l" />; };
    const pickable = phase === 'stop';
    return <g className={`pb-lens ${pickable ? 'gm-pickable' : ''} ${stopGuess === id ? 'gm-picked' : ''}`} onClick={pickable ? () => pickStop(id) : undefined}>
      <ellipse cx={cx} cy={Y(0)} rx={5} ry={L.r * 6.2} className="pb-lens-f" />
      <line x1={cx} x2={cx} y1={top} y2={bot} className="pb-lens-l" />
      {head(top, true)}{head(bot, false)}
      {pickable && <rect x={cx - 12} y={top - 8} width={24} height={bot - top + 16} className="gm-hit" />}
      <text x={cx} y={top - 9} textAnchor="middle" className="pb-t">{name}</text>
      <text x={cx} y={bot + 14} textAnchor="middle" className="pb-t">f = {L.f > 0 ? '' : '−'}{fmt(Math.abs(L.f))}</text>
      {level < 2 && [-1, 1].map((sg) => { const fx = X(L.x + sg * L.f); return fx > 0 && fx < W && <g key={sg}><circle cx={fx} cy={Y(0)} r={2.2} className="gm-focal" /><text x={fx} y={Y(0) - 5} textAnchor="middle" className="tiny gm-focal-t">{sg * L.f > 0 ? 'F′' : 'F'}{name.slice(1)}</text></g>; })}
    </g>;
  };
  const marker = (x: number | null, cls: string, label: string) => x !== null && <g className={cls}>
    <line x1={X(x)} x2={X(x)} y1={Y(18)} y2={Y(-18)} /><text x={X(x)} y={Y(-18) + 12} textAnchor="middle" className="pb-t">{label}</text>
  </g>;

  return (
    <div className="demo gm">
      <GameHead title="Find the stop" game="stop" level={level} setLevel={(l) => reset(l)} round={round} rounds={ROUNDS} score={score} />
      {finished ? (
        <FinalCard score={score} max={ROUNDS * perRound} best={best} onAgain={() => reset()}>
          <p className="small muted">The aperture stop is whichever opening limits the cone from the axial object point; the pupils are its images through the lenses in front of and behind it.</p>
        </FinalCard>
      ) : <>
        <p className="gm-task">
          {phase === 'stop' && <>Step 1: which opening is the <b>aperture stop</b>? Click the iris or a lens rim. (Think about how wide the cone from the object is at each opening.)</>}
          {phase === 'ep' && <>Step 2: you picked {AP_NAME[stopGuess!]}. Click on the axis where the <b>entrance pupil</b> is: the stop as seen from the object, through the lens{level ? 'es' : ''} in front of it.</>}
          {phase === 'xp' && <>Step 3: now click where the <b>exit pupil</b> is: the stop as seen from the image side.</>}
          {phase === 'reveal' && <>Round score: stop {pts.stop}{level >= 1 && <> · entrance pupil {pts.ep}</>}{level >= 2 && <> · exit pupil {pts.xp}</>}. Watch the construction below.</>}
        </p>
        {phase !== 'reveal' ? (
          <figure className="fig pb-fig pb gm-stopfig">
            <svg ref={svg} viewBox={`0 0 ${W} ${H}`} onClick={click} onMouseMove={(e) => (phase === 'ep' || phase === 'xp') && setHover(mm(e))} onMouseLeave={() => setHover(null)}
              className={phase === 'ep' || phase === 'xp' ? 'gm-aim' : ''} role="img" aria-label="Two-lens system with an iris">
              <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} className="axis" />
              <g className="pb-obj">
                <line x1={X(scene.xo)} x2={X(scene.xo)} y1={Y(0)} y2={Y(scene.ho)} />
                <path d={`M${X(scene.xo) - 4},${Y(scene.ho) + 6} L${X(scene.xo)},${Y(scene.ho)} L${X(scene.xo) + 4},${Y(scene.ho) + 6}`} />
                <text x={X(scene.xo)} y={Y(0) + 14} textAnchor="middle" className="pb-t">object</text>
              </g>
              {lens(scene.l1, 'l1', 'L1')}
              {lens(scene.l2, 'l2', 'L2')}
              <g className={`pb-stop is-stop ${phase === 'stop' ? 'gm-pickable' : ''} ${stopGuess === 'stop' ? 'gm-picked' : ''}`} onClick={phase === 'stop' ? () => pickStop('stop') : undefined}>
                <line x1={X(scene.xs)} x2={X(scene.xs)} y1={Y(scene.a)} y2={Y(scene.a + 9)} /><line x1={X(scene.xs)} x2={X(scene.xs)} y1={Y(-scene.a)} y2={Y(-scene.a - 9)} />
                {phase === 'stop' && <rect x={X(scene.xs) - 12} y={Y(scene.a + 9) - 4} width={24} height={Y(-scene.a - 9) - Y(scene.a + 9) + 8} className="gm-hit" />}
                <text x={X(scene.xs)} y={Y(scene.a + 9) - 5} textAnchor="middle" className="pb-t">iris</text>
              </g>
              {marker(epGuess, 'gm-guess ep', 'your entrance pupil')}
              {phase === 'ep' && hover !== null && marker(hover, 'gm-guess ep ghost', `x = ${hover}`)}
              {phase === 'xp' && hover !== null && marker(hover, 'gm-guess xp ghost', `x = ${hover}`)}
            </svg>
          </figure>
        ) : (
          <>
            <div className="gm-reveal">
              <div className={pts.stop ? 'ok' : 'bad'}>{pts.stop ? '✓' : '✗'} The stop is <b>{AP_NAME[sol.stop.id]}</b>{stopGuess !== sol.stop.id && <> (you picked {AP_NAME[stopGuess!]})</>}.</div>
              {level >= 1 && <div className={pts.ep >= 60 ? 'ok' : 'bad'}>Entrance pupil at x = <b>{fmt(sol.ep.x)} mm</b>; you clicked {epGuess} mm (+{pts.ep}).</div>}
              {level >= 2 && <div className={pts.xp >= 60 ? 'ok' : 'bad'}>Exit pupil at x = <b>{fmt(sol.xp.x)} mm</b>; you clicked {xpGuess} mm (+{pts.xp}).</div>}
            </div>
            <PupilBuilder key={`${game}-${round}`} initial={scene} hidePresets />
            <button className="btn primary" onClick={next}>{round === ROUNDS ? 'See your score' : 'Next system →'}</button>
          </>
        )}
      </>}
      <p className="note">Paraxial thin lenses; heights drawn larger than lengths. The construction is explained in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'apertures' })}>Chapter {chNum('apertures')}: building the pupils, step by step</button>.</p>
    </div>
  );
}
