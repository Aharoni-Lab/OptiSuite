/** What each test target is, what it gives, and which problems it can show. Used by the lab, the chooser, the game and the tests. */
import type { ReactNode } from 'react';
import type { FaultId, TargetId } from './model';

export interface Card { id: TargetId; name: string; short: string; is: ReactNode; read: ReactNode; out: string; pros: string[]; cons: string[]; tip: ReactNode }
export const CARDS: Card[] = [
  {
    id: 'usaf', name: 'USAF 1951', short: 'USAF', out: 'One number: the finest bars you can still count',
    is: <>Sets of three bars, each set about 12% finer than the one before. Six sets (elements) make a group, and every group is twice as fine as the last.</>,
    read: <>Find the last set where you can still count three bars. Its group and element give the resolution: 2<sup>group + (element − 1)/6</sup> line pairs per mm.</>,
    pros: ['Read by eye in seconds, with no software', 'Known everywhere, so results are easy to compare', 'Bars in two directions, and their known size gives the scale'],
    cons: ['Only one number, in steps of 12%, and two people may read it differently', 'Tests one small place, not the whole field', 'Bars are square waves, so their contrast is not the MTF'],
    tip: <>Check that the slide is fine enough. A common one stops at group 7, element 6: 228 line pairs per mm. Any objective above about NA 0.1 can show all of it, and then you have tested nothing.</>,
  },
  {
    id: 'star', name: 'Sector star (Siemens star)', short: 'Star', out: 'The MTF curve in every direction, at one place',
    is: <>Spokes that get finer toward the center. The width of the spokes changes smoothly, so every fineness is there, in every direction.</>,
    read: <>By eye: the smaller the gray center, the better. By software: the contrast on each circle gives one point of the MTF.</>,
    pros: ['Every fineness and every direction in one photo', 'Shows astigmatism at a glance: the gray center is no longer round', 'The easiest slide to focus on: make the gray center as small as possible'],
    cons: ['No numbers printed at each fineness, so an exact value needs software', 'Tests one place only', 'Coarse detail is limited by the size of the star'],
    tip: <>Resolution at the edge of the gray center = number of spoke pairs ÷ (π × its diameter).</>,
  },
  {
    id: 'ronchi', name: 'Ronchi ruling', short: 'Ronchi', out: 'Contrast at one fineness, everywhere in the field',
    is: <>Equal dark and clear lines, one fineness over the whole slide.</>,
    read: <>Compare the contrast in the center, at the edges and in the corners.</>,
    pros: ['Shows the whole field at once: soft corners and a tilted slide stand out', 'Easy to measure: only bright and dark', 'Bent lines reveal distortion'],
    cons: ['One fineness per slide, so a full curve needs a set of slides', 'One direction per photo: turn it by 90° for the other', 'Can make moiré bands with the camera pixels'],
    tip: <>Choose a fineness near half the cutoff of your lens. Much coarser lines always look good, and much finer ones never appear.</>,
  },
  {
    id: 'grid', name: 'Distortion grid', short: 'Grid', out: 'Distortion in %, and µm per pixel over the field',
    is: <>Dots, crossing lines or a checkerboard at exactly equal distances.</>,
    read: <>Software finds the center of every dot and compares it with a perfect grid.</>,
    pros: ['The right slide for distortion, and the data to correct it', 'Gives the pixel size from many points at once', 'Fills the field, so soft corners show too'],
    cons: ['Dots are coarse: it says little about the finest detail', 'Needs software for good numbers', 'A tilted slide or strong coma can look like distortion'],
    tip: <>Fill the whole field, because distortion is largest in the corners. Round dots are easy to locate; checkerboards are the usual choice for computer vision.</>,
  },
  {
    id: 'circles', name: 'Concentric circles', short: 'Circles', out: 'Contrast in every direction, at one fineness',
    is: <>Rings with equal spacing around one center.</>,
    read: <>Go around the rings. If they fade in two opposite places, the sharpness depends on direction.</>,
    pros: ['Astigmatism is visible at once, without software', 'Good for focusing and centering', 'Same fineness everywhere, so differences are easy to see'],
    cons: ['One fineness only', 'Few programs read it, so it is mostly a check by eye'],
    tip: <>Move the focus slowly up and down. With astigmatism, the sharp part of the rings jumps by 90°.</>,
  },
  {
    id: 'edge', name: 'Slanted edge', short: 'Edge', out: 'A precise MTF curve, in one direction',
    is: <>One straight border between dark and clear, turned by about 5°.</>,
    read: <>Software lines up all rows to get a finely sampled edge. Its slope gives the MTF.</>,
    pros: ['Full MTF curve from a small area, camera included', 'Many edges fit into one photo, so the corners can be measured too', 'The standard for cameras (ISO 12233)'],
    cons: ['Nothing to judge by eye', 'One direction per edge: you need a second one at 90°', 'Sharpening and noise reduction in the camera change the result'],
    tip: <>Use raw images, and do not let the bright side reach full white.</>,
  },
  {
    id: 'beads', name: 'Beads or pinholes', short: 'Beads', out: 'The PSF itself: its size and its shape',
    is: <>Points of light smaller than the lens can resolve: tiny fluorescent beads, or holes in a metal film.</>,
    read: <>The picture of one point is the PSF. Measure its width at half height, and look at its shape.</>,
    pros: ['The shape names the aberration: a tail is coma, a line or cross is astigmatism', 'Works in 3D: step the focus to get the depth resolution', 'Beads glow, so they suit fluorescence microscopes'],
    cons: ['Little light, so the image is noisy', 'Beads lie at random places and can clump', 'The camera needs several pixels across each point'],
    tip: <>The bead must be clearly smaller than the resolution. For a high-NA objective, 0.1 µm is common.</>,
  },
  {
    id: 'ruler', name: 'Stage micrometer', short: 'Ruler', out: 'µm per pixel, and so the true magnification',
    is: <>A tiny ruler, often 1 mm long with marks every 10 µm.</>,
    read: <>Count the pixels between two marks that are far apart, and divide.</>,
    pros: ['Simple and direct: known length ÷ number of pixels', 'Certified versions exist, for results that must hold up'],
    cons: ['Says almost nothing about sharpness', 'Only along one line, so it is easily misled by distortion'],
    tip: <>Do this for every objective. The number printed on an objective is only its nominal magnification.</>,
  },
  {
    id: 'richardson', name: 'Richardson slide', short: 'Richardson', out: 'The finest lines a strong objective can show',
    is: <>Many patterns on one slide, made for strong objectives: stars, line gratings, dots and scales. The finest lines are about 0.1 µm wide, near and beyond what visible light can show.</>,
    read: <>Look for the finest grating with visible lines, then check the star for direction and the dots for shape.</>,
    pros: ['Fine enough for NA 0.9 to 1.4, where most USAF slides are far too coarse', 'Resolution, contrast, shape and scale on one slide'],
    cons: ['Expensive, and the patterns are tiny', 'Says little about the whole field', 'A metal pattern does not glow, so it does not test fluorescence directly'],
    tip: <>Match the cover glass. High-NA objectives expect 0.17 mm of glass, and the wrong thickness adds spherical aberration that is not the fault of the objective.</>,
  },
];
export const card = (id: TargetId) => CARDS.find((c) => c.id === id)!;

export interface Fault { id: FaultId; name: string; amt: number; min: number; max: number; step: number; label: string; show: (v: number) => string }
const waves = (v: number) => `${v.toFixed(2)} λ`;
export const FAULTS: Fault[] = [
  { id: 'none', name: 'nothing wrong', amt: 0, min: 0, max: 0, step: 1, label: '', show: () => '' },
  { id: 'defocus', name: 'out of focus', amt: 0.5, min: 0, max: 1.5, step: 0.05, label: 'Defocus', show: waves },
  { id: 'astig', name: 'astigmatism', amt: 0.6, min: 0, max: 1, step: 0.05, label: 'Astigmatism (blurs sideways)', show: waves },
  { id: 'coma', name: 'coma', amt: 0.35, min: 0, max: 0.6, step: 0.05, label: 'Coma', show: waves },
  { id: 'corners', name: 'soft corners', amt: 1.2, min: 0, max: 2, step: 0.1, label: 'Focus error in the corners', show: waves },
  { id: 'distortion', name: 'distortion', amt: 0.08, min: -0.09, max: 0.09, step: 0.01, label: 'Distortion at the edge', show: (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(100 * v).toFixed(0)}%` },
  { id: 'pixels', name: 'pixels too large', amt: 4, min: 1, max: 5, step: 1, label: 'Camera pixel', show: (v) => `${(0.3 * v).toFixed(1)} µm` },
];
export const fault = (id: FaultId) => FAULTS.find((f) => f.id === id)!;

export type Sees = 'yes' | 'part' | 'no';
export const SEES_WORD: Record<Sees, string> = { yes: 'Shows it clearly', part: 'Shows only part of it', no: 'You would miss it' };
type Seen = [Sees, string];
/** Does this target reveal this fault? */
export const SEES: Record<TargetId, Record<Exclude<FaultId, 'none'>, Seen>> = {
  usaf: {
    defocus: ['yes', 'The last readable set moves to a coarser one, the same in both directions.'],
    astig: ['yes', 'One set of bars is lost before the other. Compare the two readings.'],
    coma: ['part', 'The bars get a shadow on one side. The two numbers only say “worse in one direction”, just as for astigmatism.'],
    corners: ['part', 'Coarse bars near the corner look worse than finer ones near the center. Never compare sets without thinking of where they lie.'],
    distortion: ['no', 'The bars lean a little, but the reading hardly changes.'],
    pixels: ['part', 'The limit drops, but nothing says whether the lens or the camera is to blame.'],
  },
  star: {
    defocus: ['yes', 'The gray center grows evenly in all directions. With more defocus, dark and bright spokes even swap places.'],
    astig: ['yes', 'The gray center is stretched, and the two curves split.'],
    coma: ['part', 'The rim gets a shadow on one side and the curves split. A bead shows the cause much better.'],
    corners: ['part', 'One star tests one place. Here its rim turns soft while its center stays good. Put the center of the star in a corner to test that corner.'],
    distortion: ['no', 'Distortion moves points along the spokes, so the spokes stay straight. The curve does not change.'],
    pixels: ['yes', 'Steps and false patterns appear toward the center, and the curve falls too early.'],
  },
  ronchi: {
    defocus: ['part', 'The contrast drops by the same amount everywhere, but only at this one fineness.'],
    astig: ['part', 'These lines lose contrast. Only a second photo with the slide turned by 90° shows that the other direction is fine.'],
    coma: ['part', 'The contrast drops, as it does for any blur. Nothing points to coma.'],
    corners: ['yes', 'The lines fade toward the corners while the center stays good.'],
    distortion: ['part', 'The lines bend. That is a warning, but a grid gives the number.'],
    pixels: ['part', 'With fine lines, wide false bands (moiré) appear.'],
  },
  grid: {
    defocus: ['part', 'All dots are soft. The grid does not say how much detail is lost.'],
    astig: ['part', 'All dots are stretched the same way.'],
    coma: ['part', 'The dots get a faint shadow on one side.'],
    corners: ['yes', 'Sharp dots in the center, soft dots in the corners.'],
    distortion: ['yes', 'The rows bend, and the distance from the center gives the distortion in percent.'],
    pixels: ['no', 'The dots are large, so their centers are still found very well.'],
  },
  circles: {
    defocus: ['yes', 'The rings fade by the same amount all the way around.'],
    astig: ['yes', 'The rings fade left and right and stay sharp at the top and bottom.'],
    coma: ['part', 'The rings fade more in one direction, much like astigmatism.'],
    corners: ['part', 'The outer rings fade first. The corners themselves are outside the pattern.'],
    distortion: ['part', 'The outer rings are too far apart or too close, which is hard to see by eye.'],
    pixels: ['part', 'The rings turn into steps, with false patterns in some directions.'],
  },
  edge: {
    defocus: ['yes', 'The curve falls well below that of a perfect lens.'],
    astig: ['part', 'You get the curve for one direction only. An edge at 90° would look perfect here.'],
    coma: ['part', 'The curve drops, but it does not say why.'],
    corners: ['part', 'This edge is read near the center and looks good. Add an edge in every corner.'],
    distortion: ['no', 'Distortion moves the edge but does not blur it.'],
    pixels: ['yes', 'The curve falls early, because this method measures lens and camera together.'],
  },
  beads: {
    defocus: ['yes', 'The peak drops and light moves into a ring. The width at half height hardly changes at first, so look at the picture too.'],
    astig: ['yes', 'Every point is stretched the same way. Step the focus and the stretch turns by 90°.'],
    coma: ['yes', 'Every point gets a tail with curved rings on one side. That shape is the sign of coma.'],
    corners: ['yes', 'Points in the corner are dimmer and wider than the one in the center.'],
    distortion: ['no', 'The points stay round and sharp. Real beads lie at random places, so nobody notices that they moved.'],
    pixels: ['part', 'A point covers only one or two pixels, so its width depends on where it happens to fall.'],
  },
  ruler: {
    defocus: ['no', 'The marks are soft, but their distance is still right.'],
    astig: ['no', 'The marks are soft, but their distance is still right.'],
    coma: ['no', 'The marks shift together, so their distance is still right.'],
    corners: ['no', 'The ruler lies across the middle and never reaches the corners.'],
    distortion: ['part', 'The outer marks are not as far apart as the inner ones, so the pixel size depends on where you measure.'],
    pixels: ['part', 'It measures the pixel size. You then work out whether the pixels are small enough.'],
  },
  richardson: {
    defocus: ['yes', 'Fine gratings turn gray, and the center of the star grows.'],
    astig: ['yes', 'The star is stretched, and dots become short lines.'],
    coma: ['part', 'The dots get a shadow on one side, but they are small and easy to overlook.'],
    corners: ['part', 'Each pattern sits at its own place, so a soft corner can look like lost resolution.'],
    distortion: ['no', 'The patterns are too small and too few to measure it.'],
    pixels: ['part', 'The finest gratings disappear, but the lens could be the cause as well.'],
  },
};

/** Questions of the chooser: best slides first; `fault` and `miss` drive the pair of simulated photos. */
export interface Question { id: string; q: string; best: [TargetId, string][]; get: string; care: string; fault?: FaultId; miss?: TargetId }
export const QUESTIONS: Question[] = [
  { id: 'detail', q: 'What is the smallest detail I can see?', best: [['usaf', 'quick, by eye, one number'], ['star', 'no steps, all directions'], ['richardson', 'above about NA 0.7, where USAF slides are too coarse']], get: 'A limit in line pairs per mm, or as a line width in µm.', care: 'One limit says nothing about the contrast of coarser detail.', fault: 'defocus', miss: 'ruler' },
  { id: 'mtf', q: 'How much contrast is left at every size of detail?', best: [['edge', 'precise, small area, standard for cameras'], ['star', 'all directions at once']], get: 'The MTF curve, with MTF50 and MTF10.', care: 'Use raw images. Sharpening in the camera makes the curve look too good.', fault: 'defocus', miss: 'grid' },
  { id: 'direction', q: 'Is it equally sharp in all directions?', best: [['star', 'with numbers for each direction'], ['circles', 'by eye, in a second'], ['beads', 'also shows the shape']], get: 'Two curves, or a stretched gray center: the sign of astigmatism.', care: 'Coma also makes directions differ. Check with a bead.', fault: 'astig', miss: 'ruler' },
  { id: 'corners', q: 'Is it sharp out to the corners?', best: [['ronchi', 'same lines everywhere, easy to compare'], ['grid', 'and distortion from the same photo'], ['edge', 'if the slide has an edge in every corner']], get: 'Contrast in the center, at the edges and in the corners.', care: 'If only one side is soft, the slide is probably tilted. Turn it around and look again.', fault: 'corners', miss: 'edge' },
  { id: 'straight', q: 'Are straight lines straight in my images?', best: [['grid', 'the only one made for this']], get: 'Distortion in percent, and the numbers to correct it.', care: 'Fill the whole field, corners included, and keep the slide flat.', fault: 'distortion', miss: 'star' },
  { id: 'scale', q: 'How many µm is one pixel?', best: [['ruler', 'direct, one line'], ['grid', 'many points, whole field'], ['usaf', 'a rough check from the size of a bar']], get: 'µm per pixel, and from it the true magnification.', care: 'With distortion, the answer in the center differs from the one at the edge.', fault: 'distortion', miss: 'beads' },
  { id: 'which', q: 'Which aberration do I have?', best: [['beads', 'the shape tells you'], ['star', 'with several photos through focus']], get: 'The PSF: its tail, cross or rings name the aberration.', care: 'One photo is often not enough. Take one on each side of focus.', fault: 'coma', miss: 'ronchi' },
  { id: 'camera', q: 'Are my camera pixels small enough?', best: [['star', 'false patterns appear in its center'], ['edge', 'compare the curve with the Nyquist limit']], get: 'The fineness where false patterns start.', care: 'Moiré is not detail. Lines that look sharp there can have the wrong spacing.', fault: 'pixels', miss: 'grid' },
  { id: 'highna', q: 'Is my NA 1.4 objective as good as it should be?', best: [['richardson', 'lines down to about 0.1 µm'], ['beads', '0.1 µm beads give the PSF in 3D']], get: 'The finest visible grating, or the width of the PSF.', care: 'Cover glass and immersion oil matter as much as the objective.', fault: 'defocus', miss: 'grid' },
  { id: 'fluo', q: 'How good is my fluorescence microscope?', best: [['beads', 'they glow in your dye’s color'], ['star', 'if the slide itself is fluorescent, or a clear pattern over a glowing layer']], get: 'The PSF in the color and light path you really use.', care: 'An ordinary metal-on-glass slide does not glow. It tests the transmitted light instead.', fault: 'astig', miss: 'ruler' },
];

/** Other patterns met on slides and charts. */
export const COUSINS: [string, string, string][] = [
  ['Checkerboard', 'distortion, camera calibration', 'A grid whose nodes are corners. Computer-vision software finds them very precisely.'],
  ['NBS 1963A', 'resolution limit', 'Like USAF, but each set has five bars and its fineness is printed next to it. More bars make false patterns easier to spot.'],
  ['Variable line grating', 'contrast against fineness', 'Ronchi rulings of several finenesses side by side: a few points of the curve in one photo.'],
  ['Sine pattern', 'MTF directly', 'Gray waves instead of hard bars, so the contrast is the MTF without any correction. Hard to make on a fine slide.'],
  ['ISO 12233 chart', 'cameras', 'A large printed chart with slanted edges, stars and lines for photo cameras.'],
  ['Dead leaves', 'cameras with heavy processing', 'Random overlapping disks that look like natural texture. It shows whether noise reduction wipes out fine detail.'],
  ['Fluorescent slide', 'evenness of the light, color shifts', 'A glowing layer or glowing patterns in glass, for fluorescence microscopes.'],
  ['Combined slide', 'a bit of everything', 'USAF bars, a star, circles, grids and rulings on one piece of glass. A good first purchase.'],
];
