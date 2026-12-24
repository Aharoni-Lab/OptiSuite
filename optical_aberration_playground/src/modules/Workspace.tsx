import { useRef } from 'react';
import { useStore, PANEL_IDS, type PanelId } from '../state/store';
import { useBundle } from '../state/useBundle';
import { Panel } from '../ui/controls';
import { PANEL_META } from './panels';
import { Sidebar } from './Sidebar';
import { Companion } from '../learn/LearningCompanion';
import { useLearn } from '../learn/learnStore';
import { ESSENTIAL_PANELS, WorkspaceGuide, useGuideOpen, useWorkspaceView } from './WorkspaceGuide';

export function Workspace() {
  const order = useStore((s) => s.panelOrder);
  const hidden = useStore((s) => s.hidden);
  const expanded = useStore((s) => s.expanded);
  const setExpanded = useStore((s) => s.setExpanded);
  const movePanel = useStore((s) => s.movePanel);
  const toggleHidden = useStore((s) => s.toggleHidden);
  const { cfg, data: b, busy, error } = useBundle();
  const dragFrom = useRef<PanelId | null>(null);
  const compOpen = useLearn((s) => s.companionOpen);
  const { view, setView } = useWorkspaceView();
  const guide = useGuideOpen();
  const shown = view === 'essentials' ? ESSENTIAL_PANELS.filter((p) => order.includes(p)).sort((a, z) => order.indexOf(a) - order.indexOf(z)) : order.filter((p) => !hidden.includes(p));
  return (
    <div className={`with-sidebar with-companion ${compOpen ? '' : 'comp-collapsed'}`}>
      <Sidebar />
      <main className="workspace">
        {guide.open && <WorkspaceGuide onClose={() => guide.setOpen(false)} />}
        <div className="panel-toggles">
          <div className="segmented small" role="group" aria-label="Which panels to show">
            <button className={view === 'essentials' ? 'on' : ''} aria-pressed={view === 'essentials'} onClick={() => setView('essentials')} title="The optical system, the wavefront, the PSF, the MTF and the image">Essentials ({ESSENTIAL_PANELS.length})</button>
            <button className={view === 'all' ? 'on' : ''} aria-pressed={view === 'all'} onClick={() => setView('all')} title="Every representation: pupil, 3D surface, Seidel and Zernike coefficients, profiles, through-focus, metrics">All panels ({PANEL_IDS.length})</button>
          </div>
          {view === 'all' ? <>
            {PANEL_IDS.map((p) => (
              <button key={p} className={`chip ${hidden.includes(p) ? '' : 'on'}`} onClick={() => toggleHidden(p)}>{PANEL_META[p].title.split(' (')[0]}</button>
            ))}
            <span className="small muted">Drag panel headers to rearrange; ⤢ for full screen.</span>
          </> : <span className="small muted">The five panels that matter most. Switch to All panels for the pupil, 3D surface, coefficients and metrics.</span>}
          {!guide.open && <button className="linkbtn small" onClick={() => guide.setOpen(true)}>Show guide</button>}
        </div>
        {error && <div className="error">Computation error: {error}</div>}
        {!b ? <div className="placeholder big">Computing the optical model…</div> : (
          <div className="panel-grid">
            {shown.map((p) => {
              const meta = PANEL_META[p];
              const C = meta.comp;
              return (
                <Panel key={p} help={p} dataId={p} title={meta.title} info={meta.info} exportName={`${cfg.name}_${p}`} busy={busy}
                  className={meta.wide ? 'wide' : ''} expanded={expanded === p} onExpand={() => setExpanded(expanded === p ? null : p)}
                  draggable onDragStart={() => (dragFrom.current = p)} onDropOn={() => { if (dragFrom.current && dragFrom.current !== p) movePanel(dragFrom.current, p); }}>
                  <C b={b} cfg={cfg} />
                </Panel>
              );
            })}
          </div>
        )}
        {expanded && <div className="backdrop" onClick={() => setExpanded(null)} />}
      </main>
      <Companion cfg={cfg} b={b} busy={busy} />
    </div>
  );
}
