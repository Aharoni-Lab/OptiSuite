/**
 * The section of its chapter that explains a glossary term, so that "Read the chapter" opens the right page.
 * A term without an entry opens its chapter at the start. tests/learn.test.ts checks that every section exists.
 */
import { SECTIONS } from './sections';

const BY_SECTION: Record<string, string> = {
  models: 'ray-optics wave-optics', rays: 'ray wavefront opd wavefront-error phase', opl: 'opl refractive-index', 'rms-opd': 'peak-to-valley',
  refraction: 'refraction snells-law total-internal-reflection critical-angle', dispersion: 'dispersion', 'lens-equation': 'thin-lens-equation focal-length', 'real-virtual': 'real-image virtual-image',
  magnification: 'magnification longitudinal-magnification', 'local-magnification': 'radial-tangential-magnification', 'angular-magnification': 'angular-magnification magnifying-power',
  'focal-distances': 'effective-focal-length focal-plane principal-plane back-focal-distance',
  limits: 'pupil aperture aperture-stop entrance-pupil exit-pupil field-stop lens-diameter clear-aperture marginal-ray chief-ray', planes: 'tangential-sagittal', 'two-rays': 'pupil-coordinates', 'na-fnum': 'na f-number working-f-number', telecentric: 'telecentric',
  huygens: 'huygens-principle diffraction', 'near-far': 'fresnel-number', 'grating-equation': 'diffraction-grating grating-equation diffraction-order', blazed: 'blazed-grating', dmd: 'dmd',
  'two-coherences': 'coherence temporal-coherence spatial-coherence coherence-length', michelson: 'interferometer', 'thin-films': 'thin-film ar-coating', states: 'circular-polarization unpolarized-light', polarizers: 'polarizer', waveplates: 'wave-plate birefringence', brewster: 'brewster-angle',
  radiometry: 'irradiance radiance', etendue: 'etendue', 'gaussian-beam': 'gaussian-beam beam-waist rayleigh-range m-squared', 'beam-width': 'fwhm',
  degree: 'paraxial polynomial-degree', 'three-counts': 'aberration-order', 'each-term': 'spherical-aberration coma astigmatism field-curvature distortion defocus', polynomial: 'seidel field-coordinate', orthogonality: 'orthogonality', conventions: 'normalization',
  chain: 'fourier-optics psf otf', resolution: 'airy', 'mtf-vs-resolution': 'mtf spatial-frequency contrast-modulation limiting-resolution mtf50',
  'star-test': 'star-test', 'knife-edge': 'knife-edge-test', 'shack-hartmann': 'shack-hartmann', 'slanted-edge': 'line-spread-function edge-spread-function', 'test-targets': 'test-target usaf-target siemens-star ronchi-ruling distortion-grid stage-micrometer richardson-slide', aspheric: 'asphere conic-constant', cylindrical: 'cylindrical-lens',
  bending: 'lens-bending', stop: 'stop-shift', glass: 'chromatic-aberration axial-color lateral-color', field: 'petzval-sum field-flattener', optimization: 'merit-function', tolerancing: 'tolerancing compensator',
  fov: 'field-of-view', dof: 'depth-of-field depth-of-focus', exposure: 'exposure', 'sensor-format': 'sensor-format crop-factor', telephoto: 'telephoto', macro: 'macro-lens',
  pixel: 'pixel-pitch full-well dark-current', 'sampling-theorem': 'aliasing', 'dynamic-range': 'dynamic-range', 'ccd-cmos': 'ccd cmos-sensor emccd', 'rolling-shutter': 'rolling-shutter global-shutter', 'event-camera': 'event-camera', 'sensor-gallery': 'time-of-flight microbolometer',
  objective: 'objective immersion', nyquist: 'nyquist', filters: 'stokes-shift dichroic', detectors: 'pmt scmos spad quantum-efficiency', epi: 'epi-fluorescence', kohler: 'kohler-illumination', homogenizer: 'beam-homogenizer', infinity: 'infinity-corrected tube-lens',
  'confocal-pinhole': 'confocal airy-unit', photons: 'two-photon', 'light-sheet': 'light-sheet', 'lattice-light-sheet': 'lattice-light-sheet bessel-beam', fret: 'fret bret', superres: 'super-resolution', miniscope: 'miniscope', grin: 'grin-lens', labelfree: 'phase-contrast dic', deconvolution: 'deconvolution', adaptive: 'adaptive-optics',
  coronagraph: 'coronagraph high-contrast', seeing: 'seeing speckle',
};
export const TERM_SECTION: Record<string, string> = Object.fromEntries(Object.entries(BY_SECTION).flatMap(([s, ts]) => ts.split(' ').map((t) => [t, s])));

/** The section for a term, if it lies in the chapter the glossary names. */
export const termSection = (term: string, chapter?: string) => {
  const s = TERM_SECTION[term];
  return s && chapter && SECTIONS[chapter]?.some(([x]) => x === s) ? s : undefined;
};
