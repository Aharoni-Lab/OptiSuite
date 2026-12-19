/**
 * Aperture normalization experiment: the same physical wavefront seen through a smaller (or
 * decentered) aperture is described by different Zernike coefficients once the new aperture is
 * renormalized to ρ = 1.
 */
import { T } from '../learn/kit';
import { useMemo, useState } from 'react';
import { evalClassical } from '../engine/classical';
import { zernikeSum, osaToNM, zernikeName } from '../engine/zernike';
import { projectZernike } from '../engine/quadrature';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { BarChart } from '../viz/BarChart';
import { Panel, Slider, Segmented, Tex, Explain, Kind } from '../ui/controls';
import { useUpd, UnitsToggle } from './Sidebar';
import { fmt } from '../viz/format';
import { SERIES } from '../viz/colormaps';

const N = 90;

export default function ApertureScaling() {
  const [cfg, update] = useUpd();
  const [s, setS] = useState(0.6);
  const [dx, setDx] = useState(0);
  const [dy, setDy] = useState(0);
  const [mode, setMode] = useState<'physical' | 'normalized'>('physical');
  const lam = cfg.wavelength;
  const waves = cfg.display.units === 'waves';
  const us = waves ? 1 / lam : 1, uu = waves ? 'λ' : 'µm';
  const { hx, hy } = cfg.field;
  // physical wavefront over the reference (original) pupil, in µm
  const Wref = useMemo(() => (x: number, y: number) => evalClassical(cfg.classical, x, y, hx, hy) + zernikeSum(cfg.zernike, Math.hypot(x, y), Math.atan2(y, x), cfg.zernikeConvention), [cfg.classical, cfg.zernike, cfg.zernikeConvention, hx, hy]);
  // In 'physical' mode the physical OPD is fixed: the new pupil sees W_ref(c + s ρ′).
  // In 'normalized' mode the normalized coefficients are fixed: the new pupil sees W_ref(ρ′).
  const Wnew = useMemo(() => (mode === 'physical'
    ? (x: number, y: number) => Wref(dx + s * x, dy + s * y)
    : (x: number, y: number) => Wref(x, y)), [mode, Wref, s, dx, dy]);
  const physicalView = useMemo(() => {
    // what the physical pupil plane looks like (reference pupil coordinates)
    const out = new Float64Array(N * N), adm = new Float64Array(N * N);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = -1 + (2 * (j + 0.5)) / N, y = -1 + (2 * (i + 0.5)) / N;
      const inRef = x * x + y * y <= 1;
      const inNew = (x - dx) ** 2 + (y - dy) ** 2 <= s * s;
      let v: number;
      if (mode === 'physical') v = inRef ? Wref(x, y) : NaN;
      else v = inNew ? Wref((x - dx) / s, (y - dy) / s) : NaN;
      out[i * N + j] = v;
      adm[i * N + j] = inNew && (mode === 'normalized' || inRef) ? v : NaN;
    }
    return { out, adm };
  }, [mode, Wref, s, dx, dy]);
  const renorm = useMemo(() => {
    const out = new Float64Array(N * N);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = -1 + (2 * (j + 0.5)) / N, y = -1 + (2 * (i + 0.5)) / N;
      out[i * N + j] = x * x + y * y <= 1 ? Wnew(x, y) : NaN;
    }
    return out;
  }, [Wnew]);
  const cRef = useMemo(() => projectZernike((r, t) => Wref(r * Math.cos(t), r * Math.sin(t)), 6, 'normalized'), [Wref]);
  const cNew = useMemo(() => projectZernike((r, t) => Wnew(r * Math.cos(t), r * Math.sin(t)), 6, 'normalized'), [Wnew]);
  const sweep = useMemo(() => {
    const ss: number[] = [], comps: number[][] = [];
    const watch = [0, 1, 2, 3, 4, 5, 7, 8, 12];
    for (let k = 0; k < 40; k++) {
      const sv = 0.05 + (0.95 * k) / 39;
      ss.push(sv);
      const c = projectZernike((r, t) => Wref(dx + sv * r * Math.cos(t), dy + sv * r * Math.sin(t)), 6, 'normalized');
      comps.push(watch.map((j) => c[j] * us));
    }
    return { ss, watch, comps };
  }, [Wref, dx, dy, us]);
  const bars = Array.from(cNew).map((v, j) => {
    const { n, m } = osaToNM(j);
    return { label: `${n},${m}`, value: v * us, ghost: cRef[j] * us, title: `Z${n}^${m} ${zernikeName(n, m)}`, color: m === 0 ? 'var(--accent)' : 'var(--accent2)' };
  });
  const lim = useMemo(() => { let m = 0; for (const v of physicalView.out) if (!isNaN(v)) m = Math.max(m, Math.abs(v)); return m || 1; }, [physicalView]);
  const scal = useMemo(() => {
    const ss: number[] = [], ys: number[][] = [[], [], [], [], []];
    for (let k = 0; k <= 60; k++) { const sv = 0.1 + (0.9 * k) / 60; ss.push(sv); [4, 3, 2, 2, 1].forEach((p, i) => ys[i].push(Math.pow(sv, p))); }
    return { ss, ys };
  }, []);
  return (
    <div className="module">
      <h2 className="module-title">Aperture normalization and aberration scaling</h2>
      <p className="lead"><T id="zernike">Zernike polynomials</T> are defined on a unit circle, so their coefficients depend on which circle you <T id="normalization">normalize</T> to. Here the underlying wavefront is the active configuration's (field H = {fmt(Math.hypot(hx, hy))}). Shrink or move the aperture and watch the decomposition change even though the physical wavefront does not.</p>
      <div className="row" style={{ marginBottom: 8, gap: 16 }}>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'physical', label: 'Fixed physical wavefront, changing aperture' }, { value: 'normalized', label: 'Fixed normalized coefficients, changing aperture' }]} />
        <div style={{ width: 240 }}><Slider label="Aperture ratio R/R₀" value={s} min={0.05} max={1} step={0.01} onChange={setS} /></div>
        <div style={{ width: 200 }}><Slider label="Decenter x" value={dx} min={-0.9} max={0.9} step={0.01} onChange={(v) => setDx(Math.max(-1 + s, Math.min(1 - s, v)))} /></div>
        <div style={{ width: 200 }}><Slider label="Decenter y" value={dy} min={-0.9} max={0.9} step={0.01} onChange={(v) => setDy(Math.max(-1 + s, Math.min(1 - s, v)))} /></div>
        <UnitsToggle />
        <button className="btn" onClick={() => update((c) => { for (const k of Object.keys(c.classical)) c.classical[k] = 0; c.zernike = {}; c.classical.W040 = 1 * c.wavelength; c.field = { hx: 0, hy: 0 }; })}>Set pure W040 = 1 λ</button>
      </div>
      <div className="cols cols-3">
        <Panel title={mode === 'physical' ? '1 · Physical wavefront over the original pupil' : '1 · Physical wavefront (shape stretched to the new pupil)'} info="Reference pupil coordinates; the dashed circle is the new aperture.">
          <Heatmap data={physicalView.out} nx={N} ny={N} cmap="coolwarm" vmin={-lim} vmax={lim} extent={[-1, 1, -1, 1]} cLabel={`W (${uu})`} valueScale={us} unit={uu} maxWidth={330}
            overlay={{ circles: [{ x: dx, y: dy, r: s, color: '#111', dash: true, label: 'new aperture' }, { x: 0, y: 0, r: 1, color: '#888' }] }} />
        </Panel>
        <Panel title="2 · Portion admitted by the aperture">
          <Heatmap data={physicalView.adm} nx={N} ny={N} cmap="coolwarm" vmin={-lim} vmax={lim} extent={[-1, 1, -1, 1]} cLabel={`W (${uu})`} valueScale={us} unit={uu} maxWidth={330}
            overlay={{ circles: [{ x: dx, y: dy, r: s, color: '#111', dash: true }] }} />
        </Panel>
        <Panel title="3 · Renormalized to the new unit pupil">
          <Heatmap data={renorm} nx={N} ny={N} cmap="coolwarm" symmetric extent={[-1, 1, -1, 1]} xLabel="ρ′ x" yLabel="ρ′ y" cLabel={`W (${uu})`} valueScale={us} unit={uu} maxWidth={330} />
        </Panel>
      </div>
      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="Zernike decomposition over the new pupil [norm]" info="Solid: coefficients on the new (renormalized) pupil. Dashed: on the original pupil." exportName="scaling_bars">
          <BarChart bars={bars} yLabel={`${uu} [norm]`} height={200} />
          <p className="note">{mode === 'physical'
            ? 'Fixed physical wavefront: the higher orders shrink fast (spherical ∝ s⁴) and lower orders appear (defocus, tilt, piston), and a decentered aperture adds coma, astigmatism and tilt from pure spherical aberration. Nothing about the lens changed, only the part of the wavefront you look at.'
            : 'Fixed normalized coefficients: by definition the decomposition is unchanged. Physically this is a different lens (its aberrations in µm scale with the new pupil the way a scaled design would), not the same lens stopped down.'}</p>
        </Panel>
        <Panel title="Coefficients versus aperture ratio (fixed physical wavefront)" exportName="scaling_sweep">
          <LinePlot height={220} xLabel="aperture ratio R/R₀" yLabel={`coefficient (${uu}) [norm]`} legend="tl"
            series={sweep.watch.map((j, i) => ({ x: sweep.ss, y: sweep.comps.map((c) => c[i]), label: `Z${osaToNM(j).n}^${osaToNM(j).m}`, color: SERIES[i % SERIES.length], dash: i >= SERIES.length ? '4 2' : undefined }))}
            vlines={[{ x: s, color: '#d9532c' }]} />
        </Panel>
      </div>
      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="Primary Seidel scaling with aperture radius" tag="exact" exportName="seidel_scaling">
          <LinePlot height={220} logX logY xLabel="R/R₀" yLabel="coefficient / value at R₀" xRange={[0.1, 1]} yRange={[1e-4, 1]} legend="br"
            series={[{ x: scal.ss, y: scal.ys[0], label: 'spherical ∝ R⁴' }, { x: scal.ss, y: scal.ys[1], label: 'coma ∝ R³' }, { x: scal.ss, y: scal.ys[2], label: 'astigmatism ∝ R²' }, { x: scal.ss, y: scal.ys[3], label: 'field curvature ∝ R²', dash: '4 3' }, { x: scal.ss, y: scal.ys[4], label: 'distortion ∝ R' }]}
            vlines={[{ x: s, color: '#d9532c' }]} />
          <div className="eq-box"><Tex block>{'W_{klm}(R) = W_{klm}(R_0)\\left(\\tfrac{R}{R_0}\\right)^{l}\\quad\\text{at fixed physical field } H \\text{ and fixed prescription}'}</Tex></div>
        </Panel>
        <Panel title="Why the two modes differ">
          <Explain open title="Explanation">
            <p>With a fixed lens, stopping down keeps the physical OPD W(r) in µm. Writing it in the new normalized coordinate ρ′ = r/R gives W(Rρ′), so a term W<sub>klm</sub>ρ<sup>l</sup> becomes W<sub>klm</sub>(R/R₀)<sup>l</sup>ρ′<sup>l</sup>: high pupil powers fade fastest. <Kind k="exact" /></p>
            <p>Zernike polynomials of the new pupil are not the old ones restricted to a smaller circle, so a single old Zernike term is re-expressed as several new ones of equal or lower order (e.g. Z₄⁰ → Z₄⁰, Z₂⁰, Z₀⁰). Decentered apertures also mix in m ≠ 0 terms.</p>
            <p>Keeping the normalized coefficients fixed instead describes a family of different lenses whose aberrations scale with their own aperture. Changing a lens prescription is therefore not equivalent to resizing the pupil.</p>
            <p>The aperture also changes NA, and with it diffraction. That trade-off is in the "Diffraction vs aberration" module.</p>
          </Explain>
        </Panel>
      </div>
    </div>
  );
}
