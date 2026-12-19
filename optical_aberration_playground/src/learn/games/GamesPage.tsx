/**
 * Optics games: short, replayable challenges at three levels. Each asks for a decision before showing
 * the answer, which is what makes the idea stick.
 */
import { useLearn } from '../learnStore';
import { getBest } from './common';
import { LEVEL_NAMES, type GameLevel } from './logic';
import { NameThatBlur } from './NameThatBlur';
import { FindTheStop } from './FindTheStop';
import { FocusShots } from './FocusShots';
import { PhotonBudget } from './PhotonBudget';

export const GAMES = [
  { id: 'blur', title: 'Name that blur', icon: '✺', time: '3 min', teaches: 'Recognize defocus, astigmatism, coma, trefoil and spherical aberration from the point image or the blurred picture.', levels: ['one aberration, point image', 'one aberration, blurred star target', 'two aberrations mixed'], component: NameThatBlur },
  { id: 'stop', title: 'Find the stop', icon: '◎', time: '5 min', teaches: 'Decide which opening is the aperture stop, then locate the entrance and exit pupils before the construction is revealed.', levels: ['which opening is the stop?', '+ where is the entrance pupil?', '+ the exit pupil, diverging lenses'], component: FindTheStop },
  { id: 'focus', title: 'Focus in few shots', icon: '◉', time: '4 min', teaches: 'Bracket the focus with few pictures; learn why defocus cannot tell its sign and where the best focus of an aberrated lens is.', levels: ['pure defocus', 'spherical aberration', 'spherical + astigmatism, 4 pictures'], component: FocusShots },
  { id: 'photons', title: 'Photon budget', icon: '✦', time: '5 min', teaches: 'Resolve two fluorescent spots before they bleach: trade NA, magnification, pixel size, camera noise, exposure and power.', levels: ['one picture, 0.6 µm', '10-frame time-lapse, 0.35 µm', '30 frames, 0.25 µm, dim'], component: PhotonBudget },
] as const;

export function GamesPage({ id }: { id?: string }) {
  const go = useLearn((s) => s.go);
  const g = GAMES.find((x) => x.id === id);
  if (g) {
    const C = g.component;
    return (
      <div className="games-page">
        <button className="linkbtn small" onClick={() => go({ kind: 'games' })}>← All games</button>
        <C />
      </div>
    );
  }
  return (
    <div className="games-page">
      <h1 className="learn-title">Optics games</h1>
      <p>Short challenges that make you commit to an answer before you see it: the fastest way to remember what an aberration looks like, where a pupil is, or how many photons a picture needs. Each game has three levels; your best scores are kept in this browser.</p>
      <div className="games-grid">
        {GAMES.map((x) => (
          <button key={x.id} className="game-card" onClick={() => go({ kind: 'games', id: x.id })}>
            <span className="game-icon" aria-hidden>{x.icon}</span>
            <span className="game-title">{x.title}</span>
            <span className="game-teaches">{x.teaches}</span>
            <span className="game-levels">
              {x.levels.map((l, i) => <span key={i} className={`game-level lv${i}`}><b>{LEVEL_NAMES[i]}</b> {l}{getBest(x.id, i as GameLevel) ? <em> · best {getBest(x.id, i as GameLevel)}</em> : null}</span>)}
            </span>
            <span className="game-play">Play · about {x.time}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
