/**
 * The "Easily confused" sets: topics that look or sound alike, with what separates them.
 * `rows` compare the items feature by feature, one cell per item; `tell` is the quickest way to tell them apart.
 */
import type { ReactNode } from 'react';
import { F } from './figs';

export interface Item { name: string; fig: keyof typeof F; is: string; term?: string }
export interface Lookalike {
  id: string; topic: string; title: string;
  why: string; items: Item[]; rows: [string, ...ReactNode[]][]; tell: ReactNode;
  /** where the course explains it: [chapter id, section id] */
  see: [string, string?][];
}

export const TOPICS = ['How light behaves', 'Lenses and apertures', 'Aberrations that look alike', 'Resolution and sharpness', 'Beams, detectors and measurements'];
const [LIGHT, LENS, AB, RES, MEAS] = TOPICS;

export const LOOKALIKES: Lookalike[] = [
  {
    id: 'bending', topic: LIGHT, title: 'Refraction, diffraction, dispersion or scattering?', why: 'All four send light in a new direction, and two of them make rainbows.',
    items: [
      { name: 'Refraction', fig: 'refraction', is: 'Light changes direction where its speed changes.', term: 'refraction' },
      { name: 'Diffraction', fig: 'diffraction', is: 'A wave spreads because it was cut by an edge or opening.', term: 'diffraction' },
      { name: 'Dispersion', fig: 'dispersion', is: 'The refractive index depends on color, so each color refracts differently.', term: 'dispersion' },
      { name: 'Scattering', fig: 'scattering', is: 'Small particles or roughness send light in many directions.', term: 'scattering' },
    ],
    rows: [
      ['What causes it', 'a new material', 'an edge or a fine pattern', 'a material whose index varies with color', 'particles, cells, rough surfaces'],
      ['Which color turns most', 'violet, slightly', 'red', 'violet', 'no single angle; small particles scatter blue most'],
      ['Example', 'a straw in water', 'a star’s Airy pattern', 'a prism’s rainbow', 'blue sky, fog, milk'],
    ],
    tell: <>Is there a new material? It refracts. Is there an edge or a fine repeating pattern? It diffracts. A rainbow with <b>violet</b> turned most comes from a prism; with <b>red</b> turned most, from a grating.</>,
    see: [['images', 'dispersion'], ['diffraction', 'huygens']],
  },
  {
    id: 'near-far', topic: LIGHT, title: 'Near field or far field?', why: 'The same slit makes two very different patterns, depending on where you look.',
    items: [
      { name: 'Near field (Fresnel)', fig: 'near', is: 'Close to the opening: a shadow with ripples near its edges.' },
      { name: 'Far field (Fraunhofer)', fig: 'farf', is: 'Far away, or at the focus of a lens: the Fourier transform of the opening.' },
    ],
    rows: [
      ['Shape of the pattern', 'changes as you move away', 'keeps its shape and only grows'],
      ['Fresnel number a²/(λz)', '1 or more', 'much less than 1'],
      ['A wider slit gives', 'a wider pattern', 'a narrower pattern'],
    ],
    tell: <>Make the slit narrower. If the pattern gets narrower too, you are in the near field. If it gets <b>wider</b>, you are in the far field. A lens brings the far field to its focal plane, so an in-focus star image is a far-field pattern.</>,
    see: [['diffraction', 'near-far']],
  },
  {
    id: 'coherences', topic: LIGHT, title: 'Temporal or spatial coherence?', why: 'Both are called “coherence”, and losing either one makes fringes disappear.',
    items: [
      { name: 'Too little temporal coherence', fig: 'temporal', is: 'Too many colors: the wave no longer matches a delayed copy of itself.', term: 'temporal-coherence' },
      { name: 'Too little spatial coherence', fig: 'spatial', is: 'Too large a source: the wave is not in step at two places side by side.', term: 'spatial-coherence' },
    ],
    rows: [
      ['Limited by', 'the width of the spectrum', 'the apparent size of the source'],
      ['Size', 'coherence length ≈ λ²/Δλ, along the beam', 'coherence width ≈ λ/θ, across the beam'],
      ['Improve it with', 'a narrower color filter', 'a smaller or more distant source'],
      ['Tested by', 'a Michelson interferometer', 'a double slit'],
    ],
    tell: <>Look at where the fringes fade. Sharp in the middle and washed out at the sides: temporal. Equally weak everywhere: spatial.</>,
    see: [['interference', 'two-coherences']],
  },
  {
    id: 'coherent-incoherent', topic: LIGHT, title: 'Coherent or incoherent imaging?', why: 'The same lens and the same object give different images.',
    items: [
      { name: 'Incoherent', fig: 'incoh', is: 'Object points are independent, so their intensities add.' },
      { name: 'Coherent', fig: 'coh', is: 'Object points have a fixed phase relation, so their fields add first.', term: 'coherence' },
    ],
    rows: [
      ['Add', '|field|² of each point', 'the fields, then square'],
      ['Highest frequency passed', '2 NA/λ, in the intensity', 'NA/λ, in the field'],
      ['Near sharp edges', 'soft, no ringing', 'ringing, and speckle on rough surfaces'],
      ['Examples', 'fluorescence, daylight, stars', 'laser illumination, holography'],
    ],
    tell: <>Look for ringing at edges and for speckle. Both are signs of coherent light. Fluorescence is always incoherent, even when a laser excites it.</>,
    see: [['interference', 'coherent-imaging']],
  },
  {
    id: 'brewster-critical', topic: LIGHT, title: 'Brewster’s angle or the critical angle?', why: 'Both are special angles set by the ratio of two refractive indices.',
    items: [
      { name: 'Brewster’s angle', fig: 'brewster', is: 'One polarization is not reflected at all.', term: 'brewster-angle' },
      { name: 'Beyond the critical angle', fig: 'tir', is: 'All of the light is reflected.', term: 'critical-angle' },
    ],
    rows: [
      ['Formula', 'tan θ = n₂/n₁', 'sin θ = n₂/n₁'],
      ['Glass (1.5) to air', '33.7°', '41.8°'],
      ['Air to glass (1.5)', '56.3°', 'does not exist'],
      ['Depends on polarization', 'yes, only p light', 'no'],
    ],
    tell: <>At Brewster’s angle the reflection is as small as it can be for one polarization. Past the critical angle it is 100% for both. The critical angle exists only when light tries to leave the denser material.</>,
    see: [['polarization', 'brewster'], ['images', 'refraction']],
  },
  {
    id: 'polarizer-waveplate', topic: LIGHT, title: 'Polarizer or wave plate?', why: 'Both are thin disks in a rotating mount that change the polarization.',
    items: [
      { name: 'Polarizer', fig: 'polarizer', is: 'Keeps the part of the field along its axis and removes the rest.', term: 'polarizer' },
      { name: 'Wave plate', fig: 'waveplate', is: 'Delays one part of the field against the other and removes nothing.', term: 'wave-plate' },
    ],
    rows: [
      ['Loses light', 'yes', 'no'],
      ['Acts on unpolarized light', 'yes, makes it linear', 'no visible effect'],
      ['Works for', 'a wide range of colors', 'the one wavelength it was made for'],
    ],
    tell: <>Turn it in front of an ordinary lamp while looking through a fixed polarizer. If the light goes from bright to dark, it is a polarizer. If nothing changes, it is a wave plate.</>,
    see: [['polarization', 'waveplates']],
  },
  {
    id: 'real-virtual', topic: LENS, title: 'Real or virtual image?', why: 'You can see both, but a camera sensor can record only one directly.',
    items: [
      { name: 'Real image', fig: 'real', is: 'The rays really meet there.', term: 'real-image' },
      { name: 'Virtual image', fig: 'virtual', is: 'The rays only seem to come from there.', term: 'virtual-image' },
    ],
    rows: [
      ['Shows on a screen', 'yes', 'no'],
      ['From one lens, it is', 'upside down', 'upright'],
      ['Examples', 'camera, projector, eye', 'magnifier, flat mirror, eyepiece'],
    ],
    tell: <>Put a piece of paper where the image is. If a picture appears on it, the image is real.</>,
    see: [['images', 'real-virtual']],
  },
  {
    id: 'focal-image-plane', topic: LENS, title: 'Focal plane or image plane?', why: 'For a distant scene they are the same place, so the names get swapped.',
    items: [
      { name: 'Focal plane', fig: 'focalPlane', is: 'Where parallel light comes to a focus.', term: 'focal-plane' },
      { name: 'Image plane', fig: 'imagePlane', is: 'Where the image of this particular object forms.' },
    ],
    rows: [
      ['Depends on', 'the lens only', 'the lens and the object distance'],
      ['For an object at 2f', 'at f behind the lens', 'at 2f behind the lens'],
      ['The same place when', 'the object is very far away', 'the object is very far away'],
    ],
    tell: <>Move the object. The image plane moves and the focal plane does not. (Camera makers also call the sensor the “focal plane”, as in “focal-plane shutter”.)</>,
    see: [['images', 'lens-equation']],
  },
  {
    id: 'stops', topic: LENS, title: 'Aperture stop or field stop?', why: 'Both are openings that block light.',
    items: [
      { name: 'Aperture stop', fig: 'apertureStop', is: 'Limits the cone of light from each point.', term: 'aperture-stop' },
      { name: 'Field stop', fig: 'fieldStop', is: 'Limits which points are seen at all.', term: 'field-stop' },
    ],
    rows: [
      ['Close it down and the image gets', 'darker, still complete', 'smaller, still bright'],
      ['Usually located', 'inside the lens', 'at an image: the sensor edge, an eyepiece ring'],
      ['Sets', 'NA, f-number, resolution', 'field of view'],
      ['Ray that defines it', 'marginal ray', 'chief ray at the edge of the field'],
    ],
    tell: <>Partly close it. If the whole picture dims, it is the aperture stop. If the edges of the picture are cut away, it is the field stop.</>,
    see: [['apertures', 'pupil-builder']],
  },
  {
    id: 'mag-resolution', topic: LENS, title: 'Magnification or resolution?', why: 'Making something bigger seems as if it should show more of it.',
    items: [
      { name: 'More magnification', fig: 'magnify', is: 'The image is larger. The blur is larger too.', term: 'magnification' },
      { name: 'More resolution', fig: 'resolve', is: 'Finer detail is separated.', term: 'angular-resolution' },
    ],
    rows: [
      ['Set by', 'focal lengths and distances', 'NA (or aperture) and wavelength'],
      ['A 40×/0.65 against a 40×/1.3 objective', 'the same', 'twice as fine at NA 1.3'],
      ['Too much of it', 'an empty, dim, blurred image', 'no harm, but a shallower depth of field'],
    ],
    tell: <>Ask whether two close points become separate, or just larger. Magnification is useful only until the blur covers about two pixels or can be seen by eye.</>,
    see: [['microscopy', 'objective'], ['images', 'magnification']],
  },
  {
    id: 'dark-corners', topic: LENS, title: 'Vignetting or natural falloff?', why: 'Both make the corners of a picture darker.',
    items: [
      { name: 'Vignetting', fig: 'vignette', is: 'Lens rims cut off part of the tilted beam.', term: 'vignetting' },
      { name: 'Natural falloff (cos⁴)', fig: 'cos4', is: 'Tilted light spreads over more sensor and sees a smaller pupil.', term: 'cos4-falloff' },
    ],
    rows: [
      ['Stopping down', 'removes it', 'changes nothing'],
      ['Blur disks in the corner', 'cat’s-eye shape', 'nearly round'],
      ['Avoid it with', 'larger elements', 'a lens that is telecentric toward the sensor'],
    ],
    tell: <>Take the same picture at f/2 and at f/8. The part of the darkening that goes away was vignetting.</>,
    see: [['apertures'], ['correcting', 'vignetting']],
  },
  {
    id: 'defocus-family', topic: AB, title: 'Defocus, field curvature or astigmatism?', why: 'All three make soft images, and refocusing changes all three.',
    items: [
      { name: 'Defocus', fig: 'defocus', is: 'The sensor is at the wrong distance.', term: 'defocus' },
      { name: 'Field curvature', fig: 'fieldCurv', is: 'The sharp image lies on a bowl, not on a plane.', term: 'field-curvature' },
      { name: 'Astigmatism', fig: 'astig', is: 'Lines in two directions focus at two distances.', term: 'astigmatism' },
    ],
    rows: [
      ['Across the picture', 'the same everywhere', 'grows as field²', 'grows as field²'],
      ['Shape of the blur', 'round', 'round', 'a line, then a disk, then a line at 90°'],
      ['Refocusing', 'fixes everything', 'fixes the center or the edge, not both', 'moves the sharp direction, never fixes both'],
    ],
    tell: <>Refocus and look at the corner. Everything becomes sharp together: defocus. The corner sharpens as the center blurs: field curvature. Lines sharpen in one direction at a time: astigmatism.</>,
    see: [['seidel'], ['correcting', 'field']],
  },
  {
    id: 'spherical-defocus', topic: AB, title: 'Spherical aberration or defocus?', why: 'Both blur the center of the field evenly, and each can partly hide the other.',
    items: [
      { name: 'Defocus', fig: 'sphDefocus', is: 'All rays share one focus, but the sensor is not there.', term: 'defocus' },
      { name: 'Spherical aberration', fig: 'sph', is: 'Edge rays and center rays focus at different distances.', term: 'spherical-aberration' },
    ],
    rows: [
      ['Wavefront error', 'ρ²', 'ρ⁴'],
      ['Is there a sharp position?', 'yes', 'no, only a best one'],
      ['Images on the two sides of focus', 'the same', 'different'],
      ['Ray fan', 'a tilted straight line', 'an S-shaped cubic'],
    ],
    tell: <>Go through focus and compare the two sides. If the blur looks different before and after focus, there is spherical aberration.</>,
    see: [['measuring', 'star-test'], ['ray-fans', 'signatures']],
  },
  {
    id: 'coma-lateral', topic: AB, title: 'Coma or lateral color?', why: 'Both put a one-sided smear on stars and edges away from the center.',
    items: [
      { name: 'Coma', fig: 'coma', is: 'Each ring of the pupil makes a shifted circle.', term: 'coma' },
      { name: 'Lateral color', fig: 'lateral', is: 'Magnification depends on color.', term: 'lateral-color' },
    ],
    rows: [
      ['Colored edges', 'no', 'yes: one color on the inner edge, another on the outer'],
      ['With a narrow color filter', 'still there', 'gone'],
      ['Stopping down', 'helps strongly (blur ∝ aperture²)', 'does not help'],
    ],
    tell: <>Take a picture through a green filter. Coma stays. Lateral color disappears.</>,
    see: [['seidel'], ['correcting', 'glass']],
  },
  {
    id: 'axial-lateral-color', topic: AB, title: 'Axial or lateral color?', why: 'Both are called chromatic aberration and both make colored fringes.',
    items: [
      { name: 'Axial color', fig: 'axial', is: 'Each color focuses at a different distance.', term: 'axial-color' },
      { name: 'Lateral color', fig: 'lateral', is: 'Each color has a different magnification.', term: 'lateral-color' },
    ],
    rows: [
      ['Where in the picture', 'everywhere, also in the center', 'only away from the center'],
      ['Fringe', 'an even halo that changes color through focus', 'one color on each side of an object'],
      ['Stopping down', 'helps', 'does not help'],
      ['Fix in software', 'hard', 'easy: rescale each color'],
    ],
    tell: <>Look at the center of the picture. A color fringe there can only be axial.</>,
    see: [['correcting', 'glass']],
  },
  {
    id: 'distortion-perspective', topic: AB, title: 'Distortion or perspective?', why: 'Both make buildings and faces look wrong in wide-angle photos.',
    items: [
      { name: 'Distortion', fig: 'barrel', is: 'Magnification changes across the field, so straight lines bow.', term: 'distortion' },
      { name: 'Perspective', fig: 'perspective', is: 'Near parts are larger than far parts, so parallel lines converge.' },
    ],
    rows: [
      ['Caused by', 'the lens', 'where the camera stands'],
      ['Straight lines', 'become curved', 'stay straight'],
      ['Change the lens, same position', 'changes it', 'does not change it'],
    ],
    tell: <>Hold a ruler against a line that should be straight. If it bows, it is distortion. If it is straight but leans, it is perspective.</>,
    see: [['seidel'], ['apertures', 'telecentric']],
  },
  {
    id: 'resolution-contrast', topic: RES, title: 'Resolution or contrast?', why: 'Both are described as “sharpness”.',
    items: [
      { name: 'High resolution, low contrast', fig: 'highRes', is: 'Fine lines are separated, but only faintly.' },
      { name: 'Low resolution, high contrast', fig: 'highCon', is: 'Nothing fine is shown, but what is shown is crisp.' },
    ],
    rows: [
      ['On the MTF curve', 'where it reaches zero', 'how high it is on the way'],
      ['Usually limited by', 'NA and wavelength', 'aberrations, stray light, pixels'],
      ['People call the picture', 'detailed but flat', 'crisp but coarse'],
    ],
    tell: <>Ask “how fine?” for resolution and “how strong?” for contrast. The MTF answers both at once: contrast for every fineness.</>,
    see: [['imaging', 'mtf-vs-resolution']],
  },
  {
    id: 'psf-lsf-esf', topic: RES, title: 'PSF, LSF or ESF?', why: 'Three similar names for the blur of the same lens.',
    items: [
      { name: 'Point spread (PSF)', fig: 'psf', is: 'The image of a point.', term: 'psf' },
      { name: 'Line spread (LSF)', fig: 'lsf', is: 'The image of a very thin line.', term: 'line-spread-function' },
      { name: 'Edge spread (ESF)', fig: 'esf', is: 'The image of a sharp edge.', term: 'edge-spread-function' },
    ],
    rows: [
      ['Dimensions', '2D', '1D', '1D'],
      ['From one to the next', 'sum along one direction → LSF', 'running sum → ESF', 'slope → LSF'],
      ['Measured with', 'a pinhole or bead', 'a narrow slit', 'a slanted edge'],
      ['Gives the MTF', 'in every direction', 'in one direction', 'in one direction'],
    ],
    tell: <>The first word names the object: point, line or edge. The Fourier transform of the LSF gives the MTF.</>,
    see: [['measuring', 'slanted-edge']],
  },
  {
    id: 'lateral-axial', topic: RES, title: 'Lateral or axial resolution?', why: 'A single “resolution” is often quoted, but a focus is not a sphere.',
    items: [
      { name: 'Lateral (across)', fig: 'latRes', is: 'Detail side by side in the image plane.' },
      { name: 'Axial (along)', fig: 'axRes', is: 'Detail at different depths.' },
    ],
    rows: [
      ['Formula (widefield)', '0.61 λ/NA', '2 nλ/NA²'],
      ['Example: 520 nm, NA 1.2 in water', '0.26 µm', '0.96 µm'],
      ['Double the NA', '2 times finer', '4 times finer'],
    ],
    tell: <>The focus is always longer than it is wide, by 3 to 4 times even at high NA and much more at low NA.</>,
    see: [['microscopy', 'equations'], ['specs', 'dof']],
  },
  {
    id: 'blur-noise', topic: RES, title: 'Blur or noise?', why: 'Both hide fine detail, but the remedies are opposite.',
    items: [
      { name: 'Blur', fig: 'blur', is: 'Light from each point is spread out.' },
      { name: 'Noise', fig: 'noise', is: 'The count in each pixel is uncertain.', term: 'shot-noise' },
    ],
    rows: [
      ['Take a second picture', 'exactly the same', 'a different grain'],
      ['Average many pictures', 'no change', 'improves as √N'],
      ['Smoothing', 'makes it worse', 'makes it look better, but adds blur'],
      ['Remedy', 'better optics, higher NA, focus', 'more light'],
    ],
    tell: <>Take two pictures and subtract them. What is left is noise. The blur cancels, because it is the same in both.</>,
    see: [['sensors', 'sensor-noise']],
  },
  {
    id: 'sheet-lattice', topic: MEAS, title: 'Light sheet or lattice light sheet?', why: 'Both light a sample from the side with a thin plane of light.',
    items: [
      { name: 'Gaussian light sheet', fig: 'gaussSheet', is: 'One focused beam, flattened or swept into a sheet.', term: 'light-sheet' },
      { name: 'Lattice light sheet', fig: 'latticeSheet', is: 'A few tilted waves that interfere into a sheet.', term: 'lattice-light-sheet' },
    ],
    rows: [
      ['Light in the pupil', 'a line', 'a few spots on a thin ring'],
      ['Make it thinner', 'it gets much shorter', 'it can stay long, but side bands grow'],
      ['Light outside the plane', 'little at the waist', 'side bands: weak (square) or strong (hexagonal)'],
      ['Typical sample', 'embryos, cleared tissue', 'single living cells'],
    ],
    tell: <>Ask how the sheet is made. One beam focused in one direction is a Gaussian sheet. A pattern on a ring in the pupil is a lattice.</>,
    see: [['microscopy-methods', 'light-sheet'], ['microscopy-methods', 'lattice-light-sheet']],
  },
  {
    id: 'irradiance-radiance', topic: MEAS, title: 'Irradiance or radiance?', why: 'Both are casually called “brightness” or “intensity”.',
    items: [
      { name: 'Irradiance', fig: 'irradiance', is: 'Power landing on each unit of area.', term: 'irradiance' },
      { name: 'Radiance', fig: 'radiance', is: 'Power per area and per solid angle.', term: 'radiance' },
    ],
    rows: [
      ['Unit', 'W/m²', 'W/(m²·sr)'],
      ['Twice as far from a small lamp', 'a quarter', 'the same'],
      ['Can a lens increase it?', 'yes: a magnifier in the sun', 'no'],
      ['Photometric twin', 'lux', 'nit (cd/m²)'],
    ],
    tell: <>“How much light falls here?” is irradiance. “How bright does that look?” is radiance.</>,
    see: [['beams', 'radiometry']],
  },
  {
    id: 'fwhm-e2', topic: MEAS, title: 'FWHM or 1/e² width?', why: 'Both are quoted as “the” diameter of a laser beam.',
    items: [
      { name: 'FWHM', fig: 'fwhm', is: 'Full width where the intensity is half of its peak.', term: 'fwhm' },
      { name: '1/e² diameter', fig: 'e2', is: 'Full width where the intensity is 13.5% of its peak.', term: 'gaussian-beam' },
    ],
    rows: [
      ['In units of w', '1.18 w', '2 w'],
      ['Gaussian power inside', '50%', '86.5%'],
      ['Used for', 'microscope PSFs, spectra, pulses', 'laser data sheets, Gaussian-beam formulas'],
    ],
    tell: <>For a Gaussian, 1/e² diameter = 1.70 × FWHM. Also check whether a data sheet gives a radius or a diameter.</>,
    see: [['beams', 'beam-width']],
  },
  {
    id: 'bits-range', topic: MEAS, title: 'Bit depth or dynamic range?', why: 'A “16-bit camera” sounds as if it captured a range of 65,536 to 1.',
    items: [
      { name: 'Bit depth', fig: 'bits', is: 'How many steps the digitizer divides the signal into.' },
      { name: 'Dynamic range', fig: 'range', is: 'The largest signal divided by the smallest that stands out of the noise.' },
    ],
    rows: [
      ['Set by', 'the analog-to-digital converter', 'full well ÷ read noise'],
      ['More of it gives', 'finer steps', 'detail in shadows and highlights together'],
      ['Example', '16 bits = 65,536 steps', '30,000 e⁻ ÷ 1.5 e⁻ = 20,000 : 1, or 14.3 bits'],
    ],
    tell: <>Think of a staircase. Dynamic range is its height and bit depth is the number of steps. Steps finer than the noise add nothing.</>,
    see: [['sensors', 'dynamic-range']],
  },
  {
    id: 'precision-accuracy', topic: MEAS, title: 'Precision or accuracy?', why: 'In daily speech they mean the same thing.',
    items: [
      { name: 'Precise, not accurate', fig: 'accuracy', is: 'Repeated results agree with each other but not with the truth.' },
      { name: 'Accurate, not precise', fig: 'precision', is: 'Results scatter, but their average is right.' },
    ],
    rows: [
      ['Type of error', 'systematic', 'random'],
      ['Averaging', 'does not help', 'helps as √N'],
      ['Find it by', 'comparing with an independent method', 'repeating the measurement'],
      ['Example', 'Hubble’s mirror test: very repeatable, and wrong', 'a wavefront sensor with few photons'],
    ],
    tell: <>Repeating a measurement shows only its precision. To find an accuracy problem you need a second, different method.</>,
    see: [['measuring', 'interferometer'], ['space-telescopes', 'hubble']],
  },
];
export const lookalikeById = (id: string) => LOOKALIKES.find((l) => l.id === id);
/** The sets that a chapter explains, for the links at its end. */
export const lookalikesFor = (chapter: string) => LOOKALIKES.filter((l) => l.see.some(([c]) => c === chapter));
