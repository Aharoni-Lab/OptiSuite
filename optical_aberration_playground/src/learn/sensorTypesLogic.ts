/**
 * Pure math behind the "other image sensors" lessons of the sensors chapter: CCD charge transfer versus CMOS
 * row readout, rolling-shutter row timing, the event-camera (DVS) pixel model, data rates, EMCCD SNR
 * and time-of-flight depth. No DOM here, so everything is unit tested.
 */

/* ------------------------------------------------------------------ CCD and CMOS readout */

/** Clock steps a CCD needs to read an R×C array: per row, one vertical (parallel) shift plus C serial shifts. */
export const ccdSteps = (R: number, C: number) => R * (C + 1);

/**
 * Where the charge packet that started at row r, column c (row 0 at the top) is after `s` whole clock
 * steps plus a fraction `f` of the next one. Rows 0…R−1 are the image area, y = R is the serial
 * (horizontal) register, and x = C is the output amplifier at its right end. `read` is true once the
 * packet has reached the output amplifier and been converted.
 */
export function ccdPacketPos(r: number, c: number, R: number, C: number, s: number, f = 0): { x: number; y: number; read: boolean } {
  const per = C + 1;
  if (s >= ccdSteps(R, C)) return { x: C, y: R, read: true };
  const cycle = Math.floor(s / per), sub = s % per;
  const myCycle = R - 1 - r; // the bottom row is transferred into the serial register first
  if (cycle > myCycle) return { x: C, y: R, read: true };
  if (cycle < myCycle) return { x: c, y: r + cycle + (sub === 0 ? f : 1), read: false };
  if (sub === 0) return { x: c, y: r + cycle + f, read: false };
  const x = c + (sub - 1) + f;
  return x >= C ? { x: C, y: R, read: true } : { x, y: R, read: false };
}

/** Number of pixels a CCD has converted after s steps (each serial shift delivers one packet to the amplifier). */
export function ccdPixelsRead(R: number, C: number, s: number) {
  if (s >= ccdSteps(R, C)) return R * C;
  const per = C + 1, cycle = Math.floor(s / per), sub = s % per;
  return cycle * C + Math.max(0, sub - 1);
}

/** Pixels a CMOS sensor with one ADC per column has converted after s row times. */
export const cmosPixelsRead = (R: number, C: number, s: number) => Math.min(R, Math.max(0, Math.floor(s))) * C;

/** Frame readout time: CCD through one output at `pixelRate` (pixels/s); CMOS with column ADCs at `rowTime` (s) per row. */
export const ccdReadoutTime = (R: number, C: number, pixelRate: number) => (R * C) / pixelRate;
export const cmosReadoutTime = (R: number, rowTime: number) => R * rowTime;

/* ------------------------------------------------------------------ rolling shutter */

/**
 * Center of the exposure of row `row` (0 = top) of an `rows`-row rolling-shutter sensor whose readout
 * sweeps the frame in `readout` seconds; with a global shutter (readout = 0) all rows share t0.
 */
export const rowTime = (row: number, rows: number, readout: number, t0 = 0) => t0 + ((row + 0.5) / rows) * readout;

/** Is the point (x, y), in units of the propeller radius about its hub, covered by a blade at angle `angle`? */
export function propellerCovered(x: number, y: number, angle: number, blades: number, halfWidth = 0.13, hub = 0.12) {
  const r = Math.hypot(x, y);
  if (r <= hub) return true;
  if (r > 1) return false;
  const a = Math.atan2(y, x) - angle, sector = (2 * Math.PI) / blades;
  const d = ((a % sector) + sector) % sector; // angle from the nearest blade on one side
  const off = Math.min(d, sector - d);
  // blades widen slightly toward the tip, like a paddle
  return r * Math.sin(Math.min(off, Math.PI / 2)) <= halfWidth * (0.6 + 0.5 * r) && off < Math.PI / 2;
}

/** Rotation of the propeller (degrees) while a rolling shutter reads the frame. */
export const rollingSkewDeg = (revPerSec: number, readout: number) => 360 * revPerSec * readout;

/** Horizontal shear (in frame widths) of a vertical edge moving at `speed` frame widths per second. */
export const rollingShear = (speed: number, readout: number) => speed * readout;

/* ------------------------------------------------------------------ event cameras */

export interface DvsEvent { t: number; p: 1 | -1 }

/**
 * Ideal DVS pixel on a sampled intensity series: an event fires whenever the log intensity has
 * changed by at least C since the last event; the reference then moves by exactly ±C. Event times
 * are interpolated linearly in log intensity between samples (sub-sample timing, as a real
 * asynchronous pixel would produce).
 */
export function eventsFromSeries(t: ArrayLike<number>, I: ArrayLike<number>, C: number, eps = 1e-6): DvsEvent[] {
  const out: DvsEvent[] = [];
  if (t.length === 0 || C <= 0) return out;
  let ref = Math.log(I[0] + eps), prevL = ref;
  for (let k = 1; k < t.length; k++) {
    const L = Math.log(I[k] + eps), dL = L - prevL;
    const at = (level: number) => (dL === 0 ? t[k] : t[k - 1] + ((level - prevL) / dL) * (t[k] - t[k - 1]));
    while (L - ref >= C - 1e-12) { ref += C; out.push({ t: at(ref), p: 1 }); }
    while (ref - L >= C - 1e-12) { ref -= C; out.push({ t: at(ref), p: -1 }); }
    prevL = L;
  }
  return out;
}

/**
 * Advance a whole array of DVS pixels by one sample of log intensity `L`. `ref` holds each pixel's
 * reference log intensity (updated in place); `thr` optionally gives per-pixel thresholds (mismatch).
 * Calls `emit(i, polarity, frac)` for every event, with frac ∈ (0, 1] the interpolated fraction of the
 * step at which it fired (needs the previous sample `prev`). Returns the number of events.
 */
export function stepEventPixels(ref: Float32Array, prev: Float32Array, L: Float32Array, C: number | Float32Array, emit?: (i: number, p: 1 | -1, frac: number) => void) {
  let n = 0;
  for (let i = 0; i < L.length; i++) n += dvsPixel(ref, prev, i, L[i], typeof C === 'number' ? C : C[i], emit);
  return n;
}

/** One DVS pixel i receives the new log intensity l: emits ±1 events while |l − ref| ≥ c, then stores l as the previous sample. */
export function dvsPixel(ref: Float32Array, prev: Float32Array, i: number, l: number, c: number, emit?: (i: number, p: 1 | -1, frac: number) => void) {
  const p0 = prev[i], d = l - p0;
  prev[i] = l;
  if (!(c > 0)) return 0;
  let r = ref[i], n = 0;
  while (l - r >= c) { r += c; n++; emit?.(i, 1, d === 0 ? 1 : (r - p0) / d); }
  while (r - l >= c) { r -= c; n++; emit?.(i, -1, d === 0 ? 1 : (r - p0) / d); }
  ref[i] = r;
  return n;
}

/** Brightness constancy, ∂L/∂t = −∇L·v: the expected event rate of one pixel, |∇L·v| / C (events/s). */
export const eventRate = (gx: number, gy: number, vx: number, vy: number, C: number) => Math.abs(gx * vx + gy * vy) / C;

/** Frame camera data rate (bits/s). */
export const frameBitsPerSec = (w: number, h: number, fps: number, bits = 8) => w * h * fps * bits;
/** Event camera data rate (bits/s) for a given event rate and event word size. */
export const eventBitsPerSec = (eventsPerSec: number, bitsPerEvent = 32) => eventsPerSec * bitsPerEvent;

/** Smooth step from 0 to 1 over [e0, e1]. */
export const smoothstep = (e0: number, e1: number, x: number) => { const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };

/* ------------------------------------------------------------------ noise, EMCCD and depth */

/**
 * SNR of one pixel. `gain` > 1 models an EMCCD: read noise is divided by the gain but the stochastic
 * multiplication adds an excess-noise factor F² = 2 to shot and dark noise.
 */
export function snrWithGain(photons: number, qe: number, readE: number, gain = 1, darkE = 0) {
  const s = qe * photons, F2 = gain > 1 ? 2 : 1;
  return s / Math.sqrt(F2 * (s + darkE) + (readE / gain) ** 2);
}

const C0 = 299_792_458;
/** Continuous-wave time-of-flight: depth from the measured phase φ at modulation frequency f (m). */
export const tofDepth = (phase: number, fMod: number) => (C0 * phase) / (4 * Math.PI * fMod);
/** Largest depth before the phase wraps (m). */
export const tofAmbiguity = (fMod: number) => C0 / (2 * fMod);
/** Direct time-of-flight: depth from the round-trip time (m). */
export const tofDirect = (roundTrip: number) => (C0 * roundTrip) / 2;

/** Malus's law for a micro-polarizer at angle θ (rad): transmitted fraction of linearly polarized light at angle α, plus half the unpolarized part. */
export const malus = (alpha: number, theta: number, dop = 1) => 0.5 * (1 - dop) + dop * Math.cos(alpha - theta) ** 2;

/** Stokes parameters, degree and angle of linear polarization from the four micro-polarizer pixels (0°, 45°, 90°, 135°). */
export function stokesFromQuad(i0: number, i45: number, i90: number, i135: number) {
  const S0 = 0.5 * (i0 + i45 + i90 + i135), S1 = i0 - i90, S2 = i45 - i135;
  return { S0, S1, S2, dolp: S0 > 0 ? Math.hypot(S1, S2) / S0 : 0, aolp: 0.5 * Math.atan2(S2, S1) };
}
