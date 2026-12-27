/**
 * Main navigation in the top bar. Five entries in the order a newcomer would use them:
 * Learn optics → Workspace → Labs (a menu of focused tools, grouped and ordered like the course) →
 * Experiments, plus Compare A/B. Hovering an entry explains what it is for and where it sits in that path.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStore, type ModuleId } from '../state/store';
import { chapterById, chapterForModule } from '../learn/chapters';

export interface LabItem { id: ModuleId; label: string; what: string }
export interface LabGroup { name: string; items: LabItem[] }

/** The focused labs, grouped and ordered like the chapters they go with. */
export const LAB_GROUPS: LabGroup[] = [
  {
    name: 'Apertures and pupils',
    items: [
      { id: 'aperture', label: 'Aperture · NA · f/#', what: 'Stop, pupils, NA and f-number on a live paraxial drawing' },
    ],
  },
  {
    name: 'Describing aberrations',
    items: [
      { id: 'seidel', label: 'Seidel & field', what: 'The five classical aberrations, how they vary across the field, and ray fans' },
      { id: 'zernike', label: 'Zernike', what: 'The Zernike pyramid: combine modes, check orthogonality, reconstruct a wavefront' },
      { id: 'pupils', label: 'Pupil shapes', what: 'Annular, square and obstructed pupils: their PSFs, and why Zernikes need a circle' },
      { id: 'svz', label: 'Seidel ↔ Zernike', what: 'One wavefront in both languages, and why the numbers differ' },
      { id: 'scaling', label: 'Aperture scaling', what: 'How the coefficients change when the pupil is resized or renormalized' },
    ],
  },
  {
    name: 'Image quality',
    items: [
      { id: 'imaging', label: 'Image formation', what: 'Test targets and your own pictures through the current lens' },
      { id: 'tradeoff', label: 'Diffraction vs aberration', what: 'The aperture where diffraction and aberrations balance' },
    ],
  },
];

export const LAB_IDS = LAB_GROUPS.flatMap((g) => g.items.map((i) => i.id));

interface Entry { id: ModuleId | 'labs'; label: string; step?: number; title: string; what: string; when: string }

/** Primary entries, in the suggested order. */
export const NAV_ENTRIES: Entry[] = [
  { id: 'learn', label: 'Learn optics', step: 1, title: 'Learn optics: the ideas', what: 'Interactive chapters from light and lenses to aberrations, image quality, microscopes and telescopes, plus look-alike topics side by side, games and a glossary.', when: 'Start here if the words PSF, Zernike or NA are new, or whenever a panel elsewhere is unclear (each one links back to its chapter).' },
  { id: 'workspace', label: 'Workspace', step: 2, title: 'Workspace: one lens, every view', what: 'One optical system shown every way at once: the drawing, the wavefront, the PSF, the MTF and a simulated image, all linked.', when: 'Use it to see how one change (aperture, wavelength, an aberration) shows up everywhere. It opens with a three-step guide.' },
  { id: 'labs', label: 'Labs', step: 3, title: 'Labs: one topic at a time', what: 'Eight focused tools, each built around one question: apertures and pupils, Seidel and Zernike aberrations, image quality.', when: 'Go deeper on a single topic, usually after its chapter. Grouped in the same order as the course.' },
  { id: 'experiments', label: 'Experiments', step: 4, title: 'Experiments: test yourself', what: 'Guided exercises: predict what will happen, change the system, then check the result against the computation.', when: 'Once the ideas feel familiar, to check that you can predict the behavior yourself.' },
  { id: 'compare', label: 'Compare A/B', title: 'Compare A/B: two systems side by side', what: 'Configurations A and B on common scales, with the differences highlighted.', when: 'Any time you want to compare two choices: switch between A and B with the Config switch and edit each one.' },
];

/** A floating card anchored under an element; fixed-positioned so the scrolling tab strip does not clip it. */
function Floating({ anchor, children, className = '', width = 320 }: { anchor: HTMLElement | null; children: ReactNode; className?: string; width?: number }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect(), w = Math.min(width, window.innerWidth - 16);
      setPos({ top: r.bottom + 8, left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [anchor, width]);
  if (!pos) return null;
  // rendered into <body> so the tab strip's overflow and button styles do not reach it
  return createPortal(<div className={`nav-float ${className}`} style={{ top: pos.top, left: pos.left, width: Math.min(width, window.innerWidth - 16) }}>{children}</div>, document.body);
}

function useHover(delay = 350) {
  const [open, setOpen] = useState(false);
  const t = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(t.current), []);
  return {
    open,
    close: () => { window.clearTimeout(t.current); setOpen(false); },
    bind: {
      onMouseEnter: () => { window.clearTimeout(t.current); t.current = window.setTimeout(() => setOpen(true), delay); },
      onMouseLeave: () => { window.clearTimeout(t.current); t.current = window.setTimeout(() => setOpen(false), 120); },
    },
  };
}

function EntryCard({ e }: { e: Entry }) {
  return (
    <>
      <div className="nav-card-head">{e.step ? <span className="nav-step">Step {e.step}</span> : <span className="nav-step any">Any time</span>}<b>{e.title}</b></div>
      <p>{e.what}</p>
      <p className="muted">{e.when}</p>
      <div className="nav-path">
        {NAV_ENTRIES.filter((x) => x.step).map((x, i) => <span key={x.id} className={x.id === e.id ? 'on' : ''}>{i > 0 && '→ '}{x.label}</span>)}
      </div>
    </>
  );
}

function PrimaryTab({ e, active, onClick }: { e: Entry; active: boolean; onClick: () => void }) {
  const h = useHover();
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} className={`${active ? 'on' : ''} ${e.id === 'learn' ? 'learn-tab' : ''}`} aria-current={active ? 'page' : undefined}
        aria-label={`${e.label}: ${e.title.split(': ')[1] ?? e.title}`} onClick={() => { h.close(); onClick(); }} {...h.bind} onFocus={h.bind.onMouseEnter} onBlur={h.close}>
        {e.label}
      </button>
      {h.open && <Floating anchor={ref.current} className="nav-card"><EntryCard e={e} /></Floating>}
    </>
  );
}

function LabsMenu({ module, setModule }: { module: ModuleId; setModule: (m: ModuleId) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const current = LAB_GROUPS.flatMap((g) => g.items).find((i) => i.id === module);
  const e = NAV_ENTRIES.find((x) => x.id === 'labs')!;
  useEffect(() => {
    if (!open) return;
    const down = (ev: MouseEvent) => { const t = ev.target as Node; if (!ref.current?.contains(t) && !menu.current?.contains(t)) setOpen(false); };
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { setOpen(false); ref.current?.focus(); } };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <>
      <button ref={ref} className={`labs-btn ${current ? 'on' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
>
        {current ? <>Labs: <b>{current.label}</b></> : 'Labs'} <span aria-hidden>▾</span>
      </button>
      {open && (
        <Floating anchor={ref.current} className="nav-card labs-menu" width={560}>
          <div ref={menu} role="menu" aria-label="Labs">
            <div className="nav-card-head"><span className="nav-step">Step 3</span><b>{e.title}</b></div>
            <p className="muted">{e.when}</p>
            <div className="labs-groups">
              {LAB_GROUPS.map((g) => (
                <div key={g.name} className="labs-group">
                  <div className="labs-group-name">{g.name}</div>
                  {g.items.map((it) => {
                    const ch = chapterById(chapterForModule(it.id));
                    return (
                      <button key={it.id} role="menuitem" className={`labs-item ${module === it.id ? 'on' : ''}`} onClick={() => { setModule(it.id); setOpen(false); }}>
                        <span className="labs-item-t">{it.label}</span>
                        <span className="labs-item-s">{it.what}</span>
                        {ch && <span className="labs-item-ch">goes with Chapter {ch.num}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </Floating>
      )}
    </>
  );
}

export function TopNav() {
  const module = useStore((s) => s.module);
  const setModule = useStore((s) => s.setModule);
  return (
    <nav className="tabs" aria-label="Main">
      {NAV_ENTRIES.map((e) => e.id === 'labs'
        ? <LabsMenu key="labs" module={module} setModule={setModule} />
        : <PrimaryTab key={e.id} e={e} active={module === e.id} onClick={() => setModule(e.id as ModuleId)} />)}
    </nav>
  );
}
