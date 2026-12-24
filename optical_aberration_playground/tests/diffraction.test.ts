/** Diffraction chapter: grating equation, N-slit far field, Fresnel slit, blazed and binary gratings, incoherent broadening, DMD orders. */
import { describe, it, expect } from 'vitest';
import * as D from '../src/learn/diffractionLogic';

describe('grating equation and orders', () => {
  it('places orders by d(sin θm − sin θi) = mλ and flags evanescent ones', () => {
    const d = D.periodUm(600); // 1.667 µm
    const o = D.gratingOrders(d, 0.55, 0, 3);
    const by = (m: number) => o.find((q) => q.m === m)!;
    expect(by(0).theta).toBeCloseTo(0, 12);
    expect(by(1).theta!).toBeCloseTo(Math.asin(0.55 / d) / D.DEG, 9); // 19.27°
    expect(by(1).theta!).toBeCloseTo(19.27, 2);
    expect(by(-1).theta!).toBeCloseTo(-by(1).theta!, 12);
    expect(by(2).theta!).toBeCloseTo(41.30, 2);
    expect(by(3).theta!).toBeCloseTo(81.89, 1); // sin θ3 = 0.99: grazing but propagating
  });
  it('third order of 600 l/mm at 550 nm is just propagating; at 560 nm it is evanescent', () => {
    const d = D.periodUm(600);
    expect(D.gratingOrders(d, 0.55, 0, 3).find((q) => q.m === 3)!.theta).not.toBeNull();
    expect(D.gratingOrders(d, 0.56, 0, 3).find((q) => q.m === 3)!.theta).toBeNull();
  });
  it('oblique incidence shifts all orders; Littrow sends the order back along the beam', () => {
    const d = 1, lam = 0.5;
    const th = D.littrowIncidence(1, lam, d)!;
    expect(th).toBeCloseTo(-14.4775, 3);
    const o1 = D.gratingOrders(d, lam, th, 1).find((q) => q.m === 1)!;
    expect(o1.theta!).toBeCloseTo(-th, 9);
    expect(D.littrowIncidence(3, 0.8, 1)).toBeNull();
  });
  it('dispersion, resolving power and free spectral range', () => {
    const d = D.periodUm(1200), t = D.gratingOrders(d, 0.5, 0, 1)[2].theta!;
    expect(D.angularDispersion(1, d, t)).toBeCloseTo(1 / (d * Math.cos(t * D.DEG)), 12);
    expect(D.dispersionDegPerNm(1, d, t)).toBeCloseTo(0.0859, 3); // 1.5 rad/µm at sin θ = 0.6
    expect(D.resolvingPower(2, 50000)).toBe(100000);
    expect(D.smallestResolvable(589, 1, 1000)).toBeCloseTo(0.589, 9); // sodium doublet needs N ≳ 1000
    expect(D.freeSpectralRange(600, 2)).toBe(300);
  });
});

describe('one, two and N slits', () => {
  const a = 1, d = 3, lam = 0.5;
  it('principal maxima at the orders, N − 2 secondary maxima between them, zeros at λ/(Nd)', () => {
    for (const N of [2, 5, 10]) {
      for (const m of [1, 2]) expect(D.arrayFactor((m * lam) / d, d, N, lam)).toBeCloseTo(1, 9);
      expect(D.arrayFactor(D.peakHalfWidth(lam, d, N), d, N, lam)).toBeCloseTo(0, 9);
      // count local maxima strictly between orders 0 and 1
      const n = 4000, vals = Array.from({ length: n }, (_, i) => D.arrayFactor((0.001 + (i / n) * 0.998) * (lam / d), d, N, lam));
      let peaks = 0;
      for (let i = 1; i < n - 1; i++) if (vals[i] > vals[i - 1] && vals[i] > vals[i + 1]) peaks++;
      expect(peaks, `N=${N}`).toBe(N - 2);
    }
  });
  it('the single-slit envelope multiplies the pattern and removes orders where m·a/d is an integer', () => {
    expect(D.missingOrders(1, 3, 7)).toEqual([-6, -3, 3, 6]);
    expect(D.missingOrders(1, 2, 4)).toEqual([-4, -2, 2, 4]);
    expect(D.missingOrders(1, 2.7, 5)).toEqual([]);
    expect(D.nSlitIntensity((3 * lam) / d, a, d, 6, lam)).toBeCloseTo(0, 12);
    expect(D.nSlitIntensity(0, a, d, 6, lam)).toBe(1);
    expect(D.nSlitIntensity(lam / d, a, d, 6, lam)).toBeCloseTo(D.slitEnvelope(lam / d, a, lam), 12);
  });
  it('the Huygens wavelet sum reproduces the far-field pattern and a wide opening passes the plane wave', () => {
    // two slits seen from z = 200 µm: dark fringe at sin θ = λ/2d, bright order 1 at λ/d under the slit envelope
    const f = D.slitField({ a: 0.4, d: 2, N: 2, lambda: 0.5, xHalf: 60, zBefore: 0, zAfter: 400, nx: 1201, nz: 1 });
    const I = (x: number) => { const j = Math.round((x + 60) / 0.1 - 0.5); return f.re[j] ** 2 + f.im[j] ** 2; };
    const xAt = (s: number) => 200 * Math.tan(Math.asin(s));
    expect(I(xAt(0.125)) / I(0)).toBeLessThan(0.05);
    const r1 = I(xAt(0.25)) / I(0);
    expect(r1).toBeGreaterThan(0.6); expect(r1).toBeLessThan(D.slitEnvelope(0.25, 0.4, 0.5) + 0.02);
    const g = D.slitField({ a: 40, d: 40, N: 1, lambda: 0.5, xHalf: 2, zBefore: 0, zAfter: 10, nx: 5, nz: 4 });
    for (let i = 0; i < g.re.length; i++) expect(Math.hypot(g.re[i], g.im[i])).toBeGreaterThan(0.85);
    for (let i = 0; i < g.re.length; i++) expect(Math.hypot(g.re[i], g.im[i])).toBeLessThan(1.15);
  });
  it('field behind slits is symmetric and in front of the screen is the plane wave', () => {
    const f = D.slitField({ a: 1, d: 3, N: 2, lambda: 0.6, xHalf: 8, zBefore: 2, zAfter: 10, nx: 40, nz: 30 });
    for (let i = 0; i < 30; i++) for (let j = 0; j < 20; j++) expect(f.re[i * 40 + j]).toBeCloseTo(f.re[i * 40 + 39 - j], 5);
    expect(f.re[0]).toBeCloseTo(Math.cos((2 * Math.PI / 0.6) * f.z[0]), 5);
  });
});

describe('Huygens construction and Fresnel number', () => {
  it('the envelope beyond a slit is a flat part plus quarter circles about the edges', () => {
    const pts = D.slitEnvelope2D(2, 3);
    for (const [x, y] of pts) {
      const dist = Math.abs(y) <= 2 ? x : Math.hypot(x, Math.abs(y) - 2);
      expect(dist).toBeCloseTo(3, 9);
    }
  });
  it('Snell’s law from wavelets and total internal reflection', () => {
    expect(D.snell(30, 1, 1.5)!).toBeCloseTo(19.47, 2);
    expect(D.snell(60, 1.5, 1)).toBeNull();
  });
  it('Fresnel number regimes and the Fresnel slit tends to the shadow and to the Fraunhofer pattern', () => {
    expect(D.fresnelNumber(1000, 1e6, 0.5)).toBeCloseTo(2, 12); // a = 1 mm, L = 1 m, λ = 0.5 µm
    expect(D.regime(50)).toMatch(/geometric/); expect(D.regime(1)).toMatch(/Fresnel/); expect(D.regime(0.05)).toMatch(/Fraunhofer/);
    // deep near field: lit inside, dark well outside
    const near = D.fresnelSlit(40, [0, 0.5, -0.5, 2, -2]);
    expect(near[0]).toBeGreaterThan(0.7); expect(near[0]).toBeLessThan(1.4);
    expect(near[3]).toBeLessThan(0.02);
    // edge: intensity 1/4 at the geometric edge of a very wide slit
    expect(D.fresnelSlit(400, [1])[0]).toBeCloseTo(0.25, 1);
    // far field: zero near v = 1/(2N_F) and shape of sinc²(2πN_F v)
    const NF = 0.02, v = [0, 1 / (2 * NF), 0.25 / NF];
    const far = D.fresnelSlit(NF, v);
    expect(far[1] / far[0]).toBeLessThan(0.01);
    expect(far[2] / far[0]).toBeCloseTo(D.sinc(2 * Math.PI * NF * v[2]) ** 2, 2);
    expect(far[0]).toBeCloseTo(4 * NF, 2); // |2√N_F|²
  });
});

describe('blazed and other gratings', () => {
  it('the blaze envelope peaks at the blazed order and Littrow gives 2d sin θB = mλB', () => {
    const d = D.periodUm(600), thB = 10;
    const lB = D.blazeWavelengthLittrow(d, thB, 1);
    expect(lB).toBeCloseTo(0.5788, 3);
    const alpha = D.blazeAlpha(d, lB, -thB, thB);
    expect(alpha).toBeCloseTo(1, 12);
    expect(D.sawtoothEfficiency(1, alpha)).toBeCloseTo(1, 12);
    expect(D.sawtoothEfficiency(0, alpha)).toBeCloseTo(0, 12);
    // envelope maximum sits on the facet mirror direction
    expect(D.blazeEnvelope(alpha, alpha)).toBe(1);
  });
  it('efficiencies sum to ≤ 1 over propagating orders and to 1 over all orders', () => {
    for (const alpha of [0.3, 1, 1.5, 2.7]) {
      let all = 0;
      for (let m = -400; m <= 400; m++) all += D.sawtoothEfficiency(m, alpha);
      expect(all).toBeCloseTo(1, 2);
      const d = 1.6, lam = 0.55;
      const prop = D.gratingOrders(d, lam, 0, 6).filter((o) => o.theta !== null).reduce((s, o) => s + D.sawtoothEfficiency(o.m, alpha), 0);
      expect(prop).toBeLessThanOrEqual(1 + 1e-12);
    }
    // off blaze: half way between orders, the two neighbors get (2/π)² ≈ 40.5% each
    expect(D.sawtoothEfficiency(1, 1.5)).toBeCloseTo(4 / Math.PI ** 2, 12);
  });
  it('closed-form efficiencies match a numerical Fourier series', () => {
    const cases: [D.Profile, number, (x: number) => [number, number]][] = [
      ['sawtooth', 0.8, (x) => [Math.cos(2 * Math.PI * 0.8 * x), Math.sin(2 * Math.PI * 0.8 * x)]],
      ['sine-phase', 1.84, (x) => [Math.cos(1.84 * Math.sin(2 * Math.PI * x)), Math.sin(1.84 * Math.sin(2 * Math.PI * x))]],
      ['binary-phase', Math.PI, (x) => [x < 0.5 ? 1 : -1, 0]],
      ['binary-phase', 2, (x) => (x < 0.5 ? [1, 0] : [Math.cos(2), Math.sin(2)])],
      ['binary-amplitude', 0, (x) => [x < 0.5 ? 1 : 0, 0]],
      ['sine-amplitude', 0, (x) => [0.5 + 0.5 * Math.cos(2 * Math.PI * x), 0]],
    ];
    for (const [k, dep, t] of cases) for (const m of [-2, -1, 0, 1, 2, 3]) {
      expect(D.profileEfficiency(k, m, dep), `${k} m=${m}`).toBeCloseTo(D.fourierEfficiency(t, m), 5);
    }
  });
  it('quoted numbers: binary π phase 40.5% in ±1, sinusoidal phase max 33.8%, amplitude gratings 10.1% and 6.25%', () => {
    expect(D.profileEfficiency('binary-phase', 1, Math.PI)).toBeCloseTo(0.4053, 4);
    expect(D.profileEfficiency('binary-phase', 0, Math.PI)).toBeCloseTo(0, 12);
    let best = 0, at = 0;
    for (let A = 0; A < 4; A += 0.001) { const e = D.profileEfficiency('sine-phase', 1, A); if (e > best) { best = e; at = A; } }
    expect(best).toBeCloseTo(0.3386, 3); expect(at).toBeCloseTo(1.841, 2);
    expect(D.profileEfficiency('binary-amplitude', 1, 0)).toBeCloseTo(0.1013, 4);
    expect(D.profileEfficiency('sine-amplitude', 1, 0)).toBe(0.0625);
    expect(D.besselJ(0, 2.404825557695773)).toBeCloseTo(0, 9);
    expect(D.besselJ(1, 1)).toBeCloseTo(0.4400505857, 9);
  });
});

describe('coherent versus incoherent illumination', () => {
  const base = { d: D.periodUm(300), a: D.periodUm(300) / 2, N: 60, lambda0: 0.55, bandwidth: 0, sourceDeg: 0, thetaIDeg: 0, sMin: -0.5, sMax: 0.5, ns: 6001 };
  const peakNear = (r: { s: Float64Array; I: Float64Array }, s0: number, w = 0.02) => { let p = 0; r.s.forEach((s, i) => { if (Math.abs(s - s0) < w) p = Math.max(p, r.I[i]); }); return p; };
  const area = (r: { s: Float64Array; I: Float64Array }, s0: number, w: number) => { let A = 0; r.s.forEach((s, i) => { if (Math.abs(s - s0) < w) A += r.I[i]; }); return A * (r.s[1] - r.s[0]); };
  it('a coherent point source gives sharp orders of height set by the slit envelope', () => {
    const r = D.gratingFarField(base);
    expect(peakNear(r, 0)).toBeCloseTo(1, 3);
    expect(peakNear(r, 0.55 / base.d)).toBeCloseTo(D.slitEnvelope(0.55 / base.d, base.a, 0.55), 2);
  });
  it('an extended source broadens every order equally and keeps the energy', () => {
    const c = D.gratingFarField(base), x = D.gratingFarField({ ...base, sourceDeg: 1 });
    expect(peakNear(x, 0)).toBeLessThan(0.3);
    expect(area(x, 0, 0.05)).toBeCloseTo(area(c, 0, 0.05), 3);
    const s1 = 0.55 / base.d;
    expect(peakNear(x, s1) / peakNear(x, 0)).toBeCloseTo(peakNear(c, s1) / peakNear(c, 0), 1);
  });
  it('a broadband source leaves order 0 sharp and smears the others into spectra', () => {
    const b = D.gratingFarField({ ...base, bandwidth: 0.1 });
    expect(peakNear(b, 0, 0.003)).toBeCloseTo(1, 1);
    expect(peakNear(b, 0.55 / base.d)).toBeLessThan(0.2 * peakNear(D.gratingFarField(base), 0.55 / base.d));
  });
  it('coherence widths and effective resolving power', () => {
    expect(D.coherenceLength(0.55, 0.05)).toBeCloseTo(6.05, 9);
    expect(D.coherenceWidth(0.55, 1)).toBeCloseTo(31.51, 2);
    expect(D.effectiveResolvingPower(1, 1000, 0.55, 1, 0)).toBe(1000);
    expect(D.effectiveResolvingPower(1, 1000, 0.55, 1, 1)).toBeCloseTo(31.51, 2);
  });
});

describe('DMD as a two-dimensional blazed grating', () => {
  const base: D.DmdOpts = { pitch: 7.56, tiltDeg: 12, lambda: 0.532, incDeg: 24, state: 'on' };
  it('ON mirrors send 24° light along the normal, OFF mirrors to 48°', () => {
    const on = D.dmdGeometry(base);
    expect(on.specDeg).toBeCloseTo(0, 9);
    const off = D.dmdGeometry({ ...base, state: 'off' });
    expect(off.specDeg).toBeCloseTo(-48, 9);
    expect(on.alpha[0]).toBeCloseTo(on.alpha[1], 12);
  });
  it('efficiency is high at a blazed wavelength and splits between orders off blaze', () => {
    const blz = D.dmdBlazeWavelengths({ pitch: 7.56, tiltDeg: 12, incDeg: 24, state: 'on' }, 0.4, 0.8);
    expect(blz.length).toBeGreaterThan(2);
    for (const { m, lambda } of blz) {
      const r = D.dmdOrders({ ...base, lambda });
      expect(r.best.mx).toBe(m); expect(r.best.my).toBe(m);
      expect(r.best.eta).toBeCloseTo(1, 9);
    }
    const g = D.dmdGeometry(base);
    const half = (g.sSpec[0] - g.sIn[0]) * base.pitch / 3.5; // α = 3.5: worst case
    const w = D.dmdOrders({ ...base, lambda: half });
    expect(w.best.eta).toBeCloseTo((4 / Math.PI ** 2) ** 2, 6);
    const tot = w.orders.reduce((s, o) => s + o.eta, 0);
    expect(tot).toBeLessThanOrEqual(1 + 1e-9);
    expect(tot).toBeGreaterThan(0.9);
  });
  it('532 nm at 24° on a 7.56 µm DMD is close to blaze; 633 nm is not', () => {
    expect(D.dmdOrders(base).best.eta).toBeGreaterThan(0.9);
    expect(D.dmdOrders({ ...base, lambda: 0.633 }).best.eta).toBeLessThan(0.6);
  });
  it('wavelength colors are in range', () => {
    expect(D.wavelengthRGB(300)).toEqual([0, 0, 0]);
    const g = D.wavelengthRGB(530); expect(g[1]).toBe(1);
    expect(D.wavelengthCss(650)).toBe('rgb(255, 0, 0)');
  });
});

describe('Fresnel integral', () => {
  it('matches known values of C and S and joins the asymptotic form smoothly', () => {
    // C(1) = 0.7798934, S(1) = 0.4382591 → F(1/√2) = (C + iS)/√2
    const [r, i] = D.fresnelE(1 / Math.SQRT2);
    expect(r * Math.SQRT2).toBeCloseTo(0.7798934, 5); expect(i * Math.SQRT2).toBeCloseTo(0.4382591, 5);
    // reference values from direct Simpson integration on both sides of the table edge (t = 8)
    const a = D.fresnelE(7.999), b = D.fresnelE(8.001);
    expect(a[0]).toBeCloseTo(0.3525043, 5); expect(a[1]).toBeCloseTo(0.3336845, 5);
    expect(b[0]).toBeCloseTo(0.3545035, 4); expect(b[1]).toBeCloseTo(0.3336845, 4);
    expect(D.fresnelE(1e4)[0]).toBeCloseTo(1 / (2 * Math.SQRT2), 4);
    expect(D.fresnelE(-2)[0]).toBeCloseTo(-D.fresnelE(2)[0], 12);
  });
  it('very large Fresnel numbers stay accurate (geometric shadow)', () => {
    const I = D.fresnelSlit(1e5, [0, 0.5, 1.5]);
    expect(I[0]).toBeCloseTo(1, 1); expect(I[2]).toBeLessThan(1e-3);
  });
});

import { dmdPattern, fourierFilter, filterMask, orderPower, DMD_N } from '../src/learn/diffractionLogic';

describe('DMD pattern in a 4f system', () => {
  const lines = dmdPattern('lines');
  const full = fourierFilter(lines, null);
  it('conserves power: the spectrum sums to the ON fraction (Parseval)', () => {
    const sum = full.spectrum.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(0.5, 6);
    expect(full.passed).toBeCloseTo(0.5, 6);
  });
  it('a 50% bar pattern puts 25% in order 0, about 10% in each first order and nothing in even orders', () => {
    expect(orderPower(full.spectrum, 0, 0)).toBeCloseTo(0.25, 6);
    expect(orderPower(full.spectrum, 1, 0)).toBeCloseTo(1 / (16 * Math.sin(Math.PI / 16)) ** 2, 6);
    expect(Math.abs(orderPower(full.spectrum, 1, 0) - 1 / Math.PI ** 2)).toBeLessThan(0.002);
    expect(orderPower(full.spectrum, 2, 0)).toBeLessThan(1e-12);
    expect(orderPower(full.spectrum, 0, 1)).toBeLessThan(1e-12);
  });
  it('with nothing blocked the image is the pattern', () => {
    let err = 0;
    for (let i = 0; i < lines.length; i++) err = Math.max(err, Math.abs(full.image[i] - lines[i]));
    expect(err).toBeLessThan(1e-9);
  });
  it('keeping only the ±1 orders gives cos² fringes at half the period', () => {
    const r = fourierFilter(lines, filterMask('pm1', 'lines'));
    const row = Array.from({ length: DMD_N }, (_, x) => r.image[64 * DMD_N + x]);
    // period 16 → intensity period 8
    for (let x = 0; x < DMD_N - 8; x++) expect(row[x + 8]).toBeCloseTo(row[x], 9);
    // peak 4|c1|²; the samples sit half a pixel from the peaks and zeros of the fringe
    const peak = 4 * orderPower(full.spectrum, 1, 0);
    expect(Math.max(...row)).toBeLessThanOrEqual(peak + 1e-12);
    expect(Math.max(...row)).toBeGreaterThan(peak * Math.cos(Math.PI / 8) ** 2 - 1e-9);
    expect(Math.min(...row)).toBeLessThan(peak * Math.sin(Math.PI / 8) ** 2 + 1e-9);
  });
  it('keeping only order 0 gives a uniform field at the mean amplitude squared', () => {
    const r = fourierFilter(lines, filterMask('only0', 'lines'));
    expect(Math.min(...r.image)).toBeCloseTo(0.25, 9);
    expect(Math.max(...r.image)).toBeCloseTo(0.25, 9);
  });
  it('blocking an order by hand removes exactly its power', () => {
    const r = fourierFilter(lines, filterMask('all', 'lines', [[1, 0]]));
    expect(r.passed).toBeCloseTo(0.5 - orderPower(full.spectrum, 1, 0), 9);
  });
  it('the dot lattice has 25% of the mirrors ON and 1/16 of the power in order 0', () => {
    const g = fourierFilter(dmdPattern('grid'), null);
    expect(g.passed).toBeCloseTo(0.25, 9);
    expect(orderPower(g.spectrum, 0, 0)).toBeCloseTo(1 / 16, 9);
  });
});
