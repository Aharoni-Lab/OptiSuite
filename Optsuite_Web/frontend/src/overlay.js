import { DIRECTIONS, drawPicture, lengthOf, levels } from './analysis.js'

export const overlayStyles = [
  { id: 'direction', name: 'By direction', horizontal: '#2f9fe0', vertical: '#e0762f', label: '#ffffff', lineWidth: 2 },
  { id: 'classic', name: 'Yellow', horizontal: '#ffe600', vertical: '#ffe600', label: '#ffe600', lineWidth: 2 },
  { id: 'cyan_white', name: 'Cyan', horizontal: '#2ee6ff', vertical: '#2ee6ff', label: '#ffffff', lineWidth: 3 },
  { id: 'magenta_yellow', name: 'Magenta', horizontal: '#ff3fd2', vertical: '#ff3fd2', label: '#ffe600', lineWidth: 4 },
  { id: 'green_white', name: 'Green', horizontal: '#4dff6a', vertical: '#4dff6a', label: '#ffffff', lineWidth: 2 },
]

export const findStyle = (id) => overlayStyles.find((style) => style.id === id) || overlayStyles[0]

/** A line with a dark edge, so it shows on bright bars. Dashed: below the contrast cutoff. */
export function strokeScan(context, [ax, ay, bx, by], color, width, dashed, unit = 1) {
  context.lineCap = 'round'
  for (const [style, w, dash] of [['rgba(0,0,0,.8)', width + 2.5 * unit, []], [color, width, dashed ? [4 * unit, 5 * unit] : []]]) {
    context.setLineDash(dash)
    context.strokeStyle = style
    context.lineWidth = w
    context.beginPath()
    context.moveTo(ax, ay)
    context.lineTo(bx, by)
    context.stroke()
  }
  context.setLineDash([])
}

/** An object URL of a PNG: the picture with the scan line and label of everything that could be measured. */
export async function overlayUrl(picture, elements, { cutoff, limit, styleId }) {
  const style = findStyle(styleId)
  const canvas = document.createElement('canvas')
  drawPicture(canvas, picture, levels(picture))
  const context = canvas.getContext('2d')
  // the widths are meant for a picture about 1300 px wide: keep them visible on larger ones
  const unit = Math.max(1, picture.width / 1300)
  for (const element of elements) {
    for (const direction of DIRECTIONS) {
      if (!element.measurable[direction]) continue
      const line = element.scan[direction].map((value) => value + 0.5)
      const width = (style.lineWidth + (element.name === limit ? 1 : 0)) * unit
      strokeScan(context, line, style[direction], width, element.contrast[direction] < cutoff, unit)
    }
  }
  await document.fonts?.load('600 16px "IBM Plex Sans"').catch(() => {})
  context.lineJoin = 'round'
  for (const element of elements) {
    if (!DIRECTIONS.some((direction) => element.measurable[direction])) continue
    // labels grow with their element, so the large ones can be read with the whole picture in view
    const size = Math.min(Math.max(9 * unit, 0.25 * lengthOf(element.scan.vertical)), 20 * unit) + (element.name === limit ? 3 * unit : 0)
    context.font = `${element.name === limit ? 700 : 500} ${size}px "IBM Plex Sans", sans-serif`
    context.strokeStyle = '#000'
    context.lineWidth = 4 * unit
    context.strokeText(element.name, element.scan.vertical[0], element.scan.vertical[1])
    context.fillStyle = style.label
    context.fillText(element.name, element.scan.vertical[0], element.scan.vertical[1])
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Could not draw the overlay')
  return URL.createObjectURL(blob)
}
