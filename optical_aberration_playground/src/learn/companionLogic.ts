/**
 * Learning companion: deterministic explanations of the current configuration and of the last change,
 * written from the engine's computed values (no external service).
 *
 * explainState(snap)        → what the numbers mean right now
 * explainChange(prev, cur)  → which inputs changed, which results changed or stayed, and why
 * Both are pure and tested in tests/companion.test.ts.
 */
import type { OpticalConfig } from '../engine/config';
import { classicalTerms } from '../engine/classical';
import { osaToNM, zernikeName } from '../engine/zernike';

/** One computed state: the configuration and the results computed for exactly that configuration. */
export interface Snap {
  cfg: OpticalConfig;
  m: Record<string, number>;   // Bundle.metrics
  z: ArrayLike<number>;        // Bundle.zfit.coeffs (OSA order, normalized, µm)
  epd: number;                 // entrance-pupil diameter, mm
}

export interface Link { label: string; chapter?: string; experiment?: number; term?: string }
export interface Row { label: string; from: string; to: string; factor?: string }
export interface Explanation {
  title: string;
  inputs: Row[];        // what the user changed
  changed: Row[];       // results that changed
  unchanged: string[];  // results that did not, by name
  why: string[];        // reasoning, with numbers
  links: Link[];
}
export interface StateExplanation { lines: { label: string; text: string }[]; verdict: string; links: Link[] }

const TERMS = classicalTerms(6);
const termOf = (key: string) => TERMS.find((t) => t.key === key);
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number) => String(n).split('').map((d) => SUPER[+d]).join('');

/** Compact number formatting with sensible significant figures. */
export function num(v: number, sig = 3): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e4 || a < 1e-3) return v.toExponential(2);
  return String(Number(v.toPrecision(sig)));
}
const ratio = (a: number, b: number) => (Math.abs(a) < 1e-12 ? NaN : b / a);
const fx = (r: number) => (Number.isFinite(r) ? `×${num(r, 3)}` : '');

/** The computed quantities the companion tracks. */
interface Q { id: string; label: string; unit: string; get: (s: Snap) => number; sig?: number }
export const QUANTITIES: Q[] = [
  { id: 'na', label: 'image-side NA′', unit: '', get: (s) => s.m.na, sig: 4 },
  { id: 'fNumber', label: 'f-number', unit: '', get: (s) => s.m.fNumber },
  { id: 'epd', label: 'entrance-pupil diameter', unit: 'mm', get: (s) => s.epd },
  { id: 'airyRadius', label: 'Airy radius 0.61λ/NA′', unit: 'µm', get: (s) => s.m.airyRadius },
  { id: 'fwhmAiry', label: 'diffraction-limited FWHM', unit: 'µm', get: (s) => s.m.fwhmAiry },
  { id: 'cutoff', label: 'MTF cutoff 2NA′/λ', unit: 'cycles/mm', get: (s) => s.m.cutoff * 1000 },
  { id: 'rms', label: 'RMS wavefront error (tilt removed)', unit: 'λ', get: (s) => s.m.rmsNoTiltWaves },
  { id: 'strehl', label: 'Strehl ratio', unit: '', get: (s) => s.m.strehl },
  { id: 'fwhm', label: 'PSF FWHM (x)', unit: 'µm', get: (s) => s.m.fwhmX },
  { id: 'ee80', label: '80 % encircled-energy radius', unit: 'µm', get: (s) => s.m.ee80 },
  { id: 'mtf', label: 'MTF at the marked frequency (T)', unit: '', get: (s) => s.m.mtfT },
  { id: 'mtfFreq', label: 'marked MTF frequency', unit: 'cycles/mm', get: (s) => s.m.mtfFreq * 1000 },
  { id: 'spot', label: 'geometric RMS spot radius', unit: 'µm', get: (s) => s.m.spotRms },
];
const val = (q: Q, s: Snap) => `${num(q.get(s), q.sig)}${q.unit ? ' ' + q.unit : ''}`;

/** Relative tolerance below which a result counts as unchanged (numerical noise of the sampled PSF). */
export const SAME_TOL = 0.005;
const same = (a: number, b: number) => Math.abs(a - b) <= SAME_TOL * Math.max(Math.abs(a), Math.abs(b), 1e-9);

/** Which kinds of input changed between two configurations. */
export function changedInputs(a: OpticalConfig, b: OpticalConfig): string[] {
  const out: string[] = [];
  const S = (x: unknown) => JSON.stringify(x);
  if (a.name !== b.name) out.push('config');
  const sa = a.system, sb = b.system;
  if (sa.apertureKind !== sb.apertureKind || sa.apertureValue !== sb.apertureValue) out.push('aperture');
  const { apertureKind: _k1, apertureValue: _v1, ...ra } = sa;
  const { apertureKind: _k2, apertureValue: _v2, ...rb } = sb;
  if (S(ra) !== S(rb)) out.push('system');
  if (a.wavelength !== b.wavelength) out.push('wavelength');
  if (a.polychromatic !== b.polychromatic || (b.polychromatic && S(a.wavelengths) !== S(b.wavelengths))) out.push('spectrum');
  if (a.field.hx !== b.field.hx || a.field.hy !== b.field.hy) out.push('field');
  for (const k of new Set([...Object.keys(a.classical), ...Object.keys(b.classical)])) if ((a.classical[k] ?? 0) !== (b.classical[k] ?? 0)) out.push(`classical:${k}`);
  for (const j of new Set([...Object.keys(a.zernike), ...Object.keys(b.zernike)])) if ((a.zernike[+j] ?? 0) !== (b.zernike[+j] ?? 0)) out.push(`zernike:${j}`);
  if (a.zernikeConvention !== b.zernikeConvention) out.push('convention');
  if (a.focusShift !== b.focusShift) out.push('focus');
  if (a.apertureMode !== b.apertureMode || a.referenceEPD !== b.referenceEPD) out.push('apertureMode');
  if (S(a.pupil) !== S(b.pupil) || a.apodization !== b.apodization) out.push('pupil');
  if (a.model !== b.model) out.push('model');
  if (S(a.sampling) !== S(b.sampling)) out.push('sampling');
  if (S(a.detector) !== S(b.detector)) out.push('detector');
  if (S(a.display) !== S(b.display)) out.push('display');
  return out;
}

const H = (c: OpticalConfig) => Math.hypot(c.field.hx, c.field.hy);
const waves = (um: number, c: OpticalConfig) => um / c.wavelength;

/** The largest aberration in the Zernike fit, excluding piston and tilt (which do not blur). */
export function dominantMode(z: ArrayLike<number>): { j: number; name: string; n: number; m: number; share: number } | null {
  let tot = 0, best = -1, bv = 0;
  for (let j = 3; j < z.length; j++) { const v = z[j] * z[j]; tot += v; if (v > bv) { bv = v; best = j; } }
  if (best < 0 || tot <= 0) return null;
  const { n, m } = osaToNM(best);
  return { j: best, name: zernikeName(n, m), n, m, share: bv / tot };
}

export function explainState(s: Snap): StateExplanation {
  const { cfg, m } = s;
  const lines: StateExplanation['lines'] = [];
  const h = H(cfg);
  lines.push({ label: 'System', text: `f/${num(m.fNumber)} (NA′ = ${num(m.na, 3)}), λ = ${num(cfg.wavelength * 1000)} nm${cfg.polychromatic ? ' (reference; polychromatic)' : ''}, field H = ${num(h, 2)}.` });
  lines.push({ label: 'Diffraction scale', text: `A perfect lens would give an Airy pattern with first dark ring at ${num(m.airyRadius)} µm (0.61λ/NA′), core FWHM ${num(m.fwhmAiry)} µm (0.51λ/NA′), and no contrast above ${num(m.cutoff * 1000)} cycles/mm (2NA′/λ).` });
  const rms = m.rmsNoTiltWaves;
  lines.push({ label: 'Wavefront', text: `RMS error ${num(rms)} λ after removing tilt (${num(m.rmsNoTiltUm * 1000)} nm); peak-to-valley ${num(m.pvNoTiltUm / cfg.wavelength)} λ.` });
  const dom = dominantMode(s.z);
  if (dom && rms > 1e-4) lines.push({ label: 'Largest contribution', text: `${dom.name} (Z${dom.n}${dom.m < 0 ? '⁻' : ''}${sup(Math.abs(dom.m))}, OSA j = ${dom.j}) carries ${num(dom.share * 100, 2)} % of the wavefront variance (Zernike decomposition: classical terms also contain lower orders, e.g. ρ⁴ includes a defocus part).` });
  const sr = m.strehl;
  lines.push({ label: 'Image quality', text: `Strehl ratio ${num(sr)}: the PSF peak is ${num(sr * 100, 2)} % of the perfect lens's. Measured FWHM ${num(m.fwhmX)} µm vs ${num(m.fwhmAiry)} µm diffraction-limited; MTF ${num(m.mtfT)} at ${num(m.mtfFreq * 1000)} cycles/mm (perfect lens: ${num(m.mtfDL)}).` });
  if (rms > 0.1) lines.push({ label: 'Approximation check', text: `The Maréchal estimate exp(−(2πσ)²) = ${num(m.marechalNoTilt)} is only reliable for σ ≲ 0.1 λ; here σ = ${num(rms)} λ, so trust the computed Strehl ${num(sr)} instead.` });
  else if (rms > 0.005) lines.push({ label: 'Approximation check', text: `Maréchal estimate exp(−(2πσ)²) = ${num(m.marechalNoTilt)} agrees with the computed Strehl ${num(sr)} because σ is small.` });
  let verdict: string;
  if (sr >= 0.8) verdict = `Diffraction-limited (Strehl ≥ 0.8, i.e. σ ≲ λ/14): the blur is set by the aperture, not the aberrations. A larger NA′ would sharpen it.`;
  else if (sr >= 0.3) verdict = `Moderately aberrated: the core is still recognizable, but its peak is ${num((1 - sr) * 100, 2)} % lower than a perfect lens's; that light is spread into the rings and wings. Reducing the largest term helps most.`;
  else verdict = `Strongly aberrated (Strehl < 0.3): RMS spot ${num(m.spotRms)} µm vs Airy radius ${num(m.airyRadius)} µm. ${m.spotRms > 3 * m.airyRadius ? 'The spot is several Airy radii, so ray geometry now predicts the blur well.' : 'Ray geometry predicts the blur only once the spot is several Airy radii; here diffraction still shapes it.'} Correcting the largest term, or stopping down, will help most.`;
  const links: Link[] = [{ label: 'Strehl ratio', term: 'strehl' }, { label: 'From wavefront to PSF and MTF', chapter: 'imaging' }];
  if (sr < 0.8) links.push({ label: 'Aperture trade-offs', chapter: 'tradeoffs' });
  return { lines, verdict, links };
}

function quantityRows(a: Snap, b: Snap) {
  const changed: Row[] = [], unchanged: string[] = [];
  for (const q of QUANTITIES) {
    const va = q.get(a), vb = q.get(b);
    if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
    if (same(va, vb)) unchanged.push(q.label);
    else changed.push({ label: q.label, from: val(q, a), to: val(q, b), factor: fx(ratio(va, vb)) });
  }
  return { changed, unchanged };
}

export function explainChange(a: Snap, b: Snap): Explanation | null {
  const kinds = changedInputs(a.cfg, b.cfg);
  if (!kinds.length) return null;
  if (kinds.includes('config')) {
    return { title: `Now showing configuration ${b.cfg.name}`, inputs: [], changed: [], unchanged: [], why: ['Configurations A and B are independent. Change one to compare; the Compare tab shows them side by side.'], links: [] };
  }
  const { changed, unchanged } = quantityRows(a, b);
  const inputs: Row[] = [];
  const why: string[] = [];
  const links: Link[] = [];
  const titles: string[] = [];
  const ca = a.cfg, cb = b.cfg, ma = a.m, mb = b.m;
  const rNA = ratio(ma.na, mb.na);
  const physical = cb.apertureMode === 'physical';

  if (kinds.includes('aperture') || kinds.includes('system')) {
    titles.push(kinds.includes('aperture') ? 'aperture' : 'lens system');
    if (kinds.includes('aperture')) {
      const unit = { EPD: ' mm EPD', fnum: '', NAimg: ' NA′', NAobj: ' NA (object)' }[cb.system.apertureKind];
      const pre = cb.system.apertureKind === 'fnum' ? 'f/' : '';
      inputs.push({ label: `held aperture (${cb.system.apertureKind})`, from: `${ca.system.apertureKind === 'fnum' ? 'f/' : ''}${num(ca.system.apertureValue)}`, to: `${pre}${num(cb.system.apertureValue)}${unit}` });
    } else inputs.push({ label: 'lens system parameters', from: '', to: 'changed' });
    if (!same(ma.na, mb.na)) {
      why.push(`NA′ went from ${num(ma.na, 4)} to ${num(mb.na, 4)} (${fx(rNA)}). Every diffraction length scales as λ/NA′: the Airy radius went from ${num(ma.airyRadius)} to ${num(mb.airyRadius)} µm (${fx(1 / rNA)}) and the MTF cutoff 2NA′/λ from ${num(ma.cutoff * 1000)} to ${num(mb.cutoff * 1000)} cycles/mm (${fx(rNA)}).`);
      if (!physical) {
        why.push(`Aperture mode is "normalized": the aberration coefficients are defined at the edge of whatever pupil you choose (ρ = 1), so the wavefront in waves is unchanged${cb.focusShift ? ' apart from the focus shift Δz, whose defocus grows as NA′²' : ''} (RMS ${num(ma.rmsNoTiltWaves)} → ${num(mb.rmsNoTiltWaves)} λ) and so is the Strehl ratio (${num(ma.strehl)} → ${num(mb.strehl)}). The PSF keeps its shape and is rescaled by ${fx(1 / rNA)}; the MTF curve against frequency/cutoff is unchanged, which is why the MTF at the marked frequency (a fixed fraction ${num(cb.display.mtfFreq, 2)} of the cutoff) stays at ${num(mb.mtfT)} while that frequency moved to ${num(mb.mtfFreq * 1000)} cycles/mm.`);
        why.push('For a real, fixed lens the aberrations would change with the aperture too: switch Aperture mode to "physical" to see that.');
        links.push({ label: 'Aperture scaling', chapter: 'seidel-zernike' });
      } else {
        const s = ratio(a.epd, b.epd);
        const present = Object.entries(cb.classical).filter(([k, v]) => v !== 0 && (termOf(k)?.l ?? 0) > 0);
        const parts = present.map(([k]) => `${k} ×s${sup(termOf(k)!.l)} = ${fx(s ** termOf(k)!.l)}`);
        why.push(`Aperture mode is "physical": the aberrations belong to a fixed lens specified at a reference EPD of ${num(cb.referenceEPD)} mm. The pupil diameter changed by s = ${num(s)} (${num(a.epd)} → ${num(b.epd)} mm), so each term grows as s to its pupil power${parts.length ? `: ${parts.join(', ')}` : ''}. RMS went from ${num(ma.rmsNoTiltWaves)} to ${num(mb.rmsNoTiltWaves)} λ and the Strehl ratio from ${num(ma.strehl)} to ${num(mb.strehl)}.`);
        if (Object.values(cb.zernike).some((v) => v !== 0)) why.push('Zernike terms in physical mode are a fixed surface over the reference pupil: a different pupil size samples a different part of it, which mixes Zernike orders rather than scaling each one by a single power.');
        const fw = ratio(ma.fwhmX, mb.fwhmX);
        why.push(`Net effect: diffraction alone would change the FWHM by ${fx(1 / rNA)}, the aberrations push the other way; the measured FWHM changed by ${fx(fw)} (${num(ma.fwhmX)} → ${num(mb.fwhmX)} µm).`);
        links.push({ label: 'Experiment: stopping down', experiment: 7 }, { label: 'Aperture trade-offs', chapter: 'tradeoffs' });
      }
    } else why.push('The image-side NA did not change, so the diffraction scale (Airy radius, cutoff) is the same.');
    links.push({ label: 'Apertures and pupils', chapter: 'apertures' }, { label: 'Numerical aperture', term: 'na' });
  }

  if (kinds.includes('apertureMode')) {
    titles.push('aperture mode');
    inputs.push({ label: 'aperture mode', from: `${ca.apertureMode}${ca.apertureMode === 'physical' ? ` (ref. EPD ${num(ca.referenceEPD)} mm)` : ''}`, to: `${cb.apertureMode}${physical ? ` (ref. EPD ${num(cb.referenceEPD)} mm)` : ''}` });
    why.push(physical
      ? `Physical mode: coefficients now describe a lens at a reference EPD of ${num(cb.referenceEPD)} mm and are rescaled to the actual EPD (${num(b.epd)} mm) by the factor s = ${num(b.epd / cb.referenceEPD)} raised to each term's pupil power.`
      : 'Normalized mode: coefficients are taken as given at the edge of the current pupil, whatever its size.');
    links.push({ label: 'Aperture scaling', chapter: 'seidel-zernike' });
  }

  if (kinds.includes('wavelength')) {
    titles.push('wavelength');
    inputs.push({ label: 'wavelength', from: `${num(ca.wavelength * 1000)} nm`, to: `${num(cb.wavelength * 1000)} nm` });
    const rl = cb.wavelength / ca.wavelength;
    why.push(`Diffraction lengths scale with λ: the Airy radius went ${fx(rl)} (${num(ma.airyRadius)} → ${num(mb.airyRadius)} µm) and the cutoff ${fx(1 / rl)}.`);
    why.push(`The aberration coefficients are optical path differences in µm and stay fixed, so measured in waves they change by ${fx(1 / rl)}: RMS ${num(ma.rmsNoTiltWaves)} → ${num(mb.rmsNoTiltWaves)} λ, Strehl ${num(ma.strehl)} → ${num(mb.strehl)}. Longer wavelengths are more forgiving of a given path error.`);
    links.push({ label: 'Wavefronts and OPD', chapter: 'wavefronts' }, { label: 'Imaging chain', chapter: 'imaging' });
  }

  if (kinds.includes('field')) {
    titles.push('field position');
    const ha = H(ca), hb = H(cb);
    inputs.push({ label: 'field position H', from: num(ha, 2), to: num(hb, 2) });
    const present = Object.entries(cb.classical).filter(([, v]) => v !== 0).map(([k]) => termOf(k)).filter(Boolean) as ReturnType<typeof termOf>[];
    const parts = present.map((t) => t!.k === 0
      ? `${t!.name} (${t!.key}, k = 0): unchanged, it does not depend on field`
      : ha === 0 ? `${t!.name} (${t!.key}, H${sup(t!.k)}): was zero on axis, now ${num(hb ** t!.k, 3)} of its full-field value`
      : `${t!.name} (${t!.key}, H${sup(t!.k)}): ${fx((hb / ha) ** t!.k)}`);
    why.push(parts.length
      ? `Each classical term scales as H to its field power k: ${parts.join('; ')}.`
      : 'No classical (field-dependent) terms are set, so moving in the field changes nothing in the wavefront; Zernike terms here do not depend on field.');
    const angA = Math.atan2(ca.field.hy, ca.field.hx), angB = Math.atan2(cb.field.hy, cb.field.hx);
    if (ha > 0 && hb > 0 && Math.abs(angA - angB) > 1e-6) why.push(`The field direction also turned by ${num(((angB - angA) * 180) / Math.PI, 3)}°: coma, astigmatism and distortion are oriented along the field vector and rotate with it.`);
    why.push(`RMS went from ${num(ma.rmsNoTiltWaves)} to ${num(mb.rmsNoTiltWaves)} λ and Strehl from ${num(ma.strehl)} to ${num(mb.strehl)}. Diffraction (Airy radius ${num(mb.airyRadius)} µm) does not depend on field here.`);
    links.push({ label: 'Seidel aberrations', chapter: 'seidel' }, { label: 'Experiment: why coma is asymmetric', experiment: 4 });
  }

  const ckeys = kinds.filter((k) => k.startsWith('classical:')).map((k) => k.slice(10));
  if (ckeys.length) {
    titles.push(ckeys.length === 1 ? (termOf(ckeys[0])?.name ?? ckeys[0]) : 'classical coefficients');
    for (const k of ckeys) {
      const t = termOf(k);
      inputs.push({ label: `${k}${t ? ` (${t.name})` : ''}`, from: `${num(waves(ca.classical[k] ?? 0, ca))} λ`, to: `${num(waves(cb.classical[k] ?? 0, cb))} λ` });
      if (!t) continue;
      const hb = H(cb);
      if (t.l === 1) why.push(`${k} is a tilt of the wavefront (ρ¹${t.m ? 'cos θ' : ''}): it moves the image point by ε = −∂W/∂ρ / NA′ (W in µm) without changing its shape, so the Strehl ratio is unaffected (${num(ma.strehl)} → ${num(mb.strehl)}). ${t.k > 0 ? `It scales as H${sup(t.k)} (here H = ${num(hb, 2)}).` : ''}`);
      else if (t.k > 0 && hb === 0) why.push(`${k} scales as H${sup(t.k)} and the object point is on axis (H = 0), so this change has no effect here. Move the field point off axis to see it.`);
      else why.push(`${k} = ${t.name}: wavefront ∝ ${t.k ? `H${sup(t.k)}` : ''}ρ${sup(t.l)}${t.m ? `cos${t.m > 1 ? sup(t.m) : ''}θ` : ''}${t.k ? `, so at H = ${num(hb, 2)} it acts with ${num(hb ** t.k, 3)} of its full-field size` : ''}. Its ray error grows as ρ${sup(t.l - 1)} across the pupil.`);
    }
    why.push(`Wavefront RMS (tilt removed): ${num(ma.rmsNoTiltWaves)} → ${num(mb.rmsNoTiltWaves)} λ. Strehl ratio: ${num(ma.strehl)} → ${num(mb.strehl)}${mb.rmsNoTiltWaves <= 0.1 ? ` (Maréchal estimate ${num(mb.marechalNoTilt)})` : ''}. Diffraction lengths (Airy radius ${num(mb.airyRadius)} µm, cutoff) are set by NA′ and λ only, so they did not move.`);
    links.push({ label: 'Seidel aberrations', chapter: 'seidel' }, { label: 'What does order mean?', chapter: 'orders' });
  }

  const zkeys = kinds.filter((k) => k.startsWith('zernike:')).map((k) => +k.slice(8));
  if (zkeys.length) {
    titles.push('Zernike coefficients');
    for (const j of zkeys) {
      const { n, m } = osaToNM(j);
      inputs.push({ label: `Z${n}${m < 0 ? '⁻' : ''}${sup(Math.abs(m))} ${zernikeName(n, m)} (OSA ${j})`, from: `${num(waves(ca.zernike[j] ?? 0, ca))} λ`, to: `${num(waves(cb.zernike[j] ?? 0, cb))} λ` });
      if (n === 1) why.push(`${zernikeName(n, m)} only shifts the image point; the Strehl ratio does not change.`);
    }
    if (cb.zernikeConvention === 'normalized') why.push('With normalized Zernikes each coefficient equals that mode’s RMS contribution, and orthogonal modes add in quadrature: σ² = Σ c² (tilt and piston excluded from σ here).');
    why.push(`RMS ${num(ma.rmsNoTiltWaves)} → ${num(mb.rmsNoTiltWaves)} λ, Strehl ${num(ma.strehl)} → ${num(mb.strehl)}. Zernike terms in this app do not depend on field position.`);
    links.push({ label: 'Zernike polynomials', chapter: 'zernike' });
  }

  if (kinds.includes('focus')) {
    titles.push('focus');
    inputs.push({ label: 'observation plane Δz', from: `${num(ca.focusShift)} µm`, to: `${num(cb.focusShift)} µm` });
    why.push(`Moving the observation plane adds defocus (a ρ² wavefront term). The Rayleigh depth of focus here is n′λ/NA′² = ${num(mb.dof)} µm (±${num(mb.dof / 2)} µm). Strehl ${num(ma.strehl)} → ${num(mb.strehl)}. If spherical aberration is present, the best focus is not at Δz = 0: some defocus balances it.`);
    links.push({ label: 'Experiment: defocus vs spherical aberration', experiment: 3 });
  }

  if (kinds.includes('pupil')) {
    titles.push('pupil');
    inputs.push({ label: 'pupil shape / illumination', from: ca.pupil.shape, to: cb.pupil.shape });
    why.push('The PSF is the squared Fourier transform of the pupil, so its shape changes the diffraction pattern itself. The Airy-radius and cutoff values listed assume a clear, uniformly lit circular pupil; for other pupils compare the computed FWHM and MTF instead.');
    links.push({ label: 'Experiment: pupil shape and orthogonality', experiment: 12 });
  }
  if (kinds.includes('spectrum')) { titles.push('spectrum'); inputs.push({ label: 'polychromatic', from: String(ca.polychromatic), to: String(cb.polychromatic) }); why.push('A polychromatic PSF is the weighted sum of the monochromatic PSFs; each wavelength has its own diffraction scale and its own aberration in waves.'); }
  if (kinds.includes('model')) { titles.push('diffraction model'); inputs.push({ label: 'model', from: ca.model, to: cb.model }); why.push('The Debye and paraxial scalar models agree at low NA′ and differ mainly in how defocus is described at high NA′.'); }
  if (kinds.includes('convention')) { titles.push('Zernike convention'); inputs.push({ label: 'Zernike convention', from: ca.zernikeConvention, to: cb.zernikeConvention }); why.push('The same numbers now mean different wavefronts: normalized coefficients are RMS values, unnormalized ones are edge amplitudes.'); }
  if (kinds.includes('sampling')) { titles.push('sampling'); inputs.push({ label: 'numerical sampling', from: '', to: 'changed' }); why.push('Sampling is numerical only. Physical results should not move; any change you see is discretization error of the previous or current grid.'); }
  if (kinds.includes('detector')) { titles.push('detector'); inputs.push({ label: 'detector', from: '', to: 'changed' }); why.push('The detector only resamples the PSF in the Image panel; the optical results are unchanged.'); }
  if (kinds.every((k) => k === 'display')) return { title: 'Display setting changed', inputs: [], changed, unchanged, why: ['Only how results are shown changed; the optics did not.'], links: [] };

  return { title: `You changed the ${titles.join(', ')}`, inputs, changed, unchanged, why, links: dedupe(links) };
}

function dedupe(l: Link[]) {
  const seen = new Set<string>();
  return l.filter((x) => { const k = x.label; if (seen.has(k)) return false; seen.add(k); return true; });
}
