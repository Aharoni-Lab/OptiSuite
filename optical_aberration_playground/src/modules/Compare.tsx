/**
 * Side-by-side comparison of configurations A and B.
 */
import { useStore } from '../state/store';
import { useBundle } from '../state/useBundle';
import type { Bundle } from '../engine/compute';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { Panel } from '../ui/controls';
import { fmt } from '../viz/format';
import { pupilLabel } from '../engine/pupil';
import { SERIES } from '../viz/colormaps';

export function CompareView({ compact = false }: { compact?: boolean }) {
  const A = useBundle('A'), B = useBundle('B');
  const a = A.data, b = B.data;
  if (!a || !b) return <div className="placeholder">{A.error ?? B.error ?? 'Computing both configurations…'}</div>;
  let wl = 0;
  for (const g of [a.opd, b.opd]) for (const v of g) if (!isNaN(v)) wl = Math.max(wl, Math.abs(v));
  const lam = A.cfg.wavelength;
  const psfMax = Math.max(1, ...[a, b].map((x) => { let m = 0; for (const v of x.psf.data) m = Math.max(m, v / x.psf.peakIdeal); return m; }));
  const col = (x: Bundle, name: string, cfgName: string) => {
    const h = (x.psf.n * x.psf.dx) / 2;
    return (
      <div key={name} style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div className="subhead">{name}: {cfgName}</div>
        <Heatmap data={x.opd} nx={x.pupilN} ny={x.pupilN} cmap="coolwarm" vmin={-wl} vmax={wl} extent={[-1, 1, -1, 1]} cLabel="W (λ)" valueScale={1 / lam} title="wavefront (common scale)" maxWidth={compact ? 240 : 300} />
        <Heatmap data={x.psf.data.map((v) => v / x.psf.peakIdeal)} nx={x.psf.n} ny={x.psf.n} cmap="inferno" vmin={0} vmax={Math.min(1, psfMax)} extent={[-h, h, -h, h]} xLabel="x (µm)" cLabel="I/I_DL" title={`PSF · Strehl ${fmt(x.metrics.strehl)}`} maxWidth={compact ? 240 : 300} />
      </div>
    );
  };
  const rows: [string, (x: Bundle) => number, string, 'hi' | 'lo' | ''][] = [
    ['Strehl ratio', (x) => x.metrics.strehl, '', 'hi'],
    ['RMS WFE (tilt removed)', (x) => x.metrics.rmsNoTiltWaves, 'λ', 'lo'],
    ['P–V WFE', (x) => x.metrics.pvWaves, 'λ', 'lo'],
    ['FWHM x', (x) => x.metrics.fwhmX, 'µm', 'lo'],
    ['FWHM y', (x) => x.metrics.fwhmY, 'µm', 'lo'],
    ['EE80 radius', (x) => x.metrics.ee80, 'µm', 'lo'],
    ['MTF T at marker', (x) => x.metrics.mtfT, '', 'hi'],
    ['MTF S at marker', (x) => x.metrics.mtfS, '', 'hi'],
    ['NA′', (x) => x.na, '', ''],
    ['λ', (x) => x.lambda * 1000, 'nm', ''],
    ['Airy radius', (x) => x.metrics.airyRadius, 'µm', ''],
    ['Geometric RMS spot', (x) => x.metrics.spotRms, 'µm', ''],
  ];
  return (
    <div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {col(a, 'A', `${pupilLabel(A.cfg.pupil)}, NA′ ${fmt(a.na)}`)}
        {col(b, 'B', `${pupilLabel(B.cfg.pupil)}, NA′ ${fmt(b.na)}`)}
        <div style={{ flex: '1 1 300px', minWidth: 0 }}>
          <LinePlot height={200} xLabel="cycles/mm" yLabel="MTF" yRange={[0, 1.02]} legend="tr"
            series={[{ x: a.mtf.f.map((v) => v * 1000), y: a.mtf.T, label: 'A (T)', color: SERIES[0] }, { x: a.mtf.f.map((v) => v * 1000), y: a.mtf.S, label: 'A (S)', color: SERIES[0], dash: '4 2' },
              { x: b.mtf.f.map((v) => v * 1000), y: b.mtf.T, label: 'B (T)', color: SERIES[1] }, { x: b.mtf.f.map((v) => v * 1000), y: b.mtf.S, label: 'B (S)', color: SERIES[1], dash: '4 2' }]} />
          <LinePlot height={170} xLabel="µm" yLabel="I/I_DL" legend="tr"
            series={[{ x: a.profiles.s, y: a.profiles.x.map((v) => v / a.psf.peakIdeal), label: 'A x-profile', color: SERIES[0] }, { x: b.profiles.s, y: b.profiles.x.map((v) => v / b.psf.peakIdeal), label: 'B x-profile', color: SERIES[1] }]} />
          <table className="data compare-table">
            <thead><tr><th>metric</th><th>A</th><th>B</th><th>B − A</th></tr></thead>
            <tbody>
              {rows.map(([l, f, u, better]) => {
                const va = f(a), vb = f(b), d = vb - va;
                const cls = !better || Math.abs(d) < 1e-9 ? '' : (better === 'hi') === d > 0 ? 'better' : 'worse';
                return <tr key={l}><td>{l}{u ? ` (${u})` : ''}</td><td>{fmt(va)}</td><td>{fmt(vb)}</td><td className={cls}>{d > 0 ? '+' : ''}{fmt(d)}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function Compare() {
  const copy = useStore((s) => s.copy);
  const configs = useStore((s) => s.configs);
  const replace = useStore((s) => s.replace);
  const setActive = useStore((s) => s.setActive);
  const setModule = useStore((s) => s.setModule);
  return (
    <div className="module">
      <h2 className="module-title">Compare configurations A and B</h2>
      <p className="lead">Both configurations are computed independently with identical numerics. Edit either one in any module (Config A / Config B switch in the top bar), then return here.</p>
      <div className="row tight" style={{ marginBottom: 8 }}>
        <button className="btn" onClick={() => copy('A', 'B')}>Copy A → B</button>
        <button className="btn" onClick={() => copy('B', 'A')}>Copy B → A</button>
        <button className="btn" onClick={() => { const a = structuredClone(configs.A), b = structuredClone(configs.B); replace({ ...b, name: 'A' }, 'A'); replace({ ...a, name: 'B' }, 'B'); }}>Swap</button>
        <button className="btn" onClick={() => { setActive('B'); setModule('workspace'); }}>Edit B in the workspace</button>
      </div>
      <div data-tour="compare"><Panel title="A versus B" exportName="compare" help="compare"><CompareView /></Panel></div>
    </div>
  );
}
