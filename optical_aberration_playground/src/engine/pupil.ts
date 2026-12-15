/**
 * Pupil geometries and amplitude transmission A(x, y) on normalized pupil coordinates.
 * The unit circle (ρ = 1) is the reference pupil that defines NA and the Zernike normalization.
 */

export type PupilShape = 'circular' | 'annular' | 'rectangular' | 'elliptical' | 'vignetted' | 'segmented' | 'custom';

export interface PupilSpec {
  shape: PupilShape;
  obscuration: number;      // annular: inner radius ratio ε
  rectX: number; rectY: number;   // rectangular / elliptical half-widths (normalized)
  vigRadius: number;        // vignetted: radius of the clipping circle
  vigOffset: number;        // vignetted: centre offset of the clipping circle
  vigAngleDeg: number;      // direction of the offset (deg); 'auto' uses the field direction in the app
  segRings: number;         // segmented: hexagonal rings around the centre (1 or 2)
  segGap: number;           // gap width (normalized)
  segCentralMissing: boolean;
  segPistonRms: number;     // random segment piston (µm RMS), deterministic seed
  illumination: 'uniform' | 'gaussian';
  gaussianW: number;        // amplitude exp(-(ρ/w)²)
  customMask?: { size: number; data: string }; // base64 of Uint8 transmission, row-major
}

export const defaultPupil = (): PupilSpec => ({
  shape: 'circular', obscuration: 0.35, rectX: 0.7, rectY: 0.7, vigRadius: 1.0, vigOffset: 0.4,
  vigAngleDeg: 90, segRings: 1, segGap: 0.02, segCentralMissing: true, segPistonRms: 0,
  illumination: 'uniform', gaussianW: 0.8,
});

function decodeMask(m: { size: number; data: string }): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(m.data);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array((globalThis as any).Buffer.from(m.data, "base64"));
}

export function encodeMask(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return typeof btoa === 'function' ? btoa(s) : (globalThis as any).Buffer.from(bytes).toString("base64");
}

/** Centres of hexagonal segments (flat-to-flat pitch p) for `rings` rings, scaled so the outer corners touch ρ = 1. */
function hexCentres(rings: number) {
  const pts: [number, number][] = [];
  for (let q = -rings; q <= rings; q++) {
    for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
      // axial → cartesian, pointy-top layout with flat-to-flat pitch 1
      const x = q + r / 2;
      const y = (r * Math.sqrt(3)) / 2;
      pts.push([x, y]);
    }
  }
  return pts;
}

function inHex(dx: number, dy: number, apothem: number) {
  // hexagon with flats at ±apothem along y rotated: pointy-top hex in our layout has flats left/right
  const ax = Math.abs(dx), ay = Math.abs(dy);
  return ax <= apothem && ax * 0.5 + ay * (Math.sqrt(3) / 2) <= apothem;
}

function hash(i: number) {
  let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export interface PupilSampler {
  amplitude(x: number, y: number): number;
  /** Extra OPD (µm) belonging to the pupil itself (segment pistons). */
  opd(x: number, y: number): number;
}

export function makePupil(spec: PupilSpec, fieldAngle = 0): PupilSampler {
  const mask = spec.shape === 'custom' && spec.customMask ? decodeMask(spec.customMask) : null;
  const centres = spec.shape === 'segmented' ? hexCentres(spec.segRings) : [];
  // scale so the segment pattern fits inside the unit circle
  // flat-to-flat pitch chosen so the outermost segment corners just touch ρ = 1
  let maxDist = 0;
  for (const [cx, cy] of centres) maxDist = Math.max(maxDist, Math.hypot(cx, cy));
  const pitch = 1 / (maxDist + 1 / Math.sqrt(3));
  const apothem = pitch / 2 - spec.segGap / 2;
  const pist = centres.map((_, i) => {
    // Box–Muller with deterministic hash
    const u1 = Math.max(1e-12, hash(2 * i + 1)), u2 = hash(2 * i + 2);
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  });
  const segIndex = (x: number, y: number): number => {
    for (let i = 0; i < centres.length; i++) {
      const [cx, cy] = centres[i];
      if (spec.segCentralMissing && cx === 0 && cy === 0) continue;
      if (inHex(x - cx * pitch, y - cy * pitch, apothem)) return i;
    }
    return -1;
  };
  const vigAng = ((spec.vigAngleDeg === undefined ? 90 : spec.vigAngleDeg) * Math.PI) / 180 + fieldAngle;

  const base = (x: number, y: number): number => {
    const r2 = x * x + y * y;
    switch (spec.shape) {
      case 'circular': return r2 <= 1 ? 1 : 0;
      case 'annular': return r2 <= 1 && r2 >= spec.obscuration ** 2 ? 1 : 0;
      case 'rectangular': return Math.abs(x) <= spec.rectX && Math.abs(y) <= spec.rectY ? 1 : 0;
      case 'elliptical': return (x / spec.rectX) ** 2 + (y / spec.rectY) ** 2 <= 1 ? 1 : 0;
      case 'vignetted': {
        if (r2 > 1) return 0;
        const cx = spec.vigOffset * Math.cos(vigAng), cy = spec.vigOffset * Math.sin(vigAng);
        return (x - cx) ** 2 + (y - cy) ** 2 <= spec.vigRadius ** 2 ? 1 : 0;
      }
      case 'segmented': return segIndex(x, y) >= 0 ? 1 : 0;
      case 'custom': {
        if (!mask || !spec.customMask) return r2 <= 1 ? 1 : 0;
        const s = spec.customMask.size;
        const i = Math.floor(((x + 1) / 2) * s), j = Math.floor(((1 - y) / 2) * s);
        if (i < 0 || j < 0 || i >= s || j >= s) return 0;
        return mask[j * s + i] / 255;
      }
    }
  };
  return {
    amplitude(x, y) {
      const a = base(x, y);
      if (a === 0) return 0;
      if (spec.illumination === 'gaussian') return a * Math.exp(-(x * x + y * y) / (spec.gaussianW * spec.gaussianW));
      return a;
    },
    opd(x, y) {
      if (spec.shape !== 'segmented' || !spec.segPistonRms) return 0;
      const i = segIndex(x, y);
      return i >= 0 ? pist[i] * spec.segPistonRms : 0;
    },
  };
}

export function pupilLabel(spec: PupilSpec): string {
  switch (spec.shape) {
    case 'circular': return 'circular';
    case 'annular': return `annular ε=${spec.obscuration.toFixed(2)}`;
    case 'rectangular': return `rectangular ${spec.rectX.toFixed(2)}×${spec.rectY.toFixed(2)}`;
    case 'elliptical': return `elliptical ${spec.rectX.toFixed(2)}×${spec.rectY.toFixed(2)}`;
    case 'vignetted': return `vignetted r=${spec.vigRadius.toFixed(2)} d=${spec.vigOffset.toFixed(2)}`;
    case 'segmented': return `segmented (${spec.segRings} ring${spec.segRings > 1 ? 's' : ''})`;
    case 'custom': return 'custom mask';
  }
}
