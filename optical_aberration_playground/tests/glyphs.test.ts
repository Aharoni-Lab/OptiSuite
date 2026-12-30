import { describe, expect, it } from 'vitest';

const files = import.meta.glob('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Accents typed as separate characters (vector arrow, bar) have no reliable font support: some systems draw stacked lines instead. */
describe('displayed symbols', () => {
  it('uses <Tex> instead of combining accents outside comments', () => {
    expect(Object.keys(files).length).toBeGreaterThan(50);
    const bad: string[] = [];
    for (const [file, text] of Object.entries(files)) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
      code.split('\n').forEach((line, i) => {
        if (/[\u0300-\u036f\u20d0-\u20ff]/.test(line.replace(/(^|\s)\/\/ .*$/, ''))) bad.push(`${file}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});
