import { describe, expect, it } from 'vitest';
import { makeTestImage, TEST_IMAGES } from '../src/engine/testImages';

describe('test images', () => {
  it('every test image is finite and normalized to a peak of 1', () => {
    for (const { id } of TEST_IMAGES) {
      const img = makeTestImage(id, 128);
      let mx = 0;
      for (const v of img.data) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); mx = Math.max(mx, v); }
      expect(mx).toBeCloseTo(1, 6);
    }
  });

  it('the USAF 1951 target has dark bars on a bright field, symmetric margins', () => {
    const { w, h, data } = makeTestImage('usaf1951', 256);
    let dark = 0;
    for (const v of data) if (v < 0.2) dark++;
    const frac = dark / (w * h);
    expect(frac).toBeGreaterThan(0.08);
    expect(frac).toBeLessThan(0.4);
    // corners and border rows are background
    for (const i of [0, w - 1, (h - 1) * w, w * h - 1]) expect(data[i]).toBe(1);
    // bars span the width: dark pixels near both the left and right margins
    const cols = new Set<number>();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[y * w + x] < 0.2) cols.add(x);
    expect(Math.min(...cols)).toBeLessThan(0.06 * w);
    expect(Math.max(...cols)).toBeGreaterThan(0.94 * w);
  });
});
