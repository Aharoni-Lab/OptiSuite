/**
 * Beam homogenizers: turning a Gaussian laser beam or a lumpy LED into flat illumination with a
 * diffuser, a light pipe (integrating rod) or an imaging microlens-array (fly's-eye) homogenizer.
 * One-dimensional models; the 2D view is the product of two 1D profiles (separable square optics).
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider, Toggle } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { Heatmap } from '../../viz/Heatmap';
import { fmt } from '../../viz/format';

export type Source = 'laser' | 'led';
export type Method = 'none' | 'diffuser' | 'rod' | 'mla';
const NX = 241;
const xs = Array.from({ length: NX }, (_, i) => -1.5 + (3 * i) / (NX - 1));

/** Input irradiance across the entrance aperture x ∈ [−1, 1]. */
export function sourceProfile(src: Source, x: number) {
  if (Math.abs(x) > 1) return 0;
  if (src === 'laser') return Math.exp((-2 * x * x) / (0.45 * 0.45));
  // an LED with four dies and bond pads: lumpy and asymmetric
  return [[-0.55, 0.9], [-0.15, 1], [0.25, 0.7], [0.62, 0.85]].reduce((a, [c, h]) => a + h * Math.exp(-((x - c) ** 2) / (2 * 0.11 * 0.11)), 0) * (1 - 0.6 * Math.abs(x));
}

function rng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

/** Output profile on the target, sampled at xs (target is |x| ≤ 1). */
export function homogenize(src: Source, method: Method, p: { diffAngle: number; rodLen: number; lenslets: number; average?: boolean }) {
  const inp = xs.map((x) => sourceProfile(src, x));
  let out: number[];
  if (method === 'none') out = inp.slice();
  else if (method === 'diffuser') {
    const s = 0.05 + p.diffAngle * 0.05; // blur width in field units grows with the diffusion angle
    out = xs.map((x) => { let a = 0, n = 0; for (let i = 0; i < NX; i++) { const w = Math.exp(-((x - xs[i]) ** 2) / (2 * s * s)); a += w * inp[i]; n += w; } return a / n; });
  } else if (method === 'rod') {
    // rays from the source with angles ±0.35 rad, propagated rodLen widths and folded by the walls (|x| ≤ 1)
    const r = rng(3), bins = new Array(NX).fill(0), nRay = 60000;
    for (let k = 0; k < nRay; k++) {
      // sample a start position from the profile by rejection
      let x0 = 0; for (;;) { x0 = -1 + 2 * r(); if (r() * 1.6 < sourceProfile(src, x0)) break; }
      const th = (r() * 2 - 1) * 0.35;
      let x = x0 + p.rodLen * 2 * Math.tan(th); // rod width = 2
      x = ((x + 1) % 4 + 4) % 4; x = x > 2 ? 4 - x : x; x -= 1; // mirror folding into [−1, 1]
      const i = Math.round(((x + 1.5) / 3) * (NX - 1)); bins[i]++;
    }
    out = bins.map((b, i) => (Math.abs(xs[i]) <= 1 ? b : 0));
  } else {
    // imaging fly's eye: each lenslet's slice of the input is stretched over the whole target and all are summed
    const N = p.lenslets, pitch = 2 / N;
    out = xs.map((u) => {
      if (Math.abs(u) > 1) return 0;
      let a = 0; for (let kk = 0; kk < N; kk++) a += sourceProfile(src, -1 + kk * pitch + ((u + 1) / 2) * pitch); return a;
    });
    // condenser aberration softens the edges a little
    const s = 0.025; const o2 = out.slice();
    out = xs.map((x) => { let a = 0, n = 0; for (let i = 0; i < NX; i++) { const w = Math.exp(-((x - xs[i]) ** 2) / (2 * s * s)); a += w * o2[i]; n += w; } return a / n; });
  }
  // coherent light: interference adds speckle (diffuser, rod) or a regular fringe grid (lenslet array)
  if (src === 'laser' && method !== 'none' && !p.average) {
    const r = rng(11);
    if (method === 'mla') out = out.map((v, i) => v * (0.3 + 0.7 * Math.cos(Math.PI * xs[i] * p.lenslets) ** 2));
    else {
      // fully developed speckle smoothed over a short correlation length
      const raw = xs.map(() => -Math.log(r() + 1e-9));
      const sm = raw.map((_, i) => { let a = 0, n = 0; for (let k = -2; k <= 2; k++) { const j = Math.min(NX - 1, Math.max(0, i + k)); a += raw[j]; n++; } return a / n; });
      out = out.map((v, i) => v * sm[i]);
    }
  }
  const mx = Math.max(...out) || 1;
  return { inp: inp.map((v) => v / Math.max(...inp)), out: out.map((v) => v / mx) };
}

/** Uniformity over the central 80% of the target: 1 − (max − min)/(max + min). */
export function uniformity(out: number[]) {
  const c = out.filter((_, i) => Math.abs(xs[i]) <= 0.8);
  const mx = Math.max(...c), mn = Math.min(...c);
  return 1 - (mx - mn) / (mx + mn);
}

export function HomogenizerLab() {
  const [src, setSrc] = useState<Source>('laser');
  const [method, setMethod] = useState<Method>('mla');
  const [diffAngle, setDiffAngle] = useState(5);
  const [rodLen, setRodLen] = useState(4);
  const [lenslets, setLenslets] = useState(10);
  const [average, setAverage] = useState(true);
  const { inp, out } = useMemo(() => homogenize(src, method, { diffAngle, rodLen, lenslets, average }), [src, method, diffAngle, rodLen, lenslets, average]);
  const U = uniformity(out);
  const inTarget = out.reduce((a, v, i) => a + (Math.abs(xs[i]) <= 1 ? v : 0), 0) / (out.reduce((a, v) => a + v, 0) || 1);
  const n2 = 80, grid = useMemo(() => {
    const prof = Array.from({ length: n2 }, (_, i) => out[Math.round((i / (n2 - 1)) * (NX - 1))]);
    const g = new Float64Array(n2 * n2); for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) g[j * n2 + i] = prof[i] * prof[j]; return g;
  }, [out]);
  return (
    <div className="demo">
      <div className="row tight wrap">
        <Segmented small value={src} onChange={setSrc} options={[{ value: 'laser', label: 'laser (Gaussian, coherent)' }, { value: 'led', label: 'LED (lumpy, incoherent)' }]} />
        <Segmented small value={method} onChange={setMethod} options={[{ value: 'none', label: 'no homogenizer' }, { value: 'diffuser', label: 'diffuser' }, { value: 'rod', label: 'light pipe (rod)' }, { value: 'mla', label: 'microlens arrays (fly’s eye)' }]} />
      </div>
      {method === 'diffuser' && <Slider label="Diffusion angle" value={diffAngle} min={0.5} max={20} step={0.5} unit="°" onChange={setDiffAngle} />}
      {method === 'rod' && <Slider label="Rod length (in rod widths)" value={rodLen} min={0.5} max={12} step={0.1} onChange={setRodLen} />}
      {method === 'mla' && <Slider label="Lenslets across the beam" value={lenslets} min={2} max={30} step={1} onChange={setLenslets} />}
      {src === 'laser' && method !== 'none' && <Toggle label="Average out interference (rotating diffuser or vibrating fiber during the exposure)" value={average} onChange={setAverage} />}
      <div className="cols cols-12">
        <div style={{ maxWidth: 220 }}><Heatmap data={grid} nx={n2} ny={n2} cmap="inferno" vmin={0} vmax={1} axes={false} colorbar={false} maxWidth={200} title="illuminated field (2D)" /></div>
        <LinePlot height={200} xLabel="position (target = −1 … 1)" yLabel="irradiance" yRange={[0, 1.05]} series={[
          { x: xs, y: inp, label: 'input', color: 'var(--muted)', dash: '4 3' },
          { x: xs, y: out, label: 'output', color: '#d9532c', width: 2, area: true },
        ]} vlines={[{ x: -1, color: 'var(--fg)', dash: '2 2' }, { x: 1, color: 'var(--fg)', dash: '2 2' }]} legend="tr" />
      </div>
      <div className="inline-stats">
        <span>uniformity over the central 80%: <b>{fmt(U * 100, 3)}%</b></span>
        <span>light inside the target: {fmt(inTarget * 100, 3)}%</span>
        {src === 'laser' && method !== 'none' && !average && <span className="bad">coherent light: {method === 'mla' ? 'regular interference grid' : 'speckle'}</span>}
      </div>
      <p className="note">
        {method === 'none' && 'Without a homogenizer the field copies the source: the center of a Gaussian beam is much brighter than its edge, and an LED shows the image of its dies.'}
        {method === 'diffuser' && 'A diffuser spreads every point into a cone and blurs the profile. It is simple and cheap, but it never makes a flat top (the edges stay soft and light spills outside), and with a laser it creates speckle.'}
        {method === 'rod' && 'In a light pipe the walls act as mirrors: the exit face sees many mirror images of the source side by side (a kaleidoscope), which add up. A longer rod gives more reflections and a flatter field; the square exit face is then imaged onto the sample.'}
        {method === 'mla' && 'The first lenslet array cuts the beam into many small pieces; the second array and a condenser lens image every piece onto the same target, on top of one another. Any lumpiness averages out, and the edges are sharp. More lenslets: flatter field. This is the design used in lithography and in flat-field microscope illuminators.'} <Kind k="illustrative" /> (1D models: ray folding for the rod, sub-aperture superposition for the arrays)
      </p>
    </div>
  );
}
