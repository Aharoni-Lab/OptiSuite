// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import * as M from '../src/learn/targets/model';
import { CARDS, FAULTS, QUESTIONS, SEES } from '../src/learn/targets/data';
import { FaultGame, SeesTable, TargetCards, TargetChooser, TargetLab } from '../src/learn/targets/labs';

const S = (fault: M.FaultId = 'none', amt = 0, na = 0.25): M.Scope => ({ na, fault, amt });
const def = (f: M.FaultId) => S(f, FAULTS.find((x) => x.id === f)!.amt);
const usaf = (s: M.Scope) => M.readUsaf(M.photograph('usaf', s), s);

describe('test targets: the simulated microscope', () => {
  it('USAF elements follow the standard: 2^(G + (E − 1)/6), 228 lp/mm for 7-6, 645 for 9-3', () => {
    expect(M.usafFreq(0, 1)).toBe(1); expect(M.usafFreq(7, 6)).toBeCloseTo(228.1, 1); expect(M.usafFreq(9, 3)).toBeCloseTo(645.1, 1);
    for (const q of M.USAF) expect(q.b * 2 * q.f).toBeCloseTo(1000, 6);
    expect(M.USAF).toHaveLength(12); for (const q of M.USAF) { expect(Math.abs(q.x)).toBeLessThan(M.HALF); expect(q.x + 12 * q.b).toBeLessThan(M.HALF); expect(q.y + 5 * q.b).toBeLessThan(M.HALF); }
  });
  it('the MTF of the perfect lens is the textbook curve, and ends at 2 NA/λ', () => {
    for (const na of [0.12, 0.25]) for (const x of [0.2, 0.5, 0.8]) expect(Math.abs(M.trueMtf(S('none', 0, na), x * M.cutoff(na), 'x') - (2 / Math.PI) * (Math.acos(x) - x * Math.sqrt(1 - x * x)))).toBeLessThan(0.02);
    expect(M.trueMtf(S(), 1.02 * M.cutoff(0.25), 'x')).toBeLessThan(0.002);
  });
  it('the slanted edge and the star each give back the true MTF, with and without a fault', () => {
    for (const s of [S(), S('defocus', 0.4), S('astig', 0.4), S('coma', 0.3)]) {
      const e = M.readEdge(M.photograph('edge', s)), t = M.readStar(M.photograph('star', s));
      for (const f of [300, 500, 700]) { expect(e.m[f / 20]).toBeCloseTo(M.trueMtf(s, f, 'x'), 1); expect(Math.abs(e.m[f / 20] - M.trueMtf(s, f, 'x'))).toBeLessThan(0.015); expect(Math.abs(t.x[(f - 200) / 20] - M.trueMtf(s, f, 'x'))).toBeLessThan(0.02); expect(Math.abs(t.y[(f - 200) / 20] - M.trueMtf(s, f, 'y'))).toBeLessThan(0.05); }
    }
  });
  it('bars are square waves: their contrast lies above the MTF well inside the band', () => { for (const b of usaf(S()).bars.filter((q) => q.f < 520)) expect(b.cx).toBeGreaterThan(M.trueMtf(S(), b.f, 'x')); });
  it('a higher NA lets you count finer bars', () => { const f = [0.12, 0.18, 0.25].map((na) => usaf(S('none', 0, na)).x?.f ?? 0); expect(f[1]).toBeGreaterThan(f[0]); expect(f[2]).toBeGreaterThan(f[1]); });
  it('the grid measures distortion of either sign and the pixel size; the ruler agrees when there is no distortion', () => {
    for (const d of [-0.08, -0.03, 0, 0.05, 0.08]) { const s = S('distortion', d), g = M.readGrid(M.photograph('grid', s), s); expect(g.edge).toBeCloseTo(d, 2); expect(g.pixel).toBeCloseTo(M.DX, 3); }
    for (const n of [1, 3, 5]) { const s = S('pixels', n); expect(M.readGrid(M.photograph('grid', s), s).pixel).toBeCloseTo(n * M.DX, 2); expect(M.readRuler(M.photograph('ruler', s), s).pixel).toBeCloseTo(n * M.DX, 1); }
  });
  it('a point image has the width of the Airy disk (bead size included)', () => { const b = M.readBeads(M.photograph('beads', S()), S()).center, airy = (0.514 * M.LAMBDA) / 0.25; expect(b.x).toBeGreaterThan(airy); expect(b.x).toBeLessThan(1.1 * airy); expect(b.y).toBeCloseTo(b.x, 2); });
  it('distortion has an exact inverse', () => { const s = S('distortion', 0.08), [x, y] = M.forward(s, 20, -12); expect(Math.hypot(x, y)).toBeGreaterThan(Math.hypot(20, 12)); expect(x / y).toBeCloseTo(20 / -12, 9); expect(Math.hypot(...M.forward(s, M.HALF, 0)) / M.HALF - 1).toBeCloseTo(0.08, 9); });
});

describe('what each slide can and cannot show agrees with the simulation', () => {
  const star = (s: M.Scope) => { const r = M.readStar(M.photograph('star', s)); return { x: r.x[10], y: r.y[10] }; }; // 400 lp/mm
  const ring = (s: M.Scope) => { const r = M.readCircles(M.photograph('circles', s)); return { x: r[0], y: r[9] }; };
  it('distortion: only the grid gives a number; star, edge and point widths do not change', () => {
    const d = def('distortion'), a = star(S()), b = star(d);
    expect(b.x).toBeCloseTo(a.x, 2);
    expect(M.readBeads(M.photograph('beads', d), d).corner.x).toBeCloseTo(M.readBeads(M.photograph('beads', S()), S()).corner.x, 1);
    expect(M.readEdge(M.photograph('edge', d)).m[20]).toBeCloseTo(M.readEdge(M.photograph('edge', S())).m[20], 1);
    const r = M.readRuler(M.photograph('ruler', d), d); expect(r.outer / r.middle).toBeLessThan(0.95);
  });
  it('astigmatism: star, circles, USAF and points differ between directions; one edge cannot', () => {
    const s = def('astig'), u = usaf(s), b = M.readBeads(M.photograph('beads', s), s).center;
    expect(star(s).y).toBeGreaterThan(2 * star(s).x); expect(ring(s).y).toBeGreaterThan(1.8 * ring(s).x);
    expect(u.y!.f).toBeGreaterThan(1.5 * (u.x?.f ?? 256)); expect(b.x).toBeGreaterThan(1.3 * b.y);
  });
  it('defocus is the same in all directions', () => { const s = def('defocus'); expect(star(s).x).toBeCloseTo(star(s).y, 2); expect(ring(s).x).toBeCloseTo(ring(s).y, 2); expect(star(s).x).toBeLessThan(0.7 * star(S()).x); });
  it('soft corners: Ronchi and points see them, the edge in the middle does not', () => {
    const s = def('corners'), r = M.readRonchi(M.photograph('ronchi', s, 200), 200), b = M.readBeads(M.photograph('beads', s), s);
    expect(r[0]).toBeLessThan(0.7 * r[4]); expect(b.corner.peak).toBeLessThan(0.4 * b.center.peak);
    expect(M.readEdge(M.photograph('edge', s)).m[20]).toBeGreaterThan(0.9 * M.trueMtf(S(), 400, 'x'));
  });
  it('large pixels lower the edge and star curves but not the grid', () => { const s = def('pixels'), g = M.readGrid(M.photograph('grid', s), s); expect(M.readEdge(M.photograph('edge', s)).m[20]).toBeLessThan(0.75 * M.trueMtf(S(), 400, 'x')); expect(star(s).x).toBeLessThan(0.75 * star(S()).x); expect(Math.abs(g.edge)).toBeLessThan(0.01); });
  it('the Richardson slide still shows 125 nm lines at NA 1.4 but not at NA 0.6', () => { const c = (na: number) => M.readRichardson(M.photograph('richardson', S('none', 0, na / M.RICH)), S('none', 0, na / M.RICH)); expect(c(1.4)[3].c).toBeGreaterThan(M.SEEN); expect(c(1.4)[4].c).toBeGreaterThan(0.1); expect(c(0.6)[4].c).toBeLessThan(0.03); });
  it('every fault is clear on at least one slide, and each chooser answer uses a slide that shows it', () => {
    for (const f of FAULTS) if (f.id !== 'none') expect(CARDS.some((c) => SEES[c.id][f.id as 'coma'][0] === 'yes'), f.id).toBe(true);
    for (const q of QUESTIONS) if (q.fault && q.fault !== 'none' && q.id !== 'scale') { expect(SEES[q.best[0][0]][q.fault][0], q.id).toBe('yes'); if (q.miss) expect(SEES[q.miss][q.fault][0], q.id).not.toBe('yes'); }
  });
});

describe('test-target demos', () => {
  beforeAll(() => { globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never; HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: (_, k) => (k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => undefined), set: () => true })) as never; });
  afterEach(cleanup);
  const clean = (c: HTMLElement) => expect(c.innerHTML).not.toMatch(/NaN|Infinity|undefined/);
  it('the lab reads all nine slides under every fault', () => {
    const { container: c, getByText } = render(<TargetLab />);
    for (const f of FAULTS) { fireEvent.click(getByText(f.name)); for (let k = 0; k < 9; k++) { fireEvent.click(c.querySelectorAll('.tt-thumb')[k]); clean(c); expect(c.querySelectorAll('.tt-read .bx-facts dd').length).toBeGreaterThan(1); } }
    c.querySelectorAll('input[type=range]').forEach((r) => { for (const v of [(r as HTMLInputElement).max, (r as HTMLInputElement).min]) { fireEvent.change(r, { target: { value: v } }); clean(c); } });
  }, 30000);
  it('the chooser, cards and table render every entry', () => {
    const a = render(<TargetChooser />).container; for (let k = 0; k < QUESTIONS.length; k++) { fireEvent.click(a.querySelectorAll('.bx-chips button')[k]); a.querySelectorAll('.tt-best button').forEach((b) => fireEvent.click(b)); clean(a); expect(a.querySelectorAll('.tt-pair figure').length).toBe(4); }
    const b = render(<TargetCards />).container; b.querySelectorAll('.segmented button').forEach((x) => { fireEvent.click(x); clean(b); expect(b.querySelectorAll('.pro li').length).toBeGreaterThan(1); });
    expect(render(<SeesTable />).container.querySelectorAll('tbody tr').length).toBe(9);
  }, 30000);
  it('the game runs through seven microscopes and does not give the fault away before the answer', () => {
    const { container: c, getByText } = render(<FaultGame />);
    for (let k = 0; k < 7; k++) {
      const row = () => c.querySelectorAll('.tt-takes');
      expect((row()[1].querySelector('button') as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(row()[0].querySelectorAll('button')[k]); clean(c); expect(c.querySelector('[role=status]')).toBeNull(); expect(c.querySelector('.tt-right')).toBeNull();
      fireEvent.click(row()[1].querySelectorAll('button')[0]); expect(c.querySelectorAll('.tt-right').length).toBe(1);
      fireEvent.click(c.querySelector('[role=status] .btn')!);
    }
    getByText(/You found 1 of 7 faults with 7 photos/);
  }, 30000);
});
