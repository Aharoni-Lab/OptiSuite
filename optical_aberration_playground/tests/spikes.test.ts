/** Diffraction spikes: the counting rule, and the computed star images that must agree with it. */
import { describe, it, expect } from 'vitest';
import { SCOPES, broadbandStar, evenStruts, lineAngle, rayMean, spikeLines, strutPupil } from '../src/learn/space/spikeLogic';

const scope = (id: string) => SCOPES.find((s) => s.id === id)!;

describe('spike counting', () => {
  it('gives 4 spikes for Hubble, 8 for Webb and 12 for Roman', () => {
    const n = (id: string) => 2 * spikeLines(scope(id).struts, scope(id).hex).length;
    expect([n('hubble'), n('webb'), n('roman')]).toEqual([4, 8, 12]);
  });
  it('evenly spaced struts: odd numbers double, even numbers pair up', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((k) => 2 * spikeLines(evenStruts(k, 37)).length)).toEqual([0, 2, 2, 6, 4, 10, 6]);
  });
  it('only the vertical strut of Webb has a spike line without hexagon edges', () => {
    const own = spikeLines(scope('webb').struts, true).filter((l) => l.hexEdge === undefined);
    expect(own).toEqual([{ axis: 0, struts: [90] }]);
  });
});

describe('computed star images', () => {
  const N = 256;
  for (const s of SCOPES) it(`${s.id}: every predicted spike is brighter than the gaps between spikes`, () => {
    const img = broadbandStar(strutPupil(N, 100, s.struts, s));
    const lines = spikeLines(s.struts, s.hex);
    const gaps: number[] = [];
    for (let a = 0; a < 180; a += 1) if (Math.min(...lines.map((l) => lineAngle(l.axis, a))) >= 7.5) gaps.push(rayMean(img, N, a, 50, 90));
    const gap = gaps.reduce((x, y) => x + y) / gaps.length;
    for (const l of lines) for (const f of [0, 180]) expect(rayMean(img, N, l.axis + f, 50, 90) / gap).toBeGreaterThan(2);
  });
  it('the horizontal pair of Webb is the faintest', () => {
    const s = scope('webb'), img = broadbandStar(strutPupil(N, 100, s.struts, s));
    const b = (a: number) => rayMean(img, N, a, 50, 90);
    for (const a of [30, 90, 150]) expect(b(a)).toBeGreaterThan(b(0));
  });
});
