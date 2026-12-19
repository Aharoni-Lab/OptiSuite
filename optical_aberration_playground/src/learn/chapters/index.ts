/**
 * Fundamentals chapters: metadata and lazy loaders.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ModuleId } from '../../state/store';

export interface Chapter {
  id: string; num: number; title: string; summary: string;
  component: LazyExoticComponent<ComponentType>;
  modules: ModuleId[];
}

export const CHAPTERS: Chapter[] = [
  { id: 'wavefronts', num: 1, title: 'Light, rays and wavefronts', summary: 'Rays, wavefronts, optical path, OPD, and when diffraction matters.', component: lazy(() => import('./Ch1Wavefronts')), modules: ['workspace'] },
  { id: 'apertures', num: 2, title: 'Apertures and pupils', summary: 'Stops, entrance and exit pupils, NA, f-number, and why pupil coordinates are normalized.', component: lazy(() => import('./Ch2Apertures')), modules: ['aperture'] },
  { id: 'orders', num: 3, title: 'What does aberration order mean?', summary: 'Taylor expansions, ray order vs wavefront degree vs Zernike order, and the five numbering systems.', component: lazy(() => import('./Ch3Orders')), modules: ['experiments'] },
  { id: 'seidel', num: 4, title: 'Seidel aberrations', summary: 'The primary wavefront polynomial, term by term, and why aberrations vanish on axis.', component: lazy(() => import('./Ch4Seidel')), modules: ['seidel'] },
  { id: 'zernike', num: 5, title: 'Zernike polynomials from first principles', summary: 'From simple surfaces to radial × angular modes, orthogonality, fitting and conventions.', component: lazy(() => import('./Ch5Zernike')), modules: ['zernike', 'pupils'] },
  { id: 'seidel-zernike', num: 6, title: 'Seidel versus Zernike', summary: 'One wavefront, two descriptions; exact decompositions and pupil normalization.', component: lazy(() => import('./Ch6SeidelZernike')), modules: ['svz', 'scaling'] },
  { id: 'imaging', num: 7, title: 'From wavefront to PSF, MTF and image', summary: 'The complete imaging chain, the Airy disk, MTF, Strehl ratio and detector sampling.', component: lazy(() => import('./Ch7Imaging')), modules: ['imaging', 'compare'] },
  { id: 'tradeoffs', num: 8, title: 'Aperture, diffraction and aberration trade-offs', summary: 'Why stopping down can sharpen an image, and how to find the best aperture.', component: lazy(() => import('./Ch8Tradeoffs')), modules: ['tradeoff'] },
  { id: 'microscopy', num: 9, title: 'Microscopy: from photons to pixels', summary: 'NA and light collection, objectives, types of microscopes, one- and two-photon excitation, FRET, super-resolution, detectors and miniscopes.', component: lazy(() => import('./Ch9Microscopy')), modules: ['aperture', 'imaging'] },
  { id: 'specs', num: 10, title: 'Specifying an imaging system', summary: 'Field of view, working distance, magnification, depth of field and depth of focus, exposure, sensor formats, telephoto and macro lenses.', component: lazy(() => import('./Ch10Specs')), modules: ['aperture'] },
  { id: 'sensors', num: 11, title: 'Image sensors: pixels, sampling and noise', summary: 'Pixel size versus optical resolution, the sampling theorem and aliasing, noise and SNR, dynamic range and bit depth.', component: lazy(() => import('./Ch11Sensors')), modules: ['imaging'] },
  { id: 'lenses', num: 12, title: 'Lens types: spherical, aspheric, cylindrical and more', summary: 'Why spherical lenses have spherical aberration, aspheres and the conic constant, cylindrical and toric lenses, and a gallery from Fresnel lenses and axicons to freeform optics and metalenses.', component: lazy(() => import('./Ch12Lenses')), modules: ['workspace'] },
  { id: 'diffraction', num: 13, title: 'Diffraction, Huygens’ principle and gratings', summary: 'Huygens wavelets, single and multiple slits, the grating equation and diffraction orders, blazed gratings, coherent versus incoherent light on a grating, and the DMD.', component: lazy(() => import('./Ch13Diffraction')), modules: ['workspace'] },
  { id: 'ray-fans', num: 14, title: 'Reading ray-intercept curves', summary: 'What a ray fan plots, tangential and sagittal fans, the signature of every aberration, focus shifts, and reading real design plots.', component: lazy(() => import('./Ch14RayFans')), modules: ['seidel'] },
  { id: 'correcting', num: 15, title: 'Correcting aberrations: the engineer’s toolbox', summary: 'Diagnose, then correct: bending, stop position, splitting, symmetry, glass choice, aspheres, field flatteners, optimization, tolerancing and active correction.', component: lazy(() => import('./Ch15Correcting')), modules: ['seidel'] },
];

export const chapterById = (id: string) => CHAPTERS.find((c) => c.id === id);

/** The Fundamentals chapter behind each workspace module ("Learn the physics"). */
export function chapterForModule(m: ModuleId): string {
  return CHAPTERS.find((c) => c.modules.includes(m))?.id ?? 'wavefronts';
}
