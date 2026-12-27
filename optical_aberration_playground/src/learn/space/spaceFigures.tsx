/**
 * Glossary schematics for the space-telescope chapter: angles and arcseconds, atmospheric seeing,
 * diffraction limited, the Maréchal curve, segment piston, speckles, deformable mirrors, angular
 * resolution, PSF ellipticity, the null corrector, high-contrast imaging, segmented mirrors,
 * telescope designs, weak lensing, phase retrieval and coronagraphs. Same conventions as figures2.tsx.
 */
import type { ReactNode } from 'react';
import { airy } from '../../engine/fourier';

/** `pad` widens the frame [left, right, top, bottom] where a label needs room beyond the drawing. */
function Fig({ children, caption, w = 480, h = 200, label, scale = 'Schematic, not to scale.', pad: [l, r, t, b] = [0, 0, 0, 0] }: { children: ReactNode; caption: ReactNode; w?: number; h?: number; label: string; scale?: string; pad?: [number, number, number, number] }) {
  return (
    <figure className="fig fig-wide sp-gfig">
      <svg viewBox={`${-l} ${-t} ${w + l + r} ${h + t + b}`} role="img" aria-label={label}>{children}</svg>
      <figcaption>{caption} <span className="fig-kind">{scale}</span></figcaption>
    </figure>
  );
}
type P = [number, number];
const pts = (p: P[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const BLUE = '#2f6fdb', ORANGE = '#e07a1f', GREEN = '#1a9e77', RED = '#d9532c';
const fill = (c: string, o = 1) => ({ fill: c, fillOpacity: o });
const Arr = ({ id }: { id: string }) => <defs><marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style={fill('currentColor')} /></marker></defs>;
const hex = (cx: number, cy: number, a: number): P[] => Array.from({ length: 6 }, (_, k) => [cx + a * Math.cos((k * Math.PI) / 3), cy + a * Math.sin((k * Math.PI) / 3)]);
/** Star image drawn as concentric translucent disks (bright core). */
const Star = ({ x, y, r, c = '#f2c14e', sx = 1, sy = 1, rot = 0 }: { x: number; y: number; r: number; c?: string; sx?: number; sy?: number; rot?: number }) => (
  <g transform={`translate(${x},${y}) rotate(${rot}) scale(${sx},${sy})`}>
    {[1, 0.7, 0.45, 0.25].map((k) => <circle key={k} r={r * k} style={fill(c, 0.3)} />)}
  </g>
);

export function ArcsecondFig() {
  const X = (v: number) => 30 + ((Math.log10(v) + 2) / 5.6) * 420;
  const marks: [number, string, string][] = [[1800, 'full Moon', BLUE], [40, 'Jupiter', BLUE], [1, 'seeing from the ground', ORANGE], [0.065, 'JWST at 2 µm', GREEN], [0.043, 'Hubble at 0.5 µm', GREEN]];
  return (
    <Fig h={210} caption={<>An <b>arcsecond</b> is a tiny angle. Seeing from the ground blurs stars to about 1″; space telescopes reach a few hundredths of an arcsecond.</>} label="Degrees, arcminutes and arcseconds, with examples on a logarithmic scale" scale="Angles on a logarithmic scale; the coin is not to scale.">
      <Arr id="sg-a1" />
      <text x={10} y={18} className="fig-title">1° = 60 arcminutes (60′) · 1′ = 60 arcseconds (60″) · so 1″ = 1/3600 of a degree</text>
      <circle cx={40} cy={70} r={6} style={fill(ORANGE)} />
      <line x1={46} y1={68} x2={420} y2={52} stroke="currentColor" /><line x1={46} y1={72} x2={420} y2={88} stroke="currentColor" />
      <rect x={420} y={50} width={6} height={40} style={fill(BLUE, 0.6)} />
      <text x={44} y={100} className="tiny">your eye</text>
      <text x={423} y={104} textAnchor="middle" className="tiny">a coin, 2.4 cm wide</text>
      <text x={230} y={50} textAnchor="middle" className="tiny">5 km away: it spans about 1″</text>
      <line x1={30} x2={450} y1={150} y2={150} stroke="var(--muted)" />
      {[0.01, 0.1, 1, 10, 100, 1000, 3600].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={146} y2={154} stroke="var(--muted)" /><text x={X(v)} y={166} textAnchor="middle" className="tiny">{v === 3600 ? '1°' : `${v}″`}</text></g>)}
      {marks.map(([v, t, c], i) => <g key={t}><circle cx={X(v)} cy={150} r={4} style={fill(c)} /><text x={X(v)} y={i % 2 ? 190 : 136} textAnchor="middle" className="tiny" style={{ fill: c }}>{t}</text></g>)}
    </Fig>
  );
}

export function SeeingFig() {
  const wave = (y0: number, amp: number, seed: number) => pts(Array.from({ length: 41 }, (_, i) => [150 + i * 3, y0 + amp * Math.sin(i * 0.55 + seed) * Math.sin(i * 0.17 + seed * 2)]));
  return (
    <Fig h={230} caption={<><b>Seeing</b>: turbulent air wrinkles the flat wavefront from a star, so a ground telescope sees a blurred, moving spot. Above the air, the image is limited only by diffraction.</>} pad={[8, 0, 0, 0]} label="Starlight crossing the turbulent atmosphere before reaching a ground telescope, compared with a space telescope">
      <Star x={210} y={16} r={8} />
      <text x={226} y={20} className="tiny">a star: a point, very far away</text>
      {[40, 52, 64].map((y) => <polyline key={y} points={wave(y, 0, 0)} stroke={BLUE} />)}
      <text x={285} y={56} className="tiny">flat wavefronts</text>
      <rect x={130} y={80} width={160} height={46} rx={10} style={fill('#8fb3d9', 0.25)} />
      {[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={150 + k * 30} cy={103} r={9 + (k % 2) * 3} style={{ fill: 'none', stroke: '#8fb3d9' }} />)}
      <text x={300} y={100} className="tiny">turbulent air: warm and</text>
      <text x={300} y={111} className="tiny">cold cells bend light differently</text>
      {[140, 152].map((y, i) => <polyline key={y} points={wave(y, 5, i + 1)} stroke={BLUE} />)}
      <text x={285} y={150} className="tiny">wrinkled wavefronts</text>
      <path d="M165,186 Q210,174 255,186" stroke="currentColor" strokeWidth={2} />
      <text x={210} y={200} textAnchor="middle" className="tiny">ground telescope</text>
      <g transform="translate(360,190)">{[[-4, -3], [3, 2], [-1, 4], [5, -4], [0, 0]].map(([dx, dy], i) => <circle key={i} cx={dx * 1.5} cy={dy * 1.5} r={4} style={fill('#f2c14e', 0.45)} />)}<circle r={13} style={{ fill: 'none', stroke: ORANGE, strokeDasharray: '2 2' }} /></g>
      <text x={360} y={220} textAnchor="middle" className="tiny" style={{ fill: ORANGE }}>image: a dancing blur about 1″ wide</text>
      <path d="M30,46 Q60,38 90,46" stroke="currentColor" strokeWidth={2} />
      <text x={60} y={30} textAnchor="middle" className="tiny">space telescope, above the air</text>
      <Star x={60} y={76} r={4} />
      <text x={60} y={96} textAnchor="middle" className="tiny" style={{ fill: GREEN }}>image: a sharp Airy pattern</text>
    </Fig>
  );
}

export function DiffractionLimitedFig() {
  const W = 480, x0 = 40, y0 = 170, sx = 30, sy = 140;
  const prof = (S: number, halo: number) => pts(Array.from({ length: 121 }, (_, i) => {
    const v = (i / 120) * 12, core = S * airy(v), h = (1 - S) * halo * Math.exp(-((v / 5) ** 2)) * 0.5;
    return [x0 + v * sx, y0 - (core + h) * sy];
  }));
  return (
    <Fig w={W} h={200} caption={<><b>Diffraction limited</b> means the star image keeps almost all its peak (Strehl ≥ 0.8). Aberrations do not make the core wider at first; they move light out of it into a halo.</>} label="Radial profiles of a perfect star image, a diffraction-limited one and an aberrated one" scale="Profiles computed: Airy core scaled by the Strehl ratio plus a schematic halo.">
      <line x1={x0} x2={x0 + 12 * sx} y1={y0} y2={y0} stroke="var(--muted)" />
      <line x1={x0} x2={x0} y1={y0} y2={20} stroke="var(--muted)" />
      <polyline points={prof(1, 0)} stroke="currentColor" strokeWidth={1.6} />
      <polyline points={prof(0.8, 1)} stroke={GREEN} strokeWidth={1.6} />
      <polyline points={prof(0.3, 1)} stroke={RED} strokeWidth={1.6} />
      <text x={x0 + 4} y={28} className="tiny">perfect: peak 1</text>
      <text x={x0 + 55} y={y0 - 0.8 * sy + 4} className="tiny" style={{ fill: GREEN }}>Strehl 0.8: diffraction limited</text>
      <text x={x0 + 55} y={y0 - 0.3 * sy - 2} className="tiny" style={{ fill: RED }}>Strehl 0.3: light moved into a halo</text>
      <text x={x0 + 6 * sx} y={y0 + 16} textAnchor="middle" className="tiny">distance from the center of the star image →</text>
      <text x={x0 + 9 * sx} y={60} className="tiny">same width, lower peak</text>
    </Fig>
  );
}

export function MarechalFig() {
  const W = 480, x0 = 50, y0 = 170, sx = 2000, sy = 140;
  const curve = pts(Array.from({ length: 101 }, (_, i) => { const s = (i / 100) * 0.2; return [x0 + s * sx, y0 - Math.exp(-((2 * Math.PI * s) ** 2)) * sy]; }));
  const s8 = Math.sqrt(-Math.log(0.8)) / (2 * Math.PI);
  return (
    <Fig w={W} h={205} caption={<>The <b>Maréchal curve</b>: the peak of a star image falls quickly with rms wavefront error. Below about λ/13 the telescope counts as diffraction limited.</>} label="Strehl ratio versus rms wavefront error, the Maréchal curve" scale="Computed: S = exp[−(2πσ/λ)²].">
      <line x1={x0} x2={x0 + 0.2 * sx} y1={y0} y2={y0} stroke="var(--muted)" />
      <line x1={x0} x2={x0} y1={y0} y2={y0 - sy} stroke="var(--muted)" />
      {[0, 0.05, 0.1, 0.15, 0.2].map((v) => <text key={v} x={x0 + v * sx} y={y0 + 13} textAnchor="middle" className="tiny">{v === 0 ? '0' : `λ/${Math.round(1 / v)}`}</text>)}
      {[0, 0.5, 1].map((v) => <text key={v} x={x0 - 6} y={y0 - v * sy + 3} textAnchor="end" className="tiny">{v}</text>)}
      <polyline points={curve} stroke={BLUE} strokeWidth={1.8} />
      <line x1={x0} x2={x0 + s8 * sx} y1={y0 - 0.8 * sy} y2={y0 - 0.8 * sy} stroke={GREEN} strokeDasharray="4 3" />
      <line x1={x0 + s8 * sx} x2={x0 + s8 * sx} y1={y0 - 0.8 * sy} y2={y0} stroke={GREEN} strokeDasharray="4 3" />
      <text x={x0 + s8 * sx + 6} y={y0 - 0.8 * sy - 6} className="tiny" style={{ fill: GREEN }}>Strehl 0.8 at σ ≈ λ/13: “diffraction limited”</text>
      <text x={x0 + 0.1 * sx} y={y0 + 28} textAnchor="middle" className="tiny">rms wavefront error σ, as a fraction of the wavelength</text>
      <text x={x0 - 30} y={y0 - sy - 8} className="tiny">Strehl ratio</text>
    </Fig>
  );
}

export function SegmentPistonFig() {
  return (
    <Fig h={190} caption={<><b>Piston</b>: one segment sits higher than its neighbors, so its light is delayed and no longer adds in step with the rest.</>} pad={[0, 10, 0, 0]} label="Three mirror segments, the middle one raised, and the step it puts in the reflected wavefront">
      <Arr id="sg-a2" />
      {[[60, 120], [180, 108], [300, 120]].map(([x, y], i) => <rect key={i} x={x} y={y} width={110} height={14} rx={2} style={fill(i === 1 ? ORANGE : '#c9a43a', 0.7)} />)}
      <line x1={175} x2={175} y1={108} y2={120} stroke="currentColor" />
      <text x={165} y={140} textAnchor="end" className="tiny">step h</text>
      <polyline points="40,40 440,40" stroke={BLUE} strokeWidth={1.5} />
      <text x={40} y={32} className="tiny" style={{ fill: BLUE }}>incoming wavefront (flat)</text>
      {[110, 235, 355].map((x) => <line key={x} x1={x} x2={x} y1={46} y2={102} stroke={BLUE} markerEnd="url(#sg-a2)" opacity={0.6} />)}
      <polyline points="40,84 175,84 175,60 290,60 290,84 410,84" stroke={RED} strokeWidth={1.8} />
      <text x={300} y={74} className="tiny" style={{ fill: RED }}>reflected wavefront: a step of 2h</text>
      <text x={20} y={176} className="tiny">On reflection the light travels to the surface and back, so a mirror height error h becomes a wavefront error 2h.</text>
      <text x={20} y={188} className="tiny">JWST’s segments must match to a few tens of nanometers.</text>
    </Fig>
  );
}

export function SpeckleFig() {
  const ripple = pts(Array.from({ length: 81 }, (_, i) => [30 + i * 2.2, 110 + 6 * Math.sin((i / 80) * 2 * Math.PI * 4)]));
  return (
    <Fig h={200} caption={<><b>Speckles</b>: a nanometer ripple on a mirror scatters starlight into faint spots next to the star, at a distance set by the ripple’s spatial frequency.</>} pad={[0, 16, 0, 0]} label="A rippled mirror surface and the pair of speckles it scatters next to a hidden star">
      <polyline points={ripple} stroke="#c9a43a" strokeWidth={3} />
      <text x={30} y={140} className="tiny">mirror surface with a tiny ripple:</text>
      <text x={30} y={152} className="tiny">4 cycles across the mirror, nanometers high</text>
      <text x={120} y={86} textAnchor="middle" className="tiny">acts like a faint diffraction grating</text>
      <line x1={250} x2={460} y1={110} y2={110} stroke="var(--muted)" />
      <circle cx={355} cy={110} r={14} style={fill('#111')} />
      <text x={355} y={138} textAnchor="middle" className="tiny">star, blocked by the coronagraph</text>
      {[-1, 1].map((s) => <g key={s}><Star x={355 + s * 64} y={110} r={7} c={ORANGE} /><text x={355 + s * 64} y={92} textAnchor="middle" className="tiny" style={{ fill: ORANGE }}>speckle</text></g>)}
      <text x={355} y={170} textAnchor="middle" className="tiny">at ±4 λ/D: the ripple’s frequency sets where the speckles appear,</text>
      <text x={355} y={182} textAnchor="middle" className="tiny">its height sets how bright they are. They look just like planets.</text>
    </Fig>
  );
}

export function DeformableMirrorFig() {
  const surf = (k: number) => pts(Array.from({ length: 61 }, (_, i) => [140 + i * 3.3, 110 + k * 7 * Math.sin(i * 0.25)]));
  return (
    <Fig h={200} caption={<>A <b>deformable mirror</b> changes its shape with actuators to cancel wavefront errors as they are measured.</>} label="A deformable mirror: actuators push a thin face sheet to cancel a distorted wavefront">
      <Arr id="sg-a3" />
      <polyline points={surf(-1)} stroke="#c9a43a" strokeWidth={3} />
      {Array.from({ length: 9 }, (_, k) => { const x = 146 + k * 23.5, y = 110 - 7 * Math.sin(((x - 140) / 3.3) * 0.25); return <g key={k}><line x1={x} x2={x} y1={y + 3} y2={150} stroke="var(--muted)" strokeWidth={4} /><rect x={x - 6} y={150} width={12} height={10} style={fill('var(--muted)', 0.6)} /></g>; })}
      <text x={240} y={178} textAnchor="middle" className="tiny">actuators push and pull a thin mirror face sheet (here 9 across; real ones have tens to thousands)</text>
      <polyline points={pts(Array.from({ length: 31 }, (_, i) => [20 + i * 3, 50 + 7 * Math.sin(i * 0.5)]))} stroke={RED} strokeWidth={1.6} />
      <text x={20} y={34} className="tiny" style={{ fill: RED }}>distorted wavefront in</text>
      <line x1={115} x2={150} y1={60} y2={95} stroke="currentColor" markerEnd="url(#sg-a3)" />
      <line x1={330} x2={370} y1={95} y2={60} stroke="currentColor" markerEnd="url(#sg-a3)" />
      <polyline points="380,50 470,50" stroke={GREEN} strokeWidth={1.6} />
      <text x={380} y={34} className="tiny" style={{ fill: GREEN }}>flat wavefront out</text>
      <text x={240} y={196} textAnchor="middle" className="tiny">The mirror takes half the opposite shape of the error (reflection doubles it), so the errors cancel.</text>
    </Fig>
  );
}

export function AngularResolutionFig() {
  const W = 480, x0 = 60, y0 = 150, sx = 18, sy = 110, sep = 1.22 * Math.PI; // Rayleigh separation in v units (v = π D θ/λ)
  const prof = (c: number) => pts(Array.from({ length: 161 }, (_, i) => { const v = -6 + (i / 160) * 18; return [x0 + (v + 6) * sx, y0 - airy(v - c) * sy]; }));
  const sum = pts(Array.from({ length: 161 }, (_, i) => { const v = -6 + (i / 160) * 18; return [x0 + (v + 6) * sx, y0 - (airy(v) + airy(v - sep)) * sy * 0.5]; }));
  return (
    <Fig w={W} h={190} caption={<><b>Angular resolution</b>: two stars can just be told apart when they are about 1.22 λ/D apart.</>} label="Two stars separated by the Rayleigh angle 1.22 λ/D" scale="Computed Airy profiles.">
      <line x1={x0} x2={x0 + 18 * sx} y1={y0} y2={y0} stroke="var(--muted)" />
      <polyline points={prof(0)} stroke={BLUE} strokeWidth={1.3} />
      <polyline points={prof(sep)} stroke={ORANGE} strokeWidth={1.3} />
      <polyline points={sum} stroke="currentColor" strokeWidth={1.8} strokeDasharray="5 3" />
      <line x1={x0 + 6 * sx} x2={x0 + (6 + sep) * sx} y1={y0 + 14} y2={y0 + 14} stroke="currentColor" />
      <text x={x0 + (6 + sep / 2) * sx} y={y0 + 28} textAnchor="middle" className="tiny">θ = 1.22 λ/D: the peak of one star sits on the first dark ring of the other</text>
      <text x={x0 + 13 * sx} y={60} className="tiny">dashed: what you see (their sum)</text>
      <text x={x0 + 13 * sx} y={72} className="tiny">a dip between them: just resolved</text>
      <text x={20} y={20} className="tiny">λ/D in radians × 206 265 = arcseconds. Bigger mirror or shorter wavelength → smaller angle → finer detail.</text>
    </Fig>
  );
}

export function PsfEllipticityFig() {
  return (
    <Fig h={190} caption={<><b>PSF ellipticity</b> describes how stretched a star image is. It is drawn as a whisker, and it stretches every galaxy in the image the same way.</>} label="A round and an elongated star image, their whisker symbols, and a galaxy stretched by the same amount">
      <text x={20} y={18} className="fig-title">How elongated is a star image?</text>
      <Star x={70} y={80} r={20} />
      <text x={70} y={120} textAnchor="middle" className="tiny">round: ellipticity 0</text>
      <Star x={190} y={80} r={20} sx={1.35} sy={0.75} rot={-30} />
      <text x={190} y={120} textAnchor="middle" className="tiny">elongated: e = (a − b)/(a + b) ≈ 0.3</text>
      <line x1={70} x2={70} y1={150} y2={150} stroke={ORANGE} strokeWidth={4} strokeLinecap="round" />
      <circle cx={70} cy={150} r={2} style={fill(ORANGE)} />
      <line x1={190 - 26} y1={150 + 15} x2={190 + 26} y2={150 - 15} stroke={ORANGE} strokeWidth={4} strokeLinecap="round" />
      <text x={130} y={182} textAnchor="middle" className="tiny">whisker: length = how elongated, direction = which way</text>
      <ellipse cx={380} cy={80} rx={30} ry={22} style={fill('#b49ae6', 0.5)} />
      <text x={380} y={124} textAnchor="middle" className="tiny">a galaxy, blurred by that PSF,</text>
      <text x={380} y={136} textAnchor="middle" className="tiny">also looks stretched along it:</text>
      <text x={380} y={148} textAnchor="middle" className="tiny">a fake lensing signal unless corrected</text>
    </Fig>
  );
}

export function NullCorrectorFig() {
  return (
    <Fig h={190} caption={<>A <b>null corrector</b> lets an interferometer check an aspheric mirror against its design shape.</>} pad={[0, 24, 0, 14]} label="Testing an aspheric mirror with an interferometer and a null corrector">
      <Arr id="sg-a4" />
      <rect x={20} y={80} width={60} height={34} rx={4} style={fill('var(--muted)', 0.3)} />
      <text x={50} y={128} textAnchor="middle" className="tiny">interferometer</text>
      {[130, 160].map((x) => <ellipse key={x} cx={x} cy={97} rx={6} ry={22} className="lens" />)}
      <text x={145} y={136} textAnchor="middle" className="tiny">null corrector</text>
      <text x={145} y={148} textAnchor="middle" className="tiny">(lenses that turn a sphere into the asphere)</text>
      <line x1={80} x2={124} y1={97} y2={97} stroke={RED} markerEnd="url(#sg-a4)" />
      {[-1, 1].map((s) => <line key={s} x1={166} y1={97 + s * 18} x2={390} y2={97 + s * 70} stroke={RED} opacity={0.7} />)}
      <path d="M400,20 Q370,97 400,174" stroke="#c9a43a" strokeWidth={4} />
      <text x={392} y={12} textAnchor="middle" className="tiny">mirror under test</text>
      <g transform="translate(440,40)"><rect x={-18} y={-16} width={36} height={32} rx={3} style={fill('var(--bg)')} stroke="var(--border)" />{[-10, -4, 2, 8].map((y) => <line key={y} x1={-14} x2={14} y1={y} y2={y} stroke={BLUE} />)}</g>
      <text x={440} y={70} textAnchor="middle" className="tiny">straight fringes = “perfect”</text>
      <text x={20} y={176} className="tiny">If the null corrector itself is wrong (Hubble’s had a lens 1.3 mm out of place),</text>
      <text x={20} y={190} className="tiny">the mirror is polished perfectly to the wrong shape.</text>
    </Fig>
  );
}

export function ContrastFig() {
  const Y = (e: number) => 30 + (-e / 10) * 140;
  const marks: [number, string, string][] = [[0, 'the star', '#c9a43a'], [-4.5, 'speckles with no correction (typical)', ORANGE], [-7, 'Roman coronagraph: about 10⁻⁷ or better', GREEN], [-9, 'Jupiter-like planet in reflected light', BLUE], [-10, 'Earth-like planet', BLUE]];
  return (
    <Fig h={200} caption={<><b>Contrast</b> in high-contrast imaging: planets are billions of times fainter than their stars, so starlight and speckles must be suppressed to those levels.</>} label="Brightness of a star, its planets and speckles on a logarithmic scale" scale="Logarithmic scale; values are typical orders of magnitude.">
      <line x1={120} x2={120} y1={Y(0)} y2={Y(-10)} stroke="var(--muted)" strokeWidth={2} />
      {[0, -2, -4, -6, -8, -10].map((e) => <g key={e}><line x1={115} x2={125} y1={Y(e)} y2={Y(e)} stroke="var(--muted)" /><text x={108} y={Y(e) + 3} textAnchor="end" className="tiny">{e === 0 ? '1' : `10${'⁻' + [...String(-e)].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join('')}`}</text></g>)}
      {marks.map(([e, t, c]) => <g key={t}><circle cx={120} cy={Y(e)} r={5} style={fill(c)} /><text x={134} y={Y(e) + 3} className="tiny" style={{ fill: c }}>{t}</text></g>)}
      <text x={20} y={16} className="fig-title">Contrast: brightness relative to the star’s peak</text>
      <text x={330} y={110} className="tiny">each step down is ten times fainter;</text>
      <text x={330} y={122} className="tiny">an Earth-like planet is ten billion</text>
      <text x={330} y={134} className="tiny">times fainter than its star</text>
    </Fig>
  );
}

export function SegmentedMirrorFig() {
  const a = 22, cs: P[] = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { const s = -q - r; if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) > 2 || (q === 0 && r === 0)) continue; cs.push([1.5 * a * q, Math.sqrt(3) * a * (r + q / 2)]); }
  return (
    <Fig h={210} caption={<>A <b>segmented mirror</b> is built from many smaller mirrors that are aligned to act as one.</>} pad={[0, 8, 0, 0]} label="A segmented primary mirror of 18 hexagons">
      <g transform="translate(130,105)">
        {cs.map(([x, y], i) => <polygon key={i} points={pts(hex(x, y, a - 1.5))} style={fill('#d4a72c', 0.8)} stroke="#a9811a" />)}
        <circle r={10} style={fill('var(--bg)')} stroke="var(--muted)" />
      </g>
      <text x={130} y={204} textAnchor="middle" className="tiny">JWST-like: 18 segments, 6.5 m across</text>
      <text x={270} y={50} className="tiny">• one mirror too big to launch → many small ones</text>
      <text x={270} y={66} className="tiny">• each segment has actuators: height (piston),</text>
      <text x={280} y={78} className="tiny">tip, tilt and curvature</text>
      <text x={270} y={94} className="tiny">• they act as one mirror only when aligned</text>
      <text x={280} y={106} className="tiny">to a small fraction of a wavelength (phased)</text>
      <text x={270} y={122} className="tiny">• the edges make the six-pointed diffraction spikes</text>
      <text x={270} y={138} className="tiny">• ground telescopes like Keck use the same idea</text>
    </Fig>
  );
}

export function TelescopeDesignsFig() {
  return (
    <Fig h={210} caption={<>Two-mirror and <b>three-mirror</b> telescopes: more curved mirrors give more freedom to cancel aberrations over a wide field.</>} label="A two-mirror Cassegrain telescope and a three-mirror anastigmat">
      <Arr id="sg-a5" />
      <text x={20} y={16} className="fig-title">Two mirrors (Cassegrain, Ritchey–Chrétien)</text>
      <path d="M200,30 Q186,80 200,130" stroke="#c9a43a" strokeWidth={4} />
      <line x1={196} x2={196} y1={72} y2={88} stroke="var(--bg)" strokeWidth={6} />
      <path d="M90,68 Q94,80 90,92" stroke="#c9a43a" strokeWidth={4} />
      {[-1, 1].map((s) => <g key={s}><polyline points={`20,${80 + s * 40} 196,${80 + s * 40} 92,${80 + s * 10} 230,80`} stroke={RED} opacity={0.75} /></g>)}
      <text x={200} y={146} textAnchor="middle" className="tiny">primary (concave)</text>
      <text x={90} y={110} textAnchor="middle" className="tiny">secondary (convex)</text>
      <circle cx={232} cy={80} r={3} style={fill(GREEN)} /><text x={232} y={96} textAnchor="middle" className="tiny">focus</text>
      <text x={260} y={16} className="fig-title">Three mirrors (TMA)</text>
      <path d="M440,40 Q428,90 440,140" stroke="#c9a43a" strokeWidth={4} />
      <path d="M330,74 Q333,84 330,94" stroke="#c9a43a" strokeWidth={4} />
      <path d="M408,170 Q430,180 452,170" stroke="#c9a43a" strokeWidth={4} />
      <polyline points="270,60 437,60 332,80 430,174 470,120" stroke={RED} opacity={0.75} />
      <polyline points="270,110 437,110 332,88 430,176 470,120" stroke={RED} opacity={0.75} />
      <circle cx={470} cy={120} r={3} style={fill(GREEN)} />
      <text x={440} y={196} textAnchor="middle" className="tiny">tertiary</text>
      <text x={20} y={180} className="tiny">Each extra curved mirror adds freedom to cancel one more aberration:</text>
      <text x={20} y={192} className="tiny">two mirrors fix spherical aberration and coma; three also fix astigmatism and flatten the field.</text>
    </Fig>
  );
}

export function WeakLensingFig() {
  const gal: [number, number, number][] = [];
  for (let k = 0; k < 14; k++) { const ang = (k / 14) * 2 * Math.PI + 0.2 * (k % 3), r = 52 + (k % 4) * 18; gal.push([r * Math.cos(ang), r * Math.sin(ang), (ang * 180) / Math.PI + 90]); }
  return (
    <Fig h={220} caption={<><b>Weak lensing</b>: mass in front stretches the images of galaxies behind it around itself, by about 1%.</>} pad={[0, 36, 0, 0]} label="Background galaxies stretched tangentially around a foreground mass">
      <g transform="translate(150,110)">
        <circle r={22} style={fill('#7d6bb5', 0.25)} />
        <circle r={10} style={fill('#7d6bb5', 0.5)} />
        {gal.map(([x, y, rot], i) => <ellipse key={i} cx={x} cy={y} rx={9} ry={6} transform={`rotate(${rot} ${x} ${y})`} style={fill('#b49ae6', 0.7)} />)}
      </g>
      <text x={150} y={214} textAnchor="middle" className="tiny">stretch exaggerated about 20×</text>
      <text x={300} y={60} className="tiny">• a mass in front (a galaxy cluster, dark matter)</text>
      <text x={310} y={72} className="tiny">bends the light of galaxies behind it</text>
      <text x={300} y={90} className="tiny">• their images are stretched around it, typically</text>
      <text x={310} y={102} className="tiny">by about 1%, far too little to see in one galaxy</text>
      <text x={300} y={120} className="tiny">• averaging millions of galaxy shapes reveals it</text>
      <text x={300} y={138} className="tiny">• an elongated PSF stretches them too, so the PSF</text>
      <text x={310} y={150} className="tiny">must be known to a small fraction of 1%</text>
    </Fig>
  );
}

export function PhaseRetrievalFig() {
  const Donut = ({ x, r, hole }: { x: number; r: number; hole: number }) => (
    <g transform={`translate(${x},70)`}><circle r={r} style={fill('#f2c14e', 0.55)} />{hole > 0 && <circle r={hole} style={fill('var(--bg)')} />}<circle r={Math.max(2, r * 0.25)} style={fill('#f2c14e', hole ? 0 : 0.9)} /></g>
  );
  return (
    <Fig h={190} caption={<><b>Phase retrieval</b>: computing the wavefront from a few deliberately defocused images of a star.</>} label="Defocused star images fed to a computer to recover the wavefront">
      <Arr id="sg-a6" />
      <Donut x={50} r={24} hole={10} /><Donut x={120} r={8} hole={0} /><Donut x={190} r={26} hole={9} />
      <text x={50} y={110} textAnchor="middle" className="tiny">defocused −</text>
      <text x={120} y={110} textAnchor="middle" className="tiny">in focus</text>
      <text x={190} y={110} textAnchor="middle" className="tiny">defocused +</text>
      <line x1={225} x2={275} y1={70} y2={70} stroke="currentColor" markerEnd="url(#sg-a6)" />
      <rect x={282} y={48} width={70} height={44} rx={6} style={fill('var(--muted)', 0.25)} />
      <text x={317} y={74} textAnchor="middle" className="tiny">algorithm</text>
      <line x1={356} x2={390} y1={70} y2={70} stroke="currentColor" markerEnd="url(#sg-a6)" />
      <circle cx={430} cy={70} r={28} style={fill(BLUE, 0.3)} />
      <path d="M408,62 Q430,48 452,72 Q436,90 414,80" style={fill(RED, 0.45)} />
      <text x={430} y={114} textAnchor="middle" className="tiny">wavefront map</text>
      <text x={20} y={150} className="tiny">A camera records only brightness, not phase. A focused image hides the phase, but defocused images</text>
      <text x={20} y={162} className="tiny">turn phase errors into visible changes of brightness. An iterative algorithm finds the wavefront that</text>
      <text x={20} y={174} className="tiny">reproduces all the images at once. JWST does this with weak lenses inside its NIRCam camera.</text>
    </Fig>
  );
}

export function CoronagraphFig() {
  return (
    <Fig h={190} caption={<>A <b>coronagraph</b> blocks the light of the star inside the instrument so faint companions can be seen.</>} label="Light path in a coronagraph: the star is blocked at a focal-plane mask and a Lyot stop, the planet passes">
      <Arr id="sg-a7" />
      <ellipse cx={60} cy={80} rx={6} ry={40} className="lens" /><text x={60} y={136} textAnchor="middle" className="tiny">telescope</text>
      <polyline points="20,50 60,50 160,80" stroke="#c9a43a" /><polyline points="20,110 60,110 160,80" stroke="#c9a43a" />
      <polyline points="20,58 60,58 160,98" stroke={BLUE} opacity={0.8} /><polyline points="20,118 60,118 160,98" stroke={BLUE} opacity={0.8} />
      <circle cx={160} cy={80} r={7} style={fill('#111')} />
      <text x={160} y={64} textAnchor="middle" className="tiny">focal-plane mask</text>
      <text x={160} y={136} textAnchor="middle" className="tiny">blocks the star’s image</text>
      <polyline points="160,98 260,60" stroke={BLUE} opacity={0.8} /><polyline points="160,98 260,136" stroke={BLUE} opacity={0.8} />
      <ellipse cx={260} cy={98} rx={6} ry={40} className="lens" />
      <line x1={310} x2={310} y1={40} y2={62} stroke="currentColor" strokeWidth={4} /><line x1={310} x2={310} y1={134} y2={156} stroke="currentColor" strokeWidth={4} />
      <text x={310} y={170} textAnchor="middle" className="tiny">Lyot stop: removes light</text>
      <text x={310} y={181} textAnchor="middle" className="tiny">diffracted by the mask edges</text>
      <polyline points="266,66 400,98" stroke={BLUE} opacity={0.8} /><polyline points="266,130 400,98" stroke={BLUE} opacity={0.8} />
      <rect x={400} y={70} width={8} height={56} style={fill('var(--muted)', 0.6)} />
      <circle cx={404} cy={98} r={3} style={fill(BLUE)} />
      <text x={414} y={94} className="tiny" style={{ fill: BLUE }}>planet</text>
      <text x={20} y={20} className="tiny"><tspan style={{ fill: '#c9a43a' }}>star light</tspan> is blocked; light from a <tspan style={{ fill: BLUE }}>planet</tspan> slightly off axis misses the mask and reaches the detector.</text>
    </Fig>
  );
}

export function ReflectorFig() {
  const c = 90, hs = [-50, -25, 25, 50];
  return (
    <Fig h={180} caption={<>A <b>refractor</b> focuses with a lens, so colors focus apart; a <b>reflector</b> focuses with a curved mirror, which treats all colors the same.</>} label="A lens focusing blue and red at different points next to a mirror focusing them at one point">
      <text x={10} y={14} className="fig-title">Refractor (lens)</text>
      <text x={260} y={14} className="fig-title">Reflector (mirror)</text>
      {hs.map((h) => <g key={h}>
        <polyline points={`10,${c + h} 60,${c + h} 190,${c}`} stroke={BLUE} strokeOpacity={0.7} />
        <polyline points={`10,${c + h + 1.5} 60,${c + h + 1.5} 220,${c}`} stroke={RED} strokeOpacity={0.7} />
        <polyline points={`250,${c + h} ${452 - (h * h) / 560},${c + h} 312,${c}`} stroke={BLUE} strokeOpacity={0.7} />
        <polyline points={`250,${c + h + 1.5} ${452 - (h * h) / 560},${c + h + 1.5} 312,${c}`} stroke={RED} strokeOpacity={0.5} />
      </g>)}
      <path d={`M60,${c - 62} Q74,${c} 60,${c + 62} Q46,${c} 60,${c - 62} Z`} className="lens" />
      <path d={Array.from({ length: 21 }, (_, i) => { const y = -62 + (i / 20) * 124; return `${i ? 'L' : 'M'}${(452 - (y * y) / 560).toFixed(1)},${(c + y).toFixed(1)}`; }).join(' ')} stroke="currentColor" strokeWidth={3} />
      <circle cx={190} cy={c} r={3} style={fill(BLUE)} /><circle cx={220} cy={c} r={3} style={fill(RED)} />
      <text x={205} y={c + 26} textAnchor="middle" className="tiny">blue and red focus apart</text>
      <circle cx={312} cy={c} r={3.5} style={fill(GREEN)} />
      <text x={312} y={c + 26} textAnchor="middle" className="tiny">one focus</text>
      <text x={10} y={172} className="tiny">light crosses the glass; held only at its rim</text>
      <text x={260} y={172} className="tiny">only the surface matters; held from behind</text>
    </Fig>
  );
}

export function EyepieceFig() {
  const c = 90, hs = [-16, 0, 16];
  return (
    <Fig h={180} caption={<>An <b>eyepiece</b> (here a four-lens Plössl) takes the small real image formed by the telescope and sends each point of it to your eye as a parallel beam, so you see it enlarged and relaxed, as if far away.</>} label="Light from the telescope's image passes through two doublets of an eyepiece to the eye">
      <text x={10} y={14} className="fig-title">The telescope makes a tiny image; the eyepiece magnifies it</text>
      <line x1={120} x2={120} y1={c - 22} y2={c + 22} stroke={ORANGE} strokeWidth={2} />
      <text x={120} y={c + 36} textAnchor="middle" className="tiny" style={{ fill: ORANGE }}>image formed by the telescope</text>
      {hs.map((y0) => [-1, 1].map((k) => <polyline key={`${y0}${k}`} points={`20,${c + y0 * 0.2 + k * 30} 120,${c + y0} 222,${c + y0 + (y0 * 0.9) + k * 18} 360,${c + y0 * 3.2 + k * 18}`} stroke={y0 === 0 ? GREEN : BLUE} strokeOpacity={0.6} />))}
      <rect x={196} y={c - 50} width={56} height={100} rx={4} style={fill('currentColor', 0.05)} stroke="var(--border)" />
      {[204, 214, 232, 242].map((x, i) => <path key={x} d={`M${x},${c - 40} Q${x + (i % 2 ? -5 : 6)},${c} ${x},${c + 40} L${x + 4},${c + 40} Q${x + 4 + (i % 2 ? -1 : 6)},${c} ${x + 4},${c - 40} Z`} style={fill(i % 2 ? '#7b5cc4' : BLUE, 0.22)} stroke={i % 2 ? '#7b5cc4' : BLUE} strokeWidth={0.6} />)}
      <text x={224} y={c - 56} textAnchor="middle" className="tiny">eyepiece: two doublets</text>
      <ellipse cx={380} cy={c} rx={10} ry={20} style={fill('currentColor', 0.08)} stroke="var(--border)" />
      <text x={380} y={c + 34} textAnchor="middle" className="tiny">eye</text>
      <text x={10} y={172} className="tiny">magnification = telescope focal length ÷ eyepiece focal length</text>
    </Fig>
  );
}

/**
 * Plössl eyepiece cross-section: two identical achromatic doublets, crown sides facing, flint outside.
 * Rays are traced paraxially through two thin lenses at the doublet centers (focal length F each,
 * separation d): the field stop sits at the front focal plane, and the chief rays of all field points
 * cross at the exit pupil, where the eye goes.
 */
export function PlosslFig() {
  const c = 118, H = 64, F = 260, AX = 256;
  const mir = (x: number) => 2 * AX - x; // doublet 2 is doublet 1 mirrored about x = AX
  // doublet 1: flint (concave front, thin in the middle) cemented to a biconvex crown
  const shapes: [number, number, number, number][] = [[228, 232, 237, 233], [237, 233, 246, 254]];
  const L1 = 242, L2 = mir(L1), d = L2 - L1;
  const f = (F * F) / (2 * F - d), ffd = f * (1 - d / F), stop = L1 - ffd, pupil = L2 + ffd;
  const XSTART = 30, XEND = 408;
  // one surface as a parabola from edge to middle to edge (top to bottom, or bottom to top)
  const surf = (xe: number, xm: number, down: boolean): P[] => Array.from({ length: 15 }, (_, i) => {
    const y = (down ? -H : H) + (i / 14) * (down ? 2 : -2) * H;
    return [xm + (xe - xm) * (y / H) ** 2, c + y];
  });
  const elem = (fe: number, fm: number, be: number, bm: number, m = (x: number) => x) =>
    `M${pts([...surf(fe, fm, true), ...surf(be, bm, false)].map(([x, y]) => [m(x), y] as P)).replace(/ /g, ' L')} Z`;
  const FLINT = '#7b5cc4', CROWN = BLUE;
  const lenses = [false, true].flatMap((flip) => shapes.map(([fe, fm, be, bm], k) => ({ g: k ? CROWN : FLINT, p: elem(fe, fm, be, bm, flip ? mir : undefined) })));
  // paraxial trace of one ray leaving field height h at the stop with slope u, through two thin lenses
  const trace = (h: number, u: number): P[] => {
    const out: P[] = [[XSTART, c - (h + u * (XSTART - stop))], [stop, c - h]];
    let y = h + u * (L1 - stop); out.push([L1, c - y]); u -= y / F;
    y += u * d; out.push([L2, c - y]); u -= y / F;
    out.push([XEND, c - (y + u * (XEND - L2))]);
    return out;
  };
  const fields: [number, string][] = [[40, BLUE], [0, GREEN], [-40, ORANGE]];
  const slope = 1 / 9;
  return (
    <Fig pad={[0, 16, 0, 0]} h={252} caption={<>A <b>Plössl eyepiece</b> is four lenses in two identical achromatic doublets, each a crown-glass lens cemented to a flint-glass lens, with the crown sides facing each other. The telescope's image lies at the field stop; each point of it leaves the eyepiece as a parallel beam, and all the beams cross at the exit pupil, where you put your eye.</>} label="Cross-section of a Plössl eyepiece: field stop, two doublets, rays from three field points crossing at the exit pupil, and the eye">
      <Arr id="pl-a1" />
      <text x={10} y={16} className="fig-title">Plössl eyepiece: 4 lenses in 2 doublets</text>
      <rect x={318} y={26} width={10} height={8} style={fill(CROWN, 0.35)} stroke={CROWN} strokeWidth={0.8} />
      <text x={333} y={33} className="tiny">crown glass (converging)</text>
      <rect x={318} y={40} width={10} height={8} style={fill(FLINT, 0.35)} stroke={FLINT} strokeWidth={0.8} />
      <text x={333} y={47} className="tiny">flint glass (diverging)</text>
      <line x1={XSTART - 16} y1={c} x2={XEND + 36} y2={c} stroke="var(--border)" strokeDasharray="3 3" />
      {fields.map(([h, col]) => [-slope, 0, slope].map((u) => <polyline key={`${h}${u}`} points={pts(trace(h, u))} stroke={col} strokeOpacity={u === 0 ? 0.95 : 0.5} strokeWidth={u === 0 ? 1.5 : 1} />))}
      <text x={XSTART} y={c - 74} className="tiny">light from the telescope</text>
      <line x1={stop} x2={stop} y1={c - 64} y2={c - 48} stroke="currentColor" strokeWidth={3} />
      <line x1={stop} x2={stop} y1={c + 48} y2={c + 64} stroke="currentColor" strokeWidth={3} />
      <text x={stop} y={c + 78} textAnchor="middle" className="tiny">field stop</text>
      <text x={stop} y={c + 90} textAnchor="middle" className="tiny" style={{ fill: ORANGE }}>the telescope's image is here</text>
      {lenses.map(({ g, p }, i) => <path key={i} d={p} style={fill(g, 0.3)} stroke={g} strokeWidth={0.9} />)}
      <text x={AX - 3} y={c - H - 8} textAnchor="end" className="tiny">doublet 1</text>
      <text x={AX + 3} y={c - H - 8} className="tiny">doublet 2</text>
      <line x1={pupil} x2={pupil} y1={c - 24} y2={c + 24} stroke={GREEN} strokeWidth={2} />
      <text x={pupil} y={c - 42} textAnchor="middle" className="tiny" style={{ fill: GREEN }}>exit pupil:</text>
      <text x={pupil} y={c - 31} textAnchor="middle" className="tiny" style={{ fill: GREEN }}>put your eye here</text>
      <line x1={mir(228)} y1={c + 44} x2={pupil} y2={c + 44} stroke="currentColor" markerStart="url(#pl-a1)" markerEnd="url(#pl-a1)" />
      <text x={(mir(228) + pupil) / 2} y={c + 57} textAnchor="middle" className="tiny">eye relief</text>
      <ellipse cx={XEND + 18} cy={c} rx={11} ry={22} style={fill('currentColor', 0.08)} stroke="var(--border)" />
      <text x={XEND + 18} y={c + 36} textAnchor="middle" className="tiny">eye</text>
      <text x={10} y={230} className="tiny">4 lenses · 2 kinds of glass · all spherical surfaces · apparent field about 50° · eye relief about 0.7–0.8 × focal length</text>
      <text x={10} y={244} className="tiny">The two glasses cancel color; the symmetric layout keeps coma and distortion low.</text>
    </Fig>
  );
}

export const SPACE_FIGURES: Record<string, () => ReactNode> = {
  arcsecond: () => <ArcsecondFig />,
  seeing: () => <SeeingFig />,
  'reflecting-telescope': () => <ReflectorFig />,
  eyepiece: () => <EyepieceFig />,
  plossl: () => <PlosslFig />,
  'diffraction-limited': () => <DiffractionLimitedFig />,
  marechal: () => <MarechalFig />,
  'segment-piston': () => <SegmentPistonFig />,
  speckle: () => <SpeckleFig />,
  'deformable-mirror': () => <DeformableMirrorFig />,
  'angular-resolution': () => <AngularResolutionFig />,
  'psf-ellipticity': () => <PsfEllipticityFig />,
  'null-corrector': () => <NullCorrectorFig />,
  'high-contrast': () => <ContrastFig />,
  'segmented-mirror': () => <SegmentedMirrorFig />,
  'telescope-designs': () => <TelescopeDesignsFig />,
  'weak-lensing': () => <WeakLensingFig />,
  'phase-retrieval': () => <PhaseRetrievalFig />,
  coronagraph: () => <CoronagraphFig />,
};
