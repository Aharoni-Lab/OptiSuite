/**
 * What a GRIN lens is and how it focuses. The rod's refractive index is highest on the axis and falls
 * parabolically toward the edge. Light is slower where the index is higher, so the middle of a wavefront
 * lags and the front curves inward, as it would behind a convex lens; every ray bends continuously toward
 * the axis and follows a sinusoid. The rod's length, in fractions of that sinusoid's period (the pitch),
 * decides what it does: focus, relay an inverted image, or relay an upright one.
 */
import { useId, useMemo, useState } from 'react';
import { Kind, Segmented, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { grinIndex, grinNA, grinPitch, grinRay } from './physics';

type Source = 'beam' | 'point' | 'object';
const N0 = 1.6, A = 0.5; // on-axis index, rod radius (mm)

/** Map index to a color: high index darker blue. */
function indexColor(t: number) { // t: 0 at edge … 1 on axis
  const a = 0.08 + 0.5 * t;
  return `rgba(47,111,219,${a.toFixed(3)})`;
}

export function GrinExplorer() {
  const [g, setG] = useState(0.55);
  const [pitches, setPitches] = useState(0.25);
  const [source, setSource] = useState<Source>('beam');
  const [waves, setWaves] = useState(true);
  const gid = `grin${useId().replace(/:/g, '')}`;
  const P = grinPitch(g), L = pitches * P, na = grinNA(N0, g, A);
  const nEdge = grinIndex(A, N0, g);

  // drawing frame: rod from x0 to x1, axis at cy, radius A → R px; air beyond the rod
  const x0 = 30, x1 = 250, cy = 80, R = 52;
  const sz = (x1 - x0) / L, sr = R / A; // px per mm along z and r
  const airMm = (340 - 8 - x1) / sz;
  const X = (z: number) => x0 + z * sz, Y = (r: number) => cy - r * sr;

  const rays = useMemo(() => {
    const starts: { r0: number; u0: number; cls: string }[] = [];
    if (source === 'beam') for (const f of [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8]) starts.push({ r0: f * A, u0: 0, cls: 'g-ray' });
    else {
      const rp = source === 'point' ? 0 : 0.6 * A;
      const umax = 0.9 * Math.sqrt(Math.max(0, (A * A - rp * rp))) * g; // stay inside the rod
      for (const f of [-1, -0.5, 0, 0.5, 1]) starts.push({ r0: rp, u0: f * umax, cls: source === 'object' ? 'g-ray-o' : 'g-ray' });
      if (source === 'object') for (const f of [-1, 0, 1]) starts.push({ r0: 0, u0: f * umax * 0.6, cls: 'g-ray' });
    }
    return starts.map((s) => {
      const pts: [number, number][] = [];
      const steps = 160;
      for (let k = 0; k <= steps; k++) { const z = (k / steps) * L; pts.push([z, grinRay(z, s.r0, s.u0, g).r]); }
      const end = grinRay(L, s.r0, s.u0, g);
      const uAir = N0 * end.slope; // refraction at the flat exit face (paraxial)
      const out: [number, number][] = [[L, end.r], [L + airMm, end.r + uAir * airMm]];
      return { ...s, pts, out };
    });
  }, [g, L, source, airMm]);

  // wavefronts for a collimated beam: points of equal optical path along each ray
  const fronts = useMemo(() => {
    if (source !== 'beam' || !waves) return [];
    const hs = Array.from({ length: 21 }, (_, i) => (-0.9 + (1.8 * i) / 20) * A);
    const step = (N0 * L) / 7;
    const lines: [number, number][][] = [];
    for (let k = 1; k < 9; k++) {
      const target = k * step, line: [number, number][] = [];
      for (const h of hs) {
        let opl = 0, z = 0; const dz = L / 400; let found = false;
        while (z < L) {
          const a = grinRay(z, h, 0, g), b = grinRay(z + dz, h, 0, g);
          const ds = Math.hypot(dz, b.r - a.r) * grinIndex((a.r + b.r) / 2, N0, g);
          if (opl + ds >= target) { const t = (target - opl) / ds; line.push([z + t * dz, a.r + t * (b.r - a.r)]); found = true; break; }
          opl += ds; z += dz;
        }
        if (!found) break;
      }
      if (line.length === hs.length) lines.push(line);
    }
    return lines;
  }, [g, L, source, waves]);

  const focusZ = source === 'beam' && pitches < 0.25 ? (1 / (N0 * g)) / Math.tan(g * L) : null; // back focal distance in air
  const what = Math.abs(pitches - 0.25) < 0.02 ? 'Quarter pitch: a collimated beam comes to a focus exactly on the exit face, and a point on the entrance face leaves as a parallel beam. This is the GRIN objective.'
    : Math.abs(pitches - 0.5) < 0.02 ? 'Half pitch: a point on the entrance face is imaged onto the exit face, upside down. This relays an inverted image.'
    : Math.abs(pitches - 1) < 0.02 ? 'Full pitch: the image comes back upright. Long relay lenses (several pitches) carry an image deep into the brain.'
    : pitches < 0.25 ? 'Shorter than a quarter pitch: the beam focuses in the air beyond the rod, leaving a working distance.'
    : 'Rays keep oscillating: every half pitch they cross the axis again.';
  const profileR = useMemo(() => Array.from({ length: 81 }, (_, i) => -A + (2 * A * i) / 80), []);

  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={source} onChange={setSource} options={[{ value: 'beam', label: 'Parallel beam' }, { value: 'point', label: 'Point on the face' }, { value: 'object', label: 'Arrow (image relay)' }]} />
        {source === 'beam' && <label className="ctl check"><input type="checkbox" checked={waves} onChange={(e) => setWaves(e.target.checked)} /> Wavefronts</label>}
      </div>
      <div className="cols cols-2">
        <Slider label="Rod length (in pitches)" value={pitches} min={0.1} max={1.25} step={0.01} onChange={setPitches} />
        <Slider label="Gradient constant g" value={g} min={0.25} max={0.9} step={0.01} unit="1/mm" onChange={setG} />
      </div>
      <div className="chips">{[0.2, 0.25, 0.5, 0.75, 1].map((p) => <button key={p} className={`chip ${Math.abs(pitches - p) < 0.005 ? 'on' : ''}`} onClick={() => setPitches(p)}>{p} pitch</button>)}</div>
      <figure className="fig">
        <svg viewBox="0 0 340 168" role="img" aria-label="Rays and wavefronts inside a gradient-index rod">
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              {Array.from({ length: 11 }, (_, i) => { const r = A * (1 - (2 * i) / 10); const t = (grinIndex(r, N0, g) - nEdge) / (N0 - nEdge); return <stop key={i} offset={i / 10} stopColor={indexColor(t)} />; })}
            </linearGradient>
            <clipPath id={`${gid}c`}><rect x={0} y={cy - R - 14} width={340} height={2 * R + 28} /></clipPath>
          </defs>
          <rect x={x0} y={cy - R} width={x1 - x0} height={2 * R} fill={`url(#${gid})`} className="grin-rod" />
          <line x1={4} y1={cy} x2={336} y2={cy} className="axis" />
          {fronts.map((ln, k) => <polyline key={k} points={ln.map(([z, r]) => `${X(z)},${Y(r)}`).join(' ')} className="g-front" />)}
          <g clipPath={`url(#${gid}c)`}>
            {source === 'beam' && rays.map((r, i) => <line key={`in${i}`} x1={4} y1={Y(r.r0)} x2={x0} y2={Y(r.r0)} className={r.cls} />)}
            {rays.map((r, i) => <g key={i}>
              <polyline points={r.pts.map(([z, y]) => `${X(z)},${Y(y)}`).join(' ')} className={r.cls} />
              <polyline points={r.out.map(([z, y]) => `${X(z)},${Y(y)}`).join(' ')} className={`${r.cls} air`} />
            </g>)}
          </g>
          {source === 'object' && <g className="g-arrow"><line x1={x0} y1={cy} x2={x0} y2={Y(0.6 * A)} /><polygon points={`${x0},${Y(0.6 * A) - 4} ${x0 - 4},${Y(0.6 * A) + 3} ${x0 + 4},${Y(0.6 * A) + 3}`} /></g>}
          {source === 'object' && (() => { const h = grinRay(L, 0.6 * A, 0, g).r; return Math.abs(Math.sin(g * L)) < 0.08 ? <g className="g-arrow img"><line x1={x1} y1={cy} x2={x1} y2={Y(h)} /><polygon points={`${x1},${Y(h) + (h > 0 ? -4 : 4)} ${x1 - 4},${Y(h) + (h > 0 ? 3 : -3)} ${x1 + 4},${Y(h) + (h > 0 ? 3 : -3)}`} /></g> : null; })()}
          {focusZ !== null && focusZ < airMm && <circle cx={X(L + focusZ)} cy={cy} r={3} className="g-focus" />}
          <text x={x0} y={cy - R - 4} className="tiny">n = {N0.toFixed(2)} on the axis … {nEdge.toFixed(3)} at the edge</text>
          <text x={(x0 + x1) / 2} y={cy + R + 12} textAnchor="middle" className="tiny">length {L.toFixed(2)} mm = {pitches.toFixed(2)} × pitch ({P.toFixed(2)} mm), Ø {2 * A} mm</text>
          <text x={x1 + 6} y={cy + R + 12} className="tiny">air</text>
          {/* pitch ruler */}
          {Array.from({ length: Math.floor(pitches * 4) + 1 }, (_, k) => <g key={k}><line x1={X((k * P) / 4)} y1={cy + R} x2={X((k * P) / 4)} y2={cy + R + 4} className="dim" /></g>)}
        </svg>
        <figcaption>{what} {focusZ !== null && <>Focus {focusZ.toFixed(2)} mm beyond the rod.</>} <span className="fig-kind">Paraxial rays, transverse scale exaggerated ×{(sr / sz).toFixed(1)}.</span></figcaption>
      </figure>
      <div className="micro-2col">
        <LinePlot height={170} xLabel="radius r (mm)" yLabel="refractive index n" series={[{ x: profileR, y: profileR.map((r) => grinIndex(r, N0, g)), label: 'n(r) = n₀(1 − g²r²/2)', color: '#2f6fdb', width: 2.2 }]} legend="bl" />
        <div className="grin-why">
          <p><b>Why it focuses.</b> Light travels at c/n. On the axis n is highest, so light there is slowest; near the edge it is faster. A flat wavefront entering the rod therefore falls behind in the middle and curves around it, exactly as behind a convex glass lens, which is thicker (more delay) in the middle. Rays, always perpendicular to the wavefronts, bend toward the axis.</p>
          <p><b>Why sinusoids.</b> The farther a ray is from the axis, the harder it is pulled back (the index gradient grows linearly with r): the same law as a pendulum. Every ray oscillates with the same period, the pitch 2π/g, whatever its starting height, so they all meet again at the same points.</p>
          <p>NA of this rod ≈ √(n₀² − n(a)²) = <b>{na.toFixed(2)}</b>.</p>
        </div>
      </div>
      <p className="note">Flat ends, a millimeter thick, and no curved surfaces to align: that is why GRIN lenses suit miniscopes, endoscopes and implants. The same parabolic index profile guides light in graded-index optical fibers. Real GRIN rods have NA ~0.4–0.6 and aberrations that grow off-axis. <Kind k="approx" /> paraxial ray equation r″ = −g²r.</p>
    </div>
  );
}
