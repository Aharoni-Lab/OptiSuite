/**
 * Interactive figures for the space-telescope chapter. Physics in telescopeLogic.ts.
 */
import { useMemo, useState } from 'react';
import { Segmented, Slider, Toggle } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { T } from '../kit';
import { fmt } from '../../viz/format';
import {
  STAGES, alignedOffsets, annulusMean, circlePupil, coronagraphImage, diffractionArcsec, dmCorrect, jwstPupil, marechal,
  maxRmsForStrehl, perfectPeak, phaseScreen, psf, psfEllipticity, rmsPhase, segmentPhase, stageSegments, type Pupil, type Stage,
} from './telescopeLogic';

function crop(img: Float64Array, n: number, half: number, dx = 0, dy = 0) {
  const m = 2 * half, out = new Float64Array(m * m), c = n / 2;
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    const sx = c - half + x + dx, sy = c - half + y + dy;
    out[y * m + x] = sx >= 0 && sy >= 0 && sx < n && sy < n ? img[sy * n + sx] : 0;
  }
  return out;
}
function masked(p: Pupil, v: Float64Array, scale = 1) {
  const out = new Float64Array(v.length);
  for (let k = 0; k < v.length; k++) out[k] = p.amp[k] ? v[k] * scale : NaN;
  return out;
}
const sci = (v: number) => (v === 0 ? '0' : v < 1e-3 ? v.toExponential(1).replace('e-', '×10⁻').replace(/⁻(\d+)/, (_, d) => '⁻' + [...d].map((c: string) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join('')) : fmt(v, 3));

/* ------------------------------------------------------------------ why space */

export function SeeingCalc() {
  const [d, setD] = useState(2.4);
  const [lam, setLam] = useState(0.5);
  const [seeing, setSeeing] = useState(0.8);
  const diff = diffractionArcsec(lam * 1e-6, d);
  const W = 520, x = (v: number) => 20 + (Math.log10(v) + 2.3) / 2.6 * (W - 40);
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Mirror diameter D" value={d} min={0.1} max={10} step={0.1} unit="m" log onChange={setD} />
        <Slider label="Wavelength λ" value={lam} min={0.4} max={5} step={0.05} unit="µm" log onChange={setLam} />
        <Slider label={<T id="seeing">Atmospheric seeing</T>} value={seeing} min={0.3} max={2} step={0.05} unit="″" onChange={setSeeing} />
      </div>
      <svg viewBox={`0 0 ${W} 86`} className="sp-bar" role="img" aria-label="Diffraction limit versus seeing on a logarithmic angle scale">
        <line x1={20} x2={W - 20} y1={46} y2={46} stroke="var(--muted)" />
        {[0.01, 0.03, 0.1, 0.3, 1, 2].map((v) => <g key={v}><line x1={x(v)} x2={x(v)} y1={42} y2={50} stroke="var(--muted)" /><text x={x(v)} y={64} textAnchor="middle" className="sp-tiny">{v}″</text></g>)}
        <circle cx={x(diff)} cy={46} r={6} fill="#2f6fdb" /><text x={x(diff)} y={30} textAnchor="middle" className="sp-small" fill="#2f6fdb">diffraction {fmt(diff, 2)}″</text>
        <circle cx={x(seeing)} cy={46} r={6} fill="#e07a1f" /><text x={x(seeing)} y={18} textAnchor="middle" className="sp-small" fill="#e07a1f">seeing {fmt(seeing, 2)}″</text>
        <text x={W / 2} y={82} textAnchor="middle" className="sp-tiny">angular size of a star image (log scale; smaller is sharper)</text>
      </svg>
      <p className="note">{diff < seeing ? <>From the ground, the atmosphere blurs this telescope {fmt(seeing / diff, 2)}× more than diffraction does: without adaptive optics, a bigger mirror collects more light but gives no sharper images. In space the diffraction limit is what you get, so the telescope’s own aberrations become the only thing standing between you and it.</> : <>At this wavelength and size, diffraction is already larger than the seeing: the atmosphere is not the limit (infrared light is still largely absorbed by the air and swamped by its thermal glow, which is another reason to go to space).</>}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ Strehl budget */

export function StrehlBudget() {
  const [lam, setLam] = useState(2);
  const [rms, setRms] = useState(100);
  const sigma = (2 * Math.PI * rms) / (lam * 1000), S = marechal(sigma), lim = maxRmsForStrehl(lam * 1000);
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Wavelength λ" value={lam} min={0.5} max={10} step={0.05} unit="µm" log onChange={setLam} />
        <Slider label="Total wavefront error (rms)" value={rms} min={5} max={400} step={1} unit="nm" log onChange={setRms} />
      </div>
      <table className="calc-table">
        <tbody>
          <tr><td><T id="strehl">Strehl ratio</T> (<T id="marechal">Maréchal</T>) exp[−(2πσ/λ)²]</td><td><b>{fmt(S, 3)}</b></td><td className="muted">{S >= 0.8 ? 'diffraction limited (≥ 0.8)' : 'not diffraction limited'}</td></tr>
          <tr><td>Largest error for Strehl 0.8 at this λ</td><td><b>{fmt(lim, 3)} nm</b></td><td className="muted">≈ λ/13. Shared equally among 10 independent sources, each may have {fmt(lim / Math.sqrt(10), 2)} nm (errors add as the root of the sum of squares)</td></tr>
        </tbody>
      </table>
      <p className="note">The same mirror can be diffraction limited in the infrared and not in visible light: the rule is a fraction of the wavelength. JWST’s requirement was to be diffraction limited at 2 µm, about 150 nm rms for everything together (polishing, alignment, temperature and the instruments), shared out in a detailed error budget.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ Hubble's spherical aberration */

export function HubbleLab() {
  const [w040, setW040] = useState(3);
  const [fixed, setFixed] = useState(false);
  const [refocus, setRefocus] = useState(true);
  const N = 128, D = 48;
  const p = useMemo(() => circlePupil(N, D, 0.33, true), []);
  const { img, strehl } = useMemo(() => {
    const ph = new Float64Array(N * N), c = N / 2, R = D / 2, w = fixed ? 0.02 * w040 : w040;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const r2 = ((i - c + 0.5) ** 2 + (c - j - 0.5) ** 2) / (R * R);
      ph[j * N + i] = 2 * Math.PI * w * (r2 * r2 - (refocus ? r2 : 0));
    }
    const im = psf(p, ph);
    return { img: im, strehl: Math.max(...im) / perfectPeak(p) };
  }, [w040, fixed, refocus, p]);
  const peak = perfectPeak(p);
  return (
    <div className="demo">
      <div className="row tight">
        <div style={{ flex: '1 1 260px' }}><Slider label="Spherical aberration W₀₄₀ (waves)" value={w040} min={0} max={6} step={0.05} onChange={setW040} /></div>
        <Toggle label="best focus" value={refocus} onChange={setRefocus} />
        <Toggle label="add the corrective optics (1993)" value={fixed} onChange={setFixed} />
      </div>
      <div className="sp-pair">
        <figure><Heatmap data={crop(img, N, 32)} nx={64} ny={64} cmap="inferno" log logDecades={4} vmin={peak * 1e-4} vmax={peak} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={240} /><figcaption>star image (log scale)</figcaption></figure>
        <figure><Heatmap data={crop(img, N, 32)} nx={64} ny={64} cmap="inferno" vmin={0} vmax={peak} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={240} /><figcaption>same image, linear: peak {fmt(100 * strehl, 2)}% of perfect</figcaption></figure>
      </div>
      <p className="note">{fixed ? 'With the corrective optics the halo is gone: the cross is the diffraction pattern of the four-vane spider holding the secondary mirror.' : strehl < 0.3 ? 'Most of the light ends up in a wide halo; only a small core is left. Bright stars still looked like stars, but faint objects next to them were lost.' : 'A small amount of spherical aberration: the core keeps most of the light.'} Schematic pupil: 2.4 m circle, 33% central obscuration, four-vane spider; the amount of aberration is illustrative.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ telescope designs */

type Design = 'cass' | 'rc' | 'tma';
const DESIGNS: Record<Design, { name: string; coma: number; astig: number; curv: number; used: string; fixes: string }> = {
  cass: { name: 'Classical Cassegrain', coma: 1.4, astig: 0.25, curv: 0.35, used: 'many older telescopes', fixes: 'parabolic primary, hyperbolic secondary: no spherical aberration on axis, but coma grows linearly with field angle' },
  rc: { name: 'Ritchey–Chrétien', coma: 0, astig: 0.45, curv: 0.4, used: 'Hubble, most large ground telescopes', fixes: 'both mirrors hyperbolic: spherical aberration and coma corrected (aplanatic); astigmatism and field curvature remain, limiting the sharp field' },
  tma: { name: 'Three-mirror anastigmat', coma: 0, astig: 0, curv: 0, used: 'JWST, Roman', fixes: 'a third curved mirror gives enough freedom to cancel spherical aberration, coma and astigmatism, and to flatten the field' },
};

function spot(d: Design, H: number) {
  const s = DESIGNS[d], pts: [number, number][] = [];
  for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
    const px = i / 9, py = j / 9, r2 = px * px + py * py; if (r2 > 1) continue;
    // W = coma H ρ³ cosθ + astig H² ρ² cos²θ + curv H² ρ²  (θ from the field direction y), plus a small 5th-order residual for the TMA
    const ex = -(s.coma * H * 2 * px * py + 2 * s.curv * H * H * px + (d === 'tma' ? 0.04 * H ** 4 * 6 * r2 * r2 * px : 0));
    const ey = -(s.coma * H * (r2 + 2 * py * py) + 2 * s.astig * H * H * py + 2 * s.curv * H * H * py + (d === 'tma' ? 0.04 * H ** 4 * 6 * r2 * r2 * py : 0));
    pts.push([ex, ey]);
  }
  return pts;
}

export function DesignsLab() {
  const [d, setD] = useState<Design>('rc');
  const W = 520, cell = 150, sc = 14;
  return (
    <div className="demo">
      <Segmented value={d} onChange={setD} options={(Object.keys(DESIGNS) as Design[]).map((k) => ({ value: k, label: DESIGNS[k].name }))} />
      <svg viewBox={`0 0 ${W} 190`} className="sp-spots" role="img" aria-label="Spot diagrams at three field positions">
        {[0, 0.6, 1].map((H, k) => {
          const cx = 20 + cell / 2 + k * (cell + 15), cy = 85;
          return (
            <g key={H}>
              <rect x={cx - cell / 2} y={cy - cell / 2 + 5} width={cell} height={cell - 10} rx={8} className="sp-cell" />
              <circle cx={cx} cy={cy} r={6} className="sp-airy" />
              {spot(d, H).map(([x, y], i) => <circle key={i} cx={cx + x * sc} cy={cy - y * sc} r={1.2} fill="#2f6fdb" />)}
              <text x={cx} y={cy + cell / 2 + 14} textAnchor="middle" className="sp-small">{H === 0 ? 'center of the field' : H === 1 ? 'edge of the field' : '60% of the field'}</text>
            </g>
          );
        })}
      </svg>
      <p className="note"><b>{DESIGNS[d].name}</b> ({DESIGNS[d].used}): {DESIGNS[d].fixes}. The circle is the diffraction (Airy) disk; spots inside it are as good as perfect. Illustrative amounts.</p>
      <table className="calc-table sp-seidel">
        <thead><tr><th>Seidel term</th><th>field dependence</th><th>Cassegrain</th><th>Ritchey–Chrétien</th><th>TMA</th></tr></thead>
        <tbody>
          <tr><td>spherical aberration</td><td>H⁰</td><td>✓ corrected</td><td>✓</td><td>✓</td></tr>
          <tr><td>coma</td><td>H¹</td><td>✗</td><td>✓</td><td>✓</td></tr>
          <tr><td>astigmatism</td><td>H²</td><td>✗</td><td>✗</td><td>✓</td></tr>
          <tr><td>field curvature</td><td>H²</td><td>✗</td><td>✗</td><td>✓ (flat field possible)</td></tr>
          <tr><td>distortion</td><td>H³</td><td>small</td><td>small</td><td>small, calibrated</td></tr>
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ diffraction spikes */

type Ap = 'hubble' | 'jwst' | 'clear';
export function SpikesLab() {
  const [ap, setAp] = useState<Ap>('jwst');
  const N = 256, D = 100;
  const p = useMemo(() => (ap === 'jwst' ? jwstPupil(N, D) : ap === 'hubble' ? circlePupil(N, D, 0.33, true) : circlePupil(N, D)), [ap]);
  const img = useMemo(() => psf(p), [p]);
  const peak = perfectPeak(p);
  return (
    <div className="demo">
      <Segmented value={ap} onChange={setAp} options={[{ value: 'jwst', label: 'JWST-like: 18 hexagons, 3 struts' }, { value: 'hubble', label: 'Hubble-like: obscured circle, 4 vanes' }, { value: 'clear', label: 'clear circle' }]} />
      <div className="sp-pair">
        <figure><Heatmap data={crop(p.amp, N, 60)} nx={120} ny={120} cmap="gray" vmin={0} vmax={1} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={220} /><figcaption>pupil (what the star sees)</figcaption></figure>
        <figure><Heatmap data={crop(img, N, 64)} nx={128} ny={128} cmap="inferno" log logDecades={5} vmin={peak * 1e-5} vmax={peak} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={260} /><figcaption>star image, log scale (perfectly aligned)</figcaption></figure>
      </div>
      <p className="note">{ap === 'jwst' ? 'Six bright spikes come from the hexagon edges (each straight edge sends light perpendicular to itself); the vertical strut adds the two fainter horizontal spikes, for eight in all.' : ap === 'hubble' ? 'The four vanes of the spider make the familiar four-pointed cross; the central obscuration moves a little light from the core into the rings.' : 'A clear circle gives only rings: the Airy pattern.'} Spikes are not aberrations: they appear even in a perfect telescope, and are set by the shape of the pupil.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ JWST phasing */

export function PhasingLab() {
  const [stage, setStage] = useState<Stage>('deployed');
  const [lam, setLam] = useState(2);
  const [seed, setSeed] = useState(7);
  const [log, setLog] = useState(true);
  const N = 256, D = 104;
  const p = useMemo(() => jwstPupil(N, D), []);
  const segs = useMemo(() => stageSegments(stage, 18, seed), [stage, seed]);
  const shift = useMemo(() => (stage === 'aligned' ? alignedOffsets(p, 1.05) : undefined), [stage, p]);
  const phase = useMemo(() => segmentPhase(p, segs, lam * 1000, shift), [p, segs, lam, shift]);
  const img = useMemo(() => psf(p, phase), [p, phase]);
  const peak = perfectPeak(p), strehl = Math.max(...img) / peak;
  const opd = useMemo(() => {
    // wavefront map in nm (without the display tilt used for the "aligned" pattern)
    const ph = segmentPhase(p, segs, lam * 1000);
    return masked(p, ph, (lam * 1000) / (2 * Math.PI));
  }, [p, segs, lam]);
  const rmsNm = (rmsPhase(p, segmentPhase(p, segs, lam * 1000)) * lam * 1000) / (2 * Math.PI);
  const lim = stage === 'deployed' || stage === 'aligned' ? 3000 : stage === 'stacked' ? 3000 : stage === 'coarse' ? 400 : 60;
  const st = STAGES.find((s) => s.id === stage)!;
  return (
    <div className="demo">
      <div className="sp-stages">{STAGES.map((s) => <button key={s.id} className={`chip ${s.id === stage ? 'on' : ''}`} aria-pressed={s.id === stage} onClick={() => setStage(s.id)}>{s.label}</button>)}</div>
      <div className="row tight">
        <div style={{ flex: '1 1 240px' }}><Slider label="Observing wavelength" value={lam} min={0.9} max={5} step={0.05} unit="µm" onChange={setLam} /></div>
        <Toggle label="log scale" value={log} onChange={setLog} />
        <button className="btn" onClick={() => setSeed((s) => s + 1)}>New random errors</button>
      </div>
      <div className="sp-pair">
        <figure><Heatmap data={crop(opd, N, 56)} nx={112} ny={112} cmap="coolwarm" vmin={-lim} vmax={lim} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={220} nanColor="rgba(0,0,0,0)" /><figcaption>wavefront error, ±{lim} nm color range</figcaption></figure>
        <figure><Heatmap data={crop(img, N, 64)} nx={128} ny={128} cmap="inferno" log={log} logDecades={4} vmin={log ? peak * 1e-4 : 0} vmax={log ? peak : Math.max(...img)} colorbar={false} axes={false} aspect={1} origin="upper" maxWidth={260} /><figcaption>star image in NIRCam{log ? ' (log scale)' : ' (linear, own brightest pixel)'}</figcaption></figure>
      </div>
      <table className="calc-table">
        <tbody>
          <tr><td>Wavefront error (rms)</td><td><b>{rmsNm > 1000 ? `${fmt(rmsNm / 1000, 3)} µm` : `${fmt(rmsNm, 3)} nm`}</b></td><td className="muted">target for diffraction-limited imaging at 2 µm: about 150 nm for the whole observatory</td></tr>
          <tr><td>Strehl ratio (peak ÷ perfect peak)</td><td><b>{fmt(strehl, 3)}</b></td><td className="muted">{strehl > 0.8 ? 'diffraction limited at this wavelength' : rmsNm > (lam * 1000) / 6 ? 'errors far larger than the wavelength: the Maréchal formula no longer applies' : `Maréchal estimate ${fmt(marechal((2 * Math.PI * rmsNm) / (lam * 1000)), 3)}`}</td></tr>
        </tbody>
      </table>
      <p className="sp-story">{st.story}</p>
      <p className="note">Simplified: rigid-body segment errors only, no polishing errors or detector sampling; the sequence and the sensors are those used in 2022, the numbers are illustrative.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ Roman: field-dependent PSF */

export function RomanFieldLab() {
  const [astig, setAstig] = useState(0.12);
  const [coma, setComa] = useState(0.05);
  const [focus, setFocus] = useState(0.06);
  const W = 540, H = 330;
  // 18 detectors in a 6 × 3 arc, off-axis field (center at H = 0.65 above the axis)
  const dets: { x: number; y: number }[] = [];
  for (let c = 0; c < 6; c++) for (let r = 0; r < 3; r++) {
    const u = (c - 2.5) / 2.5, x = u * 0.85, y = 0.65 + (r - 1) * 0.22 - 0.12 * u * u;
    dets.push({ x, y });
  }
  const X = (x: number) => W / 2 + x * 250, Y = (y: number) => H - 50 - y * 290;
  const res = dets.map((d) => ({ ...d, ...psfEllipticity(d.x, d.y, { astig, coma, focus }) }));
  const maxE = Math.max(...res.map((r) => r.e));
  const L = 300; // whisker length per unit ellipticity
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Astigmatism at the field edge" value={astig} min={0} max={0.6} step={0.01} unit="waves" onChange={setAstig} />
        <Slider label="Coma at the field edge" value={coma} min={0} max={0.4} step={0.01} unit="waves" onChange={setComa} />
        <Slider label="Focus drift (e.g. a temperature change)" value={focus} min={-0.4} max={0.4} step={0.01} unit="waves" onChange={setFocus} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="sp-whisk" role="img" aria-label="Whisker plot of PSF ellipticity across 18 detectors">
        <circle cx={X(0)} cy={Y(0)} r={3} fill="var(--muted)" />
        <text x={X(0)} y={Y(0) + 14} textAnchor="middle" className="sp-tiny">optical axis (below the field)</text>
        {res.map((r, i) => {
          const len = Math.min(58, Math.max(1.5, r.e * L)), ca = Math.cos(r.angle), sa = Math.sin(r.angle);
          return (
            <g key={i}>
              <rect x={X(r.x) - 32} y={Y(r.y) - 28} width={64} height={56} rx={4} className="sp-det" />
              <line x1={X(r.x) - (len / 2) * ca} y1={Y(r.y) + (len / 2) * sa} x2={X(r.x) + (len / 2) * ca} y2={Y(r.y) - (len / 2) * sa} stroke="#e07a1f" strokeWidth={3} strokeLinecap="round" />
            </g>
          );
        })}
        <line x1={20} x2={20 + 0.05 * L} y1={H - 30} y2={H - 30} stroke="#e07a1f" strokeWidth={3} strokeLinecap="round" /><text x={26 + 0.05 * L} y={H - 26} className="sp-tiny">PSF ellipticity 5%</text>
        <line x1={20} x2={20 + 0.01 * L} y1={H - 12} y2={H - 12} stroke="#2f6fdb" strokeWidth={3} strokeLinecap="round" /><text x={26 + 0.05 * L} y={H - 8} className="sp-tiny">typical weak-lensing shear, about 1%</text>
      </svg>
      <p className="note">Each whisker shows how elongated the star image is on one detector, and in which direction. Largest PSF ellipticity: <b>{fmt(100 * maxE, 2)}%</b>, {maxE > 0.01 ? 'larger than the lensing signal itself, so the PSF must be measured and modeled at every position and removed from every galaxy shape' : 'below the lensing signal, but still to be calibrated to a small fraction of it'}. Move the focus through zero: astigmatism makes no elongation at its medial focus and flips direction on either side, which is why a small temperature change can imitate or hide a lensing signal. Illustrative amounts; the detector layout is schematic.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ coronagraph and dark hole */

export function CoronagraphLab() {
  const [nm, setNm] = useState(2);
  const [act, setAct] = useState<'0' | '12' | '24' | '32'>('0');
  const [planet, setPlanet] = useState(true);
  const N = 128, D = 48, lam = 575, pad = N / D;
  const p = useMemo(() => circlePupil(N, D), []);
  const base = useMemo(() => phaseScreen(p, 1, 21), [p]);
  const { img, before, after } = useMemo(() => {
    const ph = base.map((v) => (v * 2 * Math.PI * nm) / lam);
    const a = +act, corr = a ? dmCorrect(p, ph, a, D) : ph;
    const im = coronagraphImage(p, corr);
    if (planet) {
      const off = psf(p), dx = Math.round(7 * pad), pk = perfectPeak(p);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const si = i - dx; if (si < 0) continue;
        im[j * N + i] += (3e-8 * off[j * N + si]) / pk;
      }
    }
    return { img: im, before: annulusMean(coronagraphImage(p, ph), N, 3 * pad, 10 * pad), after: annulusMean(coronagraphImage(p, corr), N, 3 * pad, 10 * pad) };
  }, [nm, act, planet, base, p, pad]);
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Wavefront error left after the telescope (rms)" value={nm} min={0.5} max={20} step={0.5} unit="nm" onChange={setNm} />
        <div>
          <div className="small muted">Deformable mirror (actuators across the pupil)</div>
          <Segmented value={act} onChange={setAct} options={[{ value: '0', label: 'off' }, { value: '12', label: '12' }, { value: '24', label: '24' }, { value: '32', label: '32' }]} />
        </div>
      </div>
      <Toggle label="add a planet with 3 × 10⁻⁸ of its star’s brightness, 7 λ/D away" value={planet} onChange={setPlanet} />
      <div className="sp-pair">
        <figure><Heatmap data={img.map((v) => Math.log10(Math.max(v, 1e-14)))} nx={N} ny={N} cmap="inferno" vmin={-11} vmax={-5} colorbar cLabel="log₁₀ contrast" axes={false} aspect={1} extent={[-N / 2 / pad, N / 2 / pad, -N / 2 / pad, N / 2 / pad]} overlay={planet ? { circles: [{ x: 7, y: 0, r: 1.8, color: '#7fd4ff', dash: true, label: 'planet' }] } : undefined} origin="upper" maxWidth={320} /><figcaption>after the coronagraph: starlight that leaks through, relative to the star’s peak; −8 means 10⁻⁸ ({act === '0' ? 'no correction' : `dark hole out to ${+act / 2} λ/D`}{planet ? '; the planet is to the right of the hidden star' : ''})</figcaption></figure>
      </div>
      <table className="calc-table">
        <tbody>
          <tr><td>Mean contrast 3–10 λ/D, before correction</td><td><b>{sci(before)}</b></td></tr>
          <tr><td>After the deformable mirror</td><td><b>{sci(after)}</b></td></tr>
        </tbody>
      </table>
      <p className="note">An ideal coronagraph removes all the light of a perfect star image. What is left are <b><T id="speckle">speckles</T></b>: light scattered by the wavefront error, with brightness growing as its square. Speckles look just like planets. A <T id="deformable-mirror">deformable mirror</T> can cancel the wavefront errors up to a spatial frequency of half its actuator count, which clears a <b>dark hole</b> of that radius in λ/D. Simplified: clear circular pupil, phase errors only (a real system also needs amplitude control, which takes a second mirror), λ = 575 nm.</p>
    </div>
  );
}
