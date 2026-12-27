/**
 * State of the learning layer: current lesson, depth level, help drawer, guided tour and the
 * locally remembered progress (no account; localStorage only).
 */
import { create } from 'zustand';
import type { OpticalConfig } from '../engine/config';

export type Level = 'intuition' | 'math' | 'advanced';
export const LEVELS: { value: Level; label: string; title: string }[] = [
  { value: 'intuition', label: 'Intuition', title: 'Diagrams, animation and physical interpretation' },
  { value: 'math', label: 'Mathematics', title: 'Equations and interactive mathematical decomposition' },
  { value: 'advanced', label: 'Advanced', title: 'Derivations, assumptions, numerical implementation and references' },
];
export const levelRank = (l: Level) => (l === 'intuition' ? 0 : l === 'math' ? 1 : 2);

/** What the right-hand help drawer shows. */
export type Drawer =
  | { kind: 'panel'; id: string }
  | { kind: 'term'; id: string }
  | { kind: 'glossary'; query?: string }
  | null;

/** Show a chapter one section at a time, or as one long page. */
export type Reading = 'steps' | 'page';

export type LearnPage = { kind: 'home' } | { kind: 'order' } | { kind: 'chapter'; id: string; section?: string } | { kind: 'lookalikes'; id?: string } | { kind: 'confusions'; id?: string } | { kind: 'glossary'; id?: string } | { kind: 'games'; id?: string };

const LS = {
  tourDone: 'oap-tour-done',
  welcome: 'oap-welcome-seen',
  visited: 'oap-learn-visited',
  level: 'oap-learn-level',
  reading: 'oap-learn-reading',
  companion: 'oap-companion-open',
};

const ls = typeof localStorage !== 'undefined' ? localStorage : null;
const read = (k: string) => { try { return ls?.getItem(k) ?? null; } catch { return null; } };
const write = (k: string, v: string) => { try { ls?.setItem(k, v); } catch { /* storage unavailable */ } };

interface LearnState {
  page: LearnPage;
  level: Level;
  reading: Reading;
  setReading: (r: Reading) => void;
  drawer: Drawer;
  visited: string[];
  welcomeOpen: boolean;
  tourDone: boolean;
  /** configurations replaced by "Explore in workspace" or the tour, kept so they can be restored */
  restore: { label: string; configs: Record<'A' | 'B', OpticalConfig> } | null;
  /** experiment (0-based) the Experiments module should open next */
  pendingExperiment: number | null;
  setPendingExperiment: (i: number | null) => void;
  go: (p: LearnPage) => void;
  setLevel: (l: Level) => void;
  openDrawer: (d: Drawer) => void;
  /** previously shown drawer pages, for Back */
  drawerHistory: Drawer[];
  drawerBack: () => void;
  markVisited: (id: string) => void;
  setWelcome: (open: boolean) => void;
  setTourDone: (v: boolean) => void;
  setRestore: (r: LearnState['restore']) => void;
  /** the site-wide search dialog */
  searchOpen: boolean;
  setSearch: (open: boolean) => void;
  /** the workspace's learning companion panel */
  companionOpen: boolean;
  setCompanionOpen: (v: boolean) => void;
}

export const useLearn = create<LearnState>((set, get) => ({
  page: { kind: 'home' },
  level: (read(LS.level) as Level) || 'intuition',
  reading: read(LS.reading) === 'page' ? 'page' : 'steps',
  setReading: (reading) => { write(LS.reading, reading); set({ reading }); },
  drawer: null,
  visited: JSON.parse(read(LS.visited) ?? '[]'),
  welcomeOpen: read(LS.welcome) === null,
  tourDone: read(LS.tourDone) === '1',
  restore: null,
  pendingExperiment: null,
  setPendingExperiment: (pendingExperiment) => set({ pendingExperiment }),
  go: (page) => { set({ page }); if (page.kind === 'chapter') get().markVisited(page.id); },
  setLevel: (level) => { write(LS.level, level); set({ level }); },
  drawerHistory: [],
  openDrawer: (drawer) => {
    const cur = get().drawer;
    if (!drawer) set({ drawer: null, drawerHistory: [] });
    else set({ drawer, drawerHistory: cur && JSON.stringify(cur) !== JSON.stringify(drawer) ? [...get().drawerHistory.slice(-20), cur] : get().drawerHistory });
  },
  drawerBack: () => { const h = [...get().drawerHistory]; const p = h.pop() ?? null; set({ drawer: p, drawerHistory: h }); },
  markVisited: (id) => {
    if (get().visited.includes(id)) return;
    const visited = [...get().visited, id];
    write(LS.visited, JSON.stringify(visited));
    set({ visited });
  },
  setWelcome: (open) => { if (!open) write(LS.welcome, '1'); set({ welcomeOpen: open }); },
  setTourDone: (v) => { write(LS.tourDone, v ? '1' : '0'); set({ tourDone: v }); },
  setRestore: (restore) => set({ restore }),
  searchOpen: false,
  setSearch: (searchOpen) => set({ searchOpen }),
  companionOpen: read(LS.companion) === null ? typeof window === 'undefined' || window.innerWidth >= 1280 : read(LS.companion) === '1',
  setCompanionOpen: (v) => { write(LS.companion, v ? '1' : '0'); set({ companionOpen: v }); },
}));
