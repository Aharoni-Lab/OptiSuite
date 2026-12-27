/**
 * the microscopy chapter, part 1: how much light does an objective collect? An emitter sends photons in random 3D
 * directions; each one is drawn at its true polar angle θ from the optical axis (azimuth folded into
 * left/right), so a photon is collected exactly when it is drawn inside the cone θ ≤ α.
 */
import { useId, useMemo, useRef, useState } from 'react';
import { Kind, Segmented, Slider, useAnimation } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { MEDIA, type Medium, axialRes, collectionFraction, halfAngle, lateralRes, rng } from './physics';

const MAX_NA: Record<Medium, number> = { air: 0.95, water: 1.27, glycerol: 1.35, oil: 1.49 };

const E = { x: 170, y: 118 }; // emitter
const LENS_Y = 46; // bottom of the front lens

interface Photon { th: number; side: 1 | -1; r: number; hit: boolean }

export function NaCollection() {
  const [medium, setMedium] = useState<Medium>('oil');
  const [na, setNa] = useState(1.4);
  const [playing, setPlaying] = useState(true);
  const [counts, setCounts] = useState({ emitted: 0, caught: 0 });
  const photons = useRef<Photon[]>([]);
  const rand = useRef(rng(9));
  const n = MEDIA[medium];
  const naEff = Math.min(na, MAX_NA[medium]);
  const alpha = halfAngle(naEff, n);
  const eta = collectionFraction(naEff, n);
  const [, tick] = useState(0);
  const spawn = useRef(0);
  useAnimation(playing, 1, (dt) => {
    const r = rand.current;
    spawn.current += dt * 40;
    let em = 0, ca = 0;
    while (spawn.current >= 1) {
      spawn.current -= 1;
      const cos = 2 * r() - 1; // isotropic in 3D: cos θ uniform
      const th = Math.acos(cos), hit = th <= alpha;
      photons.current.push({ th, side: r() < 0.5 ? 1 : -1, r: 4, hit });
      em++; if (hit) ca++;
    }
    for (const p of photons.current) p.r += dt * 110;
    // collected photons disappear into the front lens; the rest leave the picture
    photons.current = photons.current.filter((p) => (p.hit ? E.y - p.r * Math.cos(p.th) > LENS_Y : p.r < 170));
    if (em) setCounts((c) => ({ emitted: c.emitted + em, caught: c.caught + ca }));
    tick((x) => x + 1);
  });
  const clip = `clip${useId().replace(/:/g, '')}`;
  const reset = () => { photons.current = []; setCounts({ emitted: 0, caught: 0 }); };

  const half = Math.min(166, (E.y - LENS_Y) * Math.tan(alpha)); // half-width of the cone at the lens
  const cone = `${E.x},${E.y} ${E.x - half},${LENS_Y} ${E.x + half},${LENS_Y}`;
  const nas = useMemo(() => Array.from({ length: 150 }, (_, i) => 0.01 + i * 0.01), []);
  const curve = (m: Medium) => ({ x: nas.filter((v) => v <= MAX_NA[m]), y: nas.filter((v) => v <= MAX_NA[m]).map((v) => 100 * collectionFraction(v, MEDIA[m])) });
  const lat = lateralRes(520, naEff), ax = axialRes(520, naEff, n);
  const s = 40; // px per µm in the PSF inset
  return (
    <div className="demo micro">
      <div className="row tight">
        <Segmented small value={medium} onChange={(m) => { setMedium(m); setNa(Math.min(na, MAX_NA[m])); reset(); }} options={[{ value: 'air', label: 'Air n = 1.00' }, { value: 'water', label: 'Water 1.33' }, { value: 'glycerol', label: 'Glycerol 1.47' }, { value: 'oil', label: 'Oil 1.52' }]} />
        <button className="btn" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="btn" onClick={reset}>Reset count</button>
      </div>
      <Slider label="Numerical aperture NA = n sin α" value={naEff} min={0.05} max={MAX_NA[medium]} step={0.01} onChange={(v) => { setNa(v); reset(); }} />
      <div className="micro-2col">
        <figure className="fig">
          <svg viewBox="0 0 340 230" role="img" aria-label="Photons leaving a fluorescent molecule; those inside the objective's cone are collected">
            <defs><clipPath id={clip}><rect x={0} y={0} width={340} height={230} /></clipPath></defs>
            <rect x={0} y={LENS_Y} width={340} height={230 - LENS_Y} className={`medium m-${medium}`} />
            <text x={6} y={224} className="tiny">{medium} (n = {n.toFixed(2)})</text>
            <polygon points={cone} className="na-cone" />
            <path d={`M${E.x - half - 4},${LENS_Y} Q${E.x},${LENS_Y - 34} ${E.x + half + 4},${LENS_Y} Z`} className="obj-front" />
            <text x={E.x} y={LENS_Y - 3} textAnchor="middle" className="tiny">objective front lens</text>
            <g clipPath={`url(#${clip})`}>{photons.current.map((p, i) => {
              const x = E.x + p.side * p.r * Math.sin(p.th), y = E.y - p.r * Math.cos(p.th);
              return <circle key={i} cx={x} cy={y} r={2.2} className={p.hit ? 'ph-hit' : 'ph-miss'} />;
            })}</g>
            <circle cx={E.x} cy={E.y} r={5} className="emitter" />
            <path d={`M${E.x},${E.y - 40} A40,40 0 0 1 ${E.x + 40 * Math.sin(alpha)},${E.y - 40 * Math.cos(alpha)}`} className="angle-arc" />
            <text x={E.x + 44 * Math.sin(alpha / 2) + 3} y={E.y - 44 * Math.cos(alpha / 2)} className="tiny">α = {(alpha * 180 / Math.PI).toFixed(0)}°</text>
          </svg>
          <figcaption>Photons leave a molecule in all directions. Only those inside the cone of half-angle α reach the objective: <b>{(100 * eta).toFixed(1)}%</b> of them (counted here: {counts.emitted ? (100 * counts.caught / counts.emitted).toFixed(1) : '–'}% of {counts.emitted}). Each dot is drawn at its true angle from the axis; few travel near the axis because there is little solid angle there. <span className="fig-kind">Schematic.</span></figcaption>
        </figure>
        <div>
          <LinePlot height={190} xLabel="NA" yLabel="light collected (%)" series={[
            { ...curve('air'), label: 'air' }, { ...curve('water'), label: 'water' }, { ...curve('oil'), label: 'oil' },
          ]} vlines={[{ x: naEff, color: '#d9532c' }]} yRange={[0, 50]} xRange={[0, 1.5]} legend="tl" />
          <figure className="fig">
            <svg viewBox="0 0 340 120" role="img" aria-label="Size of the focal spot (PSF) in x and z, to scale">
              <ellipse cx={80} cy={58} rx={Math.min(70, lat * s)} ry={Math.min(52, ax * s)} className="psf-ell" />
              <line x1={80} y1={4} x2={80} y2={112} className="axis" />
              <text x={80} y={119} textAnchor="middle" className="tiny">focal spot, side view (x–z), to scale</text>
              <line x1={190} y1={100} x2={190 + s} y2={100} className="scalebar" /><text x={190 + s / 2} y={112} textAnchor="middle" className="tiny">1 µm</text>
              <text x={180} y={30} className="tiny">lateral 0.61λ/NA = {lat.toFixed(2)} µm</text>
              <text x={180} y={46} className="tiny">axial 2nλ/NA² = {ax.toFixed(2)} µm{ax * s > 52 ? ' (clipped)' : ''}</text>
              <text x={180} y={62} className="tiny">λ = 520 nm</text>
            </svg>
          </figure>
        </div>
      </div>
      <p className="note">Collected fraction = solid angle of the cone ÷ 4π = (1 − cos α)/2, for an isotropic emitter (randomly oriented molecules). The medium caps the NA: an air objective cannot exceed NA 1, and only immersion lets light at steep angles stay in the cone. <Kind k="exact" /> Resolution formulas are the usual paraxial estimates. <Kind k="approx" /></p>
    </div>
  );
}
