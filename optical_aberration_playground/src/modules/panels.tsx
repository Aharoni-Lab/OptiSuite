/**
 * The synchronized workspace panels. Each takes a computed Bundle plus its configuration.
 */
import { useMemo, useState } from 'react';
import type { Bundle } from '../engine/compute';
import type { OpticalConfig } from '../engine/config';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { Surface3D } from '../viz/Surface3D';
import { BarChart } from '../viz/BarChart';
import { Segmented, Slider, Stat, Info, Toggle, Kind } from '../ui/controls';
import { fmt } from '../viz/format';
import { RayDiagram, rayStyle, type RayDiagramEdit } from './RayDiagram';
import { solveSystem } from '../engine/paraxial';
import { buildModel } from '../engine/wavefront';
import { classicalTerms } from '../engine/classical';
import { osaToNM, zernikeName, normFactor, nollIndex } from '../engine/zernike';
import { useWorker } from '../worker/client';
import { makeTestImage } from '../engine/testImages';
import { pupilLabel } from '../engine/pupil';
import { useStore } from '../state/store';

export type PanelProps = { b: Bundle; cfg: OpticalConfig };

export const unitsOf = (cfg: OpticalConfig) => (cfg.display.units === 'waves' ? { s: 1 / cfg.wavelength, u: 'λ' } : { s: 1, u: 'µm' });

export function fieldPsi(cfg: OpticalConfig) {
  return cfg.field.hx || cfg.field.hy ? Math.atan2(cfg.field.hy, cfg.field.hx) : Math.PI / 2;
}

/** Tangential ray-fan function ε(ρ) along the field direction, from the wavefront gradient. */
export function useRayFan(cfg: OpticalConfig) {
  return useMemo(() => {
    const model = buildModel(cfg);
    const psi = fieldPsi(cfg);
    const c = Math.cos(psi), s = Math.sin(psi);
    return {
      model,
      tangential: (rho: number) => { const [gx, gy] = model.grad(rho * c, rho * s); return -(gx * c + gy * s) / model.na; },
      sagittal: (rho: number) => { const [gx, gy] = model.grad(-rho * s, rho * c); return -(-gx * s + gy * c) / model.na; },
    };
  }, [cfg]);
}

export function RayPanel({ b, cfg }: PanelProps) {
  const fan = useRayFan(cfg);
  const H = Math.hypot(cfg.field.hx, cfg.field.hy);
  const update = useStore((st) => st.update);
  const lams = cfg.polychromatic ? cfg.wavelengths.map((w) => w.lambda) : [cfg.wavelength];
  const edit: RayDiagramEdit = {
    onAperture: (h) => update((c) => {
      const s = c.system, k = s.apertureKind, r = h / Math.max(1e-9, solveSystem(s).stopDiameter / 2);
      const v = k === 'fnum' ? s.apertureValue / r : s.apertureValue * r;
      const [lo, hi] = k === 'fnum' ? [0.5, 32] : k === 'EPD' ? [0.5, 100] : k === 'NAimg' ? [0.01, 0.95 * s.nImage] : [0.005, 0.95 * s.nObject];
      s.apertureValue = Math.min(hi, Math.max(lo, v));
    }),
    onStop: (z) => update((c) => { c.system.stopPosition = Math.round(z * 10) / 10; }),
    onField: (h) => update((c) => {
      const cur = Math.hypot(c.field.hx, c.field.hy), ang = cur > 1e-9 ? Math.atan2(c.field.hy, c.field.hx) : Math.PI / 2;
      c.field = { hx: h * Math.cos(ang), hy: h * Math.sin(ang) };
    }),
    onFocus: (sp) => update((c) => {
      const s = c.system;
      const fNew = s.conjugate === 'infinity' ? sp : (s.objectDistance * sp) / (s.objectDistance + sp);
      s.focalLength = Math.min(500, Math.max(2, fNew));
      if (s.conjugate === 'finite' && s.objectDistance < s.focalLength * 1.02) s.objectDistance = s.focalLength * 1.02;
    }),
  };
  return (
    <div>
      <RayDiagram spec={cfg.system} sol={b.sys} field={H} rayError={fan.tangential} height={250} wavelengths={lams} edit={edit} />
      <div className="rd-quick">
        <Slider label="Wavelength λ" value={cfg.wavelength * 1000} min={350} max={1100} step={1} unit="nm" color={rayStyle(cfg.wavelength).color}
          onChange={(v) => update((c) => { c.wavelength = v / 1000; })} />
      </div>
    </div>
  );
}

export function PupilPanel({ b, cfg }: PanelProps) {
  const n = b.pupilN;
  return (
    <div className="row">
      <div style={{ flex: '1 1 220px' }}>
        <Heatmap data={b.amp} nx={n} ny={n} cmap="gray" vmin={0} vmax={maxOf(b.amp)} extent={[-1, 1, -1, 1]} xLabel="x_p (normalized)" yLabel="y_p" cLabel="amplitude A"
          overlay={{ circles: [{ x: 0, y: 0, r: 1, color: '#e0663a', dash: true, label: 'ρ = 1' }] }} maxWidth={300} />
      </div>
      <div className="stats" style={{ flex: '1 1 160px' }}>
        <Stat label="Shape" value={pupilLabel(cfg.pupil)} />
        <Stat label="Illumination" value={cfg.pupil.illumination === 'gaussian' ? `Gaussian w=${cfg.pupil.gaussianW}` : 'uniform'} />
        <Stat label="Entrance pupil Ø" value={fmt(b.sys.epDiameter)} unit="mm" info="Image of the aperture stop seen from object space." />
        <Stat label="Exit pupil Ø" value={fmt(b.sys.xpDiameter)} unit="mm" info="Image of the aperture stop seen from image space. The wavefront W is defined here." />
        <Stat label="Stop Ø" value={fmt(b.sys.stopDiameter)} unit="mm" />
        <Stat label="NA′ (image)" value={fmt(b.na)} />
        <Stat label="f/#" value={fmt(b.sys.fNumber)} />
        <Stat label="Normalized radius" value="ρ = r / R_XP" info="Every pupil map uses normalized coordinates: ρ = 1 is the edge of the circular reference pupil that defines NA and the Zernike normalization." />
      </div>
    </div>
  );
}

export function WavefrontPanel({ b, cfg }: PanelProps) {
  const { s, u } = unitsOf(cfg);
  return (
    <div>
      <Heatmap data={b.opd} nx={b.pupilN} ny={b.pupilN} cmap="coolwarm" symmetric extent={[-1, 1, -1, 1]} xLabel="x_p" yLabel="y_p" cLabel={`W (${u})`} valueScale={s} unit={u} maxWidth={360} />
      <div className="inline-stats">
        <span>RMS {fmt(b.stats.rms * s)} {u}</span><span>PV {fmt(b.stats.pv * s)} {u}</span>
        <span>RMS (tilt removed) {fmt(b.stats.rmsNoTilt * s)} {u}</span>
      </div>
    </div>
  );
}

export function Wavefront3DPanel({ b }: PanelProps) {
  const [ex, setEx] = useState(0.45);
  return (
    <div>
      <Surface3D data={b.opd} n={b.pupilN} height={260} zScale={ex} />
      <div className="row tight"><span className="muted small">height exaggeration</span><input type="range" min={0.05} max={1.2} step={0.01} value={ex} onChange={(e) => setEx(Number(e.target.value))} /></div>
    </div>
  );
}

export function SeidelPanel({ b, cfg }: PanelProps) {
  const { s, u } = unitsOf(cfg);
  const H = Math.hypot(cfg.field.hx, cfg.field.hy);
  const terms = classicalTerms(8).filter((t) => t.l > 0 && (cfg.classical[t.key] ?? 0) !== 0 || t.seidel);
  const bars = terms.map((t) => ({
    label: t.key, title: `${t.key} ${t.name} (wavefront degree ${t.degree}, ray order ${t.rayOrder})`,
    value: (cfg.classical[t.key] ?? 0) * Math.pow(H, t.k) * s * Math.pow(b.sys ? (cfg.apertureMode === 'physical' ? b.sys.epDiameter / cfg.referenceEPD : 1) : 1, t.l),
    ghost: (cfg.classical[t.key] ?? 0) * s,
    color: t.seidel ? 'var(--accent)' : 'var(--accent2)',
  }));
  return (
    <div>
      <BarChart bars={bars} yLabel={`${u}`} />
      <p className="note">Solid: effective value W<sub>klm</sub>H<sup>k</sup> at the current field (H = {fmt(H)}){cfg.apertureMode === 'physical' ? ' and aperture' : ''}. Dashed: coefficient at full field. Classical wavefront degree k + l counts field and pupil powers.</p>
    </div>
  );
}

export function ZernikePanel({ b, cfg }: PanelProps) {
  const { s, u } = unitsOf(cfg);
  const conv = cfg.zernikeConvention;
  const bars = Array.from(b.zfit.coeffs).map((c, j) => {
    const { n, m } = osaToNM(j);
    const v = conv === 'normalized' ? c : c * normFactor(n, m);
    return { label: String(j), value: v * s, title: `j=${j} (Noll ${nollIndex(n, m)}) Z${n}^${m} ${zernikeName(n, m)}`, color: m === 0 ? 'var(--accent)' : 'var(--accent2)' };
  });
  return (
    <div>
      <BarChart bars={bars.slice(0, 28)} yLabel={`${u} [${conv === 'normalized' ? 'norm' : 'unnorm'}]`} />
      <p className="note">
        Fit of the total wavefront, OSA/ANSI index j, {conv === 'normalized' ? 'normalized (coefficient = RMS contribution)' : 'unnormalized (coefficient = edge amplitude)'}.
        {' '}Method: {b.zfit.method === 'exact-quadrature' ? 'exact quadrature projection' : `least squares over the pupil samples (residual ${fmt(b.zfit.residual * s)} ${u})`}.
      </p>
    </div>
  );
}

export function PsfPanel({ b, cfg }: PanelProps) {
  const [mode, setMode] = useState<'diff' | 'spot' | 'det'>('diff');
  const log = cfg.display.psfLog;
  const update = useStore((st) => st.update);
  const half = (b.psf.n * b.psf.dx) / 2;
  const ext: [number, number, number, number] = [-half, half, -half, half];
  const norm = b.psf.peakIdeal;
  const scaled = useMemo(() => b.psf.data.map((v) => v / norm), [b.psf.data, norm]);
  const ideal = useMemo(() => b.psf.ideal.map((v) => v / norm), [b.psf.ideal, norm]);
  const airy = b.metrics.airyRadius;
  return (
    <div>
      <div className="row tight">
        <Segmented small value={mode} onChange={setMode} options={[{ value: 'diff', label: 'Diffraction PSF' }, { value: 'spot', label: 'Geometric spot' }, { value: 'det', label: 'Detector' }]} />
        <Toggle label="log" value={log} onChange={(v) => update((c) => { c.display.psfLog = v; })} />
      </div>
      {mode === 'diff' && (
        <div className="row">
          <div style={{ flex: '1 1 200px' }}>
            <Heatmap data={scaled} nx={b.psf.n} ny={b.psf.n} cmap="inferno" vmin={0} vmax={maxOf(scaled)} log={log} extent={ext} xLabel="x (µm)" yLabel="y (µm)" cLabel="I / I_peak,DL" title={`aberrated · Strehl ${fmt(b.metrics.strehl)}`} unit="" maxWidth={330}
              overlay={{ circles: [{ x: 0, y: 0, r: airy, color: '#7fd1ff', dash: true }] }} />
          </div>
          <div style={{ flex: '1 1 200px' }}>
            <Heatmap data={ideal} nx={b.psf.n} ny={b.psf.n} cmap="inferno" vmin={0} vmax={1} log={log} extent={ext} xLabel="x (µm)" yLabel="y (µm)" cLabel="I / I_peak,DL" title="diffraction-limited (same pupil)" maxWidth={330}
              overlay={{ circles: [{ x: 0, y: 0, r: airy, color: '#7fd1ff', dash: true, label: '0.61λ/NA' }] }} />
          </div>
        </div>
      )}
      {mode === 'spot' && (
        <div>
          <Heatmap data={new Float64Array(4).fill(NaN)} nx={2} ny={2} cmap="gray" extent={spotExtent(b)} xLabel="x (µm)" yLabel="y (µm)" colorbar={false} maxWidth={360} nanColor="var(--plot-bg)"
            overlay={{ scatter: { pts: b.spot.pts, color: 'var(--accent)' }, circles: [{ x: 0, y: 0, r: airy, color: '#e0663a', dash: true, label: 'Airy' }], points: [{ x: b.spot.cx, y: b.spot.cy, color: '#e0663a', r: 2.5 }] }} />
          <p className="note">Geometric spot: each dot is a ray from a pupil grid, landing at ε = −∇<sub>ρ</sub>W / NA′ relative to the Gaussian image point. RMS spot radius {fmt(b.spot.rms)} µm vs Airy radius {fmt(airy)} µm. Geometric optics ignores diffraction; it is meaningful only when the spot is much larger than the Airy disk. <Kind k="approx" /></p>
        </div>
      )}
      {mode === 'det' && (b.detector ? (
        <div>
          <Heatmap data={b.detector.data} nx={b.detector.n} ny={b.detector.n} cmap="inferno" extent={[-b.detector.n * b.detector.pitch / 2, b.detector.n * b.detector.pitch / 2, -b.detector.n * b.detector.pitch / 2, b.detector.n * b.detector.pitch / 2]} xLabel="x (µm)" yLabel="y (µm)" cLabel="fraction of energy per pixel" maxWidth={340} />
          <p className="note">PSF integrated over square pixels of pitch {b.detector.pitch} µm (box integration then sampling). Nyquist for this NA needs a pitch ≤ λ/(4NA′) = {fmt(b.lambda / (4 * b.na))} µm.</p>
        </div>
      ) : <p className="note">Enable detector sampling in the sidebar (Sampling → Detector) to see the pixel-integrated PSF.</p>)}
    </div>
  );
}

function maxOf(a: ArrayLike<number>) { let m = 0; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m || 1; }

function spotExtent(b: Bundle): [number, number, number, number] {
  let r = 2 * b.metrics.airyRadius;
  for (let i = 0; i < b.spot.pts.length; i++) r = Math.max(r, Math.abs(b.spot.pts[i]) * 1.1);
  return [-r, r, -r, r];
}

export function ProfilesPanel({ b }: PanelProps) {
  const [tab, setTab] = useState<'lin' | 'log' | 'ee'>('lin');
  const n = b.psf.peakIdeal;
  const x = b.profiles.x.map((v) => v / n), y = b.profiles.y.map((v) => v / n), xi = b.profiles.xIdeal.map((v) => v / n);
  return (
    <div>
      <Segmented small value={tab} onChange={setTab} options={[{ value: 'lin', label: 'Linear' }, { value: 'log', label: 'Log' }, { value: 'ee', label: 'Encircled energy' }]} />
      {tab !== 'ee' ? (
        <LinePlot height={210} logY={tab === 'log'} yRange={tab === 'log' ? [1e-5, 1.05] : undefined} xLabel="position through the PSF peak (µm)" yLabel="I / I_peak,DL"
          series={[{ x: b.profiles.s, y: xi, label: 'diffraction limit', color: 'var(--muted)', dash: '4 3' }, { x: b.profiles.s, y: x, label: 'x profile' }, { x: b.profiles.s, y, label: 'y profile' }]}
          hlines={tab === 'lin' ? [{ y: b.metrics.strehl, label: `Strehl ${fmt(b.metrics.strehl)}` }] : undefined} />
      ) : (
        <LinePlot height={210} xLabel="radius (µm)" yLabel="encircled energy" yRange={[0, 1.02]} legend="br"
          series={[{ x: b.ee.r, y: b.ee.eeIdeal, label: 'diffraction limit', color: 'var(--muted)', dash: '4 3' }, { x: b.ee.r, y: b.ee.ee, label: 'aberrated (about centroid)' }]}
          vlines={[{ x: b.metrics.airyRadius, label: 'Airy' }, { x: b.metrics.ee80, label: 'EE80', color: '#d9532c' }]} />
      )}
      <div className="inline-stats"><span>FWHM x {fmt(b.metrics.fwhmX)} µm</span><span>FWHM y {fmt(b.metrics.fwhmY)} µm</span><span>Airy FWHM {fmt(b.metrics.fwhmAiry)} µm</span><span>EE80 r {fmt(b.metrics.ee80)} µm</span></div>
    </div>
  );
}

export function FocusPanel({ b, cfg }: PanelProps) {
  const [log, setLog] = useState(false);
  const f = b.focus;
  const n = f.sliceN, norm = b.psf.peakIdeal;
  const half = (n * f.sliceDx) / 2;
  const xz = useMemo(() => {
    // rotate so z runs horizontally: data[z][x] → image rows = x, cols = z
    const out = new Float64Array(f.xzN * (f.xz.length / f.xzN));
    const nx = f.xz.length / f.xzN;
    for (let zi = 0; zi < f.xzN; zi++) for (let xi = 0; xi < nx; xi++) out[xi * f.xzN + zi] = f.xz[zi * nx + xi] / norm;
    return { data: out, nx };
  }, [f, norm]);
  const z0 = f.xzZ[0], z1 = f.xzZ[f.xzN - 1];
  const xh = (xz.nx * f.xzDx) / 2;
  return (
    <div>
      <div className="focus-strip">
        {Array.from(f.zs).map((z, i) => (
          <div key={i} className="focus-cell">
            <Heatmap data={f.slices.subarray(i * n * n, (i + 1) * n * n).map((v) => v / norm)} nx={n} ny={n} cmap="inferno" vmin={0} vmax={log ? 1 : Math.max(0.05, b.metrics.strehl * 1.05)} log={log} colorbar={false} axes={false} extent={[-half, half, -half, half]} maxWidth={90} />
            <span className="small muted">{fmt(z)} µm</span>
          </div>
        ))}
      </div>
      <div className="row tight"><Toggle label="log" value={log} onChange={setLog} /><span className="small muted">Slices span ±2 DOF (n′λ/NA′² = {fmt(b.metrics.dof)} µm) around the current focus; common scale I/I<sub>peak,DL</sub>.</span></div>
      <Heatmap data={xz.data} nx={f.xzN} ny={xz.nx} cmap="inferno" log={log} vmin={0} vmax={log ? 1 : maxOf(xz.data)} extent={[z0, z1, -xh, xh]} aspect={0.42} xLabel="focus shift z (µm)" yLabel="x (µm)" cLabel="I / I_peak,DL" title="axial (x–z) section through y = 0" maxWidth={640}
        overlay={{ lines: [{ x1: cfg.focusShift, y1: -xh, x2: cfg.focusShift, y2: xh, color: '#7fd1ff', dash: true }] }} />
      <LinePlot height={130} xLabel="focus shift z (µm)" yLabel="peak I/I_DL" series={[{ x: f.xzZ, y: f.peakVsZ.map((v) => v / norm), label: 'peak along x at each z' }]} legend="none" />
    </div>
  );
}

export function MtfPanel({ b, cfg }: PanelProps) {
  const [tab, setTab] = useState<'cuts' | 'map'>('cuts');
  const update = useStore((s) => s.update);
  const fmm = b.mtf.f.map((v) => v * 1000);
  const T = b.mtf.T, S = b.mtf.S;
  const half = ((b.mtf.n - 1) / 2) * b.mtf.df * 1000;
  return (
    <div>
      <div className="row tight">
        <Segmented small value={tab} onChange={setTab} options={[{ value: 'cuts', label: 'T / S curves' }, { value: 'map', label: '2D MTF' }]} />
        <span className="small muted">marker at ν/ν<sub>c</sub> =</span>
        <input type="range" min={0.02} max={0.98} step={0.01} value={cfg.display.mtfFreq} onChange={(e) => update((c) => { c.display.mtfFreq = Number(e.target.value); })} style={{ width: 90 }} />
      </div>
      {tab === 'cuts' ? (
        <LinePlot height={220} xLabel="spatial frequency (cycles/mm, image space)" yLabel="MTF" yRange={[0, 1.02]}
          series={[
            { x: fmm, y: b.mtf.dlAnalytic, label: 'diffraction limit (circular, analytic)', color: 'var(--muted)', dash: '4 3' },
            ...(cfg.pupil.shape !== 'circular' || cfg.pupil.illumination !== 'uniform' ? [{ x: fmm, y: b.mtf.ideal, label: 'diffraction limit (this pupil)', color: 'var(--muted)', dash: '1 2' }] : []),
            { x: fmm, y: T, label: 'tangential (T)' }, { x: fmm, y: S, label: 'sagittal (S)' },
          ]}
          vlines={[{ x: b.mtf.cutoff * 1000, label: `cutoff 2NA′/λ = ${fmt(b.mtf.cutoff * 1000)}` }, { x: b.metrics.mtfFreq * 1000, color: '#d9532c' }]} />
      ) : (
        <Heatmap data={b.mtf.map} nx={b.mtf.n} ny={b.mtf.n} cmap="viridis" vmin={0} vmax={1} extent={[-half, half, -half, half]} xLabel="f_x (cycles/mm)" yLabel="f_y (cycles/mm)" cLabel="MTF" maxWidth={340}
          overlay={{ circles: [{ x: 0, y: 0, r: b.mtf.cutoff * 1000, color: '#fff', dash: true }] }} />
      )}
      <div className="inline-stats"><span>at {fmt(b.metrics.mtfFreq * 1000)} c/mm: T {fmt(b.metrics.mtfT)} · S {fmt(b.metrics.mtfS)} · DL {fmt(b.metrics.mtfDL)}</span><span>T ∥ field direction</span></div>
    </div>
  );
}

export function ImagePanel({ cfg, b }: PanelProps) {
  const [target, setTarget] = useState<'siemens' | 'usaf1951' | 'usaf' | 'beads'>('siemens');
  const img = useMemo(() => makeTestImage(target, 256), [target]);
  // pixel pitch: 1/3 of the Airy radius so the PSF is resolved
  const pitch = Number((b.metrics.airyRadius / 3).toPrecision(3));
  const args = { cfg, w: 256, h: 256, channels: [img.data], channelLambdas: [cfg.wavelength], pitch, detector: false, fieldDependent: false, grid: 3, fieldScale: 1 };
  const res = useWorker<any>('image-mini', 'imageSim', args, JSON.stringify(cfg) + target + pitch, true, 120);
  return (
    <div>
      <div className="row tight">
        <Segmented small value={target} onChange={setTarget} options={[{ value: 'siemens', label: 'Siemens' }, { value: 'usaf1951', label: 'USAF' }, { value: 'usaf', label: 'Bars' }, { value: 'beads', label: 'Beads' }]} />
        {res.busy && <span className="spinner" />}
      </div>
      <div className="row">
        {[{ t: 'object', d: img.data }, { t: 'diffraction-limited', d: res.data?.ideal[0] }, { t: 'aberrated', d: res.data?.aberr[0] }].map(({ t, d }) => (
          <div key={t} style={{ flex: '1 1 120px' }}>
            {d ? <Heatmap data={d} nx={256} ny={256} cmap="gray" vmin={0} vmax={1} origin="upper" colorbar={false} axes={false} title={t} maxWidth={200} smooth /> : <div className="placeholder">computing…</div>}
          </div>
        ))}
      </div>
      <p className="note">Pixel pitch {pitch} µm (image plane), field of view {fmt(pitch * 256)} µm. Incoherent, isoplanatic convolution. Full controls in Image formation.</p>
    </div>
  );
}

export function MetricsPanel({ b, cfg }: PanelProps) {
  const { s, u } = unitsOf(cfg);
  const m = b.metrics;
  return (
    <div className="stats grid2">
      <Stat emph label="Strehl ratio" value={fmt(m.strehl)} info="Peak of the aberrated PSF divided by the peak of the unaberrated PSF with the same pupil amplitude (peak located by a refined Fourier search). Numerical result." />
      <Stat label="Maréchal exp(−(2πσ)²)" value={fmt(m.marechalNoTilt)} info="Approximation valid for small aberrations (Strehl ≳ 0.3), with tilt removed." />
      <Stat label="RMS WFE" value={fmt(m.rmsUm * s)} unit={u} />
      <Stat label="RMS WFE, tilt removed" value={fmt(m.rmsNoTiltUm * s)} unit={u} />
      <Stat label="P–V WFE" value={fmt(m.pvUm * s)} unit={u} />
      <Stat label="λ" value={fmt(b.lambda * 1000)} unit="nm" />
      <Stat label="NA′" value={fmt(m.na)} />
      <Stat label="f/# · working f/#" value={`${fmt(m.fNumber)} · ${fmt(m.workingFNumber)}`} />
      <Stat label="Airy radius 0.61λ/NA′" value={fmt(m.airyRadius)} unit="µm" />
      <Stat label="Sparrow 0.47λ/NA′" value={fmt(m.sparrow)} unit="µm" />
      <Stat label="Abbe λ/(2NA′)" value={fmt(m.abbe)} unit="µm" />
      <Stat label="FWHM x · y" value={`${fmt(m.fwhmX)} · ${fmt(m.fwhmY)}`} unit="µm" />
      <Stat label="EE50 · EE80 radius" value={`${fmt(m.ee50)} · ${fmt(m.ee80)}`} unit="µm" />
      <Stat label="Cutoff 2NA′/λ" value={fmt(m.cutoff * 1000)} unit="c/mm" />
      <Stat label="Depth of focus n′λ/NA′²" value={fmt(m.dof)} unit="µm" />
      <Stat label="Geometric RMS spot" value={fmt(m.spotRms)} unit="µm" />
      <Stat label="PSF peak position" value={`${fmt(m.peakX)}, ${fmt(m.peakY)}`} unit="µm" info="Relative to the paraxial image point. Tilt and distortion move the image without blurring it." />
      <Stat label="Image height (paraxial)" value={fmt(m.imageHeightUm)} unit="µm" />
      <Stat label="Max pupil phase step" value={fmt(m.maxPhaseStepWaves)} unit="λ/sample" info="Sampling check: must stay below 0.5 waves between neighboring pupil samples." />
      <Stat label="Compute time" value={fmt(b.timeMs)} unit="ms" />
      {b.warnings.length > 0 && <div className="warnings">{b.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}</div>}
    </div>
  );
}

export const PANEL_META: Record<string, { title: string; info: string; comp: (p: PanelProps) => any; wide?: boolean }> = {
  ray: { title: 'Optical system (paraxial schematic)', info: 'Paraxial thin-lens side view with aperture stop, entrance/exit pupils, chief and marginal rays. Aberrated rays land at intercepts computed from the wavefront gradient, exaggerated for visibility. Not a real ray trace.', comp: RayPanel, wide: true },
  pupil: { title: 'Entrance / exit pupil', info: 'Pupil amplitude A(x,y) in normalized pupil coordinates. The dashed circle is the reference pupil ρ = 1.', comp: PupilPanel },
  wf2d: { title: 'Wavefront W(x, y)', info: 'Optical path difference from the reference sphere, over the exit pupil. Diverging color map, zero = white.', comp: WavefrontPanel },
  wf3d: { title: 'Wavefront surface (3D)', info: 'Same wavefront as a rotatable surface. Vertical scale exaggerated; color encodes W.', comp: Wavefront3DPanel },
  seidel: { title: 'Classical (Seidel) coefficients', info: 'Hopkins coefficients W_klm. Primary Seidel terms in blue, others in orange.', comp: SeidelPanel },
  zernike: { title: 'Zernike decomposition', info: 'Projection of the total wavefront onto Zernike polynomials over the circular reference pupil.', comp: ZernikePanel },
  psf: { title: 'Point spread function', info: 'Incoherent diffraction PSF |F{P}|², normalized to the diffraction-limited peak, beside the diffraction-limited PSF. Also: geometric spot and detector-sampled PSF.', comp: PsfPanel, wide: true },
  profiles: { title: 'PSF profiles & encircled energy', info: 'Lateral cuts through the PSF peak; encircled energy about the centroid.', comp: ProfilesPanel },
  focus: { title: 'Through-focus PSF', info: 'PSF slices and the axial x–z section, computed with the exact scalar (Debye) defocus phase.', comp: FocusPanel, wide: true },
  mtf: { title: 'MTF', info: 'Modulus of the OTF (normalized Fourier transform of the PSF). Tangential = frequency along the field direction.', comp: MtfPanel },
  image: { title: 'Image formation (preview)', info: 'Incoherent convolution of a test object with the PSF.', comp: ImagePanel, wide: true },
  metrics: { title: 'Performance metrics', info: 'Numerical results from the pupil and PSF models.', comp: MetricsPanel },
};

export { Info };
