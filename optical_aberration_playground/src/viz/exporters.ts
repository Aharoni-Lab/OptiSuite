/** Download helpers: JSON, CSV, NumPy .npy, PNG/SVG of plots. */

export function download(name: string, data: BlobPart, type = 'application/octet-stream') {
  const blob = new Blob([data], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function toCSV(header: string[], rows: (string | number)[][], comments: string[] = []): string {
  const esc = (v: string | number) => (typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v));
  return [...comments.map((c) => `# ${c}`), header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

/** Little-endian float64 .npy (version 1.0). NaN preserved. */
export function toNpy(data: ArrayLike<number>, shape: number[]): ArrayBuffer {
  let header = `{'descr': '<f8', 'fortran_order': False, 'shape': (${shape.join(', ')}${shape.length === 1 ? ',' : ''}), }`;
  const total = 10 + header.length + 1;
  header += ' '.repeat((64 - (total % 64)) % 64) + '\n';
  const buf = new ArrayBuffer(10 + header.length + data.length * 8);
  const u8 = new Uint8Array(buf);
  u8.set([0x93, 0x4e, 0x55, 0x4d, 0x50, 0x59, 1, 0]);
  new DataView(buf).setUint16(8, header.length, true);
  for (let i = 0; i < header.length; i++) u8[10 + i] = header.charCodeAt(i);
  const f = new Float64Array(buf, 10 + header.length);
  for (let i = 0; i < data.length; i++) f[i] = data[i];
  return buf;
}

export function gridToCSV(data: ArrayLike<number>, nx: number, ny: number, comments: string[] = []) {
  const lines = comments.map((c) => `# ${c}`);
  for (let i = ny - 1; i >= 0; i--) {
    const row: string[] = [];
    for (let j = 0; j < nx; j++) { const v = data[i * nx + j]; row.push(isNaN(v) ? 'NaN' : v.toPrecision(8)); }
    lines.push(row.join(','));
  }
  return lines.join('\n');
}

/** Export the first plot found inside `root`: SVG plots as SVG (vector), canvases as PNG. */
export async function exportPlot(root: HTMLElement, base: string, format: 'png' | 'svg' = 'png') {
  const svg = root.querySelector('svg.plot-svg') as SVGSVGElement | null;
  const canvas = root.querySelector('canvas') as HTMLCanvasElement | null;
  const styles = getComputedStyle(document.documentElement);
  const inline = (s: string) => s.replace(/var\(--([a-z-]+)(?:,[^)]*)?\)/g, (_, v) => styles.getPropertyValue(`--${v}`).trim() || '#888');
  if (svg && (format === 'svg' || !canvas)) {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const src = inline(new XMLSerializer().serializeToString(clone));
    if (format === 'svg') { download(`${base}.svg`, src, 'image/svg+xml'); return; }
    const img = new Image();
    const w = svg.width.baseVal.value, h = svg.height.baseVal.value;
    await new Promise<void>((res) => { img.onload = () => res(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); });
    const c = document.createElement('canvas');
    c.width = w * 3; c.height = h * 3;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = styles.getPropertyValue('--panel').trim() || '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(3, 3); ctx.drawImage(img, 0, 0);
    c.toBlob((b) => b && download(`${base}.png`, b, 'image/png'));
    return;
  }
  if (canvas) {
    const c = document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = styles.getPropertyValue('--panel').trim() || '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(canvas, 0, 0);
    c.toBlob((b) => b && download(`${base}.png`, b, 'image/png'));
  }
}
