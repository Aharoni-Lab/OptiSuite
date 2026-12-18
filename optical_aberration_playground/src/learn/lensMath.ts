/**
 * First-order (thin-lens) camera and microscope formulas used by the "Specifying an imaging system"
 * and "Image sensors" chapters. Lengths in mm unless stated; angles in degrees where named "Deg".
 */

export interface SensorFormat { id: string; name: string; w: number; h: number; pixelUm: number; use: string }

/** Common sensor formats (active area, mm) with a typical pixel pitch. */
export const SENSOR_FORMATS: SensorFormat[] = [
  { id: 'mf', name: 'Medium format 44×33', w: 43.8, h: 32.9, pixelUm: 3.76, use: 'studio and landscape cameras' },
  { id: 'ff', name: 'Full frame (35 mm)', w: 36, h: 24, pixelUm: 5.9, use: 'professional cameras; the reference for the crop factor' },
  { id: 'apsc', name: 'APS-C', w: 23.6, h: 15.6, pixelUm: 3.9, use: 'most interchangeable-lens cameras' },
  { id: 'm43', name: 'Micro Four Thirds', w: 17.3, h: 13, pixelUm: 3.3, use: 'compact system cameras' },
  { id: 'scmos', name: 'sCMOS 2048 × 6.5 µm', w: 13.3, h: 13.3, pixelUm: 6.5, use: 'scientific microscopy cameras' },
  { id: 'one', name: '1-inch type', w: 13.2, h: 8.8, pixelUm: 2.4, use: 'premium compacts, drones' },
  { id: 'phone', name: '1/1.3-inch (phone main)', w: 9.8, h: 7.4, pixelUm: 1.2, use: 'flagship smartphone main camera' },
  { id: 'twothirds', name: '2/3-inch type', w: 8.8, h: 6.6, pixelUm: 3.45, use: 'machine vision' },
  { id: 'half', name: '1/2.3-inch type', w: 6.17, h: 4.55, pixelUm: 1.55, use: 'small compacts, action cameras' },
];
export const FF_DIAG = Math.hypot(36, 24); // 43.27 mm
export const diag = (s: { w: number; h: number }) => Math.hypot(s.w, s.h);
export const cropFactor = (s: { w: number; h: number }) => FF_DIAG / diag(s);
/** Conventional circle of confusion: sensor diagonal / 1500 (0.029 mm on full frame). */
export const defaultCoC = (s: { w: number; h: number }) => diag(s) / 1500;

/** Full angle of view (deg) across a sensor dimension d, with the lens focused at image distance v (= f at infinity). */
export const angleOfView = (d: number, v: number) => (2 * Math.atan(d / (2 * v)) * 180) / Math.PI;

/** Thin lens with the object at distance s (> f) in front: magnification |m|, image distance v. */
export function thinLens(f: number, s: number) {
  const m = f / (s - f);
  return { m, v: f * (1 + m) };
}
/** Object distance for a magnification |m|: s = f(1 + 1/m). */
export const objectDistanceFor = (f: number, m: number) => f * (1 + 1 / m);

/** Hyperfocal distance (mm) for focal length f, f-number N, circle of confusion c. */
export const hyperfocal = (f: number, N: number, c: number) => (f * f) / (N * c) + f;

/** Near and far limits of the depth of field (mm) when focused at s. far = Infinity beyond the hyperfocal distance. */
export function depthOfField(f: number, N: number, c: number, s: number) {
  const H = hyperfocal(f, N, c);
  const near = (s * (H - f)) / (H + s - 2 * f);
  const far = s >= H ? Infinity : (s * (H - f)) / (H - s);
  return { H, near, far, total: far - near };
}

/** Diameter (mm, on the sensor) of the blur circle of a point at distance x when focused at s. */
export const blurDiameter = (f: number, N: number, s: number, x: number) => (f * f * Math.abs(x - s)) / (N * x * (s - f));

/** Image-side depth of focus (total, mm): the sensor can move ±N_w·c. */
export const depthOfFocus = (N: number, c: number, m = 0) => 2 * N * (1 + m) * c;

/** Microscope depth of field (µm): wave term λn/NA² plus a detector term n·e/(M·NA) (Inoué; Shillaber). */
export const microDof = (lambdaUm: number, n: number, na: number, M: number, pixelUm: number) => (lambdaUm * n) / (na * na) + (n * pixelUm) / (M * na);

/** Exposure value of a setting: EV = log2(N²/t). Each +1 EV halves the light. */
export const exposureValue = (N: number, t: number) => Math.log2((N * N) / t);

/** Brightness of the image relative to a correct exposure, for a scene of EV100 = sceneEv at the given ISO. */
export const relativeExposure = (N: number, t: number, iso: number, sceneEv: number) => 2 ** (sceneEv + Math.log2(iso / 100) - exposureValue(N, t));

/** Effective (working) f-number at magnification m (pupil magnification 1). */
export const workingFNumber = (N: number, m: number) => N * (1 + m);

/** Airy disk diameter (first dark ring) on the sensor, in µm, for λ in µm. */
export const airyDiameter = (lambdaUm: number, Nw: number) => 2.44 * lambdaUm * Nw;

/** Nyquist pixel at the image for a lens of image-side working f-number Nw: λNw/2 (cut-off 1/(λNw)). */
export const nyquistPixelImage = (lambdaUm: number, Nw: number) => (lambdaUm * Nw) / 2;
