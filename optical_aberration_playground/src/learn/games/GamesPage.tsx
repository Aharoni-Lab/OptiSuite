/**
 * Optics games at three levels: real-time arcade games played with the mouse, keys or touch, and
 * challenges that ask for a decision before showing the answer.
 */
import { useLearn } from '../learnStore';
import { getBest } from './common';
import { LEVEL_NAMES, type GameLevel } from './logic';
import { NameThatBlur } from './NameThatBlur';
import { FindTheStop } from './FindTheStop';
import { FocusShots } from './FocusShots';
import { PhotonBudget } from './PhotonBudget';
import { SnellShooter } from './SnellShooter';
import { SeidelDetective } from './SeidelDetective';
import { AchromatRunner } from './AchromatRunner';
import { BuzzBeam } from './BuzzBeam';
import { ImageCatcher } from './ImageCatcher';
import { PhasedArray } from './PhasedArray';

export const GAMES = [
  { id: 'shooter', arcade: true, title: 'Snell shooter', icon: '⌖', time: '1 min', teaches: 'Aim a laser through water, glass, prisms and a lens at moving targets. Feel how much light bends, and use total internal reflection to shoot around walls.', levels: ['the pond: fish under water', 'the glass garden: prisms, a lens', 'the vault: prism, light pipe, mirror'], component: SnellShooter },
  { id: 'detective', arcade: true, title: 'Seidel detective', icon: '⌕', time: '75 s', teaches: 'Aberrations keep creeping into a telescope. Spot the culprit from the star image and cancel it with correction pads, like adaptive optics.', levels: ['defocus, astigmatism, with hints', '+ coma, wavefront map only', '+ spherical, the star only'], component: SeidelDetective },
  { id: 'achromat', arcade: true, title: 'Achromat runner', icon: '◐', time: '1–1.5 min', teaches: 'Chase a moving camera with a crown + flint doublet and keep every color in focus. Learn chromatic aberration, Abbe numbers and the secondary spectrum.', levels: ['one glass pair, three colors', 'the glasses get swapped', 'four colors, tight focus'], component: AchromatRunner },
  { id: 'buzz', arcade: true, title: 'Buzz beam', icon: '〰', time: '30 s', teaches: 'The buzz-wire game with a laser beam as the wire. Lenses squeeze the beam to a waist and it spreads again: feel Gaussian beams, foci and beam expanders.', levels: ['a relay of two lenses', 'a ×3 beam expander', 'a tight focus, little room'], component: BuzzBeam },
  { id: 'catcher', arcade: true, title: 'Image catcher', icon: '⧉', time: '1 min', teaches: 'Slide the screen to where the image forms and snap it before the subject leaves. The thin-lens equation, magnification, real versus virtual images and depth of focus.', levels: ['one lens, real images', 'zoom lens, magnifiers', 'subjects on the move'], component: ImageCatcher },
  { id: 'array', arcade: true, title: 'Phased-array defender', icon: '⋔', time: '1 min', teaches: 'Steer a beam made of interfering waves by the phase step between antennas, and burn meteors. Beam width, gain and grating lobes, in a live wave field.', levels: ['4 antennas, wide beam', '8 antennas, narrow beam', 'wide spacing: grating lobes'], component: PhasedArray },
  { id: 'blur', arcade: false, title: 'Name that blur', icon: '✺', time: '3 min', teaches: 'Recognize defocus, astigmatism, coma, trefoil and spherical aberration from the point image or the blurred picture.', levels: ['one aberration, point image', 'one aberration, blurred star target', 'two aberrations mixed'], component: NameThatBlur },
  { id: 'stop', arcade: false, title: 'Find the stop', icon: '◎', time: '5 min', teaches: 'Decide which opening is the aperture stop, then locate the entrance and exit pupils before the construction is revealed.', levels: ['which opening is the stop?', '+ where is the entrance pupil?', '+ the exit pupil, diverging lenses'], component: FindTheStop },
  { id: 'focus', arcade: false, title: 'Focus in few shots', icon: '◉', time: '4 min', teaches: 'Bracket the focus with few pictures; learn why defocus cannot tell its sign and where the best focus of an aberrated lens is.', levels: ['pure defocus', 'spherical aberration', 'spherical + astigmatism, 4 pictures'], component: FocusShots },
  { id: 'photons', arcade: false, title: 'Photon budget', icon: '✦', time: '5 min', teaches: 'Resolve two fluorescent spots before they bleach: trade NA, magnification, pixel size, camera noise, exposure and power.', levels: ['one picture, 0.6 µm', '10-frame time-lapse, 0.35 µm', '30 frames, 0.25 µm, dim'], component: PhotonBudget },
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
      <p>Games that build intuition you keep: arcade games where you steer light in real time, and challenges that make you commit to an answer before you see it. Each game has three levels; your best scores are kept in this browser.</p>
      {[true, false].map((arc) => (
        <section key={String(arc)}>
          <h2 className="games-sec">{arc ? 'Arcade: play in real time' : 'Challenges: decide, then see why'}</h2>
      <div className="games-grid">
        {GAMES.filter((x) => x.arcade === arc).map((x) => (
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
        </section>
      ))}
    </div>
  );
}
