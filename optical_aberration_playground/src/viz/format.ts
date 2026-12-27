export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!isFinite(lo) || !isFinite(hi) || hi <= lo) return [lo];
  const span = hi - lo;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + step * 1e-9; t += step) out.push(Math.abs(t) < step * 1e-9 ? 0 : t);
  return out;
}

/** An integer as superscript characters, for powers of ten. */
export const sup = (n: number) => String(n).replace(/[-0-9]/g, (c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]));

export function fmt(v: number, digits = 3): string {
  if (v === undefined || v === null || isNaN(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e4 && a < 1e6) return Math.round(v).toLocaleString('en-US');
  if (a >= 1e6 || a < 1e-3) { const [m, e] = v.toExponential(2).split('e'); return `${m}×10${sup(+e)}`; }
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(Math.max(0, digits - 2));
  if (a >= 1) return v.toFixed(Math.max(0, digits - 1));
  return Number(v.toPrecision(digits)).toString();
}

export function fmtFixed(v: number, d = 3) {
  return isNaN(v) ? '—' : v.toFixed(d);
}
