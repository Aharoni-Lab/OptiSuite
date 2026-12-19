/**
 * Zernike pyramid, polynomial details, combinations, orthogonality and progressive reconstruction.
 */
import { T } from '../learn/kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../state/store';
import type { OpticalConfig } from '../engine/config';
import {
  osaIndex, osaToNM, nollIndex, fringeIndex, zernike, zernikeName, normFactor, radialLatex, angularLatex, normLatex,
  radialZeroCount, modesUpTo, radialTable,
} from '../engine/zernike';
import { projectZernike, diskStats, defaultDiskRule } from '../engine/quadrature';
import { COLORMAPS } from '../viz/colormaps';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { Surface3D } from '../viz/Surface3D';
import { Panel, Slider, Tex, Explain, Kind, Select } from '../ui/controls';
import { useBundleFor, useBundle } from '../state/useBundle';
import { fmt } from '../viz/format';
import { ConventionToggle, UnitsToggle } from './Sidebar';
import { evalClassical } from '../engine/classical';

const GRID = 72;

function zGrid(f: (r: number, t: number) => number, n = GRID) {
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -1 + (2 * (j + 0.5)) / n, y = -1 + (2 * (i + 0.5)) / n;
    const r = Math.hypot(x, y);
    out[i * n + j] = r <= 1 ? f(r, Math.atan2(y, x)) : NaN;
  }
  return out;
}

/** Tiny canvas thumbnail of one Zernike polynomial (diverging map). */
function ZThumb({ n, m, size = 34 }: { n: number; m: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const S = 40;
    c.width = S; c.height = S;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(S, S);
    const L = COLORMAPS.coolwarm;
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      const x = -1 + (2 * (j + 0.5)) / S, y = 1 - (2 * (i + 0.5)) / S;
      const r = Math.hypot(x, y);
      const k = (i * S + j) * 4;
      if (r > 1) { img.data[k + 3] = 0; continue; }
      const v = zernike(n, m, r, Math.atan2(y, x), 'unnormalized');
      const ci = Math.round(255 * (0.5 + 0.5 * v)) * 3;
      img.data[k] = L[ci]; img.data[k + 1] = L[ci + 1]; img.data[k + 2] = L[ci + 2]; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [n, m]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}

const PHYSICAL: Record<number, string> = {
  0: 'Rotationally symmetric. n = 0 is piston (no effect on the image), n = 2 defocus (refocusing removes it), n ≥ 4 spherical aberrations: rays from different zones focus at different distances, giving a bright core with a halo and an asymmetric through-focus behavior.',
  1: 'One-fold (m = 1). n = 1 is tilt: the image moves without blurring. n ≥ 3 is coma: the PSF gets a comet-shaped flare toward one side because rays from different pupil zones land at shifted positions.',
  2: 'Two-fold. Astigmatism: different curvature along two perpendicular axes, so line foci form at two focus positions and the best-focus PSF is a cross.',
  3: 'Three-fold (trefoil): triangular PSF; common from three-point mounting stress.',
  4: 'Four-fold (tetrafoil/quadrafoil): square-symmetric PSF distortion.',
};

export default function ZernikeExplorer() {
  const cfg = useStore((s) => s.configs[s.active]);
  const update = useStore((s) => s.update);
  const [nMax, setNMax] = useState(10);
  const [sel, setSel] = useState({ n: 4, m: 0 });
  const [amp, setAmp] = useState(0.15);   // waves RMS (normalized) for the single-mode demo
  const [angle, setAngle] = useState(0);  // orientation (deg)
  const conv = cfg.zernikeConvention;
  const lam = cfg.wavelength;
  const j = osaIndex(sel.n, sel.m);
  const am = Math.abs(sel.m);

  // single-polynomial demo configuration: rotate by α: c[cos(|m|α) Z^{+|m|} + sin(|m|α) Z^{-|m|}]
  const demoCfg = useMemo(() => {
    const c: OpticalConfig = structuredClone(cfg);
    for (const k of Object.keys(c.classical)) c.classical[k] = 0;
    c.zernike = {}; c.zernikeConvention = 'normalized';
    c.focusShift = 0; c.field = { hx: 0, hy: 0 }; c.pupil = { ...c.pupil, shape: 'circular', illumination: 'uniform' };
    c.polychromatic = false; c.detector.enabled = false;
    c.sampling = { ...c.sampling, pupilN: 128, pad: 2, psfN: 96, psfFovAiry: 5 };
    const a = amp * lam;
    if (am === 0) c.zernike[j] = a;
    else {
      const ang = (angle * Math.PI) / 180;
      const sgn = sel.m > 0 ? 1 : -1;
      // base orientation: the selected (cos or sin) polynomial, rotated by α
      const cp = sgn > 0 ? Math.cos(am * ang) : -Math.sin(am * ang);
      const sp = sgn > 0 ? Math.sin(am * ang) : Math.cos(am * ang);
      c.zernike[osaIndex(sel.n, am)] = a * cp;
      c.zernike[osaIndex(sel.n, -am)] = a * sp;
    }
    return c;
  }, [cfg, amp, angle, sel, j, am, lam]);
  const demo = useBundleFor(demoCfg, 'zdemo', { throughFocus: false });
  const surf = useMemo(() => zGrid((r, t) => {
    const ang = (angle * Math.PI) / 180;
    return zernike(sel.n, sel.m, r, t - ang, 'normalized');
  }), [sel, angle]);

  const coeffs = cfg.zernike;
  const usedJ = new Set(Object.entries(coeffs).filter(([, v]) => v !== 0).map(([k]) => Number(k)));
  const unitU = cfg.display.units === 'waves' ? 'λ' : 'µm';
  const convTag = conv === 'normalized' ? '[norm]' : '[unnorm]';

  const rows = [];
  for (let n = 0; n <= nMax; n++) {
    const cells = [];
    for (let m = -nMax; m <= nMax; m++) {
      if (Math.abs(m) > n || (n - Math.abs(m)) % 2) continue;
      const jj = osaIndex(n, m);
      cells.push(
        <button key={m} className={`pyr-cell ${sel.n === n && sel.m === m ? 'sel' : ''} ${usedJ.has(jj) ? 'used' : ''}`} onClick={() => setSel({ n, m })} title={`Z${n}^${m} — ${zernikeName(n, m)} (OSA j=${jj}, Noll ${nollIndex(n, m)})`}>
          <ZThumb n={n} m={m} size={nMax > 10 ? 26 : 34} />
          <span>{n},{m}</span>
        </button>,
      );
    }
    rows.push(<div key={n} className="pyr-row"><span className="pyr-n">n={n}</span>{cells}</div>);
  }

  const R = radialCoeffText(sel.n, sel.m);
  const st = diskStats((r, t) => zernike(sel.n, sel.m, r, t, 'unnormalized'));
  const zeros = radialZeroCount(sel.n, sel.m);

  return (
    <div className="module">
      <h2 className="module-title">Zernike polynomials</h2>
      <p className="lead">The <T id="zernike">Zernike</T> pyramid is organized by radial <T id="aberration-order">order</T> n (rows) and azimuthal frequency m (columns; m &lt; 0 = sine terms). Every map is <T id="orthogonality">orthogonal</T> to every other one. Each map is computed from the polynomial on the unit circle. Click a polynomial for its mathematics, PSF and MTF; add it to the active configuration to combine terms.</p>
      <div className="cols cols-2">
        <Panel title="Zernike pyramid" info="OSA/ANSI convention, θ counter-clockwise from +x. Orange underline: term present in the active configuration." actions={<><span className="small muted">n max</span><input type="range" min={4} max={14} step={1} value={nMax} onChange={(e) => setNMax(Number(e.target.value))} style={{ width: 80 }} /><span className="small">{nMax}</span></>}>
          <div style={{ overflowX: 'auto' }}><div className="pyramid">{rows}</div></div>
          <div className="row tight" style={{ justifyContent: 'center' }}><span className="small muted">← m &lt; 0 (sin) · m = 0 · m &gt; 0 (cos) →</span></div>
        </Panel>
        <Panel help="zmodes" title={<span>Z<sub>{sel.n}</sub><sup>{sel.m}</sup> — {zernikeName(sel.n, sel.m)}</span>} info="Equation, indices and properties of the selected polynomial.">
          <div className="eq-box">
            <Tex block>{`Z_{${sel.n}}^{${sel.m}}(\\rho,\\theta) = \\underbrace{${conv === 'normalized' ? normLatex(sel.n, sel.m) : '1'}}_{N_{${sel.n}}^{${sel.m}}\\,${convTag.replace(/[[\]]/g, '')}}\\;\\underbrace{\\left(${radialLatex(sel.n, sel.m)}\\right)}_{R_{${sel.n}}^{${am}}(\\rho)}\\;\\underbrace{${angularLatex(sel.m)}}_{\\text{angular}}`}</Tex>
            <Tex block>{`R_n^{m}(\\rho) = \\sum_{s=0}^{(n-m)/2} \\frac{(-1)^s (n-s)!}{s!\\,(\\tfrac{n+m}{2}-s)!\\,(\\tfrac{n-m}{2}-s)!}\\,\\rho^{n-2s}`}</Tex>
          </div>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <table className="props" style={{ flex: '1 1 220px' }}>
              <tbody>
                <tr><td>radial order n</td><td>{sel.n} (highest power of ρ)</td></tr>
                <tr><td>azimuthal frequency m</td><td>{sel.m} ({sel.m === 0 ? 'rotationally symmetric' : `${am}-fold, ${sel.m > 0 ? 'cos' : 'sin'} term`})</td></tr>
                <tr><td>radial zeros in 0&lt;ρ&lt;1</td><td>{zeros}</td></tr>
                <tr><td>angular symmetry</td><td>{am === 0 ? 'invariant under any rotation' : `invariant under rotation by 360°/${am} = ${fmt(360 / am)}°; nodal lines at θ = ${sel.m > 0 ? `90°/${am} + k·180°/${am}` : `k·180°/${am}`}`}</td></tr>
                <tr><td>OSA/ANSI j</td><td>{j}</td></tr>
                <tr><td>Noll j</td><td>{nollIndex(sel.n, sel.m)}</td></tr>
                <tr><td>Fringe j</td><td>{fringeIndex(sel.n, sel.m) ?? '— (outside the 37-term set)'}</td></tr>
                <tr><td>normalization N</td><td><Tex>{`\\sqrt{(2-\\delta_{m0})(n+1)} = ${normLatex(sel.n, sel.m)} = ${fmt(normFactor(sel.n, sel.m), 4)}`}</Tex></td></tr>
                <tr><td>RMS of unnormalized term</td><td>{fmt(st.rms, 4)} = 1/N</td></tr>
                <tr><td>radial polynomial</td><td className="small">{R}</td></tr>
              </tbody>
            </table>
            <div style={{ flex: '1 1 220px' }}>
              <Surface3D data={surf} n={GRID} height={200} zScale={0.35} />
            </div>
          </div>
          <p className="note">{PHYSICAL[Math.min(am, 4)] ?? ''} {am > 4 ? `${am}-fold symmetric pattern; high azimuthal orders scatter light to the edge of the PSF.` : ''} Higher n at the same m adds radial oscillations ({zeros} zero{zeros === 1 ? '' : 's'}), which scatter light to larger angles.</p>
        </Panel>
      </div>

      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="Single-polynomial demo: PSF and MTF" info="Only this polynomial, with the amplitude (normalized, i.e. RMS) and orientation below, on a uniform circular pupil at the current NA and λ.">
          <div className="row">
            <div style={{ flex: '1 1 200px' }}><Slider label="Amplitude (RMS)" value={amp} min={0} max={1} step={0.005} unit="λ" onChange={setAmp} /></div>
            {am > 0 && <div style={{ flex: '1 1 200px' }}><Slider label="Orientation α" value={angle} min={0} max={360 / am} step={1} unit="°" onChange={setAngle} info={`Rotating Z_n^m by α mixes the cos and sin partners: cos(|m|α)Z_n^{|m|} + sin(|m|α)Z_n^{−|m|}. Period ${fmt(360 / am)}°.`} /></div>}
            <button className="btn" onClick={() => update((c) => {
              const toConv = (v: number, n: number, m: number) => (c.zernikeConvention === 'normalized' ? v : v * normFactor(n, m));
              for (const [jj, v] of Object.entries(demoCfg.zernike)) { const { n, m } = osaToNM(Number(jj)); c.zernike[Number(jj)] = (c.zernike[Number(jj)] ?? 0) + toConv(v, n, m); }
            })}>Add to configuration {cfg.name}</button>
          </div>
          {demo.data ? (
            <div className="row">
              <div style={{ flex: '1 1 200px' }}>
                <Heatmap data={demo.data.psf.data.map((v) => v / demo.data!.psf.peakIdeal)} nx={demo.data.psf.n} ny={demo.data.psf.n} cmap="inferno" vmin={0} log={cfg.display.psfLog}
                  extent={ext(demo.data.psf.n * demo.data.psf.dx / 2)} xLabel="x (µm)" yLabel="y (µm)" cLabel="I/I_DL" title={`PSF · Strehl ${fmt(demo.data.metrics.strehl)}`} maxWidth={290} />
              </div>
              <div style={{ flex: '1 1 220px' }}>
                <LinePlot height={200} xLabel="cycles/mm" yLabel="MTF" yRange={[0, 1.02]} series={[{ x: demo.data.mtf.f.map((v) => v * 1000), y: demo.data.mtf.dlAnalytic, label: 'diffraction limit', color: 'var(--muted)', dash: '4 3' }, { x: demo.data.mtf.f.map((v) => v * 1000), y: demo.data.mtf.T, label: 'MTF (x)' }, { x: demo.data.mtf.f.map((v) => v * 1000), y: demo.data.mtf.S, label: 'MTF (y)' }]} />
                <div className="inline-stats"><span>RMS {fmt(demo.data.metrics.rmsWaves)} λ</span><span>Maréchal {fmt(demo.data.metrics.marechal)}</span></div>
              </div>
            </div>
          ) : <div className="placeholder">{demo.error ?? 'computing…'}</div>}
        </Panel>
        <Combination />
      </div>

      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Orthogonality />
        <Reconstruction cfg={cfg} />
      </div>
      <div className="row tight" style={{ marginTop: 6 }}><ConventionToggle /><UnitsToggle /><span className="small muted">Displayed coefficients carry {convTag}; amounts in {unitU}.</span></div>
    </div>
  );
}

function ext(h: number): [number, number, number, number] { return [-h, h, -h, h]; }

function radialCoeffText(n: number, m: number) {
  return `R = ${radialLatex(n, m).replace(/\\rho/g, 'ρ').replace(/\^\{(\d+)\}/g, (_, d) => d.split('').map((c: string) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join(''))}`;
}

function Combination() {
  const cfg = useStore((s) => s.configs[s.active]);
  const update = useStore((s) => s.update);
  const { data: b } = useBundle();
  const lam = cfg.wavelength;
  const waves = cfg.display.units === 'waves';
  const s = waves ? 1 / lam : 1;
  const entries = Object.entries(cfg.zernike).map(([k, v]) => [Number(k), v] as [number, number]).sort((a, b) => a[0] - b[0]);
  const convTag = cfg.zernikeConvention === 'normalized' ? '[norm]' : '[unnorm]';
  return (
    <Panel title={`Combination in configuration ${cfg.name} ${convTag}`} info="Zernike terms added to the active configuration. They add to any Seidel terms set elsewhere; every module uses the total wavefront.">
      {entries.length === 0 && <p className="note">No Zernike terms yet. Select a polynomial and press "Add to configuration".</p>}
      {entries.map(([jj, v]) => {
        const { n, m } = osaToNM(jj);
        return (
          <div key={jj} className="row tight">
            <div style={{ flex: 1 }}>
              <Slider label={<span>Z<sub>{n}</sub><sup>{m}</sup> <span className="small muted">j={jj} {zernikeName(n, m)}</span></span>} value={v * s} min={-1} max={1} step={0.005} unit={waves ? 'λ' : 'µm'}
                onChange={(nv) => update((c) => { c.zernike[jj] = nv / s; })} />
            </div>
            <button className="icon" title="Remove" onClick={() => update((c) => { delete c.zernike[jj]; })}>✕</button>
          </div>
        );
      })}
      {entries.length > 0 && <button className="btn" onClick={() => update((c) => { c.zernike = {}; })}>Clear all Zernike terms</button>}
      {b && (
        <div className="row" style={{ marginTop: 6 }}>
          <div style={{ flex: '1 1 180px' }}><Heatmap data={b.opd} nx={b.pupilN} ny={b.pupilN} cmap="coolwarm" symmetric extent={[-1, 1, -1, 1]} cLabel={waves ? 'W (λ)' : 'W (µm)'} valueScale={s} axes={false} title="total wavefront" maxWidth={230} /></div>
          <div style={{ flex: '1 1 180px' }}><Heatmap data={b.psf.data.map((v) => v / b.psf.peakIdeal)} nx={b.psf.n} ny={b.psf.n} cmap="inferno" vmin={0} axes={false} title={`PSF · Strehl ${fmt(b.metrics.strehl)}`} maxWidth={230} /></div>
        </div>
      )}
    </Panel>
  );
}

function Orthogonality() {
  const [a, setA] = useState(12);
  const [bj, setB] = useState(4);
  const modes = modesUpTo(6);
  const rule = defaultDiskRule();
  const na = osaToNM(a), nb = osaToNM(bj);
  const prod = useMemo(() => zGrid((r, t) => zernike(na.n, na.m, r, t) * zernike(nb.n, nb.m, r, t)), [a, bj]); // eslint-disable-line
  let inner = 0;
  for (let k = 0; k < rule.w.length; k++) inner += rule.w[k] * zernike(na.n, na.m, rule.rho[k], rule.theta[k]) * zernike(nb.n, nb.m, rule.rho[k], rule.theta[k]);
  // Gram matrix on the circle (identity) for a visual
  const K = modes.length;
  const G = useMemo(() => {
    const out = new Float64Array(K * K);
    const vals = modes.map(({ n, m }) => Array.from(rule.rho, (r, k) => zernike(n, m, r, rule.theta[k])));
    for (let p = 0; p < K; p++) for (let q = 0; q < K; q++) { let s = 0; for (let k = 0; k < rule.w.length; k++) s += rule.w[k] * vals[p][k] * vals[q][k]; out[(K - 1 - p) * K + q] = s; }
    return out;
  }, []); // eslint-disable-line
  const opts = modes.map(({ n, m }) => ({ value: osaIndex(n, m), label: `j=${osaIndex(n, m)}  Z${n}^${m}  ${zernikeName(n, m)}` }));
  return (
    <Panel title="Orthogonality over the circular pupil" info="⟨Z_i, Z_j⟩ = (1/π)∬ Z_i Z_j ρdρdθ = δ_ij for normalized Zernikes on a uniformly weighted unit circle." tag="exact">
      <div className="row">
        <Select label="Z_i" value={a} options={opts} onChange={setA} />
        <Select label="Z_j" value={bj} options={opts} onChange={setB} />
      </div>
      <div className="row">
        <div style={{ flex: '1 1 200px' }}><Heatmap data={prod} nx={GRID} ny={GRID} cmap="coolwarm" symmetric axes={false} title="product Z_i·Z_j" maxWidth={250} /></div>
        <div style={{ flex: '1 1 200px' }}><Heatmap data={G} nx={K} ny={K} cmap="coolwarm" vmin={-1} vmax={1} axes={false} title="Gram matrix ⟨Z_p, Z_q⟩, n ≤ 6" maxWidth={250} /></div>
      </div>
      <div className="eq-box"><Tex block>{`\\langle Z_{${na.n}}^{${na.m}}, Z_{${nb.n}}^{${nb.m}}\\rangle = ${Math.abs(inner) < 1e-12 ? '0' : fmt(inner, 6)}\\quad(${a === bj ? '\\text{same polynomial: } 1' : '\\text{different: } 0'})`}</Tex></div>
      <p className="note">The product of two different polynomials has positive and negative regions that cancel exactly over the circle, so each coefficient can be found independently, and adding or removing a term never changes the others. On other pupils this breaks: see the Pupil shapes module. <Kind k="exact" /></p>
    </Panel>
  );
}

type Target = 'config' | 'turbulence' | 'bump' | 'offaxis';

function Reconstruction({ cfg }: { cfg: OpticalConfig }) {
  const [target, setTarget] = useState<Target>('turbulence');
  const [J, setJ] = useState(10);
  const nMax = 12;
  const f = useMemo(() => targetFn(target, cfg), [target, cfg]);
  const coeffs = useMemo(() => projectZernike(f, nMax, 'normalized'), [f]);
  const Kmax = coeffs.length;
  const tgt = useMemo(() => zGrid(f), [f]);
  const rec = useMemo(() => zGrid((r, t) => {
    const tab = radialTable(r, nMax);
    let s = 0;
    for (let k = 0; k < Math.min(J, Kmax); k++) { const { n, m } = osaToNM(k); s += coeffs[k] * normFactor(n, m) * tab[n][Math.abs(m)] * (m >= 0 ? Math.cos(m * t) : Math.sin(-m * t)); }
    return s;
  }), [coeffs, J, Kmax]);
  const res = useMemo(() => tgt.map((v, i) => v - rec[i]), [tgt, rec]);
  const curve = useMemo(() => {
    const total = diskStats(f).rms ** 2 + diskStats(f).mean ** 2;
    const xs: number[] = [], ys: number[] = [];
    let cum = 0;
    for (let k = 0; k < Kmax; k++) { cum += coeffs[k] ** 2; xs.push(k + 1); ys.push(Math.sqrt(Math.max(0, total - cum))); }
    return { xs, ys };
  }, [coeffs, f, Kmax]);
  let mx = 0;
  for (const v of tgt) if (!isNaN(v)) mx = Math.max(mx, Math.abs(v));
  return (
    <Panel title="Progressive reconstruction" info="Coefficients are computed once by projection (orthogonality); the reconstruction is the partial sum of the first J terms in OSA order. Residual RMS = sqrt(Σ_{k≥J} c_k²).">
      <div className="row">
        <Select label="Wavefront" value={target} onChange={setTarget} options={[{ value: 'turbulence', label: 'random turbulence-like (non-polynomial)' }, { value: 'bump', label: 'localized bump (Gaussian)' }, { value: 'offaxis', label: 'off-axis patch of ρ⁴' }, { value: 'config', label: `active configuration ${cfg.name} (Seidel)` }]} />
        <div style={{ flex: 1, minWidth: 200 }}><Slider label={`Terms J (OSA j < J; n ≤ ${osaToNM(Math.max(0, J - 1)).n})`} value={J} min={1} max={Kmax} step={1} onChange={(v) => setJ(Math.round(v))} /></div>
      </div>
      <div className="row">
        {[{ d: tgt, t: 'target' }, { d: rec, t: `reconstruction (${J} terms)` }, { d: res, t: 'residual' }].map(({ d, t }) => (
          <div key={t} style={{ flex: '1 1 140px' }}><Heatmap data={d} nx={GRID} ny={GRID} cmap="coolwarm" vmin={-mx} vmax={mx} axes={false} colorbar={false} title={t} maxWidth={190} /></div>
        ))}
      </div>
      <LinePlot height={150} logY xLabel="number of terms J" yLabel="residual RMS" series={[{ x: curve.xs, y: curve.ys, label: 'residual RMS' }]} vlines={[{ x: J, color: '#d9532c' }]} legend="none" />
      <Explain title="Why the coefficients do not change as J grows">
        <p>Because the Zernikes are orthonormal, the best least-squares fit with J terms uses exactly the first J projected coefficients <Tex>{'c_j = \\langle W, Z_j\\rangle'}</Tex>. Adding term J+1 never changes earlier coefficients, and the residual energy drops by <Tex>{'c_{J}^2'}</Tex>. A polynomial wavefront (e.g. Seidel terms) is reproduced exactly once all its orders are included; non-polynomial wavefronts converge gradually.</p>
      </Explain>
    </Panel>
  );
}

function targetFn(t: Target, cfg: OpticalConfig): (r: number, th: number) => number {
  if (t === 'config') return (r, th) => evalClassical(cfg.classical, r * Math.cos(th), r * Math.sin(th), cfg.field.hx, cfg.field.hy) / cfg.wavelength;
  if (t === 'bump') return (r, th) => { const x = r * Math.cos(th) - 0.35, y = r * Math.sin(th) - 0.2; return Math.exp(-(x * x + y * y) / 0.06); };
  if (t === 'offaxis') return (r, th) => { const x = 0.5 + 0.5 * r * Math.cos(th), y = 0.5 * r * Math.sin(th); return 4 * (x * x + y * y) ** 2; };
  // turbulence-like: sum of random Fourier modes with a -11/6 amplitude spectrum
  const modes: [number, number, number, number][] = [];
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 60; k++) {
    const kr = 0.5 + 6 * rnd() ** 1.5, a = 2 * Math.PI * rnd();
    modes.push([kr * Math.cos(a), kr * Math.sin(a), Math.pow(kr, -11 / 6), 2 * Math.PI * rnd()]);
  }
  return (r, th) => { const x = r * Math.cos(th), y = r * Math.sin(th); let s = 0; for (const [kx, ky, am, ph] of modes) s += am * Math.cos(Math.PI * (kx * x + ky * y) + ph); return 0.5 * s; };
}
