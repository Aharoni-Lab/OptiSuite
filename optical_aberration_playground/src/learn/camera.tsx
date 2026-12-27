/**
 * Camera-lens topics: sensor formats and the crop factor, telephoto designs and perspective,
 * and macro (close-up) imaging.
 */
import { useMemo, useState } from 'react';
import { Kind, Select, Slider } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { fmt } from '../viz/format';
import { FF_DIAG, SENSOR_FORMATS, angleOfView, cropFactor, diag, objectDistanceFor, workingFNumber } from './lensMath';
import { LAYOUTS, traceLayout } from './fnumber';

/* ------------------------------------------------------------------ sensor formats */

export function SensorFormats() {
  const [sel, setSel] = useState('apsc');
  const k = 3.9, W = 260, H = 192, cx = 112, cy = 97;
  const S = SENSOR_FORMATS.find((s) => s.id === sel)!;
  return (
    <div className="demo">
      <div className="cols cols-12">
        <figure className="fig sf-fig">
          <svg viewBox={`-12 0 ${W + 24} ${H}`} role="img" aria-label="Sensor formats drawn to scale">
            <circle cx={cx} cy={cy} r={(FF_DIAG / 2) * k} className="sf-circle" />
            {SENSOR_FORMATS.map((s) => (
              <rect key={s.id} x={cx - (s.w / 2) * k} y={cy - (s.h / 2) * k} width={s.w * k} height={s.h * k}
                className={`sf-rect ${s.id === sel ? 'on' : ''}`} onClick={() => setSel(s.id)} />
            ))}
            <text x={cx} y={cy - (FF_DIAG / 2) * k - 3} textAnchor="middle" className="tiny">full-frame image circle Ø {fmt(FF_DIAG, 3)} mm</text>
            <text x={cx} y={H - 1} textAnchor="middle" className="tiny">drawn to scale, centered on the lens axis; click a rectangle</text>
          </svg>
        </figure>
        <div>
          <Select label="Format" value={sel} onChange={setSel} options={SENSOR_FORMATS.map((s) => ({ value: s.id, label: s.name }))} />
          <table className="calc-table">
            <tbody>
              <tr><td>Active area</td><td>{S.w} × {S.h} mm</td></tr>
              <tr><td>Diagonal</td><td>{fmt(diag(S), 3)} mm</td></tr>
              <tr><td>Crop factor (43.3 mm ÷ diagonal)</td><td><b>{fmt(cropFactor(S), 3)}</b></td></tr>
              <tr><td>Area compared with full frame</td><td>{fmt((S.w * S.h) / (36 * 24), 3)}× ({fmt(Math.log2((36 * 24) / (S.w * S.h)), 2)} stops less light at the same f-number and framing)</td></tr>
              <tr><td>Typical pixel pitch</td><td>{S.pixelUm} µm → {fmt((S.w * 1000 / S.pixelUm) * (S.h * 1000 / S.pixelUm) / 1e6, 3)} MP</td></tr>
              <tr><td>Used in</td><td>{S.use}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <p className="note">A sensor format names the size of the light-sensitive rectangle. The "inch" names (1-inch, 2/3-inch, 1/2.3-inch) are inherited from video camera tubes, whose glass envelope was that wide: a "1-inch" sensor has a 16 mm diagonal, about two thirds of an inch. Always look up the millimeters. <Kind k="exact" /> (nominal sizes; individual sensors vary by a few percent)</p>
    </div>
  );
}

/** Same lens on two formats: the smaller sensor crops the center of the same image. */
export function CropDemo() {
  const [f, setF] = useState(50);
  const [sel, setSel] = useState('apsc');
  const S = SENSOR_FORMATS.find((s) => s.id === sel)!;
  const cf = cropFactor(S);
  const W = 360, H = 240, sc = W / 36 / 1.05; // full-frame image 36 mm → W px
  const cx = W / 2, cy = H / 2;
  // a simple scene: hills, a house, a tree, a sun, scaled with the focal length (wider lens → smaller things)
  const z = f / 50;
  const sceneEl = (
    <g transform={`translate(${cx} ${cy}) scale(${z}) translate(${-cx} ${-cy})`}>
      <rect x={-2000} y={-2000} width={4400} height={2000 + cy + 30} className="cd-sky" />
      <path d={`M -2000 ${cy + 30} Q ${cx - 120} ${cy - 30} ${cx} ${cy + 20} T ${cx + 2000} ${cy + 10} L ${cx + 2000} 2400 L -2000 2400 Z`} className="cd-hill" />
      <circle cx={cx + 110} cy={cy - 70} r={16} className="cd-sun" />
      <rect x={cx - 34} y={cy - 6} width={44} height={34} className="cd-house" /><path d={`M ${cx - 40} ${cy - 4} L ${cx - 12} ${cy - 30} L ${cx + 16} ${cy - 4} Z`} className="cd-roof" />
      <rect x={cx + 44} y={cy + 0} width={6} height={26} className="cd-trunk" /><circle cx={cx + 47} cy={cy - 6} r={15} className="cd-tree" />
      <rect x={cx - 150} y={cy + 6} width={5} height={22} className="cd-trunk" /><circle cx={cx - 148} cy={cy} r={12} className="cd-tree" />
    </g>
  );
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Lens focal length" value={f} min={10} max={300} log unit="mm" onChange={setF} />
        <Select label="Smaller sensor" value={sel} onChange={setSel} options={SENSOR_FORMATS.filter((s) => s.id !== 'ff' && s.id !== 'mf').map((s) => ({ value: s.id, label: s.name }))} />
      </div>
      <figure className="fig cd-fig">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The same lens image captured by a full-frame and a smaller sensor">
          <defs><clipPath id="cd-clip"><rect x={cx - 18 * sc} y={cy - 12 * sc} width={36 * sc} height={24 * sc} /></clipPath></defs>
          <g clipPath="url(#cd-clip)">{sceneEl}</g>
          <rect x={cx - 18 * sc} y={cy - 12 * sc} width={36 * sc} height={24 * sc} className="cd-ff" />
          <rect x={cx - (S.w / 2) * sc} y={cy - (S.h / 2) * sc} width={S.w * sc} height={S.h * sc} className="cd-crop" />
          <text x={cx - 18 * sc + 4} y={cy - 12 * sc + 12} className="tiny cd-label">full frame: {fmt(angleOfView(FF_DIAG, f), 3)}° diagonal</text>
          <text x={cx - (S.w / 2) * sc + 4} y={cy + (S.h / 2) * sc - 5} className="tiny cd-label">{S.name}: {fmt(angleOfView(diag(S), f), 3)}°</text>
        </svg>
        <figcaption>The lens forms the same image whatever sensor sits behind it. A smaller sensor records only the central part, so the picture looks as if it were taken with a lens {fmt(cf, 3)}× longer: a {fmt(f)} mm lens on {S.name} frames like a <b>{fmt(f * cf)} mm</b> lens on full frame. <span className="fig-kind">Schematic scene.</span></figcaption>
      </figure>
      <table className="calc-table">
        <thead><tr><th>To get the same picture on full frame as {fmt(f)} mm f/2.8 on {S.name}</th><th>use</th><th>why</th></tr></thead>
        <tbody>
          <tr><td>Same field of view</td><td>{fmt(f * cf)} mm</td><td>focal length × crop factor</td></tr>
          <tr><td>Same depth of field and background blur</td><td>f/{fmt(2.8 * cf, 2)}</td><td>f-number × crop factor (same entrance-pupil diameter {fmt(f / 2.8, 3)} mm)</td></tr>
          <tr><td>Same exposure (brightness per pixel)</td><td>f/2.8, same time and ISO</td><td>exposure depends on the f-number only</td></tr>
          <tr><td>Same total light and noise in the whole picture</td><td>f/{fmt(2.8 * cf, 2)} at ISO × {fmt(cf * cf, 3)}</td><td>total light ∝ sensor area / N²</td></tr>
        </tbody>
      </table>
      <p className="note">The crop factor does not change the lens: its focal length, its f-number and its exposure stay the same. It changes how much of the image is kept and how much it is enlarged for viewing, which is what changes the field of view, the depth of field and the noise of the final picture. <Kind k="exact" /></p>
    </div>
  );
}

/* ------------------------------------------------------------------ telephoto */

/** A plain long-focus lens next to a telephoto design with the same effective focal length. */
export function TelephotoFig() {
  const L = LAYOUTS.telephoto, t = traceLayout(L, 12);
  const efl = t.efl, s = 0.6, X0 = 130, Yp = 58, Yt = 160;
  const length = L.d + t.bfd;
  return (
    <figure className="fig tp-fig">
      <svg viewBox="0 0 480 205" role="img" aria-label="A single long-focus lens and a telephoto lens with the same focal length">
        <defs><marker id="tp-arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="fn-arrhead" /></marker></defs>
        {/* simple lens */}
        <line x1={6} y1={Yp} x2={474} y2={Yp} className="axis" />
        <ellipse cx={X0} cy={Yp} rx={4} ry={22} className="fn-lens" />
        <polyline points={`${X0 - 20},${Yp - 16} ${X0},${Yp - 16} ${X0 + efl / s},${Yp}`} className="fn-ray" />
        <polyline points={`${X0 - 20},${Yp + 16} ${X0},${Yp + 16} ${X0 + efl / s},${Yp}`} className="fn-ray" />
        <line x1={X0 + efl / s} y1={Yp - 18} x2={X0 + efl / s} y2={Yp + 18} className="sensor-line" />
        <line x1={X0} y1={Yp + 30} x2={X0 + efl / s} y2={Yp + 30} className="dim" markerStart="url(#tp-arr)" markerEnd="url(#tp-arr)" />
        <text x={X0 + efl / s / 2} y={Yp + 42} textAnchor="middle" className="tiny">single lens: length ≈ focal length = {fmt(efl, 3)}</text>
        {/* telephoto */}
        <line x1={6} y1={Yt} x2={474} y2={Yt} className="axis" />
        <ellipse cx={X0} cy={Yt} rx={4} ry={22} className="fn-lens" />
        <ellipse cx={X0 + L.d / s} cy={Yt} rx={4} ry={14} className="fn-lens neg" />
        {[1, -1].map((sg) => <polyline key={sg} points={`${X0 - 20},${Yt - sg * 16} ${X0},${Yt - sg * 16} ${X0 + L.d / s},${Yt - sg * 16 * (t.y2 / t.h)} ${X0 + length / s},${Yt}`} className="fn-ray" />)}
        <line x1={X0 + length / s} y1={Yt - 18} x2={X0 + length / s} y2={Yt + 18} className="sensor-line" />
        <line x1={X0 + t.xP / s} y1={Yt - 26} x2={X0 + t.xP / s} y2={Yt + 14} className="fn-pp" />
        <text x={X0 + t.xP / s} y={Yt - 30} textAnchor="middle" className="tiny fn-pp-t">P′</text>
        {[1, -1].map((sg) => <line key={sg} x1={X0 + t.xP / s} y1={Yt - sg * 16} x2={X0 + L.d / s} y2={Yt - sg * 16 * (t.y2 / t.h)} className="fn-ext" />)}
        <line x1={X0} y1={Yt + 26} x2={X0 + length / s} y2={Yt + 26} className="dim" markerStart="url(#tp-arr)" markerEnd="url(#tp-arr)" />
        <text x={X0 + length / s / 2} y={Yt + 38} textAnchor="middle" className="tiny">telephoto: front of lens to sensor = {fmt(length, 3)} ({fmt(length / efl, 2)} × the focal length)</text>
      </svg>
      <figcaption>Both lenses have the same effective focal length, so they form the same image size and field of view. The telephoto adds a negative group behind a positive one: the rays reach the sensor as if bent at the principal plane P′, which sits in front of the lens. The <b>telephoto ratio</b> (length ÷ focal length, here {fmt(length / efl, 2)}) is below 1. <span className="fig-kind">Paraxial thin lenses, same units in both.</span></figcaption>
    </figure>
  );
}

/** Perspective depends on where you stand, not on the focal length. */
export function PerspectiveDemo() {
  const [d, setD] = useState(3);
  const bgDist = 40, person = 1.75, building = 12;
  const f = (0.6 * 24 * d) / person; // focal length that makes the person 60% of the frame height on full frame
  const H = 170, W = 300, ground = H - 14;
  const pH = 0.6 * H, bH = (building / (d + bgDist)) * (0.6 * H * d / person);
  const angle = angleOfView(36, f);
  return (
    <div className="demo">
      <Slider label="Camera-to-person distance (the person is kept the same size by zooming)" value={d} min={0.6} max={40} log unit="m" onChange={setD} />
      <div className="cols cols-12">
        <figure className="fig persp-fig">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Framing a person at different distances: the background size changes">
            <defs><clipPath id="persp-clip"><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
            <g clipPath="url(#persp-clip)">
            <rect x={0} y={0} width={W} height={H} className="cd-sky" />
            <rect x={0} y={ground} width={W} height={H - ground} className="cd-hill" />
            {[-1, 0, 1].map((k) => <rect key={k} x={W / 2 + k * bH * 1.1 - bH * 0.4 + 60} y={ground - bH} width={bH * 0.8} height={bH} className="cd-house" />)}
            <g className="fv-ref"><circle cx={W / 2 - 40} cy={ground - pH + pH * 0.07} r={pH * 0.07} /><rect x={W / 2 - 40 - pH * 0.09} y={ground - pH * 0.86} width={pH * 0.18} height={pH * 0.48} rx={pH * 0.04} /><rect x={W / 2 - 40 - pH * 0.075} y={ground - pH * 0.4} width={pH * 0.06} height={pH * 0.4} /><rect x={W / 2 - 40 + pH * 0.015} y={ground - pH * 0.4} width={pH * 0.06} height={pH * 0.4} /></g>
            </g>
          </svg>
          <figcaption>The person stays the same size; the 12 m buildings 40 m behind grow as you step back and zoom in. <span className="fig-kind">Pinhole perspective.</span></figcaption>
        </figure>
        <table className="calc-table">
          <tbody>
            <tr><td>Focal length needed (full frame)</td><td><b>{fmt(f, 3)} mm</b></td></tr>
            <tr><td>Horizontal angle of view</td><td>{fmt(angle, 3)}°</td></tr>
            <tr><td>Building height ÷ person height in the picture</td><td>{fmt(bH / pH, 3)}</td></tr>
            <tr><td>Same ratio if you stood at 1 m</td><td>{fmt(((building / (1 + bgDist)) * (1 / person)), 3)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="note">The size ratio of two objects in a picture depends only on their distances from the camera (the entrance pupil): (size/distance). Standing far away with a long lens makes the background large relative to the subject ("telephoto compression"); a wide lens up close makes it small. Cropping a wide-angle photo from the same place gives exactly the telephoto perspective. <Kind k="exact" /></p>
    </div>
  );
}

/* ------------------------------------------------------------------ macro */

export function MacroDemo() {
  const [f, setF] = useState(100);
  const [m, setM] = useState(1);
  const [N, setN] = useState(8);
  const c = 0.029, lam = 0.55;
  const s = objectDistanceFor(f, m), v = f * (1 + m);
  const Nw = workingFNumber(N, m);
  const dofTotal = (2 * Nw * c) / (m * m); // mm, object side
  const airy = 2.44 * lam * Nw; // µm on the sensor
  const ms = useMemo(() => Array.from({ length: 100 }, (_, i) => 0.05 * Math.pow(40, i / 99)), []);
  return (
    <div className="demo">
      <div className="cols cols-3">
        <Slider label="Focal length" value={f} min={35} max={200} unit="mm" onChange={setF} />
        <Slider label="Magnification m (1 = life size)" value={m} min={0.05} max={2} log unit="×" onChange={setM} />
        <Slider label="f-number set on the lens" value={N} min={2.8} max={32} log onChange={setN} />
      </div>
      <div className="cols cols-2">
        <table className="calc-table">
          <tbody>
            <tr><td>Object distance (thin lens)</td><td>{fmt(s, 3)} mm</td></tr>
            <tr><td>Lens-to-sensor distance f(1 + m)</td><td>{fmt(v, 3)} mm (extension {fmt(v - f, 3)} mm)</td></tr>
            <tr><td>Field on full frame</td><td>{fmt(36 / m, 3)} × {fmt(24 / m, 3)} mm</td></tr>
            <tr><td>Effective f-number N(1 + m)</td><td><b>f/{fmt(Nw, 3)}</b> ({fmt(2 * Math.log2(1 + m), 2)} stops darker)</td></tr>
            <tr><td>Depth of field ≈ 2N(1 + m)c/m²</td><td><b>{dofTotal >= 1 ? `${fmt(dofTotal, 3)} mm` : `${fmt(dofTotal * 1000, 3)} µm`}</b></td></tr>
            <tr><td>Diffraction spot on the sensor</td><td>{fmt(airy, 3)} µm {airy > 2 * c * 1000 ? '(softer than the circle of confusion)' : ''}</td></tr>
          </tbody>
        </table>
        <LinePlot height={180} logX logY xLabel="magnification m" yLabel="depth of field (mm)" series={[
          { x: ms, y: ms.map((q) => (2 * N * (1 + q) * c) / (q * q)), label: `f/${fmt(N, 2)}`, color: '#2f6fdb', width: 2 },
          { x: [m], y: [dofTotal], scatter: true, color: '#d9532c', label: 'now' },
        ]} legend="tr" />
      </div>
      <p className="note">Close up, the image moves away from the lens, the cone of light reaching the sensor gets narrower and the effective f-number grows to N(1 + m): at 1:1, f/8 on the barrel behaves as f/16 for exposure and diffraction. The depth of field shrinks as 1/m² and does not depend on the focal length; a longer macro lens only buys working distance (at 1:1 the object is 2f away). <Kind k="exact" /> (thin lens, pupil magnification 1)</p>
    </div>
  );
}

/** Typical camera lenses on full frame, computed. */
export function LensTypesTable() {
  const rows = [
    { f: 14, name: 'Ultra-wide', use: 'architecture, interiors, astrophotography' },
    { f: 24, name: 'Wide-angle', use: 'landscape, street' },
    { f: 50, name: 'Normal', use: 'about the perspective of the eye at a normal viewing distance' },
    { f: 85, name: 'Short telephoto (portrait)', use: 'portraits: flattering perspective from 2–4 m' },
    { f: 200, name: 'Telephoto', use: 'sports, wildlife; usually a telephoto design (shorter than f)' },
    { f: 600, name: 'Super-telephoto', use: 'birds, sports from the stands' },
  ];
  return (
    <table className="calc-table">
      <thead><tr><th>Focal length (full frame)</th><th>Type</th><th>Diagonal angle</th><th>Field at 10 m</th><th>Typical use</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.f}><td>{r.f} mm</td><td>{r.name}</td><td>{fmt(angleOfView(FF_DIAG, r.f), 3)}°</td><td>{fmt((36 * 10000) / r.f / 1000, 3)} × {fmt((24 * 10000) / r.f / 1000, 3)} m</td><td>{r.use}</td></tr>)}
        <tr><td>60–200 mm, focuses to 1:1</td><td>Macro</td><td>—</td><td>at 1:1: 36 × 24 mm</td><td>insects, products, specimens; corrected for close distances</td></tr></tbody>
    </table>
  );
}
