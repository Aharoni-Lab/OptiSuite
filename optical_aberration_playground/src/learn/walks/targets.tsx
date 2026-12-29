/** Guided lesson on test targets: one slide per step, photographed by the same simulated microscope. */
import { useMemo } from 'react';
import { Slider } from '../../ui/controls';
import { ChapterRef, T } from '../kit';
import { photograph, readBeads, readUsaf, type Scope, type TargetId } from '../targets/model';
import { PhotoPic, Readout, SlidePic } from '../targets/views';
import { useVals, Walk } from './Walk';

const SLIDES: TargetId[] = ['usaf', 'usaf', 'ronchi', 'star', 'edge', 'beads', 'grid', 'richardson'];
const KINDS: Scope['fault'][] = ['none', 'none', 'corners', 'astig', 'defocus', 'coma', 'distortion', 'none'];

export function TargetsWalk() {
  const [v, set] = useVals([0.12, 0.25, 1.2, 0.6, 0.4, 0.35, 0.08, 0.28]);
  const scopes = SLIDES.map((_, k): Scope => (KINDS[k] === 'none' ? { na: v[k], fault: 'none', amt: 0 } : { na: 0.25, fault: KINDS[k], amt: v[k] }));
  const key = JSON.stringify(scopes[1]), u = useMemo(() => readUsaf(photograph('usaf', scopes[1]), scopes[1]).x, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const bead = readBeads(photograph('beads', scopes[5]), scopes[5]).center;
  const slider = (k: number, label: string, min: number, max: number, step: number, unit?: string, digits = 2, by = 1) => <Slider label={label} unit={unit} digits={digits} value={v[k] * by} min={min} max={max} step={step} onChange={(x) => set(k, x / by)} />;
  const draw = (_: number, i: number) => {
    // the same objects are passed on until a slider moves, so the photos are not computed again
    return <WalkFig key={i} t={SLIDES[i]} na={scopes[i].na} fault={scopes[i].fault} amt={scopes[i].amt} read={i > 0} />;
  };
  return <Walk title="What each slide tells you" draw={draw} note="Simulated photos of a 72 µm wide field at 550 nm. The dashed gray curve is a perfect lens of the same NA. Bars count as visible when their contrast is at least 20%." steps={[
    { t: 'Photograph something you know', d: <>With an unknown sample you cannot tell whether it is blurred or simply looks like that. A test slide is a pattern whose shape and size are known exactly. So every difference between the slide and your photo was made by the microscope.</>, ctl: slider(0, 'NA of the lens', 0.1, 0.28, 0.01) },
    { t: 'USAF 1951: the last bars you can count', d: <>Every set has three bars and is 12% finer than the one before. Find the last set where you still count three. {u ? <>Here it is group {u.g}, element {u.e}, which means {u.f.toFixed(0)} line pairs per mm, or lines {u.b.toFixed(2)} µm wide.</> : <>Here even the first set is lost.</>} Quick and simple, but it is only one number.</>, ctl: slider(1, 'NA of the lens', 0.1, 0.28, 0.01), ask: { q: 'With another objective you can count the bars of every set, down to the last one. What do you know?', a: ['The objective is perfect', 'The slide is too coarse for it', 'The limit is the last set'], right: 1, why: 'You only know that the limit is somewhere beyond the slide. Take a slide with finer groups.' } },
    { t: 'Ronchi ruling: the same lines everywhere', d: <>One fineness, over the whole field. Because the lines are the same everywhere, any change in contrast comes from the lens. Here the corners are soft. USAF bars at the center would not have told you.</>, ctl: slider(2, 'Focus error in the corners', 0, 2, 0.1, 'λ', 1) },
    { t: 'Sector star: every fineness, every direction', d: <>The spokes get finer toward the center, until they melt into gray. If the gray center is round, the sharpness is the same in all directions. With <T id="astigmatism">astigmatism</T> it is stretched, and the curves for the two directions split.</>, ctl: slider(3, 'Astigmatism', 0, 1, 0.05, 'λ') },
    { t: 'Slanted edge: the whole curve', d: <>A single straight border looks like the dullest slide, but software gets the most exact <T id="mtf">MTF</T> curve from it: contrast for every size of detail. The price: one direction only, and nothing to see by eye.</>, ctl: slider(4, 'Defocus', 0, 1.5, 0.05, 'λ') },
    { t: 'Beads: the blur itself', d: <>A point much smaller than the resolution shows the <T id="psf">PSF</T>. Its shape tells you what is wrong. This tail on one side is <T id="coma">coma</T>. Note the width at half height: {bead.x.toFixed(2)} × {bead.y.toFixed(2)} µm. It hides most of the tail, so always look at the picture as well.</>, ctl: slider(5, 'Coma', 0, 0.6, 0.05, 'λ') },
    { t: 'Grid: are the distances right?', d: <>A lens can be sharp and still put things in the wrong place. Dots at equal distances show this <T id="distortion">distortion</T>. The red lines are where the dots should be. If you know the distance between dots, you also get the size of one pixel in µm.</>, ctl: slider(6, 'Distortion at the edge', -9, 9, 1, '%', 0, 100), ask: { q: 'You photograph a sector star through this lens, centered in the field. What happens to its spokes?', a: ['They bend', 'They stay straight', 'They turn gray'], right: 1, why: 'Distortion moves points toward or away from the center, which is along the spokes. The star looks fine. Only the grid catches this fault.' } },
    { t: 'Richardson: for the strongest objectives', d: <>An objective with NA 1.4 can show lines of about 0.13 µm in green light, much finer than a normal USAF slide has. The Richardson slide goes down to about 0.1 µm, next to a star, dots and scales. The picture shows a field 5 times smaller than before.</>, ctl: <Slider label="NA of the objective" digits={2} value={v[7] * 5} min={0.5} max={1.4} step={0.05} onChange={(x) => set(7, x / 5)} />, ask: { q: 'Which single slide answers every question about a microscope?', a: ['USAF 1951', 'The sector star', 'None of them'], right: 2, why: <>Each one is blind to something. A star and a grid together cover most needs. The next section puts all of them on the same microscope. For the camera side, see <ChapterRef id="sensors" />.</> } },
  ]} />;
}

function WalkFig({ t, na, fault, amt, read }: { t: TargetId; na: number; fault: Scope['fault']; amt: number; read: boolean }) {
  const s = useMemo<Scope>(() => ({ na, fault, amt }), [na, fault, amt]);
  return <div className="tt-walk"><div className="tt-pair"><SlidePic t={t} /><PhotoPic t={t} scope={s} marks={read} /></div>{read && <Readout t={t} scope={s} height={170} />}</div>;
}
