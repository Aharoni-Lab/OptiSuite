import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COLORMAPS, type ColormapName } from './colormaps';

export interface Surface3DProps {
  data: ArrayLike<number>;   // n×n, NaN outside the pupil, row i ↔ y increasing
  n: number;
  height?: number;
  cmap?: ColormapName;
  zScale?: number;           // visual height of the largest |value| relative to the pupil radius
  symmetric?: boolean;
}

/** Rotatable 3D surface of a pupil function (vertical axis exaggerated for visibility, colour = value). */
export function Surface3D({ data, n, height = 280, cmap = 'coolwarm', zScale = 0.45, symmetric = true }: Surface3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const ctx = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; mesh?: THREE.Mesh; frame?: number; lines?: THREE.LineSegments } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    camera.position.set(1.75, -2.05, 1.6);
    camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const dl = new THREE.DirectionalLight(0xffffff, 0.9);
    dl.position.set(1, -1, 3);
    scene.add(dl);
    // reference ring at the pupil edge and axes
    const ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, i) => new THREE.Vector3(Math.cos((i / 128) * 2 * Math.PI), Math.sin((i / 128) * 2 * Math.PI), 0))),
      new THREE.LineBasicMaterial({ color: 0x888888 }),
    );
    scene.add(ring);
    const axes = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.15, 0, 0), new THREE.Vector3(1.15, 0, 0), new THREE.Vector3(0, -1.15, 0), new THREE.Vector3(0, 1.15, 0)]),
      new THREE.LineBasicMaterial({ color: 0x999999 }),
    );
    scene.add(axes);
    ctx.current = { renderer, scene, camera, controls };
    const resize = () => {
      const w = el.clientWidth;
      renderer.setSize(w, height);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      ctx.current!.frame = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      ro.disconnect();
      cancelAnimationFrame(ctx.current?.frame ?? 0);
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      ctx.current = null;
    };
  }, [height]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    if (c.mesh) { c.scene.remove(c.mesh); c.mesh.geometry.dispose(); (c.mesh.material as THREE.Material).dispose(); }
    let mx = 0;
    for (let i = 0; i < data.length; i++) if (!isNaN(data[i])) mx = Math.max(mx, Math.abs(data[i]));
    let mn = 0, mxv = 0;
    if (!symmetric) { mn = Infinity; mxv = -Infinity; for (let i = 0; i < data.length; i++) if (!isNaN(data[i])) { mn = Math.min(mn, data[i]); mxv = Math.max(mxv, data[i]); } }
    const scale = mx > 0 ? zScale / mx : 0;
    const L = COLORMAPS[cmap];
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const vid = new Int32Array(n * n).fill(-1);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = data[i * n + j];
      if (isNaN(v)) continue;
      const x = -1 + ((j + 0.5) * 2) / n, y = -1 + ((i + 0.5) * 2) / n;
      vid[i * n + j] = pos.length / 3;
      pos.push(x, y, (symmetric ? v : v - (mn + mxv) / 2) * scale);
      const t = symmetric ? (mx > 0 ? 0.5 + 0.5 * (v / mx) : 0.5) : (mxv > mn ? (v - mn) / (mxv - mn) : 0.5);
      const ci = Math.round(255 * Math.min(1, Math.max(0, t))) * 3;
      col.push(L[ci] / 255, L[ci + 1] / 255, L[ci + 2] / 255);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
      const a = vid[i * n + j], b = vid[i * n + j + 1], c2 = vid[(i + 1) * n + j], d = vid[(i + 1) * n + j + 1];
      if (a >= 0 && b >= 0 && d >= 0) idx.push(a, b, d);
      if (a >= 0 && d >= 0 && c2 >= 0) idx.push(a, d, c2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    c.scene.add(mesh);
    c.mesh = mesh;
  }, [data, n, cmap, zScale, symmetric]);

  return <div ref={host} className="surface3d" style={{ width: '100%', height }} title="Drag to rotate, scroll to zoom. Height is exaggerated; colour encodes the value." />;
}
