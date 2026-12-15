// @vitest-environment jsdom
/** Interaction tests for the learning layer: equation inspector, panel help button, glossary drawer, tour restore. */
import { describe, it, expect, afterEach, beforeAll } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { EquationInspector } from '../src/learn/EquationInspector';
import { seidelEquationParts, seidelEquationInfo, TERM_META } from '../src/learn/chapters/Ch4Seidel';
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
    fireEvent.click(container.querySelector('button.term[data-term-link="rms-wavefront-error"]')!);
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
});
