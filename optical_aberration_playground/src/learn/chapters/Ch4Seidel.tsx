/**
 * Chapter 4 — Understanding Seidel aberrations (interactive equation).
 */
import { useState, type ReactNode } from 'react';
import { Slider, Kind, Tex } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { EquationInspector, type EqPart, type EqInfo } from '../EquationInspector';
import { AtLevel, Callout, ExploreButton, LessonBlock, MoreAt, References, REFS, T, useLessonConfig } from '../kit';
import { AchromatLab, BendingLab, CorrectionTable } from '../correction';
import { SeidelGallery } from '../figures';
import { MiniMap } from '../maps';
import { FieldPupilFigure } from '../figures';
import { classicalTerms } from '../../engine/classical';
import { useBundleFor } from '../../state/useBundle';
import { fmt } from '../../viz/format';

export const TERM_META: Record<string, { name: string; meaning: string; shape: string; ray: string; field: string; aperture: string; psf: string; image: string }> = {
  W040: { name: 'spherical aberration', meaning: 'Rays through different zones of the pupil focus at different distances along the axis.', shape: 'A rotationally symmetric bowl that steepens toward the edge (ρ⁴).', ray: 'Transverse error ∝ ρ³, the same in every direction; marginal rays cross the axis before (or after) the paraxial focus.', field: 'Independent of field (k = 0): present everywhere, including the center of the field.', aperture: 'Grows as D⁴ in wavefront: the fastest-growing primary term.', psf: 'Symmetric: the core loses energy to bright rings and a halo; asymmetric through focus.', image: 'Uniform loss of contrast and a veiling glow over the whole field.' },
  W131: { name: 'coma', meaning: 'Off-axis points: rays through outer zones land progressively farther to one side.', shape: 'A cubic "S"-shaped surface tilted along the field direction (ρ³ cos θ).', ray: 'Comatic circles: every pupil zone images to a ring displaced to the same side; the tangential fan is U-shaped.', field: 'Grows linearly with field position H; zero on axis.', aperture: 'Grows as D³.', psf: 'Asymmetric comet-shaped flare pointing along the field direction.', image: 'Points become small comets aligned radially; edge contrast differs inward vs outward.' },
  W222: { name: 'astigmatism', meaning: 'The tangential and sagittal sections focus at different distances.', shape: 'A cylinder (ρ² cos² θ = y² for a field along y): curved along the field direction only. Removing its defocus part leaves the saddle ρ² cos 2θ (the Zernike astigmatism).', ray: 'Linear in ρ but different in the two sections: two perpendicular line foci.', field: 'Grows as H²; zero on axis.', aperture: 'Grows as D².', psf: 'Elongated cross / ellipse that rotates 90° through focus.', image: 'Radial and tangential lines are sharp at different focus settings.' },
  W220: { name: 'field curvature', meaning: 'The focus surface is curved, not flat. Without astigmatism, sharp images lie on one curved (Petzval) surface; with astigmatism, W₂₂₀ gives the sagittal image surface and W₂₂₀ + W₂₂₂ the tangential one.', shape: 'Pure defocus (ρ²) whose amount depends on field position.', ray: 'Linear in ρ, the same in all directions (a defocus).', field: 'Grows as H²; zero on axis.', aperture: 'Grows as D².', psf: 'Defocused (symmetric) at the edge of the field when the center is in focus.', image: 'Center sharp, edges blurred, or vice versa; refocusing moves the sharp ring.' },
  W311: { name: 'distortion', meaning: 'The image is displaced: magnification changes with field position.', shape: 'A plane tilt (ρ cos θ) whose amount grows as H³.', ray: 'All rays shifted by the same amount: no blur.', field: 'Grows as H³; strongest at the edge.', aperture: 'Grows as D¹ in wavefront, but the image shift ε ∝ W/NA does not depend on aperture.', psf: 'Unchanged shape (Strehl = 1); only its position moves.', image: 'Straight lines bow (barrel or pincushion), but everything stays sharp.' },
};
const KEYS = ['W040', 'W131', 'W222', 'W220', 'W311'] as const;
const KLM: Record<string, [number, number, number]> = { W040: [0, 4, 0], W131: [1, 3, 1], W222: [2, 2, 2], W220: [2, 2, 0], W311: [3, 1, 1] };
const POWER_WORD = ['constant', 'linear', 'quadratic', 'cubic', 'quartic'];

export function seidelEquationParts(): EqPart[] {
  const parts: EqPart[] = [
    { id: 'W', tex: 'W' }, { id: 'p1', tex: '(', fixed: true }, { id: 'H', tex: 'H' }, { id: 'c1', tex: ',', fixed: true }, { id: 'rho', tex: '\\rho' }, { id: 'c2', tex: ',', fixed: true }, { id: 'theta', tex: '\\theta' }, { id: 'p2', tex: ')\\;=\\;', fixed: true },
  ];
  KEYS.forEach((key, i) => {
    const [k, l, m] = KLM[key];
    const s = key.slice(1);
    if (i > 0) parts.push({ id: `plus${i}`, tex: '\\;+\\;', fixed: true });
    parts.push({ id: `c${s}`, tex: `W_{${s}}`, term: key });
    if (k > 0) parts.push({ id: `h${s}`, tex: k === 1 ? 'H' : `H^{${k}}`, term: key });
    parts.push({ id: `r${s}`, tex: l === 1 ? '\\rho' : `\\rho^{${l}}`, term: key });
    if (m > 0) parts.push({ id: `a${s}`, tex: m === 1 ? '\\cos\\theta' : `\\cos^{${m}}\\theta`, term: key });
  });
  return parts;
}

export function seidelEquationInfo(): Record<string, EqInfo> {
  const info: Record<string, EqInfo> = {
    W: { kind: 'function', title: 'W: the wavefront aberration (OPD)', body: <p>The optical path difference between the real wavefront and the ideal reference sphere, at a given object point (H) and pupil point (ρ, θ). Measured in µm or in waves λ.</p> },
    H: { kind: 'variable', title: 'H: normalized field coordinate', body: <p>Where the object point is in the field of view: H = 0 at the center, H = 1 at the edge (the largest field the system is designed for). It is a vector; θ is measured from its direction.</p> },
    rho: { kind: 'variable', title: 'ρ: normalized radial pupil coordinate', body: <p>Distance from the center of the exit pupil divided by the pupil radius: ρ = 0 at the center, ρ = 1 at the edge. It labels <i>which ray</i> of the beam from the object point we are looking at.</p> },
    theta: { kind: 'variable', title: 'θ: pupil azimuth', body: <p>The angle around the pupil, measured from the direction of the field vector H (the meridional or tangential plane). With the object point on the y-axis, θ = 0 is the tangential (y) direction and θ = 90° the sagittal (x) direction. Note: elsewhere in the app (Zernike maps, exports) θ is measured from +x; the field-relative angle is then φ = θ − ψ, with ψ the direction of H.</p> },
  };
  KEYS.forEach((key) => {
    const [k, l, m] = KLM[key];
    const s = key.slice(1);
    const meta = TERM_META[key];
    info[key] = {
      kind: 'term', title: `${key}: ${meta.name}`,
      body: (
        <table className="props"><tbody>
          <tr><td>Physical meaning</td><td>{meta.meaning}</td></tr>
          <tr><td>Wavefront shape</td><td>{meta.shape}</td></tr>
          <tr><td>Ray aberration</td><td>{meta.ray}</td></tr>
          <tr><td>Field dependence</td><td>{meta.field}</td></tr>
          <tr><td>Aperture dependence</td><td>{meta.aperture}</td></tr>
          <tr><td>PSF</td><td>{meta.psf}</td></tr>
          <tr><td>Image formation</td><td>{meta.image}</td></tr>
        </tbody></table>
      ),
    };
    info[`c${s}`] = { kind: 'coefficient', title: `W${s.split('').map((d) => String.fromCharCode(0x2080 + Number(d))).join('')}: the amplitude coefficient`, body: <p>How much {meta.name} the system has: the OPD (µm or waves) at the edge of the field (H = 1) and the edge of the pupil (ρ = 1, θ = 0). The subscripts are the three exponents: k = {k} (power of H), l = {l} (power of ρ), m = {m} (power of cos θ). It is a property of the lens design, fixed for a given aperture and field size.</p> };
    if (k > 0) info[`h${s}`] = { kind: 'exponent', title: `H${k > 1 ? String.fromCharCode([0, 0, 0xb2, 0xb3][k]) : ''}: field dependence of ${meta.name}`, body: <p>The term grows as the {k === 1 ? 'first' : k === 2 ? 'second' : 'third'} power of the object position. It vanishes at the center of the field (H = 0) and, at half field, is (½)<sup>{k}</sup> = {fmt(0.5 ** k)} of its full-field value.</p> };
    info[`r${s}`] = { kind: 'exponent', title: `ρ${l > 1 ? String.fromCharCode([0, 0, 0xb2, 0xb3, 0x2074][l]) : ''}: radial pupil dependence`, body: <p>The {POWER_WORD[l]} radial dependence means the {meta.name} wavefront contribution {l >= 3 ? 'increases rapidly' : l === 2 ? 'increases quadratically' : 'increases linearly'} toward the edge of the pupil, at a fixed field position and angle. Halfway to the edge (ρ = ½) it is (½)<sup>{l}</sup> = {fmt(0.5 ** l)} of the edge value. With the lens fixed and the aperture enlarged by a factor s, this term scales as s<sup>{l}</sup>.</p> };
    if (m > 0) info[`a${s}`] = { kind: 'function', title: `cos${m > 1 ? '²' : ''}θ: angular dependence`, body: m === 1
      ? <p>One cycle around the pupil: positive on the side toward the field direction, negative on the opposite side. This makes the term <i>odd</i> (it changes sign under ρ⃗ → −ρ⃗), which is why it shifts or skews the image rather than blurring it symmetrically.</p>
      : <p>Two-fold symmetry: maximal along the field direction (θ = 0 and 180°), zero perpendicular to it (θ = 90°). The wavefront is curved in the tangential section only, producing two line foci.</p> };
  });
  return info;
}

function FieldDisk({ H, k }: { H: number; k: number }) {
  const R = 60, c = 70;
  const hs = Array.from({ length: 51 }, (_, i) => i / 50);
  return (
    <div className="row" style={{ alignItems: 'center' }}>
      <svg width={140} height={140} className="field-picker" role="img" aria-label="Field of view with the object point">
        <circle cx={c} cy={c} r={R} className="fp-disk" />
        <circle cx={c} cy={c} r={R * H} className="ring-hl" />
        <line x1={c} y1={c} x2={c} y2={c - R * H} className="fp-vec" />
        <circle cx={c} cy={c - R * H} r={5} className="fp-pt" />
        <text x={4} y={12} className="fp-label">field of view</text>
        <text x={c + 6} y={c - R * H / 2} className="fp-label">H = {fmt(H)}</text>
      </svg>
      {k > 0 && <div style={{ flex: '1 1 200px' }}><LinePlot height={140} xLabel="H" yLabel={`H^${k}`} series={[{ x: hs, y: hs.map((h) => h ** k), label: `H^${k}` }]} vlines={[{ x: H, color: '#d9532c' }]} legend="none" /></div>}
    </div>
  );
}

function TermPsf({ term, H, amp }: { term: string; H: number; amp: number }) {
  const cfg = useLessonConfig((c) => { c.classical[term] = amp * c.wavelength; c.field = { hx: 0, hy: H }; c.sampling.psfFovAiry = term === 'W311' ? 6 : 5; }, [term, H, amp]);
  const { data: b } = useBundleFor(cfg, 'learn-ch4-term', { throughFocus: false });
  if (!b) return <div className="placeholder">computing…</div>;
  const half = (b.psf.n * b.psf.dx) / 2;
  return <Heatmap data={b.psf.data} nx={b.psf.n} ny={b.psf.n} cmap="inferno" extent={[-half, half, -half, half]} xLabel="x (µm)" yLabel="y (µm)" colorbar={false} maxWidth={230} title={`PSF · Strehl ${fmt(b.metrics.strehl)}`} overlay={{ circles: [{ x: 0, y: 0, r: b.metrics.airyRadius, color: '#7fd1ff', dash: true }] }} />;
}

export function SeidelEquation({ initial = null }: { initial?: string | null }) {
  const [active, setActive] = useState<string | null>(initial);
  const [H, setH] = useState(1);
  const [amp, setAmp] = useState(0.6);
  const parts = seidelEquationParts();
  const info = seidelEquationInfo();
  const visual = (id: string | null): ReactNode => {
    if (!id) return <p className="muted small">The linked view appears here.</p>;
    const part = parts.find((p) => p.id === id);
    const term = part?.term ?? (KEYS.includes(id as any) ? id : null);
    const [k, l, m] = term ? KLM[term] : [1, 1, 1];
    const kind = id === 'H' || id.startsWith('h') ? 'H' : id === 'rho' || id.startsWith('r') ? 'rho' : id === 'theta' || id.startsWith('a') ? 'theta' : 'term';
    if (kind === 'H') return <FieldDisk H={H} k={id === 'H' ? 0 : k} />;
    if (kind === 'rho') {
      const L = id === 'rho' ? 1 : l;
      const rs = Array.from({ length: 51 }, (_, i) => i / 50);
      return (
        <div className="row">
          <MiniMap f={(r) => r ** L} symmetric={false} cmap="viridis" deps={[L]} title={id === 'rho' ? 'ρ over the pupil' : `ρ^${L} over the pupil`} size={140} />
          <div style={{ flex: '1 1 200px' }}><LinePlot height={150} xLabel="ρ" yLabel={`ρ^${L}`} series={[{ x: rs, y: rs.map((r) => r ** L), label: `ρ^${L}` }, ...(L > 1 ? [{ x: rs, y: rs, label: 'ρ (for comparison)', dash: '3 3', color: 'var(--muted)' }] : [])]} legend="tl" /></div>
        </div>
      );
    }
    if (kind === 'theta') {
      const M = id === 'theta' ? 0 : m;
      return (
        <div className="row">
          <MiniMap f={(_, th) => (M === 0 ? th : Math.sin(th) ** M)} deps={[M]} symmetric={M !== 0} cmap={M === 0 ? 'viridis' : 'coolwarm'} title={M === 0 ? 'θ around the pupil (field along +y)' : `cos^${M} θ (field along +y)`} size={140} />
          <p className="note" style={{ flex: '1 1 200px' }}>The field point is on the +y axis, so θ is measured from +y in this map. {M === 1 ? 'Positive on one side, negative on the other.' : M === 2 ? 'Same sign on both sides along the field direction, zero across it.' : ''}</p>
        </div>
      );
    }
    const t = term!;
    return (
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <MiniMap f={(r, th) => (k === 0 ? 1 : H ** k) * r ** l * Math.sin(th) ** m} deps={[t, H]} title={`${t} wavefront at H = ${fmt(H)}`} vmax={1} colorbar size={150} />
        <TermPsf term={t} H={H} amp={amp} />
      </div>
    );
  };
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Object position H (field)" value={H} min={0} max={1} step={0.01} onChange={setH} />
        <Slider label="Coefficient used for the PSF" value={amp} min={0} max={2} step={0.05} unit="λ" onChange={setAmp} />
      </div>
      <EquationInspector parts={parts} info={info} terms={KEYS.map((k) => ({ id: k, label: TERM_META[k].name }))} active={active} onActiveChange={setActive} visual={visual}
        prompt={<>Select any part of the equation: a variable, an exponent, a coefficient, or a whole term (the labels under it).</>} />
    </div>
  );
}

function SymmetryDemo() {
  const [H, setH] = useState(0.5);
  return (
    <div className="demo">
      <Slider label="Object position H" value={H} min={0} max={1} step={0.01} onChange={setH} />
      <div className="thumb-row">
        {KEYS.map((key) => {
          const [k, l, m] = KLM[key];
          return (
            <div key={key} className="thumb">
              <MiniMap f={(r, th) => H ** k * r ** l * Math.sin(th) ** m} deps={[H]} vmax={1} size={104} />
              <div className="cap">{TERM_META[key].name}<br />× H<sup>{k}</sup> = {fmt(H ** k)}</div>
            </div>
          );
        })}
      </div>
      <p className="note">All coefficients set to 1 at full field; common color scale. Move H to 0: only spherical aberration remains. A centered, rotationally symmetric lens images the axial point with a beam that is itself rotationally symmetric, so no term with a preferred direction (cos θ) can exist there. <Kind k="exact" /></p>
    </div>
  );
}

function HigherOrder() {
  const terms = classicalTerms(6).filter((t) => t.degree === 6 && t.l > 0);
  return (
    <div className="thumb-row">
      {terms.map((t) => (
        <div key={t.key} className="thumb">
          <MiniMap f={(r, th) => r ** t.l * Math.sin(th) ** t.m} deps={[t.key]} vmax={1} size={92} />
          <div className="cap"><b>{t.key}</b> {t.name}<br />H<sup>{t.k}</sup>ρ<sup>{t.l}</sup>cos<sup>{t.m}</sup>θ · ray order 5</div>
        </div>
      ))}
    </div>
  );
}

export default function Ch4() {
  return (
    <>
      <LessonBlock title="The primary Seidel wavefront polynomial" kind="exact">
        <p>For a centered, rotationally symmetric system, the five primary (third-order) aberrations are the terms of one polynomial in the field position H and the pupil coordinates (ρ, θ):</p>
        <SeidelEquation />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"W_{040}=\\tfrac18 S_I,\\quad W_{131}=\\tfrac12 S_{II},\\quad W_{222}=\\tfrac12 S_{III},\\quad W_{220}=\\tfrac14\\,(S_{III}+S_{IV}),\\quad W_{311}=\\tfrac12 S_V"}</Tex></div>
          <p>S<sub>I</sub>…S<sub>V</sub> are the Seidel sums: totals of one contribution per surface, computed from two paraxial rays. W<sub>220</sub> here is the sagittal curvature (the focus of rays along θ = 90°, where cos²θ = 0); the tangential focus has W<sub>220</sub> + W<sub>222</sub> ∝ 3S<sub>III</sub> + S<sub>IV</sub>. S<sub>IV</sub> is the Petzval sum: for thin lenses in air the Petzval surface has curvature −Σφ<sub>i</sub>/n<sub>i</sub>, independent of the lens shapes and of the stop.</p>
        </AtLevel>
        <FieldPupilFigure />
        <Callout kind="key">Each subscript is an exponent: W<sub>klm</sub> multiplies H<sup>k</sup>ρ<sup>l</sup>cos<sup>m</sup>θ. Read the subscript and you know how the term depends on field and pupil.</Callout>
      </LessonBlock>
      <LessonBlock title="What each primary term does to the light" kind="illustrative">
        <p>Each term has a recognizable signature in the rays and in the image. These sketches show the classic pictures; the sliders below and the Seidel module compute them exactly.</p>
        <SeidelGallery />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}\\varepsilon=-\\frac{1}{NA'}\\nabla_{\\!\\rho}W:\\quad \\text{spherical } \\varepsilon\\propto\\rho^3;\\\\ \\text{coma } \\varepsilon_y\\propto H\\rho^2(2+\\cos2\\theta),\\ \\varepsilon_x\\propto H\\rho^2\\sin2\\theta;\\\\ \\text{astigmatism } \\varepsilon_y\\propto H^2\\rho\\cos\\theta;\\\\ \\text{distortion } \\varepsilon\\propto H^3\\end{gathered}"}</Tex></div>
          <p>The coma formula is why its spot is a comet: each ring of the pupil (fixed ρ) maps to a circle of radius ρ² whose center is shifted by 2ρ², and θ goes around that circle twice. The circles fill a 60° wedge three units long and two wide.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="Why aberrations disappear at the center of the field" kind="exact">
        <SymmetryDemo />
        <AtLevel min="advanced">
          <p>Stop-shift equations (Welford): moving the stop changes the chief ray, measured by the eccentricity E = Ā/A. The new sums are S<sub>I</sub>* = S<sub>I</sub>, S<sub>II</sub>* = S<sub>II</sub> + E S<sub>I</sub>, S<sub>III</sub>* = S<sub>III</sub> + 2E S<sub>II</sub> + E² S<sub>I</sub>, S<sub>IV</sub>* = S<sub>IV</sub>, S<sub>V</sub>* = S<sub>V</sub> + E(3S<sub>III</sub> + S<sub>IV</sub>) + 3E²S<sub>II</sub> + E³S<sub>I</sub>. Spherical aberration and the Petzval sum never depend on the stop; coma does only if there is spherical aberration. That is how a landscape lens corrects coma with a stop in front of it.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="How aberrations are corrected" kind="exact" id="correction">
        <p>A single lens cannot be free of aberrations, but it has free parameters that do not change its focal length: its shape, its glass, the position of the stop. Lens design is the art of using those parameters, and adding elements, so that the aberrations of different surfaces cancel. Because each Seidel sum is a <i>sum over surfaces</i>, a surface with negative spherical aberration can cancel one with positive spherical aberration elsewhere in the system.</p>
        <h4>Bending: the same lens in different shapes</h4>
        <BendingLab />
        <h4>Two glasses: the achromatic doublet</h4>
        <AchromatLab />
        <h4>The designer's toolbox</h4>
        <CorrectionTable />
        <Callout kind="key" title="Why good lenses have many elements">Each element adds degrees of freedom (curvatures, thicknesses, spacings, glasses). A cemented doublet can correct spherical aberration, coma and color on axis; a Cooke triplet (three elements) has just enough freedom for all five Seidel terms plus two colors at a moderate field; a fast wide-angle lens or a microscope objective needs 8–15 elements to hold the higher orders down over a large aperture and field.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}S_I=\\frac{y^4K^3}{4}\\Big[\\Big(\\frac{n}{n-1}\\Big)^2+\\frac{n+2}{n(n-1)^2}B^2+\\frac{4(n+1)}{n(n-1)}BC+\\frac{3n+2}{n}C^2\\Big],\\\\ S_{II}=-\\frac{y^2K^2\\mathcal H}{2}\\Big[\\frac{n+1}{n(n-1)}B+\\frac{2n+1}{n}C\\Big],\\qquad \\frac{\\phi_1}{V_1}+\\frac{\\phi_2}{V_2}=0\\ \\text{(achromat)}\\end{gathered}"}</Tex></div>
          <p>Thin lens of power K in air, stop at the lens, marginal-ray height y and Lagrange invariant 𝓗 (Welford §7.4). Setting ∂S<sub>I</sub>/∂B = 0 gives the best form B = −2(n² − 1)C/(n + 2), 0.74 for n = 1.517 and an object at infinity; S<sub>II</sub> = 0 at B = −(2n + 1)(n − 1)C/(n + 1), 0.83. The achromat condition splits the total power φ into φ₁ = φV₁/(V₁ − V₂) and φ₂ = −φV₂/(V₁ − V₂).</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Modern design is numerical: a merit function (RMS spot or wavefront error over several fields and wavelengths) is minimized over all the variables by damped least squares, with the Seidel sums used to choose a good starting point and to understand the result. Correcting the third-order sums leaves fifth- and higher-order residuals, which are balanced against each other rather than removed; this is why a design is optimized for a specific aperture, field and conjugate and degrades outside them. Tolerancing then checks how manufacturing errors (decenters, tilts, thickness and index errors) add aberrations that were not in the nominal design.</p>
        </AtLevel>
        <MoreAt level="math" what="the thin-lens Seidel formulas" />
      </LessonBlock>
      <AtLevel min="math">
        <LessonBlock title="Higher-order classical terms (wavefront degree 6, ray order 5)" kind="exact">
          <p>The next order of the expansion adds nine new terms (W₀₆₀, which does not depend on field, and eight field-dependent ones), plus a field-dependent piston W₆₀₀ (a constant over the pupil that does not affect the image). Their pupil powers go up to 6 (fifth-order spherical W₀₆₀); terms such as W₃₃₁ are still cubic in the pupil. See <T id="seidel">Seidel</T> and <T id="aberration-order">aberration order</T>.</p>
          <HigherOrder />
        </LessonBlock>
      </AtLevel>
      <AtLevel min="advanced">
        <LessonBlock title="Assumptions behind the expansion">
          <p>The expansion assumes rotational symmetry about the optical axis, so W depends only on H², ρ² and H⃗·ρ⃗. Tilted or decentered elements, freeform surfaces and misalignment break this and add terms such as on-axis coma (nodal aberration theory, Thompson 2005). W<sub>220</sub> here is the sagittal field curvature W<sub>220S</sub> = W<sub>220P</sub> + W<sub>222</sub>/2 so that W<sub>222</sub> alone carries the tangential–sagittal difference (Wyant & Creath; Sasián). The engine evaluates these terms exactly; their link to ray errors uses ε = −∇W/NA′.</p>
          <References items={[REFS.hopkins, REFS.welford, REFS.sasian, REFS.wyant, 'K. P. Thompson, "Description of the third-order optical aberrations of near-circular pupil optical systems without symmetry," J. Opt. Soc. Am. A 22, 1389–1401 (2005).']} />
        </LessonBlock>
      </AtLevel>
      <ExploreButton module="seidel" label="Explore Seidel terms across the field" preset={(A) => { A.classical.W131 = 0.4 * A.wavelength; A.classical.W222 = 0.25 * A.wavelength; A.field = { hx: 0, hy: 0.8 }; }} />
    </>
  );
}
