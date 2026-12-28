export const overlayStyles = [
  { id: 'classic', name: 'Yellow', detail: '2 px lines · 2 px labels', line: '#ffe600', label: '#ffe600', lineWidth: 2, labelWidth: 2 },
  { id: 'cyan_white', name: 'Cyan + white', detail: '3 px lines · 2 px labels', line: '#2ee6ff', label: '#ffffff', lineWidth: 3, labelWidth: 2 },
  { id: 'magenta_yellow', name: 'Magenta + yellow', detail: '4 px lines · 3 px labels', line: '#ff3fd2', label: '#ffe600', lineWidth: 4, labelWidth: 3 },
  { id: 'green_white', name: 'Green + white', detail: '2 px lines · 2 px labels', line: '#4dff6a', label: '#ffffff', lineWidth: 2, labelWidth: 2 },
]

function pictureCanvas({ width, height, gray }) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  const image = context.createImageData(width, height)
  const pixels = new Uint32Array(image.data.buffer)
  for (let i = 0; i < gray.length; i++) pixels[i] = 0xff000000 | (gray[i] * 0x010101)
  context.putImageData(image, 0, 0)
  return { canvas, context }
}

function toObjectUrl(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(URL.createObjectURL(blob))
      else reject(new Error('Could not draw the image'))
    }, 'image/png')
  })
}

/** An object URL of the plain picture. */
export const pictureUrl = (picture) => toObjectUrl(pictureCanvas(picture).canvas)

/** An object URL of the picture with every measured scan line and element label drawn on it. */
export function overlayUrl(picture, elements, styleId) {
  const style = overlayStyles.find(({ id }) => id === styleId) || overlayStyles[0]
  const { canvas, context } = pictureCanvas(picture)
  // the widths are meant for a picture about 1300 px wide: keep them visible on larger ones
  const scale = Math.max(1, picture.width / 1300)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  for (const element of elements) {
    const extra = element.selected ? 1 : 0
    for (const { pt_a: a, pt_b: b } of [element.vertical, element.horizontal]) {
      // dark outlines keep the marks legible on bright bars
      for (const [color, width] of [['#000', style.lineWidth + extra + 3], [style.line, style.lineWidth + extra]]) {
        context.strokeStyle = color
        context.lineWidth = width * scale
        context.beginPath()
        context.moveTo(a[0] + 0.5, a[1] + 0.5)
        context.lineTo(b[0] + 0.5, b[1] + 0.5)
        context.stroke()
      }
    }
  }
  for (const element of elements) {
    const text = `G${element.group}E${element.element}`
    const [x, y] = element.vertical.pt_a
    const [x2, y2] = element.vertical.pt_b
    // labels grow with their element, so the large ones can be read with the whole picture in view
    const size = Math.min(Math.max(9 * scale, 0.25 * Math.hypot(x2 - x, y2 - y)), 20 * scale) + (element.selected ? 3 * scale : 0)
    context.font = `${element.selected ? 700 : 500} ${size}px "IBM Plex Sans", sans-serif`
    context.strokeStyle = '#000'
    context.lineWidth = (style.labelWidth + 2) * scale
    context.strokeText(text, x, y)
    context.fillStyle = style.label
    context.fillText(text, x, y)
  }
  return toObjectUrl(canvas)
}
