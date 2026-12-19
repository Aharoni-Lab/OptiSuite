/**
 * Focus in few shots: move the sensor, take a limited number of pictures of a star (point source), and
 * commit to the sharpest position. Teaches the sign ambiguity of defocus, the asymmetric through-focus
 * blur of spherical aberration, best focus versus paraxial focus, and the circle of least confusion.
 */
import { chNum } from '../chapters';
import { useMemo, useState } from 'react';
import { Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { fmt } from '../../viz/format';
import { useLearn } from '../learnStore';
import { FinalCard, GameHead, ImgCanvas, recordScore } from './common';
import { focusCurve, focusLandmarks, focusScore, focusW, makeFocus, psfFromW, strehlOf, type GameLevel } from './logic';

const ROUNDS = 3;
const shotPsf = (W: ReturnType<typeof focusW>) => psfFromW(W, 128, 24, 40);

export function FocusShots() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [game, setGame] = useState(0);
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [z, setZ] = useState(0);
  const [shots, setShots] = useState<{ z: number; psf: Float64Array; w: number }[]>([]);
  const [view, setView] = useState<number | null>(null);
  const [commit, setCommit] = useState<number | null>(null);
  const [gain, setGain] = useState(0);
  const [best, setBest] = useState(false);
  const setup = useMemo(() => makeFocus(level, Math.random), [level, game, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const curve = useMemo(() => (commit !== null ? focusCurve(setup, 1) : null), [commit, setup]);
  const marks = focusLandmarks(setup);
  const left = setup.shots - shots.length;
  const finished = round > ROUNDS;

  const fresh = () => { setZ(0); setShots([]); setView(null); setCommit(null); };
  const reset = (l = level) => { setLevel(l); setGame((g) => g + 1); setRound(1); setScore(0); setBest(false); fresh(); };
  const shoot = () => {
    if (left <= 0 || commit !== null) return;
    const p = shotPsf(focusW(setup, z));
    setShots((s) => [...s, { z, psf: p.psf, w: p.w }]); setView(shots.length);
  };
  const lock = () => {
    const c = focusCurve(setup, 1);
    const g = focusScore(strehlOf(focusW(setup, z)), c.sBest, left);
    setCommit(z); setGain(g); setScore((s) => s + g);
  };
  const next = () => { if (round === ROUNDS) setBest(recordScore('focus', level, score)); setRound((r) => r + 1); fresh(); };
  const shown = view !== null ? shots[view] : null;
  const sorted = [...shots].map((s, i) => ({ ...s, i })).sort((a, b) => a.z - b.z);

  return (
    <div className="demo gm">
      <GameHead title="Focus in few shots" game="focus" level={level} setLevel={(l) => reset(l)} round={round} rounds={ROUNDS} score={score} />
      {finished ? (
        <FinalCard score={score} max={ROUNDS * (100 + 10 * setup.shots)} best={best} onAgain={() => reset()}>
          <p className="small muted">Real focusing works the same way: bracket the focus, read the shape of the blur on each side, and aim for the best focus, not the paraxial one.</p>
        </FinalCard>
      ) : <>
        <p className="gm-task">
          {level === 0 && 'A star is imaged by a lens with nothing but defocus. Move the sensor, take pictures, and commit to the sharpest position. Each picture you do not need is worth 10 points.'}
          {level === 1 && 'This lens has spherical aberration. Find the sensor position with the sharpest star. The blur looks different on the two sides of focus: use that to know which way to go.'}
          {level === 2 && 'Spherical aberration and astigmatism together, and only four pictures. Find the position where the star is most compact.'}
        </p>
        <div className="gm-play">
          <div className="gm-stage">
            {shown ? <ImgCanvas data={shown.psf} w={shown.w} h={shown.w} size={240} gamma={0.4} vmax={0.5} label="picture of the star" />
              : <div className="gm-empty" style={{ width: 240, height: 240 }}>Take a picture to see the star</div>}
            <div className="small muted gm-scale">{shown ? `picture at sensor position ${fmt(shown.z)} µm` : ' '}</div>
          </div>
          <div className="gm-side">
            <Slider label="Sensor position" value={z} min={setup.zMin} max={setup.zMax} step={0.5} unit="µm" onChange={(v) => commit === null && setZ(v)} />
            <div className="row tight">
              <button className="btn" onClick={shoot} disabled={left <= 0 || commit !== null}>📷 Take a picture ({left} left)</button>
              <button className="btn primary" onClick={lock} disabled={commit !== null}>This is my focus</button>
            </div>
            <div className="gm-strip" aria-label="Pictures taken, by sensor position">
              {sorted.map((s) => (
                <button key={s.i} className={`gm-thumb ${view === s.i ? 'on' : ''}`} onClick={() => { setView(s.i); if (commit === null) setZ(s.z); }}>
                  <ImgCanvas data={s.psf} w={s.w} h={s.w} size={64} gamma={0.4} vmax={0.5} />
                  <span>{fmt(s.z)} µm</span>
                </button>
              ))}
            </div>
            {commit !== null && curve && (
              <div className="gm-feedback fb-ok">
                <div className="gm-fb-title">+{gain} points (Strehl {fmt(strehlOf(focusW(setup, commit)))} of the best possible {fmt(curve.sBest)})</div>
                <LinePlot height={170} xLabel="sensor position (µm)" yLabel="Strehl ratio" yRange={[0, 1.02]} legend="none" series={[{ x: curve.z, y: curve.S, label: 'Strehl', color: 'var(--accent)' }]}
                  vlines={[
                    ...shots.map((s) => ({ x: s.z, color: 'var(--muted)', dash: '2 3' })),
                    { x: commit, label: 'you', color: '#d9532c' },
                    { x: curve.zBest, label: 'best', color: '#1a9e77' },
                    ...(setup.w040 || setup.w222 ? [{ x: marks.paraxial, label: 'paraxial', color: '#7b5cc4', dash: '4 3' }] : []),
                    ...(setup.w040 && !setup.w222 && marks.marginal > setup.zMin + 8 && marks.marginal < setup.zMax - 8 ? [{ x: marks.marginal, label: 'marginal', color: '#7b5cc4', dash: '1 3' }] : []),
                  ]} />
                <p className="small">
                  {level === 0 && <>Pure defocus is symmetric: the blur 10 µm before focus looks just like the blur 10 µm after it, so a single picture cannot tell you which way to move. Two pictures that bracket the focus can.</>}
                  {level === 1 && <>The best focus (green) is not the paraxial focus (purple dashed, where rays near the axis meet): it lies about halfway toward the marginal focus (where the edge rays meet), at the defocus that balances the spherical aberration (W₀₂₀ = −W₀₄₀). On one side the star shows a sharp core inside a faint halo; on the other side, a bright ring with a soft center. That asymmetry tells you the direction.</>}
                  {level === 2 && <>With astigmatism, the star becomes a line at two positions (one horizontal, one vertical). Between them is the most compact, round blur, the circle of least confusion; spherical aberration shifts it and makes the two sides look different.</>}
                </p>
                <button className="btn primary" onClick={next}>{round === ROUNDS ? 'See your score' : 'Next lens →'}</button>
              </div>
            )}
          </div>
        </div>
      </>}
      <p className="note">NA 0.25, λ = 550 nm: 1 µm of sensor travel adds {fmt(setup.k)} waves of defocus (W₀₂₀ = Δz·NA²/2λ). Diffraction PSFs; brightness on a fixed scale. Background in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'tradeoffs' })}>Chapter {chNum('tradeoffs')}</button> and <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'seidel' })}>Chapter {chNum('seidel')}</button>.</p>
    </div>
  );
}
