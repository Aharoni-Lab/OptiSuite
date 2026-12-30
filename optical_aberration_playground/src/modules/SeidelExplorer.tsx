/**
 * Classical aberration explorer: Seidel (and optional 5th/7th order) terms, field map, ray fans,
 * distortion grid and PSFs across the field.
 */
import { T } from '../learn/kit';
import { useMemo, useState } from 'react';
import { evalClassical, classicalTerms } from '../engine/classical';
import { solveSystem } from '../engine/paraxial';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { Panel, Toggle, Tex, Explain, Kind, Stat, Slider } from '../ui/controls';
import { SeidelControls, useUpd, UnitsToggle, TERM_COLORS } from './Sidebar';
import { useBundle } from '../state/useBundle';
import { useWorker } from '../worker/client';
import { useRayFan } from './panels';
import { fmt } from '../viz/format';
import { COLORMAPS } from '../viz/colormaps';

const N = 64;

function termGrid(key: string, coeffs: Record<string, number>, hx: number, hy: number) {
  const out = new Float64Array(N * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = -1 + (2 * (j + 0.5)) / N, y = -1 + (2 * (i + 0.5)) / N;
    out[i * N + j] = x * x + y * y <= 1 ? evalClassical({ [key]: coeffs[key] ?? 0 }, x, y, hx, hy) : NaN;
  }
  return out;
}

export default function SeidelExplorer() {
  const [cfg, update] = useUpd();
  const [advanced, setAdvanced] = useState(false);
  const [range, setRange] = useState(1);
  const { data: b } = useBundle();
  const fan = useRayFan(cfg);
  const sol = solveSystem(cfg.system);
  const H = Math.hypot(cfg.field.hx, cfg.field.hy);
  const lam = cfg.wavelength;
  const us = cfg.display.units === 'waves' ? 1 / lam : 1, uu = cfg.display.units === 'waves' ? 'λ' : 'µm';
  const fans = useMemo(() => {
    const rho: number[] = [], t: number[] = [], s: number[] = [];
    for (let i = 0; i <= 80; i++) { const p = -1 + i / 40; rho.push(p); t.push(fan.tangential(p)); s.push(fan.sagittal(p)); }
    return { rho, t, s };
  }, [fan]);
  const keys = classicalTerms(advanced ? 8 : 4).filter((t) => t.l > 0 && (t.seidel || (cfg.classical[t.key] ?? 0) !== 0 || ['W020', 'W111'].includes(t.key)));
  const grids = useMemo(() => keys.map((t) => ({ key: t.key, name: t.short, g: termGrid(t.key, cfg.classical, cfg.field.hx, cfg.field.hy) })), [cfg.classical, cfg.field, advanced]); // eslint-disable-line
  let lim = 0;
  for (const g of grids) for (const v of g.g) if (!isNaN(v)) lim = Math.max(lim, Math.abs(v));
  const grid = useWorker<any>('fieldgrid', 'fieldPsfGrid', { cfg: { ...cfg, sampling: cfg.sampling }, G: 5, n: 40, halfAiry: 6 }, JSON.stringify(cfg), true, 120);

  // distortion grid: chief-ray displacement ε(ρ=0) vs paraxial image position, exaggerated
  const dist = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; color?: string; dash?: boolean }[] = [];
    const hImg = sol.imageHeight * 1000; // µm at H = 1
    const disp = (hx: number, hy: number) => {
      const m = { ...cfg.classical };
      const eps = (() => {
        const h = 1e-5;
        const W = (x: number, y: number) => evalClassical(m, x, y, hx, hy);
        return [-(W(h, 0) - W(-h, 0)) / (2 * h) / sol.naImage, -(W(0, h) - W(0, -h)) / (2 * h) / sol.naImage];
      })();
      return eps;
    };
    let maxd = 0;
    const pts: [number, number, number, number][] = [];
    const n = 9;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const hx = -1 + (2 * j) / (n - 1), hy = -1 + (2 * i) / (n - 1);
      const [ex, ey] = disp(hx * Math.SQRT1_2, hy * Math.SQRT1_2);
      pts.push([hx, hy, ex, ey]);
      maxd = Math.max(maxd, Math.hypot(ex, ey));
    }
    const ex = maxd > 0 ? (0.08 * hImg) / maxd : 1;
    const P = (k: number) => [pts[k][0] * hImg * Math.SQRT1_2 + pts[k][2] * ex, pts[k][1] * hImg * Math.SQRT1_2 + pts[k][3] * ex];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = i * n + j;
      if (j < n - 1) { const [a, bb] = P(k), [c, d] = P(k + 1); lines.push({ x1: a, y1: bb, x2: c, y2: d, color: '#2f6fdb' }); }
      if (i < n - 1) { const [a, bb] = P(k), [c, d] = P(k + n); lines.push({ x1: a, y1: bb, x2: c, y2: d, color: '#2f6fdb' }); }
      if (j < n - 1) lines.push({ x1: pts[k][0] * hImg * Math.SQRT1_2, y1: pts[k][1] * hImg * Math.SQRT1_2, x2: pts[k + 1][0] * hImg * Math.SQRT1_2, y2: pts[k + 1][1] * hImg * Math.SQRT1_2, color: '#999', dash: true });
      if (i < n - 1) lines.push({ x1: pts[k][0] * hImg * Math.SQRT1_2, y1: pts[k][1] * hImg * Math.SQRT1_2, x2: pts[k + n][0] * hImg * Math.SQRT1_2, y2: pts[k + n][1] * hImg * Math.SQRT1_2, color: '#999', dash: true });
    }
    const corner = pts[n * n - 1];
    const pct = (Math.hypot(corner[2], corner[3]) / (hImg)) * 100;
    return { lines, ex, hImg, pct };
  }, [cfg.classical, sol.imageHeight, sol.naImage]);

  return (
    <div className="module">
      <h2 className="module-title">Seidel aberrations and the field</h2>
      <p className="lead">The primary <T id="seidel">Seidel</T> polynomial <Tex>{'W = W_{040}\\rho^4 + W_{131}H\\rho^3\\cos\\phi + W_{222}H^2\\rho^2\\cos^2\\phi + W_{220}H^2\\rho^2 + W_{311}H^3\\rho\\cos\\phi'}</Tex> depends on two different coordinates: the <b><T id="field-coordinate">field</T></b> H (which object point) and the <b><T id="pupil-coordinates">pupil</T></b> ρ, θ (which ray of its beam). Drag the field point and watch the pupil <T id="wavefront">wavefront</T>, <T id="ray-fan">ray fans</T>, <T id="psf">PSF</T> and image position change.</p>
      <div className="cols cols-12">
        <Panel title="Coefficients (at full field, full pupil)" actions={<UnitsToggle />}>
          <SeidelControls advanced={advanced} range={range} />
          <Toggle label="advanced: 6th and 8th degree terms (5th- and 7th-order rays)" value={advanced} onChange={setAdvanced} />
          <Slider label="slider range" value={range} min={0.25} max={10} log unit={uu} onChange={setRange} />
        </Panel>
        <div className="cols" style={{ gap: 10 }}>
          <Panel title="Field map: PSFs across the field" info="Each PSF is computed (scalar diffraction, 64² pupil) at its own field point and drawn at that position in the normalized field. Click to move the field point. The PSF windows are centered on the paraxial image point, so distortion and tilt appear as offsets." busy={grid.busy}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <FieldMosaic data={grid.data} field={cfg.field} onPick={(f) => update((c) => { c.field = f; })} />
              <div style={{ flex: '1 1 260px' }}>
                <FieldPupilSketch H={H} />
                <div className="stats">
                  <Stat label="Field H · azimuth ψ" value={`${fmt(H)} · ${fmt((Math.atan2(cfg.field.hy, cfg.field.hx) * 180) / Math.PI)}°`} />
                  <Stat label="Paraxial image height" value={fmt(H * sol.imageHeight * 1000)} unit="µm" />
                  {b && <Stat label="PSF peak offset (distortion + tilt)" value={`${fmt(b.metrics.peakX)}, ${fmt(b.metrics.peakY)}`} unit="µm" />}
                  {b && <Stat emph label="Strehl at this field" value={fmt(b.metrics.strehl)} />}
                </div>
              </div>
            </div>
          </Panel>
        </div>
      </div>
      <div className="cols cols-3" style={{ marginTop: 10 }}>
        <Panel title="Ray fans at this field point" info="Transverse ray aberration ε = −∇ρW/NA′ along the tangential (field direction) and sagittal sections. Third-order terms give cubic/quadratic/linear/constant curves; their shapes identify the aberration." exportName="ray_fans">
          <LinePlot height={220} xLabel="normalized pupil coordinate" yLabel="ε (µm)" series={[{ x: fans.rho, y: fans.t, label: 'tangential' }, { x: fans.rho, y: fans.s, label: 'sagittal' }]} legend="tl" />
          <p className="note">Signatures: spherical = odd cubic in both; coma = U-shaped (even) tangential parabola 3× the sagittal; astigmatism/field curvature = straight lines with different slopes in T and S; distortion = constant offset. <Kind k="approx" /></p>
        </Panel>
        <Panel title="Pupil wavefront at this field point">
          {b ? <Heatmap data={b.opd} nx={b.pupilN} ny={b.pupilN} cmap="coolwarm" symmetric extent={[-1, 1, -1, 1]} xLabel="x_p" yLabel="y_p" cLabel={`W (${uu})`} valueScale={us} unit={uu} maxWidth={320} /> : <div className="placeholder">computing…</div>}
        </Panel>
        <Panel title="PSF at this field point">
          {b ? <Heatmap data={b.psf.data.map((v) => v / b.psf.peakIdeal)} nx={b.psf.n} ny={b.psf.n} cmap="inferno" vmin={0} log={cfg.display.psfLog} extent={[-b.psf.n * b.psf.dx / 2, b.psf.n * b.psf.dx / 2, -b.psf.n * b.psf.dx / 2, b.psf.n * b.psf.dx / 2]} xLabel="x (µm)" yLabel="y (µm)" cLabel="I/I_DL" maxWidth={320}
            overlay={{ circles: [{ x: 0, y: 0, r: b.metrics.airyRadius, color: '#7fd1ff', dash: true }] }} /> : <div className="placeholder">computing…</div>}
        </Panel>
      </div>
      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="Each term on its own, at this field point" info="Wavefront maps of each classical term individually (same color scale) and their sum.">
          <div className="thumb-grid">
            {grids.map((g) => (
              <div key={g.key}>
                <Heatmap data={g.g} nx={N} ny={N} cmap="coolwarm" vmin={-lim || -1} vmax={lim || 1} axes={false} colorbar={false} maxWidth={110} />
                <div className="cap"><span style={{ color: TERM_COLORS[g.key] }}>■</span> {g.key} {g.name}</div>
              </div>
            ))}
            {b && <div><Heatmap data={b.opd} nx={b.pupilN} ny={b.pupilN} cmap="coolwarm" vmin={-lim || -1} vmax={lim || 1} axes={false} colorbar={false} maxWidth={110} /><div className="cap">total (incl. Zernike, focus)</div></div>}
          </div>
        </Panel>
        <Panel title="Distortion: image of a square object grid" info="Gray dashed: paraxial grid. Blue: image positions including the chief-ray (ρ = 0) aberration ε = −∇W/NA′, magnified so that the largest shift is 8 % of the image height. Distortion moves points without blurring them." tag="exaggerated">
          <Heatmap data={new Float64Array(4).fill(NaN)} nx={2} ny={2} extent={[-dist.hImg * 0.85, dist.hImg * 0.85, -dist.hImg * 0.85, dist.hImg * 0.85]} colorbar={false} xLabel="image x (µm)" yLabel="image y (µm)" overlay={{ lines: dist.lines }} maxWidth={360} nanColor="var(--plot-bg)" />
          <div className="inline-stats"><span>distortion at the grid corner: {fmt(dist.pct)} % of image height</span><span>shift magnified ×{fmt(dist.ex)}</span></div>
        </Panel>
      </div>
      <Explain title="Field coordinates versus pupil coordinates">
        <p><b>Field</b> <Tex>{'\\vec H'}</Tex> labels the object point (normalized by the maximum field). It decides which beam you are looking at. <b>Pupil</b> <Tex>{'\\vec\\rho'}</Tex> labels a ray inside that beam (normalized by the exit-pupil radius). A wavefront map is always a function of <Tex>{'\\vec\\rho'}</Tex> at fixed <Tex>{'\\vec H'}</Tex>; the field map above shows how that function changes as <Tex>{'\\vec H'}</Tex> moves.</p>
        <p>Because the system is rotationally symmetric, W can only depend on H², ρ² and <Tex>{'\\vec H\\cdot\\vec\\rho = H\\rho\\cos\\varphi'}</Tex>. That is why every term has the form W<sub>klm</sub>H<sup>k</sup>ρ<sup>l</sup>cos<sup>m</sup>φ with k − m and l − m even. <Kind k="exact" /></p>
        <p>Coefficients here are entered directly (illustrative); they are not computed from a lens prescription. A future ray-tracing back end can supply them, or the full wavefront, through the same interface. <Kind k="illustrative" /></p>
      </Explain>
    </div>
  );
}

function FieldMosaic({ data, field, onPick }: { data: any; field: { hx: number; hy: number }; onPick: (f: { hx: number; hy: number }) => void }) {
  const S = 330;
  const cell = S / 5.6;
  return (
    <svg width={S} height={S} style={{ flex: 'none', background: 'var(--plot-bg)', borderRadius: 4, cursor: 'crosshair' }}
      onClick={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        let hx = ((e.clientX - r.left) / S - 0.5) / 0.42, hy = -((e.clientY - r.top) / S - 0.5) / 0.42;
        const h = Math.hypot(hx, hy);
        if (h > 1) { hx /= h; hy /= h; }
        onPick({ hx: Number(hx.toFixed(3)), hy: Number(hy.toFixed(3)) });
      }}>
      <circle cx={S / 2} cy={S / 2} r={S * 0.42} fill="none" stroke="var(--border)" />
      {data?.cells.map((c: any, i: number) => <PsfImage key={i} c={c} n={data.n} x={S / 2 + c.hx * S * 0.42 - cell / 2} y={S / 2 - c.hy * S * 0.42 - cell / 2} size={cell} />)}
      <circle cx={S / 2 + field.hx * S * 0.42} cy={S / 2 - field.hy * S * 0.42} r={6} fill="none" stroke="#e0663a" strokeWidth={2} />
      <text x={6} y={14} style={{ fontSize: 10, fill: 'var(--muted)' }}>normalized field (click to select)</text>
    </svg>
  );
}

function PsfImage({ c, n, x, y, size }: { c: any; n: number; x: number; y: number; size: number }) {
  const url = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = n; cv.height = n;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(n, n);
    let mx = 0;
    for (const v of c.psf) mx = Math.max(mx, v);
    const L = COLORMAPS.inferno;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = c.psf[(n - 1 - i) * n + j] / mx;
      const ci = Math.round(255 * Math.min(1, Math.sqrt(v))) * 3;
      const k = (i * n + j) * 4;
      img.data[k] = L[ci]; img.data[k + 1] = L[ci + 1]; img.data[k + 2] = L[ci + 2]; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL();
  }, [c, n]);
  return (
    <g>
      <image href={url} x={x} y={y} width={size} height={size} style={{ imageRendering: 'pixelated' }} />
      <text x={x + 2} y={y + size + 9} style={{ fontSize: 8, fill: 'var(--muted)' }}>S {fmt(c.strehl, 2)}</text>
    </g>
  );
}

function FieldPupilSketch({ H }: { H: number }) {
  return (
    <svg width="100%" height={110} viewBox="0 0 300 110">
      <style>{`.fps text{font:9.5px ui-sans-serif,system-ui;fill:var(--muted)} .fps .c{fill:none;stroke:var(--border)}`}</style>
      <g className="fps">
        <circle cx={45} cy={55} r={38} className="c" /><text x={15} y={106}>field (object)</text>
        <circle cx={45} cy={55 - 34 * H} r={3.5} fill="#2f6fdb" />
        <line x1={45} y1={55} x2={45} y2={55 - 34 * H} stroke="#2f6fdb" /><text x={50} y={50 - 34 * H}>H</text><path d={`M50 ${41 - 34 * H}h7m-2 -1.6l2 1.6l-2 1.6`} fill="none" stroke="var(--muted)" strokeWidth={0.8} />
        <ellipse cx={150} cy={55} rx={14} ry={42} className="c" /><text x={128} y={106}>pupil</text>
        <line x1={150} y1={55} x2={160} y2={30} stroke="#d9532c" /><text x={162} y={30}>ρ</text><path d="M162 22h6m-2 -1.6l2 1.6l-2 1.6" fill="none" stroke="var(--muted)" strokeWidth={0.8} />
        <line x1={45} y1={55 - 34 * H} x2={150} y2={20} stroke="#d9532c" strokeDasharray="2 2" />
        <line x1={45} y1={55 - 34 * H} x2={150} y2={90} stroke="#d9532c" strokeDasharray="2 2" />
        <line x1={150} y1={20} x2={262} y2={55 + 34 * H * 0.7} stroke="#d9532c" strokeDasharray="2 2" />
        <line x1={150} y1={90} x2={262} y2={55 + 34 * H * 0.7} stroke="#d9532c" strokeDasharray="2 2" />
        <line x1={262} y1={12} x2={262} y2={98} stroke="var(--muted)" /><text x={236} y={106}>image</text>
      </g>
    </svg>
  );
}
