/**
 * Paraxial aperture laboratory: stop, pupils, NA, f-number, conjugates, field of view, vignetting.
 */
import { T } from '../learn/kit';
import { useMemo } from 'react';
import { solveSystem } from '../engine/paraxial';
import { Panel, Slider, Tex, Explain, Kind, Stat, Segmented } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import { RayDiagram } from './RayDiagram';
import { SystemControls, useUpd } from './Sidebar';
import { useRayFan } from './panels';

export default function ApertureLab() {
  const [cfg, update] = useUpd();
  const sys = cfg.system;
  const sol = solveSystem(sys);
  const fan = useRayFan(cfg);
  const H = Math.hypot(cfg.field.hx, cfg.field.hy);
  const curve = useMemo(() => {
    const N = [], apl = [], thin = [], approx = [];
    for (let k = 0; k <= 120; k++) {
      const n = 0.5 + (k / 120) * 7.5;
      N.push(n); apl.push(Math.min(1, 1 / (2 * n))); thin.push(Math.sin(Math.atan(1 / (2 * n)))); approx.push(1 / (2 * n));
    }
    return { N, apl, thin, approx };
  }, []);
  const lam = cfg.wavelength;
  return (
    <div className="module">
      <h2 className="module-title">Aperture, NA and f-number laboratory</h2>
      <p className="lead">Choose which aperture quantity you hold fixed; every dependent quantity is computed from it. The diagram is a <T id="paraxial">paraxial</T> thin-lens construction with a separate <T id="aperture-stop">aperture stop</T>, so the stop, <T id="entrance-pupil">entrance pupil</T> and <T id="exit-pupil">exit pupil</T> can differ.</p>
      <div className="cols cols-12">
        <Panel title="Controls">
          <SystemControls />
          <div className="subhead">Stop and lens</div>
          <Slider label="Stop position (− = in front of lens)" value={sys.stopPosition} min={-0.9 * sys.focalLength} max={0.9 * sys.focalLength} step={0.1} unit="mm" onChange={(v) => update((c) => { c.system.stopPosition = Math.abs(v) < 0.2 ? 0 : v; })}
            info="With the stop in front of the lens, the entrance pupil is the stop itself and the exit pupil is its image through the lens. With the stop behind the lens it is the other way round." />
          <Slider label="Lens clear aperture Ø" value={sys.lensClearAperture} min={1} max={150} log unit="mm" onChange={(v) => update((c) => { c.system.lensClearAperture = v; if (c.system.lensDiameter < v) c.system.lensDiameter = v * 1.1; })} info="The optically usable diameter. Rays outside it are blocked: this causes vignetting off axis." />
          <Slider label="Lens mechanical Ø" value={sys.lensDiameter} min={sys.lensClearAperture} max={200} log unit="mm" onChange={(v) => update((c) => { c.system.lensDiameter = v; })} />
          {sys.conjugate === 'infinity'
            ? <Slider label="Half field angle" value={sys.maxFieldAngleDeg} min={0} max={40} step={0.1} unit="°" onChange={(v) => update((c) => { c.system.maxFieldAngleDeg = v; })} />
            : <Slider label="Object half height" value={sys.maxObjectHeight} min={0} max={50} step={0.1} unit="mm" onChange={(v) => update((c) => { c.system.maxObjectHeight = v; })} />}
          <Slider label="Field position H" value={H} min={0} max={1} step={0.01} onChange={(v) => update((c) => { c.field = { hx: 0, hy: v }; })} />
          <Slider label="Object-space index n" value={sys.nObject} min={1} max={1.6} step={0.001} onChange={(v) => update((c) => { c.system.nObject = v; })} />
          <Slider label="Focus shift" value={cfg.focusShift} min={-200} max={200} step={0.5} unit="µm" onChange={(v) => update((c) => { c.focusShift = v; })} />
          <div className="row tight">
            <button className="btn" disabled={sol.vignetting < 0.001} onClick={() => update((c) => { c.pupil.shape = 'vignetted'; c.pupil.vigRadius = sol.vigRadius; c.pupil.vigOffset = sol.vigOffset * H; c.pupil.vigAngleDeg = 90; })}>Apply computed vignetting to the pupil</button>
          </div>
        </Panel>
        <Panel title="Side view" info="Marginal rays (orange, through the stop rim), chief ray (blue dashed, through the stop center). Rays blocked by the lens clear aperture are gray dashed. EP = entrance pupil, XP = exit pupil." tag="paraxial schematic" exportName="aperture_layout">
          <RayDiagram spec={sys} sol={sol} field={H} rayError={fan.tangential} height={360} />
          <div className="stats grid2" style={{ marginTop: 6 }}>
            <Stat label="Stop Ø" value={fmt(sol.stopDiameter)} unit="mm" />
            <Stat label="Lens clear aperture Ø · mechanical Ø" value={`${fmt(sys.lensClearAperture)} · ${fmt(sys.lensDiameter)}`} unit="mm" />
            <Stat label="Entrance pupil Ø / position" value={`${fmt(sol.epDiameter)} / ${fmt(sol.epPosition)}`} unit="mm" info="Position relative to the lens (− = left)." />
            <Stat label="Exit pupil Ø / position" value={`${fmt(sol.xpDiameter)} / ${fmt(sol.xpPosition)}`} unit="mm" />
            <Stat emph label="f-number f′/D_EP" value={fmt(sol.fNumber)} />
            <Stat label="Working f-number" value={fmt(sol.workingFNumber)} info="(XP-to-image distance)/D_XP. Equals f/# only for an object at infinity with the stop at the lens." />
            <Stat emph label="Image-side NA′ (model)" value={fmt(sol.naImage)} info={`Using the ${sys.principal === 'aplanatic' ? 'aplanatic (sine-condition)' : 'flat principal plane'} model.`} />
            <Stat label="NA′ aplanatic · flat plane" value={`${fmt(sol.naImageAplanatic)} · ${fmt(sol.naImageThin)}`} />
            <Stat label="Object-side NA" value={fmt(sol.naObject)} />
            <Stat label="Magnification m" value={fmt(sol.magnification)} />
            <Stat label="Image distance s′" value={fmt(sol.imageDistance)} unit="mm" />
            <Stat label="Full field of view" value={fmt(sol.fovDeg)} unit="°" />
            <Stat label="Image height at full field" value={fmt(sol.imageHeight)} unit="mm" />
            <Stat label="Vignetting at full field" value={`${fmt(sol.vignetting * 100)} %`} info="Fraction of the beam area blocked by the lens clear aperture at H = 1 (paraxial footprint estimate)." />
            <Stat label="Airy radius 0.61λ/NA′" value={fmt((0.61 * lam) / sol.naImage)} unit="µm" />
            <Stat label="Depth of focus n′λ/NA′²" value={fmt((sys.nImage * lam) / sol.naImage ** 2)} unit="µm" />
          </div>
        </Panel>
      </div>
      <div className="cols cols-2" style={{ marginTop: 10 }}>
        <Panel title="NA versus f-number: when is NA ≈ 1/(2N)?" exportName="na_vs_fnumber">
          <LinePlot height={240} xLabel="f-number N (object at infinity)" yLabel="image-side NA′ (n′ = 1)" yRange={[0, 1.02]}
            series={[{ x: curve.N, y: curve.apl, label: 'aplanatic: NA′ = 1/(2N)' }, { x: curve.N, y: curve.thin, label: 'flat thin lens: sin(atan(1/2N))' }, { x: curve.N, y: curve.approx, label: '1/(2N) used beyond NA=1', dash: '3 3', color: 'var(--muted)' }]}
            vlines={[{ x: sol.fNumber, label: `this system f/${fmt(sol.fNumber)}`, color: '#d9532c' }]} />
          <p className="note">For an aplanatic system (sine condition) the relation NA′ = n′/(2N) is exact, which is why it cannot go below N = 0.5 in air. A lens whose principal surface is a plane gives sin(atan(1/2N)), which agrees only for N ≳ 2 (small angles). <Kind k="exact" /> for each model; real lenses lie between.</p>
        </Panel>
        <Panel title="Definitions and the assumptions behind them">
          <div className="eq-box">
            <Tex block>{'N = f/\\# = \\frac{f\'}{D_{EP}}\\quad(\\text{object at }\\infty)\\qquad NA\' = n\'\\sin\\alpha\''}</Tex>
            <Tex block>{'\\text{sine condition: } n\\sin\\alpha = |m|\\,n\'\\sin\\alpha\'\\qquad N_w = \\frac{L_{XP}}{D_{XP}} \\approx (1+|m|)\\,N'}</Tex>
            <Tex block>{'NA\' \\approx \\frac{1}{2N_w}\\;\\;\\text{only for } n\'=1 \\text{ and small } \\alpha\' \\text{ or aplanatic systems}'}</Tex>
          </div>
          <table className="props">
            <tbody>
              <tr><td>Physical lens diameter</td><td>Mechanical size, including the mount edge. Has no optical meaning by itself.</td></tr>
              <tr><td>Clear aperture</td><td>The part of a surface that transmits light as designed. It can clip off-axis beams (vignetting) without being the stop.</td></tr>
              <tr><td>Aperture stop</td><td>The element that limits the cone of light from an on-axis point. It sets the brightness and the NA.</td></tr>
              <tr><td>Entrance pupil</td><td>Image of the stop seen from object space. Its diameter defines f/# for an object at infinity.</td></tr>
              <tr><td>Exit pupil</td><td>Image of the stop seen from image space. The wavefront W and the pupil function P are defined here.</td></tr>
              <tr><td>Field of view</td><td>Set by a field stop (often the sensor), not by the aperture stop. The chief ray goes through the stop center.</td></tr>
              <tr><td>NA</td><td>n sin α of the marginal ray. Diffraction depends on NA′ (image side) and λ: the cutoff frequency is 2NA′/λ.</td></tr>
              <tr><td>f-number</td><td>A first-order, infinity-conjugate quantity; at finite conjugates the working f-number N<sub>w</sub> governs image brightness and diffraction.</td></tr>
            </tbody>
          </table>
          <Explain title="What the diffraction modules use">
            <p>All PSF/MTF calculations use the image-side NA′ shown above (the selected principal-surface model). In "Aperture held constant", choosing f/# keeps N fixed while the focal length changes the pupil diameter; choosing D keeps the pupil fixed so N changes with f. Choosing NA′ fixes the diffraction cutoff 2NA′/λ directly.</p>
          </Explain>
          <Segmented small value={sys.principal} onChange={(v) => update((c) => { c.system.principal = v; })} options={[{ value: 'aplanatic', label: 'aplanatic model' }, { value: 'thinPlane', label: 'flat-plane model' }]} />
        </Panel>
      </div>
    </div>
  );
}
