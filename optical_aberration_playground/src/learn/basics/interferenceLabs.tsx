/** Demos of the "Interference and coherence" chapter. Physics in interferenceLogic.ts. */
import { useMemo, useState } from 'react';
import { Segmented, Slider, useAnimation } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { fmt } from '../../viz/format';
import { coherenceLength, doubleSlit, filmColor, filmReflectance, gammaTemporal, michelson, twoPoints, twoWaves } from './interferenceLogic';
import { C, Draw, Facts, RayLine, Split, Verdict, path, type Pt } from './ui';

/** Two waves and their sum, drawn as waves and as rotating arrows. */
export function TwoWavesLab() {
  const [ph, setPh] = useState(60), [a2, setA2] = useState(1), [t, setT] = useState(0), [play, setPlay] = useState(true);
  useAnimation(play, 1, (dt) => setT((v) => v + dt));
  const p = (ph * Math.PI) / 180, I = twoWaves(1, a2 * a2, p), wt = t * 2;
  const wave = (A: number, f: number, y: number): Pt[] => Array.from({ length: 121 }, (_, i) => [10 + i * 2.6, y - 17 * A * Math.cos((i / 120) * 6 * Math.PI - wt + f)]);
  const sum: Pt[] = wave(1, 0, 0).map(([x], i) => { const u = (i / 120) * 6 * Math.PI - wt; return [x, 190 - 17 * (Math.cos(u) + a2 * Math.cos(u + p))]; });
  const O: Pt = [425, 125], s = 34, e1: Pt = [O[0] + s, O[1]], e2: Pt = [e1[0] + s * a2 * Math.cos(p), e1[1] - s * a2 * Math.sin(p)];
  return (
    <div className="demo">
      <Split fig={
        <Draw w={520} h={240} label="Two waves and their sum">
          <polyline points={path(wave(1, 0, 34))} fill="none" stroke={C.blue} strokeWidth={2} /><polyline points={path(wave(a2, p, 92))} fill="none" stroke={C.red} strokeWidth={2} />
          <polyline points={path(sum)} fill="none" stroke={C.green} strokeWidth={2.6} />
          <text x={10} y={12} style={{ fill: C.blue }}>wave 1</text><text x={10} y={68} style={{ fill: C.red }}>wave 2</text><text x={10} y={136} style={{ fill: C.green }}>sum of the fields</text>
          <circle cx={O[0]} cy={O[1]} r={s * (1 + a2)} fill="none" stroke="var(--border)" />
          <line x1={O[0]} y1={O[1]} x2={e1[0]} y2={e1[1]} stroke={C.blue} strokeWidth={3} /><line x1={e1[0]} y1={e1[1]} x2={e2[0]} y2={e2[1]} stroke={C.red} strokeWidth={3} />
          <line x1={O[0]} y1={O[1]} x2={e2[0]} y2={e2[1]} stroke={C.green} strokeWidth={3} strokeDasharray="6 3" />
          <text x={O[0]} y={222} textAnchor="middle" className="m">as arrows, tip to tail</text>
        </Draw>
      }>
        <Slider label="Phase difference" value={ph} min={0} max={360} step={1} digits={0} unit="°" onChange={setPh} />
        <Slider label="Amplitude of wave 2" value={a2} min={0} max={1} step={0.05} digits={2} onChange={setA2} />
        <button className="btn" onClick={() => setPlay(!play)}>{play ? 'Pause the waves' : 'Run the waves'}</button>
        <Facts items={[['Path difference', `${(ph / 360).toFixed(2)} λ`], ['Intensity of the sum', `${fmt(I, 3)} × wave 1`], ['Sum of the two intensities', `${fmt(1 + a2 * a2, 3)} × wave 1`]]} />
        <Verdict>{I > 1.02 * (1 + a2 * a2) ? 'Constructive: brighter than the two beams added separately.' : I < 0.98 * (1 + a2 * a2) ? 'Destructive: darker than the two beams added separately.' : 'Neither: exactly the two intensities added.'}</Verdict>
      </Split>
    </div>
  );
}

const SRC = { laser: { name: 'laser', lam: 0.633, d: 1e-6 }, led: { name: 'LED', lam: 0.633, d: 0.02 }, white: { name: 'white light', lam: 0.55, d: 0.3 } };
type Src = keyof typeof SRC;
/** Michelson interferometer: move one mirror and watch the fringes come and go with the coherence length. */
export function MichelsonLab() {
  const [src, setSrc] = useState<Src>('led'), [d, setD] = useState(1.2);
  const S = SRC[src], g = gammaTemporal(2 * d, S.lam, S.d), lc = coherenceLength(S.lam, S.d), N = 90;
  const view = useMemo(() => { const o = new Float64Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (2 * x) / (N - 1) - 1, v = (2 * y) / (N - 1) - 1; o[y * N + x] = u * u + v * v > 1 ? NaN : michelson(d + 0.9 * u, S.lam, S.d); } return o; }, [d, S]);
  const xs = useMemo(() => Array.from({ length: 1601 }, (_, i) => -12 + (24 * i) / 1600), []);
  const m = 24 * Math.max(-1, Math.min(1, d / 12));
  return (
    <div className="demo">
      <div className="bx-ctl"><span>Light source</span><Segmented value={src} onChange={setSrc} options={(Object.keys(SRC) as Src[]).map((k) => ({ value: k, label: SRC[k].name }))} /></div>
      <div className="bx-two">
        <Draw w={360} h={250} label="Michelson interferometer: a beam splitter sends light to two mirrors and recombines it">
          <text x={10} y={112}>source</text><circle cx={22} cy={130} r={9} fill={C.gold} />
          <polyline points={path([[31, 130], [150, 130], [150, 34]])} fill="none" stroke={C.red} strokeWidth={2} /><polyline points={path([[150, 130], [272 + m, 130]])} fill="none" stroke={C.blue} strokeWidth={2} />
          <polyline points={path([[148, 130], [148, 206]])} fill="none" stroke={C.red} strokeWidth={2} /><polyline points={path([[152, 130], [152, 206]])} fill="none" stroke={C.blue} strokeWidth={2} />
          <line x1={128} y1={152} x2={172} y2={108} stroke="currentColor" strokeWidth={4} opacity={0.6} /><text x={66} y={160} className="m">beam splitter</text>
          <rect x={122} y={24} width={56} height={8} fill="currentColor" /><text x={186} y={33}>fixed mirror</text>
          <rect x={272 + m} y={102} width={8} height={56} fill="currentColor" /><text x={276 + m} y={92} textAnchor="middle">moving mirror</text>
          <line x1={272} x2={272} y1={164} y2={176} stroke="var(--muted)" /><text x={272} y={190} textAnchor="middle" className="m">equal arms</text>
          <rect x={126} y={206} width={48} height={10} fill={C.green} /><text x={150} y={234} textAnchor="middle">detector</text>
        </Draw>
        <div><Heatmap data={view} nx={N} ny={N} cmap="inferno" vmin={0} vmax={1} axes={false} colorbar={false} maxWidth={190} smooth /><div className="small muted">what the detector sees (mirror slightly tilted)</div></div>
      </div>
      <LinePlot height={150} xLabel="mirror position from equal arms (µm)" yLabel="signal" xRange={[-12, 12]} yRange={[0, 1]} legend="none" series={[{ x: xs, y: xs.map((x) => michelson(x, S.lam, S.d)), color: C.blue, width: 1 }]} vlines={[{ x: d, color: C.red, label: 'mirror' }]} />
      <div className="cols cols-2">
        <Slider label="Move the mirror by" value={d} min={-12} max={12} step={0.02} digits={2} unit="µm" onChange={setD} />
        <Facts items={[['Path difference (2 × mirror)', `${fmt(2 * Math.abs(d), 3)} µm`], ['Coherence length λ²/Δλ', src === 'laser' ? `${fmt(lc / 1e4, 2)} cm` : `${fmt(lc, 2)} µm`], ['Fringe visibility', `${fmt(100 * g, 2)}%`]]} />
      </div>
    </div>
  );
}

/** Double slit with an adjustable source size and spectrum: the two kinds of coherence fail in different ways. */
export function TwoCoherencesLab() {
  const [src, setSrc] = useState(0), [band, setBand] = useState(1);
  const p = { sep: 50, lam: 0.55, dlam: band / 1000, src: src / 1000 };
  const mr = Array.from({ length: 501 }, (_, i) => -100 + (200 * i) / 500), I = mr.map((x) => doubleSlit(x / 1000, p));
  const W = 240, img = useMemo(() => { const o = new Float64Array(W * 24); for (let i = 0; i < W; i++) { const v = doubleSlit((-100 + (200 * i) / (W - 1)) / 1000, { sep: 50, lam: 0.55, dlam: band / 1000, src: src / 1000 }); for (let j = 0; j < 24; j++) o[j * W + i] = v; } return o; }, [src, band]);
  const h = 6 + src * 5;
  return (
    <div className="demo">
      <Draw w={520} h={120} label="A source of adjustable size lights two slits; fringes form on a screen">
        <rect x={34} y={60 - h / 2} width={8} height={h} fill={C.gold} rx={3} /><text x={38} y={114} textAnchor="middle">source</text>
        <line x1={200} x2={200} y1={6} y2={42} stroke="currentColor" strokeWidth={4} /><line x1={200} x2={200} y1={48} y2={72} stroke="currentColor" strokeWidth={4} /><line x1={200} x2={200} y1={78} y2={104} stroke="currentColor" strokeWidth={4} /><text x={200} y={117} textAnchor="middle">two slits</text>
        {[60 - h / 2 + 2, 60 + h / 2 - 2].map((y, i) => <g key={i}><RayLine pts={[[42, y], [200, 45], [470, 60]]} color={i ? C.blue : C.red} width={1} head={null} /><RayLine pts={[[42, y], [200, 75], [470, 60]]} color={i ? C.blue : C.red} width={1} head={null} /></g>)}
        <line x1={472} x2={472} y1={6} y2={104} stroke={C.green} strokeWidth={4} /><text x={472} y={117} textAnchor="middle">screen</text>
      </Draw>
      <div className="bx-strip"><Heatmap data={img} nx={W} ny={24} cmap="inferno" vmin={0} vmax={1} axes={false} colorbar={false} maxWidth={1100} aspect={0.07} smooth /></div>
      <LinePlot height={130} xLabel="angle on the screen (mrad)" yLabel="brightness" yRange={[0, 1.05]} legend="none" series={[{ x: mr, y: I, color: C.green }]} />
      <div className="cols cols-2">
        <Slider label="Source size, seen from the slits (spatial)" value={src} min={0} max={11} step={0.1} digits={1} unit="mrad" onChange={setSrc} />
        <Slider label="Width of the spectrum (temporal)" value={band} min={0.1} max={200} step={1} digits={0} unit="nm" onChange={setBand} />
      </div>
      <Verdict>{src < 1.5 && band < 25 ? 'Small source, narrow spectrum: sharp fringes everywhere.' : src >= 1.5 && band < 25 ? 'A wide source fades all fringes by the same amount, even the central one: spatial coherence is lost.' : src < 1.5 ? 'A wide spectrum keeps the central fringe but fades the outer ones, where the path difference is large: temporal coherence is lost.' : 'Both are lost: the center has faded and the outer fringes are gone.'}</Verdict>
    </div>
  );
}

const FILMS = { ar: { name: 'anti-reflection coating (MgF₂ on glass)', nf: 1.38, ns: 1.52 }, soap: { name: 'soap film in air', nf: 1.33, ns: 1 }, oil: { name: 'oil on water', nf: 1.47, ns: 1.33 } };
/** Reflection of a single thin film, computed exactly at normal incidence. */
export function ThinFilmLab() {
  const [k, setK] = useState<keyof typeof FILMS>('ar'), [d, setD] = useState(100);
  const F = FILMS[k], R = (l: number) => filmReflectance(l, F.nf, d / 1000, F.ns);
  const nm = Array.from({ length: 121 }, (_, i) => 400 + 2.5 * i), y = nm.map((l) => 100 * R(l / 1000)), top = k === 'ar' ? 5 : k === 'soap' ? 9 : 5;
  const rgb = filmColor(R), g = (v: number) => Math.round(255 * Math.min(1, (v * 100) / top) ** 0.45);
  const flip = F.nf > F.ns;
  return (
    <div className="demo">
      <div className="bx-ctl"><span>Film</span><Segmented small value={k} onChange={(v) => { setK(v); setD(v === 'ar' ? 100 : 300); }} options={(Object.keys(FILMS) as (keyof typeof FILMS)[]).map((x) => ({ value: x, label: FILMS[x].name }))} /></div>
      <div className="bx-two">
        <Draw w={320} h={190} label="Light reflected from the top and the bottom of a thin film">
          <rect x={0} y={70} width={320} height={12 + d / 11} fill={C.gold} opacity={0.25} /><rect x={0} y={82 + d / 11} width={320} height={190} fill={C.blue} opacity={k === 'soap' ? 0.02 : 0.15} />
          <RayLine pts={[[40, 8], [100, 70], [160, 8]]} color={C.red} /><RayLine pts={[[100, 70], [122, 82 + d / 11], [144, 70], [204, 8]]} color={C.blue} head={2} />
          <text x={166} y={18} style={{ fill: C.red }}>1</text><text x={210} y={18} style={{ fill: C.blue }}>2</text>
          <text x={312} y={62} textAnchor="end">air</text><text x={312} y={82 + d / 22} textAnchor="end">film, n = {F.nf}, {d} nm</text><text x={312} y={104 + d / 11} textAnchor="end">{k === 'ar' ? 'glass' : k === 'soap' ? 'air' : 'water'}</text>
          <rect x={10} y={146} width={62} height={34} rx={5} fill={`rgb(${rgb.map(g).join(',')})`} stroke="var(--border)" /><text x={80} y={168}>color of the reflection</text>
        </Draw>
        <LinePlot height={190} xLabel="wavelength (nm)" yLabel="reflected (%)" yRange={[0, top]} legend="none" series={[{ x: nm, y, color: C.purple }]} hlines={k === 'ar' ? [{ y: 4.26, label: 'bare glass', color: C.gray }] : []} />
      </div>
      <Slider label="Film thickness" value={d} min={0} max={800} step={5} digits={0} unit="nm" onChange={setD} />
      <Verdict>{flip ? 'Only the top reflection is flipped (the light meets a denser material there, but not at the bottom), so for a very thin film the two reflections cancel. ' + (k === 'soap' ? 'A soap film about to burst looks black.' : 'Very thin oil reflects no more than bare water.') : 'Both reflections are flipped, so they cancel when the film is a quarter of a wavelength thick, about 100 nm for green light.'}</Verdict>
    </div>
  );
}

/** Two close points, added as fields or as intensities. */
export function CoherentImagingLab() {
  const [sep, setSep] = useState(0.61), [ph, setPh] = useState(0);
  const x = Array.from({ length: 241 }, (_, i) => -1.5 + i / 80), norm = (y: number[]) => { const m = Math.max(...y); return y.map((v) => v / m); };
  const inc = norm(x.map((v) => twoPoints(v, sep, 'incoherent'))), coh = norm(x.map((v) => twoPoints(v, sep, 'coherent', (ph * Math.PI) / 180)));
  const dip = (y: number[]) => 100 * (1 - y[120]);
  return (
    <div className="demo">
      <LinePlot height={200} xLabel="position (λ/NA)" yLabel="brightness" yRange={[0, 1.08]} legend="tr" series={[{ x, y: inc, color: C.blue, label: 'incoherent: add intensities' }, { x, y: coh, color: C.red, label: `coherent, ${ph}° apart` }]} vlines={[{ x: -sep / 2, color: C.gray }, { x: sep / 2, color: C.gray }]} />
      <div className="cols cols-2">
        <Slider label="Distance between the two points" value={sep} min={0.3} max={1.4} step={0.01} digits={2} unit="λ/NA" onChange={setSep} />
        <Slider label="Phase between the points (coherent light)" value={ph} min={0} max={180} step={5} digits={0} unit="°" onChange={setPh} />
      </div>
      <Facts items={[['Dip between the points, incoherent', `${fmt(Math.max(0, dip(inc)), 2)}%`], ['Dip, coherent', `${fmt(Math.max(0, dip(coh)), 2)}%`]]} />
      <Verdict>{ph < 60 ? 'In phase, the two images reinforce each other in the middle: coherent light separates the points worse.' : ph > 120 ? 'In opposite phase, they cancel in the middle: there is always a dark line, even for points that are too close to resolve.' : 'At 90° the cross term vanishes, and coherent light gives exactly the incoherent image.'}</Verdict>
    </div>
  );
}
