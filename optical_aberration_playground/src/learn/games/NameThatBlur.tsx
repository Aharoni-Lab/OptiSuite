/**
 * Name that blur: recognize an aberration from its point-spread function (or from the blurred image of a
 * star target). Missed aberrations come back later in the game and more often in later games.
 */
import { chNum } from '../chapters';
import { useEffect, useMemo, useRef, useState } from 'react';
import { convolve } from '../../engine/imaging';
import { useLearn } from '../learnStore';
import { FinalCard, GameHead, ImgCanvas, WaveCanvas, getMisses, noteAnswer, recordScore } from './common';
import { BLUR_MODES, blurW, makeBlurRound, psfFromW, type BlurId, type GameLevel } from './logic';

const ROUNDS = 10;
const nameOf = (id: BlurId) => BLUR_MODES.find((b) => b.id === id)!.name;

let star: Float32Array | null = null;
function starImage() {
  if (!star) {
    // a 16-spoke star: coarse enough to show the direction of the blur on a 160-pixel image
    const n = 160; star = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i - n / 2 + 0.5, y = j - n / 2 + 0.5, r = Math.hypot(x, y);
      star[j * n + i] = r > n * 0.47 ? 0.5 : r < 2 ? 0.5 : Math.cos(16 * Math.atan2(y, x)) > 0 ? 1 : 0;
    }
  }
  return star;
}

export function NameThatBlur() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [game, setGame] = useState(0);
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [comeback, setComeback] = useState<{ at: number; id: BlurId }[]>([]);
  const [picked, setPicked] = useState<BlurId[]>([]);
  const [answered, setAnswered] = useState(false);
  const [gain, setGain] = useState(0);
  const [log, setLog] = useState<{ ok: boolean; ids: BlurId[] }[]>([]);
  const [best, setBest] = useState(false);
  const t0 = useRef(performance.now());

  const rnd = useMemo(() => {
    const due = comeback.find((c) => c.at === round);
    return { ...makeBlurRound(level, Math.random, getMisses('blur') as Partial<Record<BlurId, number>>, due?.id), again: !!due };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, game, round]);
  const W = useMemo(() => blurW(rnd.terms), [rnd]);
  const psf = useMemo(() => psfFromW(W, 128, 16, 28), [W]);
  const img = useMemo(() => {
    if (level !== 1) return null;
    const big = psfFromW(W, 256, 16, 44); // Airy radius ≈ 10 pixels of the 160-pixel star
    const k = big.w, ker = new Float64Array(k * k);
    let s = 0; for (let i = 0; i < ker.length; i++) s += big.psf[i];
    for (let i = 0; i < ker.length; i++) ker[i] = big.psf[i] / s;
    return convolve({ w: 160, h: 160, data: starImage() }, ker, k).data;
  }, [W, level]);
  const imgMin = useMemo(() => (img ? img.reduce((m, v) => Math.min(m, v), Infinity) : 0), [img]);
  useEffect(() => { t0.current = performance.now(); }, [rnd]);

  const need = level === 2 ? 2 : 1;
  const finished = round > ROUNDS;
  const reset = (l = level) => { setLevel(l); setGame((g) => g + 1); setRound(1); setScore(0); setComeback([]); setPicked([]); setAnswered(false); setLog([]); setBest(false); };

  const submit = (ids: BlurId[]) => {
    const secs = (performance.now() - t0.current) / 1000;
    const hits = ids.filter((i) => rnd.answer.includes(i)).length;
    const ok = hits === rnd.answer.length;
    const speed = Math.max(0, Math.round(50 - 5 * Math.max(0, secs - 2)));
    const g = level === 2 ? hits * 50 + (ok ? speed : 0) : ok ? 100 + speed : 0;
    setGain(g); setScore((s) => s + g); setAnswered(true);
    setLog((l) => [...l, { ok, ids: rnd.answer }]);
    rnd.answer.forEach((id) => noteAnswer('blur', id, ids.includes(id)));
    if (!ok) setComeback((c) => [...c, ...rnd.answer.filter((id) => !ids.includes(id)).map((id) => ({ at: round + 3, id }))]);
  };
  const choose = (id: BlurId) => {
    if (answered) return;
    if (need === 1) { setPicked([id]); submit([id]); return; }
    const next = picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id].slice(-2);
    setPicked(next);
    if (next.length === 2) submit(next);
  };
  const next = () => {
    setPicked([]); setAnswered(false);
    if (round === ROUNDS) setBest(recordScore('blur', level, score));
    setRound((r) => r + 1);
  };
  const max = ROUNDS * 150;

  return (
    <div className="demo gm">
      <GameHead title="Name that blur" game="blur" level={level} setLevel={(l) => reset(l)} round={round} rounds={ROUNDS} score={score} />
      <p className="gm-task">{level === 0 ? 'Which aberration made this point image? Answer fast for bonus points.'
        : level === 1 ? 'This is a star target seen through an aberrated lens. Which aberration is it?'
          : 'Two aberrations are mixed in this point image. Pick both.'}</p>
      {finished ? (
        <FinalCard score={score} max={max} best={best} onAgain={() => reset()}>
          <div className="gm-log">{log.map((l, i) => <span key={i} className={l.ok ? 'ok' : 'bad'} title={l.ids.map(nameOf).join(' + ')}>{l.ok ? '✓' : '✗'}</span>)}</div>
          <p className="small muted">Aberrations you miss come back more often, here and in your next games.</p>
        </FinalCard>
      ) : (
        <div className="gm-play">
          <div className="gm-stage">
            {rnd.again && <div className="gm-tag">back again</div>}
            {level === 1 && img
              ? <ImgCanvas data={img} w={160} h={160} size={240} cmap="gray" vmin={imgMin} label="blurred star target" />
              : <><ImgCanvas data={psf.psf} w={psf.w} h={psf.w} size={240} gamma={0.55} label="point-spread function" />
                <div className="gm-airy" style={{ width: (2 * psf.airy / psf.w) * 240, height: (2 * psf.airy / psf.w) * 240 }} /></>}
            <div className="small muted gm-scale">{level === 1 ? 'star target' : 'point image · dotted circle: the perfect (Airy) spot'}</div>
          </div>
          <div className="gm-side">
            <div className="gm-options">
              {rnd.options.map((id) => {
                const isAns = rnd.answer.includes(id), isPick = picked.includes(id);
                const cls = answered ? (isAns ? 'right' : isPick ? 'wrong' : 'dim') : isPick ? 'picked' : '';
                return <button key={id} className={`gm-opt ${cls}`} onClick={() => choose(id)} disabled={answered}>{nameOf(id)}</button>;
              })}
            </div>
            {need === 2 && !answered && <div className="small muted">{picked.length}/2 picked</div>}
            {answered && (
              <div className={`gm-feedback ${log[log.length - 1]?.ok ? 'fb-ok' : 'fb-bad'}`}>
                <div className="gm-fb-title">{log[log.length - 1]?.ok ? `Right! +${gain}` : gain > 0 ? `One of two: +${gain}` : 'Not this time'}</div>
                <div className="gm-fb-body">
                  <div className="gm-fb-maps">
                    <div><WaveCanvas key={round} W={W} /><div className="tiny muted">wavefront</div></div>
                    {level === 1 && <div><ImgCanvas data={psf.psf} w={psf.w} h={psf.w} size={110} gamma={0.55} /><div className="tiny muted">its point image</div></div>}
                  </div>
                  <div>
                    {rnd.answer.map((id) => <p key={id}><b>{nameOf(id)}</b> ({rnd.terms.find((t) => t.id === id)!.c.toFixed(2)} waves RMS). {BLUR_MODES.find((b) => b.id === id)!.clue}</p>)}
                  </div>
                </div>
                <button className="btn primary" onClick={next} autoFocus>{round === ROUNDS ? 'See your score' : 'Next →'}</button>
              </div>
            )}
          </div>
        </div>
      )}
      <p className="note">Diffraction PSFs computed from Zernike wavefronts (normalized, RMS in waves), with random orientation and sign. Learn the shapes in <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'zernike' })}>Chapter {chNum('zernike')}: what each aberration does to the image</button>.</p>
    </div>
  );
}
