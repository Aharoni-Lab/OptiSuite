/**
 * Fundamentals chapters: metadata and lazy loaders.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ModuleId } from '../../state/store';

export interface Chapter {
  id: string; num: number; title: string; summary: string;
  /** Which part of the course the chapter belongs to (shown as a heading in the chapter list). */
  part: string;
  component: LazyExoticComponent<ComponentType>;
  modules: ModuleId[];
}

export const CHAPTERS: Chapter[] = [
  { id: 'wavefronts', num: 1, part: 'Foundations', title: 'Light, rays and wavefronts', summary: 'Rays, wavefronts, optical path, OPD, and when diffraction matters.', component: lazy(() => import('./Ch1Wavefronts')), modules: ['workspace'] },
  { id: 'diffraction', num: 2, part: 'Foundations', title: 'Diffraction, Huygens’ principle and gratings', summary: 'Huygens wavelets, single and multiple slits, the grating equation and diffraction orders, blazed gratings, coherent versus incoherent light on a grating, and the DMD.', component: lazy(() => import('./Ch2Diffraction')), modules: ['workspace'] },
  { id: 'apertures', num: 3, part: 'Foundations', title: 'Apertures, pupils and magnification', summary: 'Stops, entrance and exit pupils, meridional and sagittal planes, NA and f-number, and lateral, longitudinal and angular magnification.', component: lazy(() => import('./Ch3Apertures')), modules: ['aperture'] },
  { id: 'orders', num: 4, part: 'Describing aberrations', title: 'What does aberration order mean?', summary: 'Taylor expansions, ray order vs wavefront degree vs Zernike order, and the five numbering systems.', component: lazy(() => import('./Ch4Orders')), modules: ['experiments'] },
  { id: 'seidel', num: 5, part: 'Describing aberrations', title: 'Seidel aberrations', summary: 'The primary wavefront polynomial, term by term, and why aberrations vanish on axis.', component: lazy(() => import('./Ch5Seidel')), modules: ['seidel'] },
  { id: 'ray-fans', num: 6, part: 'Describing aberrations', title: 'Reading ray-intercept curves', summary: 'What a ray fan plots, tangential and sagittal fans, the signature of every aberration, focus shifts, and reading real design plots.', component: lazy(() => import('./Ch6RayFans')), modules: ['seidel'] },
  { id: 'zernike', num: 7, part: 'Describing aberrations', title: 'Zernike polynomials from first principles', summary: 'From simple surfaces to radial × angular modes, orthogonality, fitting and conventions.', component: lazy(() => import('./Ch7Zernike')), modules: ['zernike', 'pupils'] },
  { id: 'seidel-zernike', num: 8, part: 'Describing aberrations', title: 'Seidel versus Zernike', summary: 'One wavefront, two descriptions; exact decompositions and pupil normalization.', component: lazy(() => import('./Ch8SeidelZernike')), modules: ['svz', 'scaling'] },
  { id: 'imaging', num: 9, part: 'Image quality', title: 'From wavefront to PSF, MTF and image', summary: 'The complete imaging chain, the Airy disk, MTF, Strehl ratio and detector sampling.', component: lazy(() => import('./Ch9Imaging')), modules: ['imaging', 'compare'] },
  { id: 'tradeoffs', num: 10, part: 'Image quality', title: 'Aperture, diffraction and aberration trade-offs', summary: 'Why stopping down can sharpen an image, and how to find the best aperture.', component: lazy(() => import('./Ch10Tradeoffs')), modules: ['tradeoff'] },
  { id: 'lenses', num: 11, part: 'Designing optical systems', title: 'Lens types: spherical, aspheric, cylindrical and more', summary: 'Why spherical lenses have spherical aberration, aspheres and the conic constant, cylindrical and toric lenses, and a gallery from Fresnel lenses and axicons to freeform optics and metalenses.', component: lazy(() => import('./Ch11Lenses')), modules: ['workspace'] },
  { id: 'correcting', num: 12, part: 'Designing optical systems', title: 'Correcting aberrations: the engineer’s toolbox', summary: 'Diagnose, then correct: bending, stop position, splitting, symmetry, glass choice, aspheres, field flatteners, optimization, tolerancing and active correction.', component: lazy(() => import('./Ch12Correcting')), modules: ['seidel'] },
  { id: 'specs', num: 13, part: 'Designing optical systems', title: 'Specifying an imaging system', summary: 'Field of view, working distance, magnification, depth of field and depth of focus, exposure, sensor formats, telephoto and macro lenses.', component: lazy(() => import('./Ch13Specs')), modules: ['aperture'] },
  { id: 'sensors', num: 14, part: 'Designing optical systems', title: 'Image sensors: pixels, sampling and noise', summary: 'Pixel size versus optical resolution, the sampling theorem and aliasing, noise and SNR, dynamic range and bit depth.', component: lazy(() => import('./Ch14Sensors')), modules: ['imaging'] },
  { id: 'microscopy', num: 15, part: 'Applications', title: 'Microscopy: from photons to pixels', summary: 'NA and light collection, objectives, types of microscopes, one- and two-photon excitation, FRET, super-resolution, detectors and miniscopes.', component: lazy(() => import('./Ch15Microscopy')), modules: ['aperture', 'imaging'] },
  { id: 'space-telescopes', num: 16, part: 'Applications', title: 'Space telescopes: aberrations at work', summary: 'Ground telescopes, lenses versus mirrors, the optics and controls of typical telescopes, and why stars twinkle; why go to space, the wavefront error budget, Hubble’s spherical aberration, telescope designs, diffraction spikes, phasing JWST’s 18 segments, Roman’s wide field and coronagraphs.', component: lazy(() => import('./Ch16SpaceTelescopes')), modules: ['aperture'] },
];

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
