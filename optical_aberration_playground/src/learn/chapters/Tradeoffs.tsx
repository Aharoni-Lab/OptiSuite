/**
 * Chapter: Aperture, NA, diffraction and aberration trade-offs.
 */
import { Try } from '../walks/tries';
import { useMemo, useState } from 'react';
import { Slider, Select, Tex, Kind, Stat } from '../../ui/controls';
import { Heatmap } from '../../viz/Heatmap';
import { LinePlot } from '../../viz/LinePlot';
import { useWorker } from '../../worker/client';
import { useBundleFor } from '../../state/useBundle';
import { AtLevel, Callout, ExploreButton, LessonBlock, References, REFS, T, useLessonConfig } from '../kit';
import { ApertureTradeoffFig } from '../figures';
import type { OpticalConfig } from '../../engine/config';
import { fmt } from '../../viz/format';

type Objective = 'strehl' | 'mtf' | 'fwhm' | 'ee80';
const OBJ: { value: Objective; label: string }[] = [
  { value: 'mtf', label: 'contrast of 100 cycles/mm detail (MTF)' },
  { value: 'fwhm', label: 'the narrowest PSF core (FWHM)' },
  { value: 'ee80', label: 'the most compact light spot (80% encircled energy)' },
  { value: 'strehl', label: 'the highest Strehl ratio' },
];
const REF_D = 25, F = 50;

/** Fixed lens: aberrations specified at the reference pupil, scaled to the current aperture (physical mode). */
function lensConfig(c: OpticalConfig, D: number, w040: number) {
  c.apertureMode = 'physical'; c.referenceEPD = REF_D; c.system.focalLength = F;
  c.system.apertureKind = 'EPD'; c.system.apertureValue = D;
  c.classical.W040 = w040 * c.wavelength;
  c.sampling.psfFovAiry = 10;
}

function ApertureChallenge() {
  const [w040, setW040] = useState(3);
  const [D, setD] = useState(24);
  const [obj, setObj] = useState<Objective>('mtf');
  const [answer, setAnswer] = useState<null | { guess: number; best: number }>(null);
  const cfg = useLessonConfig((c) => lensConfig(c, D, w040), [D, w040]);
  const { data: b } = useBundleFor(cfg, 'learn-ch8', { throughFocus: false });
  const sweepCfg = useLessonConfig((c) => lensConfig(c, REF_D, w040), [w040]);
  const values = useMemo(() => Array.from({ length: 26 }, (_, i) => 1.5 + (i * (REF_D - 1.5)) / 25), []);
  const sweep = useWorker<any>('learn-ch8-sweep', 'apertureSweep', { cfg: sweepCfg, values, freqPerMm: 100 }, JSON.stringify(sweepCfg) + 'ch8', true, 150);
  const d = sweep.data;
  const best = useMemo(() => {
    if (!d) return null;
    const score = (i: number) => (obj === 'strehl' ? d.strehl[i] : obj === 'fwhm' ? -d.fwhm[i] : obj === 'ee80' ? -d.ee80[i] : d.mtf[i]);
    let bi = 0;
    for (let i = 1; i < d.D.length; i++) if (score(i) > score(bi)) bi = i;
    return d.D[bi] as number;
  }, [d, obj]);
  const w040Here = w040 * (D / REF_D) ** 4;
  const series = d ? (obj === 'strehl' ? [{ y: d.strehl, label: 'Strehl ratio' }] : obj === 'mtf' ? [{ y: d.mtf, label: 'MTF at 100 c/mm' }, { y: d.mtfDL, label: 'diffraction limit', dash: '4 3', color: 'var(--muted)' }] : obj === 'fwhm' ? [{ y: d.fwhm, label: 'FWHM (µm)' }, { y: d.airy.map((v: number) => v * 0.843), label: 'diffraction-limited FWHM', dash: '4 3', color: 'var(--muted)' }] : [{ y: d.ee80, label: 'EE80 radius (µm)' }]) : [];
  const half = b ? (b.psf.n * b.psf.dx) / 2 : 1;
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Select label="Goal" value={obj} onChange={(v) => { setObj(v); setAnswer(null); }} options={OBJ} />
        <Slider label="Lens spherical aberration at f/2 (D = 25 mm)" value={w040} min={0} max={8} step={0.1} unit="λ" onChange={(v) => { setW040(v); setAnswer(null); }} />
        <Slider label="Entrance pupil Ø (the iris)" value={D} min={1.5} max={REF_D} step={0.1} unit="mm" onChange={(v) => { setD(v); setAnswer(null); }} />
      </div>
      {b ? (
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <Heatmap data={b.psf.data} nx={b.psf.n} ny={b.psf.n} cmap="inferno" extent={[-half, half, -half, half]} xLabel="x (µm)" yLabel="y (µm)" colorbar={false} maxWidth={260} title={`PSF at f/${fmt(F / D)}`} overlay={{ circles: [{ x: 0, y: 0, r: b.metrics.airyRadius, color: '#7fd1ff', dash: true }] }} />
          <div className="stats grid2" style={{ flex: '1 1 320px' }}>
            <Stat label="Light collected (∝ D²)" value={fmt((D / REF_D) ** 2 * 100)} unit="% of f/2" />
            <Stat label="NA′ / f-number" value={`${fmt(b.na)} / f/${fmt(F / D)}`} />
            <Stat label="Airy radius 0.61λ/NA′" value={fmt(b.metrics.airyRadius)} unit="µm" />
            <Stat label="Depth of focus ≈ λ/NA′²" value={fmt(b.lambda / b.na ** 2)} unit="µm" />
            <Stat label="W₀₄₀ at this aperture (∝ D⁴)" value={fmt(w040Here)} unit="λ" />
            <Stat label="RMS wavefront error" value={fmt(b.metrics.rmsNoTiltWaves)} unit="λ" />
            <Stat label="Strehl ratio" value={fmt(b.metrics.strehl)} emph />
            <Stat label="FWHM / EE80 radius" value={`${fmt(b.metrics.fwhmX)} / ${fmt(b.metrics.ee80)}`} unit="µm" />
          </div>
        </div>
      ) : <div className="placeholder">computing…</div>}
      <div className="row tight">
        <button className="btn primary" disabled={!best} onClick={() => setAnswer({ guess: D, best: best! })}>Check my aperture</button>
        {answer && (
          <span className={Math.abs(answer.guess - answer.best) / answer.best < 0.15 ? 'good-text' : 'warn'}>
            {Math.abs(answer.guess - answer.best) / answer.best < 0.15 ? `Well found: the optimum is near Ø ${fmt(answer.best)} mm (f/${fmt(F / answer.best)}).` : `Not quite: for this goal the optimum is near Ø ${fmt(answer.best)} mm (f/${fmt(F / answer.best)}). Look at the curve below.`}
          </span>
        )}
      </div>
      {answer && d && (
        <LinePlot height={200} xLabel="entrance pupil Ø (mm)" yLabel={OBJ.find((o) => o.value === obj)!.label} series={series.map((s) => ({ x: d.D, ...s }))} vlines={[{ x: answer.best, label: 'optimum', color: '#d9532c' }, { x: D, label: 'you', color: 'var(--muted)' }]} legend="tl" />
      )}
      <p className="note">Move the iris and watch the PSF, then press <i>Check</i>. Each point is a full diffraction calculation with the lens's aberration scaled to the aperture (spherical aberration at the paraxial focus). The best aperture depends on the goal and on how aberrated the lens is. <Kind k="numerical" /></p>
    </div>
  );
}

export default function TradeoffsChapter() {
  return (
    <>
      <LessonBlock title="One iris, two competing effects" kind="numerical" id="iris">
        <p>Opening the aperture collects more light and raises the <T id="na">NA</T>, which shrinks the diffraction blur (∝ 1/D). But for a given lens the wavefront aberrations grow quickly with aperture: <T id="spherical-aberration">spherical aberration</T> as D⁴. So a lens can be <i>diffraction-limited</i> when stopped down and <i>aberration-limited</i> when wide open. Somewhere between lies the sharpest aperture.</p>
        <ApertureTradeoffFig />
        <Try id="iris" />
        <ApertureChallenge />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\sigma_W=0.0745\\,W_{040}(D_0)\\Big(\\frac{D}{D_0}\\Big)^4\\le\\frac{\\lambda}{14}\\ \\Rightarrow\\ D_{\\max}=D_0\\left(\\frac{0.96\\,\\lambda}{W_{040}(D_0)}\\right)^{1/4}"}</Tex></div>
          <p>With refocusing, a lens with spherical aberration stays diffraction-limited (Strehl ≥ 0.8) until its W₀₄₀ reaches about one wave. Because of the fourth root, halving the aberration buys only 19% more aperture.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The iris changes more than resolution: collected light ∝ D², depth of focus ∝ λ/NA² ∝ 1/D², and off-axis vignetting. The best aperture for a real task therefore depends on the field (off-axis terms grow differently: coma as D³, astigmatism and field curvature as D²) and on the noise: in low light a larger, slightly aberrated aperture can give a better signal-to-noise ratio than a sharper, smaller one.</p>
        </AtLevel>
        <Callout kind="key">Stopping down an aberrated lens improves its image because the aberration blur shrinks quickly (spherical: wavefront ∝ D⁴, ray blur ∝ D³) while the diffraction blur grows only as 1/D. Stopping down a perfect lens only makes it worse.</Callout>
      </LessonBlock>
      <LessonBlock title="How each primary term scales with aperture" kind="exact" id="scaling">
        <p>Close the iris to half its diameter. Each aberration shrinks by a different factor, given by the power of ρ in its formula: spherical aberration (ρ⁴) falls to 1/16, coma (ρ³) to 1/8, astigmatism and field curvature (ρ²) to 1/4. The blur in the image shrinks by one power less, because it follows the slope. Distortion stays: it moves the image point without blurring it.</p>
        <table className="data">
          <thead><tr><th>term</th><th>pupil power l</th><th>wavefront ∝</th><th>image blur ε ∝ W/NA ∝</th></tr></thead>
          <tbody>
            {[['spherical W₀₄₀', 4], ['coma W₁₃₁', 3], ['astigmatism W₂₂₂', 2], ['field curvature W₂₂₀', 2], ['distortion W₃₁₁', 1]].map(([t, l]) => (
              <tr key={t as string}><td>{t}</td><td>{l}</td><td>D<sup>{l}</sup></td><td>{(l as number) - 1 === 0 ? 'D⁰ (shift only)' : <>D<sup>{(l as number) - 1}</sup></>}</td></tr>
            ))}
            <tr><td>diffraction (Airy radius)</td><td>—</td><td>—</td><td>D<sup>−1</sup></td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"W_{klm}(D) = W_{klm}(D_0)\\left(\\frac{D}{D_0}\\right)^{l},\\qquad r_{\\text{Airy}} = 0.61\\frac{\\lambda}{NA'},\\quad NA' \\approx \\frac{D}{2f'}"}</Tex></div>
          <p>The scaling follows from substituting ρ<sub>old</sub> = (D/D₀)ρ<sub>new</sub> in W<sub>klm</sub>H<sup>k</sup>ρ<sup>l</sup>cos<sup>m</sup>θ.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <Callout kind="caution" title="Assumptions">The scaling assumes that only the iris changes: the same lens, the same stop position (so the pupils do not move), the same field, and that the coefficients were specified for the larger aperture. Moving the stop changes the off-axis coefficients (stop-shift equations). Changing the lens, or the focus, changes everything. Diffraction is computed with the scalar model; at high NA vector effects broaden the focus.</Callout>
          <References items={[REFS.smith, REFS.welford, REFS.sasian, REFS.goodman]} />
        </AtLevel>
        <ExploreButton module="tradeoff" label="Open the full aperture sweep" preset={(A) => { A.classical.W040 = 2 * A.wavelength; A.referenceEPD = 25; A.system.focalLength = 50; }} />
      </LessonBlock>
    </>
  );
}
