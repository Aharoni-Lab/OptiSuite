/**
 * The guided walkthrough of the workspace, as data. Each step names the element it highlights,
 * explains what is shown and why it matters, asks for an interaction (checked against the live
 * configuration), and says what to expect and why. Pure functions: unit-tested.
 */
import { defaultConfig, type OpticalConfig } from '../engine/config';
import { solveSystem } from '../engine/paraxial';
import type { ModuleId } from '../state/store';

export interface TourApi {
  get: () => { A: OpticalConfig; B: OpticalConfig };
  update: (fn: (c: OpticalConfig) => void, id?: 'A' | 'B') => void;
  replace: (cfg: OpticalConfig, id: 'A' | 'B') => void;
}

export interface TourStep {
  id: string; module: ModuleId; target: string | null;
  title: string; what: string; why: string;
  todo: string | null; expect: string; because: string;
  /** fixed card corner, for steps whose target fills the screen */
  cardAt?: 'bottom-left' | 'bottom-right';
  enter?: (api: TourApi) => void;
  check?: (A: OpticalConfig) => boolean;
  doIt?: (api: TourApi) => void;
}

const waves = (c: OpticalConfig, k: string) => (c.classical[k] ?? 0) / c.wavelength;

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'pupil', module: 'workspace', target: '[data-panel="pupil"]',
    title: 'A perfect lens with a circular pupil',
    what: 'The exit pupil: the image of the aperture stop seen from the image side (here the stop is at the lens). Configuration A has been reset to a perfect f/4 lens, on axis, with no aberrations.',
    why: 'Every aberration is a function defined on this disk. Its edge sets the numerical aperture and therefore the diffraction limit.',
    todo: null, expect: 'Nothing to change yet: press Next.', because: '',
    enter: (api) => { const A = defaultConfig('A'); api.replace(A, 'A'); },
  },
  {
    id: 'psf', module: 'workspace', target: '[data-panel="psf"]',
    title: 'The diffraction-limited PSF',
    what: 'The image of a single point through this perfect lens: the Airy pattern, a bright core with faint rings. The dashed circle is the first dark ring, 0.61λ/NA from the center.',
    why: 'Even a perfect lens cannot focus light to a point; this spot is the best possible. Aberrations are judged against it (Strehl ratio = 1 here).',
    todo: 'Switch the PSF panel to a logarithmic scale with its “log” checkbox.',
    expect: 'The faint rings around the core become visible.',
    because: 'The brightest ring peaks at only 1.75 % of the central intensity (all rings together hold about 16 % of the energy), so on a linear scale they look almost black. A log scale compresses the brightness range.',
    check: (A) => A.display.psfLog, doIt: (api) => api.update((c) => { c.display.psfLog = true; }),
  },
  {
    id: 'defocus', module: 'workspace', target: '[data-tour="coeff-W020"]',
    title: 'Introduce defocus',
    what: 'The defocus coefficient W₀₂₀ in the sidebar: a wavefront error that grows as ρ² across the pupil.',
    why: 'Defocus is the simplest aberration: the image plane is simply not where the light focuses.',
    todo: 'Drag the W₀₂₀ defocus slider to about 0.5 λ (anything beyond 0.3 λ).',
    expect: 'The wavefront map becomes a bowl; the PSF core dims to about 40% of its perfect peak (Strehl ≈ 0.4) and light moves into the rings. (Near 1 λ the center goes dark.)',
    because: 'A ρ² wavefront tilts rays in proportion to their distance from the center, so the zones of the pupil no longer meet at the same point; at 0.5 λ the waves from the center and the edge of the pupil arrive half a cycle apart and partly cancel at the focus.',
    check: (A) => Math.abs(waves(A, 'W020')) >= 0.3, doIt: (api) => api.update((c) => { c.classical.W020 = 0.5 * c.wavelength; }),
  },
  {
    id: 'wavefront', module: 'workspace', target: '[data-panel="wf2d"]',
    title: 'Read the wavefront map',
    what: 'The optical path difference W(x, y) from the ideal sphere: red is ahead, blue is behind, white is zero. The RMS value is shown below the map.',
    why: 'This map is the root cause of everything else in the workspace: the PSF, MTF and image are all computed from it.',
    todo: null, expect: 'Look at the ring-symmetric bowl of defocus, then press Next.', because: '',
  },
  {
    id: 'spherical', module: 'workspace', target: '[data-tour="coeff-W040"]',
    title: 'Replace defocus by spherical aberration',
    what: 'The primary spherical aberration coefficient W₀₄₀ (ρ⁴).',
    why: 'Spherical aberration is the classic aberration of a simple lens: edge rays focus closer than central rays.',
    todo: 'Set W₀₂₀ back to 0, and W₀₄₀ to about 1 λ (at least 0.6 λ).',
    expect: 'The wavefront becomes flat in the middle and steep at the edge; the PSF keeps a core but loses energy into a halo.',
    because: 'ρ⁴ is nearly flat near the center, so central rays focus well while the edge zone is strongly aberrated.',
    check: (A) => Math.abs(waves(A, 'W020')) < 0.05 && waves(A, 'W040') >= 0.6,
    doIt: (api) => api.update((c) => { c.classical.W020 = 0; c.classical.W040 = c.wavelength; }),
  },
  {
    id: 'zernike', module: 'workspace', target: '[data-panel="zernike"]',
    title: 'Its Zernike decomposition',
    what: 'The same wavefront written as Zernike coefficients. Pure ρ⁴ shows three bars: j = 12 (Z₄⁰, spherical), j = 4 (Z₂⁰, defocus) and j = 0 (Z₀⁰, piston).',
    why: 'ρ⁴ = ⅙Z₄⁰ + ½Z₂⁰ + ⅓Z₀⁰ exactly (unnormalized Zernikes): classical spherical aberration contains defocus and piston. The panel shows normalized coefficients (each equal to its RMS), so for W₀₄₀ = 1 λ the bars are 0.333 λ (piston), 0.289 λ (defocus) and only 0.075 λ (spherical). Hover the bars to see each mode.',
    todo: null, expect: 'Notice that the defocus bar (j = 4) is about four times the spherical bar (j = 12): most of “spherical aberration” is defocus. Press Next.', because: '',
  },
  {
    id: 'balance', module: 'workspace', target: '[data-tour="coeff-W020"]',
    title: 'Remove the defocus and piston components',
    what: 'Refocusing adds defocus. Choosing W₀₂₀ = −W₀₄₀ cancels the Z₂⁰ part of spherical aberration. Piston never affects the image.',
    why: 'This is the "best focus" for spherical aberration: what remains, ⅙Z₄⁰, is the part no refocusing can remove.',
    todo: 'Set W₀₂₀ to −1 λ (equal and opposite to W₀₄₀).',
    expect: 'The Z₂⁰ bar disappears, the RMS wavefront error falls by a factor of 4, and the Strehl ratio rises sharply.',
    because: 'Z₂⁰ = 2ρ² − 1, so −ρ² removes it (up to piston). The RMS of ρ⁴ − ρ² is one quarter of that of ρ⁴.',
    check: (A) => Math.abs(waves(A, 'W020') + waves(A, 'W040')) < 0.08,
    doIt: (api) => api.update((c) => { c.classical.W020 = -(c.classical.W040 ?? 0); }),
  },
  {
    id: 'aperture', module: 'workspace', target: '[data-tour="aperture"]',
    title: 'Change the aperture',
    what: 'The lens is now treated as a fixed physical lens: its aberrations belong to the f/4 aperture. A copy of this configuration has been saved as B for comparison.',
    why: 'Stopping down uses only the central part of the pupil, where the wavefront error is small.',
    todo: 'Increase the f-number to f/8 (smaller aperture).',
    expect: 'The aberrations shrink dramatically (spherical ∝ D⁴: 16× smaller), but the Airy disk doubles in size.',
    because: 'Halving the diameter halves ρ for every ray in physical units: ρ⁴ terms fall by 2⁴ = 16, ρ² terms by 4. Diffraction blur ∝ λ/NA doubles.',
    enter: (api) => {
      const { A } = api.get();
      api.replace({ ...structuredClone(A), name: 'B' }, 'B');
      api.update((c) => { const s = solveSystem(c.system); c.apertureMode = 'physical'; c.referenceEPD = s.epDiameter; c.system.apertureKind = 'fnum'; c.system.apertureValue = s.fNumber; }, 'A');
    },
    check: (A) => A.system.apertureKind === 'fnum' ? A.system.apertureValue >= 7 : solveSystem(A.system).fNumber >= 7,
    doIt: (api) => api.update((c) => { c.system.apertureKind = 'fnum'; c.system.apertureValue = 8; }),
  },
  {
    id: 'metrics', module: 'workspace', target: '[data-panel="metrics"]',
    title: 'Aberration versus diffraction',
    what: 'The performance numbers: Strehl ratio, RMS wavefront error, Airy radius and FWHM.',
    why: 'Stopping down traded aberration for diffraction: the Strehl ratio is now close to 1 (diffraction-limited) but the Airy radius is twice as large.',
    todo: null, expect: 'Compare the Strehl ratio and the Airy radius with what you saw before. Most of the remaining error is now the defocus you added to balance spherical aberration at f/4: when you stop down, the best focus moves back toward the paraxial focus. Press Next.', because: '',
  },
  {
    id: 'compare', module: 'compare', target: '[data-tour="compare"]', cardAt: 'bottom-left',
    title: 'Compare the two configurations',
    what: 'A: the stopped-down lens (f/8). B: the same lens at f/4 with balanced spherical aberration. Same scales, MTF overlaid, metrics side by side.',
    why: 'Neither is "better" in general: B transmits higher spatial frequencies (cutoff ∝ NA), A is closer to its own diffraction limit (higher Strehl ratio) but its core is twice as wide. Which wins depends on the detail you need to see.',
    todo: null, expect: 'Compare the MTF curves: B keeps contrast up to twice the frequency of A.', because: '',
  },
];
