/**
 * Image formation: incoherent convolution of test objects or uploaded images with the PSF.
 */
import { T } from '../learn/kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { makeTestImage, TEST_IMAGES, type TestImageId } from '../engine/testImages';
import { useWorker } from '../worker/client';
import { Heatmap } from '../viz/Heatmap';
import { LinePlot } from '../viz/LinePlot';
import { Panel, Slider, Select, Toggle, Explain, Kind, Segmented } from '../ui/controls';
import { useUpd } from './Sidebar';
import { fmt } from '../viz/format';
import { solveSystem } from '../engine/paraxial';
import { radialSpectrum, michelson } from '../engine/imaging';

type Source = TestImageId | 'photo' | 'upload';
interface Loaded { w: number; h: number; channels: Float32Array[] }

async function loadImage(src: string, size: number, color: boolean): Promise<Loaded> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  const d = ctx.getImageData(0, 0, size, size).data;
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; // sRGB → linear intensity
  if (color) {
    const ch = [0, 1, 2].map(() => new Float32Array(size * size));
    for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) ch[k][i] = lin(d[i * 4 + k]);
    return { w: size, h: size, channels: ch };
  }
  const g = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) g[i] = 0.2126 * lin(d[i * 4]) + 0.7152 * lin(d[i * 4 + 1]) + 0.0722 * lin(d[i * 4 + 2]);
  return { w: size, h: size, channels: [g] };
}

const toDisplay = (a: Float32Array) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { const x = Math.max(0, Math.min(1, a[i])); o[i] = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; } return o; };

export default function ImageSimulation() {
  const [cfg] = useUpd();
  const [source, setSource] = useState<Source>('usaf');
  const [upload, setUpload] = useState<string | null>(null);
  const [color, setColor] = useState(false);
  const [detector, setDetector] = useState(false);
  const [fieldDep, setFieldDep] = useState(false);
  const [grid, setGrid] = useState(3);
  const [fieldScale, setFieldScale] = useState(1);
  const sol = solveSystem(cfg.system);
  const airy = (0.61 * cfg.wavelength) / sol.naImage;
  const [pitch, setPitch] = useState(() => Number((airy / 2).toPrecision(2)));
  const [img, setImg] = useState<Loaded | null>(null);
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState<[number, number]>([0.5, 0.5]);
  const [line, setLine] = useState<[number, number, number, number] | null>(null);
  const [view, setView] = useState<'images' | 'spectrum'>('images');
  const drag = useRef<[number, number] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const size = fieldDep ? 384 : 512;

  useEffect(() => {
    let alive = true;
    (async () => {
      let r: Loaded;
      if (source === 'photo') r = await loadImage('./natural_photo.jpg', size, color);
      else if (source === 'upload' && upload) r = await loadImage(upload, size, color);
      else if (source === 'upload') return;
      else { const t = makeTestImage(source, size); r = { w: t.w, h: t.h, channels: color ? [t.data, t.data, t.data] : [t.data] }; }
      if (alive) setImg(r);
    })();
    return () => { alive = false; };
  }, [source, upload, color, size]);

  const lambdas = color ? [0.61, 0.54, 0.465] : [cfg.wavelength];
  const args = img && { cfg, w: img.w, h: img.h, channels: img.channels, channelLambdas: lambdas, pitch, detector, fieldDependent: fieldDep, grid, fieldScale };
  const key = JSON.stringify(cfg) + source + (upload?.length ?? 0) + color + pitch + detector + fieldDep + grid + fieldScale + size + (img ? img.channels.length : 0);
  const res = useWorker<any>('image', 'imageSim', args, key, !!img, 150);
  const out = res.data && img && res.data.ideal[0]?.length === img.w * img.h ? res.data : null;

  // crop for zoom
  const gamma = source === 'photo' || source === 'upload'; // photographs are shown sRGB-encoded; synthetic objects as linear intensity
  const crop = (ch: Float32Array[]) => {
    if (!img) return null;
    const W = img.w, cw = Math.round(W / zoom);
    const x0 = Math.max(0, Math.min(W - cw, Math.round(center[0] * W - cw / 2)));
    const y0 = Math.max(0, Math.min(W - cw, Math.round(center[1] * W - cw / 2)));
    return { cw, x0, y0, data: ch.map((a) => { const o = new Float32Array(cw * cw); for (let y = 0; y < cw; y++) for (let x = 0; x < cw; x++) o[y * cw + x] = a[(y + y0) * W + x + x0]; return gamma ? toDisplay(o) : o; }) };
  };
  const views = img ? [{ t: 'object', ch: img.channels }, { t: 'diffraction-limited', ch: out?.ideal }, { t: 'aberrated', ch: out?.aberr }] : [];
  const fov = img ? img.w * pitch : 0;

  const profiles = useMemo(() => {
    if (!line || !img || !out) return null;
    const [x1, y1, x2, y2] = line;
    const n = 300;
    const sample = (a: Float32Array) => {
      const ys = new Float64Array(n);
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1);
        const x = (x1 + t * (x2 - x1)) * img.w, y = (y1 + t * (y2 - y1)) * img.h;
        const xi = Math.min(img.w - 1, Math.max(0, Math.floor(x))), yi = Math.min(img.h - 1, Math.max(0, Math.floor(y)));
        ys[k] = a[yi * img.w + xi];
      }
      return ys;
    };
    const len = Math.hypot((x2 - x1) * img.w, (y2 - y1) * img.h) * pitch;
    const xs = Array.from({ length: n }, (_, k) => (k / (n - 1)) * len);
    const o = sample(img.channels[0]), i = sample(out.ideal[0]), a = sample(out.aberr[0]);
    return { xs, o, i, a, c: [michelson(o), michelson(i), michelson(a)] };
  }, [line, img, out, pitch]);

  const spectra = useMemo(() => {
    if (!img || !out) return null;
    const f = (d: Float32Array) => radialSpectrum({ w: img.w, h: img.h, data: d });
    return { o: f(img.channels[0]), i: f(out.ideal[0]), a: f(out.aberr[0]) };
  }, [img, out]);

  return (
    <div className="module">
      <h2 className="module-title">Image formation</h2>
      <p className="lead">Incoherent imaging of an <T id="intensity">intensity</T> object: image = object <T id="convolution">⊛</T> <T id="psf">PSF</T> (<T id="isoplanatic">isoplanatic</T>), sampled at the chosen image-plane <T id="pixel-pitch">pixel pitch</T>. The object is treated as already magnified to the image plane. Uses configuration {cfg.name}: λ = {fmt(cfg.wavelength * 1000)} nm, <T id="na">NA′</T> = {fmt(sol.naImage)}.</p>
      <div className="cols cols-12">
        <Panel title="Object and sampling">
          <Select label="Object" value={source} onChange={setSource} options={[...TEST_IMAGES.map((t) => ({ value: t.id as Source, label: t.label })), { value: 'photo', label: 'Natural photograph (OptiSuite plate)' }, { value: 'upload', label: upload ? 'Your image' : 'Upload your own image…' }]} />
          <div className="row tight"><button className="btn" onClick={() => fileRef.current?.click()}>Upload image…</button><span className="small muted">stays in this browser</span></div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setUpload(URL.createObjectURL(f)); setSource('upload'); } e.target.value = ''; }} />
          <Slider label="Pixel pitch (image plane)" value={pitch} min={0.02} max={20} log unit="µm" onChange={setPitch} info={`Field of view = ${size} px × pitch. Nyquist sampling of this optics needs pitch ≤ λ/(4NA′) = ${fmt(cfg.wavelength / (4 * sol.naImage))} µm.`} />
          <div className="row tight"><button className="btn" onClick={() => setPitch(Number((airy / 3).toPrecision(2)))}>Airy/3 (resolved PSF)</button><button className="btn" onClick={() => setPitch(Number((cfg.wavelength / (4 * sol.naImage)).toPrecision(2)))}>Nyquist</button></div>
          <div className="derived"><span>FOV {fmt(fov)} µm</span><span>Airy r {fmt(airy)} µm = {fmt(airy / pitch)} px</span></div>
          <Toggle label="Integrate PSF over detector pixels" value={detector} onChange={setDetector} />
          <Toggle label="RGB: three wavelengths (610/540/465 nm)" value={color} onChange={setColor} info="Each channel is convolved with the PSF at its own wavelength (same OPD in µm). Images are converted from sRGB to linear intensity before blurring." />
          <Toggle label="Field-dependent PSF (approximate)" value={fieldDep} onChange={setFieldDep} info="Piecewise interpolation: the object is split with bilinear weights over a G×G grid of field points and each part is convolved with the PSF computed at its node (Nagy & O'Leary). Image corners are at the chosen |H|." />
          {fieldDep && <>
            <Slider label="Field grid G" value={grid} min={2} max={5} step={1} onChange={(v) => setGrid(Math.round(v))} />
            <Slider label="|H| at the image corners" value={fieldScale} min={0} max={1} step={0.01} onChange={setFieldScale} />
          </>}
          {res.busy && <div className="small muted">Computing… {res.progress ? `${Math.round(res.progress * 100)} %` : ''}</div>}
          {res.error && <div className="error">{res.error}</div>}
          <div className="subhead">Inspect</div>
          <Slider label="Zoom" value={zoom} min={1} max={8} step={1} onChange={setZoom} />
          <p className="note">Click an image to center the zoom; drag on the object to draw a line profile.</p>
        </Panel>
        <div className="cols" style={{ gap: 10 }}>
          <Panel title="Object · diffraction-limited · aberrated" busy={res.busy} actions={<Segmented small value={view} onChange={setView} options={[{ value: 'images', label: 'images' }, { value: 'spectrum', label: 'frequency content' }]} />} exportName="image_formation">
            {view === 'images' ? (
              <div className="image-trio">
                {views.map((v, idx) => {
                  const c = v.ch ? crop(v.ch) : null;
                  if (!c) return <div key={idx} className="placeholder">computing…</div>;
                  const half = (c.cw * pitch) / 2;
                  const cx = (c.x0 + c.cw / 2) * pitch - fov / 2, cy = fov / 2 - (c.y0 + c.cw / 2) * pitch;
                  const ext: [number, number, number, number] = [cx - half, cx + half, cy - half, cy + half];
                  const toImg = (x: number, y: number) => [(x + fov / 2) / fov, (fov / 2 - y) / fov] as [number, number];
                  return (
                    <div key={idx}>
                      <Heatmap data={c.data[0]} rgb={c.data.length === 3 ? [c.data[0], c.data[1], c.data[2]] : undefined} nx={c.cw} ny={c.cw} cmap="gray" vmin={0} vmax={1} origin="upper" extent={ext} colorbar={false} title={v.t} xLabel="x (µm)" maxWidth={420}
                        overlay={line ? { lines: [{ x1: line[0] * fov - fov / 2, y1: fov / 2 - line[1] * fov, x2: line[2] * fov - fov / 2, y2: fov / 2 - line[3] * fov, color: '#e0663a', width: 1.5 }] } : undefined}
                        onPointer={(x, y, kind) => {
                          const p = toImg(x, y);
                          if (kind === 'down') drag.current = p;
                          if (kind === 'move' && drag.current && idx === 0) setLine([drag.current[0], drag.current[1], p[0], p[1]]);
                          if (kind === 'up') {
                            if (drag.current && Math.hypot(p[0] - drag.current[0], p[1] - drag.current[1]) < 0.01) setCenter(p);
                            drag.current = null;
                          }
                        }} />
                    </div>
                  );
                })}
              </div>
            ) : spectra ? (
              <LinePlot height={260} logY xLabel="spatial frequency (cycles/µm, image plane)" yLabel="radially averaged power" legend="tr"
                series={[{ x: spectra.o.f.map((f) => f / pitch), y: spectra.o.p, label: 'object', color: 'var(--muted)' }, { x: spectra.i.f.map((f) => f / pitch), y: spectra.i.p, label: 'diffraction-limited' }, { x: spectra.a.f.map((f) => f / pitch), y: spectra.a.p, label: 'aberrated' }]}
                vlines={[{ x: (2 * sol.naImage) / cfg.wavelength, label: 'optical cutoff 2NA′/λ', color: '#d9532c' }]} />
            ) : <div className="placeholder">computing…</div>}
          </Panel>
          <Panel title="Line profile" info="Intensity along the drawn line (first channel), with Michelson contrast (Imax − Imin)/(Imax + Imin).">
            {profiles ? (
              <>
                <LinePlot height={200} xLabel="distance along the line (µm)" yLabel="intensity" series={[{ x: profiles.xs, y: profiles.o, label: 'object', color: 'var(--muted)' }, { x: profiles.xs, y: profiles.i, label: 'diffraction-limited' }, { x: profiles.xs, y: profiles.a, label: 'aberrated' }]} />
                <div className="inline-stats"><span>contrast: object {fmt(profiles.c[0])}</span><span>diffraction-limited {fmt(profiles.c[1])}</span><span>aberrated {fmt(profiles.c[2])}</span></div>
              </>
            ) : <p className="note">Drag across the object image (left) to draw a profile line.</p>}
          </Panel>
        </div>
      </div>
      <Explain title="Model and limitations">
        <p>Incoherent, linear, shift-invariant imaging: I<sub>img</sub> = I<sub>obj</sub> ⊛ PSF, computed by FFT with mirror padding at the borders. The PSF is computed at exactly the pixel pitch by a matrix Fourier transform (or integrated over the pixel area when detector integration is on). Coherent or partially coherent illumination (e.g. transmitted bright-field with a condenser) is not modeled. <Kind k="approx" /></p>
        <p>Field-dependent mode interpolates between PSFs at G×G field points; it is a numerical approximation whose accuracy improves with G. <Kind k="numerical" /> Built-in objects are synthetic; the beads and neurons are illustrative, not measured data. <Kind k="illustrative" /></p>
      </Explain>
    </div>
  );
}
