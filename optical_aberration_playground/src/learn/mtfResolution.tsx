/**
 * MTF versus resolution (the imaging chapter): what contrast and spatial frequency mean, two systems with the
 * same "resolution" and very different images, and how to specify a system properly.
 */
import { chNum } from './chapters';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Kind, Segmented, Slider, Toggle, useAnimation } from '../ui/controls';
import { Heatmap, type Overlay } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import { T } from './kit';
import { useOpenChapter } from './HelpDrawer';
import {
  bandFor, bandMeanLog, BAR_FREQS, cascade, cellModulation, CHIRP_MAX, DEFAULT_DESIGN, designPair, filterImage, fNumberOf,
  limitingResolution, makeScene, mtf50, mtfOf, nyquistLpmm, periodUm, lineWidthUm, pixelSinc, psfOf, SCENE_DX, SCENE_N,
  STAR_CYCLES, type BandId, type OpticalSystem, type SceneId,
} from './mtfResolutionLogic';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const lpmm = (v: number) => (isFinite(v) ? `${fmt(v, 3)} lp/mm` : 'beyond the plot');

/* ------------------------------------------------------------------ the chart */

interface Curve { f: (nu: number) => number; cls: string; label: string; faint?: boolean }

/** Contrast transfer (0–100%) against spatial frequency, with threshold, crossings, Nyquist and a band. */
export function MtfChart({ curves, t, nyq, band, xMax = 300, dots, compact, caption }: {
  curves: Curve[]; t?: number; nyq?: number; band?: { lo: number; hi: number; label: string };
  xMax?: number; dots?: { nu: number; v: number; cls: string }[]; compact?: boolean; caption?: ReactNode;
}) {
  const W = 360, H = compact ? 190 : 230, m = { l: 40, r: 12, t: 12, b: 34 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const X = (nu: number) => m.l + (Math.min(nu, xMax) / xMax) * pw, Y = (v: number) => m.t + (1 - v) * ph;
  const xs = Array.from({ length: 241 }, (_, i) => (i / 240) * xMax);
  const path = (f: (nu: number) => number) => xs.map((nu, i) => `${i ? 'L' : 'M'}${X(nu).toFixed(1)},${Y(Math.max(0, Math.min(1, f(nu)))).toFixed(1)}`).join('');
  const xt = Array.from({ length: Math.floor(xMax / 50) + 1 }, (_, i) => i * 50);
  const crossings = t === undefined ? [] : curves.filter((c) => !c.faint).map((c) => ({ c, nu: limitingResolution(c.f, t) }));
  return (
    <figure className="mr-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Contrast transfer against spatial frequency">
        {band && band.hi > 0 && <g>
          <rect x={X(band.lo)} y={m.t} width={Math.max(1, X(band.hi) - X(band.lo))} height={ph} className="mr-band" />
          <text x={(X(band.lo) + X(Math.min(band.hi, xMax))) / 2} y={m.t + 10} textAnchor="middle" className="mr-band-t">{band.label}</text>
        </g>}
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => <g key={v}><line x1={m.l} x2={m.l + pw} y1={Y(v)} y2={Y(v)} className="mr-grid" /><text x={m.l - 4} y={Y(v) + 3} textAnchor="end" className="mr-tick">{v * 100}</text></g>)}
        {xt.map((nu) => <g key={nu}><line x1={X(nu)} x2={X(nu)} y1={m.t} y2={m.t + ph} className="mr-grid" /><text x={X(nu)} y={m.t + ph + 12} textAnchor="middle" className="mr-tick">{nu}</text></g>)}
        <rect x={m.l} y={m.t} width={pw} height={ph} className="mr-frame" />
        {nyq !== undefined && nyq <= xMax && <g><line x1={X(nyq)} x2={X(nyq)} y1={m.t} y2={m.t + ph} className="mr-nyq" /><text x={X(nyq) - 3} y={m.t + ph - 4} textAnchor="end" className="mr-nyq-t">Nyquist {fmt(nyq, 3)}</text></g>}
        {t !== undefined && <g><line x1={m.l} x2={m.l + pw} y1={Y(t)} y2={Y(t)} className="mr-thr" /><text x={m.l + 4} y={Y(t) - 4} className="mr-thr-t">criterion {pct(t)}</text></g>}
        {curves.map((c) => <path key={c.label} d={path(c.f)} className={`mr-curve ${c.cls} ${c.faint ? 'faint' : ''}`} />)}
        {crossings.map(({ c, nu }, i) => isFinite(nu) && nu <= xMax && (
          <g key={c.label}>
            <line x1={X(nu)} x2={X(nu)} y1={Y(t!)} y2={m.t + ph} className={`mr-drop ${c.cls}`} />
            <circle cx={X(nu)} cy={Y(t!)} r={3.5} className={`mr-dot ${c.cls}`} />
            <text x={X(nu) + 4} y={Y(t!) + 13 + i * 11} className={`mr-lab ${c.cls}`}>{fmt(nu, 3)}</text>
          </g>
        ))}
        {dots?.map((d, i) => <circle key={i} cx={X(d.nu)} cy={Y(d.v)} r={4.5} className={`mr-dot ${d.cls}`} />)}
        {curves.filter((c) => !c.faint).map((c, i) => (
          <g key={c.label} transform={`translate(${m.l + pw - 8},${m.t + 26 + i * 13})`}>
            <line x1={-16} x2={-2} y1={-3} y2={-3} className={`mr-curve ${c.cls}`} />
            <text x={-20} y={0} textAnchor="end" className="mr-leg">{c.label}</text>
          </g>
        ))}
        <text x={m.l + pw / 2} y={H - 4} textAnchor="middle" className="mr-axis">spatial frequency (lp/mm)</text>
        <text transform={`translate(10,${m.t + ph / 2}) rotate(-90)`} textAnchor="middle" className="mr-axis">contrast transfer (%)</text>
      </svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/* ------------------------------------------------------------------ (a) contrast */

const STRIP_N = 320, STRIP_H = 20, WINDOW_UM = 100;
const strip = (nu: number, M: number) => {
  const a = new Float64Array(STRIP_N * STRIP_H);
  for (let x = 0; x < STRIP_N; x++) { const v = 0.5 * (1 + M * Math.cos((2 * Math.PI * nu * ((x + 0.5) / STRIP_N) * WINDOW_UM) / 1000)); for (let y = 0; y < STRIP_H; y++) a[y * STRIP_N + x] = v; }
  return a;
};

/** Animated: a sine bar target goes in, a lower-contrast sine comes out; contrast drops as bars get finer. */
export function ContrastSweep() {
  const { A, B } = useMemo(() => designPair(), []);
  const [nu, setNu] = useState(20);
  const [play, setPlay] = useState(false);
  const [which, setWhich] = useState<'A' | 'B'>('A');
  useAnimation(play, 1, (dt) => setNu((v) => { const n = v + 45 * dt; return n > 300 ? 10 : n; }));
  const sys = which === 'A' ? A : B;
  const M = mtfOf(sys, nu);
  const imax = 0.5 * (1 + M), imin = 0.5 * (1 - M);
  const xs = Array.from({ length: 201 }, (_, i) => (i / 200) * WINDOW_UM);
  const prof = (k: number) => xs.map((x) => 0.5 * (1 + k * Math.cos((2 * Math.PI * nu * x) / 1000)));
  return (
    <div className="demo mr-root">
      <div className="row tight">
        <button className="btn primary" onClick={() => setPlay(!play)}>{play ? '❚❚ Pause' : '▶ Play: make the bars finer'}</button>
        <Segmented small value={which} onChange={setWhich} options={[{ value: 'A', label: 'through System A' }, { value: 'B', label: 'through System B' }]} />
      </div>
      <Slider label="Bar frequency ν" value={Math.round(nu)} min={10} max={300} step={1} unit="lp/mm" onChange={(v) => { setPlay(false); setNu(v); }} />
      <div className="cols cols-2">
        <div>
          <div className="grating-stack">
            <div><span className="small muted">object: sine bars, contrast 100%, {fmt(periodUm(nu), 3)} µm per line pair</span><Heatmap data={strip(nu, 1)} nx={STRIP_N} ny={STRIP_H} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} aspect={STRIP_H / STRIP_N} maxWidth={420} /></div>
            <div><span className="small muted">image: same frequency, contrast {pct(M)}</span><Heatmap data={strip(nu, M)} nx={STRIP_N} ny={STRIP_H} cmap="gray" vmin={0} vmax={1} axes={false} colorbar={false} aspect={STRIP_H / STRIP_N} maxWidth={420} /></div>
          </div>
          <LinePlot height={170} xLabel={`position (µm), a ${WINDOW_UM} µm window`} yLabel="intensity" yRange={[0, 1.02]} series={[
            { x: xs, y: prof(1), label: 'object', color: 'var(--muted)', dash: '4 3' },
            { x: xs, y: prof(M), label: 'image', color: which === 'A' ? 'var(--mr-a)' : 'var(--mr-b)', width: 2 },
          ]} hlines={[{ y: imax, label: `Imax ${fmt(imax, 3)}`, color: 'var(--mr-thr)' }, { y: imin, label: `Imin ${fmt(imin, 3)}`, color: 'var(--mr-thr)' }]} legend="tr" />
          <p className="mr-formula">M = (I<sub>max</sub> − I<sub>min</sub>) / (I<sub>max</sub> + I<sub>min</sub>) = ({fmt(imax, 3)} − {fmt(imin, 3)}) / ({fmt(imax, 3)} + {fmt(imin, 3)}) = <b>{pct(M)}</b></p>
        </div>
        <MtfChart compact curves={[{ f: (v) => mtfOf(A, v), cls: 'mr-a', label: 'System A' }, { f: (v) => mtfOf(B, v), cls: 'mr-b', label: 'System B' }]}
          dots={[{ nu, v: M, cls: which === 'A' ? 'mr-a' : 'mr-b' }]}
          caption={<>Each point of the MTF curve is one experiment like the bars shown here: image contrast ÷ object contrast for sine bars of one frequency.</>} />
      </div>
      <p className="note">A sine pattern always comes out as a sine of the same frequency; only its contrast (and possibly its position) changes. The fraction of contrast that survives, plotted against frequency, is the <T id="mtf">MTF</T>. <Kind k="exact" /> (incoherent imaging; the object has 100% contrast, so image contrast = MTF)</p>
    </div>
  );
}

/* ------------------------------------------------------------------ (b) line pairs per mm */

/** Ruler figure linking lp/mm to the size of a line and to sensor pixels. */
export function LpmmRuler() {
  const [nu, setNu] = useState(100);
  const pitch = 3.45, win = 50; // µm
  const W = 360, x0 = 14, x1 = W - 14, s = (x1 - x0) / win;
  const per = periodUm(nu), line = lineWidthUm(nu);
  const bars: ReactNode[] = [];
  for (let k = 0; k * per < win; k++) { const a = x0 + k * per * s; bars.push(<rect key={k} x={a} y={36} width={Math.min(line * s, x1 - a)} height={44} className="mr-bar" />); }
  const pix: ReactNode[] = [];
  for (let k = 0; k * pitch < win; k++) pix.push(<rect key={k} x={x0 + k * pitch * s} y={124} width={Math.min(pitch * s, x1 - x0 - k * pitch * s)} height={12} className={`mr-pix ${k % 2 ? 'odd' : ''}`} />);
  const linesPerPixel = line / pitch;
  return (
    <div className="demo mr-root">
      <Slider label="Spatial frequency ν" value={nu} min={20} max={250} step={1} unit="lp/mm" onChange={setNu} />
      <figure className="mr-ruler">
        <svg viewBox={`0 0 ${W} 154`} role="img" aria-label="Line pairs per millimeter on a ruler">
          <rect x={x0} y={36} width={x1 - x0} height={44} className="mr-paper" />
          {bars}
          <path d={`M${x0},30 v-5 h${per * s} v5`} className="mr-brace" />
          <text x={x0} y={20} className="mr-lab">1 line pair = 1/ν = {fmt(per, 3)} µm</text>
          <path d={`M${x0},84 v5 h${line * s} v-5`} className="mr-brace b" />
          <text x={x0 + line * s + 4} y={92} className="mr-lab">1 line = 1/(2ν) = {fmt(line, 3)} µm</text>
          <line x1={x0} x2={x1} y1={100} y2={100} className="mr-rule" />
          {Array.from({ length: win / 5 + 1 }, (_, i) => <line key={i} x1={x0 + i * 5 * s} x2={x0 + i * 5 * s} y1={100} y2={i % 2 ? 103 : 106} className="mr-rule" />)}
          {Array.from({ length: win / 10 + 1 }, (_, i) => <text key={i} x={Math.min(x1 - 12, Math.max(x0 + 8, x0 + i * 10 * s))} y={117} textAnchor="middle" className="mr-tick">{i * 10} µm</text>)}
          {pix}
          <text x={x0} y={150} className="mr-tick">below: pixels of a {pitch} µm sensor</text>
        </svg>
        <figcaption>{fmt(nu, 3)} lp/mm means {fmt(nu, 3)} dark-and-bright pairs in one millimeter; here, {fmt(win / per, 3)} pairs fit in {win} µm. Each line is {fmt(linesPerPixel, 3)} pixels wide: {linesPerPixel >= 1 ? 'the sensor can record it (at the sensor Nyquist frequency, 1/(2p), each line is exactly one pixel)' : 'narrower than a pixel, beyond the sensor Nyquist frequency of ' + fmt(nyquistLpmm(pitch), 3) + ' lp/mm: the pattern aliases'}.</figcaption>
      </figure>
      <p className="note">Low <T id="spatial-frequency">spatial frequencies</T> are large features (the shape of a face, a part outline), high ones are fine detail (hair, edges, text). <Kind k="exact" /></p>
    </div>
  );
}

/* ------------------------------------------------------------------ the main lab */

const BANDS: { value: BandId | 'none'; label: string; title: string }[] = [
  { value: 'print', label: 'viewing a print', title: 'A 6.2 mm-wide image printed 250 mm wide and viewed from 350 mm: the eye cares most about 3–12 cycles per degree' },
  { value: 'machine', label: 'machine-vision edges', title: 'Edge location by an algorithm: features a few pixels wide, Nyquist/4 to Nyquist/2' },
  { value: 'nyquist', label: 'sensor Nyquist', title: 'The finest detail the sensor can record: 0.8 to 1 × Nyquist' },
  { value: 'none', label: 'none', title: 'No application band' },
];
const BAND_LABEL: Record<BandId, string> = { print: 'print viewing', machine: 'edge detection', nyquist: 'near Nyquist' };
const CRITERIA = [
  { t: 0.5, label: 'MTF50', why: 'MTF50 (50%): the most common single number for camera lenses and sensors (ISO 12233 slanted edge); it tracks perceived sharpness better than the limit.' },
  { t: 0.2, label: '20%', why: '20%: a common "limiting resolution" for visual inspection of bar targets; the source figure uses it.' },
  { t: 0.1, label: '10%', why: '10%: the "limiting resolution" often used for electro-optical systems; below it detail is lost in noise.' },
  { t: 0.09, label: '9% (Rayleigh)', why: 'About 9%: the MTF of a perfect lens at the Rayleigh frequency 1/(0.61 λN), the two-point criterion written as a contrast.' },
];

function useImages(A: OpticalSystem, B: OpticalSystem, scene: SceneId, pixel: (nu: number) => number): { s: ReturnType<typeof makeScene>; a: Float64Array; b: Float64Array };
function useImages(A: OpticalSystem, B: OpticalSystem, scene: SceneId | null, pixel: (nu: number) => number): { s: ReturnType<typeof makeScene>; a: Float64Array; b: Float64Array } | null;
function useImages(A: OpticalSystem, B: OpticalSystem, scene: SceneId | null, pixel: (nu: number) => number) {
  return useMemo(() => {
    if (!scene) return null;
    const s = makeScene(scene);
    const fa = cascade((v) => mtfOf(A, v), pixel), fb = cascade((v) => mtfOf(B, v), pixel);
    return { s, a: filterImage(s.data, s.n, s.dx, fa), b: filterImage(s.data, s.n, s.dx, fb) };
  }, [A, B, scene, pixel]);
}

function sceneOverlay(scene: SceneId, s: ReturnType<typeof makeScene>): Overlay | undefined {
  if (scene === 'bars') return { texts: [...s.cells.map((c) => ({ x: c.x0, y: c.y0 - 6, text: `${c.nu} lp/mm`, color: '#e8a33c' })), { x: 2 * (SCENE_N / 3) + 8, y: SCENE_N / 2 + 18, text: 'bright patch', color: '#e8a33c' }] };
  if (scene === 'star') return {
    circles: [100, 200].map((nu) => ({ x: SCENE_N / 2, y: SCENE_N / 2, r: STAR_CYCLES / (2 * Math.PI * nu) / SCENE_DX, color: '#e8a33c', dash: true, label: `${nu}` })),
  };
  if (scene === 'chirp') return { texts: [50, 100, 200, 250].map((nu) => ({ x: (nu / CHIRP_MAX) * SCENE_N - 6, y: 12, text: `${nu}`, color: '#e8a33c' })), lines: [50, 100, 200, 250].map((nu) => ({ x1: (nu / CHIRP_MAX) * SCENE_N, x2: (nu / CHIRP_MAX) * SCENE_N, y1: 16, y2: 26, color: '#e8a33c' })) };
  return undefined;
}

const SCENE_TEXT: Record<SceneId, string> = {
  bars: 'Bar groups at 50–250 lp/mm and a bright square on black. A is crisp at 50–150 lp/mm; both are equally faint at 200 lp/mm; B keeps more of 250 lp/mm, and its halo grays the black around the bright square.',
  star: 'A sine Siemens star: the spokes get finer toward the center (48 cycles per turn; dashed circles at 100 and 200 lp/mm). Both lose the spokes at about the same radius; A is much more contrasty outside it.',
  chirp: 'A sine chirp whose frequency rises from 0 (left) to 300 lp/mm (right), above gray steps. The envelope of the stripes is the MTF itself; the profile below shows it.',
  texture: 'A natural-like texture (random phases, 1/f spectrum, as in most real scenes). Most of its energy is at low and mid frequencies, exactly where A is better: the image that looks sharper is A.',
};

/** Two systems with the same limiting resolution, the threshold, the sensor and the application band. */
export function MtfVsResolutionLab() {
  const [t, setT] = useState(0.2);
  const [glare, setGlare] = useState(DEFAULT_DESIGN.glare);
  const [pitch, setPitch] = useState(3.45);
  const [withPixel, setWithPixel] = useState(false);
  const [band, setBand] = useState<BandId | 'none'>('print');
  const [scene, setScene] = useState<SceneId>('bars');
  const { A, B } = useMemo(() => designPair({ ...DEFAULT_DESIGN, glare }), [glare]);
  const pix = useMemo(() => (withPixel ? (v: number) => pixelSinc(v, pitch / 1000) : () => 1), [withPixel, pitch]);
  const fA = useMemo(() => cascade((v) => mtfOf(A, v), pix), [A, pix]);
  const fB = useMemo(() => cascade((v) => mtfOf(B, v), pix), [B, pix]);
  const nq = nyquistLpmm(pitch);
  const bnd = band === 'none' ? null : bandFor(band, pitch);
  const rA = limitingResolution(fA, t), rB = limitingResolution(fB, t);
  const same = Math.abs(rA - rB) < 1;
  const crit = CRITERIA.find((c) => Math.abs(c.t - t) < 0.005);
  // images: deferred so dragging the sliders stays smooth
  const dA = useDeferredValue(A), dB = useDeferredValue(B), dPix = useDeferredValue(pix);
  const bars = useImages(dA, dB, 'bars', dPix);
  const img = useImages(dA, dB, scene === 'bars' ? null : scene, dPix) ?? bars;
  const measured = (im: Float64Array, nu: number) => { const c = bars.s.cells.find((x) => x.nu === nu)!; return cellModulation(im, bars.s.n, c) / cellModulation(bars.s.data, bars.s.n, c); };
  const rows: [ReactNode, string, string, ReactNode][] = [
    [<>"Resolution" at {pct(t)}</>, lpmm(rA), lpmm(rB), same ? <b className="good">equal</b> : rA > rB ? 'A finer' : 'B finer'],
    [<><T id="mtf50">MTF50</T></>, lpmm(mtf50(fA)), lpmm(mtf50(fB)), mtf50(fA) > mtf50(fB) ? 'A' : 'B'],
    [<>contrast at Nyquist/2 ({fmt(nq / 2, 3)} lp/mm)</>, pct(fA(nq / 2)), pct(fB(nq / 2)), fA(nq / 2) > fB(nq / 2) ? 'A' : 'B'],
    [<>contrast at <T id="nyquist">Nyquist</T> ({fmt(nq, 3)} lp/mm)</>, pct(fA(nq)), pct(fB(nq)), fA(nq) > fB(nq) ? 'A' : 'B'],
  ];
  if (bnd) rows.push([<>mean contrast in the band, log-weighted (SQF-like)</>, pct(bandMeanLog(fA, bnd[0], bnd[1])), pct(bandMeanLog(fB, bnd[0], bnd[1])), bandMeanLog(fA, bnd[0], bnd[1]) > bandMeanLog(fB, bnd[0], bnd[1]) ? <b>A</b> : <b>B</b>]);
  const rs = Array.from({ length: 161 }, (_, i) => (i / 160) * 0.06);
  const pk = psfOf(A, 0);
  const chirpRow = Math.round(SCENE_N * 0.31);
  const chirpX = Array.from({ length: SCENE_N }, (_, x) => ((x + 0.5) / SCENE_N) * CHIRP_MAX);
  return (
    <div className="mr-root">
      <div className="demo">
        <div className="cols cols-2">
          <div>
            <Slider label="Criterion (threshold contrast)" value={t} min={0.05} max={0.5} step={0.01} onChange={setT} info="The contrast below which detail is called unresolved. Different fields use different values." />
            <div className="row tight mr-crit">{CRITERIA.map((c) => <button key={c.label} className={`btn ${crit === c ? 'primary' : ''}`} onClick={() => setT(c.t)}>{c.label}</button>)}</div>
            <p className="small muted">{crit ? crit.why : 'A custom criterion. The two systems were designed to agree only at 20%.'}</p>
          </div>
          <div>
            <Slider label="Sensor pixel pitch" value={pitch} min={1.5} max={10} step={0.05} unit="µm" onChange={setPitch} info="Nyquist frequency 1/(2p): the finest pattern the pixels can record." />
            <Toggle label="Include the pixel aperture (MTF_lens × sinc)" value={withPixel} onChange={setWithPixel} />
            <Slider label="System B: fraction of light in the halo" value={glare} min={0.2} max={0.55} step={0.01} onChange={setGlare} info="Veiling glare or scattered light. Its lens core is re-solved so that B still reaches 20% at 200 lp/mm." />
          </div>
        </div>
        <div className="row tight"><span className="small muted">Frequencies that matter for:</span><Segmented small value={band} onChange={setBand} options={BANDS} /></div>
        <MtfChart t={t} nyq={nq} xMax={300}
          band={bnd ? { lo: bnd[0], hi: bnd[1], label: BAND_LABEL[band as BandId] } : undefined}
          curves={[
            ...(withPixel ? [{ f: (v: number) => mtfOf(A, v), cls: 'mr-a', label: 'A lens', faint: true }, { f: (v: number) => mtfOf(B, v), cls: 'mr-b', label: 'B lens', faint: true }] : []),
            { f: fA, cls: 'mr-a', label: withPixel ? 'A × pixel' : 'System A' }, { f: fB, cls: 'mr-b', label: withPixel ? 'B × pixel' : 'System B' },
          ]}
          caption={<>System A: a diffraction-limited lens at f/{fmt(fNumberOf(A.cutoff), 2)} (λ = 550 nm). System B: a sharper f/{fmt(fNumberOf(B.cutoff), 2)} lens that sends {pct(glare)} of the light into a broad halo (veiling glare). Both MTFs pass 20% at exactly 200 lp/mm{withPixel ? ' before the pixels are included' : ''}.</>} />
        <div className="table-scroll">
          <table className="calc-table mr-table">
            <thead><tr><th></th><th className="mr-a-t">System A</th><th className="mr-b-t">System B</th><th>better</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="note">{same ? 'At this criterion the two systems have the same "resolution". ' : `At this criterion the "resolution" of A is ${lpmm(rA)} and of B ${lpmm(rB)}: change the criterion and the ranking can flip. `}The curves themselves never change: only the single number read off them does. <Kind k="exact" /> (analytic MTFs of the PSFs below)</p>
        <div className="cols cols-2">
          <LinePlot height={170} logY yRange={[1e-4, 1.5]} xLabel="radius r (µm)" yLabel="PSF / peak of A" series={[
            { x: rs.map((r) => r * 1000), y: rs.map((r) => psfOf(A, r) / pk), label: 'System A', color: 'var(--mr-a)', width: 2 },
            { x: rs.map((r) => r * 1000), y: rs.map((r) => psfOf(B, r) / pk), label: 'System B', color: 'var(--mr-b)', width: 2 },
          ]} legend="tr" />
          <p className="small">Where the curves come from. A's <T id="psf">PSF</T> is an Airy pattern. B's has a narrower core (a faster lens) sitting on a wide, faint pedestal: the halo is {fmt(2.355 * B.haloSigma * 1000, 3)} µm across (FWHM), much wider than the core. A wide PSF part removes contrast at low frequencies (the fast initial drop), while the narrow core keeps some contrast up to high frequencies (the long tail). The <T id="otf">OTF</T> is the Fourier transform of the PSF, normalized to 1 at zero frequency.</p>
        </div>
      </div>

      <div className="demo">
        <div className="row tight"><Segmented small value={scene} onChange={setScene} options={[{ value: 'bars', label: 'bar target' }, { value: 'star', label: 'Siemens star' }, { value: 'chirp', label: 'sine chirp' }, { value: 'texture', label: 'natural texture' }]} /></div>
        <div className="mr-imgs">
          {[{ d: img.s.data, l: 'object (perfect imaging)' }, { d: img.a, l: 'through System A' }, { d: img.b, l: 'through System B' }].map(({ d, l }) => (
            <div key={l}><Heatmap data={d} nx={SCENE_N} ny={SCENE_N} cmap="gray" vmin={0} vmax={1} origin="upper" extent={[0, SCENE_N, SCENE_N, 0]} axes={false} colorbar={false} smooth maxWidth={300} title={l} overlay={sceneOverlay(scene, img.s)} /></div>
          ))}
        </div>
        <p className="small">{SCENE_TEXT[scene]} Field of view {SCENE_N * SCENE_DX * 1000} µm at the sensor{withPixel ? `; pixel aperture of ${fmt(pitch, 3)} µm included (no sampling)` : ''}.</p>
        {scene === 'chirp' && <LinePlot height={170} xLabel="local frequency of the chirp (lp/mm)" yLabel="intensity" yRange={[0, 1]} series={[
          { x: chirpX, y: Array.from({ length: SCENE_N }, (_, x) => img.a[chirpRow * SCENE_N + x]), label: 'A', color: 'var(--mr-a)' },
          { x: chirpX, y: Array.from({ length: SCENE_N }, (_, x) => img.b[chirpRow * SCENE_N + x]), label: 'B', color: 'var(--mr-b)' },
        ]} vlines={[{ x: 200, label: '200', color: 'var(--mr-thr)' }]} legend="tr" />}
        <div className="table-scroll">
          <table className="calc-table mr-table">
            <thead><tr><th>bar frequency</th>{BAR_FREQS.map((nu) => <th key={nu}>{nu}</th>)}</tr></thead>
            <tbody>
              <tr><td className="mr-a-t">A: measured in the image</td>{BAR_FREQS.map((nu) => <td key={nu}>{pct(measured(bars.a, nu))}</td>)}</tr>
              <tr><td className="mr-b-t">B: measured in the image</td>{BAR_FREQS.map((nu) => <td key={nu}>{pct(measured(bars.b, nu))}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <p className="note">Contrast transfer measured in the simulated bar-target image (fundamental of each bar group, image ÷ object). It matches the MTF curves; B is slightly higher at low frequency in a small target because its halo is wider than the bar group. The images are the object multiplied by each MTF in the Fourier domain, which is the same as convolving it with each PSF. <Kind k="numerical" /></p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ compact version for Common Confusions */

export function MtfResolutionMini() {
  const { A, B } = useMemo(() => designPair(), []);
  const { s, a, b } = useImages(A, B, 'bars', ONE);
  const openChapter = useOpenChapter();
  const go = () => {
    openChapter('imaging');
    let n = 0;
    // the chapter loads lazily and its computed figures grow as they finish, so re-align a few times
    const tick = () => {
      const el = document.getElementById('mtf-vs-resolution');
      if (el) for (const ms of [0, 400, 1000, 2000]) setTimeout(() => el.scrollIntoView({ block: 'start' }), ms);
      else if (n++ < 40) setTimeout(tick, 100);
    };
    setTimeout(tick, 100);
  };
  return (
    <div className="demo mr-root">
      <div>
        <MtfChart compact t={0.2} curves={[{ f: (v) => mtfOf(A, v), cls: 'mr-a', label: 'System A' }, { f: (v) => mtfOf(B, v), cls: 'mr-b', label: 'System B' }]} />
        <div className="mr-imgs two">
          {[{ d: a, l: 'System A' }, { d: b, l: 'System B' }].map(({ d, l }) => <div key={l}><Heatmap data={d} nx={s.n} ny={s.n} cmap="gray" vmin={0} vmax={1} origin="upper" extent={[0, s.n, s.n, 0]} axes={false} colorbar={false} smooth maxWidth={200} title={l} /></div>)}
        </div>
      </div>
      <p className="note">Both reach 20% contrast at 200 lp/mm, so both "resolve 200 lp/mm". A keeps 57% contrast at 100 lp/mm, B only 35%, and B's halo grays the shadows. <Kind k="numerical" /></p>
      <button className="btn explore" onClick={go}>Open the full section in Chapter {chNum('imaging')} →</button>
    </div>
  );
}
const ONE = () => 1;
