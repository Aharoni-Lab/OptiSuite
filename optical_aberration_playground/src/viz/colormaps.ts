/** Colour maps as 256-entry RGB lookup tables. Diverging maps are used for signed wavefront error. */

type Stops = [number, [number, number, number]][];

const COOLWARM: Stops = [
  [0, [59, 76, 192]], [0.125, [89, 119, 227]], [0.25, [124, 159, 249]], [0.375, [170, 199, 253]],
  [0.5, [221, 221, 221]], [0.625, [245, 186, 156]], [0.75, [244, 152, 122]], [0.875, [218, 97, 76]], [1, [180, 4, 38]],
];
const INFERNO: Stops = [
  [0, [0, 0, 4]], [0.1, [22, 11, 57]], [0.2, [66, 10, 104]], [0.3, [106, 23, 110]], [0.4, [147, 38, 103]],
  [0.5, [188, 55, 84]], [0.6, [221, 81, 58]], [0.7, [243, 120, 25]], [0.8, [252, 165, 10]], [0.9, [246, 215, 70]], [1, [252, 255, 164]],
];
const VIRIDIS: Stops = [
  [0, [68, 1, 84]], [0.125, [71, 44, 122]], [0.25, [59, 82, 139]], [0.375, [44, 114, 142]], [0.5, [33, 145, 140]],
  [0.625, [39, 173, 129]], [0.75, [94, 201, 98]], [0.875, [170, 220, 50]], [1, [253, 231, 37]],
];
const GRAY: Stops = [[0, [0, 0, 0]], [1, [255, 255, 255]]];

function lut(stops: Stops): Uint8Array {
  const out = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k], [t1, c1] = stops[k + 1];
    const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(c0[c] + f * (c1[c] - c0[c]));
  }
  return out;
}

export const COLORMAPS = {
  coolwarm: lut(COOLWARM),
  inferno: lut(INFERNO),
  viridis: lut(VIRIDIS),
  gray: lut(GRAY),
};
export type ColormapName = keyof typeof COLORMAPS;

export function cssColor(name: ColormapName, t: number): string {
  const l = COLORMAPS[name];
  const i = Math.max(0, Math.min(255, Math.round(t * 255)));
  return `rgb(${l[i * 3]},${l[i * 3 + 1]},${l[i * 3 + 2]})`;
}

/** Series palette for line plots (distinguishable in light and dark themes). */
export const SERIES = ['#2f6fdb', '#d9532c', '#1a9e77', '#9a5bd6', '#c79a00', '#d6417f', '#5a6b7b'];
