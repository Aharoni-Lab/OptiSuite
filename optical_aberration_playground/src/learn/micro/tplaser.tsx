/**
 * Two-photon laser lab: the femtosecond pulse train seen at three time scales (femtoseconds, nanoseconds,
 * one pixel), excitation and saturation per pulse, the resulting photon-limited image, and what each
 * setting costs the sample (heating, nonlinear photodamage).
 */
import { useMemo, useState } from 'react';
import { Kind, Segmented, Slider, Tex, Toggle } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { Heatmap } from '../../viz/Heatmap';
import { neuronField, poissonSample, simulate, steadyState, pPerPulse, TP, type TPParams } from './twophoton';

const PRESETS: Record<string, { label: string; s: TPParams; note: string }> = {
  typical: { label: 'Typical setup', s: { powerMw: 30, repMHz: 80, tauFs: 100, gddFs2: 8000, precomp: true, dwellUs: 1, depthUm: 200 }, note: 'Ti:sapphire or fiber laser at 920 nm, 80 MHz, 100 fs, dispersion pre-compensated; 30 mW at the surface leaves ~10 mW at 200 µm.' },
  nocomp: { label: '50 fs, no compensation', s: { powerMw: 30, repMHz: 80, tauFs: 50, gddFs2: 8000, precomp: false, dwellUs: 1, depthUm: 200 }, note: 'A shorter pulse has a wider spectrum, so the glass of the microscope stretches it more: 50 fs leaves the objective as ~450 fs, longer than a 200 fs pulse would be.' },
  lowrep: { label: 'Low repetition rate', s: { powerMw: 30, repMHz: 4, tauFs: 100, gddFs2: 8000, precomp: true, dwellUs: 1, depthUm: 200 }, note: 'Same average power in 20× fewer pulses: each pulse is 20× stronger, but every molecule is already excited by each pulse (saturation), and only 4 pulses land per pixel. Low repetition rates pay off deep in tissue, with the power raised.' },
  deep: { label: 'Deep (600 µm)', s: { powerMw: 200, repMHz: 4, tauFs: 100, gddFs2: 8000, precomp: true, dwellUs: 2, depthUm: 600 }, note: 'At 600 µm only e^(−600/180) ≈ 3.6% of the light reaches the focus unscattered. Few, strong pulses (a low-repetition-rate amplifier or optical parametric source) give enough signal without boiling the surface.' },
};

const REF_SIGNAL = simulate(PRESETS.typical.s).signal;

const fmtSI = (v: number, unit: string) => {
  const a = Math.abs(v);
  const [s, p] = a >= 1e9 ? [1e-9, 'G'] : a >= 1e6 ? [1e-6, 'M'] : a >= 1e3 ? [1e-3, 'k'] : a >= 1 ? [1, ''] : a >= 1e-3 ? [1e3, 'm'] : a >= 1e-6 ? [1e6, 'µ'] : a >= 1e-9 ? [1e9, 'n'] : [1e12, 'p'];
  const x = v * s;
  return `${x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)} ${p}${unit}`;
};

function rngFrom(seed: number) { let st = seed >>> 0; return () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function TwoPhotonLaserLab() {
  const [preset, setPreset] = useState<keyof typeof PRESETS | ''>('typical');
  const [s, setS] = useState<TPParams>(PRESETS.typical.s);
  const set = <K extends keyof TPParams>(k: K) => (v: TPParams[K]) => { setPreset(''); setS((o) => ({ ...o, [k]: v })); };
  const r = simulate(s);

  // ── femtosecond view: one pulse at the laser and at the sample (same energy)
  const fsView = useMemo(() => {
    const span = Math.max(3 * r.tauSample, 3 * s.tauFs);
    const ts = Array.from({ length: 241 }, (_, i) => -span + (2 * span * i) / 240);
    const g = (t: number, w: number) => Math.exp(-4 * Math.LN2 * (t / w) ** 2);
    return { ts, laser: ts.map((t) => g(t, s.tauFs)), sample: ts.map((t) => (s.tauFs / r.tauSample) * g(t, r.tauSample)) };
  }, [s.tauFs, r.tauSample]);

  // ── nanosecond view: pulses and the fluorescence they leave behind, 0–40 ns
  const nsView = useMemo(() => {
    const T = r.periodNs, ts = Array.from({ length: 401 }, (_, i) => (i / 400) * 40);
    const fl = ts.map((t) => {
      const k = Math.floor(t / T), dt = t - k * T; // time since the last pulse
      return r.excited * Math.exp(-dt / TP.lifetimeNs);
    });
    const pulses: number[] = []; for (let t = 0; t <= 40; t += T) pulses.push(t);
    return { ts, fl, pulses };
  }, [r.periodNs, r.excited]);

  // ── excitation per pulse against focal power
  const satView = useMemo(() => {
    const ps = Array.from({ length: 80 }, (_, i) => 0.1 * Math.pow(10, (i / 79) * 3)); // 0.1–100 mW at focus
    const tau = r.tauSample * 1e-15, f = s.repMHz * 1e6;
    return { ps, lin: ps.map((p) => pPerPulse(p / 1000, f, tau)), sat: ps.map((p) => steadyState(pPerPulse(p / 1000, f, tau), r.periodNs).excited) };
  }, [r.tauSample, s.repMHz, r.periodNs]);

  // ── the image
  const N = 64;
  const field = useMemo(() => neuronField(N), []);
  const img = useMemo(() => {
    const rnd = rngFrom(12345), out = new Float64Array(N * N);
    for (let i = 0; i < out.length; i++) out[i] = poissonSample(r.signal * field[i] + r.bg, rnd);
    return out;
  }, [field, r.signal, r.bg]);
  const vmax = Math.max(3, r.signal * 0.9 + r.bg);

  const pulseTicks = Math.min(Math.round(r.pulsesPerPixel), 400);
  return (
    <div className="demo micro tpl">
      <div className="row tight">
        <Segmented small value={preset as string} onChange={(k) => { setPreset(k as keyof typeof PRESETS); setS(PRESETS[k].s); }} options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.label }))} />
      </div>
      <div className="cols cols-3">
        <Slider label="Average power at the surface" value={s.powerMw} min={1} max={300} log unit="mW" onChange={set('powerMw')} />
        <Slider label="Repetition rate" value={s.repMHz} min={1} max={250} log unit="MHz" onChange={set('repMHz')} />
        <Slider label="Pulse width out of the laser" value={s.tauFs} min={20} max={1000} log unit="fs" onChange={set('tauFs')} />
        <Slider label="Imaging depth" value={s.depthUm} min={0} max={800} step={10} unit="µm" onChange={set('depthUm')} />
        <Slider label="Pixel dwell time" value={s.dwellUs} min={0.1} max={10} log unit="µs" onChange={set('dwellUs')} />
        <div>
          <Slider label="Microscope dispersion (GDD)" value={s.gddFs2} min={0} max={20000} step={500} unit="fs²" onChange={set('gddFs2')} />
          <Toggle label="Pre-compensate the dispersion" value={s.precomp} onChange={set('precomp')} />
        </div>
      </div>
      {preset && <p className="small muted tpl-preset">{PRESETS[preset].note}</p>}

      <div className="cols cols-2 tpl-plots">
        <div>
          <div className="tpl-h">1 · One pulse (femtoseconds)</div>
          <LinePlot height={170} xLabel="time (fs)" yLabel="power (rel.)" yRange={[0, 1.05]} series={[
            { x: fsView.ts, y: fsView.laser, label: `out of the laser, ${s.tauFs.toFixed(0)} fs`, color: '#9aa3ad', dash: '4 3' },
            { x: fsView.ts, y: fsView.sample, label: `at the sample, ${r.tauSample.toFixed(0)} fs`, color: '#b0303a', area: true },
          ]} legend="tr" />
          <p className="small muted">The spectrum of a {s.tauFs.toFixed(0)} fs pulse is {r.bandwidth.toFixed(1)} nm wide. In glass the colors travel at different speeds, so the pulse spreads out.{s.precomp ? ' Pre-compensation (prisms or chirped mirrors) gives it the opposite spread first, so it arrives short.' : ''} Two-photon signal ∝ 1/τ: {s.precomp || r.tauSample / s.tauFs < 1.05 ? 'nothing lost here' : `${((1 - s.tauFs / r.tauSample) * 100).toFixed(0)}% lost to dispersion`}.</p>
        </div>
        <div>
          <div className="tpl-h">2 · The pulse train (nanoseconds)</div>
          <LinePlot height={170} xLabel="time (ns)" yLabel="excited fraction" xRange={[0, 40]} yRange={[0, Math.max(0.05, r.excited * 1.15)]} series={[
            { x: nsView.ts, y: nsView.fl, label: `fluorescence (${TP.lifetimeNs} ns lifetime)`, color: '#2e9e5b', area: true },
          ]} vlines={nsView.pulses.slice(0, 60).map((x) => ({ x, color: '#b0303a' }))} legend="tr" />
          <p className="small muted">Red: a pulse every {r.periodNs >= 100 ? r.periodNs.toFixed(0) : r.periodNs.toFixed(1)} ns. Each pulse excites {(r.excited * 100).toFixed(r.excited < 0.1 ? 1 : 0)}% of the molecules, which glow for a few ns. {r.d > 0.05 ? `Pulses come faster than the glow dies: ${(r.d * 100).toFixed(0)}% are still excited when the next pulse arrives and cannot be excited again.` : 'The glow has died before the next pulse: every pulse finds the molecules ready.'}</p>
        </div>
        <div>
          <div className="tpl-h">3 · One pixel ({s.dwellUs >= 1 ? s.dwellUs.toFixed(1) : (s.dwellUs * 1000).toFixed(0)} {s.dwellUs >= 1 ? 'µs' : 'ns'})</div>
          <svg viewBox="0 0 340 52" className="tpl-pixel" role="img" aria-label={`${Math.round(r.pulsesPerPixel)} pulses in one pixel`}>
            <rect x={6} y={10} width={328} height={26} className="tpl-px" />
            {Array.from({ length: pulseTicks }, (_, k) => <line key={k} x1={6 + ((k + 0.5) / pulseTicks) * 328} y1={12} x2={6 + ((k + 0.5) / pulseTicks) * 328} y2={34} className="tpl-tick" />)}
            <text x={170} y={48} textAnchor="middle" className="tiny">{r.pulsesPerPixel >= 1 ? `${r.pulsesPerPixel >= 100 ? r.pulsesPerPixel.toFixed(0) : r.pulsesPerPixel.toFixed(1)} pulses` : 'less than one pulse: some pixels get none'} → {r.signal.toFixed(r.signal < 10 ? 1 : 0)} detected photons in a bright cell</text>
          </svg>
          <div className="tpl-h">4 · Excitation per pulse</div>
          <LinePlot height={170} logX logY xLabel="power at the focus (mW)" yLabel="excited per pulse" yRange={[1e-4, 2]} series={[
            { x: satView.ps, y: satView.lin, label: '∝ P² (no saturation)', color: '#9aa3ad', dash: '4 3' },
            { x: satView.ps, y: satView.sat, label: 'with saturation', color: '#b0303a' },
          ]} vlines={[{ x: r.focalW * 1000, color: '#2f6fdb', label: `${(r.focalW * 1000).toFixed(1)} mW` }]} legend="tl" />
        </div>
        <div>
          <div className="tpl-h">5 · The image (photon counts)</div>
          <div className="tpl-img"><Heatmap data={img} nx={N} ny={N} cmap="gray" vmin={0} vmax={vmax} colorbar={false} axes={false} maxWidth={250} /></div>
          <p className="small muted">Simulated GCaMP-labeled neurons, {Math.round(r.signal)} photons in the brightest pixels, SNR ≈ {r.snr.toFixed(1)}. The graininess is photon shot noise: SNR grows only as √photons, so 4× the photons halves the noise.</p>
        </div>
      </div>

      <div className="cols cols-2">
        <table className="calc-table">
          <tbody>
            <tr><td>Power at the focus (after scattering)</td><td className="num">{fmtSI(r.focalW, 'W')}</td></tr>
            <tr><td>Energy per pulse</td><td className="num">{fmtSI(r.pulseEnergyJ, 'J')}</td></tr>
            <tr><td>Peak power</td><td className="num">{fmtSI(r.peakW, 'W')}</td></tr>
            <tr><td>Peak intensity at the focus</td><td className="num">{(r.peakIntensity / 1e13).toFixed(r.peakIntensity < 1e14 ? 1 : 0)} GW/cm²</td></tr>
            <tr><td>Duty cycle (fraction of time the laser is on)</td><td className="num">one part in {Number((1 / (s.repMHz * 1e6 * r.tauSample * 1e-15)).toPrecision(2)).toLocaleString('en-US')}</td></tr>
            <tr><td>Excitation probability per pulse (P² law / actual)</td><td className="num">{r.p.toFixed(r.p < 0.01 ? 4 : 3)} / {r.excited.toFixed(3)}</td></tr>
            <tr><td>Detected photons per pixel (bright cell)</td><td className="num"><b>{r.signal.toFixed(1)}</b>{r.unsatSignal > 1.3 * r.signal && <span className="muted"> (P² law alone: {r.unsatSignal.toFixed(0)})</span>}</td></tr>
          </tbody>
        </table>
        <div>
          <div className="tpl-bars" role="img" aria-label="signal, heating and photodamage relative to the typical setup">
            <div className="small muted">Relative to the typical setup (×1 = the "Typical setup" preset):</div>
            {[
              { label: 'Signal', v: r.signal / REF_SIGNAL, c: '#2e9e5b' },
              { label: 'Heating', v: r.heating, c: '#d9902c' },
              { label: 'Photodamage', v: r.damage, c: '#b0303a' },
            ].map((b) => (
              <div key={b.label} className="tpl-bar">
                <span>{b.label}</span>
                <span className="tpl-bar-track"><span className="tpl-bar-ref" /><span className="tpl-bar-fill" style={{ width: `${Math.min(100, (Math.log10(Math.max(b.v, 0.01)) + 2) / 4 * 100)}%`, background: b.c }} /></span>
                <b className="num">×{b.v >= 100 ? b.v.toFixed(0) : b.v >= 10 ? b.v.toFixed(1) : b.v.toFixed(2)}</b>
              </div>
            ))}
            <div className="tpl-bar tpl-bar-scale small muted"><span /><span className="tpl-scale-row"><span>×0.01</span><span>×1</span><span>×100</span></span><span /></div>
          </div>
          <p className="small muted">Heating comes from water absorbing the average power (∝ <Tex>{'\\bar P'}</Tex>). Nonlinear photodamage grows faster than the signal, roughly ∝ <Tex>{'\\bar P^{2.5}'}</Tex>/(fτ)<sup>1.5</sup> (Hopt &amp; Neher 2001), so the goal is the needed signal with the least peak intensity: compressed pulses, just enough power, and no more pulses than the dye can use.</p>
        </div>
      </div>
      <p className="note">Model: excitation per pulse p = δ<Tex>{'\\bar P^2'}</Tex>/(τf²)·(πNA²/(hcλ))² for a diffraction-limited focus (Denk, Strickler &amp; Webb 1990; Xu &amp; Webb 1996), δ = {TP.deltaGM} GM, NA {TP.na}, λ = {TP.lambdaNm} nm; at most one excitation per molecule per pulse; scattering length {TP.lsUm} µm; Gaussian pulses broadened by group-delay dispersion. Molecule count, collection efficiency and background are illustrative. <Kind k="approx" /></p>
    </div>
  );
}
