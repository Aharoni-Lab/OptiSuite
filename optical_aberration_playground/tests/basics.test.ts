/** Physics behind the lenses, interference, polarization, beams and measuring chapters. */
import { describe, expect, it } from 'vitest';
import * as I from '../src/learn/basics/imagesLogic';
import * as F from '../src/learn/basics/interferenceLogic';
import * as P from '../src/learn/basics/polarizationLogic';
import * as B from '../src/learn/basics/beamsLogic';
import * as M from '../src/learn/basics/measuringLogic';

describe('refraction and images', () => {
  it('Snell, critical angle, Brewster and Fresnel agree with each other', () => {
    expect(I.refract(1, 1.5, 30)).toBeCloseTo(19.47, 2);
    expect(I.refract(1.5, 1, 45)).toBeNull();
    expect(I.criticalAngle(1.5, 1)).toBeCloseTo(41.81, 2);
    expect(I.criticalAngle(1, 1.5)).toBeNull();
    expect(I.fresnel(1, 1.5, 0).Rs).toBeCloseTo(0.04, 6);
    expect(I.fresnel(1, 1.5, I.brewsterAngle(1, 1.5)).Rp).toBeCloseTo(0, 10);
    expect(I.fresnel(1.5, 1, 60)).toEqual({ Rs: 1, Rp: 1 });
  });
  it('the glass model reproduces nd and the Abbe number, and blue bends more', () => {
    expect(I.cauchy(1.5168, 64.17, 0.5876)).toBeCloseTo(1.5168, 9);
    expect((1.5168 - 1) / (I.cauchy(1.5168, 64.17, 0.4861) - I.cauchy(1.5168, 64.17, 0.6563))).toBeCloseTo(64.17, 6);
    expect(I.prismDeviation(1.53, 60, 50)!).toBeGreaterThan(I.prismDeviation(1.51, 60, 50)!);
  });
  it('thin lens: real, virtual and at-focus cases', () => {
    expect(I.thinImage(50, 100)).toMatchObject({ real: true, upright: false });
    expect(I.thinImage(50, 100).m).toBeCloseTo(-1, 9);
    expect(I.thinImage(50, 25)).toMatchObject({ real: false, upright: true });
    expect(I.thinImage(50, 25).m).toBeCloseTo(2, 9);
    expect(I.thinImage(-50, 100)).toMatchObject({ real: false, upright: true });
    expect(I.thinImage(50, 50).si).toBe(Infinity);
  });
  it('bending keeps the focal length but moves the principal planes', () => {
    for (const q of [-2, -1, 0, 1, 2]) { const { c1, c2 } = I.bentLens(q, 100, 1.5, 12); expect(I.thickLens(c1, c2, 1.5, 12).efl).toBeCloseTo(100, 5); }
    const flatBack = I.bentLens(1, 100, 1.5, 12), T = I.thickLens(flatBack.c1, flatBack.c2, 1.5, 12);
    expect(flatBack.c2).toBeCloseTo(0, 9);
    expect(T.H).toBeCloseTo(0, 6); expect(T.Hp).toBeCloseTo(-12 / 1.5, 4); expect(T.bfd).toBeCloseTo(100 - 8, 3);
  });
});

describe('interference and coherence', () => {
  it('two waves range from 0 to 4 times one wave', () => {
    expect(F.twoWaves(1, 1, 0)).toBeCloseTo(4); expect(F.twoWaves(1, 1, Math.PI)).toBeCloseTo(0);
    expect(F.twoWaves(1, 1, 1, 0)).toBe(2); expect(F.visibility(1, 0.25)).toBeCloseTo(0.8);
  });
  it('the Michelson signal equals a direct sum over a Gaussian spectrum', () => {
    for (const d of [0, 0.1, 1, 2.5]) expect(F.michelson(d, 0.55, 0.03)).toBeCloseTo(F.michelsonSum(d, 0.55, 0.03), 2);
    expect(F.gammaTemporal(F.coherenceLength(0.55, 0.03), 0.55, 0.03)).toBeLessThan(0.1);
  });
  it('a wide source fades every fringe alike, a wide spectrum only the outer ones', () => {
    const vis = (p: F.DoubleSlit, k: number) => { const s = p.lam / p.sep; const a = F.doubleSlit(k * s, p), b = F.doubleSlit((k + 0.5) * s, p); return (a - b) / (a + b); };
    const src = { sep: 50, lam: 0.55, dlam: 1e-5, src: 0.006 }, band = { sep: 50, lam: 0.55, dlam: 0.1, src: 0 };
    expect(vis(src, 0)).toBeLessThan(0.95); expect(vis(src, 6)).toBeCloseTo(vis(src, 0), 2);
    expect(vis(band, 0)).toBeGreaterThan(0.9); expect(vis(band, 6)).toBeLessThan(0.2);
  });
  it('a quarter-wave film of index √n removes the reflection', () => {
    expect(F.filmReflectance(0.55, 1.38, 0, 1.52)).toBeCloseTo(((1.52 - 1) / (1.52 + 1)) ** 2, 9);
    const n = Math.sqrt(1.52);
    expect(F.filmReflectance(0.55, n, 0.55 / (4 * n), 1.52)).toBeCloseTo(0, 12);
    expect(F.filmReflectance(0.55, 1.38, 0.55 / (4 * 1.38), 1.52)).toBeCloseTo(0.0126, 3);
  });
  it('at the Rayleigh separation: a 26% dip if incoherent, no dip if in phase, zero in the middle if out of phase', () => {
    const s = 0.61, mid = F.twoPoints(0, s, 'incoherent'), pk = F.twoPoints(s / 2, s, 'incoherent');
    expect(mid / pk).toBeCloseTo(0.735, 2);
    expect(F.twoPoints(0, s, 'coherent', 0)).toBeGreaterThan(F.twoPoints(s / 2, s, 'coherent', 0));
    expect(F.twoPoints(0, s, 'coherent', Math.PI)).toBeCloseTo(0, 9);
  });
});

describe('polarization', () => {
  it('wave plates: half-wave mirrors the angle, quarter-wave at 45° makes circular', () => {
    expect(P.ellipse(P.waveplate(P.linear(0), 22.5, 0.5)).psi).toBeCloseTo(45, 6);
    expect(Math.abs(P.ellipse(P.waveplate(P.linear(0), 45, 0.25)).chi)).toBeCloseTo(45, 4);
    expect(P.describe(P.waveplate(P.linear(30), 30, 0.25))).toBe('linear at 30°');
    expect(P.power(P.waveplate(P.linear(17), 50, 0.31))).toBeCloseTo(1, 12);
  });
  it('polarizers follow Malus, and a third one between crossed polarizers lets light through', () => {
    expect(P.power(P.polarizer(P.linear(0), 60))).toBeCloseTo(0.25, 12);
    expect(P.malusChain([0, 90])).toBeCloseTo(0, 12); expect(P.malusChain([0, 45, 90])).toBeCloseTo(0.125, 12);
  });
  it('the drawn field vector traces the ellipse it describes', () => {
    const c = P.state(1, 1, 90);
    for (const t of [0, 1, 2]) expect(Math.hypot(...P.fieldAt(c, t))).toBeCloseTo(1, 9);
  });
});

describe('beams and light sources', () => {
  it('Gaussian beam relations', () => {
    const z = B.rayleighRange(10, 0.633);
    expect(B.beamRadius(10, z, 0.633)).toBeCloseTo(10 * Math.SQRT2, 9);
    expect(B.beamRadius(10, 1e6, 0.633) / 1e6).toBeCloseTo(B.divergence(10, 0.633), 5);
    expect(B.fwhm(1)).toBeCloseTo(1.177, 3); expect(B.powerInside(1, 1)).toBeCloseTo(0.865, 3);
    expect(B.focusedWaist(1000, 50000, 0.633)).toBeCloseTo((0.633 * 50000) / (Math.PI * 1000), 9);
  });
  it('an overfilled lens gives the Airy width; an underfilled one a wider spot', () => {
    expect(B.spotFwhm(20)).toBeCloseTo(0.515, 2);
    expect(B.spotFwhm(0.5)).toBeGreaterThan(B.spotFwhm(1)); expect(B.spotFwhm(1)).toBeGreaterThan(B.spotFwhm(3));
    expect(B.transmitted(1)).toBeCloseTo(0.865, 3);
    // underfilled: equals the Gaussian waist formula, w0 = λ/(π·NA·fill), FWHM = 1.177 w0
    expect(B.spotFwhm(0.35)).toBeCloseTo(1.177 / (Math.PI * 0.35), 1);
  });
  it('imaging a source conserves its étendue', () => {
    const a = B.etendue(1, 60), sinOut = Math.sin(Math.PI / 3) / 4;
    expect(B.etendue(4, (Math.asin(sinOut) * 180) / Math.PI)).toBeCloseTo(a, 9);
    expect(B.coupling(a, B.etendue(0.05, 12.7))).toBeLessThan(0.001);
  });
});

describe('measuring', () => {
  it('Shack–Hartmann slopes give back the wavefront', () => {
    const mix = { spherical: 0.4, coma: -0.3, astig: 0.2 }, r = M.reconstruct(M.shackHartmann(mix, 12));
    expect(r.spherical).toBeCloseTo(0.4, 1); expect(r.coma).toBeCloseTo(-0.3, 1); expect(r.astig).toBeCloseTo(0.2, 2); expect(Math.abs(r.trefoil)).toBeLessThan(0.02);
  });
  it('defocused star images are equal on both sides only without spherical aberration', () => {
    const c = (m: M.Mix) => { const a = M.starImage(m, 1.5), b = M.starImage(m, -1.5); let d = 0; a.data.forEach((v, i) => { d = Math.max(d, Math.abs(v - b.data[i])); }); return d; };
    expect(c({})).toBeLessThan(1e-9); expect(c({ spherical: 0.3 })).toBeGreaterThan(0.02);
  });
  it('coma and trefoil look the same on both sides of focus; astigmatism turns by 90°', () => {
    const at = (m: M.Mix, dz: number) => M.starImage(m, dz);
    for (const m of [{ coma: 0.3 }, { trefoil: 0.3 }]) { const a = at(m, 2), b = at(m, -2); a.data.forEach((v, i) => expect(Math.abs(v - b.data[i])).toBeLessThan(1e-9)); }
    const a = at({ astig: 0.3 }, 2), b = at({ astig: 0.3 }, -2), w = a.w;
    for (let y = 0; y < w; y += 5) for (let x = 0; x < w; x += 5) expect(Math.abs(a.data[y * w + x] - b.data[x * w + (w - 1 - y)])).toBeLessThan(1e-9);
  });
  it('the knife blocks rays that land below its edge', () => {
    expect(M.knife({}, 1, 0, 0, 0.5)).toBeLessThan(0.01); expect(M.knife({}, 1, 0, 0, -0.5)).toBeGreaterThan(0.99);
  });
  it('the line spread is the slope of the edge spread', () => {
    const s = 1.3; for (const x of [-2, 0, 1]) expect((M.esf(x + 0.01, s) - M.esf(x - 0.01, s)) / 0.02).toBeCloseTo(M.lsf(x, s), 3);
    expect(M.mtfOf(0, s)).toBe(1);
  });
  it('a knife at the focus of a perfect lens darkens the pupil evenly', () => {
    expect(M.knife({}, 0, 0, 0.5, 0)).toBeCloseTo(M.knife({}, 0, 0, -0.5, 0.3), 12);
  });
});
