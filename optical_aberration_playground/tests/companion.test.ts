/** Learning companion explanations and the order-counting visualization, checked against the engine. */
import { describe, it, expect } from 'vitest';
import { computeBundle } from '../src/engine/compute';
import { defaultConfig, type OpticalConfig } from '../src/engine/config';
import { changedInputs, dominantMode, explainChange, explainState, type Snap } from '../src/learn/companionLogic';
import { orderCounts } from '../src/learn/OrderCounter';
import { seidelRows } from '../src/learn/data';

function snap(cfg: OpticalConfig): Snap {
  const c = structuredClone(cfg);
  c.sampling = { ...c.sampling, pupilN: 64, psfN: 64 };
  const b = computeBundle(c);
  expect(JSON.parse(b.cfgKey)).toEqual(c);
  return { cfg: c, m: b.metrics, z: b.zfit.coeffs, epd: b.sys.epDiameter };
}
const base = () => {
  const c = defaultConfig('A');
  c.classical.W040 = 0.05; c.classical.W131 = 0.06;
  c.field = { hx: 0, hy: 0.5 };
  return c;
};

describe('order counting', () => {
  it('all Seidel terms have degree 4 and ray order 3, but Zernike n = 4, 3, 2, 2, 1', () => {
    const c = orderCounts();
    expect(c.map((x) => x.degree)).toEqual([4, 4, 4, 4, 4]);
    expect(c.map((x) => x.rayOrder)).toEqual([3, 3, 3, 3, 3]);
    expect(c.map((x) => x.zernikeN)).toEqual([4, 3, 2, 2, 1]);
  });
  it('the Zernike count equals the highest radial order in the exact decomposition', () => {
    const rows = seidelRows();
    orderCounts(rows).forEach((c, i) => expect(c.zernikeN).toBe(Math.max(...rows[i].zernikeTerms.map((z) => z.n))));
    orderCounts(rows).forEach((c, i) => expect(c.zernikeM).toBe(Math.max(...rows[i].zernikeTerms.map((z) => Math.abs(z.m)))));
  });
});

describe('learning companion', () => {
  it('detects which inputs changed', () => {
    const a = base(), b = structuredClone(a);
    b.system.apertureValue = 2; b.classical.W131 = 0.1; b.display.psfLog = true;
    expect(changedInputs(a, b)).toEqual(['aperture', 'classical:W131', 'display']);
    expect(changedInputs(a, structuredClone(a))).toEqual([]);
  });

  it('normalized aperture change: NA doubles, Airy halves, Strehl and MTF at the marked fraction unchanged', () => {
    const a = base(), b = structuredClone(a);
    b.system.apertureValue = 2; // f/4 → f/2
    const sa = snap(a), sb = snap(b);
    expect(sb.m.na / sa.m.na).toBeCloseTo(2, 6);
    expect(sb.m.strehl).toBeCloseTo(sa.m.strehl, 3);
    expect(sb.m.mtfT).toBeCloseTo(sa.m.mtfT, 3);
    const e = explainChange(sa, sb)!;
    expect(e.title).toContain('aperture');
    expect(e.changed.map((r) => r.label)).toEqual(expect.arrayContaining(['image-side NA′', 'Airy radius 0.61λ/NA′', 'MTF cutoff 2NA′/λ']));
    expect(e.unchanged).toEqual(expect.arrayContaining(['Strehl ratio', 'RMS wavefront error (tilt removed)', 'MTF at the marked frequency (T)']));
    expect(e.why.join(' ')).toContain('normalized');
    expect(e.links.some((l) => l.chapter === 'apertures')).toBe(true);
  });

  it('physical aperture change: aberrations grow as s^l and Strehl drops', () => {
    const a = base(); a.apertureMode = 'physical'; a.referenceEPD = 12.5;
    const b = structuredClone(a); b.system.apertureValue = 2;
    const sa = snap(a), sb = snap(b);
    expect(sb.epd / sa.epd).toBeCloseTo(2, 6);
    expect(sb.m.strehl).toBeLessThan(sa.m.strehl);
    const e = explainChange(sa, sb)!;
    const txt = e.why.join(' ');
    expect(txt).toContain('physical');
    expect(txt).toContain('W040 ×s⁴ = ×16');
    expect(txt).toContain('W131 ×s³ = ×8');
    expect(e.changed.map((r) => r.label)).toContain('Strehl ratio');
  });

  it('field change scales each term by its field power; spherical aberration does not move', () => {
    const a = base(), b = structuredClone(a); b.field = { hx: 0, hy: 1 };
    const e = explainChange(snap(a), snap(b))!;
    const txt = e.why.join(' ');
    expect(txt).toContain('coma (W131, H¹): ×2');
    expect(txt).toMatch(/spherical[^;]*unchanged/);
  });

  it('a field-dependent term changed on axis has no effect, and says so', () => {
    const a = base(); a.field = { hx: 0, hy: 0 };
    const b = structuredClone(a); b.classical.W222 = 0.2;
    const sa = snap(a), sb = snap(b);
    expect(sb.m.strehl).toBeCloseTo(sa.m.strehl, 6);
    expect(explainChange(sa, sb)!.why.join(' ')).toContain('no effect here');
  });

  it('wavelength change: OPD fixed in µm, so waves and Strehl change; Airy radius scales with λ', () => {
    const a = base(), b = structuredClone(a); b.wavelength = 0.65;
    const sa = snap(a), sb = snap(b);
    expect(sb.m.airyRadius / sa.m.airyRadius).toBeCloseTo(0.65 / 0.55, 6);
    expect(sb.m.strehl).toBeGreaterThan(sa.m.strehl);
    expect(explainChange(sa, sb)!.why.join(' ')).toContain('stay fixed');
  });

  it('tilt-only changes leave the Strehl ratio alone', () => {
    const a = base(), b = structuredClone(a); b.classical.W111 = 0.3;
    const sa = snap(a), sb = snap(b);
    expect(sb.m.strehl).toBeCloseTo(sa.m.strehl, 3);
    expect(explainChange(sa, sb)!.why.join(' ')).toContain('tilt');
  });

  it('state explanation classifies the regime from the computed Strehl ratio', () => {
    const perfect = defaultConfig('A');
    expect(explainState(snap(perfect)).verdict).toContain('Diffraction-limited');
    const bad = base(); bad.classical.W040 = 1.2;
    const s = snap(bad);
    expect(s.m.strehl).toBeLessThan(0.3);
    const st = explainState(s);
    expect(st.verdict).toContain('Strongly aberrated');
    expect(st.lines.find((l) => l.label === 'Approximation check')!.text).toContain('only reliable');
    expect(st.lines.map((l) => l.text).join(' ')).not.toMatch(/NaN|undefined|—/);
  });

  it('dominant mode ignores piston and tilt', () => {
    const z = new Float64Array(15); z[1] = 5; z[7] = 0.2; z[12] = 0.1;
    expect(dominantMode(z)!.j).toBe(7);
  });

  it('switching configuration is reported, not diffed', () => {
    const a = base(), b = defaultConfig('B');
    expect(explainChange(snap(a), snap(b))!.title).toContain('configuration B');
  });
});
