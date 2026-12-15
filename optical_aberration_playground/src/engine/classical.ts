/**
 * Classical (Hopkins) wavefront aberration expansion for rotationally symmetric systems.
 *   W(H⃗, ρ⃗) = Σ W_klm H^k ρ^l cos^m φ  =  Σ W_klm (H⃗·H⃗)^a (ρ⃗·ρ⃗)^b (H⃗·ρ⃗)^c
 * with k = 2a + c, l = 2b + c, m = c. Wavefront degree = k + l, ray-aberration order = k + l − 1.
 */

export interface ClassicalTerm {
  key: string;      // e.g. "W040"
  k: number; l: number; m: number;
  degree: number;   // k + l
  rayOrder: number; // degree - 1
  name: string;
  short: string;
  seidel: boolean;  // one of the five primary Seidel terms
  firstOrder: boolean;
  imageEffect: boolean; // false for pure piston terms (no effect on the image)
}

const NAMES: Record<string, [string, string]> = {
  W000: ['piston', 'piston'],
  W200: ['field-dependent piston', 'piston(H²)'],
  W111: ['tilt (magnification change)', 'tilt'],
  W020: ['defocus', 'defocus'],
  W040: ['spherical aberration', 'SA3'],
  W131: ['coma', 'coma3'],
  W222: ['astigmatism', 'astig3'],
  W220: ['field curvature (sagittal)', 'FC3'],
  W311: ['distortion', 'dist3'],
  W400: ['field-dependent piston', 'piston(H⁴)'],
  W060: ['fifth-order spherical', 'SA5'],
  W151: ['fifth-order aperture coma', 'coma5'],
  W240: ['oblique spherical (sagittal)', 'obl.SA S'],
  W242: ['oblique spherical (tangential)', 'obl.SA T'],
  W331: ['elliptical coma (field coma)', 'ell.coma'],
  W333: ['elliptical coma (cubic, trefoil-like)', 'ell.coma3'],
  W420: ['fifth-order field curvature', 'FC5'],
  W422: ['fifth-order astigmatism', 'astig5'],
  W511: ['fifth-order distortion', 'dist5'],
  W600: ['field-dependent piston', 'piston(H⁶)'],
  W080: ['seventh-order spherical', 'SA7'],
  W171: ['seventh-order aperture coma', 'coma7'],
  W711: ['seventh-order distortion', 'dist7'],
};

/** All terms with wavefront degree ≤ maxDegree (even degrees only). */
export function classicalTerms(maxDegree = 4): ClassicalTerm[] {
  const out: ClassicalTerm[] = [];
  for (let deg = 0; deg <= maxDegree; deg += 2) {
    const half = deg / 2;
    // a + b + c = half
    const list: ClassicalTerm[] = [];
    for (let c = 0; c <= half; c++) {
      for (let b = 0; b <= half - c; b++) {
        const a = half - b - c;
        const k = 2 * a + c, l = 2 * b + c, m = c;
        const key = `W${k}${l}${m}`;
        const nm = NAMES[key] ?? [`degree-${deg} term H${sup(k)}ρ${sup(l)}cos${sup(m)}φ`, key];
        list.push({
          key, k, l, m, degree: deg, rayOrder: deg - 1, name: nm[0], short: nm[1],
          seidel: deg === 4 && l > 0,
          firstOrder: deg === 2 || deg === 0,
          imageEffect: l > 0,
        });
      }
    }
    list.sort((p, q) => q.l - p.l || q.m - p.m);
    out.push(...list);
  }
  return out;
}

function sup(v: number) {
  const s = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return String(v).split('').map((d) => s[Number(d)]).join('');
}

export const SEIDEL_KEYS = ['W040', 'W131', 'W222', 'W220', 'W311'] as const;
export const FIRST_ORDER_KEYS = ['W000', 'W111', 'W020'] as const;

export function parseKey(key: string) {
  return { k: Number(key[1]), l: Number(key[2]), m: Number(key[3]) };
}

/** LaTeX for one term. */
export function termLatex(key: string): string {
  const { k, l, m } = parseKey(key);
  const H = k === 0 ? '' : k === 1 ? 'H' : `H^{${k}}`;
  const r = l === 0 ? '' : l === 1 ? '\\rho' : `\\rho^{${l}}`;
  const c = m === 0 ? '' : m === 1 ? '\\cos\\phi' : `\\cos^{${m}}\\phi`;
  return `W_{${k}${l}${m}}\\,${H}${r}${c}`;
}

export type ClassicalCoeffs = Record<string, number>;

/**
 * Evaluate W at normalized pupil point (x, y) for field vector (hx, hy). Coefficients in any unit.
 */
export function evalClassical(coeffs: ClassicalCoeffs, x: number, y: number, hx: number, hy: number): number {
  const H2 = hx * hx + hy * hy;
  const r2 = x * x + y * y;
  const hr = hx * x + hy * y;
  let s = 0;
  for (const key in coeffs) {
    const w = coeffs[key];
    if (!w) continue;
    const { k, l, m } = parseKey(key);
    const a = (k - m) / 2, b = (l - m) / 2;
    s += w * Math.pow(H2, a) * Math.pow(r2, b) * Math.pow(hr, m);
  }
  return s;
}

/** Analytic pupil gradient ∇_ρ W at (x, y). */
export function gradClassical(coeffs: ClassicalCoeffs, x: number, y: number, hx: number, hy: number): [number, number] {
  const H2 = hx * hx + hy * hy;
  const r2 = x * x + y * y;
  const hr = hx * x + hy * y;
  let gx = 0, gy = 0;
  for (const key in coeffs) {
    const w = coeffs[key];
    if (!w) continue;
    const { k, l, m } = parseKey(key);
    const a = (k - m) / 2, b = (l - m) / 2, c = m;
    const pa = Math.pow(H2, a);
    // d/dρ⃗ [(r2)^b (hr)^c] = b r2^(b-1) 2ρ⃗ hr^c + r2^b c hr^(c-1) H⃗
    const t1 = b > 0 ? b * Math.pow(r2, b - 1) * 2 * Math.pow(hr, c) : 0;
    const t2 = c > 0 ? Math.pow(r2, b) * c * Math.pow(hr, c - 1) : 0;
    gx += w * pa * (t1 * x + t2 * hx);
    gy += w * pa * (t1 * y + t2 * hy);
  }
  return [gx, gy];
}

/**
 * Exact unnormalized Zernike decomposition of each primary/first-order classical term, in terms of
 * Z(φ) (rotated to the field azimuth). Each entry: [n, m(≥0), coefficient multiplying H^k W_klm].
 */
export const EXACT_DECOMPOSITION: Record<string, { n: number; m: number; c: number; frac: string }[]> = {
  W000: [{ n: 0, m: 0, c: 1, frac: '1' }],
  W020: [{ n: 2, m: 0, c: 1 / 2, frac: '\\tfrac12' }, { n: 0, m: 0, c: 1 / 2, frac: '\\tfrac12' }],
  W111: [{ n: 1, m: 1, c: 1, frac: '1' }],
  W040: [{ n: 4, m: 0, c: 1 / 6, frac: '\\tfrac16' }, { n: 2, m: 0, c: 1 / 2, frac: '\\tfrac12' }, { n: 0, m: 0, c: 1 / 3, frac: '\\tfrac13' }],
  W131: [{ n: 3, m: 1, c: 1 / 3, frac: '\\tfrac13' }, { n: 1, m: 1, c: 2 / 3, frac: '\\tfrac23' }],
  W222: [{ n: 2, m: 2, c: 1 / 2, frac: '\\tfrac12' }, { n: 2, m: 0, c: 1 / 4, frac: '\\tfrac14' }, { n: 0, m: 0, c: 1 / 4, frac: '\\tfrac14' }],
  W220: [{ n: 2, m: 0, c: 1 / 2, frac: '\\tfrac12' }, { n: 0, m: 0, c: 1 / 2, frac: '\\tfrac12' }],
  W311: [{ n: 1, m: 1, c: 1, frac: '1' }],
};
