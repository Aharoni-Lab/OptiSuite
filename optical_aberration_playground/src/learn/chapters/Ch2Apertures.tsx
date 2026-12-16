/**
 * Chapter 2 — Apertures and pupils.
 */
import { useMemo, useState } from 'react';
import { Slider, Segmented, Tex, Kind } from '../../ui/controls';
import { RayDiagram } from '../../modules/RayDiagram';
import { solveSystem, defaultSystem, type SystemSpec } from '../../engine/paraxial';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { AtLevel, Callout, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { ChiefMarginalFig, FieldPupilFigure, NaFnumFig, ParaxialFig } from '../figures';
import { diskGrid, zfun } from '../maps';
import { fmt } from '../../viz/format';

type Hl = 'lens' | 'clear' | 'stop' | 'ep' | 'xp' | 'fieldstop' | 'fov' | 'marginal' | 'chief' | 'na' | 'fnum' | 'wfnum' | 'focal' | 'mag' | 'wd' | null;

export function PupilAnatomy({ initial }: { initial?: Partial<SystemSpec> }) {
  const [spec, setSpec] = useState<SystemSpec>(() => ({ ...defaultSystem(), apertureKind: 'EPD', apertureValue: 12.5, stopPosition: -15, maxFieldAngleDeg: 8, ...initial }));
  const [field, setField] = useState(0.8);
  const [hl, setHl] = useState<Hl>(null);
  const sol = solveSystem(spec);
  const set = (p: Partial<SystemSpec>) => setSpec((s) => ({ ...s, ...p }));
  const inf = spec.conjugate === 'infinity';
  const rows: { id: Exclude<Hl, null>; term: string; gl: string; value: string; text: string }[] = [
    { id: 'lens', term: 'Lens diameter', gl: 'lens-diameter', value: `${fmt(spec.lensDiameter)} mm`, text: 'The mechanical size of the glass. It limits nothing optically unless light reaches its rim.' },
    { id: 'clear', term: 'Clear aperture', gl: 'clear-aperture', value: `${fmt(spec.lensClearAperture)} mm`, text: 'The usable optical diameter of the lens (inside its mount). Oblique beams clipped here cause vignetting.' },
    { id: 'stop', term: 'Aperture stop', gl: 'aperture-stop', value: `Ø ${fmt(sol.stopDiameter)} mm at ${fmt(spec.stopPosition)} mm`, text: 'The opening that limits the cone of light from an on-axis point. It can be an iris anywhere in the system.' },
    { id: 'ep', term: 'Entrance pupil', gl: 'entrance-pupil', value: `Ø ${fmt(sol.epDiameter)} mm at ${fmt(sol.epPosition)} mm`, text: 'The image of the stop seen from the object side. It sets how much light enters and the f-number.' },
    { id: 'xp', term: 'Exit pupil', gl: 'exit-pupil', value: `Ø ${fmt(sol.xpDiameter)} mm at ${fmt(sol.xpPosition)} mm`, text: 'The image of the stop seen from the image side. The wavefront W and the pupil function are defined here.' },
    { id: 'fieldstop', term: 'Field stop', gl: 'field-stop', value: `image height ±${fmt(sol.imageHeight)} mm`, text: 'The opening (often the sensor edge) that limits how much of the object is imaged.' },
    { id: 'fov', term: 'Field of view', gl: 'field-of-view', value: `${fmt(sol.fovDeg)}°`, text: 'The angular (or linear) extent of the object that is imaged, set by the field stop.' },
    { id: 'marginal', term: 'Marginal ray', gl: 'marginal-ray', value: `${fmt(sol.marginalAngleImageDeg)}° at the image`, text: 'From the on-axis object point through the edge of the stop. Its angle sets the NA.' },
    { id: 'chief', term: 'Chief ray', gl: 'chief-ray', value: `${fmt(sol.chiefAngleObjectDeg)}° at full field`, text: 'From the edge of the field through the center of the stop. It sets image height and pupil positions.' },
    { id: 'na', term: 'Numerical aperture', gl: 'na', value: `NA′ = ${fmt(sol.naImage)}`, text: 'n·sin(half-angle of the light cone). Sets diffraction-limited resolution.' },
    { id: 'fnum', term: 'f-number', gl: 'f-number', value: `f/${fmt(sol.fNumber)}`, text: 'Focal length ÷ entrance pupil diameter. Defined for an object at infinity.' },
    { id: 'wfnum', term: 'Working f-number', gl: 'working-f-number', value: `N_w = ${fmt(sol.workingFNumber)}`, text: 'The f-number the image actually sees, ≈ 1/(2NA′). Larger than N for finite conjugates.' },
    { id: 'focal', term: 'Focal length', gl: 'focal-length', value: `${fmt(spec.focalLength)} mm`, text: 'Distance at which a parallel beam is focused (thin lens). Sets the image scale.' },
    ...(inf ? [] : [
      { id: 'mag' as const, term: 'Magnification', gl: 'magnification', value: `m = ${fmt(sol.magnification)}`, text: 'Image size ÷ object size (negative: inverted).' },
      { id: 'wd' as const, term: 'Working distance', gl: 'working-distance', value: `${fmt(spec.objectDistance)} mm (thin lens)`, text: 'Free space between the object and the first optical surface; for a thin lens, the object distance.' },
    ]),
  ];
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented small value={spec.conjugate} onChange={(v) => set({ conjugate: v })} options={[{ value: 'infinity', label: 'object at infinity' }, { value: 'finite', label: 'finite object' }]} />
      </div>
      <div className="cols cols-3">
        <Slider label="Focal length f′" value={spec.focalLength} min={20} max={150} unit="mm" onChange={(v) => set({ focalLength: v, objectDistance: Math.max(spec.objectDistance, v * 1.2) })} />
        <Slider label="Entrance pupil Ø (sets the stop)" value={spec.apertureValue} min={2} max={30} unit="mm" onChange={(v) => set({ apertureValue: v })} />
        <Slider label="Stop position (− = in front)" value={spec.stopPosition} min={-40} max={40} unit="mm" onChange={(v) => set({ stopPosition: v })} />
        <Slider label="Lens clear aperture" value={spec.lensClearAperture} min={5} max={60} unit="mm" onChange={(v) => set({ lensClearAperture: v, lensDiameter: Math.max(v + 3, spec.lensDiameter) })} />
        <Slider label="Lens mechanical Ø" value={spec.lensDiameter} min={spec.lensClearAperture} max={70} unit="mm" onChange={(v) => set({ lensDiameter: v })} />
        {inf ? <Slider label="Field angle (fraction of max)" value={field} min={0} max={1} onChange={setField} />
          : <Slider label="Object distance" value={spec.objectDistance} min={spec.focalLength * 1.1} max={spec.focalLength * 8} unit="mm" onChange={(v) => set({ objectDistance: v })} />}
      </div>
      <div className={`diagram-hl hl-${hl ?? 'none'}`}>
        <RayDiagram spec={spec} sol={sol} field={inf ? field : 0.8} height={260} />
      </div>
      {sol.warnings.map((w, i) => <div key={i} className="warn small">⚠ {w}</div>)}
      <table className="anatomy" onMouseLeave={() => setHl(null)}>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={hl === r.id ? 'on' : ''} onMouseEnter={() => setHl(r.id)} onClick={() => setHl(hl === r.id ? null : r.id)}>
              <td><T id={r.gl}>{r.term}</T></td><td className="num">{r.value}</td><td className="muted">{r.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">Hover a row to highlight it in the diagram. Paraxial thin-lens model with a separate stop. <Kind k="exact" /> for the paraxial relations; the drawing is schematic. <Kind k="illustrative" /></p>
    </div>
  );
}

export function SurfaceVsPupil() {
  const [R1, setR1] = useState(60);
  const W = 520, H = 190, cy = 95;
  const sag = (y: number, R: number) => R - Math.sign(R) * Math.sqrt(R * R - y * y);
  const ys = Array.from({ length: 41 }, (_, i) => -40 + 2 * i);
  const sx = 0.6;
  const left = ys.map((y) => `${130 + sag(y, R1) * sx * 2},${cy - y * 2}`).join(' ');
  const right = ys.map((y) => `${170 - sag(y, R1) * sx * 2},${cy - y * 2}`).join(' ');
  return (
    <div className="demo">
      <Slider label="Lens surface radius of curvature" value={R1} min={42} max={300} unit="mm" onChange={setR1} />
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="prop-svg" role="img" aria-label="Curved lens surfaces versus the flat pupil plane">
        <polygon points={`${left} ${right.split(' ').reverse().join(' ')}`} className="lens-shape" />
        <text x={150} y={H - 4} textAnchor="middle" className="lbl">lens: curved glass surfaces (side view)</text>
        <line x1={230} x2={230} y1={cy - 80} y2={cy + 80} className="stop-line" />
        <text x={230} y={H - 4} textAnchor="middle" className="lbl">pupil plane (flat)</text>
        <g transform={`translate(400 ${cy})`}>
          <circle r={70} className="pupil-disk" />
          {[0.25, 0.5, 0.75].map((r) => <circle key={r} r={70 * r} className="pupil-ring" />)}
          {Array.from({ length: 8 }, (_, k) => <line key={k} x1={0} y1={0} x2={70 * Math.cos((k * Math.PI) / 4)} y2={-70 * Math.sin((k * Math.PI) / 4)} className="pupil-ring" />)}
          <text x={0} y={88} textAnchor="middle" className="lbl">pupil seen face-on: ρ ∈ [0, 1], θ</text>
        </g>
      </svg>
      <p className="note">Changing the curvature changes the lens (and its aberrations), but the pupil stays a flat disk of the same normalized size. A wavefront is described by a function W(ρ, θ) on that disk; the lens shape only changes which function. <Kind k="illustrative" /></p>
    </div>
  );
}

function SameBasis() {
  const [D1, setD1] = useState(4);
  const [D2, setD2] = useState(25);
  const data = useMemo(() => diskGrid((r, t) => 0.6 * zfun(2, 2)(r, t) + 0.4 * zfun(3, -1)(r, t), 64), []);
  const map = (D: number | null, title: string) => (
    <div style={{ flex: '1 1 180px' }}>
      <Heatmap data={data} nx={64} ny={64} cmap="coolwarm" symmetric extent={D ? [-D / 2, D / 2, -D / 2, D / 2] : [-1, 1, -1, 1]} xLabel={D ? 'x (mm)' : 'ρ cos θ'} yLabel={D ? 'y (mm)' : 'ρ sin θ'} colorbar={false} maxWidth={230} title={title} smooth />
    </div>
  );
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="System 1 pupil Ø" value={D1} min={0.5} max={10} unit="mm" onChange={setD1} />
        <Slider label="System 2 pupil Ø" value={D2} min={5} max={100} unit="mm" onChange={setD2} />
      </div>
      <div className="row">
        {map(D1, `system 1: Ø ${fmt(D1)} mm`)}
        {map(D2, `system 2: Ø ${fmt(D2)} mm`)}
        {map(null, 'both, in normalized coordinates')}
      </div>
      <p className="note">The same coefficients (0.6 Z₂² + 0.4 Z₃⁻¹) describe both wavefronts, because the coordinates are divided by each pupil's own radius: ρ = r / r<sub>pupil</sub>. A Zernike coefficient therefore always refers to a specific pupil size; Chapter 6 shows what happens when that size changes. <Kind k="exact" /></p>
    </div>
  );
}

export function NaVsFnum() {
  const [N, setN] = useState(2);
  const [m, setM] = useState(0);
  const Ns = useMemo(() => Array.from({ length: 120 }, (_, i) => 0.5 * Math.pow(64, i / 119)), []);
  const apl = (n: number) => Math.min(1, 1 / (2 * n));
  const thin = (n: number) => Math.sin(Math.atan(1 / (2 * n)));
  const nw = (1 + Math.abs(m)) * N;
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="f-number N" value={N} min={0.6} max={22} log unit="f/#" onChange={setN} />
        <Slider label="Magnification |m| (0 = object at infinity)" value={m} min={0} max={3} step={0.05} onChange={setM} />
      </div>
      <LinePlot height={200} xLabel="f-number N" yLabel="image-side NA′ (n′ = 1)" logX series={[
        { x: Ns, y: Ns.map((n) => 1 / (2 * n)), label: '1/(2N)', dash: '4 3', color: 'var(--muted)' },
        { x: Ns, y: Ns.map(apl), label: 'aplanatic lens: NA′ = D/(2f′)' },
        { x: Ns, y: Ns.map(thin), label: 'flat thin lens: sin(atan(D/2f′))' },
      ]} vlines={[{ x: N, color: '#d9532c' }]} yRange={[0, 1.05]} legend="tr" />
      <div className="inline-stats">
        <span>1/(2N) = {fmt(1 / (2 * N))}</span><span>flat-lens NA′ = {fmt(thin(N))} ({fmt(100 * (1 / (2 * N) / thin(N) - 1))}% difference)</span>
        <span>working f-number N_w = (1 + |m|)N (stop at the lens) = {fmt(nw)} → NA′ ≈ {fmt(1 / (2 * nw))}</span>
      </div>
      <p className="note">NA ≈ 1/(2N) holds when (1) the object is at infinity (otherwise use the working f-number), (2) the image space is air (n′ = 1), and (3) the lens obeys the <T id="aplanatic">sine condition</T>, or the aperture is small (N ≳ 3, where the two curves meet within 1–2%). <Kind k="exact" /></p>
    </div>
  );
}

export default function Ch2() {
  return (
    <>
      <LessonBlock title="Which part of the lens limits the light?" kind="exact">
        <p>Light from an object point fills a cone. The opening that limits that cone is the <T id="aperture-stop">aperture stop</T>, which need not be the lens rim. What you see of the stop from the front is the <T id="entrance-pupil">entrance pupil</T>; from the back, the <T id="exit-pupil">exit pupil</T>. Aberrations are described on the exit pupil.</p>
        <PupilAnatomy />
        <Callout kind="misconception" title="A bigger lens does not mean a bigger entrance pupil">Increase the lens clear aperture above: the entrance pupil, NA and f-number do not change, because the stop still limits the beam. A larger lens only helps by reducing <T id="vignetting">vignetting</T> of oblique beams. Reduce it below the beam size and the lens itself starts clipping.</Callout>
        <p>The diagram is drawn with <T id="paraxial">paraxial (Gaussian) optics</T>: rays close to the axis at small angles, where sin θ ≈ θ and a thin lens simply bends every ray by −y/f. In this model every image is perfect; aberrations, from Chapter 3 on, are exactly how real rays depart from it.</p>
        <ParaxialFig />
        <ExploreButton module="aperture" label="Open the aperture laboratory" preset={(A) => { A.system.stopPosition = -15; A.field = { hx: 0, hy: 0.8 }; }} />
      </LessonBlock>

      <LessonBlock title="Two rays that describe every system: marginal and chief" kind="exact">
        <p>Two rays are enough to describe the size of a beam and the size of the image. The <T id="marginal-ray">marginal ray</T> sets how wide the cone of light is (the NA); the <T id="chief-ray">chief ray</T> sets where an off-axis point lands and how big the field is.</p>
        <ChiefMarginalFig />
        <p>Aberration formulas use two matching normalized coordinates: <T id="field-coordinate">H</T> says which object point (how far along the chief-ray direction you are in the field) and <T id="pupil-coordinates">(ρ, θ)</T> say which ray of that point's beam (where it crosses the pupil, the marginal ray being ρ = 1).</p>
        <FieldPupilFigure />
      </LessonBlock>

      <LessonBlock title="The pupil is a flat disk, not the lens surface" kind="illustrative">
        <SurfaceVsPupil />
        <p>Because the pupil is a disk with normalized coordinates, the same <T id="zernike">Zernike</T> functions can describe the wavefront of a 4 mm microscope objective and a 25 mm camera lens:</p>
        <SameBasis />
      </LessonBlock>

      <LessonBlock title="Numerical aperture and f-number" kind="exact">
        <NaFnumFig />
        <NaVsFnum />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"NA' = n'\\sin\\alpha', \\qquad N = \\frac{f'}{D_{EP}}, \\qquad N_w = \\frac{1}{2NA'} \\approx \\Big(1-\\frac{m}{m_p}\\Big)N\\ (m<0\\text{ for a real image}),\\qquad NA'_{\\text{aplanatic}} = \\frac{n' D}{2f'},\\qquad NA = |m|\\,NA'\\ (\\text{sine condition})"}</Tex></div>
          <p className="small">m<sub>p</sub> = D<sub>XP</sub>/D<sub>EP</sub> is the pupil magnification; for a stop at a thin lens m<sub>p</sub> = 1 and N<sub>w</sub> ≈ (1 − m)N. The object-side NA follows from the image-side one through the magnification.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>For an aplanatic system (sine condition satisfied) the principal "plane" is a sphere of radius f′ centered on the focus, so a ray at height h leaves at sin α′ = h/f′ exactly, giving NA′ = n′D/(2f′) at any aperture. A flat principal plane gives tan α′ = h/f′ instead. Real well-corrected lenses (microscope objectives) are close to aplanatic. See Smith ch. 2–6 and Born & Wolf §4.5.</p>
        </AtLevel>
        <MoreAt level="math" what="the defining equations" />
      </LessonBlock>
      <AtLevel min="advanced"><References items={[REFS.smith, REFS.born, REFS.welford]} /></AtLevel>
    </>
  );
}
