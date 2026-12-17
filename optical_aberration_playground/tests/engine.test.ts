import { describe, it, expect } from 'vitest';
import { radial, radialCoefficients, osaIndex, osaToNM, nollIndex, fringeIndex, modesUpTo, zernike, normFactor, zernikeSum } from '../src/engine/zernike';
import { projectZernike, diskStats, diskRule } from '../src/engine/quadrature';
import { evalClassical, gradClassical, EXACT_DECOMPOSITION, classicalTerms } from '../src/engine/classical';
import { complexPupil, psfFFT, psfMFT, otfFromPsf, mtfCut, mtfDiffractionLimited, airy, refinePeak, axialSection } from '../src/engine/fourier';
import { samplePupil, buildModel, defocusOPD } from '../src/engine/wavefront';
import { fwhm } from '../src/engine/metrics';
import { defaultConfig } from '../src/engine/config';
import { solveSystem, defaultSystem } from '../src/engine/paraxial';
import { sampleZernikes, gramMatrix, gramSchmidt, fitBasis, gather } from '../src/engine/basis';
import { makePupil, defaultPupil } from '../src/engine/pupil';
import { computeBundle } from '../src/engine/compute';
import { convolve } from '../src/engine/imaging';

const circ = (x: number, y: number) => (x * x + y * y <= 1 ? 1 : 0);
const flat = () => 0;

function psfOf(W: (x: number, y: number) => number, lambda = 0.5, na = 0.25, N = 128, pad = 4, A = circ) {
  const g = samplePupil({ W, A }, N);
  const cp = complexPupil(g, lambda);
  const r = psfFFT(cp, lambda, na, pad);
  return { cp, r };
}

describe('Zernike polynomials', () => {
  it('index conversions', () => {
    expect(osaIndex(0, 0)).toBe(0);
    expect(osaIndex(2, 0)).toBe(4);
    expect(osaIndex(4, 0)).toBe(12);
    for (let j = 0; j < 66; j++) { const { n, m } = osaToNM(j); expect(osaIndex(n, m)).toBe(j); }
    // Noll: Z4 defocus, Z5 sin2θ, Z6 cos2θ, Z7 sin coma, Z8 cos coma, Z11 spherical, Z22 secondary spherical
    expect(nollIndex(2, 0)).toBe(4);
    expect(nollIndex(2, -2)).toBe(5);
    expect(nollIndex(2, 2)).toBe(6);
    expect(nollIndex(3, -1)).toBe(7);
    expect(nollIndex(3, 1)).toBe(8);
    expect(nollIndex(4, 0)).toBe(11);
    expect(nollIndex(6, 0)).toBe(22);
    // Fringe: Z4 defocus, Z5/6 astig, Z7/8 coma, Z9 spherical, Z16 secondary spherical, Z25, Z36, Z37
    expect(fringeIndex(2, 0)).toBe(4);
    expect(fringeIndex(2, 2)).toBe(5);
    expect(fringeIndex(3, -1)).toBe(8);
    expect(fringeIndex(4, 0)).toBe(9);
    expect(fringeIndex(6, 0)).toBe(16);
    expect(fringeIndex(8, 0)).toBe(25);
    expect(fringeIndex(10, 0)).toBe(36);
    expect(fringeIndex(12, 0)).toBe(37);
    // Noll indices are a permutation of 1..K
    const K = modesUpTo(10).length;
    const set = new Set(modesUpTo(10).map(({ n, m }) => nollIndex(n, m)));
    expect(set.size).toBe(K);
    expect(Math.max(...set)).toBe(K);
  });

  it('recurrence matches the explicit radial formula up to n = 20', () => {
    for (let n = 0; n <= 20; n++) for (let m = n % 2; m <= n; m += 2) {
      for (const r of [0, 0.13, 0.5, 0.77, 0.99, 1]) {
        const explicit = radialCoefficients(n, m).reduce((s, t) => s + t.coeff * r ** t.power, 0);
        expect(Math.abs(radial(n, m, r) - explicit)).toBeLessThan(1e-7 * Math.max(1, Math.abs(explicit)) + 1e-9);
      }
      expect(radial(n, m, 1)).toBeCloseTo(1, 10); // R_n^m(1) = 1
    }
  });

  it('normalized Zernikes are orthonormal over the circular pupil (n ≤ 10)', () => {
    const modes = modesUpTo(10);
    const rule = diskRule(32, 96);
    const vals = modes.map(({ n, m }) => Array.from(rule.rho, (r, k) => zernike(n, m, r, rule.theta[k], 'normalized')));
    let maxErr = 0;
    for (let p = 0; p < modes.length; p++) for (let q = 0; q < modes.length; q++) {
      let s = 0;
      for (let k = 0; k < rule.w.length; k++) s += rule.w[k] * vals[p][k] * vals[q][k];
      maxErr = Math.max(maxErr, Math.abs(s - (p === q ? 1 : 0)));
    }
    expect(maxErr).toBeLessThan(1e-12);
  });

  it('unnormalized convention has unit edge amplitude and RMS 1/N', () => {
    expect(zernike(4, 0, 1, 0, 'unnormalized')).toBeCloseTo(1, 12);
    const st = diskStats((r, t) => zernike(4, 0, r, t, 'unnormalized'));
    expect(st.rms).toBeCloseTo(1 / normFactor(4, 0), 12);
  });

  it('reconstructs a random Zernike wavefront exactly and converges for a smooth non-polynomial one', () => {
    const coeffs: Record<number, number> = {};
    let s = 1;
    for (let j = 1; j < 45; j++) { s = (s * 16807) % 2147483647; coeffs[j] = (s / 2147483647 - 0.5) * 0.2; }
    const fit = projectZernike((r, t) => zernikeSum(coeffs, r, t, 'normalized'), 8, 'normalized');
    for (let j = 1; j < 45; j++) expect(fit[j]).toBeCloseTo(coeffs[j], 12);
    // exp(x)·cos(y): residual decreases with order
    const f = (r: number, t: number) => Math.exp(r * Math.cos(t)) * Math.cos(r * Math.sin(t));
    const res: number[] = [];
    for (const nMax of [2, 4, 6, 8]) {
      const c = projectZernike(f, nMax, 'normalized');
      const rec = (r: number, t: number) => { let v = 0; c.forEach((cv, j) => { const { n, m } = osaToNM(j); v += cv * zernike(n, m, r, t); }); return v; };
      res.push(diskStats((r, t) => f(r, t) - rec(r, t)).rms);
    }
    for (let i = 1; i < res.length; i++) expect(res[i]).toBeLessThan(res[i - 1] * 0.2);
  });
});

describe('Seidel ↔ Zernike', () => {
  it('ρ⁴ = (1/6)Z₄⁰ + (1/2)Z₂⁰ + (1/3)Z₀⁰ (unnormalized)', () => {
    const c = projectZernike((r) => r ** 4, 6, 'unnormalized');
    expect(c[osaIndex(4, 0)]).toBeCloseTo(1 / 6, 13);
    expect(c[osaIndex(2, 0)]).toBeCloseTo(1 / 2, 13);
    expect(c[osaIndex(0, 0)]).toBeCloseTo(1 / 3, 13);
    let other = 0;
    c.forEach((v, j) => { if (![0, 4, 12].includes(j)) other = Math.max(other, Math.abs(v)); });
    expect(other).toBeLessThan(1e-13);
  });

  it('all primary terms match the exact decompositions for an arbitrary field azimuth', () => {
    const psi = 0.7, H = 0.8;
    const hx = H * Math.cos(psi), hy = H * Math.sin(psi);
    for (const key of Object.keys(EXACT_DECOMPOSITION)) {
      const k = Number(key[1]);
      const c = projectZernike((r, t) => evalClassical({ [key]: 1 }, r * Math.cos(t), r * Math.sin(t), hx, hy), 6, 'unnormalized');
      const expected = new Float64Array(c.length);
      for (const e of EXACT_DECOMPOSITION[key]) {
        const amp = e.c * H ** k;
        if (e.m === 0) expected[osaIndex(e.n, 0)] += amp;
        else {
          expected[osaIndex(e.n, e.m)] += amp * Math.cos(e.m * psi);
          expected[osaIndex(e.n, -e.m)] += amp * Math.sin(e.m * psi);
        }
      }
      for (let j = 0; j < c.length; j++) expect(Math.abs(c[j] - expected[j])).toBeLessThan(1e-12);
    }
  });

  it('Seidel terms are not mutually orthogonal, Zernikes are', () => {
    const inner = (a: string, b: string) => {
      const r = diskRule(24, 64);
      let s = 0;
      for (let k = 0; k < r.w.length; k++) {
        const x = r.rho[k] * Math.cos(r.theta[k]), y = r.rho[k] * Math.sin(r.theta[k]);
        s += r.w[k] * evalClassical({ [a]: 1 }, x, y, 0, 1) * evalClassical({ [b]: 1 }, x, y, 0, 1);
      }
      return s;
    };
    expect(inner('W040', 'W020')).toBeGreaterThan(0.1); // <ρ⁴, ρ²> = 1/4
    expect(inner('W040', 'W020')).toBeCloseTo(0.25, 12);
  });

  it('analytic pupil gradient matches finite differences for terms up to degree 8', () => {
    const terms = classicalTerms(8);
    const coeffs: Record<string, number> = {};
    terms.forEach((t, i) => (coeffs[t.key] = Math.sin(i + 1)));
    const h = 1e-6;
    for (const [x, y] of [[0.3, -0.4], [0.7, 0.1], [-0.2, 0.9]]) {
      const [gx, gy] = gradClassical(coeffs, x, y, 0.3, 0.6);
      const nx = (evalClassical(coeffs, x + h, y, 0.3, 0.6) - evalClassical(coeffs, x - h, y, 0.3, 0.6)) / (2 * h);
      const ny = (evalClassical(coeffs, x, y + h, 0.3, 0.6) - evalClassical(coeffs, x, y - h, 0.3, 0.6)) / (2 * h);
      expect(gx).toBeCloseTo(nx, 6); expect(gy).toBeCloseTo(ny, 6);
    }
  });
});

describe('Aperture normalization', () => {
  it('stopping down a fixed physical ρ⁴ wavefront scales Zernike coefficients by s⁴', () => {
    for (const s of [1, 0.8, 0.5]) {
      const c = projectZernike((r) => (s * r) ** 4, 6, 'unnormalized');
      expect(c[osaIndex(4, 0)]).toBeCloseTo(s ** 4 / 6, 12);
      expect(c[osaIndex(2, 0)]).toBeCloseTo(s ** 4 / 2, 12);
    }
  });

  it('a decentered sub-aperture of pure spherical aberration acquires coma, astigmatism and tilt', () => {
    const s = 0.5, d = 0.4;
    const c = projectZernike((r, t) => { const x = d + s * r * Math.cos(t), y = s * r * Math.sin(t); return (x * x + y * y) ** 2; }, 6, 'normalized');
    expect(Math.abs(c[osaIndex(3, 1)])).toBeGreaterThan(1e-3);
    expect(Math.abs(c[osaIndex(2, 2)])).toBeGreaterThan(1e-3);
    expect(Math.abs(c[osaIndex(1, 1)])).toBeGreaterThan(1e-3);
  });

  it('Seidel aperture scaling R⁴, R³, R², R², R in physical mode', () => {
    const keys: [string, number][] = [['W040', 4], ['W131', 3], ['W222', 2], ['W220', 2], ['W311', 1]];
    for (const [key, p] of keys) {
      const cfg = defaultConfig();
      cfg.apertureMode = 'physical';
      cfg.field = { hx: 0, hy: 1 };
      cfg.classical = { [key]: 0.3 };
      cfg.system.apertureKind = 'EPD';
      cfg.referenceEPD = 10;
      const peak = (D: number) => { cfg.system.apertureValue = D; const m = buildModel(cfg); return m.W(0, 1); };
      expect(peak(5) / peak(10)).toBeCloseTo(0.5 ** p, 10);
    }
  });
});

describe('Diffraction', () => {
  it('PSF has unit energy (FFT and MFT)', () => {
    const { cp, r } = psfOf((x) => 0.1 * x * x);
    let s = 0;
    for (const v of r.psf) s += v * r.dx * r.dx;
    expect(s).toBeCloseTo(1, 10);
    const lambda = 0.5, na = 0.25;
    const dx = lambda / na / 8;
    const z = psfMFT(cp, lambda, na, 256, dx);
    let sz = 0;
    for (const v of z) sz += v * dx * dx;
    expect(sz).toBeGreaterThan(0.97); // 16 λ/NA window holds > 97 % of the energy
    expect(sz).toBeLessThan(1.0001);
  });

  it('diffraction-limited PSF matches the Airy pattern', () => {
    const lambda = 0.5, na = 0.25;
    const { cp, r } = psfOf(flat, lambda, na, 256, 2);
    const dx = (0.61 * lambda) / na / 40;
    const z = psfMFT(cp, lambda, na, 121, dx);
    const peak = z[60 * 121 + 60];
    let maxErr = 0;
    for (let j = 0; j < 121; j++) {
      const x = (j - 60) * dx;
      const v = (2 * Math.PI * na * x) / lambda;
      maxErr = Math.max(maxErr, Math.abs(z[60 * 121 + j] / peak - airy(v)));
    }
    expect(maxErr).toBeLessThan(2e-3);
    // peak of the ideal PSF equals π (NA/λ)² for a unit-energy Airy disk (area normalization)
    expect(r.peakIdeal / (Math.PI * (na / lambda) ** 2)).toBeCloseTo(1, 2);
  });

  it('FWHM scales with λ and 1/NA', () => {
    const w = (lambda: number, na: number) => {
      const { cp } = psfOf(flat, lambda, na, 128, 2);
      const dx = lambda / na / 64;
      const z = psfMFT(cp, lambda, na, 129, dx);
      return fwhm(z.subarray(64 * 129, 65 * 129), dx);
    };
    const base = w(0.5, 0.25);
    expect(base / (0.5145 * 0.5 / 0.25)).toBeCloseTo(1, 2);
    expect(w(1.0, 0.25) / base).toBeCloseTo(2, 3);
    expect(w(0.5, 0.5) / base).toBeCloseTo(0.5, 3);
  });

  it('diffraction-limited MTF matches the analytic circular-pupil MTF', () => {
    const lambda = 0.5, na = 0.25;
    const { r } = psfOf(flat, lambda, na, 256, 2);
    const o = otfFromPsf(r, lambda, na);
    const cut = mtfCut(o, 0, 51);
    let maxErr = 0;
    for (let i = 0; i < 51; i++) maxErr = Math.max(maxErr, Math.abs(cut.v[i] - mtfDiffractionLimited(cut.f[i] / o.cutoff)));
    expect(maxErr).toBeLessThan(0.012);
  });

  it('Strehl ratio: exact for defocus and close to Maréchal for small aberrations', () => {
    const lambda = 0.5;
    const W020 = 0.25 * lambda;
    const { cp, r } = psfOf((x, y) => W020 * (x * x + y * y), lambda, 0.25, 256, 2);
    const s = refinePeak(cp, r, lambda, 0.25).peak / r.peakIdeal;
    const a = (2 * Math.PI * W020) / lambda;
    expect(s).toBeCloseTo((Math.sin(a / 2) / (a / 2)) ** 2, 3);
    // Z(4,0) normalized with 0.05 waves RMS: Strehl ≈ exp(-(2πσ)²)
    const sig = 0.05 * lambda;
    const r2 = psfOf((x, y) => sig * zernike(4, 0, Math.hypot(x, y), Math.atan2(y, x)), lambda, 0.25, 256, 2);
    const s2 = refinePeak(r2.cp, r2.r, lambda, 0.25).peak / r2.r.peakIdeal;
    expect(Math.abs(s2 - Math.exp(-((2 * Math.PI * 0.05) ** 2)))).toBeLessThan(0.01);
  });

  it('PSF symmetries: coma mirror-symmetric about the meridional plane; even aberrations give W and −W the same PSF', () => {
    const lambda = 0.5, na = 0.25;
    const coma = (x: number, y: number) => 0.4 * evalClassical({ W131: 1 }, x, y, 0, 1);
    const { r } = psfOf(coma, lambda, na, 128, 2);
    const M = r.m;
    let asym = 0, tot = 0;
    for (let i = 1; i < M; i++) for (let j = 1; j < M; j++) {
      asym += Math.abs(r.psf[i * M + j] - r.psf[i * M + (M - j)]); tot += r.psf[i * M + j];
    }
    expect(asym / tot).toBeLessThan(1e-9);
    const astig = (x: number, y: number) => 0.3 * (x * x - y * y) + 0.2 * (x * x + y * y) ** 2;
    const p1 = psfOf(astig, lambda, na, 128, 2).r.psf, p2 = psfOf((x, y) => -astig(x, y), lambda, na, 128, 2).r.psf;
    let d = 0, s = 0;
    for (let i = 0; i < p1.length; i++) { d += Math.abs(p1[i] - p2[i]); s += p1[i]; }
    expect(d / s).toBeLessThan(1e-9);
  });

  it('tilt moves the diffraction PSF exactly where the geometric ray aberration says (ε = −∇W/NA)', () => {
    const lambda = 0.5, na = 0.25, a = 0.75; // W = a·x µm
    const { cp, r } = psfOf((x) => a * x, lambda, na, 128, 4);
    const pk = refinePeak(cp, r, lambda, na);
    expect(pk.x).toBeCloseTo(-a / na, 2);
    expect(Math.abs(pk.y)).toBeLessThan(0.01);
  });

  it('through-focus axial intensity follows sinc²(u/4) at low NA', () => {
    const lambda = 0.5, na = 0.1, n = 1;
    const N = 128;
    const g = samplePupil({ W: flat, A: circ }, N);
    const zs = [-20, -10, -5, 0, 5, 10, 20];
    const opdAt = (z: number) => {
      const o = new Float64Array(N * N);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) o[i * N + j] = defocusOPD(z, g.coords[i] ** 2 + g.coords[j] ** 2, na, n);
      return o;
    };
    const xz = axialSection(g.amp, N, g.coords, opdAt, lambda, na, zs, 1, 0.01);
    const i0 = xz[3];
    zs.forEach((z, k) => {
      const u = (2 * Math.PI / lambda) * na * na * z / n;
      const expected = u === 0 ? 1 : (Math.sin(u / 4) / (u / 4)) ** 2;
      expect(Math.abs(xz[k] / i0 - expected)).toBeLessThan(0.01);
    });
  });

  it('Strehl converges with increasing pupil sampling', () => {
    const lambda = 0.5;
    const W = (x: number, y: number) => 0.15 * evalClassical({ W131: 1, W222: 0.6 }, x, y, 0, 1) * 1;
    const s = [32, 64, 128, 256].map((N) => { const { cp, r } = psfOf(W, lambda, 0.25, N, 2); return refinePeak(cp, r, lambda, 0.25).peak / r.peakIdeal; });
    const d1 = Math.abs(s[1] - s[0]), d2 = Math.abs(s[2] - s[1]), d3 = Math.abs(s[3] - s[2]);
    expect(d2).toBeLessThan(d1);
    expect(d3).toBeLessThan(d2);
    expect(d3).toBeLessThan(2e-3);
  });

  it('image convolution conserves total intensity', () => {
    const img = { w: 64, h: 64, data: new Float32Array(64 * 64) };
    img.data[32 * 64 + 32] = 10;
    const k = new Float64Array(9 * 9).fill(1 / 81);
    const out = convolve(img, k, 9);
    const sIn = img.data.reduce((a, b) => a + b, 0), sOut = out.data.reduce((a, b) => a + b, 0);
    expect(sOut / sIn).toBeCloseTo(1, 4);
  });
});

describe('Paraxial optics', () => {
  it('f/# and NA relations', () => {
    const s = { ...defaultSystem(), focalLength: 100, apertureKind: 'fnum' as const, apertureValue: 2 };
    const apl = solveSystem({ ...s, principal: 'aplanatic' });
    expect(apl.epDiameter).toBeCloseTo(50, 10);
    expect(apl.naImage).toBeCloseTo(1 / (2 * 2), 10);
    const thin = solveSystem({ ...s, principal: 'thinPlane' });
    expect(thin.naImage).toBeCloseTo(Math.sin(Math.atan(1 / 4)), 10);
  });

  it('finite conjugate: lens equation, magnification and the sine condition', () => {
    const s = { ...defaultSystem(), conjugate: 'finite' as const, focalLength: 50, objectDistance: 75, apertureKind: 'EPD' as const, apertureValue: 10 };
    const r = solveSystem(s);
    expect(r.imageDistance).toBeCloseTo(150, 10);
    expect(r.magnification).toBeCloseTo(-2, 10);
    expect(r.naObject / r.naImage).toBeCloseTo(2, 6);
    expect(r.workingFNumber).toBeCloseTo(150 / 10, 10);
  });

  it('stop behind the lens produces an entrance pupil image in object space', () => {
    const r = solveSystem({ ...defaultSystem(), stopPosition: 20, focalLength: 50, apertureKind: 'EPD', apertureValue: 10 });
    // stop at +20 imaged backward: virtual EP at -(1/(1/50 - 1/20))... check lens equation consistency
    expect(r.epPosition).toBeCloseTo(-1 / (1 / 50 + 1 / -20), 8);
  });
});

describe('Pupil bases', () => {
  it('standard Zernikes are not orthogonal on an annulus; Gram–Schmidt restores orthonormality', () => {
    const N = 96;
    const p = makePupil({ ...defaultPupil(), shape: 'annular', obscuration: 0.5 });
    const g = samplePupil({ W: flat, A: p.amplitude }, N);
    const b = sampleZernikes(N, g.coords, g.amp, 4);
    const G = gramMatrix(b);
    const K = b.modes.length;
    let off = 0;
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) if (i !== j) off = Math.max(off, Math.abs(G[i * K + j]));
    expect(off).toBeGreaterThan(0.3);
    const { Q } = gramSchmidt(b);
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
      let s = 0;
      for (let k = 0; k < b.w.length; k++) s += b.w[k] * Q[i][k] * Q[j][k];
      expect(Math.abs(s - (i === j ? 1 : 0))).toBeLessThan(1e-9);
    }
    // least-squares recovers coefficients on the annulus
    const data = new Float64Array(b.w.length);
    for (let k = 0; k < data.length; k++) data[k] = 0.3 * b.cols[4][k] - 0.1 * b.cols[12][k];
    const fit = fitBasis(b, data);
    expect(fit.coeffs[4]).toBeCloseTo(0.3, 8);
    expect(fit.coeffs[12]).toBeCloseTo(-0.1, 8);
    expect(gather(b, g.amp).length).toBe(b.w.length);
  });
});

describe('Bundle', () => {
  it('computes a consistent bundle for an aberrated configuration', () => {
    const cfg = defaultConfig();
    cfg.classical.W040 = 0.1;
    cfg.sampling.pupilN = 64;
    const b = computeBundle(cfg);
    expect(b.metrics.strehl).toBeGreaterThan(0);
    expect(b.metrics.strehl).toBeLessThan(1);
    // exact Zernike projection: Z(4,0) normalized coefficient of W040 ρ⁴ is W040/(6√5)
    expect(b.zfit.coeffs[12]).toBeCloseTo(0.1 / 6 / Math.sqrt(5), 10);
    expect(b.mtf.T[0]).toBeCloseTo(1, 6);
  });
});
