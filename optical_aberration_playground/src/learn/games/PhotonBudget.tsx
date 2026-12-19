/**
 * Photon budget: image two fluorescent spots before they bleach. Choose the objective, the camera, the
 * exposure time and the excitation power; every test picture also bleaches the sample.
 */
import { chNum } from '../chapters';
import { useMemo, useState } from 'react';
import { Select, Slider } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { fmt } from '../../viz/format';
import { useLearn } from '../learnStore';
import { FinalCard, GameHead, ImgCanvas, recordScore } from './common';
import { CAMERAS, EMISSION_UM, OBJECTIVES, PHOTON_LEVELS, photonImage, photonResult, type CameraId, type GameLevel, type ObjectiveId, type PhotonSettings } from './logic';

type Shot = { s: PhotonSettings; img: ReturnType<typeof photonImage>; res: ReturnType<typeof photonResult>; final: boolean };

export function PhotonBudget() {
  const go = useLearn((s) => s.go);
  const [level, setLevel] = useState<GameLevel>(0);
  const [obj, setObj] = useState<ObjectiveId>('20x');
  const [cam, setCam] = useState<CameraId>('cmos');
  const [tMs, setT] = useState(20);
  const [power, setPower] = useState(0.1);
  const [dose, setDose] = useState(0); // bleaching dose already spent on test pictures
  const [shots, setShots] = useState<Shot[]>([]);
  const [done, setDone] = useState<Shot | null>(null);
  const [best, setBest] = useState(false);
  const L = PHOTON_LEVELS[level];
  const s: PhotonSettings = { obj, cam, tMs, power };
  const preview = useMemo(() => photonResult(level, s, dose), [level, obj, cam, tMs, power, dose]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = (l = level) => { setLevel(l); setDose(0); setShots([]); setDone(null); setBest(false); };
  const take = (final: boolean) => {
    const res = photonResult(level, s, dose);
    const shot = { s, img: photonImage(level, s, Math.random), res, final };
    setShots((x) => [shot, ...x].slice(0, 6));
    if (final) { setDone(shot); setBest(recordScore('photons', level, res.score)); }
    else setDose((d) => d + res.perFrame);
  };
  const last = done ?? shots[0] ?? null;
  const left = Math.exp(-dose);

  const hints = (r: ReturnType<typeof photonResult>, sh: PhotonSettings) => {
    const out: string[] = [];
    const camr = CAMERAS.find((c) => c.id === sh.cam)!;
    if (r.rayleigh > L.d) out.push(`The objective cannot separate ${L.d} µm: its resolution 0.61λ/NA is ${fmt(r.rayleigh)} µm. You need a higher NA.`);
    else if (r.pixelSample > L.d / 2) out.push(`Pixels too coarse: one pixel covers ${fmt(r.pixelSample)} µm of sample, more than half the spot spacing (undersampled). Use more magnification or smaller pixels.`);
    if (r.rayleigh <= L.d && r.pixelSample <= L.d / 2 && !r.resolved) out.push(`Too few photons: the dip between the spots is only ${fmt(Math.max(0, r.dipSNR))}× the noise (3× needed). Collect more light: longer exposure, more power, a higher NA or a camera with less noise.`);
    if (camr.read * camr.read > r.peak) out.push(`Read noise (${camr.read} e⁻) is larger than the shot noise of the brightest pixel (√${fmt(r.peak)} e⁻): the camera's own noise dominates.`);
    if (!r.survives) out.push(`Too much light: only ${fmt(100 * r.left)}% of the fluorescence would be left at the end (${fmt(100 * L.minLeft)}% required).`);
    if (!out.length) out.push('Resolved and the sample survives. More margin on either side raises the score.');
    return out;
  };

  return (
    <div className="demo gm">
      <GameHead title="Photon budget" game="photons" level={level} setLevel={(l) => reset(l)} score={done?.res.score ?? 0}
        extra={<span className={left < 0.9 ? 'gm-warn' : ''}>Fluorescence left <b>{fmt(100 * left)}%</b></span>} />
      <p className="gm-task">{L.task} Every test picture also bleaches the sample a little.</p>
      {done ? (
        <FinalCard score={done.res.score} max={1000} best={best} onAgain={() => reset()}>
          <ul className="gm-checks">
            <li className={done.res.resolved ? 'ok' : 'bad'}>{done.res.resolved ? '✓' : '✗'} Two spots resolved (dip = {fmt(Math.max(0, done.res.dipSNR))}× the noise)</li>
            <li className={done.res.survives ? 'ok' : 'bad'}>{done.res.survives ? '✓' : '✗'} Fluorescence left after {L.frames} frame{L.frames > 1 ? 's' : ''}: {fmt(100 * done.res.left)}%</li>
          </ul>
          <ul className="small gm-hints">{hints(done.res, done.s).map((h, i) => <li key={i}>{h}</li>)}</ul>
        </FinalCard>
      ) : (
        <div className="gm-pb">
          <div className="cols cols-2">
            <Select label="Objective" value={obj} onChange={setObj} options={OBJECTIVES.map((o) => ({ value: o.id, label: o.label }))} />
            <Select label="Camera" value={cam} onChange={setCam} options={CAMERAS.map((c) => ({ value: c.id, label: c.label }))} />
            <Slider label="Exposure time per frame" value={tMs} min={1} max={1000} log unit="ms" onChange={setT} />
            <Slider label="Excitation power" value={100 * power} min={1} max={100} log unit="%" onChange={(v) => setPower(v / 100)} />
          </div>
          <div className="gm-pb-pre small">
            <span>pixel at the sample <b>{fmt(preview.pixelSample * 1000)} nm</b></span>
            <span>resolution 0.61λ/NA <b>{fmt(preview.rayleigh * 1000)} nm</b></span>
            <span>spots <b>{fmt(L.d * 1000)} nm</b> apart</span>
            <span>light collected <b>{fmt(100 * preview.ce)}%</b></span>
            <span>bleaching per frame <b>{fmt(100 * (1 - Math.exp(-preview.perFrame)))}%</b></span>
          </div>
          <div className="row tight">
            <button className="btn" onClick={() => take(false)}>📷 Test picture</button>
            <button className="btn primary" onClick={() => take(true)}>Record {L.frames > 1 ? `the ${L.frames}-frame time-lapse` : 'the picture'}</button>
          </div>
        </div>
      )}
      {last && (
        <div className="gm-pb-out">
          <div>
            <ImgCanvas data={last.img.noisy} w={last.img.w} h={last.img.h} size={300} cmap="gray" pixelated vmin={Math.min(...last.img.noisy)} label="camera frame of two fluorescent spots" />
            <div className="tiny muted">{last.final ? 'recorded frame' : 'test picture'} · {last.img.w}×{last.img.h} pixels · field 3.2 × 1.8 µm at the sample</div>
          </div>
          <div style={{ flex: '1 1 240px' }}>
            {(() => {
              const { w, h, noisy, clean, pixel } = last.img, row = (h - 1) / 2;
              const xs = Array.from({ length: w }, (_, i) => (i - (w - 1) / 2) * pixel);
              const fine = Array.from({ length: 161 }, (_, i) => -1.6 + i * 0.02);
              const sig = last.res.sigma, g = (x: number) => Math.exp(-(x * x) / (2 * sig * sig));
              const peak = Math.max(...Array.from(clean.slice(row * w, row * w + w)));
              const fineMax = Math.max(...fine.map((x) => g(x - L.d / 2) + g(x + L.d / 2)));
              return <LinePlot height={170} xLabel="position across the spots (µm)" yLabel="electrons" legend="tr" series={[
                { x: fine, y: fine.map((x) => (g(x - L.d / 2) + g(x + L.d / 2)) / fineMax * peak), label: 'optical image', color: 'var(--muted)', dash: '3 3' },
                { x: xs, y: Array.from(clean.slice(row * w, row * w + w)), label: 'pixels, no noise', color: '#1a9e77' },
                { x: xs, y: Array.from(noisy.slice(row * w, row * w + w)), label: 'pixels, with noise', color: '#d9532c', scatter: true },
              ]} vlines={[{ x: -L.d / 2, color: '#7b5cc4', dash: '1 3' }, { x: L.d / 2, color: '#7b5cc4', dash: '1 3' }]} />;
            })()}
            <ul className="small gm-hints">{hints(last.res, last.s).map((h, i) => <li key={i}>{h}</li>)}</ul>
          </div>
        </div>
      )}
      <p className="note">Model: emission {EMISSION_UM * 1000} nm, Gaussian PSF (σ = 0.21λ/NA), collection (1 − cos θ)/2, 80% transmission, camera QE; shot noise (doubled variance for the EMCCD's gain), read noise, a weak background; each fluorophore bleaches after about 10⁵ photons. "Resolved" means a dip between the spots of at least 10% that is 3× larger than the noise. Background: <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'microscopy' })}>Chapter {chNum('microscopy')}</button> and <button className="linkbtn" onClick={() => go({ kind: 'chapter', id: 'sensors' })}>Chapter {chNum('sensors')}</button>.</p>
    </div>
  );
}
