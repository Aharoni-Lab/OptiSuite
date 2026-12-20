/**
 * A short "start here" card for the Workspace and the Essentials / All panels switch: pick a
 * starting system, change one thing, watch what it does. Kept small and dismissible.
 */
import { useState } from 'react';
import { useStore, type PanelId } from '../state/store';
import type { OpticalConfig } from '../engine/config';
import { useTour } from '../learn/Tour';

/** The panels shown in the Essentials view: the system, the error in the light, and what it does to an image. */
export const ESSENTIAL_PANELS: PanelId[] = ['ray', 'wf2d', 'psf', 'mtf', 'image'];

export interface StartPreset { id: string; label: string; what: string; apply: (c: OpticalConfig) => void }

const clear = (c: OpticalConfig) => {
  for (const k of Object.keys(c.classical)) c.classical[k] = 0;
  c.zernike = {};
  c.focusShift = 0;
};
const set = (c: OpticalConfig, term: string, waves: number, H: number) => {
  clear(c);
  c.classical[term] = waves * c.wavelength;
  c.field = { hx: 0, hy: H };
};

/** Starting points: one aberration of one wave each (coefficients are in µm, so one wave = λ). */
export const START_PRESETS: StartPreset[] = [
  { id: 'perfect', label: 'Perfect lens', what: 'no aberrations: the blur is pure diffraction (the Airy pattern)', apply: (c) => { clear(c); c.field = { hx: 0, hy: 0 }; } },
  { id: 'defocus', label: 'Out of focus', what: 'one wave of defocus: the spot spreads into a disk', apply: (c) => set(c, 'W020', 1, 0) },
  { id: 'spherical', label: 'Spherical aberration', what: 'edge rays focus closer than center rays: a halo around the core', apply: (c) => set(c, 'W040', 1, 0) },
  { id: 'coma', label: 'Coma (off axis)', what: 'an off-axis point smears into a comet', apply: (c) => set(c, 'W131', 1, 1) },
  { id: 'astigmatism', label: 'Astigmatism (off axis)', what: 'the point stretches into a line or a cross', apply: (c) => set(c, 'W222', 1, 1) },
];

const GUIDE_KEY = 'oap-ws-guide';
const VIEW_KEY = 'oap-ws-view';
const read = (k: string) => (typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null);

export function useWorkspaceView() {
  const [view, setViewState] = useState<'essentials' | 'all'>(() => (read(VIEW_KEY) === 'all' ? 'all' : 'essentials'));
  const tour = useTour((s) => s.active);
  const setView = (v: 'essentials' | 'all') => { localStorage.setItem(VIEW_KEY, v); setViewState(v); };
  // the guided tour visits every panel, so it always shows them all
  return { view: tour ? 'all' as const : view, setView };
}

export function useGuideOpen() {
  const [open, setOpenState] = useState(() => read(GUIDE_KEY) !== 'hidden');
  const setOpen = (v: boolean) => { localStorage.setItem(GUIDE_KEY, v ? 'shown' : 'hidden'); setOpenState(v); };
  return { open, setOpen };
}

export function WorkspaceGuide({ onClose }: { onClose: () => void }) {
  const update = useStore((s) => s.update);
  const startTour = useTour((s) => s.start);
  const [picked, setPicked] = useState<string | null>(null);
  const p = START_PRESETS.find((x) => x.id === picked);
  return (
    <section className="ws-guide" aria-label="How to use the Workspace">
      <div className="ws-guide-head">
        <div>
          <b>New here?</b> The Workspace shows <i>one</i> optical system in every representation at once. You don't need to read every panel: try these three steps.
        </div>
        <button className="icon" title="Hide this guide (bring it back with “Show guide”)" aria-label="Hide the guide" onClick={onClose}>✕</button>
      </div>
      <ol className="ws-steps">
        <li>
          <span className="ws-num">1</span>
          <div>
            <b>Pick a starting point</b>
            <div className="ws-presets">
              {START_PRESETS.map((x) => (
                <button key={x.id} className={`chip ${picked === x.id ? 'on' : ''}`} onClick={() => { update(x.apply); setPicked(x.id); }}>{x.label}</button>
              ))}
            </div>
            <div className="small muted">{p ? `Loaded: ${p.what}.` : 'Each sets one aberration of one wave; the lens and wavelength stay as they are.'}</div>
          </div>
        </li>
        <li>
          <span className="ws-num">2</span>
          <div>
            <b>Change one thing</b>
            <div className="small">Drag the <span className="ws-dot" /> handles on the <b>optical system</b> (aperture, stop, field, focal length) or move a slider on the left: wavelength, f-number, field point, or an aberration.</div>
          </div>
        </li>
        <li>
          <span className="ws-num">3</span>
          <div>
            <b>Watch what it does</b>
            <div className="small"><b>Wavefront</b>: the error in the light. <b>PSF</b>: how one point is blurred. <b>MTF</b>: how much contrast survives at each level of detail. <b>Image</b>: a real scene through the lens. Every panel has a <b>?</b> that explains it.</div>
          </div>
        </li>
      </ol>
      <div className="row tight">
        <button className="btn" onClick={startTour}>Take the 10-step guided tour</button>
        <span className="small muted">or open <b>Learn optics</b> for the ideas behind each panel.</span>
      </div>
    </section>
  );
}
