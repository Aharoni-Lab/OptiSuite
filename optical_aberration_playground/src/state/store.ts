import { create } from 'zustand';
import { defaultConfig, mergeConfig, type OpticalConfig } from '../engine/config';

export type ConfigId = 'A' | 'B';
export type ModuleId = 'learn' | 'workspace' | 'zernike' | 'seidel' | 'svz' | 'aperture' | 'scaling' | 'pupils' | 'tradeoff' | 'imaging' | 'experiments' | 'compare';

export const PANEL_IDS = ['ray', 'pupil', 'wf2d', 'wf3d', 'seidel', 'zernike', 'psf', 'profiles', 'focus', 'mtf', 'image', 'metrics'] as const;
export type PanelId = (typeof PANEL_IDS)[number];

interface State {
  configs: Record<ConfigId, OpticalConfig>;
  active: ConfigId;
  module: ModuleId;
  theme: 'light' | 'dark';
  panelOrder: PanelId[];
  expanded: PanelId | null;
  hidden: PanelId[];
  setModule: (m: ModuleId) => void;
  setActive: (id: ConfigId) => void;
  update: (fn: (c: OpticalConfig) => void, id?: ConfigId) => void;
  replace: (cfg: OpticalConfig, id?: ConfigId) => void;
  reset: (id?: ConfigId) => void;
  copy: (from: ConfigId, to: ConfigId) => void;
  setTheme: (t: 'light' | 'dark') => void;
  movePanel: (from: PanelId, to: PanelId) => void;
  setExpanded: (p: PanelId | null) => void;
  toggleHidden: (p: PanelId) => void;
}

function initialConfigs(): Record<ConfigId, OpticalConfig> {
  const A = defaultConfig('A');
  A.classical.W040 = 0.15;
  A.classical.W131 = 0.2;
  A.classical.W222 = 0.12;
  A.field = { hx: 0, hy: 0.5 };
  const B = defaultConfig('B');
  try {
    const h = location.hash;
    if (h.startsWith('#cfg=')) {
      const json = JSON.parse(decodeURIComponent(escape(atob(h.slice(5)))));
      if (json.A) return { A: mergeConfig(json.A, A), B: mergeConfig(json.B ?? {}, B) };
      return { A: mergeConfig(json, A), B };
    }
  } catch { /* ignore malformed hash */ }
  return { A, B };
}

const savedTheme = (typeof localStorage !== 'undefined' && localStorage.getItem('oap-theme')) as 'light' | 'dark' | null;

export const useStore = create<State>((set, get) => ({
  configs: initialConfigs(),
  active: 'A',
  module: 'workspace',
  theme: savedTheme ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
  panelOrder: [...PANEL_IDS],
  expanded: null,
  hidden: [],
  setModule: (module) => set({ module }),
  setActive: (active) => set({ active }),
  update: (fn, id) => {
    const key = id ?? get().active;
    const next = structuredClone(get().configs[key]);
    fn(next);
    set({ configs: { ...get().configs, [key]: next } });
  },
  replace: (cfg, id) => set({ configs: { ...get().configs, [id ?? get().active]: cfg } }),
  reset: (id) => {
    const key = id ?? get().active;
    set({ configs: { ...get().configs, [key]: defaultConfig(key) } });
  },
  copy: (from, to) => set({ configs: { ...get().configs, [to]: { ...structuredClone(get().configs[from]), name: to } } }),
  setTheme: (theme) => { localStorage.setItem('oap-theme', theme); set({ theme }); },
  movePanel: (from, to) => {
    const order = [...get().panelOrder];
    const i = order.indexOf(from), j = order.indexOf(to);
    order.splice(i, 1); order.splice(j, 0, from);
    set({ panelOrder: order });
  },
  setExpanded: (expanded) => set({ expanded }),
  toggleHidden: (p) => set({ hidden: get().hidden.includes(p) ? get().hidden.filter((x) => x !== p) : [...get().hidden, p] }),
}));

export const useActiveConfig = () => useStore((s) => s.configs[s.active]);
export const useConfig = (id: ConfigId) => useStore((s) => s.configs[id]);

/** Serialize both configurations into a URL hash (custom masks are dropped to keep URLs short). */
export function shareUrl(): string {
  const { configs } = useStore.getState();
  const strip = (c: OpticalConfig) => ({ ...c, pupil: { ...c.pupil, customMask: undefined } });
  const s = btoa(unescape(encodeURIComponent(JSON.stringify({ A: strip(configs.A), B: strip(configs.B) }))));
  return `${location.origin}${location.pathname}#cfg=${s}`;
}
