// @vitest-environment jsdom
/** Interaction tests for the learning layer: equation inspector, panel help button, glossary drawer, tour restore. */
import { QUIZ } from '../src/learn/quiz';
import { LOOKALIKES } from '../src/learn/lookalikes/data';
import { describe, it, expect, afterEach, beforeAll } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import { EquationInspector } from '../src/learn/EquationInspector';
import { seidelEquationParts, seidelEquationInfo, TERM_META } from '../src/learn/chapters/Seidel';
import { Panel, registerHelp } from '../src/ui/controls';
import { useLearn } from '../src/learn/learnStore';
import { resolveHelpId } from '../src/learn/panelHelp';
import { HelpDrawer } from '../src/learn/HelpDrawer';
import { useTour } from '../src/learn/Tour';
import { useStore } from '../src/state/store';

beforeAll(() => {
  (globalThis as any).Worker ??= class { postMessage() {} terminate() {} onmessage = null; };
  (globalThis as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  registerHelp({ resolve: resolveHelpId, open: (id) => useLearn.getState().openDrawer({ kind: 'panel', id }) });
});
afterEach(() => { cleanup(); useLearn.setState({ drawer: null }); });

const seidelTerms = Object.keys(TERM_META).map((k) => ({ id: k, label: TERM_META[k as keyof typeof TERM_META].name }));

describe('EquationInspector', () => {
  const renderSeidel = () => render(<EquationInspector parts={seidelEquationParts()} terms={seidelTerms} info={seidelEquationInfo()} />);

  it('explains the cubic pupil dependence of coma when ρ³ is selected', () => {
    const { container } = renderSeidel();
    const rho3 = container.querySelector('[data-part="r131"]')!;
    expect(rho3).toBeTruthy();
    fireEvent.click(rho3);
    const detail = container.querySelector('.eq-detail')!.textContent!;
    expect(detail).toMatch(/Radial pupil dependence/i);
    expect(detail).toMatch(/cubic/i);
    expect(detail).toMatch(/increases rapidly toward the edge of the pupil/);
    expect(rho3.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(rho3);
    expect(rho3.getAttribute('aria-pressed')).toBe('false');
  });

  it('previews on hover, and a pinned part persists after the pointer leaves', () => {
    const { container } = renderSeidel();
    const H = container.querySelector('[data-part="H"]')!;
    fireEvent.mouseEnter(H);
    expect(container.querySelector('.eq-detail')!.textContent).toMatch(/field/i);
    fireEvent.mouseLeave(H);
    expect(container.querySelector('.eq-detail')!.textContent).toMatch(/Hover over any symbol/i);
    const theta = container.querySelector('[data-part="theta"]')!;
    fireEvent.click(theta);
    fireEvent.mouseEnter(H); fireEvent.mouseLeave(H);
    expect(container.querySelector('.eq-detail')!.textContent).toMatch(/azimuth|angle/i);
  });

  it('is keyboard accessible and selects whole terms', () => {
    const { container } = renderSeidel();
    const label = container.querySelector('.eq-term-label[data-part="W222"]') as HTMLElement;
    expect(label).toBeTruthy();
    fireEvent.keyDown(label, { key: 'Enter' });
    expect(label.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.eq-term.pinned')!.getAttribute('data-term')).toBe("W222");
    expect(container.querySelector('.eq-detail')!.textContent).toMatch(/astigmatism/i);
    const w = container.querySelector('[data-part="W"]') as HTMLElement;
    fireEvent.keyDown(w, { key: ' ' });
    expect(w.getAttribute('aria-pressed')).toBe('true');
  });

  it('every selectable part of the Seidel equation has an explanation', () => {
    const info = seidelEquationInfo();
    for (const p of seidelEquationParts()) if (!p.fixed) expect(info[p.id], p.id).toBeTruthy();
    for (const t of seidelTerms) expect(info[t.id], t.id).toBeTruthy();
  });
});

describe('contextual help', () => {
  it('panels show a help button that opens the matching help entry', () => {
    render(<Panel title="Zernike decomposition">body</Panel>);
    const btn = screen.getByRole('button', { name: /help for this panel/i });
    fireEvent.click(btn);
    expect(useLearn.getState().drawer).toEqual({ kind: 'panel', id: 'zernike' });
  });
  it('help can be disabled per panel', () => {
    render(<Panel title="Controls" help={false}>body</Panel>);
    expect(screen.queryByRole('button', { name: /help for this panel/i })).toBeNull();
  });
  it('the glossary drawer searches and follows related links', () => {
    act(() => useLearn.getState().openDrawer({ kind: 'glossary' }));
    const { container } = render(<HelpDrawer />);
    fireEvent.change(screen.getByLabelText(/search the glossary/i), { target: { value: 'strehl' } });
    fireEvent.click(screen.getAllByRole('button', { name: /strehl ratio/i })[0]);
    expect(container.querySelector('[data-term="strehl"]')).toBeTruthy();
    fireEvent.click(container.querySelector('[data-term-link="rms-wavefront-error"]')!);
    expect(container.querySelector('[data-term="rms-wavefront-error"]')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Back'));
    expect(container.querySelector('[data-term="strehl"]')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLearn.getState().drawer).toBeNull();
  });
});

describe('guided tour state', () => {
  it('restores the original configurations and module on exit', () => {
    useStore.getState().update((c) => { c.classical.W131 = 0.42; c.system.apertureValue = 2.8; }, 'A');
    useStore.getState().setModule('zernike');
    const before = structuredClone(useStore.getState().configs);
    act(() => useTour.getState().start());
    expect(useStore.getState().module).toBe('workspace');
    expect(useStore.getState().configs.A.classical.W131).toBe(0);
    act(() => { for (let i = 0; i < 7; i++) useTour.getState().next(); });
    expect(useStore.getState().configs.A.apertureMode).toBe('physical');
    act(() => useTour.getState().requestExit());
    expect(useTour.getState().phase).toBe('exit');
    act(() => useTour.getState().close(true));
    expect(useTour.getState().active).toBe(false);
    expect(useStore.getState().module).toBe('zernike');
    expect(useStore.getState().configs.A).toEqual(before.A);
    expect(useStore.getState().configs.B).toEqual(before.B);
  });
  it('records completion', () => {
    act(() => { useTour.getState().start(); useTour.getState().goTo(9); useTour.getState().next(); });
    expect(useTour.getState().phase).toBe('done');
    expect(useLearn.getState().tourDone).toBe(true);
    expect(localStorage.getItem('oap-tour-done')).toBe('1');
    act(() => useTour.getState().close(false));
  });
});

describe('tour card placement', () => {
  it('never covers the header of the highlighted element', async () => {
    const { placeCard } = await import('../src/learn/Tour');
    const cases = [
      { left: 310, top: 120, right: 1430, bottom: 520 }, // wide panel
      { left: 0, top: 40, right: 300, bottom: 900 }, // sidebar
      { left: 310, top: 326, right: 857, bottom: 615 }, // middle panel
      { left: 20, top: 600, right: 300, bottom: 640 }, // small slider
    ];
    for (const r of cases) {
      const c = placeCard(r, 340, 1440, 900);
      const hOverlapX = Math.min(c.left + c.W, r.right) > Math.max(c.left, r.left);
      const hOverlapY = Math.min(c.top + 340, Math.min(r.bottom, r.top + 44)) > Math.max(c.top, r.top);
      expect(hOverlapX && hOverlapY, JSON.stringify(r)).toBe(false);
      expect(c.left).toBeGreaterThanOrEqual(8); expect(c.left + c.W).toBeLessThanOrEqual(1432);
      expect(c.top + 340).toBeLessThanOrEqual(892);
    }
  });
  it('on phones becomes a full-width sheet on the half of the screen away from the target', async () => {
    const { placeCard } = await import('../src/learn/Tour');
    const vw = 375, vh = 812;
    for (const r of [{ left: 10, top: 60, right: 365, bottom: 100 }, { left: 10, top: 500, right: 365, bottom: 540 }, { left: 10, top: 80, right: 365, bottom: 400 }]) {
      const c = placeCard(r, 400, vw, vh);
      expect(c.W).toBe(vw - 16);
      expect(c.maxH).toBe(Math.round(vh * 0.45));
      const h = Math.min(400, c.maxH!);
      const overlapY = Math.min(c.top + h, r.bottom) > Math.max(c.top, r.top);
      expect(overlapY, JSON.stringify(r)).toBe(false);
      expect(c.top + h).toBeLessThanOrEqual(vh);
    }
  });
});

describe('draggable tour window', () => {
  beforeAll(() => {
    // jsdom has no PointerEvent: a MouseEvent subclass carries clientX/clientY
    (globalThis as any).PointerEvent ??= class extends MouseEvent { pointerId: number; constructor(t: string, i: any = {}) { super(t, i); this.pointerId = i.pointerId ?? 1; } };
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
  });
  afterEach(() => { act(() => useTour.getState().close(false)); });

  const card = () => document.querySelector('.tour-card') as HTMLElement;
  const pos = () => ({ left: parseFloat(card().style.left), top: parseFloat(card().style.top) });

  it('moves with the pointer, stays put on the next step, and auto-place resets it', async () => {
    const { TourOverlay } = await import('../src/learn/Tour');
    act(() => useTour.getState().start());
    render(<TourOverlay />);
    const handle = screen.getByRole('toolbar', { name: /move the tour window/i });
    const p0 = pos();
    fireEvent.pointerDown(handle, { button: 0, clientX: p0.left + 20, clientY: p0.top + 10, pointerId: 1 });
    expect(card().classList.contains('dragging')).toBe(true);
    fireEvent.pointerMove(handle, { clientX: 220, clientY: 410, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(card().classList.contains('dragging')).toBe(false);
    expect(pos()).toEqual({ left: 200, top: 400 });
    act(() => useTour.getState().next());
    expect(pos()).toEqual({ left: 200, top: 400 });
    fireEvent.click(screen.getByRole('button', { name: /auto-place/i }));
    expect(useTour.getState().cardPos).toBeNull();
    expect(screen.queryByRole('button', { name: /auto-place/i })).toBeNull();
  });

  it('moves with the arrow keys and cannot leave the window', async () => {
    const { TourOverlay } = await import('../src/learn/Tour');
    act(() => useTour.getState().start());
    render(<TourOverlay />);
    const handle = screen.getByRole('toolbar', { name: /move the tour window/i });
    act(() => useTour.getState().setCardPos({ left: 300, top: 300 }));
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true });
    expect(pos()).toEqual({ left: 280, top: 360 });
    fireEvent.pointerDown(handle, { button: 0, clientX: 290, clientY: 370, pointerId: 2 });
    fireEvent.pointerMove(handle, { clientX: -5000, clientY: -5000, pointerId: 2 });
    fireEvent.pointerUp(handle, { pointerId: 2 });
    expect(pos().left).toBe(8);
    expect(pos().top).toBe(44);
  });

  it('a new tour starts with automatic placement', () => {
    act(() => { useTour.getState().start(); useTour.getState().setCardPos({ left: 10, top: 100 }); useTour.getState().restart(); });
    expect(useTour.getState().cardPos).toBeNull();
  });
});

describe('tour and welcome', () => {
  it('starting the tour closes the welcome dialog', () => {
    act(() => useLearn.setState({ welcomeOpen: true }));
    act(() => useTour.getState().start());
    expect(useLearn.getState().welcomeOpen).toBe(false);
    act(() => useTour.getState().close(true));
  });
});

describe('glossary schematic figures', () => {
  it('every figure a glossary entry names exists and renders an SVG with a caption', async () => {
    const { GLOSSARY } = await import('../src/learn/glossary');
    const { FIGURES } = await import('../src/learn/figures');
    const named = new Set(GLOSSARY.flatMap((g) => (g.fig ? [g.fig].flat() : [])));
    expect(named.size).toBeGreaterThan(10);
    for (const k of named) {
      expect(FIGURES[k], k).toBeTypeOf('function');
      const { container, unmount } = render(<>{FIGURES[k]()}</>);
      expect(container.querySelector('svg'), k).not.toBeNull();
      expect(container.querySelector('figcaption')?.textContent, k).toMatch(/\w{20,}|\w+ \w+ \w+/);
      unmount();
    }
  });
  it('every figure in the library renders an SVG with a caption', async () => {
    const { FIGURES, SeidelGallery } = await import('../src/learn/figures');
    expect(Object.keys(FIGURES).length).toBeGreaterThanOrEqual(24);
    for (const [k, f] of Object.entries(FIGURES)) {
      const { container, unmount } = render(<>{f()}</>);
      expect(container.querySelector('svg'), k).not.toBeNull();
      expect(container.querySelector('svg')?.innerHTML, k).not.toMatch(/NaN/);
      expect(container.querySelector('figcaption'), k).not.toBeNull();
      unmount();
    }
    const { container } = render(<SeidelGallery />);
    expect(container.querySelectorAll('.fig').length).toBe(5);
  });
  it('every common confusion has an existing schematic figure', async () => {
    const { CONFUSIONS, CONFUSION_FIGS } = await import('../src/learn/Confusions');
    const { FIGURES } = await import('../src/learn/figures');
    for (const c of CONFUSIONS) expect(FIGURES[CONFUSION_FIGS[c.id]], c.id).toBeTypeOf('function');
  });
  it('chief and marginal ray entries show the ray figure', () => {
    useLearn.getState().openDrawer({ kind: 'term', id: 'chief-ray' });
    const { container } = render(<HelpDrawer />);
    expect(container.querySelector('.term-fig figcaption')?.textContent).toMatch(/Chief ray/);
  });
});

describe('glossary overview: families of optics', () => {
  it('renders the nested map, and clicking a family shows its card and model figure', async () => {
    (globalThis as any).requestAnimationFrame ??= (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 16) as unknown as number;
    (globalThis as any).cancelAnimationFrame ??= (id: number) => clearTimeout(id);
    const { OpticsOverview, FAMILIES } = await import('../src/learn/OpticsOverview');
    const { container } = render(<OpticsOverview />);
    expect(container.querySelectorAll('.om-box').length).toBe(FAMILIES.length);
    fireEvent.click(container.querySelector('.om-ray')!);
    const card = container.querySelector('.family-card')!;
    expect(card.getAttribute('data-family')).toBe('ray');
    expect(card.querySelector('figcaption')?.textContent).toMatch(/Ray optics/);
    expect(container.innerHTML).not.toMatch(/NaN/);
    // the Maxwell laws switch
    fireEvent.click(screen.getByRole('tab', { name: /Faraday/ }));
    expect(container.querySelector('.maxwell [aria-label*="changing magnetic field"]')).toBeTruthy();
  });

  it('the chapter version of the map shows each model and where the course uses it', async () => {
    const { CourseModels, FAMILIES } = await import('../src/learn/OpticsOverview');
    const { container } = render(<CourseModels />);
    for (const f of FAMILIES) {
      fireEvent.click(container.querySelector(`.om-${f.id}`)!);
      const card = container.querySelector('.family-card')!;
      expect(card.getAttribute('data-family')).toBe(f.id);
      expect(card.textContent).toMatch(/In this course/);
      expect(card.querySelector('figure svg')).toBeTruthy();
    }
  });

  it('the drawer glossary search starts with a link to the overview', () => {
    useLearn.getState().openDrawer({ kind: 'glossary' });
    const { container } = render(<HelpDrawer />);
    expect(container.querySelector('.overview-start')?.textContent).toMatch(/families of optics/);
  });
});

describe('microscopy chapters', () => {
  it('renders every section with figures, no NaN, and responds to its controls', async () => {
    (globalThis as any).requestAnimationFrame ??= (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 16) as unknown as number;
    (globalThis as any).cancelAnimationFrame ??= (id: number) => clearTimeout(id);
    const img = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) });
    const ctx2d = new Proxy({}, { get: (_t, k) => (k === 'createImageData' || k === 'getImageData' ? (a: number, b: number, c?: number, d?: number) => img(c ?? a, d ?? b) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
    const orig = HTMLCanvasElement.prototype.getContext;
    (HTMLCanvasElement.prototype as any).getContext = () => ctx2d;
    const { default: Scope } = await import('../src/learn/chapters/Microscope');
    const { default: Methods } = await import('../src/learn/chapters/MicroscopyMethods');
    useLearn.setState({ level: 'advanced' });
    const { container } = render(<><Scope /><Methods /></>);
    expect(container.querySelectorAll('.lesson-block, section').length).toBeGreaterThan(5);
    expect(container.querySelectorAll('svg').length).toBeGreaterThan(15);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity(?!-corrected)/);
    // switch every modality and super-resolution method, and every objective
    for (const l of ['Confocal', 'Two-photon', 'Light sheet', 'TIRF', 'STED', 'SIM', 'Expansion', 'Two-photon', 'BRET (a reaction excites the donor)', 'Follow the light ▸', 'Transmitted brightfield', 'Aliasing', 'Point on the face', 'Arrow (image relay)', '0.5 pitch', 'Darkfield', 'Phase contrast', 'DIC', 'Critical illumination', 'Wiener', 'Naive inverse', 'Correct with a wavefront sensor', 'Correct sensorless (from images)', 'Bessel sheet (scanned)', 'Widefield (epi)', '0.25 AU']) {
      for (const b of screen.getAllByRole('button', { name: l }).concat(screen.queryAllByRole('radio', { name: l }))) act(() => { fireEvent.click(b); });
    }
    for (const b of screen.getAllByRole('button').filter((x) => /^\d+×\//.test(x.textContent ?? ''))) act(() => { fireEvent.click(b); });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'GRIN objective' })); });
    expect(container.textContent).toContain('gradient-index rod');
    expect(container.querySelector('#epi')).toBeTruthy();
    expect(container.querySelector('#nyquist')).toBeTruthy();
    for (const id of ['kohler', 'deconvolution', 'adaptive', 'confocal-pinhole', 'light-sheet']) expect(container.querySelector('#' + id)).toBeTruthy();
    expect(container.textContent).toContain('Half pitch');
    expect(container.innerHTML).not.toMatch(/NaN|Infinity(?!-corrected)/);
    useLearn.setState({ level: 'intuition' });
    HTMLCanvasElement.prototype.getContext = orig;
  });
});

describe('diffraction chapter DMD labs', () => {
  it('the DMD lab and the spatial-filtering lab render, and blocking an order changes the passed power', async () => {
    const { DmdLab, DmdFourierLab } = await import('../src/learn/diffraction');
    render(<DmdLab />);
    expect(screen.getByText('Where the power goes')).toBeTruthy();
    cleanup();
    const { container } = render(<DmdFourierLab />);
    const passed = () => container.querySelectorAll('.calc-table tr')[2].textContent;
    expect(passed()).toContain('50.0%');
    fireEvent.click(screen.getByText('only ±1'));
    expect(passed()).toContain('20.');
  });
});

describe('workspace: ray colors and starting points', () => {
  it('rays take the wavelength color, dashed outside the visible range', async () => {
    const { rayStyle } = await import('../src/modules/RayDiagram');
    expect(rayStyle(0.45)).toMatchObject({ band: 'visible', dashed: false });
    expect(rayStyle(0.45).color).not.toBe(rayStyle(0.65).color);
    expect(rayStyle(0.355)).toMatchObject({ band: 'uv', dashed: true });
    expect(rayStyle(1.064)).toMatchObject({ band: 'ir', dashed: true });
  });
  it('each starting point sets one wave of one aberration and clears the rest', async () => {
    const { START_PRESETS } = await import('../src/modules/WorkspaceGuide');
    const { defaultConfig } = await import('../src/engine/config');
    const c = defaultConfig('A');
    c.classical.W040 = 0.3; c.zernike = { 4: 0.1 };
    START_PRESETS.find((p) => p.id === 'coma')!.apply(c);
    expect(c.classical.W131).toBeCloseTo(c.wavelength, 12);
    expect(c.classical.W040).toBe(0);
    expect(c.zernike).toEqual({});
    expect(Math.hypot(c.field.hx, c.field.hy)).toBe(1);
  });
});

describe('top bar navigation', () => {
  it('reaches every module exactly once, with the labs ordered like the chapters', async () => {
    const { NAV_ENTRIES, LAB_GROUPS, LAB_IDS } = await import('../src/ui/TopNav');
    const { chapterById, chapterForModule } = await import('../src/learn/chapters');
    const all = ['learn', 'workspace', 'zernike', 'seidel', 'svz', 'aperture', 'scaling', 'pupils', 'tradeoff', 'imaging', 'experiments', 'compare'];
    const reached = [...NAV_ENTRIES.filter((e) => e.id !== 'labs').map((e) => e.id), ...LAB_IDS];
    expect([...reached].sort()).toEqual([...all].sort());
    const nums = LAB_GROUPS.flatMap((g) => g.items).map((i) => chapterById(chapterForModule(i.id))!.num);
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
    expect(NAV_ENTRIES.filter((e) => e.step).map((e) => e.step)).toEqual([1, 2, 3, 4]);
  });
});

describe('every chapter page, the look-alike page and search', () => {
  const stubCanvas = () => {
    (globalThis as any).requestAnimationFrame ??= (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 16) as unknown as number;
    (globalThis as any).cancelAnimationFrame ??= (id: number) => clearTimeout(id);
    const img = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) });
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'createImageData' || k === 'getImageData' ? (a: number, b: number, c?: number, d?: number) => img(c ?? a, d ?? b) : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => undefined), set: () => true });
    const orig = HTMLCanvasElement.prototype.getContext;
    (HTMLCanvasElement.prototype as any).getContext = () => ctx;
    return () => { HTMLCanvasElement.prototype.getContext = orig; };
  };
  const NEW = { Images: 8, Interference: 5, Polarization: 5, Beams: 6, Measuring: 11 };
  it('the new chapters render at every depth, and every slider and choice keeps the numbers finite', async () => {
    const restore = stubCanvas();
    for (const [name, blocks] of Object.entries(NEW)) {
      const { default: C } = await import(`../src/learn/chapters/${name}.tsx`);
      for (const level of ['intuition', 'math', 'advanced'] as const) {
        useLearn.setState({ level });
        const { container } = render(<C />);
        expect(container.querySelectorAll('.lesson-block').length, name).toBe(blocks);
        expect(container.querySelectorAll('svg').length, name).toBeGreaterThan(3);
        expect(container.querySelector('.katex-error'), name).toBeNull();
        if (level === 'advanced') {
          for (const r of container.querySelectorAll<HTMLInputElement>('input[type=range]')) for (const v of [r.min, r.max]) {
            act(() => { fireEvent.change(r, { target: { value: v } }); });
            expect(container.innerHTML, `${name}: ${r.getAttribute('aria-label')} = ${v}`).not.toMatch(/NaN|undefined/);
          }
          const n = container.querySelectorAll('.segmented button, .bx-chips button, .bx-side button').length;
          for (let i = 0; i < n; i++) { const b = container.querySelectorAll<HTMLElement>('.segmented button, .bx-chips button, .bx-side button')[i]; if (b) act(() => { fireEvent.click(b); }); expect(container.innerHTML, `${name}: button ${i}`).not.toMatch(/NaN|undefined/); }
        }
        cleanup();
      }
    }
    useLearn.setState({ level: 'intuition' });
    restore();
  }, 60000);
  it('a chapter page shows its goals, an outline, a quiz and its look-alikes', async () => {
    const restore = stubCanvas();
    const { default: Learn } = await import('../src/learn/Learn');
    useLearn.getState().go({ kind: 'chapter', id: 'images' });
    const { container } = render(<Learn />);
    await waitFor(() => expect(container.querySelector('#check-yourself')).toBeTruthy());
    expect(container.querySelector('.ch-goals')?.textContent).toContain('three rays');
    await waitFor(() => expect(container.querySelectorAll('.ch-outline li').length).toBe(9));
    // one section at a time by default: the goals on the first section, the quiz on the last
    expect(container.querySelector('.ch-secbar')?.textContent).toContain('Section 1 of 9');
    fireEvent.click(screen.getByRole('button', { name: /^Next: Dispersion/ }));
    expect(container.querySelector('.ch-secbar')?.textContent).toContain('Section 2 of 9');
    expect(container.querySelector('.ch-goals')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Section 9: Check yourself' }));
    const right = QUIZ.images[0].a[0], wrong = QUIZ.images[0].a[1];
    fireEvent.click(screen.getByRole('button', { name: wrong })); expect(container.querySelector('.qz-why')?.textContent).toContain('Not quite');
    fireEvent.click(screen.getByRole('button', { name: right })); expect(container.querySelector('.qz-why')?.textContent).toContain('Right.');
    fireEvent.click(screen.getByRole('button', { name: 'Whole page' }));
    expect(container.querySelector('.ch-secbar')).toBeNull(); expect(container.querySelector('.ch-goals')).toBeTruthy();
    act(() => useLearn.getState().setReading('steps'));
    fireEvent.click(screen.getByRole('button', { name: 'Section 9: Check yourself' }));
    fireEvent.click(screen.getByRole('button', { name: 'Real or virtual image?' }));
    expect(useLearn.getState().page).toEqual({ kind: 'lookalikes', id: 'real-virtual' });
    restore();
  });
  it('the look-alike page draws every set, and the quiz runs to a result', async () => {
    const { LookalikesPage } = await import('../src/learn/lookalikes/LookalikesPage');
    const { container } = render(<LookalikesPage />);
    expect(container.querySelectorAll('.la-card').length).toBe(LOOKALIKES.length);
    expect(container.querySelectorAll('.la-card svg').length).toBe(LOOKALIKES.reduce((n, l) => n + l.items.length, 0));
    expect(container.innerHTML).not.toMatch(/NaN|undefined/);
    fireEvent.click(screen.getByRole('button', { name: 'Picture quiz' }));
    for (let i = 0; i < 10; i++) { fireEvent.click(container.querySelector('.la-opts button')!); fireEvent.click(container.querySelector('.la-quiz .btn.primary')!); }
    expect(container.querySelector('.la-quiz h3')?.textContent).toMatch(/of 10 right/);
  });
  it('the search dialog opens a section with the keyboard', async () => {
    const { default: SearchDialog } = await import('../src/learn/SearchDialog');
    let closed = false;
    render(<SearchDialog close={() => { closed = true; }} />);
    const box = screen.getByRole('combobox');
    fireEvent.change(box, { target: { value: 'slanted edge mtf' } });
    expect(screen.getAllByRole('option')[0].textContent).toContain('MTF from one photograph');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(useLearn.getState().page).toEqual({ kind: 'chapter', id: 'measuring', section: 'slanted-edge' });
    expect(closed).toBe(true);
  });
});
