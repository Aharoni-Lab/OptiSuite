/**
 * Zernike polynomials on the unit disk, OSA/ANSI convention (see docs/CONVENTIONS.md §4).
 * Z_n^m = N_n^m R_n^|m|(ρ) · cos(mθ) (m ≥ 0) or sin(|m|θ) (m < 0), θ CCW from +x.
 */

export type ZernikeConvention = 'normalized' | 'unnormalized';

export interface ZernikeMode { n: number; m: number }

export function osaIndex(n: number, m: number): number {
  return (n * (n + 2) + m) / 2;
}

export function osaToNM(j: number): ZernikeMode {
  const n = Math.ceil((-3 + Math.sqrt(9 + 8 * j)) / 2);
  const m = 2 * j - n * (n + 2);
  return { n, m };
}

/** Noll index (1-based). Even j ↔ cos (m > 0), odd j ↔ sin (m < 0), ordered by |m| within a row. */
export function nollIndex(n: number, m: number): number {
  let j = (n * (n + 1)) / 2 + 1;
  const am = Math.abs(m);
  for (let mm = n % 2; mm <= n; mm += 2) {
    if (mm === 0) {
      if (am === 0) return j;
      j += 1;
    } else {
      // two indices: j, j+1. The even one is cos (m>0), the odd one sin (m<0).
      if (mm === am) {
        const evenJ = j % 2 === 0 ? j : j + 1;
        const oddJ = j % 2 === 0 ? j + 1 : j;
        return m > 0 ? evenJ : oddJ;
      }
      j += 2;
    }
  }
  throw new Error('invalid n,m');
}

/** Fringe (University of Arizona) index, defined for the standard 37-term set. Returns null outside it. */
export function fringeIndex(n: number, m: number): number | null {
  if (n === 12 && m === 0) return 37;
  const am = Math.abs(m);
  const j = (1 + (n + am) / 2) ** 2 - 2 * am + (m < 0 ? 1 : 0);
  return j <= 36 ? j : null;
}

export function normFactor(n: number, m: number): number {
  return Math.sqrt((m === 0 ? 1 : 2) * (n + 1));
}

export function isValidMode(n: number, m: number): boolean {
  return n >= 0 && Math.abs(m) <= n && (n - Math.abs(m)) % 2 === 0;
}

function factorial(k: number): number {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return f;
}

/** Coefficients of R_n^m(ρ) = Σ c_s ρ^(n-2s); returns [{power, coeff}] (exact integers for n ≤ 20). */
export function radialCoefficients(n: number, m: number): { power: number; coeff: number }[] {
  const am = Math.abs(m);
  const out: { power: number; coeff: number }[] = [];
  for (let s = 0; s <= (n - am) / 2; s++) {
    const c = ((s % 2 ? -1 : 1) * factorial(n - s)) /
      (factorial(s) * factorial((n + am) / 2 - s) * factorial((n - am) / 2 - s));
    out.push({ power: n - 2 * s, coeff: Math.round(c) });
  }
  return out;
}

/** Number of zeros of R_n^m in 0 < ρ < 1. */
export function radialZeroCount(n: number, m: number): number {
  return (n - Math.abs(m)) / 2;
}

/**
 * All radial polynomials R_n^m(ρ) up to order nMax at one ρ via the recurrence
 * R_n^m = ρ (R_{n-1}^{|m-1|} + R_{n-1}^{m+1}) - R_{n-2}^m. Output table[n][m] for m ≥ 0.
 */
export function radialTable(rho: number, nMax: number): number[][] {
  const t: number[][] = [];
  for (let n = 0; n <= nMax; n++) {
    t.push(new Array(n + 1).fill(0));
    for (let m = n; m >= 0; m--) {
      if ((n - m) % 2) continue;
      if (m === n) { t[n][m] = rho ** n; continue; }
      const a = t[n - 1][Math.abs(m - 1)] ?? 0;
      const b = m + 1 <= n - 1 ? t[n - 1][m + 1] : 0;
      const c = n - 2 >= m ? t[n - 2][m] : 0;
      t[n][m] = rho * (a + b) - c;
    }
  }
  return t;
}

export function radial(n: number, m: number, rho: number): number {
  return radialTable(rho, n)[n][Math.abs(m)];
}

export function zernike(n: number, m: number, rho: number, theta: number, conv: ZernikeConvention = 'normalized'): number {
  const r = radial(n, m, rho);
  const ang = m >= 0 ? Math.cos(m * theta) : Math.sin(-m * theta);
  return (conv === 'normalized' ? normFactor(n, m) : 1) * r * ang;
}

/** Modes in OSA order up to and including radial order nMax. */
export function modesUpTo(nMax: number): ZernikeMode[] {
  const out: ZernikeMode[] = [];
  for (let n = 0; n <= nMax; n++) for (let m = -n; m <= n; m += 2) out.push({ n, m });
  return out;
}

const familyName = ['spherical', 'coma', 'astigmatism', 'trefoil', 'tetrafoil', 'pentafoil', 'hexafoil',
  'heptafoil', 'octafoil', 'nonafoil', 'decafoil', '11-foil', '12-foil', '13-foil', '14-foil', '15-foil', '16-foil'];
const rankName = ['primary', 'secondary', 'tertiary', 'quaternary', 'quinary', 'senary', 'septenary', 'octonary'];

export function zernikeName(n: number, m: number): string {
  const am = Math.abs(m);
  if (n === 0) return 'piston';
  if (n === 1) return m > 0 ? 'tilt x' : 'tilt y';
  if (n === 2 && m === 0) return 'defocus';
  let base = familyName[am] ?? `${am}-foil`;
  let rank: number;
  if (am === 0) rank = (n - 4) / 2;
  else if (am === 1) rank = (n - 3) / 2;
  else rank = (n - am) / 2;
  const rankStr = rankName[rank] ?? `${rank + 1}th`;
  const orient = am === 0 ? '' : am === 2 ? (m > 0 ? ' (0°/90°)' : ' (±45°)') : m > 0 ? ' (cos)' : ' (sin)';
  if (am >= 3 && rank === 0) return `${base}${orient}`;
  return `${rankStr} ${base}${orient}`;
}

/** LaTeX for R_n^m(ρ). */
export function radialLatex(n: number, m: number): string {
  const terms = radialCoefficients(n, m);
  let s = '';
  terms.forEach((t, i) => {
    const sign = t.coeff < 0 ? '-' : i === 0 ? '' : '+';
    const a = Math.abs(t.coeff);
    const coef = a === 1 && t.power !== 0 ? '' : String(a);
    const pw = t.power === 0 ? '' : t.power === 1 ? '\\rho' : `\\rho^{${t.power}}`;
    s += `${sign}${coef}${pw}`;
  });
  return s || '0';
}

export function angularLatex(m: number): string {
  if (m === 0) return '1';
  const k = Math.abs(m) === 1 ? '' : String(Math.abs(m));
  return m > 0 ? `\\cos(${k}\\theta)` : `\\sin(${k}\\theta)`;
}

export function normLatex(n: number, m: number): string {
  const v = (m === 0 ? 1 : 2) * (n + 1);
  const r = Math.sqrt(v);
  return Number.isInteger(r) ? String(r) : `\\sqrt{${v}}`;
}

/** Evaluate a weighted Zernike sum at (ρ, θ). coeffs keyed by OSA index. */
export function zernikeSum(coeffs: Map<number, number> | Record<number, number>, rho: number, theta: number, conv: ZernikeConvention): number {
  const entries = coeffs instanceof Map ? [...coeffs.entries()] : Object.entries(coeffs).map(([k, v]) => [Number(k), v] as [number, number]);
  let nMax = 0;
  for (const [j, c] of entries) if (c !== 0) nMax = Math.max(nMax, osaToNM(j).n);
  const t = radialTable(rho, nMax);
  let s = 0;
  for (const [j, c] of entries) {
    if (c === 0) continue;
    const { n, m } = osaToNM(j);
    const ang = m >= 0 ? Math.cos(m * theta) : Math.sin(-m * theta);
    s += c * (conv === 'normalized' ? normFactor(n, m) : 1) * t[n][Math.abs(m)] * ang;
  }
  return s;
}

export function convertCoefficient(c: number, n: number, m: number, from: ZernikeConvention, to: ZernikeConvention): number {
  if (from === to) return c;
  return from === 'normalized' ? c * normFactor(n, m) : c / normFactor(n, m);
}
