/**
 * Diffraction versus aberration: sweep the entrance-pupil diameter of a fixed lens prescription.
 */
import { T } from '../learn/kit';
import { useMemo, useState } from 'react';
import { useWorker } from '../worker/client';
import { LinePlot } from '../viz/LinePlot';
import { Panel, Slider, Select, Explain, Kind, Stat } from '../ui/controls';
import { useUpd, SeidelControls, UnitsToggle } from './Sidebar';
import { fmt } from '../viz/format';
import { solveSystem } from '../engine/paraxial';
import { useStore } from '../state/store';

type Objective = 'strehl' | 'fwhm' | 'mtf' | 'ee80';

export default function Tradeoff() {
  const [cfg, update] = useUpd();
  const active = useStore((s) => s.active);
  const extraZ = Object.values(cfg.zernike).some((v) => v !== 0);
  const odd = cfg.pupil.shape !== 'circular';
  const [freq, setFreq] = useState(100);
  const [obj, setObj] = useState<Objective>('mtf');
  const [dMax, setDMax] = useState(Math.max(10, cfg.referenceEPD * 2));
  const sol = solveSystem(cfg.system);
  const dTop = Math.min(dMax, 1.8 * cfg.system.focalLength); // keep NA′ = D/(2f′) below 0.9
  const values = useMemo(() => Array.from({ length: 28 }, (_, i) => dTop * (0.04 + (0.96 * i) / 27)), [dTop]);
  const sweepCfg = useMemo(() => ({ ...cfg, focusShift: cfg.focusShift }), [cfg]);
  const res = useWorker<any>('sweep', 'apertureSweep', { cfg: sweepCfg, values, freqPerMm: freq }, JSON.stringify(sweepCfg) + values.join() + freq, true, 200);
  const d = res.data;
  const best = useMemo(() => {
    if (!d) return null;
    const score = (i: number) => (obj === 'strehl' ? d.strehl[i] : obj === 'fwhm' ? -d.fwhm[i] : obj === 'ee80' ? -d.ee80[i] : d.mtf[i]);
    let bi = 0;
    for (let i = 1; i < d.D.length; i++) if (score(i) > score(bi)) bi = i;
    return bi;
  }, [d, obj]);
  const bestD = d && best !== null ? d.D[best] : null;
  const fnum = (D: number) => cfg.system.focalLength / D;
  return (
    <div className="module">
      <h2 className="module-title">Diffraction versus aberration: the optimal aperture</h2>
      <p className="lead">A fixed lens (its <T id="seidel">Seidel</T> coefficients belong to a reference entrance pupil of {fmt(cfg.referenceEPD)} mm) is stopped down or opened up. Every point on these curves is a full <T id="pupil">pupil</T> → <T id="psf">PSF</T> → <T id="mtf">MTF</T> calculation; <T id="diffraction">diffraction</T> and aberration blur are not added by a formula.</p>
      <div className="cols cols-12">
        <Panel title="Lens prescription (at the reference pupil)" actions={<UnitsToggle />}>
          <Slider label="Reference entrance pupil Ø" value={cfg.referenceEPD} min={1} max={100} log unit="mm" onChange={(v) => update((c) => { c.referenceEPD = v; })} info="The aperture at which the coefficients below are specified. Coefficients scale as (D/D_ref)^l when the aperture changes." />
          <Slider label="Focal length f′" value={cfg.system.focalLength} min={2} max={500} log unit="mm" onChange={(v) => update((c) => { c.system.focalLength = v; })} />
          <Slider label="Wavelength" value={cfg.wavelength * 1000} min={350} max={1100} step={1} unit="nm" onChange={(v) => update((c) => { c.wavelength = v / 1000; })} />
          <Slider label="Largest Ø in the sweep" value={dMax} min={2} max={200} log unit="mm" onChange={setDMax} />
          <SeidelControls range={4} />
          <button className="btn" onClick={() => update((c) => { for (const k of Object.keys(c.classical)) c.classical[k] = 0; c.classical.W040 = 2 * c.wavelength; c.referenceEPD = 25; c.system.focalLength = 50; c.field = { hx: 0, hy: 0 }; setDMax(50); })}>Example: 2 λ spherical at f/2</button>
          {(extraZ || odd) && (
            <p className="note warn-note">Also included from configuration {active}: {[extraZ && 'additional Zernike terms', odd && `a ${cfg.pupil.shape} pupil`].filter(Boolean).join(' and ')}. <button className="linkbtn" onClick={() => update((c) => { c.zernike = {}; c.pupil.shape = 'circular'; })}>Remove them</button></p>
          )}
        </Panel>
        <div className="cols" style={{ gap: 10 }}>
          <Panel title="Image quality versus entrance-pupil diameter" busy={res.busy} exportName="aperture_tradeoff">
            <div className="row tight">
              <Select label="Optimize" value={obj} onChange={setObj} options={[{ value: 'mtf', label: 'contrast (MTF) at the chosen frequency' }, { value: 'strehl', label: 'Strehl ratio' }, { value: 'fwhm', label: 'smallest FWHM' }, { value: 'ee80', label: 'smallest EE80 radius' }]} />
              <div style={{ width: 260 }}><Slider label="Spatial frequency" value={freq} min={5} max={1000} log unit="c/mm" onChange={setFreq} /></div>
            </div>
            {d ? (
              <>
                <LinePlot height={230} xLabel="entrance-pupil diameter D (mm)" yLabel="size (µm)" legend="tr"
                  series={[{ x: d.D, y: d.airy.map((v: number) => v * 0.843), label: 'diffraction-limited FWHM', color: 'var(--muted)', dash: '4 3' }, { x: d.D, y: d.fwhm, label: 'actual FWHM' }, { x: d.D, y: d.ee80.map((v: number) => 2 * v), label: 'EE80 diameter' }, { x: d.D, y: d.spotRms.map((v: number) => 2 * v), label: 'geometric RMS spot Ø', dash: '2 2' }]}
                  vlines={[{ x: bestD!, label: `optimum ${fmt(bestD!)} mm (f/${fmt(fnum(bestD!))})`, color: '#d9532c' }, { x: sol.epDiameter, label: 'current', color: 'var(--muted)' }]} yRange={[0, sizeTop(d)]} />
                <LinePlot height={200} xLabel="entrance-pupil diameter D (mm)" yLabel="ratio" yRange={[0, 1.02]} legend="tr"
                  series={[{ x: d.D, y: d.strehl, label: 'Strehl ratio' }, { x: d.D, y: d.mtf, label: `MTF at ${fmt(freq)} c/mm` }, { x: d.D, y: d.mtfDL, label: 'MTF, diffraction limit', dash: '4 3', color: 'var(--muted)' }]}
                  vlines={[{ x: bestD!, color: '#d9532c' }]} />
              </>
            ) : <div className="placeholder">{res.error ?? 'Sweeping apertures…'}</div>}
          </Panel>
        </div>
      </div>
      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="At the optimum">
          {d && best !== null && (
            <div className="stats grid2">
              <Stat emph label="Optimal D" value={fmt(d.D[best])} unit="mm" />
              <Stat label="f-number" value={fmt(fnum(d.D[best]))} />
              <Stat label="NA′" value={fmt(d.na[best])} />
              <Stat label="Strehl" value={fmt(d.strehl[best])} />
              <Stat label="FWHM" value={fmt(d.fwhm[best])} unit="µm" />
              <Stat label={`MTF at ${fmt(freq)} c/mm`} value={fmt(d.mtf[best])} />
              <Stat label="RMS WFE (tilt removed)" value={fmt(d.rmsWaves[best])} unit="λ" />
              <Stat label="Airy radius" value={fmt(d.airy[best])} unit="µm" />
            </div>
          )}
          <button className="btn" disabled={bestD === null} onClick={() => update((c) => { c.apertureMode = 'physical'; c.system.apertureKind = 'EPD'; c.system.apertureValue = bestD!; })}>Use this aperture in configuration {cfg.name}</button>
        </Panel>
        <Panel title="What the curves show">
          <Explain open title="Explanation">
            <p>Diffraction blur ∝ λ/NA′ ∝ 1/D: small apertures are diffraction-limited and blurry. Wavefront aberration grows with aperture (spherical ∝ D⁴ in µm, coma ∝ D³, astigmatism ∝ D²): large apertures are aberration-limited. In between there is a best aperture, and it depends on what you ask for: Strehl favors small residual wavefront error, MTF at a given frequency balances contrast and cutoff, FWHM can stay small even when much energy sits in a halo. <Kind k="numerical" /></p>
            <p>The same mechanism explains why a higher NA does not always improve experimental resolution: if aberrations (e.g. from a refractive-index mismatch or a mis-set correction collar) scale up with the aperture, the gain in cutoff frequency is eaten by the loss in contrast.</p>
            <p>Model: physical-aperture mode (fixed prescription), 64² pupil, scalar diffraction, focus held at the paraxial focus plus the configured shift. Refocusing at each aperture would move the optimum; try a focus shift to see it.</p>
          </Explain>
        </Panel>
      </div>
    </div>
  );
}

/** Upper limit of the size plot: finite values only (a NaN would blank the whole plot). */
function sizeTop(d: { ee80: number[]; airy: number[] }) {
  const fmax = (a: number[]) => a.reduce((m, v) => (isFinite(v) ? Math.max(m, v) : m), 0);
  const top = Math.min(fmax(d.ee80) * 2.2, fmax(d.airy) * 6);
  return top > 0 ? top : 1;
}
