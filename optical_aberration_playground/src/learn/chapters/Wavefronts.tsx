/**
 * Chapter: Light, rays and wavefronts.
 */
import { Try } from '../walks/tries';
import { Fold } from '../walks/Walk';
import { RmsWalk, WavefrontErrorWalk } from '../walks/waves';
import { chNum } from '.';
import { useMemo, useState } from 'react';
import { Slider, Segmented, Tex, Kind, useAnimation } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T, useLessonConfig } from '../kit';
import { PointVsAiryFig, RayModelFig, SlopeErrorFig, WaveModelFig } from '../figures';
import { CourseModels } from '../OpticsOverview';
import { MiniMap, wrapPhase } from '../maps';
import { useBundleFor } from '../../state/useBundle';
import { fmt } from '../../viz/format';
import { OplLab, RmsOpdLab, pvOverRms } from '../opl';

export type Profile = 'none' | 'defocus' | 'spherical' | 'coma';
export const PROFILES: { value: Profile; label: string }[] = [
  { value: 'none', label: 'perfect' }, { value: 'defocus', label: 'defocus ρ²' }, { value: 'spherical', label: 'spherical ρ⁴' }, { value: 'coma', label: 'coma section ρ³' },
];
/** Wavefront (in waves) along the meridional section y = ρ ∈ [−1, 1]. */
export const profileW = (p: Profile, A: number) => (y: number) =>
  p === 'none' ? 0 : p === 'defocus' ? A * y * y : p === 'spherical' ? A * y ** 4 : A * y ** 3;

/**
 * Meridional section of a converging wave. The emerging wavefront is the reference sphere (center F,
 * radius R) displaced along its normal by the OPD (exaggerated). Rays are the normals of that curve;
 * later wavefronts are the curves at equal optical path along the rays (Malus–Dupin theorem).
 */
function useGeometry(W: (y: number) => number, exaggeration: number) {
  return useMemo(() => {
    const R = 4, a = 1, NR = 41;
    const ys = Array.from({ length: NR }, (_, i) => -1 + (2 * i) / (NR - 1));
    const sphere = (y: number) => { const h = y * a; return [R - Math.sqrt(R * R - h * h), h]; };
    const surf = (y: number) => {
      const [z0, h] = sphere(y);
      const d0 = [(R - z0) / R, -h / R];
      const w = W(y) * exaggeration;
      return [z0 + w * d0[0], h + w * d0[1]];
    };
    const rays = ys.map((y) => {
      const e = 1e-4;
      const p = surf(y), p1 = surf(y - e), p2 = surf(y + e);
      const tz = p2[0] - p1[0], ty = p2[1] - p1[1];
      let nz = ty, ny = -tz; // normal
      const L = Math.hypot(nz, ny);
      nz /= L; ny /= L;
      if (nz < 0) { nz = -nz; ny = -ny; }
      const t = (R - p[0]) / nz;            // reach the paraxial focal plane z = R
      return { y, p, d: [nz, ny], hit: p[1] + t * ny, w: W(y) };
    });
    return { R, a, rays, sphere };
  }, [W, exaggeration]);
}

function PropagationDemo() {
  const [profile, setProfile] = useState<Profile>('spherical');
  const [A, setA] = useState(1.5);
  const [show, setShow] = useState<'rays' | 'waves' | 'both'>('both');
  const [play, setPlay] = useState(true);
  const [t, setT] = useState(0);
  const [cursor, setCursor] = useState(0.8);
  const [rep, setRep] = useState<'profile' | 'opd' | 'phase' | 'pupil'>('profile');
  useAnimation(play, 0.35, (dt) => setT((v) => (v + dt) % 1));
  const W = useMemo(() => profileW(profile, A), [profile, A]);
  const exag = 0.06; // drawing units per wave
  const g = useGeometry(W, exag);
  const ideal = useGeometry(useMemo(() => () => 0, []), exag);
  const Wpx = 560, Hpx = 250, z0 = -0.35, z1 = 5.2, yR = 1.35;
  const X = (z: number) => ((z - z0) / (z1 - z0)) * Wpx;
  const Y = (y: number) => Hpx / 2 - (y / yR) * (Hpx / 2);
  const spacing = 0.42;
  const waveCurves: { s: number; pts: string }[] = [];
  for (let k = 0; k < 11; k++) {
    const s = (k + t) * spacing;
    if (s > g.R * 0.86) break;
    const pts = g.rays.map((r) => { const ds = s - r.w * exag; return `${X(r.p[0] + ds * r.d[0])},${Y(r.p[1] + ds * r.d[1])}`; }).join(' ');
    waveCurves.push({ s, pts });
  }
  const cr = g.rays.reduce((best, r) => (Math.abs(r.y - cursor) < Math.abs(best.y - cursor) ? r : best), g.rays[0]);
  const cIdeal = ideal.rays.reduce((best, r) => (Math.abs(r.y - cursor) < Math.abs(best.y - cursor) ? r : best), ideal.rays[0]);
  const ys = useMemo(() => Array.from({ length: 121 }, (_, i) => -1 + i / 60), []);
  return (
    <div className="demo">
      <div className="row tight">
        <Segmented small value={profile} onChange={setProfile} options={PROFILES} />
        <Segmented small value={show} onChange={setShow} options={[{ value: 'rays', label: 'rays' }, { value: 'waves', label: 'wavefronts' }, { value: 'both', label: 'both' }]} />
        <button className="btn" onClick={() => setPlay(!play)}>{play ? '❚❚ pause' : '▶ propagate'}</button>
      </div>
      <div className="cols cols-2">
        <Slider label="Aberration amplitude" value={A} min={-3} max={3} step={0.05} unit="λ" onChange={setA} disabled={profile === 'none'} />
        <Slider label="Pupil position of the highlighted ray ρ" value={cursor} min={-1} max={1} step={0.05} onChange={setCursor} />
      </div>
      <svg width="100%" viewBox={`0 0 ${Wpx} ${Hpx}`} className="prop-svg" role="img" aria-label="Rays and wavefronts converging to a focus">
        <line x1={0} x2={Wpx} y1={Y(0)} y2={Y(0)} className="axis" />
        <line x1={X(g.R)} x2={X(g.R)} y1={8} y2={Hpx - 8} className="focal-plane" />
        <text x={X(g.R) + 4} y={16} className="lbl">paraxial focus</text>
        {/* reference sphere at the exit pupil */}
        <polyline points={ideal.rays.map((r) => `${X(r.p[0])},${Y(r.p[1])}`).join(' ')} className="ref-sphere" />
        <text x={X(0) - 4} y={Y(1.08)} className="lbl" textAnchor="middle">exit pupil</text>
        {(show === 'rays' || show === 'both') && g.rays.filter((_, i) => i % 4 === 0).map((r, i) => (
          <line key={i} x1={X(r.p[0])} y1={Y(r.p[1])} x2={X(r.p[0] + 5 * r.d[0])} y2={Y(r.p[1] + 5 * r.d[1])} className="ray" />
        ))}
        {(show === 'waves' || show === 'both') && waveCurves.map((c, i) => <polyline key={i} points={c.pts} className="wave" />)}
        {/* aberrated wavefront leaving the pupil */}
        <polyline points={g.rays.map((r) => `${X(r.p[0])},${Y(r.p[1])}`).join(' ')} className="wave-0" />
        {/* the OPD of the highlighted ray: gap between the reference sphere and the wavefront along the ray */}
        <line x1={X(cIdeal.p[0])} y1={Y(cIdeal.p[1])} x2={X(cr.p[0])} y2={Y(cr.p[1])} className="opd-gap" />
        {(() => { const tt = (g.R + 0.9 - cr.p[0]) / cr.d[0]; return <line x1={X(cr.p[0])} y1={Y(cr.p[1])} x2={X(cr.p[0] + tt * cr.d[0])} y2={Y(cr.p[1] + tt * cr.d[1])} className="ray hl" />; })()}
        <circle cx={X(g.R)} cy={Y(cr.hit)} r={3.5} className="hit" />
        <text x={X(g.R) + 6} y={Y(cr.hit) + 4} className="lbl">ε</text>
      </svg>
      <div className="inline-stats">
        <span>W(ρ={fmt(cursor)}) = {fmt(W(cursor))} λ</span>
        <span>slope dW/dρ = {fmt((W(cursor + 1e-4) - W(cursor - 1e-4)) / 2e-4)} λ</span>
        <span>ray lands {cr.hit === 0 ? 'at' : cr.hit > 0 ? 'above' : 'below'} the paraxial focus</span>
      </div>
      <p className="note">The thick curve is the wavefront as it leaves the exit pupil; the dashed curve is the ideal (reference) sphere centered on the paraxial focus. The short red segment along the highlighted ray is the <T id="opd">optical path difference</T> at that pupil point. Rays are drawn as normals of the wavefront, and later wavefronts are the surfaces reached after equal optical path along those rays. <Kind k="illustrative" /> The OPD is exaggerated roughly 10³× (for a pupil about 1 cm across) so it is visible: real aberrations are a few wavelengths across a pupil of millimeters.</p>
      <div className="row tight">
        <span className="small muted">Same phenomenon, other representations:</span>
        <Segmented small value={rep} onChange={setRep} options={[{ value: 'profile', label: 'OPD profile' }, { value: 'opd', label: 'OPD map' }, { value: 'phase', label: 'phase (wrapped)' }, { value: 'pupil', label: 'pupil amplitude' }]} />
      </div>
      <div className="rep-box">
        {rep === 'profile' && <LinePlot height={170} xLabel="pupil coordinate ρ (meridional section)" yLabel="W (waves)" series={[{ x: ys, y: ys.map(W), label: 'W(ρ)' }]} vlines={[{ x: cursor, color: '#d9532c' }]} legend="none" />}
        {rep === 'opd' && <MiniMap f={(r, th) => W(r * Math.sin(th) * (profile === 'coma' ? 1 : 0) + (profile === 'coma' ? 0 : r))} deps={[profile, A]} colorbar size={190} title="W(x, y) in waves (rotationally symmetric terms use ρ; coma uses y)" />}
        {rep === 'phase' && <MiniMap f={(r, th) => wrapPhase(2 * Math.PI * W(profile === 'coma' ? r * Math.sin(th) : r))} deps={[profile, A]} cmap="viridis" symmetric={false} colorbar size={190} title="phase 2πW/λ, wrapped to (−π, π]" />}
        {rep === 'pupil' && <MiniMap f={() => 1} cmap="gray" symmetric={false} size={170} title="amplitude A(x, y): uniform, clear circular pupil" />}
        <p className="note">{{
          profile: 'The OPD along a line through the pupil center. Its height is how far (in wavelengths of path) the real wave is ahead of or behind the ideal sphere.',
          opd: 'The same OPD over the whole pupil. A 3D plot of this map is a picture of the OPD, not the literal shape of the traveling wave: the real wavefront is a sphere of radius ≈ the image distance with these tiny deviations on top.',
          phase: 'Interferometers and the diffraction calculation see the phase 2πW/λ. One fringe (one color cycle) is one wavelength of OPD.',
          pupil: 'The pupil function is P = A·exp(i2πW/λ): an amplitude (which light gets through) and a phase (the wavefront). Here the amplitude is uniform; the chapter on apertures and pupils explains which surface sets the edge.',
        }[rep]}</p>
      </div>
    </div>
  );
}

export function GeomVsWave({ initialA = 0.5 }: { initialA?: number }) {
  const [A, setA] = useState(initialA);
  const [fnum, setFnum] = useState(8);
  const cfg = useLessonConfig((c) => { c.classical.W040 = A * c.wavelength; c.classical.W020 = -A * c.wavelength; c.system.apertureValue = fnum; c.sampling.psfFovAiry = 8; }, [A, fnum]);
  const { data: b } = useBundleFor(cfg, 'learn-ch1-gw', { throughFocus: false });
  const ratio = b ? b.spot.rms / b.metrics.airyRadius : 0;
  const half = b ? (b.psf.n * b.psf.dx) / 2 : 1;
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Spherical aberration (ρ⁴ term, refocused to best focus)" value={A} min={0} max={6} step={0.05} unit="λ" onChange={setA} />
        <Slider label="f-number" value={fnum} min={2} max={22} log unit="f/#" onChange={setFnum} />
      </div>
      {b ? (
        <div className="row">
          <div style={{ flex: '1 1 240px' }}>
            <Heatmap data={b.psf.data} nx={b.psf.n} ny={b.psf.n} cmap="inferno" extent={[-half, half, -half, half]} xLabel="x (µm)" yLabel="y (µm)" title="wave optics: diffraction PSF + geometric rays (dots)" maxWidth={330} colorbar={false}
              overlay={{ scatter: { pts: b.spot.pts, color: 'rgba(120,200,255,0.7)' }, circles: [{ x: 0, y: 0, r: b.metrics.airyRadius, color: '#7fd1ff', dash: true, label: 'Airy' }] }} />
          </div>
          <div style={{ flex: '1 1 200px' }} className="stats">
            <div className="stat"><span className="stat-label">Geometric RMS spot radius</span><span className="stat-value">{fmt(b.spot.rms)} µm</span></div>
            <div className="stat"><span className="stat-label">Airy radius 0.61λ/NA</span><span className="stat-value">{fmt(b.metrics.airyRadius)} µm</span></div>
            <div className="stat"><span className="stat-label"><T id="strehl">Strehl ratio</T></span><span className="stat-value">{fmt(b.metrics.strehl)}</span></div>
            <div className="stat emph"><span className="stat-label">Regime</span><span className="stat-value">{ratio < 0.3 ? 'diffraction dominates' : ratio < 2 ? 'both matter' : 'aberration dominates'}</span></div>
            <p className="note">When the ray spot is much smaller than the Airy disk, rays say "perfect" but diffraction still sets the size. When the spot is several Airy radii, rays predict the blur size well, but not the fine interference structure. <Kind k="numerical" /></p>
          </div>
        </div>
      ) : <div className="placeholder">computing…</div>}
    </div>
  );
}

function PvRmsTable() {
  const rows = useMemo(() => [
    { name: 'Defocus Z₂⁰', n: 2, m: 0 }, { name: 'Astigmatism Z₂²', n: 2, m: 2 }, { name: 'Coma Z₃¹', n: 3, m: 1 },
    { name: 'Trefoil Z₃³', n: 3, m: 3 }, { name: 'Spherical Z₄⁰', n: 4, m: 0 }, { name: 'Secondary spherical Z₆⁰', n: 6, m: 0 },
  ].map((r) => ({ ...r, ratio: pvOverRms(r.n, r.m) })), []);
  return (
    <table className="calc-table">
      <thead><tr><th>Shape (Zernike mode, best focus and tilt already included)</th><th>PV / RMS</th><th>PV when RMS = λ/14</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{fmt(r.ratio, 3)}</td><td>λ/{fmt(14 / r.ratio, 3)}</td></tr>)}</tbody>
    </table>
  );
}

export default function WavefrontsChapter() {
  return (
    <>
      <LessonBlock title="Which model of light does this course use?" kind="illustrative" id="models">
        <p>There is one physics of light and several models of it, each simpler than the one around it and valid in a narrower range. Aberration theory needs four of them: <T id="paraxial">paraxial optics</T> to lay out the system, <T id="ray-optics">ray optics</T> for ray errors, <T id="wave-optics">wave optics</T> for the wavefront W, and <T id="fourier-optics">Fourier optics</T> for the PSF and MTF. Click a box to see what each model pictures.</p>
        <CourseModels />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{'\\underbrace{\\nabla\\times\\nabla\\times\\mathbf E=-\\tfrac{n^2}{c^2}\\partial_t^2\\mathbf E}_{\\text{Maxwell}}\\ \\to\\ \\underbrace{\\nabla^2u+k^2u=0}_{\\text{scalar wave}}\\ \\xrightarrow{\\ u=Ae^{ik_0S},\\ \\lambda\\to0\\ }\\ \\underbrace{|\\nabla S|=n}_{\\text{rays}}\\ \\xrightarrow{\\ \\sin\\theta\\approx\\theta\\ }\\ \\text{paraxial}'}</Tex></div>
          <p>Each arrow is an approximation: drop the coupling between field components (homogeneous media, moderate angles), let the wavelength go to zero (details ≫ λ), then keep only first order in the angles. The wavefront W of this course is the phase S of the scalar wave, measured against a sphere.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Substituting u = A e<sup>ik₀S</sup> into the Helmholtz equation and collecting powers of k₀ gives the eikonal equation |∇S|² = n² at order k₀² and the transport equation ∇·(A²∇S) = 0 (energy conservation along ray tubes) at order k₀; the neglected term ∇²A/k₀² is what diffraction restores. Geometric optics fails where A changes over a wavelength: at shadow edges and at foci and caustics.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Rays, wavefronts and optical path" kind="illustrative" id="rays">
        <p>A <T id="ray">ray</T> is the direction in which light energy travels. A <T id="wavefront">wavefront</T> is a surface of constant phase: every point on it has traveled the same <T id="opl">optical path length</T> (geometric length × refractive index) from the source. Rays are perpendicular to wavefronts, so knowing one gives the other.</p>
        <p>A perfect lens turns the incoming wave into a sphere centered on the image point. A real lens produces a wave that is slightly ahead or behind that sphere at different places in the <T id="pupil">pupil</T> (the opening the light passes through, Chapter {chNum('apertures')}). That small difference, measured in path length, is the <T id="opd">optical path difference (OPD)</T> or <T id="wavefront-error">wavefront error</T> W.</p>
        <WavefrontErrorWalk />
        <p>Now watch the same thing in motion: the wave travels to the focus, and each ray follows the piece of wave it belongs to.</p>
        <PropagationDemo />
        <SlopeErrorFig />
        <Callout kind="key">The wavefront tilts where W has a slope, so the ray (its normal) tilts too and misses the ideal image point. That is why the <T id="gradient">gradient</T> of W, not its height, sets how far a ray deviates. Try the coma section: the ray errors all go to one side.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{'\\begin{gathered}\\text{OPL} = \\int n\\,ds,\\\\ W(\\rho) = \\text{OPL}(\\text{chief ray} \\to \\text{ref. sphere}) - \\text{OPL}(\\text{ray at } \\rho \\to \\text{ref. sphere}),\\\\ \\varepsilon \\approx -\\frac{1}{NA\'}\\,\\frac{\\partial W}{\\partial \\rho}\\end{gathered}'}</Tex></div>
          <p>Here ρ is the normalized pupil coordinate (0 at the center, 1 at the edge), NA′ the image-side <T id="na">numerical aperture</T> and ε the transverse ray error in the image plane (same length unit as W). Positive W means the real wave is ahead of the reference sphere (closer to the image) at that pupil point.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The ray–wavefront duality is the eikonal equation |∇S| = n: rays are the orthogonal trajectories of the surfaces S = const (Malus–Dupin theorem). The relation ε = −(R/n′)∂W/∂y with y the physical pupil coordinate and R the reference radius becomes ε = −∂W/∂ρ / NA′ after normalizing y = ρ·R·NA′/n′ (Welford ch. 6; Mahajan Part I). It is a first-order result in W: it assumes the wave is close to the reference sphere and the image plane is near focus.</p>
          <p>The animation propagates the wavefront by moving each point an equal distance along its normal (a parallel curve). This is exact in a homogeneous medium until the curves reach the caustic near focus, where wave optics is needed. It is drawn only up to that region.</p>
        </AtLevel>
        <MoreAt level="math" what="the OPD and ray-error equations" />
      </LessonBlock>

      <LessonBlock title="Optical path length: why the refractive index matters" kind="exact" id="opl">
        <p>Light moves more slowly in glass than in air: at speed c/n, where n is the <T id="refractive-index">refractive index</T>. The <T id="opl">optical path length</T> (OPL) converts that slowness into a distance: it is the length light would have covered in vacuum in the same time. In a <b>homogeneous</b> medium (n the same everywhere) it is just n × the geometric length. In an <b>inhomogeneous</b> medium (n changes from place to place, as in a GRIN lens, hot air or a cell) you add up n along the path: OPL = ∫ n ds.</p>
        <Try id="opl" />
        <OplLab />
        <Callout kind="key" title="Three things the optical path explains">(1) Phase: a wave that has traveled an OPL of L has a phase 2πL/λ, so two paths <T id="interference">interfere</T> according to the difference of their OPLs. (2) Refraction: a wavefront is a surface of equal OPL, so where n is higher the wavefront lags and turns, and the ray bends toward the higher index (Snell's law is the special case of a sharp boundary). (3) Imaging: a perfect image point is one that every ray reaches with the same OPL (Fermat's principle); the OPD W is how much a real ray's OPL differs from that.</Callout>
        <Fold title="Four everyday examples with numbers">
          <table className="calc-table">
            <thead><tr><th>Example (λ = 550 nm)</th><th>n</th><th>Geometric length</th><th>Extra optical path (n − 1)L</th></tr></thead>
            <tbody>
              <tr><td>Microscope coverslip #1.5</td><td>1.52</td><td>170 µm</td><td>88 µm ≈ 160 waves: why objectives are designed for a specific coverslip</td></tr>
              <tr><td>A cell in water (refractive index difference)</td><td>1.36 vs 1.333</td><td>5 µm</td><td>0.14 µm ≈ 0.25 wave: invisible in brightfield, the basis of phase contrast</td></tr>
              <tr><td>1 m of air at sea level</td><td>1.00027</td><td>1 m</td><td>0.27 mm ≈ 500 waves; temperature changes of 1 °C shift it by ~1 µm (turbulence, "seeing")</td></tr>
              <tr><td>10 mm BK7 window in a converging beam</td><td>1.517</td><td>10 mm</td><td>shifts the focus by L(1 − 1/n) = 3.4 mm and adds spherical aberration</td></tr>
            </tbody>
          </table>
        </Fold>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}\\text{OPL}=\\int_A^B n(\\mathbf r)\\,ds = c\\,t_{A\\to B},\\qquad \\phi = \\frac{2\\pi}{\\lambda_0}\\,\\text{OPL},\\qquad \\lambda_{\\text{medium}}=\\frac{\\lambda_0}{n},\\\\ \\text{homogeneous: OPL}=nL,\\qquad \\delta\\text{OPL}=0\\ \\text{(Fermat)},\\qquad \\frac{d}{ds}\\Big(n\\frac{d\\mathbf r}{ds}\\Big)=\\nabla n\\end{gathered}"}</Tex></div>
          <p>The last equation is the ray equation: in a homogeneous medium ∇n = 0 and rays are straight; otherwise they curve toward increasing n. For an index that depends only on the height y it becomes y″ = (1 + y′²)(∂n/∂y)/n, which the graded-index view integrates. A parabolic profile n = n₀(1 − g²r²/2) gives, for paraxial rays, y(z) = y₀cos(gz) + (y′₀/g)sin(gz): every ray from an axial point returns to the axis after a half pitch π/g. For steep rays the parabola focuses slightly short (it has spherical aberration); the profile n₀ sech(gr), which the demonstration uses and which equals the parabola near the axis, focuses every meridional ray exactly.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Two further subtleties. Pulses travel at the group velocity, governed by the group index n<sub>g</sub> = n − λ dn/dλ (about 1.55 for BK7 at 550 nm, compared with n = 1.52), so the time delay of a pulse and the phase delay of a wave differ; the femtosecond-pulse lessons in Chapter {chNum('microscopy-methods')} use this. And Fermat's principle asks for a <i>stationary</i> path, not always the shortest: in an image every ray path has the same OPL, and the path to a concave mirror's focus can be a maximum.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="One number for a whole wavefront: peak-to-valley and RMS" kind="exact" id="rms-opd">
        <p>The OPD W is a whole map over the pupil. Two numbers are used to summarize it. The <T id="peak-to-valley">peak-to-valley</T> (PV) is the highest point minus the lowest. The <T id="rms-wavefront-error">RMS wavefront error</T> σ is the standard deviation of W over the pupil area. Change the shape and the amount below and compare them.</p>
        <RmsWalk />
        <RmsOpdLab />
        <PvRmsTable />
        <Callout kind="misconception" title="“λ/4 peak-to-valley” and “λ/14 RMS” are the same criterion">Only for pure defocus, where PV/RMS = 3.5. For coma or for higher-order and random errors the ratio is larger, so a λ/4 PV specification can be stricter or looser than λ/14 RMS. The image quality (Strehl ratio, Chapter {chNum('imaging')}) follows the RMS, which is why modern specifications quote RMS, with PV kept to catch sharp defects.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\sigma^2=\\frac{1}{\\pi}\\int_0^{2\\pi}\\!\\!\\int_0^1 \\big(W-\\bar W\\big)^2\\rho\\,d\\rho\\,d\\theta=\\sum_{j\\ge 2} c_j^2\\ \\text{(normalized Zernike)},\\qquad S\\approx e^{-(2\\pi\\sigma/\\lambda)^2}"}</Tex></div>
          <p>The ρ in the integral is the area weighting: the outer rim of the pupil counts more than the center. With normalized Zernike coefficients (Chapter {chNum('zernike')}) the RMS is just the root-sum-square of the coefficients, piston excluded; tilt is usually excluded too, because it moves the image without blurring it.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Interferometer reports often give PV and RMS after removing piston, tilt and power (focus), since those come from the alignment of the test, not from the surface. A PV measured on noisy data grows with the number of pixels (it is an extreme value), so robust variants such as PVr = PV of a 36-term Zernike fit + 3 × RMS of the residual are used for specifications. For a surface measured in reflection, the wavefront error is twice the surface error; in transmission it is (n − 1) times the thickness error.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Geometric optics versus wave optics: when does diffraction matter?" kind="numerical" id="when-diffraction">
        <p>Geometric (ray) optics predicts that a perfect lens focuses to a point. Light is a wave, so even a perfect lens forms a blurred spot, the <T id="airy">Airy pattern</T>, whose size is set by the wavelength and the <T id="na">NA</T>. The PSF below is computed by the wave model (<T id="psf">PSF</T>); the dots are where the rays land.</p>
        <div className="fig-grid"><RayModelFig /><WaveModelFig /></div>
        <PointVsAiryFig />
        <Try id="when-diffraction" />
        <GeomVsWave />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{'\\begin{gathered}r_{\\text{Airy}} = 0.61\\,\\frac{\\lambda}{NA\'}\\quad\\text{(first dark ring)},\\\\ \\text{diffraction matters when } \\sigma_{\\text{spot}} \\lesssim r_{\\text{Airy}}\\ (\\text{roughly } W_{\\text{RMS}} \\lesssim \\lambda/8\\text{–}\\lambda/4\\text{, depending on the aberration})\\end{gathered}'}</Tex></div>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The ray spot is computed from the same wavefront by ε = −∇W/NA′ on a grid of pupil points; the PSF is |FT{'{'}A·e<sup>i2πW/λ</sup>{'}'}|² with the scalar Debye model. The two converge in the limit of large aberration (stationary-phase approximation of the diffraction integral) — a geometric-optics regime that is never reached for W of a fraction of a wave.</p>
        </AtLevel>
        <p>Where the spreading of light comes from, how it makes the bright and dark orders of a grating, and how coherence changes it, is the subject of <ChapterRef id="diffraction" />.</p>
        <ExploreButton what="balanced spherical aberration" preset={(A) => { A.classical.W040 = 2 * A.wavelength; A.classical.W020 = -2 * A.wavelength; }} />
      </LessonBlock>

      <AtLevel min="advanced"><References items={[REFS.born, REFS.welford, REFS.mahajan, REFS.goodman]} /></AtLevel>
    </>
  );
}
