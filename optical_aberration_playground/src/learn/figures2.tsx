/**
 * Schematics for the specification and image-sensor lessons (working distance, field of view,
 * PV and RMS, sampling, inside a pixel). Same conventions as figures.tsx: theme colors through
 * CSS classes, each caption says what is to scale.
 */
import type { ReactNode } from 'react';
import { DofFig } from './dof';

/** `pad` widens the frame [left, right, top, bottom] where a label needs room beyond the drawing. */
function Fig({ children, caption, w = 480, h = 200, label, scale = 'Schematic, not to scale.', pad: [l, r, t, b] = [0, 0, 0, 0] }: { children: ReactNode; caption: ReactNode; w?: number; h?: number; label: string; scale?: string; pad?: [number, number, number, number] }) {
  return (
    <figure className="fig fig-wide">
      <svg viewBox={`${-l} ${-t} ${w + l + r} ${h + t + b}`} role="img" aria-label={label}>{children}</svg>
      <figcaption>{caption} <span className="fig-kind">{scale}</span></figcaption>
    </figure>
  );
}
const Arrow = () => <defs><marker id="f2-arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="fn-arrhead" /></marker></defs>;
const Dim = ({ x1, x2, y, label, cls = '' }: { x1: number; x2: number; y: number; label: ReactNode; cls?: string }) => (
  <g className={`f2-dim ${cls}`}>
    <line x1={x1} y1={y} x2={x2} y2={y} markerStart="url(#f2-arr)" markerEnd="url(#f2-arr)" />
    <line x1={x1} y1={y - 5} x2={x1} y2={y + 5} /><line x1={x2} y1={y - 5} x2={x2} y2={y + 5} />
    <text x={(x1 + x2) / 2} y={y - 4} textAnchor="middle" className="tiny">{label}</text>
  </g>
);

export function WorkingDistanceFig() {
  return (
    <Fig h={250} label="Working distance of a camera lens and of a microscope objective" caption={<>The <b>working distance</b> is the free space between the object and the front of the optics: what you have for your hand, a tool, a pipette or a curved sample. It is not the focal length. A 20× objective has f = 10 mm but only about 2 mm of working distance; a camera lens focused at 1 m has about 0.9 m.</>}>
      <Arrow />
      {/* camera */}
      <text x={6} y={14} className="tiny f2-head">Camera lens</text>
      <line x1={6} y1={62} x2={474} y2={62} className="axis" />
      <line x1={40} y1={44} x2={40} y2={80} className="f2-object" /><text x={40} y={92} textAnchor="middle" className="tiny">object</text>
      <rect x={230} y={36} width={120} height={52} rx={6} className="f2-barrel" />
      <ellipse cx={236} cy={62} rx={5} ry={22} className="fn-lens" /><ellipse cx={300} cy={62} rx={4} ry={16} className="fn-lens" />
      <line x1={410} y1={40} x2={410} y2={84} className="sensor-line" /><text x={410} y={96} textAnchor="middle" className="tiny">sensor (⊖ mark on the body)</text>
      <Dim x1={40} x2={231} y={30} label="working distance (front glass to object)" />
      <Dim x1={40} x2={410} y={112} label="focus distance (sensor plane to object), the number on the focus ring" />
      {/* microscope */}
      <text x={6} y={140} className="tiny f2-head">Microscope objective</text>
      <g>
        <rect x={210} y={160} width={190} height={56} rx={4} className="f2-barrel" />
        <path d="M 210 168 L 170 178 L 170 198 L 210 208 Z" className="f2-barrel" />
        <ellipse cx={172} cy={188} rx={3} ry={8} className="fn-lens" />
        <line x1={90} y1={168} x2={90} y2={208} className="f2-coverslip" /><text x={90} y={226} textAnchor="middle" className="tiny">coverslip + sample</text>
        <line x1={20} y1={188} x2={460} y2={188} className="axis" />
        <Dim x1={90} x2={169} y={160} label="WD ≈ 2 mm" />
        <Dim x1={90} x2={400} y={240} label="parfocal distance 45 mm (sample to mounting shoulder)" />
        <text x={305} y={192} textAnchor="middle" className="tiny">f = 200 mm / M = 10 mm (inside)</text>
      </g>
    </Fig>
  );
}

export function FovFocalFig() {
  const cone = (x: number, v: number, label: string) => {
    const hs = 22, a = Math.atan(hs / v), d = 120, h = d * Math.tan(a);
    return (
      <g>
        <polygon points={`${x - d},${100 - h} ${x},${100} ${x - d},${100 + h}`} className="fv-cone" />
        <line x1={x} y1={100} x2={x + v} y2={100 - hs} className="fv-edge" /><line x1={x} y1={100} x2={x + v} y2={100 + hs} className="fv-edge" />
        <ellipse cx={x} cy={100} rx={4} ry={26} className="lens" />
        <line x1={x + v} y1={100 - hs} x2={x + v} y2={100 + hs} className="sensor-line" />
        <text x={x + v / 2} y={140} textAnchor="middle" className="tiny">{label}</text>
        <text x={x - d + 4} y={100 - h - 4} className="tiny">field {Math.round(2 * h)} units</text>
      </g>
    );
  };
  return (
    <Fig h={170} label="A longer focal length sees a narrower field with the same sensor" caption={<>Same sensor, two lenses. The sensor sits about one focal length behind the lens, so the angle it subtends is about sensor ÷ f: doubling f halves the field and doubles the magnification at the same distance. To keep the same framing with the longer lens you must stand twice as far away, which is why long lenses have long working distances.</>}>
      {cone(150, 40, 'short f: wide field')}
      {cone(390, 80, 'long f (2×): narrow field')}
    </Fig>
  );
}

export function PvRmsFig() {
  const xs = Array.from({ length: 121 }, (_, i) => -1 + i / 60);
  const w = (x: number) => 0.55 * (6 * x ** 4 - 6 * x * x + 1) + 1.4 * Math.exp(-((x - 0.55) ** 2) / 0.0012);
  const X = (x: number) => 240 + x * 200, Y = (v: number) => 110 - v * 34;
  const vals = xs.map(w), mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const rms = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
  const mx = Math.max(...vals), mn = Math.min(...vals);
  return (
    <Fig h={190} label="Peak-to-valley and RMS of a wavefront profile" caption={<>A wavefront with smooth spherical aberration and one narrow bump. <b>PV</b> is set by the two extreme points (here the bump); <b>RMS</b> is the spread of all points around the mean (the green band) and barely notices the bump.</>}>
      <Arrow />
      <rect x={X(-1)} y={Y(mean + rms)} width={400} height={Y(mean - rms) - Y(mean + rms)} className="f2-band" />
      <line x1={X(-1)} y1={Y(mean)} x2={X(1)} y2={Y(mean)} className="f2-mean" />
      <polyline points={xs.map((x) => `${X(x).toFixed(1)},${Y(w(x)).toFixed(1)}`).join(' ')} className="f2-wave" />
      <line x1={460} y1={Y(mx)} x2={460} y2={Y(mn)} className="f2-pv" markerStart="url(#f2-arr)" markerEnd="url(#f2-arr)" />
      <text x={456} y={(Y(mx) + Y(mn)) / 2} textAnchor="end" className="tiny">PV</text>
      <text x={X(-1) + 4} y={Y(mean + rms) - 4} className="tiny f2-band-t">± 1 RMS around the mean</text>
      <text x={X(0.55) + 8} y={Y(mx) + 4} className="tiny">a small defect</text>
      <text x={240} y={184} textAnchor="middle" className="tiny">pupil coordinate</text>
    </Fig>
  );
}

export function PixelsPerSpotFig() {
  const airy = (r: number) => { if (Math.abs(r) < 1e-9) return 1; const x = (3.8317 * r); const j1 = (x: number) => { let s = 0, t = x / 2; for (let k = 0; k < 25; k++) { s += t; t *= -(x * x) / (4 * (k + 1) * (k + 2)); } return s; }; return (2 * j1(x) / x) ** 2; };
  const panel = (x0: number, ppr: number, label: string) => {
    const R = 46, p = R / ppr; // Airy radius in px, pixel size
    const xs = Array.from({ length: 81 }, (_, i) => -2 + i / 20);
    const n = Math.ceil((2 * R * 2) / p) + 1;
    const pix = Array.from({ length: n }, (_, i) => -2 * R + i * p - p / 2 + (n % 2 ? 0 : p / 2)).filter((c) => Math.abs(c) <= 2 * R);
    return (
      <g>
        {pix.map((c) => { const v = airy(c / R); return <rect key={c} x={x0 + c - p / 2} y={120 - 80 * v} width={p} height={80 * v} className="f2-pixel" />; })}
        <polyline points={xs.map((r) => `${(x0 + r * R).toFixed(1)},${(120 - 80 * airy(r)).toFixed(1)}`).join(' ')} className="f2-airy" />
        <line x1={x0 - 2 * R} y1={120} x2={x0 + 2 * R} y2={120} className="axis" />
        <text x={x0} y={140} textAnchor="middle" className="tiny">{label}</text>
      </g>
    );
  };
  return (
    <Fig h={150} label="An Airy spot sampled with large, Nyquist and small pixels" caption={<>The same diffraction spot recorded by three pixel sizes. With one pixel per Airy radius (left) the spot is a few blocks and two nearby spots merge; about 2.3 pixels per Airy radius (Nyquist, middle) keep all the detail the lens can deliver; more (right) add no new detail, only more pixels, each catching fewer photons.</>} scale="Airy profile computed; pixel values are the profile at pixel centers.">
      {panel(85, 1, 'undersampled: 1 px per Airy radius')}
      {panel(240, 2.3, 'Nyquist: ≈ 2.3 px')}
      {panel(395, 5, 'oversampled: 5 px')}
    </Fig>
  );
}

export function PixelChainFig() {
  const steps = [
    { x: 30, t: 'photon' }, { x: 100, t: 'microlens' }, { x: 170, t: 'color filter' }, { x: 240, t: 'photodiode: charge well' },
    { x: 330, t: 'amplifier' }, { x: 395, t: 'ADC' }, { x: 455, t: 'number (DN)' },
  ];
  return (
    <Fig h={180} pad={[0, 8, 0, 0]} label="Inside a pixel: from photon to number" caption={<>A photon is focused by the <b>microlens</b>, passes a <b>color filter</b>, and, with probability QE (quantum efficiency), frees one electron in the <b>photodiode</b>. Electrons collect in a well that holds at most the <b>full-well capacity</b>. At readout the charge is converted to a voltage (adding <b>read noise</b>), amplified by a gain (ISO) and digitized by the <b>ADC</b> into a number.</>}>
      <Arrow />
      <path d="M 18 40 q 6 -8 12 0 t 12 0 t 12 0" className="f2-photon" />
      <ellipse cx={100} cy={70} rx={24} ry={12} className="f2-microlens" />
      <rect x={152} y={60} width={36} height={18} className="f2-filter" />
      <rect x={212} y={86} width={56} height={70} rx={3} className="f2-well" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <circle key={i} cx={222 + (i % 4) * 12} cy={146 - Math.floor(i / 4) * 12} r={4} className="f2-electron" />)}
      <line x1={212} y1={100} x2={268} y2={100} className="f2-fw" /><text x={272} y={103} className="tiny">full well</text>
      <polygon points="312,96 312,136 346,116" className="f2-amp" />
      <rect x={378} y={100} width={36} height={32} rx={3} className="f2-adc" /><text x={396} y={120} textAnchor="middle" className="tiny">ADC</text>
      <text x={455} y={121} textAnchor="middle" className="f2-dn">1 234</text>
      <line x1={42} y1={50} x2={84} y2={64} className="flow" markerEnd="url(#f2-arr)" />
      <line x1={100} y1={82} x2={168} y2={70} className="flow" />
      <line x1={170} y1={78} x2={236} y2={92} className="flow" markerEnd="url(#f2-arr)" />
      <line x1={268} y1={120} x2={310} y2={116} className="flow" markerEnd="url(#f2-arr)" />
      <line x1={346} y1={116} x2={376} y2={116} className="flow" markerEnd="url(#f2-arr)" />
      <line x1={414} y1={116} x2={432} y2={116} className="flow" markerEnd="url(#f2-arr)" />
      {steps.map((s) => <text key={s.t} x={s.x} y={30 + (s.x === 240 ? 50 : s.x > 300 ? 60 : 0)} textAnchor="middle" className="tiny f2-step">{s.t}</text>)}
      <text x={240} y={172} textAnchor="middle" className="tiny">QE × photons → electrons (shot noise √N) · + dark current · + read noise → × gain → quantized</text>
    </Fig>
  );
}

export const MORE_FIGURES: Record<string, () => ReactNode> = {
  'working-distance': () => <WorkingDistanceFig />,
  'fov-focal': () => <FovFocalFig />,
  'pv-rms': () => <PvRmsFig />,
  'pixels-per-spot': () => <PixelsPerSpotFig />,
  'pixel-chain': () => <PixelChainFig />,
  'dof-focus': () => <DofFig />,
};
