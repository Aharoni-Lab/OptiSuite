import { describe, expect, it } from 'vitest';

const sources = import.meta.glob('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('LaTeX in source strings', () => {
  // In a JS string "\frac" is a form feed followed by "rac" and "\text" a tab followed by "ext":
  // every LaTeX command in an ordinary string literal must be written with a doubled backslash.
  const cmd = /(?<!\\)\\(frac|text|qquad|quad|approx|lambda|sigma|sqrt|mathrm|mathcal|left|right|big|Big|cdot|times|lesssim|sum|int|partial|infty|alpha|beta|theta|phi|rho|Delta|nabla|exp|propto|mathbf|tfrac|dfrac)\b/;
  it('has no single-backslash LaTeX commands or control characters', () => {
    const bad: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      text.split('\n').forEach((line, i) => {
        if (line.includes('String.raw')) return;
        if (cmd.test(line) || /[\f\v\b]/.test(line)) bad.push(`${file}:${i + 1}`);
      });
    }
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    expect(bad).toEqual([]);
  });
});
