// What the viewer, the ladder and the side panel share: the measured elements in a handy form, the limits at any cutoff,
// and reading pixels along a line. Everything measured comes from the reader; nothing here decides a limit.

export const DIRECTIONS = ['horizontal', 'vertical']

export const midpoint = ([ax, ay, bx, by]) => [(ax + bx) / 2, (ay + by) / 2]
export const lengthOf = ([ax, ay, bx, by]) => Math.hypot(bx - ax, by - ay)
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
export const percent = (value) => `${Math.round(value * 100)} %`
/** The contrast of one direction of an element, in words where there is no number to trust. */
export const contrastText = (element, direction) => (element.measurable[direction] ? percent(element.contrast[direction]) : 'too blurred')
export const microns = (um) => (um >= 1000 ? `${(um / 1000).toFixed(2)} mm` : `${um.toFixed(um >= 100 ? 0 : 1)} µm`)
export const linePairs = (value) => value.toFixed(value >= 100 ? 0 : 1)

/** The elements of a result, coarse to fine: name, lp, um (line width), and per direction its
 *  contrast, whether that is measurable (false: too blurred, the number is noise) and scan [ax, ay, bx, by]. */
export function listElements(result) {
  return result.elements.map((element) => {
    const ends = ({ pt_a: a, pt_b: b }) => [...a, ...b]
    const scan = { horizontal: ends(element.horizontal), vertical: ends(element.vertical) }
    const [h, v] = [midpoint(scan.horizontal), midpoint(scan.vertical)]
    return {
      name: `G${element.group}E${element.element}`,
      group: element.group,
      element: element.element,
      order: 6 * element.group + element.element,
      lp: element.lp_per_mm,
      um: element.resolution_mm * 1000,
      contrast: { horizontal: element.contrast_horizontal_lines, vertical: element.contrast_vertical_lines },
      measurable: { horizontal: element.measurable_horizontal_lines !== false, vertical: element.measurable_vertical_lines !== false },
      scan,
      middle: [(h[0] + v[0]) / 2, (h[1] + v[1]) / 2],
      size: Math.max(lengthOf(scan.horizontal), lengthOf(scan.vertical)),
    }
  })
}

/** The result as the reader would give it at another contrast cutoff (whole percent), ready to show, save or export. */
export function resultAtCutoff(result, cutoff) {
  const { limits_by_cutoff: limits, notes_at_any_cutoff: lastingNotes, ...rest } = result
  const at = limits[cutoff]
  if (!at || cutoff === Math.round(result.contrast_threshold * 100)) return rest
  const threshold = cutoff / 100
  const elements = result.elements.map((element) => ({
    ...element,
    passes: element.contrast_horizontal_lines >= threshold && element.contrast_vertical_lines >= threshold,
    selected: `G${element.group}E${element.element}` === at.limit,
  }))
  const best = elements.find((element) => element.selected)
  return {
    ...rest,
    elements,
    best: best ? { group: best.group, element: best.element, lp_per_mm: best.lp_per_mm, resolution_mm: best.resolution_mm } : null,
    contrast_threshold: threshold,
    limit_horizontal_lines: at.horizontal,
    limit_vertical_lines: at.vertical,
    limit_without_exposure_correction: at.uncorrected,
    notes: at.stepped_over.length ? [...lastingNotes, `left out of the limit at this cutoff (dust, damage or too little light): ${at.stepped_over.join(', ')}`] : lastingNotes,
  }
}

/** What the limits mean, in one or two sentences. */
export function describeResult(result) {
  const order = (name) => (name ? 6 * Number(name.slice(1, -2)) + Number(name.slice(-1)) : null)
  const [horizontal, vertical] = [order(result.limit_horizontal_lines), order(result.limit_vertical_lines)]
  const { best } = result
  if (horizontal === null && vertical === null) return 'No element reaches this contrast cutoff.'
  if (horizontal === null || vertical === null || !best) {
    const finer = vertical === null || (horizontal !== null && horizontal > vertical) ? 'horizontal' : 'vertical'
    return `Only the ${finer} lines reach this cutoff, so the image looks blurrier ${finer === 'horizontal' ? 'from side to side' : 'up and down'}.`
  }
  const clear = `Lines ${microns(best.resolution_mm * 1000)} wide are clear in both directions.`
  const gap = horizontal - vertical
  if (Math.abs(gap) <= 1) return clear
  return `${clear} The ${gap > 0 ? 'vertical' : 'horizontal'} ones fade first, so the image looks blurrier ${gap > 0 ? 'from side to side' : 'up and down'}.`
}

const IDENTITY = [1, 0, 0, 1]

/** 2x2 matrix [a, b, c, d] that turns and un-mirrors the picture so the bars stand straight. Quarter turns are left in:
 *  "horizontal" lines are those that are horizontal in the image, and they stay so. */
export function straightMatrix({ rotation_deg: degrees, mirrored } = {}) {
  if (degrees === undefined) return IDENTITY
  const turned = Math.abs(Math.sin((degrees * Math.PI) / 180)) > Math.SQRT1_2
  const angle = (((turned ? (Math.sin((degrees * Math.PI) / 180) > 0 ? 90 : 270) : 0) - degrees) * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  return mirrored ? [-cos, sin, sin, cos] : [cos, -sin, sin, cos]
}

export const viewMatrix = (straight, result) => (straight && result ? straightMatrix(result) : IDENTITY)

/** The stored value at a point between pixels. */
function sample({ width, height, values }, x, y) {
  const cx = clamp(x, 0, width - 1)
  const cy = clamp(y, 0, height - 1)
  const [i, j] = [Math.min(Math.floor(cx), width - 2), Math.min(Math.floor(cy), height - 2)]
  const [u, v, k] = [cx - i, cy - j, j * width + i]
  return (values[k] * (1 - u) + values[k + 1] * u) * (1 - v) + (values[k + width] * (1 - u) + values[k + width + 1] * u) * v
}

/** Pixel values along a line, averaged over `across` pixels beside it, in the units of the image file. */
export function profile(picture, line, across = 3) {
  const length = lengthOf(line) || 1
  const count = clamp(Math.ceil(length * 2), 24, 600)
  const [dx, dy] = [(line[2] - line[0]) / length, (line[3] - line[1]) / length]
  const reach = (across - 1) / 2
  return Array.from({ length: count + 1 }, (_, i) => {
    const [x, y] = [line[0] + (dx * length * i) / count, line[1] + (dy * length * i) / count]
    let sum = 0
    for (let d = -reach; d <= reach; d++) sum += sample(picture, x - dy * d, y + dx * d)
    return picture.offset + (picture.step * sum) / across
  })
}

/** The dark and bright end of the picture, leaving out the outer 0.1 % of the pixels. Stored values. */
export function levels({ values }) {
  const counts = new Uint32Array(65536)
  for (let i = 0; i < values.length; i++) counts[values[i]]++
  const find = (share) => {
    let left = share * values.length
    for (let value = 0; value < 65536; value++) if ((left -= counts[value]) < 0) return value
    return 65535
  }
  const low = find(0.001)
  return [low, Math.max(find(0.999), low + 1)]
}

/** Draws the picture on a canvas of its size. brightness 0.4 to 3, where 1 is as recorded. */
export function drawPicture(canvas, { width, height, values }, [low, high], { brightness = 1, invert = false } = {}) {
  const shades = new Uint32Array(65536)
  for (let value = 0; value < 65536; value++) {
    const level = clamp((value - low) / (high - low), 0, 1) ** (1 / brightness)
    shades[value] = 0xff000000 | (Math.round((invert ? 1 - level : level) * 255) * 0x010101)
  }
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
  const context = canvas.getContext('2d')
  const image = context.createImageData(width, height)
  const pixels = new Uint32Array(image.data.buffer)
  for (let i = 0; i < pixels.length; i++) pixels[i] = shades[values[i]]
  context.putImageData(image, 0, 0)
}

/** Draws one bar set of an element, straightened. Both sets of an element share their brightness, so they compare. */
export function drawBarSet(canvas, picture, low, element, direction, matrix, size) {
  const line = element.scan[direction]
  const [cx, cy] = midpoint(line)
  const scale = (0.72 * lengthOf(line)) / size
  const across = clamp(Math.round(scale), 1, 6)
  const dark = picture.offset + picture.step * low
  const bright = Math.max(...DIRECTIONS.flatMap((d) => profile(picture, element.scan[d])))
  const factor = (255 * picture.step) / Math.max(bright - dark, 1e-9)
  const [a, b, c, d] = matrix // its transpose is its inverse
  Object.assign(canvas, { width: size, height: size })
  const context = canvas.getContext('2d')
  const image = context.createImageData(size, size)
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      let sum = 0
      for (let k = 0; k < across * across; k++) {
        const u = (column + ((k % across) + 0.5) / across - size / 2) * scale
        const v = (row + (Math.floor(k / across) + 0.5) / across - size / 2) * scale
        const x = clamp(Math.round(cx + a * u + c * v), 0, picture.width - 1)
        const y = clamp(Math.round(cy + b * u + d * v), 0, picture.height - 1)
        sum += picture.values[y * picture.width + x]
      }
      const at = 4 * (row * size + column)
      image.data[at] = image.data[at + 1] = image.data[at + 2] = clamp((sum / (across * across) - low) * factor, 0, 255)
      image.data[at + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
}

/** The picture of a file the browser can show: { width, height, values, offset, step }. */
export async function decodePicture(blob) {
  const bitmap = await createImageBitmap(blob)
  const { width, height } = bitmap
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width, height })
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const { data } = context.getImageData(0, 0, width, height)
  const values = new Uint16Array(width * height)
  for (let i = 0; i < values.length; i++) values[i] = Math.round(0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2])
  return { width, height, values, offset: 0, step: 1 }
}
