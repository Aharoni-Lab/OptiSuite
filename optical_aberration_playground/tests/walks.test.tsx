// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import * as sheets from '../src/learn/walks/sheets';
import { TargetsWalk } from '../src/learn/walks/targets';
import { balancedRms, chain, comaPoint, diskMean, entrancePupil, imageAt, imageBox, nArrows, phaseContrast, pixelEvents, pvRms, SLICE, sliceIntensity, strehl, through, traceThin, waveRay, yAt } from '../src/learn/walks/logic';
import { arrayFactor } from '../src/learn/diffractionLogic';
import { balanceFifth, bestDefocus, rmsEven } from '../src/learn/correctingLogic';
import { zfun } from '../src/learn/maps';
import { AP, ApertureWalk, DepthWalk, PlanesWalk } from '../src/learn/walks/pupils';
import { KOEHLER, KohlerWalk, PhaseContrastWalk, PinholeWalk, PulseWalk } from '../src/learn/walks/micro';
import * as waves from '../src/learn/walks/waves';
import * as aber from '../src/learn/walks/aberrations';
import * as img from '../src/learn/walks/imaging';
import { EVENT_SIGNAL, EventWalk, MAG, MagnificationWalk } from '../src/learn/walks/more';
import { TRY_IDS } from '../src/learn/walks/tries';
import { SECTIONS } from '../src/learn/sections';

describe('physics of the guided lessons', () => {
  it('image depth of a box is the product of the magnifications of its two faces, close to m²', () => {
    const b = imageBox(MAG.f, 1.5 * MAG.f, MAG.d);
    expect(b.m).toBeCloseTo(2, 9);
    expect(b.depth).toBeCloseTo(b.mNear * b.mFar, 9);
    expect(Math.abs(b.depth / b.m ** 2 - 1)).toBeLessThan(0.1);
  });
  it('an event pixel sends ln(ratio)/C events, the same up and down, whatever the brightness', () => {
    const ev = pixelEvents(EVENT_SIGNAL, 0.25);
    expect(ev.filter((e) => e.on).length).toBe(Math.floor(Math.log(2.2) / 0.25));
    expect(ev.filter((e) => !e.on).length).toBe(3);
    expect(pixelEvents(EVENT_SIGNAL.map((v) => v + 5), 0.25)).toHaveLength(ev.length);
    expect(pixelEvents(new Array(50).fill(1), 0.1)).toHaveLength(0);
  });
  it('every "Try this" list belongs to a section that exists', () => {
    const ids = new Set(Object.values(SECTIONS).flat().map((x) => x[0]));
    expect(TRY_IDS.filter((id) => !ids.has(id))).toEqual([]);
  });
  it('a perfect wave focuses every ray, and a real one follows ε = R·dW/ds', () => {
    const F: [number, number] = [500, 135], R = 390, a0 = 0.27;
    for (const r of [-1, -0.4, 0.3, 1]) expect(waveRay(F, R, a0, () => 5, r).hit).toBeCloseTo(135, 3);
    for (const id of ['defocus', 'spherical', 'coma'] as const) for (const r of [-0.8, 0.5]) {
      const w = (q: number) => 0.01 * SLICE[id](q), d = (w(r + 1e-3) - w(r - 1e-3)) / 2e-3 / a0;
      const miss = waveRay(F, R, a0, w, r).hit - 135;
      expect(Math.abs(miss) / Math.abs(d / Math.cos(r * a0))).toBeCloseTo(1, 1);
    }
    // coma: every ray misses on the same side; spherical: opposite sides
    const hit = (id: 'coma' | 'spherical', r: number) => waveRay(F, R, a0, (q) => SLICE[id](q), r).hit - 135;
    expect(Math.sign(hit('coma', 1))).toBe(Math.sign(hit('coma', -1)));
    expect(Math.sign(hit('spherical', 1))).toBe(-Math.sign(hit('spherical', -1)));
  });
  it('PV and RMS: defocus has PV/RMS = √12 and λ/4 of it gives a Strehl ratio near 0.8', () => {
    const v = pvRms((r) => r * r);
    expect(v.pv / v.rms).toBeCloseTo(Math.sqrt(12), 2);
    expect(strehl(v.rms / 4)).toBeCloseTo(0.81, 2);
    expect(strehl(pvRms((r) => Math.exp(-((r / 0.12) ** 2))).rms / 4)).toBeGreaterThan(0.97);
  });
  it('arrows reproduce the grating array factor, and the first dark place of a slit is at λ/(2NA)', () => {
    for (const N of [2, 6, 12]) for (const p of [0.1, 0.37, 1, 1.08]) expect(nArrows(N, p)).toBeCloseTo(arrayFactor(p, 1, N, 1) , 6);
    expect(nArrows(6, 1 + 1 / 6)).toBeCloseTo(0, 9);
    expect(chain([0, 0.5])[2][0]).toBeCloseTo(0, 9);
    expect(sliceIntensity(1)).toBeLessThan(1e-3);
    expect(sliceIntensity(0.5)).toBeCloseTo((2 / Math.PI) ** 2, 2);
    expect(sliceIntensity(0)).toBeCloseTo(1, 9);
    expect(sliceIntensity(0, (r) => 0.5 * r * r)).toBeLessThan(0.9);
  });
  it('entrance pupil: a ray aimed at its edge grazes the edge of the stop', () => {
    const ep = entrancePupil(AP.f, AP.d), r = 34, O = AP.lens - AP.s;
    const p = traceThin([{ x: AP.lens, f: AP.f }], O, 0, (r * ep.m) / (AP.s + ep.behind), AP.lens + imageAt(AP.f, AP.s));
    expect(yAt(p, AP.lens + AP.d)).toBeCloseTo(r, 9);
    expect(p[p.length - 1][1]).toBeCloseTo(0, 9);
    const chief = traceThin([{ x: AP.lens, f: AP.f }], O, 45, -45 / (AP.s + ep.behind), AP.lens + AP.d);
    expect(chief[chief.length - 1][1]).toBeCloseTo(0, 9);
  });
  it('Köhler: the lamp is imaged on the aperture diaphragm, the field diaphragm on the sample', () => {
    const K = KOEHLER, L = [K.collector, K.condenser];
    const hits = [-0.3, 0, 0.3].map((u) => yAt(traceThin(L, K.lamp, 9, u, 600), K.aperture));
    expect(hits[0]).toBeCloseTo(hits[2], 6);
    const slopes = [-0.3, 0.3].map((u) => { const p = traceThin(L, K.lamp, 9, u, 600), n = p.length; return (p[n - 1][1] - p[n - 2][1]) / (p[n - 1][0] - p[n - 2][0]); });
    expect(slopes[0]).toBeCloseTo(slopes[1], 6);
    const s = [-0.3, 0.3].map((u) => traceThin([K.condenser], K.field, 10, u, K.sample).at(-1)![1]);
    expect(s[0]).toBeCloseTo(s[1], 6);
  });
  it('coma rings are circles of radius ρ² centered at 2ρ², inside a 60° wedge', () => {
    for (const r of [0.4, 1]) for (const t of [0.2, 1.7, 4]) { const [x, y] = comaPoint(r, t); expect(Math.hypot(x, y - 2 * r * r)).toBeCloseTo(r * r, 9); expect(Math.abs(Math.atan2(x, y))).toBeLessThanOrEqual(Math.PI / 6 + 1e-9); }
  });
  it('balancing: the RMS of ρ⁴ − cρ² agrees with the correcting chapter and is least at c = 1', () => {
    for (const c of [0, 0.5, 1, 1.6]) expect(balancedRms(c)).toBeCloseTo(rmsEven([-c, 1]), 9);
    expect(balancedRms(0) / balancedRms(1)).toBeCloseTo(4, 1);
    expect(bestDefocus(1)).toBeCloseTo(-1, 9);
    expect(balanceFifth(1)).toBeTruthy();
  });
  it('overlap: normalized modes average to 1 with themselves and 0 with others; plain powers do not', () => {
    const N = (n: number, m: number) => zfun(n, m, 'normalized');
    expect(diskMean((r, t) => N(3, 1)(r, t) ** 2)).toBeCloseTo(1, 2);
    expect(diskMean((r, t) => N(3, 1)(r, t) * N(1, 1)(r, t))).toBeCloseTo(0, 2);
    expect(diskMean((r) => 9 * r ** 6)).toBeCloseTo(9 / 4, 2);
  });
  it('phase contrast: invisible without the ring, visible with it, stronger when the direct light is dimmed', () => {
    expect(phaseContrast(0.5, 0).contrast).toBeCloseTo(0, 9);
    const full = phaseContrast(0.2, Math.PI / 2).contrast, dim = phaseContrast(0.2, Math.PI / 2, 0.5).contrast;
    expect(full).toBeGreaterThan(0.3); expect(dim).toBeGreaterThan(full);
  });
  it('pinhole: everything in focus passes, spread light by area', () => { expect(through(5, 3)).toBe(1); expect(through(5, 10)).toBeCloseTo(0.25, 9); });
});

describe('every guided lesson runs through all its steps', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
    HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: (_, k) => (k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => undefined), set: () => true })) as never;
  });
  afterEach(cleanup);
  const all: Record<string, () => React.JSX.Element> = { ApertureWalk, DepthWalk, PlanesWalk, KohlerWalk, PhaseContrastWalk, PinholeWalk, PulseWalk, EventWalk, MagnificationWalk, TargetsWalk, ...(sheets as object), ...(waves as object), ...(aber as object), ...(img as object) } as never;
  for (const [name, W] of Object.entries(all)) it(name, () => {
    const { container, getAllByRole } = render(<W />);
    const steps = container.querySelectorAll('.wk-dots button').length;
    expect(steps).toBeGreaterThanOrEqual(5);
    for (let k = 0; k < steps; k++) {
      fireEvent.click(container.querySelectorAll('.wk-dots button')[k]);
      expect(container.querySelector('.wk-n')!.textContent).toBe(String(k + 1));
      container.querySelectorAll('.wk-ctl input[type=range]').forEach((r) => { for (const v of [(r as HTMLInputElement).max, (r as HTMLInputElement).min]) { fireEvent.change(r, { target: { value: v } }); expect(container.querySelector('.wk')!.innerHTML, `${name} step ${k + 1}`).not.toMatch(/NaN|Infinity|undefined/); } });
      const o = container.querySelectorAll('.wk-opts button'); if (o.length) { fireEvent.click(o[0]); expect(container.querySelector('.wk-ask p')).toBeTruthy(); }
      expect(container.querySelector('.wk')!.innerHTML, `${name} step ${k + 1}`).not.toMatch(/NaN|Infinity|undefined/);
    }
    expect(getAllByRole('button').some((b) => b.textContent!.includes('Start again'))).toBe(true);
  });
});
