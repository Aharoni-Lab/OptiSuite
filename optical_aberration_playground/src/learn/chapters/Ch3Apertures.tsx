/**
 * Chapter 3 — Apertures and pupils.
 */
import { chNum } from '.';
import { useMemo, useState } from 'react';
import { Slider, Segmented, Tex, Kind } from '../../ui/controls';
import { RayDiagram } from '../../modules/RayDiagram';
import { solveSystem, defaultSystem, type SystemSpec } from '../../engine/paraxial';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { ChiefMarginalFig, FieldPupilFigure, NaFnumFig, ParaxialFig } from '../figures';
import { diskGrid, zfun } from '../maps';
import { fmt } from '../../viz/format';
import { TelecentricLab } from '../telecentric';
import { WhichFocalLength } from '../fnumber';
import { PupilBuilder } from '../pupilBuilder';
import { MagnificationLab, PlanesAnim, RadialTangentialFig, TelescopeFig } from '../planes';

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
      <p className="note">The same coefficients (0.6 Z₂² + 0.4 Z₃⁻¹) describe both wavefronts, because the coordinates are divided by each pupil's own radius: ρ = r / r<sub>pupil</sub>. A Zernike coefficient therefore always refers to a specific pupil size; Chapter {chNum('seidel-zernike')} shows what happens when that size changes. <Kind k="exact" /></p>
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
        <p>The diagram is drawn with <T id="paraxial">paraxial (Gaussian) optics</T>: rays close to the axis at small angles, where sin θ ≈ θ and a thin lens simply bends every ray by −y/f. In this model every image is perfect; aberrations, from Chapter {chNum('orders')} on, are exactly how real rays depart from it.</p>
        <ParaxialFig />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\frac{1}{s'}-\\frac{1}{s}=\\frac{1}{f'},\\qquad m=\\frac{s'}{s},\\qquad \\text{entrance pupil}=\\text{stop imaged by the elements in front of it}"}</Tex></div>
          <p>The pupils follow from the same imaging equation applied to the stop instead of the object: the entrance pupil is the stop as seen through the lenses in front of it, the exit pupil as seen through the lenses behind it. For a stop at a single thin lens both pupils coincide with the lens.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The field stop (often the sensor edge) limits the field the way the aperture stop limits the cone. Off axis, the lens rims can clip part of a beam that the stop would pass: vignetting, which darkens the corners and makes the effective pupil non-circular (a cat's-eye shape), so the Zernike description of off-axis wavefronts needs care. Real lenses also have pupil aberrations: the pupil seen from an off-axis point is shifted and distorted, which lens-design programs handle by ray aiming.</p>
        </AtLevel>
        <ExploreButton module="aperture" label="Open the aperture laboratory" preset={(A) => { A.system.stopPosition = -15; A.field = { hx: 0, hy: 0.8 }; }} />
      </LessonBlock>

      <LessonBlock title="Building the pupils, step by step" kind="exact" id="pupil-builder">
        <p>The entrance and exit pupils are not parts you can touch: they are <b>images of the stop</b>. The animation below constructs them the way you would on paper, with the two rays every thin lens obeys. Then it shows why they matter: the marginal ray aims at the edge of the entrance pupil, the chief ray at its center, and both leave as if they came from the exit pupil. Drag anything and the construction follows.</p>
        <PupilBuilder />
        <Callout kind="key" title="Three rules to remember">
          <ul>
            <li><b>Entrance pupil</b> = the stop imaged by everything <i>in front of</i> it. <b>Exit pupil</b> = the stop imaged by everything <i>behind</i> it. If nothing is in front (or behind), that pupil is the stop itself.</li>
            <li>The <b>aperture stop</b> is whichever opening limits the axial cone, not necessarily the iris. Shrink a lens rim and it takes over.</li>
            <li>Pupils can be <b>virtual</b> (where rays only appear to come from), larger or smaller than the stop, and even at infinity: a stop at a focal point puts the pupil at infinity, which makes the lens <T id="telecentric">telecentric</T>.</li>
          </ul>
        </Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\frac{1}{z'}-\\frac{1}{z}=\\frac{1}{f},\\qquad m=\\frac{z'}{z},\\qquad D_{\\mathrm{EP}}=|m_{\\mathrm{front}}|\\,D_{\\mathrm{stop}},\\qquad D_{\\mathrm{XP}}=|m_{\\mathrm{rear}}|\\,D_{\\mathrm{stop}}"}</Tex></div>
          <p>Distances z are measured from the lens along the direction in which the light used for the construction travels: toward the object for the entrance pupil, toward the image for the exit pupil. With two lenses on one side, image the stop through the nearer lens first, then image that intermediate image through the next. The pupil magnification m<sub>p</sub> = D<sub>XP</sub>/D<sub>EP</sub> is 1 only for symmetric systems; telephoto lenses have m<sub>p</sub> &lt; 1 and retrofocus wide-angles m<sub>p</sub> &gt; 1, which is why the working f-number formula contains it.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>To find the stop in a real design, trace a paraxial ray from the axial object point with any slope and divide each aperture's radius by the ray height there: the smallest ratio identifies the stop and gives the marginal-ray slope. The same test with the chief ray, repeated over the field, finds the apertures that vignette. Lens-design programs do this, then "ray-aim" real rays at the real (aberrated) entrance pupil, because the paraxial pupil is not exactly where real off-axis rays cross the axis.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Two rays that describe every system: marginal and chief" kind="exact">
        <p>Two rays are enough to describe the size of a beam and the size of the image. The <T id="marginal-ray">marginal ray</T> sets how wide the cone of light is (the NA); the <T id="chief-ray">chief ray</T> sets where an off-axis point lands and how big the field is.</p>
        <ChiefMarginalFig />
        <p>Aberration formulas use two matching normalized coordinates: <T id="field-coordinate">H</T> says which object point (how far along the chief-ray direction you are in the field) and <T id="pupil-coordinates">(ρ, θ)</T> say which ray of that point's beam (where it crosses the pupil, the marginal ray being ρ = 1).</p>
        <FieldPupilFigure />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\mathcal H = n\\,\\bar u\\,y - n\\,u\\,\\bar y = \\text{const through the system},\\qquad h' = -\\frac{\\mathcal H}{n'u'}\\ \\ \\text{(image height, where } y=0)"}</Tex></div>
          <p>y, u: height and angle of the marginal ray; ȳ, ū: of the chief ray. The Lagrange invariant is the same at every surface, so the product of image size and NA is fixed: a system cannot enlarge the image and keep the same cone angle. Its square is proportional to the étendue, the throughput of the system.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>All five Seidel sums follow from the marginal and chief rays alone, through their heights y and the refraction invariants A = n(u + yc), Ā = n(ū + ȳc) at each surface of curvature c: S<sub>I</sub> = −ΣA²yΔ(u/n), S<sub>II</sub> = −ΣAĀyΔ(u/n), S<sub>III</sub> = −ΣĀ²yΔ(u/n), S<sub>IV</sub> = −Σ𝓗²cΔ(1/n), S<sub>V</sub> = Σ(Ā/A)(S<sub>III</sub> + S<sub>IV</sub>) surface by surface (Welford's notation). Two paraxial ray traces give the primary aberrations of a whole design: that is why these are "the two rays that describe every system".</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Meridional and sagittal planes: two slices through every off-axis beam" kind="exact" id="planes">
        <p>A lens is round, so for a point on the axis every direction looks the same. Move the object point off the axis and that symmetry breaks: the beam from it now has a special direction, the one pointing from the axis toward the point. Optical designers therefore cut every off-axis beam with two perpendicular planes:</p>
        <ul>
          <li>The <b>meridional plane</b>, also called the <b>tangential plane</b>, contains the <b>optical axis</b> and the <b>object point</b>. The chief ray lies in it. Rays in this plane form the <b>tangential fan</b>. For a point straight above the axis it is the vertical plane, the plane of every side-view drawing in this course.</li>
          <li>The <b>sagittal plane</b> contains the <b>chief ray</b> and is <b>perpendicular</b> to the meridional plane. Rays in it form the <b>sagittal fan</b>. It is tilted with the chief ray, and it changes from surface to surface as the chief ray bends.</li>
        </ul>
        <PlanesAnim />
        <p>Press play: as the object point circles the axis, both planes turn with it. They are defined by where the object point is, not by the lens. Then add astigmatism. The tangential fan comes to a focus first (T), the sagittal fan later (S), and at each focus the beam is a short line, not a point. The two lines are perpendicular to each other, and each is perpendicular to the plane of the fan that has just focused.</p>
        <Callout kind="misconception" title="The tangential focus is not a tangential line">At the tangential focus the tangential rays have met, so the spread you see comes from the sagittal rays: the line lies across the meridional plane, tangent to a circle around the axis. At the sagittal focus the line points at the axis (radial). Lens test charts with spokes and circles use exactly this: a lens with astigmatism renders the circles sharp at one focus and the spokes sharp at the other.</Callout>
        <ul>
          <li><b>Why "tangential"?</b> The meridional plane cuts a ring of field points around the axis at a right angle; the T focal line is tangent to that ring. <b>Why "sagittal"?</b> From the Latin <i>sagitta</i>, arrow: the S line points like an arrow toward the center.</li>
          <li><b>Where it matters:</b> <T id="astigmatism">astigmatism</T> and field curvature are the difference between the two foci; <T id="coma">coma</T> treats the two fans differently (3:1); ray fans (<ChapterRef id="ray-fans" />) are always plotted as a tangential and a sagittal pair; MTF data sheets give a tangential and a sagittal curve at each field position.</li>
        </ul>
      </LessonBlock>

      <LessonBlock title="Magnification: lateral, longitudinal, angular" kind="exact" id="magnification">
        <p>"Magnification" is not one number. It depends on which direction you measure in. Lateral and transverse are two names for the same thing; longitudinal (axial) and angular magnification are different quantities, and fixed relations connect them. Place a small box in front of a lens and look at its image:</p>
        <MagnificationLab />
        <ul>
          <li><b>Lateral (transverse) magnification</b> m = h′/h compares sizes <b>across</b> the axis. Negative means inverted. This is the "40×" on an objective and what sets how big the sensor's field is at the object.</li>
          <li><b>Longitudinal (axial) magnification</b> m<sub>z</sub> = dz′/dz compares distances <b>along</b> the axis. For a lens in air it is <b>m²</b>: always positive, and much larger or smaller than m when m is far from 1. Images of 3D objects are therefore stretched or squashed in depth unless m = ±1.</li>
          <li><b>Angular magnification</b> u′/u compares <b>ray angles</b>. Between conjugate points in air it is <b>1/m</b>: a larger image is always reached by a narrower cone. That is the Lagrange invariant again (n u h is conserved), and the reason NA and magnification trade against each other.</li>
        </ul>
        <h4>Radial and tangential magnification: when distortion is present</h4>
        <p>The lateral magnification is defined on the axis. If the lens has <T id="distortion">distortion</T>, the magnification changes with the distance from the center, and a small square in the field no longer stays square: its size <b>around</b> the axis follows the <b>tangential magnification</b> h′/h, its size <b>along</b> the radius follows the <b>radial magnification</b> dh′/dh. They are equal only without distortion.</p>
        <RadialTangentialFig />
        <h4>Telescopes and magnifiers: magnification by angle</h4>
        <p>When the object is very far away (a star) or the image is meant for the eye at infinity, sizes are not useful, because both object and image are at infinity. These instruments are rated by how much they enlarge <b>angles</b>.</p>
        <TelescopeFig />
        <h4>Which one should I use?</h4>
        <table className="calc-table pl-which">
          <thead><tr><th>Quantity</th><th>Definition</th><th>Use it for</th><th>Example</th></tr></thead>
          <tbody>
            <tr><td><b>Lateral</b> (transverse, linear)</td><td>m = h′/h = −s′/s</td><td>sizes in a plane across the axis: field of view, pixel size at the sample, image size on the sensor</td><td>40× objective, 6.5 µm camera pixels → 0.16 µm per pixel at the sample</td></tr>
            <tr><td><b>Longitudinal</b> (axial)</td><td>dz′/dz = m² n′/n</td><td>anything along the axis: focusing, z-stacks, depth of field versus depth of focus, imaging 3D objects</td><td>the same 40× objective: 1 µm of sample depth spans 1.6 mm at the camera; a camera at m = 1/50: 1 m of scene depth spans 0.4 mm at the sensor</td></tr>
            <tr><td><b>Angular</b></td><td>u′/u = (n/n′)/m; afocal: −f₁/f₂</td><td>ray angles and beam divergence; telescopes, binoculars, beam expanders</td><td>an 8× binocular; a 5× beam expander leaves the beam 5× wider and 5× less divergent</td></tr>
            <tr><td><b>Magnifying power</b></td><td>250 mm / f</td><td>loupes and eyepieces viewed by eye</td><td>a 25 mm loupe is 10×; a 10× eyepiece after a 40× objective gives 400×</td></tr>
            <tr><td><b>Radial</b> and <b>tangential</b></td><td>dh′/dh and h′/h at field height h</td><td>local shape changes caused by distortion, far from the axis</td><td>barrel distortion in a wide-angle lens squashes faces at the edge of the frame radially</td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <p>For a thin lens in air with Cartesian distances (light toward +z, object at z = −s, image at z′ = s′), 1/s′ + 1/s = 1/f gives</p>
          <div className="eq-box"><Tex block>{"m=\\frac{h'}{h}=-\\frac{s'}{s},\\qquad m_z=\\frac{dz'}{dz}=\\frac{n'}{n}\\,m^2,\\qquad m_u=\\frac{u'}{u}=\\frac{n}{n'}\\,\\frac1m,\\qquad m\\,m_u=\\frac{n}{n'}\\ \\ (\\text{from } n\\,u\\,h=n'u'h')"}</Tex></div>
          <p>With primary distortion h′ = m h(1 + D r²), r = h/h<sub>max</sub>: tangential m<sub>t</sub> = m(1 + D r²) and radial m<sub>r</sub> = m(1 + 3D r²). For an afocal pair separated by f₁ + f₂: θ′/θ = −f₁/f₂ and D′/D = f₂/f₁.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>For a thick system, measure s and s′ from the principal planes, or use Newton's form x x′ = f f′, with x and x′ measured from the front and back focal points: then |m| = f/x = x′/f′ and |dx′/dx| = f f′/x² = (n′/n) m², since f′/f = n′/n. The longitudinal relation is exact only for small axial steps; for a finite depth Δz the image depth is m₁m₂Δz, the product of the lateral magnifications at the two ends. Immersion (n′ ≠ n) also rescales axial distances: focusing 10 µm into water with an air objective moves the focus by about 13 µm in the sample, a common error in z-stacks.</p>
        </AtLevel>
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
          <div className="eq-box"><Tex block>{"\\begin{gathered}NA' = n'\\sin\\alpha', \\qquad N = \\frac{f'}{D_{EP}}, \\qquad N_w = \\frac{1}{2NA'} \\approx \\Big(1-\\frac{m}{m_p}\\Big)N\\ (m<0\\text{ for a real image}),\\\\ NA'_{\\text{aplanatic}} = \\frac{n' D}{2f'},\\\\ NA = |m|\\,NA'\\ (\\text{sine condition})\\end{gathered}"}</Tex></div>
          <p className="small">m<sub>p</sub> = D<sub>XP</sub>/D<sub>EP</sub> is the pupil magnification; for a stop at a thin lens m<sub>p</sub> = 1 and N<sub>w</sub> ≈ (1 − m)N. The object-side NA follows from the image-side one through the magnification.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>For an aplanatic system (sine condition satisfied) the principal "plane" is a sphere of radius f′ centered on the focus, so a ray at height h leaves at sin α′ = h/f′ exactly, giving NA′ = n′D/(2f′) at any aperture. A flat principal plane gives tan α′ = h/f′ instead. Real well-corrected lenses (microscope objectives) are close to aplanatic. See Smith ch. 2–6 and Born & Wolf §4.5.</p>
        </AtLevel>
        <MoreAt level="math" what="the defining equations" />
      </LessonBlock>

      <LessonBlock title="N = f/D: which f, and which D?" kind="exact" id="which-f">
        <p>The f-number is N = f/D, but a real lens has several lengths and several diameters. The <b>f</b> is the <T id="effective-focal-length">effective focal length</T> (EFL): measured from the rear principal plane P′, an imaginary plane where the lens "seems" to bend the light, not from any piece of glass. The <b>D</b> is the diameter of the <T id="entrance-pupil">entrance pupil</T>: the iris as seen through the front of the lens, not the iris itself and not the front glass. Switch between the layouts.</p>
        <WhichFocalLength />
        <Callout kind="misconception" title="The focal length is the distance from the lens to the sensor">Only for a single thin lens focused at infinity. A telephoto lens is shorter than its focal length; a wide-angle (retrofocus) lens has its focus farther from the glass than its focal length. The number printed on the lens (50 mm, 200 mm) is always the EFL.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}\\frac1{f}=\\frac1{f_1}+\\frac1{f_2}-\\frac{d}{f_1f_2},\\qquad \\text{BFD}=f\\Big(1-\\frac{d}{f_1}\\Big),\\\\ N=\\frac{f}{D_{EP}},\\qquad D_{EP}=D_{\\text{stop}}\\cdot\\frac{f_1}{f_1-s}\\ \\ (\\text{stop a distance } s \\text{ behind lens 1})\\end{gathered}"}</Tex></div>
          <p>The EFL is −h/u′: the height of a ray entering parallel to the axis divided by the angle at which it reaches the focus. That is why it sets the image scale (an object at angle θ is imaged at height f·tan θ) and, with D<sub>EP</sub>, the cone angle: NA′ ≈ D<sub>EP</sub>/(2f) = 1/(2N).</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>A thick lens or a lens group has two principal planes, P (front) and P′ (rear), and two focal lengths: the front f measured from P to F and the rear f′ from P′ to F′, with f′/f = n′/n (equal in air). The flange or back focal distance is set by the mechanical design (room for a mirror, a filter, a camera mount); the EFL is set by the required image scale; the entrance-pupil diameter by the required brightness. For a well-corrected lens the "principal plane" is really a sphere (the sine condition), so at large apertures NA′ = 1/(2N) holds exactly while D/(2f) as a tangent would not.</p>
        </AtLevel>
        <MoreAt level="math" what="the two-lens formulas" />
      </LessonBlock>

      <LessonBlock title="Telecentricity: where the stop sits decides the perspective\" kind="exact" id="telecentric">
        <p>The <T id="chief-ray">chief ray</T> from every object point passes through the center of the stop, and in object space it points at the center of the <T id="entrance-pupil">entrance pupil</T>. So the entrance pupil is the camera's center of perspective: objects shrink with their distance from it. Put the stop at the lens's back focal point and the entrance pupil goes to infinity: every chief ray comes in parallel to the axis, and size no longer depends on distance. That is a <T id="telecentric">telecentric</T> lens. Try the four settings, then slide the stop through them.</p>
        <TelecentricLab />
        <Callout kind="key" title="One sentence to remember">Telecentric means "the pupil is at infinity" on that side: the chief rays are parallel to the axis there, so moving the object (object-side) or the sensor (image-side) along the axis blurs the image but does not change its size or position.</Callout>
        <table className="calc-table">
          <thead><tr><th>Type</th><th>Stop</th><th>Chief rays</th><th>Used for</th></tr></thead>
          <tbody>
            <tr><td>Entocentric (ordinary)</td><td>near the lens</td><td>converge toward the entrance pupil</td><td>photography, the eye: natural perspective</td></tr>
            <tr><td>Object-side telecentric</td><td>back focal plane</td><td>parallel in object space</td><td>machine-vision gauging; microscope objectives (stop in the back focal plane)</td></tr>
            <tr><td>Image-side telecentric</td><td>front focal plane</td><td>parallel in image space</td><td>digital-camera and projector lenses: light hits sensor pixels and filters at normal incidence</td></tr>
            <tr><td>Bi-telecentric</td><td>shared focus of two groups (4f)</td><td>parallel on both sides</td><td>metrology: magnification independent of both object and sensor position</td></tr>
            <tr><td>Hypercentric</td><td>beyond the back focal plane</td><td>diverge from a point in front of the object</td><td>inspecting the sides and top of a part in one view</td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"x_{EP}=-\\frac{p\\,f}{p-f}\\ \\xrightarrow{\\;p\\to f\\;}\\ \\infty,\\qquad m(z)=\\frac{h'}{h}=\\frac{f}{f-z}\\ \\text{(stop at lens)},\\qquad \\frac{\\partial m}{\\partial z}=0\\ \\text{(stop at } F'\\text{)}"}</Tex></div>
          <p>p is the stop's distance behind the thin lens; the entrance pupil is its image through the lens. With the stop at F′, a chief ray entering parallel at height h is bent through F′, so its height at any plane behind the lens depends only on h, not on where the object was. The same argument with the stop at F gives parallel chief rays in image space (exit pupil at infinity).</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Telecentricity is specified as the residual chief-ray angle across the field (for example &lt; 0.1°). The front element of an object-side telecentric lens must be at least as large as the field, so such lenses are big and heavy for large parts. In a microscope, putting the stop in the objective's back focal plane makes the objective object-side telecentric, which is why focusing through a sample does not change the magnification, and why the back focal plane is where Köhler illumination images the source and where phase rings and DIC prisms go. Image-side telecentricity relaxes on modern sensors with shifted microlenses, but stays important for color filters, interference filters and 3D measurement by focus.</p>
        </AtLevel>
        <MoreAt level="math" what="where the entrance pupil goes" />
      </LessonBlock>
      <AtLevel min="advanced"><References items={[REFS.smith, REFS.born, REFS.welford]} /></AtLevel>
    </>
  );
}
