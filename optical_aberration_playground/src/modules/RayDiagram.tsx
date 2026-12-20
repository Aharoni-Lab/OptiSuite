import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { SystemSpec, SystemSolution } from '../engine/paraxial';
import { fmt } from '../viz/format';
import { wavelengthCss } from '../learn/diffractionLogic';

/** How a ray of wavelength λ (µm) is drawn: its color, and dashed outside the visible range (380–780 nm). */
export function rayStyle(lambdaUm: number): { color: string; dashed: boolean; band: 'uv' | 'visible' | 'ir' } {
  const nm = lambdaUm * 1000;
  if (nm < 380) return { color: 'rgb(140, 60, 220)', dashed: true, band: 'uv' };
  if (nm > 780) return { color: 'rgb(150, 30, 30)', dashed: true, band: 'ir' };
  return { color: wavelengthCss(nm, nm > 560 && nm < 600 ? 0.85 : 1), dashed: false, band: 'visible' };
}

/** Callbacks that make the drawing editable by dragging its handles. Values are geometric; the caller maps them to the configuration. */
export interface RayDiagramEdit {
  /** Stop edge dragged: desired stop semi-diameter (mm). */
  onAperture?: (semiDiameter: number) => void;
  /** Stop dragged along the axis: new stop position (mm from the lens). */
  onStop?: (z: number) => void;
  /** Image point dragged: new normalized field |H| (0…1). */
  onField?: (H: number) => void;
  /** Image plane dragged along the axis: new image distance s′ (mm). */
  onFocus?: (sp: number) => void;
}

type DragKind = 'aperture' | 'stop' | 'field' | 'focus';
interface Frame { zLeft: number; zRight: number; yMax: number; sy: number }

export interface RayDiagramProps {
  spec: SystemSpec;
  sol: SystemSolution;
  field: number;                     // signed normalized field along y (H·sign)
  rayError?: (rhoY: number) => number; // tangential ray aberration ε_y (µm) at pupil coordinate ρ_y
  height?: number;
  showLabels?: boolean;
  compact?: boolean;
  /** Wavelengths (µm) used to color the rays; one entry for monochromatic light. Default: the classic orange schematic. */
  wavelengths?: number[];
  /** Makes the drawing interactive: draggable handles for the stop, the aperture, the field and the focus. */
  edit?: RayDiagramEdit;
}

/**
 * Schematic paraxial side view (meridional section). Paraxial y–u ray trace through a thin lens and
 * a separate stop. Not a real ray trace: aberrated rays are drawn to intercepts ε computed from
 * the wavefront gradient and multiplied by an exaggeration factor.
 */
export function RayDiagram({ spec, sol, field, rayError, height = 300, showLabels = true, compact, wavelengths, edit }: RayDiagramProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  const [drag, setDrag] = useState<DragKind | null>(null);
  const [hover, setHover] = useState<DragKind | null>(null);
  const frozen = useRef<Frame | null>(null);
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

  // horizontal extent (frozen while a handle is dragged, so the drawing does not rescale under the pointer)
  let zLeft = inf ? Math.min(-0.45 * f, zs - 0.15 * f, sol.epPosition - 0.1 * f) : Math.min(-s, sol.epPosition, zs) - 0.05 * s;
  let zRight = Math.max(sp * 1.12, sol.xpPosition + 0.1 * f);
  // On narrow screens the status line is split into three short lines below the drawing.
  const narrow = showLabels && !compact && W < 520;
  const extra = narrow ? 24 : 0;
  const svgH = height + extra;
  const pad = { l: 14, r: 14, t: 18, b: (compact ? 10 : 26) + extra };
  const pw = W - pad.l - pad.r, ph = svgH - pad.t - pad.b;
  let yMax = Math.max(lensR, hStop, Math.abs(yImg), Math.abs(yObj), sol.epDiameter / 2, sol.xpDiameter / 2) * 1.15;
  // vertical exaggeration so the lens fills a useful fraction of the height
  let sx = pw / (zRight - zLeft);
  let sy = Math.min((ph / 2) / yMax, Math.max(sx, (ph * 0.42) / Math.max(lensR, 1e-6)));
  if (drag && frozen.current) ({ zLeft, zRight, yMax, sy } = frozen.current);
  sx = pw / (zRight - zLeft);
  const vEx = sy / sx;
  const X = (z: number) => pad.l + (z - zLeft) * sx;
  const Y = (y: number) => pad.t + ph / 2 - y * sy;
  const Zinv = (px: number) => zLeft + (px - pad.l) / sx;
  const Yinv = (py: number) => (pad.t + ph / 2 - py) / sy;
  const yPerField = inf ? f * Math.tan((spec.maxFieldAngleDeg * Math.PI) / 180) : sol.magnification * spec.maxObjectHeight;
  const svgRef = useRef<SVGSVGElement>(null);
  const local = (e: RPointerEvent) => { const r = svgRef.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const startDrag = (k: DragKind) => (e: RPointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    frozen.current = { zLeft, zRight, yMax, sy };
    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag(k);
  };
  const moveDrag = (e: RPointerEvent) => {
    if (!drag || !edit) return;
    const [px, py] = local(e), z = Zinv(px), y = Yinv(py);
    if (drag === 'aperture' && edit.onAperture) edit.onAperture(Math.max(0.02 * lensR, Math.abs(y)));
    else if (drag === 'stop' && edit.onStop) edit.onStop(Math.max(-0.9 * f, Math.min(0.9 * f, z)));
    else if (drag === 'field' && edit.onField && Math.abs(yPerField) > 1e-12) edit.onField(Math.min(1, Math.abs(y / yPerField)));
    else if (drag === 'focus' && edit.onFocus) edit.onFocus(Math.max(0.05 * f, z));
  };
  const endDrag = () => { setDrag(null); frozen.current = null; };
  const styles = (wavelengths ?? []).map(rayStyle);
  const rayPaint = (k: number) => (styles.length ? styles[k % styles.length] : null);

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
      <svg ref={svgRef} width={W} height={svgH} className={`plot-svg ray-svg ${drag ? 'dragging' : ''}`} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} style={edit ? { touchAction: 'none' } : undefined}>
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
        {fans.map((r, i) => {
          const pnt = rayPaint(i);
          return <polyline key={i} points={r.pts.map(([z, y]) => `${X(z)},${Y(y)}`).join(' ')} className={`ray ${r.clipped ? 'clipped' : ''} ${Math.abs(r.rho) === 1 ? 'marginal' : ''}`}
            style={pnt ? { stroke: pnt.color, strokeDasharray: pnt.dashed ? '5 3' : undefined } : undefined} />;
        })}
        {/* chief ray */}
        <polyline points={[[inf ? zLeft : -s, inf ? chief.y - chief.u * (0 - zLeft) : yObj], [0, chief.y], [zRight, chief.y + ((yImg - chief.y) / sp) * zRight]].map(([z, y]) => `${X(z)},${Y(y)}`).join(' ')} className="ray chief" />
        {edit && (() => {
          const hs: { k: DragKind; x: number; y: number; cur: string; tip: string; label: string; on: boolean }[] = [
            { k: 'aperture', x: X(zs), y: Y(hStop), cur: 'ns-resize', tip: 'Drag up or down to open or close the aperture (changes f/#, NA and the pupil size)', label: '↕ aperture', on: !!edit.onAperture },
            { k: 'stop', x: X(zs), y: Y(-hStop - 0.12 * yMax), cur: 'ew-resize', tip: 'Drag left or right to move the aperture stop (moves the pupils, changes the chief ray)', label: '↔ stop position', on: !!edit.onStop },
            { k: 'field', x: X(sp), y: Y(yImg), cur: 'ns-resize', tip: 'Drag up or down to move the object point off axis (field H)', label: '↕ field', on: !!edit.onField },
            { k: 'focus', x: X(sp), y: Y(-yMax * 0.78), cur: 'ew-resize', tip: inf ? 'Drag left or right to change the focal length' : 'Drag left or right to move the image plane (changes the focal length for this object distance)', label: '↔ focal length', on: !!edit.onFocus },
          ];
          return hs.filter((h) => h.on).map((h) => {
            const act = drag === h.k || hover === h.k;
            return (
              <g key={h.k} className={`rd-handle ${act ? 'act' : ''}`} style={{ cursor: h.cur }} onPointerDown={startDrag(h.k)}
                onPointerEnter={() => setHover(h.k)} onPointerLeave={() => setHover(null)}>
                <title>{h.tip}</title>
                <circle cx={h.x} cy={h.y} r={14} className="rd-hit" />
                <circle cx={h.x} cy={h.y} r={act ? 7.5 : 6} className="rd-dot" />
                <text x={h.k === 'aperture' ? h.x - 10 : h.x + 10} y={h.y + (h.k === 'focus' || h.k === 'stop' ? 14 : h.k === 'aperture' ? 4 : -8)} textAnchor={h.k === 'aperture' ? 'end' : 'start'} className="rd-label">{h.label}</text>
              </g>
            );
          });
        })()}
        {edit && showLabels && <text x={pad.l} y={pad.t - 4} className="rd-hint">Drag the ● handles to change the system</text>}
        {styles.length > 0 && showLabels && <text x={W - pad.r} y={pad.t - 4} textAnchor="end" className="rd-hint">{styles.length > 1 ? `rays colored by the ${styles.length} wavelengths (dispersion not drawn)` : styles[0].band === 'visible' ? `rays drawn in the color of λ = ${fmt((wavelengths![0]) * 1000)} nm` : `λ = ${fmt(wavelengths![0] * 1000)} nm is ${styles[0].band === 'uv' ? 'ultraviolet' : 'infrared'}: invisible, drawn dashed`}</text>}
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
