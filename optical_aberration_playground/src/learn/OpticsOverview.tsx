/**
 * The start of the glossary: an overview of the families of optics (quantum, electromagnetic, wave,
 * Fourier, ray, paraxial), how they nest, which one a problem needs, one experiment answered by each,
 * and an interactive tour of Maxwell's equations.
 */
import { chNum } from './chapters';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Kind, Segmented, Slider, Tex } from '../ui/controls';
import { FIGURES } from './figures';
import { T } from './kit';
import { MaxwellSection } from './Maxwell';
import { NonlinearOverview } from './Nonlinear';
import { useOpenOverview } from './HelpDrawer';

export type FamilyId = 'quantum' | 'em' | 'wave' | 'fourier' | 'ray' | 'paraxial';

interface Family {
  id: FamilyId; name: string; short: string; gl: string; fig: string;
  idea: ReactNode; keeps: string; drops: string; useWhen: string; eq: string[];
}

export const FAMILIES: Family[] = [
  {
    id: 'quantum', name: 'Quantum optics', short: 'Quantum', gl: 'quantum-optics', fig: 'model-quantum',
    idea: <>Light is made of photons: energy arrives in lumps of hν, one detection at a time. The wave only gives the probability of where each photon lands.</>,
    keeps: 'everything: photon counting, shot noise, lasers, entanglement', drops: 'nothing (the most complete model)',
    useWhen: 'very few photons per pixel, photon counting, laser physics, quantum light',
    eq: ['E = h\\nu,\\qquad P(\\mathbf r)\\propto |u(\\mathbf r)|^2'],
  },
  {
    id: 'em', name: 'Electromagnetic optics', short: 'Electromagnetic', gl: 'electromagnetic-optics', fig: 'model-em',
    idea: <>Light is two linked vector fields, E and B, governed by <T id="maxwell-equations">Maxwell's equations</T>. Adds <T id="polarization">polarization</T> and what happens at structures about as small as the wavelength.</>,
    keeps: 'polarization, vector focusing, thin films, gratings, waveguides', drops: 'the graininess of light (many photons → smooth fields)',
    useWhen: 'polarization matters, NA ≳ 0.7, structures ≲ λ (gratings, nanostructures, fibers)',
    eq: ['\\nabla^2\\mathbf E = \\frac{n^2}{c^2}\\frac{\\partial^2 \\mathbf E}{\\partial t^2}', 'c=\\frac{1}{\\sqrt{\\mu_0\\varepsilon_0}}'],
  },
  {
    id: 'wave', name: 'Wave optics (scalar)', short: 'Wave', gl: 'wave-optics', fig: 'model-wave',
    idea: <>Light is one scalar wave u with an amplitude and a phase. Interference and <T id="diffraction">diffraction</T> appear; polarization is ignored.</>,
    keeps: 'interference, diffraction, the wavefront and its phase', drops: 'polarization (one number per point instead of a vector)',
    useWhen: 'the blur from diffraction is comparable to the details you care about',
    eq: ['\\nabla^2 u + k^2 u = 0,\\qquad k = \\frac{2\\pi n}{\\lambda}'],
  },
  {
    id: 'fourier', name: 'Fourier optics', short: 'Fourier', gl: 'fourier-optics', fig: 'model-fourier',
    idea: <>Wave optics at small angles: propagation becomes a convolution, and a lens becomes a Fourier transformer. Imaging is filtering of <T id="spatial-frequency">spatial frequencies</T> (<T id="psf">PSF</T>, <T id="mtf">MTF</T>).</>,
    keeps: 'diffraction-limited imaging, PSF, OTF/MTF, spatial filtering', drops: 'large angles (uses the paraxial, far-field approximation)',
    useWhen: 'image quality and resolution with NA ≲ 0.5: most of this playground',
    eq: ['U_f(x) \\propto \\int U(\\xi)\\,e^{-i2\\pi x\\xi/(\\lambda f)}\\,d\\xi', 'I_{\\text{image}} = I_{\\text{object}} * \\mathrm{PSF}'],
  },
  {
    id: 'ray', name: 'Ray (geometrical) optics', short: 'Ray', gl: 'ray-optics', fig: 'model-ray',
    idea: <>When details are much larger than λ, light travels locally in straight lines that bend at surfaces: <T id="ray">rays</T>. Ray aberrations live here.</>,
    keeps: 'ray paths, Snell refraction, ray tracing, ray aberrations', drops: 'the wavelength (λ → 0): no diffraction, no interference',
    useWhen: 'lens layout, illumination, shadows, aberrations much larger than λ',
    eq: ['n_1\\sin\\theta_1 = n_2\\sin\\theta_2,\\qquad |\\nabla S| = n'],
  },
  {
    id: 'paraxial', name: 'Paraxial (Gaussian) optics', short: 'Paraxial', gl: 'paraxial', fig: 'paraxial',
    idea: <>Rays close to the axis at small angles: sin θ ≈ θ makes every relation linear. A lens just bends a ray by −y/f and images are perfect; aberrations are exactly the departures from this.</>,
    keeps: 'focal lengths, pupils, magnification, NA, f-number', drops: 'everything nonlinear in the angle: all aberrations',
    useWhen: 'first-order design: where the image is and how big',
    eq: ["\\begin{pmatrix}y'\\\\u'\\end{pmatrix} = \\begin{pmatrix}1&0\\\\-1/f&1\\end{pmatrix}\\begin{pmatrix}y\\\\u\\end{pmatrix}"],
  },
];
const famById = (id: FamilyId) => FAMILIES.find((f) => f.id === id)!;

/* ─────────────────────── nested map ─────────────────────── */

const BOXES: { id: FamilyId; x: number; y: number; w: number; h: number; label: string; sub: string; door?: string }[] = [
  { id: 'quantum', x: 4, y: 4, w: 352, h: 290, label: 'Quantum optics', sub: 'light comes in photons' },
  { id: 'em', x: 14, y: 40, w: 332, h: 244, label: 'Electromagnetic optics', sub: "vector fields E, B: Maxwell's equations", door: 'many photons' },
  { id: 'wave', x: 24, y: 76, w: 312, h: 198, label: 'Wave optics (scalar)', sub: 'one wave: interference, diffraction', door: 'ignore polarization' },
  { id: 'ray', x: 34, y: 116, w: 148, h: 148, label: 'Ray optics', sub: 'light as lines', door: 'details ≫ λ' },
  { id: 'paraxial', x: 44, y: 172, w: 128, h: 82, label: 'Paraxial', sub: 'first-order layout', door: 'small angles' },
  { id: 'fourier', x: 192, y: 116, w: 134, h: 148, label: 'Fourier optics', sub: 'lens = Fourier transform', door: 'small angles, far field' },
];
/** Where this playground computes: [family, x, y, what]. */
const APP_SPOTS: [FamilyId, number, number, string][] = [
  ['paraxial', 58, 245, 'system layout, pupils'],
  ['ray', 48, 158, 'ray fans, spot diagrams'],
  ['wave', 216, 98, 'wavefront W, Zernikes'],
  ['fourier', 206, 160, 'PSF, MTF, images'],
];

export function OpticsMap({ sel, onSel, hint }: { sel: FamilyId; onSel: (f: FamilyId) => void; hint?: FamilyId | null }) {
  return (
    <figure className="fig optics-map">
      <svg viewBox="0 0 360 298" role="img" aria-label="Nested families of optics: quantum contains electromagnetic, which contains wave optics, which contains ray optics (with paraxial optics) and Fourier optics">
        {BOXES.map((b) => (
          <g key={b.id} className={`om-box om-${b.id} ${sel === b.id ? 'sel' : ''} ${hint === b.id ? 'hint' : ''}`} onClick={(e) => { e.stopPropagation(); onSel(b.id); }} role="button" tabIndex={0} aria-label={b.label}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel(b.id); } }}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10} />
            <text x={b.x + 8} y={b.y + 14} className="om-label">{b.label}</text>
            <text x={b.x + 8} y={b.y + 25} className="om-sub">{b.sub}</text>
          </g>
        ))}
        {BOXES.filter((b) => b.door).map((b) => {
          const w = b.door!.length * 4.3 + 10;
          return (
            <g key={`d${b.id}`} className="om-door" pointerEvents="none">
              <rect x={b.x + b.w - w - 6} y={b.y - 5.5} width={w} height={11} rx={5.5} />
              <text x={b.x + b.w - w / 2 - 6} y={b.y + 3} textAnchor="middle">{b.door}</text>
            </g>
          );
        })}
        {/* small icons: Fourier pair and a paraxial lens */}
        <g className="om-glyph" pointerEvents="none">
          <polyline points="204,236 212,236 212,206 228,206 228,236 236,236" />
          <text x={244} y={226} textAnchor="middle">⇄</text>
          <polyline points={Array.from({ length: 61 }, (_, i) => { const u = (i - 30) / 7; return `${284 + u * 5.2},${236 - 30 * (Math.abs(u) < 1e-6 ? 1 : (Math.sin(Math.PI * u) / (Math.PI * u)))}`; }).join(' ')} />
          <text x={259} y={250} textAnchor="middle">slit ⇄ its far-field pattern</text>
          <ellipse cx={110} cy={221} rx={3} ry={11} />
          {[-8, 0, 8].map((h) => <polyline key={h} points={`${62},${221 + h} 110,${221 + h} 158,221`} />)}
        </g>
        {APP_SPOTS.map(([f, x, y, what]) => (
          <g key={what} className="om-app" pointerEvents="none"><circle cx={x} cy={y} r={3.2} /><text x={x + 6} y={y + 3}>{what}</text></g>
        ))}
      </svg>
      <figcaption>Each model is an approximation of the one around it; the label on each border is what you assume to step inside. Click a box. <span className="om-app-key">●</span> where this playground computes. <span className="fig-kind">Schematic.</span></figcaption>
    </figure>
  );
}

function FamilyCard({ id }: { id: FamilyId }) {
  const f = famById(id);
  const fig = FIGURES[f.fig];
  return (
    <div className={`family-card fam-${id}`} data-family={id}>
      <h3><T id={f.gl}>{f.name}</T></h3>
      <p className="simple">{f.idea}</p>
      {f.eq.map((q) => <div key={q} className="eq-box"><Tex block>{q}</Tex></div>)}
      <dl className="fam-dl">
        <dt>Keeps</dt><dd>{f.keeps}</dd>
        <dt>Drops</dt><dd>{f.drops}</dd>
        <dt>Use it when</dt><dd>{f.useWhen}</dd>
      </dl>
      {fig && <div className="term-fig">{fig()}</div>}
    </div>
  );
}

/* ─────────────────────── which optics do I need? ─────────────────────── */

export interface Situation { detail: number; na: number; photons: number; polarization: boolean }

/** The simplest family that is accurate enough, with the reason. Rules of thumb, not sharp limits. */
export function chooseFamily(s: Situation): { id: FamilyId; why: string } {
  const blur = 1 / (2 * s.na); // diffraction blur λ/(2NA), in wavelengths
  const ratio = s.detail / blur;
  if (s.photons < 100) return { id: 'quantum', why: `Only ${fmtN(s.photons)} photons per pixel: the image is grainy, with a relative noise of 1/√N = ${Math.round(100 / Math.sqrt(s.photons))}%. Counting statistics of photons matter.` };
  if (s.polarization) return { id: 'em', why: 'Polarization matters, and only the vector (electromagnetic) model has it.' };
  if (s.detail < 1) return { id: 'em', why: `The details (${fmtN(s.detail)} λ) are smaller than the wavelength: the light interacts with the structure as a vector field, and scalar models fail.` };
  if (s.na > 0.7) return { id: 'em', why: `At NA ${s.na.toFixed(2)} the rays converge so steeply that the fields' directions add up differently across the cone: the focus depends on polarization.` };
  if (ratio > 20) {
    if (s.na < 0.25) return { id: 'paraxial', why: `Details are ${fmtN(ratio)}× the diffraction blur λ/(2NA), so diffraction is negligible, and angles stay below ${Math.round(Math.asin(s.na) * 180 / Math.PI)}°, where sin θ ≈ θ: first-order (paraxial) optics is enough for layout. Aberrations need full ray tracing.` };
    return { id: 'ray', why: `Details are ${fmtN(ratio)}× the diffraction blur, so diffraction is negligible, but angles up to ${Math.round(Math.asin(s.na) * 180 / Math.PI)}° are too large for sin θ ≈ θ: trace real rays.` };
  }
  if (s.na <= 0.5) return { id: 'fourier', why: `Details are only ${fmtN(ratio)}× the diffraction blur λ/(2NA), so diffraction shapes the image; angles are small enough for the paraxial Fourier model (PSF, MTF).` };
  return { id: 'wave', why: `Diffraction matters (details ${fmtN(ratio)}× the blur) and NA ${s.na.toFixed(2)} is beyond the paraxial Fourier model: use non-paraxial scalar diffraction (Debye integral).` };
}
const fmtN = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en-US') : v >= 10 ? v.toFixed(0) : v.toFixed(1));

const PRESETS: { label: string; s: Situation }[] = [
  { label: 'Where does a camera lens form its image?', s: { detail: 2000, na: 0.12, photons: 1e5, polarization: false } },
  { label: 'Can a camera resolve a fine test chart?', s: { detail: 4, na: 0.12, photons: 1e5, polarization: false } },
  { label: 'Shadows from a lamp', s: { detail: 1e4, na: 0.4, photons: 1e6, polarization: false } },
  { label: 'Dry microscope objective, NA 0.6', s: { detail: 2, na: 0.6, photons: 1e4, polarization: false } },
  { label: 'Oil objective, NA 1.4', s: { detail: 0.6, na: 0.95, photons: 1e4, polarization: false } },
  { label: 'Anti-reflection coating', s: { detail: 0.25, na: 0.1, photons: 1e6, polarization: true } },
  { label: 'Single-molecule fluorescence', s: { detail: 0.6, na: 0.95, photons: 30, polarization: false } },
];

function WhichOptics({ onPick }: { onPick: (f: FamilyId) => void }) {
  const [s, setS] = useState<Situation>(PRESETS[1].s);
  const set = (p: Partial<Situation>) => setS((o) => ({ ...o, ...p }));
  const res = chooseFamily(s);
  return (
    <div className="demo which-optics">
      <div className="chips">{PRESETS.map((p) => <button key={p.label} className={`chip ${p.s === s ? 'on' : ''}`} onClick={() => setS(p.s)}>{p.label}</button>)}</div>
      <div className="cols cols-2">
        <Slider label="Smallest detail you care about" value={s.detail} min={0.1} max={1e4} log unit="λ" onChange={(v) => set({ detail: v })} />
        <Slider label="Numerical aperture (cone of light)" value={s.na} min={0.01} max={0.95} step={0.01} onChange={(v) => set({ na: v })} />
        <Slider label="Photons per pixel" value={s.photons} min={1} max={1e6} log onChange={(v) => set({ photons: v })} />
        <label className="ctl check"><input type="checkbox" checked={s.polarization} onChange={(e) => set({ polarization: e.target.checked })} /> Polarization matters</label>
      </div>
      <div className={`which-answer fam-${res.id}`}>
        <b>Simplest model that is enough: <button className="linklike" onClick={() => onPick(res.id)}>{famById(res.id).name}</button></b>
        <p>{res.why}</p>
      </div>
      <p className="note">Rules of thumb with soft borders (diffraction negligible above ~20× the blur, paraxial below ~15°, Fourier up to NA ≈ 0.5, vector effects above NA ≈ 0.7). Every model inside also works here, and every model outside is more exact. <Kind k="approx" /></p>
    </div>
  );
}

/* ─────────────────────── one experiment, five answers ─────────────────────── */

type Model = 'ray' | 'wave' | 'fourier' | 'em' | 'quantum';
const L_SCREEN = 1000; // slit-to-screen distance, in wavelengths

/** Exact scalar (Fresnel) intensity behind a slit of width a, at distance L; λ = 1, incident intensity 1. */
export function fresnelSlit(a: number, L: number, xs: number[]): number[] {
  const n = Math.max(200, Math.ceil(a / 0.08)), d = a / n;
  return xs.map((x) => {
    let re = 0, im = 0;
    for (let j = 0; j < n; j++) { const u = x - (-a / 2 + (j + 0.5) * d); const ph = (Math.PI * u * u) / L; re += Math.cos(ph); im += Math.sin(ph); }
    return ((re * re + im * im) * d * d) / L;
  });
}
const sinc = (u: number) => (Math.abs(u) < 1e-9 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u));

function seededRng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function SlitExperiment({ model, setModel }: { model: Model; setModel: (m: Model) => void }) {
  const [a, setA] = useState(20);
  const [nPh, setNPh] = useState(300);
  const clip = `slit-clip-${useId().replace(/:/g, '')}`;
  const X = Math.max(0.9 * a, (2.5 * L_SCREEN) / a);
  const xs = useMemo(() => Array.from({ length: 241 }, (_, i) => -X + (2 * X * i) / 240), [X]);
  const exact = useMemo(() => fresnelSlit(a, L_SCREEN, xs), [a, xs]);
  const ray = xs.map((x) => (Math.abs(x) <= a / 2 ? 1 : 0));
  const far = xs.map((x) => ((a * a) / L_SCREEN) * sinc((a * x) / L_SCREEN) ** 2);
  const NF = (a * a) / L_SCREEN;
  const curve = model === 'ray' ? ray : model === 'fourier' ? far : exact;
  /** Mismatch with the exact answer: ∫|I − I_exact| / ∫ I_exact. */
  const mismatch = (c: number[]) => { let d = 0, t = 0; for (let i = 0; i < xs.length; i++) { d += Math.abs(c[i] - exact[i]); t += exact[i]; } return d / t; };
  const judge = (m: number) => (m < 0.15 ? `good agreement with the exact answer (mismatch ${Math.round(100 * m)}%)` : m < 0.4 ? `only roughly right (mismatch ${Math.round(100 * m)}%)` : `wrong (mismatch ${m > 9.5 ? '>' + 950 : Math.round(100 * m)}%)`);
  const exMax = Math.max(...exact), yMax = Math.max(exMax, 1) * 1.15;
  // photons sampled from the exact intensity
  const hits = useMemo(() => {
    if (model !== 'quantum') return [];
    const cdf: number[] = []; let acc = 0;
    for (const v of exact) { acc += v; cdf.push(acc); }
    const r = seededRng(17), out: { x: number; y: number }[] = [];
    for (let k = 0; k < nPh; k++) {
      const u = r() * acc; let lo = 0, hi = cdf.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < u) lo = m + 1; else hi = m; }
      out.push({ x: xs[lo] + (r() - 0.5) * (xs[1] - xs[0]), y: r() });
    }
    return out;
  }, [model, exact, xs, nPh]);
  const hist = useMemo(() => {
    if (model !== 'quantum') return [];
    const nb = 60, h = new Array(nb).fill(0);
    for (const p of hits) h[Math.min(nb - 1, Math.max(0, Math.floor(((p.x + X) / (2 * X)) * nb)))]++;
    const total = exact.reduce((s, v) => s + v, 0) * (xs[1] - xs[0]);
    const bw = (2 * X) / nb;
    return h.map((c) => (hits.length ? (c / hits.length) * total / bw : 0));
  }, [hits, model, X, exact, xs]);

  // picture: slit at x = 120, screen at x = 320, picture height ±56 px around y = 64
  const cy = 64, sPix = Math.max(1.5, (a / 2) * (56 / X)); // slit drawn on the same scale as the screen
  const spread = Math.min(80, 600 / a) * (Math.PI / 180);
  const sy = (x: number) => cy - (x / X) * 56; // screen coordinate → picture y
  const px = (x: number) => 22 + ((x + X) / (2 * X)) * 306;
  const py = (I: number) => 104 - Math.min(I, yMax) / yMax * 92;
  const line = (ys: number[]) => xs.map((x, i) => `${px(x).toFixed(1)},${py(ys[i]).toFixed(1)}`).join(' ');
  const curveMax = Math.max(...curve, 1e-9);
  const wfPath = (r: number) => {
    const xL = 120 + r, top = cy - sPix, bot = cy + sPix;
    const e1 = [120 + r * Math.cos(spread), top - r * Math.sin(spread)], e2 = [120 + r * Math.cos(spread), bot + r * Math.sin(spread)];
    return `M${e1[0]},${e1[1]} A${r},${r} 0 0 1 ${xL},${top} L${xL},${bot} A${r},${r} 0 0 1 ${e2[0]},${e2[1]}`;
  };
  const verdict = model === 'ray'
    ? `Ray optics: a sharp bright band exactly as wide as the slit (${fmtN(a)} λ): ${judge(mismatch(ray))}. Fresnel number a²/(λL) = ${NF < 10 ? NF.toFixed(2) : fmtN(NF)}; rays work when it is ≫ 1, ${NF > 5 ? 'as here, apart from fringes at the shadow edges' : 'not here: diffraction spreads the light into the shadow'}.`
    : model === 'fourier'
      ? `Fourier (far-field) optics: the screen shows |Fourier transform of the slit|², a sinc² with central lobe 2λL/a = ${fmtN((2 * L_SCREEN) / a)} λ wide: ${judge(mismatch(far))}${Math.max(...far) > yMax ? ', overshooting off the chart' : ''}. It needs the far field, Fresnel number ≪ 1 (here ${NF < 10 ? NF.toFixed(2) : fmtN(NF)}); a lens brings the far field to its focal plane.`
      : model === 'quantum'
        ? `Quantum optics: ${nPh.toLocaleString('en-US')} photons land one by one at random, with the probability given by the wave. The histogram converges to the wave answer as the count grows (noise ∝ 1/√N).`
        : model === 'em'
          ? `Electromagnetic optics: for a slit many wavelengths wide, the two polarizations give the scalar wave answer except within about λ of the edges. They differ visibly only for slits a few λ wide.`
          : `Wave optics (Fresnel diffraction, the exact scalar answer here): light spreads into the shadow, with fringes. Fresnel number a²/(λL) = ${NF < 10 ? NF.toFixed(2) : fmtN(NF)}.`;
  return (
    <div className="demo slit-exp">
      <div className="row tight">
        <Segmented small value={model} onChange={setModel} options={[{ value: 'ray', label: 'Ray' }, { value: 'wave', label: 'Wave' }, { value: 'fourier', label: 'Fourier' }, { value: 'em', label: 'EM' }, { value: 'quantum', label: 'Quantum' }]} />
      </div>
      <div className="cols cols-2">
        <Slider label="Slit width a" value={a} min={3} max={300} log unit="λ" onChange={setA} />
        {model === 'quantum' ? <Slider label="Photons detected" value={nPh} min={10} max={20000} log onChange={(v) => setNPh(Math.round(v))} /> : <div className="small muted slit-l">Screen at L = {L_SCREEN.toLocaleString('en-US')} λ behind the slit.</div>}
      </div>
      <figure className="fig slit-fig">
        <svg viewBox="0 0 340 128" role="img" aria-label={`Light through a slit, as described by ${model} optics`}>
          <defs><clipPath id={clip}><rect x={0} y={cy - 57} width={321} height={114} /></clipPath></defs>
          <g clipPath={`url(#${clip})`}>
          {/* incoming light */}
          {model === 'ray' && [...Array.from({ length: 12 }, (_, i) => cy - 55 + i * 10).filter((y) => Math.abs(y - cy) > sPix + 1.5), ...[-0.7, 0, 0.7].map((f) => cy + f * sPix)].map((y) => (
            <g key={y} className={Math.abs(y - cy) <= sPix ? 'mr' : 'gr'}>
              <polyline points={`10,${y} ${Math.abs(y - cy) <= sPix ? 318 : 118},${y}`} />
            </g>
          ))}
          {model !== 'ray' && [24, 44, 64, 84, 104].map((x) => <line key={x} x1={x} y1={cy - 56} x2={x} y2={cy + 56} className="wf" />)}
          {model === 'em' && [24, 64, 104].flatMap((x) => [-36, 0, 36].map((d) => <g key={`${x}${d}`}><line x1={x} y1={cy + d - 9} x2={x} y2={cy + d + 9} className="c-mr-s" strokeWidth={1.8} /><circle cx={x + 7} cy={cy + d} r={2.6} className="vec-r" fill="none" /><circle cx={x + 7} cy={cy + d} r={0.9} className="c-r-f" /></g>))}
          {(model === 'wave' || model === 'em') && [22, 48, 74, 100, 126, 152, 178].map((r) => <path key={r} d={wfPath(r)} className="wf" />)}
          {model === 'fourier' && [-0.6, -0.3, 0, 0.3, 0.6].map((t) => <g key={t} className={t === 0 ? 'mr' : 'cr'}><polyline points={`122,${cy} ${318},${cy - 196 * Math.tan(t)}`} /></g>)}
          {model === 'quantum' && [[30, cy - 30], [62, cy + 18], [88, cy - 6], [170, cy - 20], [230, cy + 26]].map(([x, y], i) => (
            <polyline key={i} points={Array.from({ length: 11 }, (_, k) => `${x + (k - 5) * 1.6},${y + 3 * Math.sin(k * 1.3) * Math.exp(-((k - 5) ** 2) / 12)}`).join(' ')} className="c-t-s" strokeWidth={1.4} />
          ))}
          </g>
          {/* wall with the slit */}
          <rect x={118} y={cy - 57} width={5} height={Math.max(0, 57 - sPix)} className="wall" />
          <rect x={118} y={cy + sPix} width={5} height={Math.max(0, 57 - sPix)} className="wall" />
          {/* screen, shaded with this model's prediction */}
          {model !== 'quantum' && xs.map((x, i) => i % 2 === 0 && <rect key={i} x={322} y={sy(x) - 0.6} width={10} height={1.3} className="screen-cell" opacity={Math.min(1, Math.pow(curve[i] / curveMax, 0.6))} />)}
          {model === 'quantum' && hits.slice(0, 1500).map((p, i) => <circle key={i} cx={322 + p.y * 10} cy={sy(p.x)} r={0.7} className="c-t-f" />)}
          <rect x={322} y={cy - 57} width={10} height={114} className="screen-frame" />
          <text x={120} y={126} textAnchor="middle" className="tiny">slit</text>
          <text x={327} y={126} textAnchor="middle" className="tiny">screen</text>
          {model === 'fourier' && <text x={226} y={cy + 54} textAnchor="middle" className="tiny">each direction = one spatial frequency</text>}
        </svg>
      </figure>
      <figure className="fig slit-plot">
        <svg viewBox="0 0 340 122" role="img" aria-label="Intensity on the screen">
          <line x1={22} y1={104} x2={328} y2={104} className="axis-solid" />
          <line x1={px(0)} y1={104} x2={px(0)} y2={108} className="axis-solid" />
          <text x={22} y={116} className="tiny">−{fmtN(X)} λ</text><text x={px(0)} y={116} textAnchor="middle" className="tiny">screen position</text><text x={328} y={116} textAnchor="end" className="tiny">+{fmtN(X)} λ</text>
          <line x1={22} y1={py(1)} x2={328} y2={py(1)} className="ring" />
          <text x={24} y={py(1) - 2} className="tiny">no slit</text>
          {model !== 'wave' && model !== 'em' && <polyline points={line(exact)} className="exact-ghost" />}
          {model === 'quantum'
            ? hist.map((h, i) => <rect key={i} x={22 + (i * 306) / 60} y={py(h)} width={306 / 60 - 0.6} height={104 - py(h)} className="hist-bar" />)
            : <polyline points={line(curve)} className={`model-curve m-${model}`} />}
          <text x={326} y={12} textAnchor="end" className="tiny">{model === 'wave' || model === 'em' ? 'exact scalar answer' : 'dashed: exact wave answer'}</text>
        </svg>
      </figure>
      <p className="verdict">{verdict}</p>
      <p className="note">Plane light of wavelength λ through a slit of width a onto a screen L = 1000 λ away. Wave curve: exact Fresnel integral; Fourier: Fraunhofer sinc²; Ray: geometric shadow; Quantum: photons drawn at random from the wave intensity. <Kind k="numerical" /> Drawing schematic. <Kind k="illustrative" /></p>
    </div>
  );
}

/* ─────────────────────── compact version for the chapters ─────────────────────── */

/** Where each model is used in this course. */
const IN_COURSE: Record<FamilyId, string> = {
  quantum: `Not used for computing here; it explains the photon (shot) noise of real detectors (Chapter ${chNum('sensors')}).`,
  em: `Not computed here: the PSF ignores polarization, which is accurate below NA ≈ 0.6 (Chapter ${chNum('imaging')}). Polarization itself has its own chapter (${chNum('polarization')}).`,
  wave: `The wavefront W, OPD, diffraction, gratings, interference, laser beams and Zernike polynomials (Chapters ${chNum('wavefronts')}, ${chNum('diffraction')}, ${chNum('interference')}, ${chNum('beams')}, ${chNum('zernike')} and ${chNum('seidel-zernike')}).`,
  fourier: `The PSF, MTF and simulated images (Chapters ${chNum('imaging')} and ${chNum('tradeoffs')}).`,
  ray: `Ray errors, ray fans and spot diagrams, and the Seidel aberrations (Chapters ${chNum('orders')}, ${chNum('seidel')} and ${chNum('ray-fans')}).`,
  paraxial: `Image position, magnification and focal length (Chapter ${chNum('images')}); stop, pupils, NA and f-number (Chapter ${chNum('apertures')}).`,
};

/** The nested map with the selected model's figure: the opening of the first chapter. */
export function CourseModels() {
  const [sel, setSel] = useState<FamilyId>('wave');
  const openOverview = useOpenOverview();
  const f = famById(sel), fig = FIGURES[f.fig];
  return (
    <div className="course-models">
      <div className="overview-grid">
        <OpticsMap sel={sel} onSel={setSel} />
        <div className={`family-card fam-${sel}`} data-family={sel}>
          <h3><T id={f.gl}>{f.name}</T></h3>
          <p className="simple">{f.idea}</p>
          <p className="small"><b>In this course:</b> {IN_COURSE[sel]}</p>
          {fig && <div className="term-fig">{fig()}</div>}
        </div>
      </div>
      <button className="btn" onClick={openOverview}>Full overview: which model to use, one experiment in five models, Maxwell's equations ↗</button>
    </div>
  );
}

/* ─────────────────────── assembled overview ─────────────────────── */

export function OpticsOverview() {
  const [sel, setSel] = useState<FamilyId>('fourier');
  const [model, setModel] = useState<Model>('ray');
  const pick = (f: FamilyId) => { setSel(f); if (f !== 'paraxial') setModel(f as Model); };
  return (
    <section className="optics-overview" aria-label="Overview: the families of optics">
      <h2>Start here: the families of optics</h2>
      <p className="lede">There is one physics of light, and several models of it, each simpler than the one around it and valid in a narrower range. Pick the simplest one that is accurate enough for the question.</p>
      <div className="overview-grid">
        <OpticsMap sel={sel} onSel={pick} />
        <FamilyCard id={sel} />
      </div>

      <h3>Which optics do I need?</h3>
      <WhichOptics onPick={pick} />

      <h3>One experiment, five answers</h3>
      <p>Shine light through a slit and look at the screen. Each model makes its own prediction; change the slit width to see when each one is right.</p>
      <SlitExperiment model={model} setModel={setModel} />

      <MaxwellSection />

      <h3>Beyond linear optics: a brief look at nonlinear optics</h3>
      <NonlinearOverview />
    </section>
  );
}
