/**
 * The serializable optical configuration shared by every module, plus defaults and export metadata.
 */
import { defaultPupil, type PupilSpec } from './pupil';
import { defaultSystem, type SystemSpec } from './paraxial';
import type { ZernikeConvention } from './zernike';

export type ApertureMode = 'normalized' | 'physical';
export type DiffractionModel = 'scalar-debye' | 'scalar-paraxial'; // 'vectorial' reserved for a future Richards–Wolf model

export interface OpticalConfig {
  name: string;
  wavelength: number;               // µm, reference / monochromatic
  polychromatic: boolean;
  wavelengths: { lambda: number; weight: number }[];
  system: SystemSpec;
  pupil: PupilSpec;
  field: { hx: number; hy: number }; // normalized field vector
  classical: Record<string, number>;  // W_klm in µm OPD at full field, full (reference) pupil
  zernike: Record<number, number>;    // OSA j → coefficient in µm, in `zernikeConvention`
  zernikeConvention: ZernikeConvention;
  focusShift: number;                 // µm, observation plane shift (Δz)
  apertureMode: ApertureMode;         // 'physical': aberrations belong to a reference EPD
  referenceEPD: number;               // mm, used in physical mode
  apodization: 'none' | 'aplanatic';
  model: DiffractionModel;
  sampling: { pupilN: number; pad: number; psfFovAiry: number; psfN: number };
  detector: { enabled: boolean; pixelPitch: number }; // µm in image plane
  display: { units: 'waves' | 'um'; psfLog: boolean; mtfFreq: number };
}

export const defaultConfig = (name = 'A'): OpticalConfig => ({
  name,
  wavelength: 0.55,
  polychromatic: false,
  wavelengths: [
    { lambda: 0.486, weight: 1 },
    { lambda: 0.588, weight: 1 },
    { lambda: 0.656, weight: 1 },
  ],
  system: defaultSystem(),
  pupil: defaultPupil(),
  field: { hx: 0, hy: 0 },
  classical: { W040: 0, W131: 0, W222: 0, W220: 0, W311: 0, W000: 0, W111: 0, W020: 0 },
  zernike: {},
  zernikeConvention: 'normalized',
  focusShift: 0,
  apertureMode: 'normalized',
  referenceEPD: 12.5,
  apodization: 'none',
  model: 'scalar-debye',
  sampling: { pupilN: 128, pad: 2, psfFovAiry: 4, psfN: 128 },
  detector: { enabled: false, pixelPitch: 1.0 },
  display: { units: 'waves', psfLog: false, mtfFreq: 0.5 },
});

export const ASSUMPTIONS = [
  'Scalar diffraction, Fraunhofer/Debye focusing; polarization and vectorial effects ignored.',
  'Wavefront W is OPD (µm) relative to the reference sphere centered on the Gaussian image point.',
  'Pupil function P = A·exp(i2πW/λ); incoherent PSF = |F{P}|², unit energy; OTF = F{PSF} normalized at zero frequency.',
  'Normalized pupil coordinates ρ∈[0,1], θ counter-clockwise from +x. Field vector (hx, hy) of length H ≤ 1.',
  'Classical terms W_klm H^k ρ^l cos^m φ with φ = θ − ψ (ψ = field azimuth). Coefficients at full field and full reference pupil.',
  'Zernike polynomials: OSA/ANSI ordering and angle convention; convention flag says normalized (RMS) or unnormalized (edge = 1).',
  'Ray aberration ε = −∇_ρW / NA′ (paraxial relation).',
  'Paraxial thin-lens first-order optics; diagrams are schematic, not ray-traced.',
  'Isoplanatic imaging within each PSF patch; incoherent sum over wavelengths with no chromatic aberration unless entered.',
];

export function exportEnvelope(cfg: OpticalConfig, extra: Record<string, unknown> = {}) {
  return {
    app: 'OptiSuite Optical Aberration Playground',
    version: '0.1.0',
    exported: new Date().toISOString(),
    units: { wavelength: 'µm', opd: 'µm', systemLengths: 'mm', imagePlane: 'µm', spatialFrequency: 'cycles/µm' },
    conventions: {
      zernike: `OSA/ANSI, ${cfg.zernikeConvention}`,
      angle: 'θ counter-clockwise from +x',
      classical: 'Hopkins W_klm, φ = θ − ψ',
      signOfRayAberration: 'ε = −∇W/NA′',
    },
    assumptions: ASSUMPTIONS,
    config: cfg,
    ...extra,
  };
}

/** Deep merge loaded JSON into defaults so older/partial files still load. */
export function mergeConfig(partial: any, base = defaultConfig()): OpticalConfig {
  const out: any = structuredClone(base);
  const rec = (o: any, p: any) => {
    for (const k of Object.keys(p ?? {})) {
      if (p[k] && typeof p[k] === 'object' && !Array.isArray(p[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) rec(o[k], p[k]);
      else o[k] = p[k];
    }
  };
  rec(out, partial?.config ?? partial);
  return out;
}
