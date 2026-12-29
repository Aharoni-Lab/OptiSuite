/**
 * The chapters: metadata and lazy loaders. The order of this list is the order of the course; chapter
 * numbers are derived from it, so nothing else needs to change when a chapter moves.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ModuleId } from '../../state/store';

export interface Chapter {
  id: string; num: number; title: string; summary: string;
  /** Which part of the course the chapter belongs to (shown as a heading in the chapter list). */
  part: string;
  /** What the reader can do afterward: completes the sentence "you will be able to …". */
  goals: string[];
  /** Chapters whose ideas this one uses. All of them come earlier. */
  needs: string[];
  component: LazyExoticComponent<ComponentType>;
  modules: ModuleId[];
}

const LIST: Omit<Chapter, 'num'>[] = [
  {
    id: 'wavefronts', part: 'Foundations', title: 'Light, rays and wavefronts',
    summary: 'Rays, wavefronts, optical path, OPD, and when diffraction matters.',
    goals: ['say what a ray, a wavefront and an optical path are, and how they are related', 'read a wavefront-error map and its two summaries, peak-to-valley and RMS', 'decide when diffraction matters'],
    needs: [], modules: ['workspace'], component: lazy(() => import('./Wavefronts')),
  },
  {
    id: 'images', part: 'Foundations', title: 'Lenses and images',
    summary: 'Refraction and dispersion, the lens equation, real and virtual images, every kind of magnification, and the distances that get called focal length.',
    goals: ['predict which way light bends at a surface, and when it cannot get out', 'find an image with three rays, and say whether it is real or virtual', 'tell focal length, back focal distance and working distance apart'],
    needs: ['wavefronts'], modules: ['workspace'], component: lazy(() => import('./Images')),
  },
  {
    id: 'apertures', part: 'Foundations', title: 'Apertures, pupils and f-number',
    summary: 'Stops, entrance and exit pupils, marginal and chief rays, meridional and sagittal planes, NA and f-number, and telecentricity.',
    goals: ['find the aperture stop and both pupils of a system', 'explain what marginal and chief rays decide', 'convert between NA and f-number, and choose the right one'],
    needs: ['images'], modules: ['aperture'], component: lazy(() => import('./Apertures')),
  },
  {
    id: 'diffraction', part: 'Light as a wave', title: 'Diffraction, Huygens’ principle and gratings',
    summary: 'Huygens wavelets, single and multiple slits, the grating equation and diffraction orders, blazed gratings, coherent versus incoherent light on a grating, and the DMD.',
    goals: ['use Huygens’ principle to explain why light spreads', 'predict the angles of grating orders and which one gets the light', 'explain what a DMD does to a laser beam'],
    needs: ['wavefronts'], modules: ['workspace'], component: lazy(() => import('./Diffraction')),
  },
  {
    id: 'interference', part: 'Light as a wave', title: 'Interference and coherence',
    summary: 'Adding waves, the Michelson interferometer, temporal and spatial coherence, thin films, and coherent versus incoherent imaging.',
    goals: ['add two waves correctly: fields first, then intensity', 'tell temporal from spatial coherence by looking at the fringes', 'explain lens coatings and why laser images look different'],
    needs: ['diffraction'], modules: ['workspace'], component: lazy(() => import('./Interference')),
  },
  {
    id: 'polarization', part: 'Light as a wave', title: 'Polarization',
    summary: 'States of polarization, polarizers and wave plates, birefringence, Brewster’s angle, and when polarization matters for imaging.',
    goals: ['recognize linear, circular and unpolarized light', 'choose between a polarizer, a half-wave and a quarter-wave plate', 'tell Brewster’s angle from the critical angle'],
    needs: ['interference', 'images'], modules: ['workspace'], component: lazy(() => import('./Polarization')),
  },
  {
    id: 'beams', part: 'Light as a wave', title: 'Light sources and laser beams',
    summary: 'Lamps, LEDs and lasers, radiometric units, étendue, Gaussian beams, beam widths, and focusing a laser.',
    goals: ['use flux, irradiance and radiance correctly', 'know why some sources cannot be focused into a fiber', 'predict the size, length and spread of a focused laser beam'],
    needs: ['interference', 'apertures'], modules: ['workspace'], component: lazy(() => import('./Beams')),
  },
  {
    id: 'orders', part: 'Describing aberrations', title: 'What does aberration order mean?',
    summary: 'Taylor expansions, ray order vs wavefront degree vs Zernike order, and the five numbering systems.',
    goals: ['explain why a third-order aberration is a fourth-degree wavefront term', 'translate between the Seidel, OSA, Noll and Fringe numbering'],
    needs: ['wavefronts', 'apertures'], modules: ['experiments'], component: lazy(() => import('./Orders')),
  },
  {
    id: 'seidel', part: 'Describing aberrations', title: 'Seidel aberrations',
    summary: 'The primary wavefront polynomial, term by term, and why aberrations vanish on axis.',
    goals: ['name the five primary aberrations and what each does to an image', 'say how each one grows with aperture and with field'],
    needs: ['orders'], modules: ['seidel'], component: lazy(() => import('./Seidel')),
  },
  {
    id: 'ray-fans', part: 'Describing aberrations', title: 'Reading ray-intercept curves',
    summary: 'What a ray fan plots, tangential and sagittal fans, the signature of every aberration, focus shifts, and reading real design plots.',
    goals: ['read a ray fan and name the aberration behind it', 'tell a focus error from an aberration in the plot'],
    needs: ['seidel'], modules: ['seidel'], component: lazy(() => import('./RayFans')),
  },
  {
    id: 'zernike', part: 'Describing aberrations', title: 'Zernike polynomials from first principles',
    summary: 'From simple surfaces to radial × angular modes, orthogonality, fitting and conventions.',
    goals: ['build any Zernike mode from a radial and an angular part', 'explain what orthogonal means and why it is useful'],
    needs: ['orders'], modules: ['zernike', 'pupils'], component: lazy(() => import('./Zernike')),
  },
  {
    id: 'seidel-zernike', part: 'Describing aberrations', title: 'Seidel versus Zernike',
    summary: 'One wavefront, two descriptions; exact decompositions and pupil normalization.',
    goals: ['convert the five Seidel terms to Zernike terms', 'explain why coefficients change when the pupil size changes'],
    needs: ['seidel', 'zernike'], modules: ['svz', 'scaling'], component: lazy(() => import('./SeidelZernike')),
  },
  {
    id: 'imaging', part: 'Image quality', title: 'From wavefront to PSF, MTF and image',
    summary: 'The complete imaging chain, the Airy disk, MTF, Strehl ratio and detector sampling.',
    goals: ['follow the chain from wavefront to PSF, MTF and image', 'tell resolution, contrast and MTF apart', 'use the Strehl ratio, and know its limits'],
    needs: ['diffraction', 'zernike'], modules: ['imaging', 'compare'], component: lazy(() => import('./Imaging')),
  },
  {
    id: 'tradeoffs', part: 'Image quality', title: 'Aperture, diffraction and aberration trade-offs',
    summary: 'Why stopping down can sharpen an image, and how to find the best aperture.',
    goals: ['find the sharpest aperture of a lens', 'predict which aberration shrinks fastest when you stop down'],
    needs: ['imaging'], modules: ['tradeoff'], component: lazy(() => import('./Tradeoffs')),
  },
  {
    id: 'measuring', part: 'Image quality', title: 'Measuring aberrations and image quality',
    summary: 'The star test, knife edge, interferometer, Shack–Hartmann sensor, phase retrieval and slanted edge, and test targets (USAF 1951, sector star, Ronchi ruling, distortion grid, Richardson slide and others): what each measures and when to use it.',
    goals: ['name an aberration from a star test', 'explain what a Shack–Hartmann sensor and an interferometer each measure', 'get an MTF from a photograph of an edge', 'choose the right test slide for a question about a microscope'],
    needs: ['imaging', 'interference'], modules: ['zernike'], component: lazy(() => import('./Measuring')),
  },
  {
    id: 'lenses', part: 'Designing optical systems', title: 'Lens types: spherical, aspheric, cylindrical and more',
    summary: 'Why spherical lenses have spherical aberration, aspheres and the conic constant, cylindrical and toric lenses, and a gallery from Fresnel lenses and axicons to freeform optics and metalenses.',
    goals: ['explain why a sphere is the wrong shape for a perfect focus', 'choose between spherical, aspheric, cylindrical and other lenses'],
    needs: ['images', 'seidel'], modules: ['workspace'], component: lazy(() => import('./Lenses')),
  },
  {
    id: 'correcting', part: 'Designing optical systems', title: 'Correcting aberrations: the engineer’s toolbox',
    summary: 'Diagnose, then correct: bending, stop position, splitting, symmetry, glass choice, aspheres, field flatteners, optimization, tolerancing and active correction.',
    goals: ['diagnose the main aberration of a design', 'choose the right lever to correct it', 'explain tolerances and compensators'],
    needs: ['seidel', 'lenses'], modules: ['seidel'], component: lazy(() => import('./Correcting')),
  },
  {
    id: 'specs', part: 'Designing optical systems', title: 'Specifying an imaging system',
    summary: 'Field of view, working distance, magnification, depth of field and depth of focus, exposure, sensor formats, telephoto and macro lenses.',
    goals: ['work out field of view, working distance and depth of field', 'balance aperture, exposure time and gain', 'compare sensor formats fairly'],
    needs: ['apertures', 'images'], modules: ['aperture'], component: lazy(() => import('./Specs')),
  },
  {
    id: 'sensors', part: 'Designing optical systems', title: 'Image sensors: pixels, sampling and noise',
    summary: 'Pixel size versus optical resolution, the sampling theorem and aliasing, noise and SNR, dynamic range and bit depth.',
    goals: ['choose a pixel size that matches the optics', 'recognize aliasing', 'say which noise source limits an image'],
    needs: ['imaging'], modules: ['imaging'], component: lazy(() => import('./Sensors')),
  },
  {
    id: 'microscopy', part: 'Applications', title: 'The microscope: light, objectives and pixels',
    summary: 'The light path and filters, NA and light collection, reading an objective, infinity optics, Köhler illumination, detectors and pixel size.',
    goals: ['follow the light through an epi-fluorescence microscope', 'read every number on an objective', 'match the camera to the optics'],
    needs: ['apertures', 'imaging', 'sensors'], modules: ['aperture', 'imaging'], component: lazy(() => import('./Microscope')),
  },
  {
    id: 'microscopy-methods', part: 'Applications', title: 'Microscopy methods: from confocal to super-resolution',
    summary: 'One- and two-photon excitation, confocal, light-sheet, lattice light-sheet and label-free imaging, FRET, super-resolution, deconvolution, adaptive optics and the miniscope.',
    goals: ['choose a method for a thick, transparent or very small sample', 'explain how each method rejects out-of-focus light', 'say what super-resolution and deconvolution can and cannot do'],
    needs: ['microscopy', 'beams'], modules: ['imaging'], component: lazy(() => import('./MicroscopyMethods')),
  },
  {
    id: 'space-telescopes', part: 'Applications', title: 'Telescopes: from the ground to space',
    summary: 'How a telescope forms an image (light collection, lenses versus mirrors, inside a typical telescope, mirror designs), what limits it (diffraction, the atmosphere, the error budget), and aberrations at work in Hubble, JWST, Roman and coronagraphs.',
    goals: ['choose a telescope by its aperture and design', 'explain spikes, twinkling and the error budget', 'see every aberration of this course at work in real telescopes'],
    needs: ['imaging', 'correcting', 'diffraction'], modules: ['aperture'], component: lazy(() => import('./Telescopes')),
  },
];
export const CHAPTERS: Chapter[] = LIST.map((c, i) => ({ ...c, num: i + 1 }));

/** One line per part: the question it answers. */
export const PART_QUESTIONS: Record<string, string> = {
  Foundations: 'What does light do in a lens, and what decides the brightness and sharpness of an image?',
  'Light as a wave': 'Why does light spread, make fringes, and behave differently from a laser than from a lamp?',
  'Describing aberrations': 'How do we name and count the ways a lens departs from perfect?',
  'Image quality': 'What does an aberration do to a picture, and how is it measured?',
  'Designing optical systems': 'How do you choose or build a system that is good enough?',
  Applications: 'How does it all come together in microscopes and telescopes?',
};

export const chapterById = (id: string) => CHAPTERS.find((c) => c.id === id);

/** The parts of the course, in order, each with its chapters. */
export const PARTS: { name: string; chapters: Chapter[] }[] = [...new Set(CHAPTERS.map((c) => c.part))].map((name) => ({ name, chapters: CHAPTERS.filter((c) => c.part === name) }));

/** The current number of a chapter, so text never hard-codes chapter numbers. */
export const chNum = (id: string): number => {
  const c = chapterById(id);
  if (!c) throw new Error(`Unknown chapter ${id}`);
  return c.num;
};

/** The Fundamentals chapter behind each workspace module ("Learn the physics"). */
export function chapterForModule(m: ModuleId): string {
  return CHAPTERS.find((c) => c.modules.includes(m))?.id ?? 'wavefronts';
}
