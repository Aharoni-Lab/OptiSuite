/**
 * Aperture, exposure time, ISO and brightness: one scene rendered with the physics of each
 * setting. The f-number sets the light per area (∝ 1/N²) and the background blur, the exposure
 * time sets the light and the motion blur, ISO only amplifies the photons already collected.
 */
import { useEffect, useRef, useState } from 'react';
import { Kind, Slider } from '../ui/controls';
import { fmt } from '../viz/format';
import { blurDiameter, depthOfField, exposureValue, relativeExposure } from './lensMath';

const SCENES = [{ name: 'bright sun', ev: 15 }, { name: 'overcast', ev: 12 }, { name: 'bright room', ev: 8 }, { name: 'dim room', ev: 5 }, { name: 'night street', ev: 3 }];
const F = 85, S = 3000, BG = 30000, SENSOR_W = 36; // an 85 mm lens on full frame, subject at 3 m, background at 30 m
const FULL = 4000; // photoelectrons for a white object at a correct ISO 100 exposure (≈ full well)
const READ = 3; // read noise, e⁻
const SPEED = 1500; // moving object speed in canvas pixels per second

type RGB = [number, number, number];
const SKY: RGB = [0.55, 0.72, 0.95], TREE1: RGB = [0.16, 0.36, 0.18], TREE2: RGB = [0.35, 0.58, 0.3], GROUND: RGB = [0.45, 0.4, 0.3];
const FACE: RGB = [0.92, 0.72, 0.58], SHIRT: RGB = [0.78, 0.18, 0.2], BALL: RGB = [0.98, 0.86, 0.15];

function boxBlur(a: Float32Array, W: number, H: number, r: number) {
  if (r < 0.5) return;
  const R = Math.round(r), tmp = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -R; k <= R; k++) { const xx = Math.min(W - 1, Math.max(0, x + k)); s += a[y * W + xx]; n++; } tmp[y * W + x] = s / n; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -R; k <= R; k++) { const yy = Math.min(H - 1, Math.max(0, y + k)); s += tmp[yy * W + x]; n++; } a[y * W + x] = s / n; }
  }
}

function gauss() { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export function renderScene(canvas: HTMLCanvasElement, N: number, t: number, iso: number, sceneEv: number) {
  const W = 300, H = 170;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pxPerMm = W / SENSOR_W;
  const bgBlurPx = (blurDiameter(F, N, S, BG) * pxPerMm) / 2;
  const motionPx = SPEED * t;
  const exposure = relativeExposure(N, t, 100, sceneEv); // photons relative to a correct ISO-100 exposure
  const gain = iso / 100 / FULL;
  const out = ctx.createImageData(W, H);
  const horizon = Math.round(H * 0.78);
  for (let c = 0; c < 3; c++) {
    // background: sky, a row of trees, the ground, all at 30 m and blurred together
    const bg = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const tree = y > H * 0.28 && y < horizon && Math.sin((x / 9) + Math.sin(y / 23)) > -0.1;
      bg[y * W + x] = y >= horizon ? GROUND[c] : tree ? (Math.floor(x / 9) % 2 ? TREE1[c] : TREE2[c]) : SKY[c] * (0.85 + 0.15 * (1 - y / H));
    }
    boxBlur(bg, W, H, bgBlurPx / 1.7);
    // subject (in focus) and moving ball (motion-blurred)
    const img = bg;
    const cx = W * 0.38;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x - cx, head = dx * dx + (y - 62) ** 2 < 15 * 15;
      const body = Math.abs(dx) < 22 - Math.max(0, 90 - y) * 0.6 && y > 78;
      if (head) img[y * W + x] = FACE[c]; else if (body) img[y * W + x] = SHIRT[c];
    }
    const by = 120, br = 11, bx0 = W * 0.72;
    for (let y = by - br; y <= by + br; y++) for (let x = 0; x < W; x++) {
      // fraction of the exposure during which the ball (moving right by motionPx) covers this pixel
      const half = Math.sqrt(Math.max(0, br * br - (y - by) ** 2));
      if (half <= 0) continue;
      // centers that cover x: [x − half, x + half]; centers visited: [bx0 − L/2, bx0 + L/2]
      const L = motionPx;
      const f = L < 0.5 ? (Math.abs(x - bx0) <= half ? 1 : 0)
        : Math.max(0, Math.min(x + half, bx0 + L / 2) - Math.max(x - half, bx0 - L / 2)) / L;
      if (f <= 0) continue;
      img[y * W + x] = img[y * W + x] * (1 - f) + BALL[c] * f;
    }
    for (let i = 0; i < W * H; i++) {
      const e = Math.min(FULL * 1.15, img[i] * FULL * exposure); // photoelectrons, full well at 115%
      const noisy = Math.max(0, e + gauss() * Math.sqrt(e + READ * READ));
      const v = Math.min(1, noisy * gain);
      out.data[i * 4 + c] = Math.round(255 * Math.pow(v, 1 / 2.2));
    }
  }
  for (let i = 0; i < W * H; i++) out.data[i * 4 + 3] = 255;
  ctx.putImageData(out, 0, 0);
}

export function ExposureLab() {
  const [N, setN] = useState(2.8);
  const [t, setT] = useState(1 / 500);
  const [iso, setIso] = useState(100);
  const [ev, setEv] = useState(12);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) renderScene(ref.current, N, t, iso, ev); }, [N, t, iso, ev]);
  const rel = relativeExposure(N, t, iso, ev);
  const stops = Math.log2(rel);
  const photonsMid = 0.18 * FULL * relativeExposure(N, t, 100, ev);
  const snr = photonsMid / Math.sqrt(photonsMid + READ * READ);
  const dof = depthOfField(F, N, 0.029, S);
  const bgBlur = (blurDiameter(F, N, S, BG) / SENSOR_W) * 100;
  const tStr = t >= 0.5 ? `${fmt(t, 2)} s` : `1/${Math.round(1 / t)} s`;
  const fixBy = (what: 'N' | 't' | 'iso') => {
    if (what === 't') setT(Math.min(4, Math.max(1 / 8000, t / rel)));
    if (what === 'N') setN(Math.min(22, Math.max(1.4, N * Math.sqrt(rel))));
    if (what === 'iso') setIso(Math.min(51200, Math.max(50, iso / rel)));
  };
  const evSet = exposureValue(N, t);
  const equiv = [1.4, 2.8, 5.6, 11, 22].map((n) => ({ n, t: (n * n) / 2 ** evSet }));
  return (
    <div className="demo">
      <div className="row tight wrap">{SCENES.map((s) => <button key={s.name} className={`chip ${ev === s.ev ? 'on' : ''}`} onClick={() => setEv(s.ev)}>{s.name} (EV {s.ev})</button>)}</div>
      <div className="cols cols-3">
        <Slider label="Aperture: f-number N" value={N} min={1.4} max={22} log onChange={setN} />
        <Slider label="Exposure time t" value={t} min={1 / 8000} max={4} log unit="s" onChange={setT} />
        <Slider label="ISO (gain)" value={iso} min={50} max={51200} log onChange={setIso} />
      </div>
      <div className="cols cols-12 expo-cols">
        <div className="expo-canvas"><canvas ref={ref} aria-label="Simulated photograph with the chosen settings" /><div className="small muted">85 mm lens, full frame, f/{fmt(N, 2)}, {tStr}, ISO {Math.round(iso)}. Subject at 3 m, trees at 30 m, ball moving.</div></div>
        <table className="calc-table">
          <tbody>
            <tr><td>Exposure</td><td><b className={Math.abs(stops) < 0.34 ? 'good' : 'bad'}>{Math.abs(stops) < 0.34 ? 'correct' : stops > 0 ? `${fmt(stops, 2)} stops over` : `${fmt(-stops, 2)} stops under`}</b>
              {Math.abs(stops) >= 0.34 && <div className="small">fix with <button className="linkbtn" onClick={() => fixBy('t')}>time</button> · <button className="linkbtn" onClick={() => fixBy('N')}>aperture</button> · <button className="linkbtn" onClick={() => fixBy('iso')}>ISO</button></div>}</td></tr>
            <tr><td>Aperture diameter D = f/N</td><td>{fmt(F / N, 3)} mm (area ∝ 1/N²)</td></tr>
            <tr><td>Light collected (mid-gray pixel)</td><td>{fmt(photonsMid, 3)} photoelectrons → SNR {fmt(snr, 3)}</td></tr>
            <tr><td>Background blur (trees)</td><td>{fmt(bgBlur, 2)}% of the frame width</td></tr>
            <tr><td>Depth of field</td><td>{fmt(dof.total / 1000, 3)} m around the subject</td></tr>
            <tr><td>Motion blur of the ball</td><td>{fmt(SPEED * t, 3)} px</td></tr>
          </tbody>
        </table>
      </div>
      <p className="small">Same exposure as now (EV {fmt(evSet, 3)}): {equiv.map((e) => `f/${e.n} at ${e.t >= 0.5 ? `${fmt(e.t, 2)} s` : `1/${Math.round(1 / e.t)} s`}`).join(' · ')}</p>
      <p className="note">The aperture and the time decide how many photons reach each pixel; ISO only multiplies the signal after it is collected. So a dark scene shot at high ISO is correctly bright but noisy (few photons, √N shot noise), while the same brightness from a longer time or a wider aperture is clean, at the cost of motion blur or depth of field. <Kind k="illustrative" /> (physics of each setting computed; scene schematic, noise per displayed pixel)</p>
    </div>
  );
}
