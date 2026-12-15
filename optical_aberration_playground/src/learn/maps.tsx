/**
 * Small, main-thread pupil maps for lessons (cheap analytic functions on a 64–96² grid).
 * Grid convention matches the engine: row 0 at the bottom (y = −1), NaN outside the unit disk.
 */
import { useMemo } from 'react';
import { Heatmap, type Overlay } from '../viz/Heatmap';
import type { ColormapName } from '../viz/colormaps';
import { zernike } from '../engine/zernike';

export type PupilFn = (rho: number, theta: number) => number;

export function diskGrid(f: PupilFn, n = 72, inside: (rho: number) => boolean = (r) => r <= 1): Float64Array {
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    const y = -1 + (2 * (i + 0.5)) / n;
    for (let j = 0; j < n; j++) {
      const x = -1 + (2 * (j + 0.5)) / n;
      const r = Math.hypot(x, y);
      out[i * n + j] = inside(r) ? f(r, Math.atan2(y, x)) : NaN;
    }
  }
  return out;
}

export const zfun = (n: number, m: number, conv: 'normalized' | 'unnormalized' = 'unnormalized'): PupilFn => (r, t) => zernike(n, m, r, t, conv);

export function MiniMap({ f, n = 72, title, size = 150, cmap = 'coolwarm', symmetric = true, vmax, colorbar = false, overlay, axes = false, deps = [], unit }: {
  f: PupilFn; n?: number; title?: string; size?: number; cmap?: ColormapName; symmetric?: boolean; vmax?: number; colorbar?: boolean; overlay?: Overlay; axes?: boolean; deps?: unknown[]; unit?: string;
}) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => diskGrid(f, n), [n, ...deps]);
  return (
    <Heatmap data={data} nx={n} ny={n} cmap={cmap} symmetric={symmetric} vmin={vmax !== undefined ? (symmetric ? -vmax : 0) : undefined} vmax={vmax}
      extent={axes ? [-1, 1, -1, 1] : undefined} axes={axes} colorbar={colorbar} maxWidth={size + (colorbar ? 58 : 0) + (axes ? 48 : 0)} title={title} overlay={overlay} smooth unit={unit} />
  );
}

/** Max |f| over the disk, for shared colour scales. */
export function maxAbs(f: PupilFn, n = 48) {
  let m = 0;
  const g = diskGrid(f, n);
  for (const v of g) if (!isNaN(v)) m = Math.max(m, Math.abs(v));
  return m || 1;
}

/** Wrap a phase (radians) into (−π, π]. */
export const wrapPhase = (p: number) => p - 2 * Math.PI * Math.round(p / (2 * Math.PI));
