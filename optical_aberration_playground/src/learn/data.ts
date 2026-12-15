/**
 * Pure data derived from the validated engine, shared by lessons and tested in tests/learn.test.ts.
 */
import { classicalTerms, EXACT_DECOMPOSITION, SEIDEL_KEYS } from '../engine/classical';
import { osaIndex, nollIndex, fringeIndex, normFactor, isValidMode, zernikeName } from '../engine/zernike';

export interface SeidelRow {
  key: string; name: string;
  fieldPower: number; pupilPower: number; cosPower: number;
  degree: number; rayOrder: number; highestZernikeN: number;
  zernikeTerms: { n: number; m: number; c: number; frac: string }[];
}

/** The five primary Seidel terms with their numbering in each system (from the engine's tables). */
export function seidelRows(): SeidelRow[] {
  const terms = classicalTerms(4);
  return SEIDEL_KEYS.map((key) => {
    const t = terms.find((x) => x.key === key)!;
    const dec = EXACT_DECOMPOSITION[key];
    return {
      key, name: t.name.replace(' (sagittal)', ''),
      fieldPower: t.k, pupilPower: t.l, cosPower: t.m,
      degree: t.degree, rayOrder: t.rayOrder,
      highestZernikeN: Math.max(...dec.map((d) => d.n)),
      zernikeTerms: dec,
    };
  });
}

export interface Numbering {
  n: number; m: number; osa: number; noll: number; fringe: number | null; name: string; normFactor: number;
}
export function numberingOf(n: number, m: number): Numbering | null {
  if (!isValidMode(n, m)) return null;
  return { n, m, osa: osaIndex(n, m), noll: nollIndex(n, m), fringe: fringeIndex(n, m), name: zernikeName(n, m), normFactor: normFactor(n, m) };
}

/** Why a combination (n, m) is or is not a Zernike polynomial. */
export function validityReason(n: number, m: number): string {
  if (n < 0) return 'The radial order n cannot be negative.';
  if (Math.abs(m) > n) return `|m| = ${Math.abs(m)} exceeds n = ${n}: the angular pattern cos(mθ) needs at least ρ^|m| to stay smooth at the pupil centre, which is impossible in a polynomial of degree n < |m|.`;
  if ((n - Math.abs(m)) % 2 !== 0) return `n − |m| = ${n - Math.abs(m)} is odd. R_n^m contains only the powers ρ^n, ρ^(n−2), …, ρ^|m|, so n and |m| must have the same parity; otherwise ρ^k·cos(mθ) is not a polynomial in x and y.`;
  return `Valid: n − |m| = ${n - Math.abs(m)} is even and |m| ≤ n.`;
}

/** Each radial order n has n + 1 real modes: m = −n, −n+2, …, n. */
export const modesInRow = (n: number) => Array.from({ length: n + 1 }, (_, i) => -n + 2 * i);
