/**
 * Building blocks shared by lessons, help and the glossary.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useStore, type ModuleId } from '../state/store';
import { defaultConfig, type OpticalConfig } from '../engine/config';
import { useLearn, levelRank, type Level } from './learnStore';
import { Kind } from '../ui/controls';
import { chapterById } from './chapters';

/** Content shown only at or above a depth level. */
export function AtLevel({ min, children }: { min: Level; children: ReactNode }) {
  const level = useLearn((s) => s.level);
  // a hidden marker keeps count of what this depth hides, so the level switch can report it
  if (levelRank(level) < levelRank(min)) return <span className="at-level-stub" data-level={min} hidden />;
  return (
    <div className={`at-level at-${min}`} data-level={min}>
      <span className="at-level-tag">{min === 'math' ? 'Mathematics' : 'Advanced'}</span>
      {children}
    </div>
  );
}

/** Hint that more is available at a deeper level. */
export function MoreAt({ level, what }: { level: Level; what: string }) {
  const cur = useLearn((s) => s.level);
  const setLevel = useLearn((s) => s.setLevel);
  if (levelRank(cur) >= levelRank(level)) return null;
  return <button className="more-at" onClick={() => setLevel(level)}>{level === 'math' ? 'Mathematics' : 'Advanced'}: {what} →</button>;
}

export function Callout({ kind = 'note', title, children }: { kind?: 'note' | 'key' | 'misconception' | 'caution'; title?: ReactNode; children: ReactNode }) {
  const t = kind === 'misconception' && typeof title === 'string' && !/^Common misconception| not |≠/.test(title) ? <>Common misconception: {title.startsWith('“') ? title : `“${title}”`}</> : title ?? { note: 'Note', key: 'Key idea', misconception: 'Common misconception', caution: 'Limitation' }[kind];
  return <div className={`callout callout-${kind}`}><div className="callout-title">{t}</div><div>{children}</div></div>;
}

/** A button that flows with the text and can wrap over two lines, which a real <button> cannot. */
function InlineButton({ onPress, className, children, ...rest }: { onPress: () => void; className: string; children: ReactNode; 'data-term-link'?: string }) {
  return <span role="button" tabIndex={0} className={className} {...rest} onClick={(e) => { e.stopPropagation(); onPress(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onPress(); } }}>{children}</span>;
}

/** A clickable scientific term that opens its glossary entry in the help drawer. */
export function T({ id, children }: { id: string; children?: ReactNode }) {
  const open = useLearn((s) => s.openDrawer);
  return <InlineButton className="term" data-term-link={id} onPress={() => open({ kind: 'term', id })}>{children ?? id}</InlineButton>;
}

/** A link to another chapter by id; the label shows its current number, so reordering chapters never breaks the text. */
export function ChapterRef({ id, children }: { id: string; children?: ReactNode }) {
  const go = useLearn((s) => s.go);
  const setModule = useStore((s) => s.setModule);
  const close = useLearn((s) => s.openDrawer);
  const c = chapterById(id);
  if (!c) return <>{children}</>;
  return <InlineButton className="linkbtn" onPress={() => { go({ kind: 'chapter', id }); setModule('learn'); close(null); }}>{children ?? `Chapter ${c.num}: ${c.title}`}</InlineButton>;
}

/** Section of a lesson with an optional label of what kind of result it shows. */
export function LessonBlock({ title, kind, children, id }: { title: ReactNode; kind?: 'exact' | 'approx' | 'illustrative' | 'numerical'; children: ReactNode; id?: string }) {
  return (
    <section className="lesson-block" id={id}>
      <h3>{title}{kind && <Kind k={kind} />}</h3>
      {children}
    </section>
  );
}

export type Preset = (A: OpticalConfig, B: OpticalConfig) => void;

/** Apply a preset to configurations A and B (remembering the previous ones) and open a module. */
export function useExplore() {
  const replace = useStore((s) => s.replace);
  const setModule = useStore((s) => s.setModule);
  const setActive = useStore((s) => s.setActive);
  const setRestore = useLearn((s) => s.setRestore);
  return (preset: Preset, module: ModuleId = 'workspace', label = 'lesson configuration') => {
    const configs = useStore.getState().configs;
    setRestore({ label, configs: structuredClone(configs) });
    const A = defaultConfig('A'), B = defaultConfig('B');
    preset(A, B);
    replace(A, 'A'); replace(B, 'B'); setActive('A'); setModule(module);
  };
}

export function ExploreButton({ preset, module = 'workspace', label = 'Explore in Workspace', what }: { preset: Preset; module?: ModuleId; label?: string; what?: string }) {
  const explore = useExplore();
  return <button className="btn explore" onClick={() => explore(preset, module, what ?? 'lesson configuration')} title="Opens the scientific workspace with this lesson's optical configuration loaded (your current configurations can be restored)">{label} ↗</button>;
}

/** Memoized lesson configuration built from the defaults. */
export function useLessonConfig(build: (c: OpticalConfig) => void, deps: unknown[]): OpticalConfig {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => { const c = defaultConfig('lesson'); build(c); return c; }, deps);
}

export function References({ items }: { items: string[] }) {
  return (
    <div className="refs">
      <div className="refs-title">References</div>
      <ol>{items.map((r, i) => <li key={i}>{r}</li>)}</ol>
    </div>
  );
}

/** Step-by-step navigator used for pipelines and progressive constructions. */
export function Stepper({ steps, children, initial = 0 }: { steps: string[]; children: (i: number) => ReactNode; initial?: number }) {
  const [i, setI] = useState(initial);
  return (
    <div className="stepper">
      <div className="stepper-bar" role="tablist">
        {steps.map((s, k) => (
          <button key={k} role="tab" aria-selected={k === i} className={`stepper-step ${k === i ? 'on' : ''} ${k < i ? 'done' : ''}`} onClick={() => setI(k)}>
            <span className="n">{k + 1}</span>{s}
          </button>
        ))}
      </div>
      <div className="stepper-body">{children(i)}</div>
      <div className="row tight">
        <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>← Previous</button>
        <button className="btn primary" disabled={i === steps.length - 1} onClick={() => setI(i + 1)}>Next: {steps[i + 1] ?? 'done'} →</button>
      </div>
    </div>
  );
}

export const REFS = {
  hecht: 'E. Hecht, Optics, 5th ed., Pearson (2017).',
  saleh: 'B. E. A. Saleh and M. C. Teich, Fundamentals of Photonics, 3rd ed., Wiley (2019).',
  siegman: 'A. E. Siegman, Lasers, University Science Books (1986), ch. 16–17.',
  malacara: 'D. Malacara (ed.), Optical Shop Testing, 3rd ed., Wiley (2007).',
  platt: 'B. C. Platt and R. Shack, "History and principles of Shack–Hartmann wavefront sensing," J. Refract. Surg. 17, S573–S577 (2001).',
  suiter: 'H. R. Suiter, Star Testing Astronomical Telescopes, 2nd ed., Willmann-Bell (2009).',
  usaf: 'MIL-STD-150A, Photographic Lenses, U.S. Department of Defense (1959): the 1951 USAF resolution target.',
  starMtf: 'C. Loebich, D. Wueller, B. Klingen and A. Jaeger, "Digital camera resolution measurement using sinusoidal Siemens stars," Proc. SPIE 6502, 65020N (2007).',
  richardson: 'T. M. Richardson, "Test slides: diatoms to divisions — what are you looking at?," Proc. R. Microsc. Soc. 33, 3–9 (1998); U.S. Patent 6,381,013 (2002).',
  iso17850: 'ISO 17850, Photography — Digital cameras — Geometric distortion (GD) measurements.',
  iso12233: 'ISO 12233, Photography — Electronic still picture imaging — Resolution and spatial frequency responses.',
  iso11146: 'ISO 11146-1, Lasers and laser-related equipment — Test methods for laser beam widths, divergence angles and beam propagation ratios.',
  goldstein: 'D. H. Goldstein, Polarized Light, 3rd ed., CRC Press (2011).',
  boyd: 'R. W. Boyd, Radiometry and the Detection of Optical Radiation, Wiley (1983).',
  hubbleFailure: 'L. Allen et al., The Hubble Space Telescope Optical Systems Failure Report, NASA TM-103443 (1990).',
  wilsonTelescope: 'R. N. Wilson, Reflecting Telescope Optics I: Basic Design Theory and its Historical Development, 2nd ed., Springer (2004).',
  korsch: 'D. Korsch, "Closed form solution for three-mirror telescopes, corrected for spherical aberration, coma, astigmatism, and field curvature," Appl. Opt. 11, 2986–2987 (1972); D. Korsch, Reflective Optics, Academic Press (1991).',
  lightsey: 'P. A. Lightsey et al., "James Webb Space Telescope: large deployable cryogenic telescope in space," Opt. Eng. 51, 011003 (2012).',
  acton: 'D. S. Acton et al., "Wavefront sensing and controls for the James Webb Space Telescope," Proc. SPIE 8442, 84422H (2012).',
  rigby: 'J. Rigby et al., "The science performance of JWST as characterized in commissioning," Publ. Astron. Soc. Pac. 135, 048001 (2023).',
  roman: 'D. Spergel et al., "Wide-Field InfrarRed Survey Telescope–Astrophysics Focused Telescope Assets WFIRST-AFTA 2015 Report," arXiv:1503.03757 (2015).',
  massey: 'R. Massey et al., "Origins of weak lensing systematics, and requirements on future instrumentation (or knowledge of instrumentation)," Mon. Not. R. Astron. Soc. 429, 661–678 (2013).',
  malbet: 'F. Malbet, J. W. Yu and M. Shao, "High-dynamic-range imaging using a deformable mirror for space coronography," Publ. Astron. Soc. Pac. 107, 386–398 (1995).',
  traub: 'W. A. Traub and B. R. Oppenheimer, "Direct imaging of exoplanets," in Exoplanets, S. Seager, ed., University of Arizona Press (2010).',
  holst: 'G. C. Holst and T. S. Lomheim, CMOS/CCD Sensors and Camera Systems, 2nd ed., SPIE Press (2011).',
  shannon: 'C. E. Shannon, "Communication in the presence of noise," Proc. IRE 37, 10–21 (1949).',
  inoue: 'S. Inoué and K. R. Spring, Video Microscopy: The Fundamentals, 2nd ed., Plenum Press (1997).',
  kingslake: 'R. Kingslake and R. B. Johnson, Lens Design Fundamentals, 2nd ed., Academic Press (2010).',
  ray: 'S. F. Ray, Applied Photographic Optics, 3rd ed., Focal Press (2002).',
  voelkel: 'R. Voelkel and K. J. Weible, "Laser beam homogenizing: limitations and constraints," Proc. SPIE 7102, 71020J (2008).',
  born: 'M. Born and E. Wolf, Principles of Optics, 7th ed., Cambridge University Press (1999), ch. 3, 5, 8, 9.',
  goodman: 'J. W. Goodman, Introduction to Fourier Optics, 4th ed., W. H. Freeman (2017), ch. 6–7.',
  mahajan: 'V. N. Mahajan, Optical Imaging and Aberrations, Part I: Ray Geometrical Optics and Part II: Wave Diffraction Optics, SPIE Press (1998, 2011).',
  welford: 'W. T. Welford, Aberrations of Optical Systems, Adam Hilger (1986).',
  hopkins: 'H. H. Hopkins, Wave Theory of Aberrations, Clarendon Press, Oxford (1950).',
  wyant: 'J. C. Wyant and K. Creath, "Basic wavefront aberration theory for optical metrology," in Applied Optics and Optical Engineering, Vol. XI, Academic Press (1992), ch. 1.',
  noll: 'R. J. Noll, "Zernike polynomials and atmospheric turbulence," J. Opt. Soc. Am. 66, 207–211 (1976).',
  ansi: 'ANSI Z80.28-2017, Ophthalmics — Methods of reporting optical aberrations of eyes (OSA/ANSI Zernike indexing).',
  thibos: 'L. N. Thibos, R. A. Applegate, J. T. Schwiegerling, R. Webb, "Standards for reporting the optical aberrations of eyes," J. Refract. Surg. 18, S652–S660 (2002).',
  mahajanAnnular: 'V. N. Mahajan, "Zernike annular polynomials for imaging systems with annular pupils," J. Opt. Soc. Am. 71, 75–85 (1981).',
  smith: 'W. J. Smith, Modern Optical Engineering, 4th ed., McGraw-Hill (2008), ch. 2–4, 11.',
  sasian: 'J. Sasián, Introduction to Aberrations in Optical Imaging Systems, Cambridge University Press (2013).',
  boreman: 'G. D. Boreman, Modulation Transfer Function in Optical and Electro-Optical Systems, SPIE Press (2001).',
  marechal: 'A. Maréchal, "Étude des effets combinés de la diffraction et des aberrations géométriques sur l\'image d\'un point lumineux," Rev. Opt. 26, 257 (1947); see also Born & Wolf §9.3.',
  richards: 'B. Richards and E. Wolf, "Electromagnetic diffraction in optical systems II," Proc. R. Soc. Lond. A 253, 358–379 (1959).',
  fienup: 'J. R. Fienup, "Phase retrieval algorithms: a comparison," Appl. Opt. 21, 2758–2769 (1982); R. A. Gonsalves, "Phase retrieval and diversity in adaptive optics," Opt. Eng. 21, 829 (1982).',
  pawley: 'J. B. Pawley (ed.), Handbook of Biological Confocal Microscopy, 3rd ed., Springer (2006).',
  lakowicz: 'J. R. Lakowicz, Principles of Fluorescence Spectroscopy, 3rd ed., Springer (2006), ch. 13–14 (energy transfer).',
  denk: 'W. Denk, J. H. Strickler and W. W. Webb, "Two-photon laser scanning fluorescence microscopy," Science 248, 73–76 (1990); C. Xu and W. W. Webb, "Measurement of two-photon excitation cross sections," J. Opt. Soc. Am. B 13, 481–491 (1996).',
  axelrod: 'D. Axelrod, "Cell-substrate contacts illuminated by total internal reflection fluorescence," J. Cell Biol. 89, 141–145 (1981).',
  huisken: 'J. Huisken, J. Swoger, F. Del Bene, J. Wittbrodt and E. H. K. Stelzer, "Optical sectioning deep inside live embryos by selective plane illumination microscopy," Science 305, 1007–1009 (2004).',
  forster: 'T. Förster, "Zwischenmolekulare Energiewanderung und Fluoreszenz," Ann. Phys. 437, 55–75 (1948).',
  hell: 'S. W. Hell and J. Wichmann, "Breaking the diffraction resolution limit by stimulated emission: STED fluorescence microscopy," Opt. Lett. 19, 780–782 (1994).',
  smlm: 'E. Betzig et al., "Imaging intracellular fluorescent proteins at nanometer resolution," Science 313, 1642–1645 (2006); M. J. Rust, M. Bates and X. Zhuang, "Sub-diffraction-limit imaging by stochastic optical reconstruction microscopy (STORM)," Nat. Methods 3, 793–796 (2006); R. E. Thompson, D. R. Larson and W. W. Webb, Biophys. J. 82, 2775 (2002).',
  sim: 'M. G. L. Gustafsson, "Surpassing the lateral resolution limit by a factor of two using structured illumination microscopy," J. Microsc. 198, 82–87 (2000).',
  exm: 'F. Chen, P. W. Tillberg and E. S. Boyden, "Expansion microscopy," Science 347, 543–548 (2015).',
  miniscope: 'K. K. Ghosh et al., "Miniaturized integration of a fluorescence microscope," Nat. Methods 8, 871–878 (2011); D. Aharoni and T. M. Hoogland, "Circuit investigations with open-source miniaturized microscopes: past, present and future," Front. Cell. Neurosci. 13, 141 (2019).',
  grin: 'C. Gómez-Reino, M. V. Pérez and C. Bao, Gradient-Index Optics: Fundamentals and Applications, Springer (2002); E. W. Marchand, Gradient Index Optics, Academic Press (1978).',
  labelfree: 'F. Zernike, "Phase contrast, a new method for the microscopic observation of transparent objects," Physica 9, 686–698 (1942); G. Nomarski, "Microinterféromètre différentiel à ondes polarisées," J. Phys. Radium 16, 9S (1955); D. B. Murphy and M. W. Davidson, Fundamentals of Light Microscopy and Electronic Imaging, 2nd ed., Wiley-Blackwell (2012).',
  kohler: 'A. Köhler, "Ein neues Beleuchtungsverfahren für mikrophotographische Zwecke," Z. wiss. Mikrosk. 10, 433–440 (1893); H. H. Hopkins and P. M. Barham, "The influence of the condenser on microscopic resolution," Proc. Phys. Soc. B 63, 737 (1950).',
  decon: 'W. H. Richardson, "Bayesian-based iterative method of image restoration," J. Opt. Soc. Am. 62, 55–59 (1972); L. B. Lucy, Astron. J. 79, 745 (1974); P. Sarder and A. Nehorai, "Deconvolution methods for 3-D fluorescence microscopy images," IEEE Signal Process. Mag. 23, 32–45 (2006).',
  ao: 'M. J. Booth, "Adaptive optical microscopy: the ongoing quest for a perfect image," Light Sci. Appl. 3, e165 (2014); N. Ji, "Adaptive optical fluorescence microscopy," Nat. Methods 14, 374–380 (2017).',
  confocal: 'M. Minsky, "Memoir on inventing the confocal scanning microscope," Scanning 10, 128–138 (1988); T. Wilson and C. J. R. Sheppard, Theory and Practice of Scanning Optical Microscopy, Academic Press (1984).',
  ism: 'C. J. R. Sheppard, "Super-resolution in confocal imaging," Optik 80, 53–54 (1988); C. B. Müller and J. Enderlein, "Image scanning microscopy," Phys. Rev. Lett. 104, 198101 (2010).',
  lightsheetAdv: 'T. A. Planchon et al., "Rapid three-dimensional isotropic imaging of living cells using Bessel beam plane illumination," Nat. Methods 8, 417–423 (2011); B.-C. Chen et al., "Lattice light-sheet microscopy," Science 346, 1257998 (2014).',
  latticeCompare: 'B.-J. Chang, K. M. Dean and R. Fiolka, "Systematic and quantitative comparison of lattice and Gaussian light-sheets," Opt. Express 28, 27052 (2020); G. Liu et al., "Characterization, comparison, and optimization of lattice light sheets," Sci. Adv. 9, eade6623 (2023).',
  janesick: 'J. R. Janesick, Photon Transfer, SPIE Press (2007); Hamamatsu Photonics, Photomultiplier Tubes: Basics and Applications, 4th ed. (2017).',
};
