/** Content integrity of the Fundamentals layer: glossary links, panel help, chapters, tour logic, Seidel table. */
import { describe, it, expect } from 'vitest';
import { GLOSSARY, glossaryById, searchGlossary } from '../src/learn/glossary';
import { PANEL_HELP, helpById, resolveHelpId } from '../src/learn/panelHelp';
import { CHAPTERS, PARTS, PART_QUESTIONS, chapterById, chapterForModule } from '../src/learn/chapters';
import { SECTIONS } from '../src/learn/sections';
import { TERM_SECTION, termSection } from '../src/learn/termSections';
import { QUIZ } from '../src/learn/quiz';
import { LOOKALIKES, TOPICS } from '../src/learn/lookalikes/data';
import { CONFUSIONS, CONFUSION_TOPICS } from '../src/learn/Confusions';
import { search } from '../src/learn/search';
import { TOUR_STEPS, type TourApi } from '../src/learn/tourSteps';
import { seidelRows, numberingOf, modesInRow } from '../src/learn/data';
import { PANEL_IDS, type ModuleId } from '../src/state/store';
import { defaultConfig, type OpticalConfig } from '../src/engine/config';

const learnFiles = import.meta.glob('../src/learn/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const learnSrc = Object.values(learnFiles).join('\n');
const indexSrc = Object.values(import.meta.glob('../src/learn/chapters/index.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0];
const panelsSrc = Object.values(import.meta.glob('../src/modules/panels.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0];

describe('glossary', () => {
  it('has every required term', () => {
    const required = ['seidel', 'zernike', 'aberration-order', 'wavefront', 'opd', 'pupil', 'aperture', 'na', 'f-number', 'coma', 'astigmatism', 'spherical-aberration',
      'distortion', 'field-curvature', 'diffraction', 'psf', 'otf', 'mtf', 'strehl', 'rms-wavefront-error', 'phase', 'paraxial', 'spatial-frequency', 'orthogonality', 'normalization'];
    for (const id of required) expect(glossaryById(id), id).toBeTruthy();
  });
  it('resolves every <T id> used in lessons, and every related link', () => {
    const ids = new Set([...learnSrc.matchAll(/<T id="([a-z0-9-]+)"/g)].map((m) => m[1]));
    expect(ids.size).toBeGreaterThan(15);
    for (const id of ids) expect(glossaryById(id), `T id ${id}`).toBeTruthy();
    for (const g of GLOSSARY) for (const r of g.related) expect(glossaryById(r), `${g.id} → ${r}`).toBeTruthy();
  });
  it('has unique ids, valid chapters and complete definitions', () => {
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    for (const g of GLOSSARY) {
      expect(g.simple.length).toBeGreaterThan(10);
      expect(g.formal.length).toBeGreaterThan(10);
      if (g.chapter) expect(chapterById(g.chapter), g.id).toBeTruthy();
    }
  });
  it('searches by term, alias and definition', () => {
    expect(searchGlossary('strehl')[0].id).toBe('strehl');
    expect(searchGlossary('modulation').map((g) => g.id)).toContain('mtf');
    expect(searchGlossary('wavefront aberration').map((g) => g.id)).toContain('opd');
    expect(searchGlossary('').length).toBe(GLOSSARY.length);
  });
});

describe('panel help', () => {
  it('covers every workspace panel', () => { for (const id of PANEL_IDS) expect(helpById(id), id).toBeTruthy(); });
  it('links to existing chapters, terms and experiments', () => {
    for (const h of PANEL_HELP) {
      for (const c of h.chapters) expect(chapterById(c), `${h.id} → ${c}`).toBeTruthy();
      for (const t of h.terms) expect(glossaryById(t), `${h.id} → ${t}`).toBeTruthy();
      for (const n of h.experiments) { expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(12); }
      for (const q of h.questions ?? []) expect(q.term ? glossaryById(q.term) : chapterById(q.chapter!)).toBeTruthy();
    }
  });
  it('answers the five required Zernike questions', () => {
    const qs = helpById('zernike')!.questions!.map((q) => q.q.toLowerCase());
    for (const k of ['coefficient', 'radial order', 'numbering', 'waves or micrometers', 'pupil diameter']) expect(qs.some((q) => q.includes(k)), k).toBe(true);
  });
  it('resolves panel titles used across modules', () => {
    const titles = [...panelsSrc.matchAll(/^\s+(\w+): \{ title: '([^']+)'/gm)];
    expect(titles.length).toBe(PANEL_IDS.length);
    for (const [, id, title] of titles) expect(resolveHelpId(title), title).toBe(id);
    expect(resolveHelpId('Gram matrix over the pupil')).toBe('gram');
    expect(resolveHelpId('Controls')).toBeNull();
  });
});

describe('chapters', () => {
  it('are numbered in order, belong to consecutive parts and build only on earlier chapters', () => {
    expect(CHAPTERS.length).toBe(22);
    expect(CHAPTERS.map((c) => c.num)).toEqual(CHAPTERS.map((_, i) => i + 1));
    expect(PARTS.flatMap((p) => p.chapters.map((c) => c.id))).toEqual(CHAPTERS.map((c) => c.id));
    for (const p of PARTS) expect(PART_QUESTIONS[p.name], p.name).toBeTruthy();
    for (const c of CHAPTERS) {
      expect(c.goals.length, c.id).toBeGreaterThanOrEqual(2);
      for (const n of c.needs) expect(chapterById(n)?.num ?? 99, `${c.id} needs ${n}`).toBeLessThan(c.num);
    }
    const modules: ModuleId[] = ['workspace', 'zernike', 'seidel', 'svz', 'aperture', 'scaling', 'pupils', 'tradeoff', 'imaging', 'experiments', 'compare'];
    for (const m of modules) expect(chapterById(chapterForModule(m)), m).toBeTruthy();
    for (const c of CHAPTERS) expect(modules.some((m) => chapterForModule(m) === c.id) || c.modules.length > 0).toBe(true);
  });
  it('every chapter offers Explore in workspace and references', () => {
    const chs = Object.entries(learnFiles).filter(([f]) => /chapters\/\w+\.tsx$/.test(f));
    expect(chs.length).toBe(CHAPTERS.length);
    for (const [f, s] of chs) {
      expect(s.includes('<ExploreButton'), f).toBe(true);
      expect(s.includes('<References'), f).toBe(true);
      expect(s.includes('AtLevel') || s.includes('MoreAt'), `${f} levels`).toBe(true);
    }
  });
});

describe('guided tour', () => {
  const mk = () => {
    const st = { A: defaultConfig('A'), B: defaultConfig('B') } as Record<'A' | 'B', OpticalConfig>;
    st.A.classical.W131 = 0.3; // something the first step must reset
    const api: TourApi = {
      get: () => st,
      update: (fn, id) => { const c = structuredClone(st[id ?? 'A']); fn(c); st[id ?? 'A'] = c; },
      replace: (cfg, id) => { st[id] = structuredClone(cfg); },
    };
    return { st, api };
  };
  it('has ten steps, each explaining what, why and what to expect', () => {
    expect(TOUR_STEPS.length).toBe(10);
    for (const s of TOUR_STEPS) { expect(s.what.length).toBeGreaterThan(20); expect(s.why.length).toBeGreaterThan(20); expect(s.expect.length).toBeGreaterThan(5); if (s.todo) { expect(s.check).toBeTruthy(); expect(s.doIt).toBeTruthy(); expect(s.because.length).toBeGreaterThan(20); } }
  });
  it('requires each interaction and is satisfied by its "do it for me" action', () => {
    const { st, api } = mk();
    for (const s of TOUR_STEPS) {
      s.enter?.(api);
      if (s.check) {
        expect(s.check(st.A), `${s.id} already satisfied before interaction`).toBe(false);
        s.doIt!(api);
        expect(s.check(st.A), `${s.id} after doIt`).toBe(true);
      }
    }
    // end state: stopped down, physical aperture mode, B holds the f/4 balanced lens
    expect(st.A.apertureMode).toBe('physical');
    expect(st.A.system.apertureValue).toBe(8);
    expect(st.B.classical.W020).toBeCloseTo(-st.B.classical.W040);
    expect(st.A.classical.W131).toBe(0);
  });
});

describe('Seidel table and numbering', () => {
  it('matches the classical classification', () => {
    const want: Record<string, number[]> = { W040: [0, 4, 4, 3, 4], W131: [1, 3, 4, 3, 3], W222: [2, 2, 4, 3, 2], W220: [2, 2, 4, 3, 2], W311: [3, 1, 4, 3, 1] };
    const rows = seidelRows();
    expect(rows.map((r) => r.key)).toEqual(Object.keys(want));
    for (const r of rows) expect([r.fieldPower, r.pupilPower, r.degree, r.rayOrder, r.highestZernikeN], r.key).toEqual(want[r.key]);
  });
  it('translates between numbering systems', () => {
    expect(numberingOf(4, 0)).toMatchObject({ osa: 12, noll: 11, fringe: 9 });
    expect(numberingOf(2, -2)).toMatchObject({ osa: 3, noll: 5 });
    expect(numberingOf(3, 2)).toBeNull();
    expect(modesInRow(4)).toEqual([-4, -2, 0, 2, 4]);
  });
});

describe('telecentricity', () => {
  it('a stop at the back focal point makes size independent of object distance', async () => {
    const T = await import('../src/learn/telecentric');
    const s = T.imageDist(110);
    expect(T.sizeRatio(T.TF, s)).toBeCloseTo(1, 9);
    expect(T.sizeRatio(0, s)).toBeLessThan(0.8);
    expect(T.sizeRatio(1.18 * T.TF, s)).toBeGreaterThan(1);
    expect(T.entrancePupil(T.TF)).toBe(Infinity);
    expect(T.entrancePupil(1.18 * T.TF)).toBeLessThan(-170); // in front of the far object
  });
  it('a stop at the front focal point makes size independent of sensor position', async () => {
    const T = await import('../src/learn/telecentric');
    const a = T.heightAt(110, 20, -T.TF, 0, 120), b = T.heightAt(110, 20, -T.TF, 0, 160);
    expect(a).toBeCloseTo(b, 9);
    expect(T.exitPupil(-T.TF)).toBe(Infinity);
    expect(T.heightAt(110, 20, 0, 0, 120)).not.toBeCloseTo(T.heightAt(110, 20, 0, 0, 160), 3);
  });
  it('rays through the stop edge focus at the paraxial image', async () => {
    const T = await import('../src/learn/telecentric');
    const x = T.imageDist(110);
    for (const p of [0, 30, T.TF, -T.TF]) expect(T.heightAt(110, 20, p, 7, x)).toBeCloseTo(T.heightAt(110, 20, p, -7, x), 6);
  });
});

describe('which f, which D; Zernike gallery', () => {
  it('EFL comes from the rear principal plane, not the glass', async () => {
    const F = await import('../src/learn/fnumber');
    const thin = F.traceLayout(F.LAYOUTS.thin, 9);
    expect(thin.efl).toBeCloseTo(100, 9); expect(thin.bfd).toBeCloseTo(100, 9); expect(thin.N).toBeCloseTo(100 / 18, 9);
    const tele = F.traceLayout(F.LAYOUTS.telephoto, 9);
    expect(tele.efl).toBeCloseTo(160, 6); expect(tele.xP).toBeLessThan(0); expect(tele.bfd).toBeLessThan(tele.efl);
    const retro = F.traceLayout(F.LAYOUTS.retrofocus, 9);
    expect(retro.efl).toBeCloseTo(60, 6); expect(retro.bfd).toBeGreaterThan(retro.efl);
    // two-lens formula
    const { f1, f2, d } = F.LAYOUTS.telephoto;
    expect(1 / tele.efl).toBeCloseTo(1 / f1 + 1 / f2 - d / (f1 * f2), 9);
    // the entrance pupil, not the stop, sets N
    expect(tele.dEP).toBeGreaterThan(18); expect(retro.dEP).toBeLessThan(18);
  });
  it('every gallery mode follows Maréchal at small amplitude; tilt does not blur', async () => {
    const G = await import('../src/learn/zernikeGallery');
    for (const md of G.MODES.filter((q) => q.n > 1)) expect(G.modePSF(md.n, md.m, 0.05).strehl).toBeCloseTo(Math.exp(-((2 * Math.PI * 0.05) ** 2)), 1);
    expect(G.modePSF(1, 1, 0.3).strehl).toBeGreaterThan(0.9);
    expect(G.modePSF(4, 0, 0).strehl).toBeCloseTo(1, 6);
  });
});

describe('two-photon laser lab', () => {
  it('excitation scales as P²/(τ f²), saturates, and dispersion broadens short pulses most', async () => {
    const T = await import('../src/learn/micro/twophoton');
    const p1 = T.pPerPulse(0.01, 80e6, 100e-15);
    expect(T.pPerPulse(0.02, 80e6, 100e-15) / p1).toBeCloseTo(4, 9);
    expect(T.pPerPulse(0.01, 40e6, 100e-15) / p1).toBeCloseTo(4, 9);
    expect(T.pPerPulse(0.01, 80e6, 50e-15) / p1).toBeCloseTo(2, 9);
    expect(p1).toBeGreaterThan(0.03); expect(p1).toBeLessThan(0.3); // ~10 mW at 80 MHz is near saturation
    expect(T.steadyState(100, 1000).excited).toBeCloseTo(1, 6);
    expect(T.broadenedFs(50, 8000)).toBeGreaterThan(T.broadenedFs(200, 8000));
    expect(T.broadenedFs(100, 0)).toBe(100);
    expect(T.bandwidthNm(100)).toBeCloseTo(12.4, 0);
  });
  it('signal per pixel: linear in dwell, lower rep rate helps until saturation', async () => {
    const T = await import('../src/learn/micro/twophoton');
    const base = { powerMw: 30, repMHz: 80, tauFs: 100, gddFs2: 8000, precomp: true, dwellUs: 1, depthUm: 200 };
    const a = T.simulate(base), b = T.simulate({ ...base, dwellUs: 2 });
    expect(b.signal / a.signal).toBeCloseTo(2, 9);
    expect(T.simulate({ ...base, repMHz: 40 }).signal).toBeGreaterThan(a.signal);
    expect(T.simulate({ ...base, repMHz: 4 }).excited).toBeGreaterThan(0.99);
    expect(T.simulate({ ...base, precomp: false }).signal).toBeLessThan(a.signal);
  });
});

describe('pulse animation physics', () => {
  it('chirped Gaussian: width matches the broadening formula, energy is conserved, red leads for positive GDD', async () => {
    const A = await import('../src/learn/micro/pulseanim');
    const T = await import('../src/learn/micro/twophoton');
    const energy = (phi2: number) => { let s = 0; for (let t = -4000; t <= 4000; t += 0.5) s += A.chirpedField(t, 50, phi2).amp ** 2 * 0.5; return s; };
    expect(energy(8000) / energy(0)).toBeCloseTo(1, 3);
    const f = A.chirpedField(0, 50, 8000);
    expect(f.T * 2 * Math.sqrt(Math.LN2)).toBeCloseTo(T.broadenedFs(50, 8000), 6);
    expect(f.amp ** 2).toBeCloseTo(50 / T.broadenedFs(50, 8000), 6); // peak power ∝ 1/τ
    expect(A.chirpedField(-100, 50, 8000).dOmega).toBeLessThan(0); // leading edge (t < 0) is red
    expect(A.chirpedField(-100, 50, -8000).dOmega).toBeGreaterThan(0);
  });
});

describe('optical path, specifications and sensors', () => {
  it('optical path: slab delay, GRIN refocus with equal optical paths, PV/RMS of Zernike modes', async () => {
    const { slabDelayWaves, traceGrin, wavefrontStats, pvOverRms } = await import('../src/learn/opl');
    expect(slabDelayWaves(1.5, 1.1, 0.55)).toBeCloseTo(1, 6);
    const g = 0.314, z = Math.PI / g, s = { profile: 'parabolic' as const, n0: 1.6, g };
    const ends = [0.05, 0.15, 0.24].map((a) => traceGrin(s, 0, a, z, 2000).at(-1)!);
    for (const e of ends) expect(Math.abs(e.y)).toBeLessThan(0.02); // back on the axis after a half pitch
    const opl = ends.map((e) => e.opl);
    expect(Math.max(...opl) - Math.min(...opl)).toBeLessThan(2e-3 * opl[0]); // Fermat: (nearly) equal optical paths
    expect(pvOverRms(2, 0)).toBeCloseTo(2 * Math.sqrt(3), 1);
    expect(wavefrontStats(() => 1, 'piston').rms).toBeLessThan(1e-9);
  });
  it('field of view, depth of field and exposure follow the thin-lens formulas', async () => {
    const L = await import('../src/learn/lensMath');
    expect(L.angleOfView(36, 50)).toBeCloseTo(39.6, 1);
    expect(L.cropFactor(L.SENSOR_FORMATS.find((f) => f.id === 'one')!)).toBeCloseTo(2.73, 1);
    expect(L.objectDistanceFor(100, 1)).toBeCloseTo(2 * L.objectDistanceFor(50, 1), 9); // same framing, 2f → 2× distance
    const d = L.depthOfField(50, 8, 0.029, 3000);
    expect(L.blurDiameter(50, 8, 3000, d.near)).toBeCloseTo(0.029, 6);
    expect(L.blurDiameter(50, 8, 3000, d.far)).toBeCloseTo(0.029, 6);
    const H = L.hyperfocal(50, 8, 0.029);
    expect(L.depthOfField(50, 8, 0.029, H).far).toBe(Infinity);
    expect(L.depthOfField(50, 8, 0.029, H).near).toBeCloseTo(H / 2, 0);
    expect(L.relativeExposure(16, 1 / 125, 100, 15)).toBeCloseTo(1, 1); // sunny 16
    expect(L.relativeExposure(2.8, 1 / 125, 100, 15) / L.relativeExposure(4, 1 / 125, 100, 15)).toBeCloseTo(2, 1);
  });
  it('objective table: Nyquist pixel and image-side f-number', async () => {
    const { objectiveSpecs } = await import('../src/learn/specs');
    const s = objectiveSpecs(60, 1.4, 1.515);
    expect(s.nyquist * 1000).toBeCloseTo(92.9, 0);
    expect(s.Nw).toBeCloseTo(60 / 2.8, 6);
  });
  it('sensors: aliasing, SNR regimes and dynamic range', async () => {
    const S = await import('../src/learn/sensor');
    expect(S.aliasOf(0.7, 1)).toBeCloseTo(0.3, 9);
    expect(S.aliasOf(0.3, 1)).toBeCloseTo(0.3, 9);
    expect(S.pixelSnr(1e6, 1, 1)).toBeCloseTo(1000, 0); // shot-noise limited
    expect(S.pixelSnr(1, 1, 10)).toBeCloseTo(1 / Math.sqrt(101), 6); // read-noise limited
    expect(S.dynamicRange(30000, 1.5).stops).toBeCloseTo(14.29, 2);
    expect(S.pixelMtf(5, 0.2)).toBeCloseTo(0, 9); // first zero of the pixel sinc at 1/p
  });
  it('correction: bending, achromat and homogenizers', async () => {
    const C = await import('../src/learn/correction');
    const n = 1.5, b = C.bestFormB(n, -1);
    expect(b).toBeCloseTo(2 * (n * n - 1) / (n + 2), 9);
    expect(C.thinLensSeidel(n, b, -1).sI).toBeLessThan(C.thinLensSeidel(n, b + 0.1, -1).sI);
    expect(C.thinLensSeidel(n, C.zeroComaB(n, -1), -1).sII).toBeCloseTo(0, 9);
    expect(C.sellmeier('bk7', 0.5876)).toBeCloseTo(1.5168, 4);
    expect(C.abbe('bk7')).toBeCloseTo(64.17, 0);
    const cf = C.chromaticFocus(100);
    expect(Math.abs(cf.doublet(0.4861) - cf.doublet(0.6563))).toBeLessThan(1e-6); // F and C share a focus
    expect(Math.abs(cf.singlet(0.4861) - cf.singlet(0.6563))).toBeCloseTo(100 / C.abbe('bk7'), 1);
    const H = await import('../src/learn/micro/homogenizer');
    const p = { diffAngle: 5, rodLen: 6, lenslets: 12, average: true };
    expect(H.uniformity(H.homogenize('led', 'mla', p).out)).toBeGreaterThan(0.95);
    expect(H.uniformity(H.homogenize('led', 'rod', p).out)).toBeGreaterThan(0.8);
    expect(H.uniformity(H.homogenize('laser', 'none', p).out)).toBeLessThan(0.2);
    const { circleOverlap } = await import('../src/learn/micro/infinity');
    expect(circleOverlap(15, 5, 0)).toBe(1);
    expect(circleOverlap(15, 5, 25)).toBe(0);
    expect(circleOverlap(15, 5, 15)).toBeGreaterThan(0.3);
  });
});

describe('pupil builder', () => {
  it('images the stop into the entrance and exit pupils; marginal and chief rays pass their edge and center', async () => {
    const { solvePupils, rayHeight, PB_DEFAULT, PB_PRESETS } = await import('../src/learn/pupilBuilder');
    const s = PB_DEFAULT;
    const p = solvePupils(s);
    expect(p.stop.id).toBe('stop');
    // stop 22.5 mm behind a 60 mm lens: virtual entrance pupil at 36 mm, 1.6× the stop
    expect(p.ep.x).toBeCloseTo(36, 6);
    expect(p.ep.r).toBeCloseTo(9.6, 6);
    // the incoming marginal ray, extended, meets the edge of the entrance pupil
    expect(p.uM * (p.ep.x - s.xo)).toBeCloseTo(p.ep.r, 6);
    // the incoming chief ray, extended, crosses the axis at the entrance pupil, and really crosses it at the stop
    expect(s.ho + p.uC * (p.ep.x - s.xo)).toBeCloseTo(0, 6);
    expect(rayHeight(s, s.ho, p.uC, s.xs)).toBeCloseTo(0, 9);
    // the outgoing chief ray, extended back, crosses the axis at the exit pupil
    const yL2 = rayHeight(s, s.ho, p.uC, s.l2.x);
    expect(yL2 + p.uCOut * (p.xp.x - s.l2.x)).toBeCloseTo(0, 6);
    // a small lens rim becomes the stop; then the entrance pupil is that rim
    const r = solvePupils(PB_PRESETS.rim.scene);
    expect(r.stop.id).toBe('l1');
    expect(r.ep.x).toBeCloseTo(0, 9);
    expect(r.ep.r).toBeCloseTo(6, 9);
    // a stop at the focal points of a 4f system puts both pupils at infinity (bi-telecentric)
    const t = solvePupils(PB_PRESETS.tele.scene);
    expect(t.ep.inf && t.xp.inf).toBe(true);
    expect(Math.abs(t.uC)).toBeLessThan(1e-9);
    expect(Math.abs(t.uCOut)).toBeLessThan(1e-9);
  });
});

describe('optics games', () => {
  it('blur rounds contain the answer among the options; rotation keeps the RMS', async () => {
    const { makeBlurRound, blurW, rmsOf, seeded } = await import('../src/learn/games/logic');
    const r = seeded(7);
    for (const lv of [0, 1, 2] as const) for (let i = 0; i < 20; i++) {
      const b = makeBlurRound(lv, r);
      expect(b.answer.length).toBe(lv === 2 ? 2 : 1);
      b.answer.forEach((a) => expect(b.options).toContain(a));
      if (lv < 2) expect(rmsOf(blurW(b.terms))).toBeCloseTo(Math.abs(b.terms[0].c), 2);
    }
    // a mode that is often missed is drawn more often
    const w = { coma: 30 };
    let coma = 0;
    for (let i = 0; i < 200; i++) if (makeBlurRound(0, r, w).answer[0] === 'coma') coma++;
    expect(coma).toBeGreaterThan(100);
  });

  it('stop scenes have a clear stop and pupils on the drawing; position points', async () => {
    const { makeStopScene, positionPoints, seeded } = await import('../src/learn/games/logic');
    const { solvePupils, PB_X_RANGE } = await import('../src/learn/pupilBuilder');
    const r = seeded(11);
    for (const lv of [0, 1, 2] as const) for (let i = 0; i < 25; i++) {
      const p = solvePupils(makeStopScene(lv, r));
      const k = p.limits.map((q) => q.k).sort((a, b) => a - b);
      expect(k[1] / k[0]).toBeGreaterThanOrEqual(1.25);
      if (lv >= 1) { expect(p.ep.inf).toBe(false); expect(p.ep.x).toBeGreaterThan(PB_X_RANGE[0]); expect(p.ep.x).toBeLessThan(PB_X_RANGE[1]); }
    }
    expect(positionPoints(10, 12)).toBe(100);
    expect(positionPoints(0, 40)).toBe(0);
  });

  it('focus: pure defocus peaks at the paraxial focus; with spherical aberration the best focus is the balanced one', async () => {
    const { focusCurve, focusLandmarks, FOCUS_K } = await import('../src/learn/games/logic');
    const base = { k: FOCUS_K, z0: 8, w222: 0, shots: 5, zMin: -60, zMax: 60 };
    const d = focusCurve({ ...base, w040: 0 });
    expect(d.zBest).toBeCloseTo(8, 1);
    expect(d.sBest).toBeCloseTo(1, 6);
    const s = { ...base, w040: 0.5 };
    const c = focusCurve(s), m = focusLandmarks(s);
    expect(Math.abs(c.zBest - m.minRms)).toBeLessThan(0.5);
    expect(Math.abs(c.zBest - m.paraxial)).toBeGreaterThan(5);
  });

  it('photon budget: low NA cannot resolve, a good setup wins, too much light bleaches', async () => {
    const { photonResult } = await import('../src/learn/games/logic');
    expect(photonResult(1, { obj: '10x', cam: 'scmos', tMs: 100, power: 1 }).resolved).toBe(false);
    const good = photonResult(1, { obj: '60x', cam: 'scmos', tMs: 50, power: 1 });
    expect(good.resolved && good.survives).toBe(true);
    expect(good.score).toBeGreaterThan(800);
    expect(photonResult(1, { obj: '60x', cam: 'scmos', tMs: 1000, power: 1 }).survives).toBe(false);
    // the EMCCD's large pixels undersample 0.25 µm at 60×, even with plenty of light
    expect(photonResult(2, { obj: '60x', cam: 'emccd', tMs: 1000, power: 0.3 }).resolved).toBe(false);
    // test pictures spend the budget too
    expect(photonResult(1, { obj: '60x', cam: 'scmos', tMs: 50, power: 1 }, 0.7).survives).toBe(false);
  });
});

describe('sections, quizzes, look-alikes and search', () => {
  const file = (id: string) => { const name = indexSrc.match(new RegExp(`id: '${id}'[\\s\\S]*?import\\('\\./(\\w+)'\\)`))![1]; return learnFiles[`../src/learn/chapters/${name}.tsx`]; };
  it('the section index matches the chapter files, in order', () => {
    for (const c of CHAPTERS) {
      const src = file(c.id) + (c.id === 'sensors' ? learnFiles['../src/learn/sensorTypes.tsx'] : ''), blocks = src.match(/<LessonBlock [^\n]*/g)!;
      const ids = blocks.map((b) => b.match(/ id="([^"]+)"/)?.[1]);
      expect(SECTIONS[c.id].map(([s]) => s), c.id).toEqual(ids);
      const plain = (s: string) => s.replace(/['’]/g, '’').replace(/&amp;/g, '&');
      SECTIONS[c.id].forEach(([s, t], i) => expect(plain(blocks[i]), `${c.id}#${s}`).toContain(plain(t)));
      expect(new Set(ids).size, `${c.id}: section ids are unique`).toBe(ids.length);
    }
  });
  it('every chapter has questions: a quiz with distinct answers, or its own list', () => {
    for (const c of CHAPTERS) {
      if (!QUIZ[c.id]) { expect(file(c.id), c.id).toContain('<CheckYourself'); continue; }
      expect(QUIZ[c.id].length, c.id).toBe(3);
      for (const q of QUIZ[c.id]) { expect(new Set(q.a).size, q.q).toBe(3); expect(q.why.length).toBeGreaterThan(20); }
    }
    for (const id of Object.keys(QUIZ)) expect(chapterById(id), id).toBeTruthy();
  });
  it('every glossary term with a section points to a section of its own chapter', () => {
    for (const t of Object.keys(TERM_SECTION)) expect(termSection(t, glossaryById(t)?.chapter), `${t} (${glossaryById(t)?.chapter})`).toBe(TERM_SECTION[t]);
  });
  it('every look-alike set is complete and its links exist', () => {
    expect(new Set(LOOKALIKES.map((l) => l.id)).size).toBe(LOOKALIKES.length);
    for (const l of LOOKALIKES) {
      expect(TOPICS).toContain(l.topic);
      for (const it of l.items) if (it.term) expect(glossaryById(it.term), `${l.id} → ${it.term}`).toBeTruthy();
      for (const r of l.rows) expect(r.length, `${l.id}: ${r[0]}`).toBe(l.items.length + 1);
      for (const [c, s] of l.see) { expect(SECTIONS[c], `${l.id} → ${c}`).toBeTruthy(); if (s) expect(SECTIONS[c].some(([x]) => x === s), `${l.id} → ${c}#${s}`).toBe(true); }
    }
  });
  it('every common question belongs to exactly one topic', () => {
    expect(CONFUSION_TOPICS.flatMap(([, ids]) => ids).sort()).toEqual(CONFUSIONS.map((c) => c.id).sort());
  });
  it('search finds chapters, sections, terms and comparisons, with or without accents', () => {
    const kinds = (q: string) => search(q).map((h) => h.kind);
    expect(search('étendue')[0].title).toMatch(/tendue/); expect(search('etendue')[0].title).toMatch(/tendue/);
    expect(kinds('polarization')).toEqual(expect.arrayContaining(['Chapter', 'Section', 'Glossary', 'Easily confused']));
    expect(search('strehl')[0].title).toMatch(/Strehl/); expect(search('zzzz')).toEqual([]); expect(search('  ')).toEqual([]);
    expect(search('EFL').map((h) => h.title).join()).toMatch(/Effective focal length/);
  });
});
