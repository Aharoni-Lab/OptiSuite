/**
 * First-order (paraxial) thin-lens optics with a separate aperture stop.
 * Distances in mm. Object distance s > 0 is measured to the left of the lens, image distance s' > 0
 * to the right (real-is-positive). Stop position d_stop: signed, negative = in front of the lens.
 * These are schematic paraxial constructions, not real ray traces.
 */

export type Conjugate = 'infinity' | 'finite';
export type ApertureSpecKind = 'EPD' | 'fnum' | 'NAimg' | 'NAobj';
export type PrincipalSurface = 'aplanatic' | 'thinPlane';

export interface SystemSpec {
  conjugate: Conjugate;
  focalLength: number;        // mm
  apertureKind: ApertureSpecKind; // which aperture quantity the user holds fixed
  apertureValue: number;      // its value (mm, f/#, or NA)
  objectDistance: number;     // mm, finite conjugate only
  stopPosition: number;       // mm, signed; 0 = stop at the lens
  lensClearAperture: number;  // mm, physical clear diameter of the lens
  lensDiameter: number;       // mm, mechanical diameter (≥ clear aperture)
  nObject: number;
  nImage: number;
  maxFieldAngleDeg: number;   // infinity conjugate: half field of view
  maxObjectHeight: number;    // finite conjugate: object half height (mm)
  principal: PrincipalSurface;
}

export const defaultSystem = (): SystemSpec => ({
  conjugate: 'infinity', focalLength: 50, apertureKind: 'fnum', apertureValue: 4,
  objectDistance: 150, stopPosition: 0, lensClearAperture: 25, lensDiameter: 28,
  nObject: 1, nImage: 1, maxFieldAngleDeg: 10, maxObjectHeight: 5, principal: 'aplanatic',
});

export interface SystemSolution {
  valid: boolean;
  warnings: string[];
  imageDistance: number;       // s' (mm) from lens
  magnification: number;       // lateral, m = -s'/s (0 for infinity)
  stopDiameter: number;        // mm
  epPosition: number;          // entrance pupil position (signed, mm, relative to lens; negative = left)
  epDiameter: number;
  xpPosition: number;          // exit pupil position (signed, relative to lens)
  xpDiameter: number;
  fNumber: number;             // f / D_EP (infinity definition)
  workingFNumber: number;      // (image distance from XP) / D_XP
  naImage: number;             // image-side NA used for diffraction (depends on principal surface model)
  naImageThin: number;         // n' sin(atan(r_XP / L))  (flat principal plane)
  naImageAplanatic: number;    // sine-condition value
  naObject: number;
  marginalAngleImageDeg: number;
  chiefAngleObjectDeg: number; // at full field
  imageHeight: number;         // mm, paraxial image height at full field
  fovDeg: number;              // full field of view (infinity) or 2× object height angle
  vignetting: number;          // fraction of the axial pupil area lost at full field (lens clear aperture)
  vigRadius: number;           // normalized clipping circle radius (relative to XP radius)
  vigOffset: number;           // normalized offset of clipping circle at full field
  rayleighRange: number;       // depth of focus ±λ/(2 NA²)·n' scale computed by caller
}

/** Image of a point at signed position z (relative to lens, negative = left) through a thin lens; returns signed position and magnification. */
export function imagePoint(z: number, f: number): { z: number; m: number } {
  // Gaussian: 1/z' - 1/z = 1/f with signed z (left negative)
  if (Math.abs(1 / f + 1 / z) < 1e-12) return { z: Infinity, m: Infinity };
  const zi = 1 / (1 / f + 1 / z);
  return { z: zi, m: zi / z };
}

export function solveSystem(spec: SystemSpec): SystemSolution {
  const warnings: string[] = [];
  const f = spec.focalLength;
  const n = spec.nObject, np = spec.nImage;
  const inf = spec.conjugate === 'infinity';
  const s = spec.objectDistance;
  let sp: number, mag: number;
  if (inf) { sp = f; mag = 0; } else {
    if (s <= f) warnings.push('Object inside the focal length: the image is virtual. Increase the object distance.');
    sp = 1 / (1 / f - 1 / s);
    mag = -sp / s;
  }
  const zs = spec.stopPosition;
  // Entrance pupil: image of stop through the lens toward object space (if stop is behind the lens),
  // otherwise the stop itself. Exit pupil: image of the stop in image space if stop is in front.
  let epPos: number, epMagFromStop: number, xpPos: number, xpMagFromStop: number;
  if (zs < 0) {
    epPos = zs; epMagFromStop = 1;
    const im = imagePoint(zs, f); xpPos = im.z; xpMagFromStop = im.m;
  } else if (zs > 0) {
    xpPos = zs; xpMagFromStop = 1;
    // image the stop backwards (reverse the lens): position -z' of the mirrored problem
    const im = imagePoint(-zs, f); epPos = -im.z; epMagFromStop = im.m;
  } else {
    epPos = 0; xpPos = 0; epMagFromStop = 1; xpMagFromStop = 1;
  }
  const epScale = Math.abs(epMagFromStop), xpScale = Math.abs(xpMagFromStop);

  // Solve the stop diameter from the held aperture quantity.
  let Dep: number;
  const v = spec.apertureValue;
  const sinFromNA = (na: number, idx: number) => Math.min(0.999999, na / idx);
  // geometric helpers
  const Lxp = sp - xpPos; // distance from exit pupil to image (mm)
  const objDistToEP = inf ? Infinity : s + epPos; // epPos negative means EP left of lens → closer? (s measured leftwards)
  switch (spec.apertureKind) {
    case 'EPD': Dep = v; break;
    case 'fnum': Dep = f / v; break;
    case 'NAimg': {
      if (spec.principal === 'aplanatic') {
        if (inf) Dep = (2 * f * v) / np; // sine condition: n' sin α' = n' D/(2f')
        else Dep = 2 * objDistToEP * Math.tan(Math.asin(sinFromNA(v * Math.abs(mag), n)));
      } else {
        const Dxp = 2 * Lxp * Math.tan(Math.asin(sinFromNA(v, np)));
        Dep = (Dxp / xpScale) * epScale;
      }
      break;
    }
    case 'NAobj': {
      if (inf) { warnings.push('Object-side NA is zero for an object at infinity; using f-number 4.'); Dep = f / 4; break; }
      const sa = sinFromNA(v, n);
      Dep = 2 * objDistToEP * Math.tan(Math.asin(sa));
      break;
    }
  }
  const Dstop = Dep / epScale;
  const Dxp = Dstop * xpScale;
  const fNumber = f / Dep;
  const workingFNumber = Lxp / Dxp;
  const naThin = np * Math.sin(Math.atan(Dxp / 2 / Lxp));
  // Sine-condition value: for infinity, NA' = n' D_EP / (2 f); finite: n sinα / |m|
  const naObjThin = inf ? 0 : n * Math.sin(Math.atan(Dep / 2 / objDistToEP));
  let naApl: number;
  if (inf) naApl = Math.min(np * 0.999, (np * Dep) / (2 * f));
  else naApl = Math.min(np * 0.999, naObjThin / Math.abs(mag));
  if (inf && Dep / (2 * f) >= 1) warnings.push('D/(2f) ≥ 1 is impossible for an aplanatic system (NA′ would exceed n′).');
  const naImage = spec.principal === 'aplanatic' ? naApl : naThin;
  const naObject = inf ? 0 : spec.principal === 'aplanatic' ? Math.min(n * 0.999, naImage * Math.abs(mag)) : naObjThin;

  // Field
  let chiefDeg: number, imageHeight: number, fov: number;
  if (inf) {
    chiefDeg = spec.maxFieldAngleDeg;
    imageHeight = f * Math.tan((chiefDeg * Math.PI) / 180);
    fov = 2 * chiefDeg;
  } else {
    chiefDeg = (Math.atan(spec.maxObjectHeight / objDistToEP) * 180) / Math.PI;
    imageHeight = Math.abs(mag) * spec.maxObjectHeight;
    fov = 2 * chiefDeg;
  }
  // Vignetting at full field by the lens clear aperture (beam footprint on lens vs clear aperture).
  // Chief ray height at lens: through EP centre with angle u.
  const u = Math.tan((chiefDeg * Math.PI) / 180);
  const chiefAtLens = u * (0 - epPos); // EP at epPos, lens at 0
  // Beam radius at lens: for infinity the beam is collimated with radius D_EP/2 at EP, scaled by distance for finite
  let beamR: number;
  if (inf) beamR = Dep / 2;
  else beamR = (Dep / 2) * ((s) / objDistToEP);
  const clearR = spec.lensClearAperture / 2;
  let vignetting = 0, vigRadius = 1, vigOffset = 0;
  if (beamR > 0) {
    vigRadius = clearR / beamR;
    vigOffset = Math.abs(chiefAtLens) / beamR;
    vignetting = 1 - circleOverlapFraction(1, vigRadius, vigOffset);
  }
  if (spec.lensClearAperture > spec.lensDiameter) warnings.push('Clear aperture larger than the mechanical diameter.');
  if (Dstop > spec.lensClearAperture && zs === 0) warnings.push('Stop at the lens is larger than the lens clear aperture: the lens clear aperture becomes the stop.');
  if (naImage > 0.6) warnings.push('NA′ > 0.6: scalar diffraction underestimates polarization (vectorial) effects.');
  const valid = isFinite(sp) && sp > 0 && Dep > 0;
  return {
    valid, warnings, imageDistance: sp, magnification: mag, stopDiameter: Dstop,
    epPosition: epPos, epDiameter: Dep, xpPosition: xpPos, xpDiameter: Dxp,
    fNumber, workingFNumber, naImage, naImageThin: naThin, naImageAplanatic: naApl, naObject,
    marginalAngleImageDeg: (Math.asin(Math.min(1, naImage / np)) * 180) / Math.PI,
    chiefAngleObjectDeg: chiefDeg, imageHeight, fovDeg: fov, vignetting, vigRadius, vigOffset,
    rayleighRange: 0,
  };
}

/** Fraction of circle A (radius ra, centre 0) overlapped by circle B (radius rb, centre distance d). */
export function circleOverlapFraction(ra: number, rb: number, d: number): number {
  if (d >= ra + rb) return 0;
  if (d <= Math.abs(rb - ra)) return rb >= ra ? 1 : (rb * rb) / (ra * ra);
  const a1 = ra * ra * Math.acos((d * d + ra * ra - rb * rb) / (2 * d * ra));
  const a2 = rb * rb * Math.acos((d * d + rb * rb - ra * ra) / (2 * d * rb));
  const a3 = 0.5 * Math.sqrt((-d + ra + rb) * (d + ra - rb) * (d - ra + rb) * (d + ra + rb));
  return (a1 + a2 - a3) / (Math.PI * ra * ra);
}

/** Classical resolution and depth measures (µm) for wavelength λ (µm) and image-side NA. */
export function resolutionMeasures(lambda: number, na: number, nImage = 1) {
  return {
    airyRadius: (0.61 * lambda) / na,           // first zero of the Airy pattern (Rayleigh)
    sparrow: (0.47 * lambda) / na,
    abbe: lambda / (2 * na),
    fwhmAiry: (0.5145 * lambda) / na,
    cutoff: (2 * na) / lambda,                  // cycles / µm
    dofRayleigh: (nImage * lambda) / (na * na), // ±λ/(4) wavefront → ±n'λ/(2NA²) ; full = n'λ/NA²
  };
}
