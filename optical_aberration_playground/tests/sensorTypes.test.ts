// @vitest-environment jsdom
/** Chapter 11, other sensor types: CCD/CMOS readout, rolling shutter, event-camera pixel model, EMCCD SNR, ToF and polarization. */
import { describe, it, expect, afterEach } from 'vitest';
import { createElement } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import * as S from '../src/learn/sensorTypesLogic';

describe('CCD and CMOS readout', () => {
  const R = 5, C = 5;
  it('starts every packet at its own pixel and reads them all after R(C+1) steps', () => {
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) expect(S.ccdPacketPos(r, c, R, C, 0)).toEqual({ x: c, y: r, read: false });
    expect(S.ccdSteps(R, C)).toBe(30);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) expect(S.ccdPacketPos(r, c, R, C, 30).read).toBe(true);
  });
  it('moves the bottom row into the serial register first and reads the pixel next to the amplifier first', () => {
    expect(S.ccdPacketPos(R - 1, 2, R, C, 0, 0.5).y).toBeCloseTo(R - 0.5);
    expect(S.ccdPacketPos(R - 1, 2, R, C, 1)).toEqual({ x: 2, y: R, read: false });
    expect(S.ccdPacketPos(0, 2, R, C, 1).y).toBe(1); // the rows above shifted down too
    expect(S.ccdPacketPos(R - 1, C - 1, R, C, 2).read).toBe(true);
    expect(S.ccdPacketPos(R - 1, C - 2, R, C, 2).read).toBe(false);
    expect(S.ccdPacketPos(R - 1, 0, R, C, C + 1).read).toBe(true);
    expect(S.ccdPacketPos(R - 2, 0, R, C, C + 1).read).toBe(false);
  });
  it('counts read pixels consistently with the packet positions', () => {
    for (let s = 0; s <= S.ccdSteps(R, C) + 2; s++) {
      let n = 0;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (S.ccdPacketPos(r, c, R, C, s).read) n++;
      expect(S.ccdPixelsRead(R, C, s), `step ${s}`).toBe(n);
    }
  });
  it('reads CMOS a whole row per row time', () => {
    expect(S.cmosPixelsRead(R, C, 0)).toBe(0);
    expect(S.cmosPixelsRead(R, C, 2.5)).toBe(10);
    expect(S.cmosPixelsRead(R, C, 99)).toBe(25);
    // 2048×2048 through one 20 MHz CCD output vs 10 µs per row: 0.21 s vs 20 ms
    expect(S.ccdReadoutTime(2048, 2048, 20e6)).toBeCloseTo(0.2097, 3);
    expect(S.cmosReadoutTime(2048, 10e-6)).toBeCloseTo(0.02048, 6);
  });
});

describe('rolling shutter', () => {
  it('maps rows to successive exposure times, and a global shutter to one time', () => {
    expect(S.rowTime(0, 100, 0.02)).toBeCloseTo(0.0001);
    expect(S.rowTime(99, 100, 0.02)).toBeCloseTo(0.0199);
    for (let y = 1; y < 100; y++) expect(S.rowTime(y, 100, 0.02)).toBeGreaterThan(S.rowTime(y - 1, 100, 0.02));
    for (let y = 0; y < 100; y++) expect(S.rowTime(y, 100, 0, 1.5)).toBe(1.5);
    expect(S.rowTime(50, 100, 0.01, 2) - S.rowTime(49, 100, 0.01, 2)).toBeCloseTo(1e-4);
  });
  it('draws propeller blades that rotate with the angle', () => {
    expect(S.propellerCovered(0, 0, 0, 3)).toBe(true);
    expect(S.propellerCovered(0.8, 0, 0, 3)).toBe(true);
    expect(S.propellerCovered(-0.8, 0, 0, 3)).toBe(false); // 3 blades: none points along −x
    expect(S.propellerCovered(1.2, 0, 0, 3)).toBe(false);
    expect(S.propellerCovered(0, 0.8, Math.PI / 2, 3)).toBe(true);
    expect(S.propellerCovered(0.8 * Math.cos(2 * Math.PI / 3), 0.8 * Math.sin(2 * Math.PI / 3), 0, 3)).toBe(true);
    expect(S.propellerCovered(0.8 * Math.cos(Math.PI / 3), 0.8 * Math.sin(Math.PI / 3), 0, 3)).toBe(false);
  });
  it('gives the rotation and shear accumulated during the readout', () => {
    expect(S.rollingSkewDeg(10, 0.02)).toBeCloseTo(72);
    expect(S.rollingShear(2, 0.03)).toBeCloseTo(0.06);
  });
});

describe('event camera pixel', () => {
  const lin = (n: number, f: (t: number) => number) => { const t = Array.from({ length: n }, (_, k) => k / (n - 1)); return { t, I: t.map(f) }; };
  it('fires nothing for a constant intensity', () => {
    const { t, I } = lin(100, () => 0.4);
    expect(S.eventsFromSeries(t, I, 0.1)).toEqual([]);
  });
  it('fires one ON event per step C of rising log intensity, at the interpolated times', () => {
    const { t, I } = lin(11, (x) => Math.exp(x)); // ln I rises linearly 0 → 1
    const ev = S.eventsFromSeries(t, I, 0.2, 0);
    expect(ev.length).toBe(5);
    ev.forEach((e, k) => { expect(e.p).toBe(1); expect(e.t).toBeCloseTo(0.2 * (k + 1), 9); });
    const ev2 = S.eventsFromSeries(t, I, 0.3, 0);
    expect(ev2.map((e) => e.t)).toEqual([0.3, 0.6, 0.9].map((v) => expect.closeTo(v, 9)));
  });
  it('fires OFF events for falling intensity and balances ON and OFF for a round trip', () => {
    const { t, I } = lin(201, (x) => Math.exp(-2 * x));
    const off = S.eventsFromSeries(t, I, 0.25, 0);
    expect(off.length).toBe(8);
    expect(off.every((e) => e.p === -1)).toBe(true);
    const b = lin(401, (x) => Math.exp(1.5 * Math.sin(Math.PI * x)));
    const ev = S.eventsFromSeries(b.t, b.I, 0.2, 0);
    expect(ev.filter((e) => e.p > 0).length).toBe(ev.filter((e) => e.p < 0).length);
    // events are in time order
    for (let k = 1; k < ev.length; k++) expect(ev[k].t).toBeGreaterThanOrEqual(ev[k - 1].t);
  });
  it('responds to relative, not absolute, changes (logarithmic pixel)', () => {
    const { t, I } = lin(300, (x) => 1 + 0.8 * Math.sin(7 * x));
    const a = S.eventsFromSeries(t, I, 0.1, 0), b = S.eventsFromSeries(t, I.map((v) => 1000 * v), 0.1, 0);
    expect(b.length).toBe(a.length);
    b.forEach((e, k) => { expect(e.p).toBe(a[k].p); expect(e.t).toBeCloseTo(a[k].t, 9); });
  });
  it('fires several events at once for a jump larger than C, and reconstructs log I from the events', () => {
    const ev = S.eventsFromSeries([0, 1], [1, Math.exp(0.65)], 0.2, 0);
    expect(ev.length).toBe(3);
    const { t, I } = lin(500, (x) => Math.exp(Math.sin(5 * x) + 0.5 * x));
    const C = 0.05, evs = S.eventsFromSeries(t, I, C, 0);
    const rec = Math.log(I[0]) + C * evs.reduce((a, e) => a + e.p, 0);
    expect(Math.abs(rec - Math.log(I[I.length - 1]))).toBeLessThan(C);
  });
  it('steps a pixel array exactly like the single-pixel model, with per-pixel thresholds', () => {
    const { t, I } = lin(120, (x) => Math.exp(Math.sin(6 * x)));
    const ref = new Float32Array([Math.log(I[0]), Math.log(I[0])]), prev = ref.slice();
    const thr = new Float32Array([0.2, 0.4]);
    const times: number[][] = [[], []];
    for (let k = 1; k < t.length; k++) {
      const L = new Float32Array([Math.log(I[k]), Math.log(I[k])]);
      S.stepEventPixels(ref, prev, L, thr, (i, _p, frac) => times[i].push(t[k - 1] + frac * (t[k] - t[k - 1])));
    }
    const a = S.eventsFromSeries(t, I, 0.2, 0), b = S.eventsFromSeries(t, I, 0.4, 0);
    expect(times[0].length).toBe(a.length);
    expect(times[1].length).toBe(b.length);
    times[0].forEach((v, k) => expect(v).toBeCloseTo(a[k].t, 4));
  });
  it('never loops on a zero threshold', () => {
    const ref = new Float32Array([0]), prev = new Float32Array([0]);
    expect(S.stepEventPixels(ref, prev, new Float32Array([1]), 0)).toBe(0);
  });
  it('fires at the rate |∇L·v|/C predicted by brightness constancy', () => {
    // a log-intensity ramp L = g x moving at v past the pixel at x = 0: L(t) = −g v t
    const g = 0.3, v = 40, C = 0.15, T = 0.5;
    const t = Array.from({ length: 2001 }, (_, k) => (k / 2000) * T);
    const ev = S.eventsFromSeries(t, t.map((s) => Math.exp(5 - g * v * s)), C, 0);
    expect(ev.length / T).toBeCloseTo(S.eventRate(g, 0, v, 0, C), -1);
    expect(Math.abs(ev.length / T - S.eventRate(g, 0, v, 0, C))).toBeLessThanOrEqual(1 / T + 1e-9);
    expect(ev.every((e) => e.p === -1)).toBe(true);
    expect(S.eventRate(0, 1, 50, 0, 0.2)).toBe(0); // motion along an edge: aperture problem
  });
  it('computes data rates', () => {
    expect(S.frameBitsPerSec(640, 480, 30)).toBe(640 * 480 * 30 * 8);
    expect(S.eventBitsPerSec(1e6)).toBe(32e6);
  });
});

describe('EMCCD, time of flight and polarization', () => {
  it('reduces to the plain SNR at gain 1 and to √(QE N / 2) for many photons at high gain', () => {
    expect(S.snrWithGain(100, 0.8, 2)).toBeCloseTo(80 / Math.sqrt(80 + 4), 9);
    expect(S.snrWithGain(1e6, 1, 50, 500)).toBeCloseTo(Math.sqrt(1e6 / 2), 0);
    // in very dim light the EMCCD beats a 1.6 e⁻ sCMOS, in bright light it loses
    expect(S.snrWithGain(1, 0.95, 50, 300)).toBeGreaterThan(S.snrWithGain(1, 0.95, 1.6));
    expect(S.snrWithGain(100, 0.95, 50, 300)).toBeLessThan(S.snrWithGain(100, 0.95, 1.6));
  });
  it('converts time and phase to depth', () => {
    expect(S.tofDirect(1e-9)).toBeCloseTo(0.1499, 3);
    expect(S.tofAmbiguity(20e6)).toBeCloseTo(7.495, 2);
    expect(S.tofDepth(2 * Math.PI, 20e6)).toBeCloseTo(S.tofAmbiguity(20e6), 9);
    expect(S.tofDepth(Math.PI / 2, 100e6)).toBeCloseTo(0.3747, 3);
  });
  it('recovers the degree and angle of linear polarization from four micro-polarizers', () => {
    const a = (30 * Math.PI) / 180, q = (th: number, dop = 1) => S.malus(a, (th * Math.PI) / 180, dop);
    const s = S.stokesFromQuad(q(0), q(45), q(90), q(135));
    expect(s.dolp).toBeCloseTo(1, 9);
    expect(s.aolp).toBeCloseTo(a, 9);
    expect(S.stokesFromQuad(q(0, 0.4), q(45, 0.4), q(90, 0.4), q(135, 0.4)).dolp).toBeCloseTo(0.4, 9);
    expect(S.stokesFromQuad(0.5, 0.5, 0.5, 0.5).dolp).toBe(0);
  });
});

describe('sensor-type lessons render', () => {
  afterEach(cleanup);
  it('renders every section and control without NaN', async () => {
    (globalThis as any).requestAnimationFrame ??= (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 16) as unknown as number;
    (globalThis as any).cancelAnimationFrame ??= (id: number) => clearTimeout(id);
    (globalThis as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    const img = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) });
    const ctx2d = new Proxy({}, { get: (_t, k) => (k === 'createImageData' || k === 'getImageData' ? (a: number, b: number, c?: number, d?: number) => img(c ?? a, d ?? b) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
    const orig = HTMLCanvasElement.prototype.getContext;
    (HTMLCanvasElement.prototype as any).getContext = () => ctx2d;
    try {
      const { useLearn } = await import('../src/learn/learnStore');
      const { SensorTypeSections } = await import('../src/learn/sensorTypes');
      useLearn.setState({ level: 'advanced' });
      const { container } = render(createElement(SensorTypeSections));
      for (const id of ['ccd-cmos', 'rolling-shutter', 'event-camera', 'sensor-gallery']) expect(container.querySelector('#' + id), id).toBeTruthy();
      expect(container.querySelectorAll('canvas').length).toBe(4);
      expect(container.querySelectorAll('.st-card').length).toBeGreaterThanOrEqual(10);
      for (const name of ['Step ▸', 'Passing car', 'Dark bar passing', 'Advance 10 ms', 'Orbiting bright dot', 'Spinning propeller']) {
        act(() => { fireEvent.click(screen.getByRole('button', { name })); });
      }
      await act(async () => { await new Promise((r) => setTimeout(r, 200)); }); // animations running
      for (const b of screen.getAllByRole('button', { name: /Play|Pause/ })) act(() => { fireEvent.click(b); });
      await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
      expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
      expect(container.textContent).toContain('pixels after');
    } finally {
      (HTMLCanvasElement.prototype as any).getContext = orig;
    }
  });
});
