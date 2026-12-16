import { useEffect, useRef, useState } from 'react';
import type { SystemSpec, SystemSolution } from '../engine/paraxial';
import { fmt } from '../viz/format';

export interface RayDiagramProps {
  spec: SystemSpec;
  sol: SystemSolution;
  field: number;                     // signed normalized field along y (H·sign)
  rayError?: (rhoY: number) => number; // tangential ray aberration ε_y (µm) at pupil coordinate ρ_y
  height?: number;
  showLabels?: boolean;
  compact?: boolean;
}

/**
 * Schematic paraxial side view (meridional section). Paraxial y–u ray trace through a thin lens and
 * a separate stop. Not a real ray trace: aberrated rays are drawn to intercepts ε computed from
 * the wavefront gradient and multiplied by an exaggeration factor.
 */
export function RayDiagram({ spec, sol, field, rayError, height = 300, showLabels = true, compact }: RayDiagramProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver((e) => setW(Math.floor(e[0].contentRect.width)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  const f = spec.focalLength;
  const inf = spec.conjugate === 'infinity';
  const s = spec.objectDistance;
  const sp = sol.imageDistance;
  const zs = spec.stopPosition;
  const hStop = sol.stopDiameter / 2;
  const lensR = spec.lensDiameter / 2, clearR = spec.lensClearAperture / 2;
  const uField = inf ? Math.tan((spec.maxFieldAngleDeg * Math.PI) / 180) * field : 0;
  const yObj = inf ? 0 : spec.maxObjectHeight * field;

  // trace a ray that passes the stop plane at height h; returns height at lens and angle before the lens
  const traceThroughStop = (h: number) => {
    let y: number, u: number;
    if (inf) {
      u = uField;
      if (zs <= 0) y = h - u * zs;
      else y = (h - u * zs) / (1 - zs / f);
    } else {
      if (zs <= 0) { u = (h - yObj) / (zs + s); y = h - u * zs; }
      else { y = (h + (yObj * zs) / s) / (1 + zs / s - zs / f); u = (y - yObj) / s; }
    }
    return { y, u };
  };
  const yImg = inf ? f * uField : sol.magnification * yObj;

  // horizontal extent
  const zLeft = inf ? Math.min(-0.45 * f, zs - 0.15 * f, sol.epPosition - 0.1 * f) : Math.min(-s, sol.epPosition, zs) - 0.05 * s;
  const zRight = Math.max(sp * 1.12, sol.xpPosition + 0.1 * f);
  // On narrow screens the status line is split into three short lines below the drawing.
  const narrow = showLabels && !compact && W < 520;
  const extra = narrow ? 24 : 0;
  const svgH = height + extra;
  const pad = { l: 14, r: 14, t: 18, b: (compact ? 10 : 26) + extra };
  const pw = W - pad.l - pad.r, ph = svgH - pad.t - pad.b;
  const sx = pw / (zRight - zLeft);
  const yMax = Math.max(lensR, hStop, Math.abs(yImg), Math.abs(yObj), sol.epDiameter / 2, sol.xpDiameter / 2) * 1.15;
  // vertical exaggeration so the lens fills a useful fraction of the height
  const syNatural = sx;
  const sy = Math.min((ph / 2) / yMax, Math.max(syNatural, (ph * 0.42) / Math.max(lensR, 1e-6)));
  const vEx = sy / sx;
  const X = (z: number) => pad.l + (z - zLeft) * sx;
  const Y = (y: number) => pad.t + ph / 2 - y * sy;

  // rays
  const nFan = compact ? 7 : 9;
  const fans: { pts: [number, number][]; clipped: boolean; chief?: boolean; rho: number }[] = [];
  let maxErr = 0;
  const errs: number[] = [];
  for (let k = 0; k < nFan; k++) {
    const rho = -1 + (2 * k) / (nFan - 1);
    const e = rayError ? rayError(rho) : 0;
    errs.push(e); maxErr = Math.max(maxErr, Math.abs(e));
  }
  // exaggeration: max error drawn as ~ 6 % of the lens radius
  const errMm = maxErr / 1000;
  const ex = errMm > 0 ? Math.max(1, (0.06 * lensR) / errMm) : 1;
  for (let k = 0; k < nFan; k++) {
    const rho = -1 + (2 * k) / (nFan - 1);
    const { y, u } = traceThroughStop(rho * hStop);
    const clipped = Math.abs(y) > clearR;
    const startZ = inf ? zLeft : -s;
    const startY = inf ? y - u * (0 - zLeft) : yObj;
    const target = yImg + (errs[k] / 1000) * ex;
    const slope = (target - y) / sp;
    const endZ = zRight;
    fans.push({ pts: [[startZ, startY], [0, y], [endZ, y + slope * endZ]], clipped, rho });
  }
  const chief = traceThroughStop(0);

  const lensPath = () => {
    const x = X(0), t = Math.min(10, 0.04 * lensR * sy + 3);
    return `M${x},${Y(lensR)} Q${x + t},${Y(0)} ${x},${Y(-lensR)} Q${x - t},${Y(0)} ${x},${Y(lensR)} Z`;
  };
  const bar = (z: number, r: number, cls: string, label?: string, ext = 0.12 * yMax) => (
    <g className={cls}>
      <line x1={X(z)} x2={X(z)} y1={Y(r)} y2={Y(r + ext)} />
      <line x1={X(z)} x2={X(z)} y1={Y(-r)} y2={Y(-r - ext)} />
      {label && showLabels && <text x={X(z)} y={Y(r + ext) - 4} textAnchor="middle">{label}</text>}
    </g>
  );

  return (
    <div ref={wrap} className="raydiagram" style={{ width: '100%' }}>
      <svg width={W} height={svgH} className="plot-svg ray-svg">
        <style>{`.ray-svg text{font:10px ui-sans-serif,system-ui,sans-serif;fill:var(--muted)}`}</style>
        <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} className="axis-line" />
        {/* light cone at the image */}
        <polygon points={`${X(sol.xpPosition)},${Y(sol.xpDiameter / 2 * (sol.xpPosition === 0 ? 1 : 1))} ${X(sp)},${Y(yImg)} ${X(sol.xpPosition)},${Y(-sol.xpDiameter / 2)}`} className="cone" />
        {/* lens */}
        <path d={lensPath()} className="lens" />
        <line x1={X(0) - 6} x2={X(0) + 6} y1={Y(clearR)} y2={Y(clearR)} className="clear-ap" />
        <line x1={X(0) - 6} x2={X(0) + 6} y1={Y(-clearR)} y2={Y(-clearR)} className="clear-ap" />
        {bar(zs, hStop, 'stop', 'stop')}
        {(sol.epPosition !== zs || zs !== 0) && bar(sol.epPosition, sol.epDiameter / 2, 'ep', 'EP', 0.06 * yMax)}
        {(sol.xpPosition !== zs) && bar(sol.xpPosition, sol.xpDiameter / 2, 'xp', 'XP', 0.06 * yMax)}
        {/* image plane */}
        <line x1={X(sp)} x2={X(sp)} y1={Y(yMax * 0.95)} y2={Y(-yMax * 0.95)} className="image-plane" />
        {!inf && <line x1={X(-s)} x2={X(-s)} y1={Y(0)} y2={Y(yObj)} className="object-arrow" markerEnd="url(#arrow)" />}
        <defs><marker id="arrow" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="var(--fg)" /></marker></defs>
        {fans.map((r, i) => (
          <polyline key={i} points={r.pts.map(([z, y]) => `${X(z)},${Y(y)}`).join(' ')} className={`ray ${r.clipped ? 'clipped' : ''} ${Math.abs(r.rho) === 1 ? 'marginal' : ''}`} />
        ))}
        {/* chief ray */}
        <polyline points={[[inf ? zLeft : -s, inf ? chief.y - chief.u * (0 - zLeft) : yObj], [0, chief.y], [zRight, chief.y + ((yImg - chief.y) / sp) * zRight]].map(([z, y]) => `${X(z)},${Y(y)}`).join(' ')} className="ray chief" />
        {showLabels && (
          <g>
            {Math.abs(X(zs) - X(0)) < 34 ? <text x={X(0) + 9} y={Y(lensR) + 4} textAnchor="start">lens</text> : <text x={X(0)} y={Y(lensR) - 5} textAnchor="middle">lens</text>}
            <text x={X(sp)} y={Y(-yMax * 0.95) + 11} textAnchor="middle">image</text>
            {narrow ? (
              <>
                <text x={pad.l} y={svgH - 28}>{`NA′ ${fmt(sol.naImage)} · f/${fmt(sol.fNumber)} · N_w ${fmt(sol.workingFNumber)}`}</text>
                <text x={pad.l} y={svgH - 16}>{`${inf ? 'object at ∞' : `s = ${fmt(s)} mm`} · s′ = ${fmt(sp)} mm`}</text>
                <text x={pad.l} y={svgH - 4}>{`vertical ×${fmt(vEx)}${ex > 1.01 ? ` · ray errors ×${fmt(ex)}` : ''} · paraxial schematic`}</text>
              </>
            ) : (
              <>
                <text x={W - pad.r} y={svgH - 4} textAnchor="end">
                  {`${inf ? 'object at ∞' : `s = ${fmt(s)} mm`} · s′ = ${fmt(sp)} mm · vertical ×${fmt(vEx)}${ex > 1.01 ? ` · ray errors ×${fmt(ex)}` : ''} · paraxial schematic`}
                </text>
                <text x={pad.l} y={svgH - 4}>{`NA′ ${fmt(sol.naImage)} · f/${fmt(sol.fNumber)} · N_w ${fmt(sol.workingFNumber)}`}</text>
              </>
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
