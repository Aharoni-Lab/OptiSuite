import { useRef } from 'react';

/** Draggable object point in the normalized field circle |H| ≤ 1 (+y up). */
export function FieldPicker({ value, onChange, size = 120, children }: { value: { hx: number; hy: number }; onChange: (v: { hx: number; hy: number }) => void; size?: number; children?: React.ReactNode }) {
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef(false);
  const R = size / 2 - 6;
  const c = size / 2;
  const set = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let hx = (e.clientX - r.left - c) / R, hy = -(e.clientY - r.top - c) / R;
    const h = Math.hypot(hx, hy);
    if (h > 1) { hx /= h; hy /= h; }
    if (Math.hypot(hx, hy) < 0.04) { hx = 0; hy = 0; }
    onChange({ hx: Number(hx.toFixed(3)), hy: Number(hy.toFixed(3)) });
  };
  return (
    <svg ref={ref} width={size} height={size} className="field-picker"
      onPointerDown={(e) => { drag.current = true; (e.target as Element).setPointerCapture(e.pointerId); set(e); }}
      onPointerMove={(e) => drag.current && set(e)} onPointerUp={() => (drag.current = false)}>
      <circle cx={c} cy={c} r={R} className="fp-disk" />
      {[0.5].map((f) => <circle key={f} cx={c} cy={c} r={R * f} className="fp-ring" />)}
      <line x1={c - R} x2={c + R} y1={c} y2={c} className="fp-ring" />
      <line y1={c - R} y2={c + R} x1={c} x2={c} className="fp-ring" />
      {children}
      <line x1={c} y1={c} x2={c + value.hx * R} y2={c - value.hy * R} className="fp-vec" />
      <circle cx={c + value.hx * R} cy={c - value.hy * R} r={5} className="fp-pt" />
      <text x={4} y={11} className="fp-label">field H</text>
    </svg>
  );
}
