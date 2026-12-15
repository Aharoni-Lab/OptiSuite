import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useStore, shareUrl, type ModuleId } from './state/store';
import { Workspace } from './modules/Workspace';
import { exportEnvelope, mergeConfig, type OpticalConfig } from './engine/config';
import { download, toCSV, toNpy, gridToCSV } from './viz/exporters';
import { runInWorker } from './worker/client';
import type { Bundle } from './engine/compute';
import { classicalTerms } from './engine/classical';
import { osaToNM, nollIndex, fringeIndex, zernikeName, normFactor } from './engine/zernike';
import { registerHelp } from './ui/controls';
import { useLearn } from './learn/learnStore';
import { resolveHelpId } from './learn/panelHelp';
import { HelpDrawer, useOpenChapter } from './learn/HelpDrawer';
import { TourOverlay, Welcome, useTour } from './learn/Tour';
import { chapterForModule, chapterById } from './learn/chapters';

registerHelp({ resolve: resolveHelpId, open: (id) => useLearn.getState().openDrawer({ kind: 'panel', id }) });
const Learn = lazy(() => import('./learn/Learn'));

const ZernikeExplorer = lazy(() => import('./modules/ZernikeExplorer'));
const SeidelExplorer = lazy(() => import('./modules/SeidelExplorer'));
const SeidelVsZernike = lazy(() => import('./modules/SeidelVsZernike'));
const ApertureLab = lazy(() => import('./modules/ApertureLab'));
const ApertureScaling = lazy(() => import('./modules/ApertureScaling'));
const PupilGeometry = lazy(() => import('./modules/PupilGeometry'));
const Tradeoff = lazy(() => import('./modules/Tradeoff'));
const ImageSimulation = lazy(() => import('./modules/ImageSimulation'));
const Experiments = lazy(() => import('./modules/Experiments'));
const Compare = lazy(() => import('./modules/Compare'));

const MODULES: { id: ModuleId; label: string; title: string }[] = [
  { id: 'learn', label: 'Learn optics', title: 'Fundamentals: an interactive introduction to rays, wavefronts, Seidel and Zernike aberrations, PSF and MTF' },
  { id: 'workspace', label: 'Workspace', title: 'Synchronized dashboard of every representation' },
  { id: 'svz', label: 'Seidel ↔ Zernike', title: 'Why Seidel and Zernike describe aberrations differently' },
  { id: 'zernike', label: 'Zernike', title: 'Zernike pyramid, combinations, orthogonality and reconstruction' },
  { id: 'seidel', label: 'Seidel & field', title: 'Classical aberrations, field map and ray fans' },
  { id: 'aperture', label: 'Aperture · NA · f/#', title: 'Paraxial aperture laboratory' },
  { id: 'scaling', label: 'Aperture scaling', title: 'Pupil normalization and aberration scaling' },
  { id: 'pupils', label: 'Pupil shapes', title: 'Pupil geometry, diffraction and orthogonality' },
  { id: 'tradeoff', label: 'Diffraction vs aberration', title: 'Optimal aperture' },
  { id: 'imaging', label: 'Image formation', title: 'Simulated imaging of test targets and your images' },
  { id: 'experiments', label: 'Experiments', title: 'Guided experiments' },
  { id: 'compare', label: 'Compare A/B', title: 'Side-by-side comparison of two configurations' },
];

export default function App() {
  const module = useStore((s) => s.module);
  const setModule = useStore((s) => s.setModule);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const active = useStore((s) => s.active);
  const setActive = useStore((s) => s.setActive);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" title="OptiSuite · Optical Aberration Playground"><b>OptiSuite</b> <span>Aberration Playground</span></div>
        <nav className="tabs">
          {MODULES.map((m) => (
            <button key={m.id} className={`${module === m.id ? 'on' : ''} ${m.id === 'learn' ? 'learn-tab' : ''}`} title={m.title} onClick={() => setModule(m.id)}>{m.label}</button>
          ))}
        </nav>
        <div className="top-right">
          <LearnButtons module={module} />
          <div className="segmented small" title="Configuration being edited">
            {(['A', 'B'] as const).map((id) => <button key={id} className={active === id ? 'on' : ''} onClick={() => setActive(id)}>Config {id}</button>)}
          </div>
          <FileMenu />
          <button className="icon" title="Toggle light/dark theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀' : '☾'}</button>
        </div>
      </header>
      <RestoreBar />
      <div className="content">
        <Suspense fallback={<div className="placeholder big">Loading module…</div>}>
          {module === 'learn' && <Learn />}
          {module === 'workspace' && <Workspace />}
          {module === 'zernike' && <ZernikeExplorer />}
          {module === 'seidel' && <SeidelExplorer />}
          {module === 'svz' && <SeidelVsZernike />}
          {module === 'aperture' && <ApertureLab />}
          {module === 'scaling' && <ApertureScaling />}
          {module === 'pupils' && <PupilGeometry />}
          {module === 'tradeoff' && <Tradeoff />}
          {module === 'imaging' && <ImageSimulation />}
          {module === 'experiments' && <Experiments />}
          {module === 'compare' && <Compare />}
        </Suspense>
      </div>
      <HelpDrawer />
      <Welcome />
      <TourOverlay />
    </div>
  );
}

function LearnButtons({ module }: { module: ModuleId }) {
  const openChapter = useOpenChapter();
  const openDrawer = useLearn((s) => s.openDrawer);
  const startTour = useTour((s) => s.start);
  const ch = chapterById(chapterForModule(module));
  return (
    <>
      {module !== 'learn' && ch && <button className="icon learn-link" title={`Fundamentals, chapter ${ch.num}: ${ch.title}`} onClick={() => openChapter(ch.id)}>Learn the physics</button>}
      <button className="icon" title="Search the optical glossary" onClick={() => openDrawer({ kind: 'glossary' })}>Glossary</button>
      <button className="icon" title="Guided tour of the workspace" onClick={() => { startTour(); }}>Tour</button>
    </>
  );
}

function RestoreBar() {
  const restore = useLearn((s) => s.restore);
  const setRestore = useLearn((s) => s.setRestore);
  const replace = useStore((s) => s.replace);
  if (!restore) return null;
  return (
    <div className="restore-bar" role="status">
      Loaded the {restore.label} into configurations A and B.
      <button className="linkbtn" onClick={() => { replace(restore.configs.A, 'A'); replace(restore.configs.B, 'B'); setRestore(null); }}>Restore my previous configurations</button>
      <button className="icon" onClick={() => setRestore(null)} aria-label="Dismiss">✕</button>
    </div>
  );
}

function FileMenu() {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const configs = useStore((s) => s.configs);
  const active = useStore((s) => s.active);
  const replace = useStore((s) => s.replace);
  const reset = useStore((s) => s.reset);
  const cfg = configs[active];
  const [saved, setSaved] = useState<string[]>(() => Object.keys(JSON.parse(localStorage.getItem('oap-saved') ?? '{}')));
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2500); };

  const getBundle = () => runInWorker<Bundle>('export', 'bundle', { cfg, opts: { throughFocus: false } });
  const meta = (b?: Bundle) => [
    `OptiSuite Aberration Playground export, config ${cfg.name}`,
    `wavelength_um=${cfg.wavelength}`, `NA_image=${b?.na ?? ''}`, `pupil=${cfg.pupil.shape}`,
    `pupil_samples=${cfg.sampling.pupilN}`, `padding=${cfg.sampling.pad}`, `zernike_convention=OSA/ANSI ${cfg.zernikeConvention}`,
    'opd_units=um', 'theta counter-clockwise from +x; rows bottom-to-top = y increasing in .npy (CSV written top row first)',
  ];
  const actions: [string, () => void | Promise<void>][] = [
    ['Save configuration (JSON)', () => download(`aberration_config_${cfg.name}.json`, JSON.stringify(exportEnvelope(cfg, { both: configs }), null, 2), 'application/json')],
    ['Load configuration (JSON)…', () => fileRef.current?.click()],
    ['Copy share link (URL)', async () => { const u = shareUrl(); history.replaceState(null, '', u); try { await navigator.clipboard.writeText(u); flash('Link copied'); } catch { flash('Link placed in the address bar'); } }],
    ['Save to this browser…', () => {
      const name = prompt('Name for this experiment:', `experiment ${saved.length + 1}`);
      if (!name) return;
      const all = JSON.parse(localStorage.getItem('oap-saved') ?? '{}');
      all[name] = { A: configs.A, B: configs.B };
      localStorage.setItem('oap-saved', JSON.stringify(all));
      setSaved(Object.keys(all)); flash('Saved');
    }],
    ['Export Seidel + Zernike coefficients (CSV)', async () => {
      const b = await getBundle();
      const rows: (string | number)[][] = [];
      for (const t of classicalTerms(8)) if (cfg.classical[t.key]) rows.push(['classical', t.key, t.name, '', '', '', '', cfg.classical[t.key], cfg.classical[t.key] / cfg.wavelength, 'input coefficient at full field and pupil']);
      b.zfit.coeffs.forEach((c, j) => {
        const { n, m } = osaToNM(j);
        rows.push(['zernike_fit', j, zernikeName(n, m), n, m, nollIndex(n, m), fringeIndex(n, m) ?? '', c, c / cfg.wavelength, 'normalized (RMS) coefficient of total wavefront']);
        rows.push(['zernike_fit_unnorm', j, zernikeName(n, m), n, m, nollIndex(n, m), fringeIndex(n, m) ?? '', c * normFactor(n, m), (c * normFactor(n, m)) / cfg.wavelength, 'unnormalized (edge) coefficient']);
      });
      download(`coefficients_${cfg.name}.csv`, toCSV(['kind', 'key_or_osa_j', 'name', 'n', 'm', 'noll', 'fringe', 'value_um', 'value_waves', 'note'], rows, meta(b)), 'text/csv');
    }],
    ['Export wavefront (.npy, µm)', async () => { const b = await getBundle(); download(`wavefront_${cfg.name}.npy`, toNpy(b.opd, [b.pupilN, b.pupilN])); }],
    ['Export wavefront (CSV, µm)', async () => { const b = await getBundle(); download(`wavefront_${cfg.name}.csv`, gridToCSV(b.opd, b.pupilN, b.pupilN, meta(b)), 'text/csv'); }],
    ['Export PSF (.npy, µm⁻²)', async () => { const b = await getBundle(); download(`psf_${cfg.name}_dx${b.psf.dx.toPrecision(4)}um.npy`, toNpy(b.psf.data, [b.psf.n, b.psf.n])); }],
    ['Export PSF (CSV)', async () => { const b = await getBundle(); download(`psf_${cfg.name}.csv`, gridToCSV(b.psf.data, b.psf.n, b.psf.n, [...meta(b), `dx_um=${b.psf.dx}`, 'PSF normalized to unit energy (sum*dx^2 = 1)']), 'text/csv'); }],
    ['Export MTF curves (CSV)', async () => { const b = await getBundle(); download(`mtf_${cfg.name}.csv`, toCSV(['f_cycles_per_mm', 'mtf_T', 'mtf_S', 'mtf_DL_analytic'], Array.from(b.mtf.f, (f, i) => [f * 1000, b.mtf.T[i], b.mtf.S[i], b.mtf.dlAnalytic[i]]), meta(b)), 'text/csv'); }],
    [`Reset config ${active} to defaults`, () => { if (confirm(`Reset configuration ${active} to defaults?`)) reset(); }],
  ];
  return (
    <div className="menu-wrap">
      <button className="icon" onClick={() => setOpen(!open)}>File ▾</button>
      {msg && <span className="flash">{msg}</span>}
      {open && (
        <div className="menu" onMouseLeave={() => setOpen(false)}>
          {actions.map(([l, f]) => <button key={l} onClick={() => { setOpen(false); f(); }}>{l}</button>)}
          {saved.length > 0 && <div className="menu-sep">Saved in this browser</div>}
          {saved.map((n) => (
            <div key={n} className="menu-row">
              <button onClick={() => { const all = JSON.parse(localStorage.getItem('oap-saved') ?? '{}'); const e = all[n]; replace(mergeConfig(e.A), 'A'); replace(mergeConfig(e.B), 'B'); setOpen(false); }}>{n}</button>
              <button className="icon" title="Delete" onClick={() => { const all = JSON.parse(localStorage.getItem('oap-saved') ?? '{}'); delete all[n]; localStorage.setItem('oap-saved', JSON.stringify(all)); setSaved(Object.keys(all)); }}>✕</button>
            </div>
          ))}
        </div>
      )}
      <input ref={fileRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const j = JSON.parse(await f.text());
          if (j.both) { replace(mergeConfig(j.both.A), 'A'); replace(mergeConfig(j.both.B), 'B'); }
          else replace(mergeConfig(j) as OpticalConfig);
          flash('Configuration loaded');
        } catch (err) { flash('Could not read that file'); }
        e.target.value = '';
      }} />
    </div>
  );
}
