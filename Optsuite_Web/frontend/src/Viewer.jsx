import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { clamp, contrastText, DIRECTIONS, drawPicture, lengthOf, levels, linePairs, microns, midpoint, viewMatrix } from './analysis.js'
import { findStyle, overlayStyles, strokeScan } from './overlay.js'

const SMALLEST = 0.02
const LARGEST = 40
const LABEL_FONT = '"IBM Plex Sans Condensed", "IBM Plex Sans", sans-serif'
const plain = { brightness: 1, invert: false }

function fitScale(picture, matrix, width, height) {
  const [a, b, c, d] = matrix.map(Math.abs)
  return Math.min(width / (a * picture.width + b * picture.height), height / (c * picture.width + d * picture.height)) * 0.98
}

// camera: the picture point { x, y } in the middle of the view, and the screen pixels per picture pixel
function toScreen([x, y], camera, [a, b, c, d], [width, height]) {
  const [dx, dy] = [x - camera.x, y - camera.y]
  return [(a * dx + b * dy) * camera.scale + width / 2, (c * dx + d * dy) * camera.scale + height / 2]
}

function toPicture([x, y], camera, [a, b, c, d], [width, height]) {
  const [u, v] = [(x - width / 2) / camera.scale, (y - height / 2) / camera.scale]
  return [a * u + c * v + camera.x, b * u + d * v + camera.y]
}

function paint(context, image, camera, [a, b, c, d], [width, height], density) {
  const s = camera.scale * density
  context.setTransform(density, 0, 0, density, 0, 0)
  context.clearRect(0, 0, width, height)
  context.setTransform(a * s, c * s, b * s, d * s,
    density * (width / 2) - (a * camera.x + b * camera.y) * s, density * (height / 2) - (c * camera.x + d * camera.y) * s)
  context.imageSmoothingEnabled = s < 1.5 // zoomed in, show the pixels as they are
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0)
  context.setTransform(density, 0, 0, density, 0, 0)
}

function tag(context, text, x, y, { light = false, bold = false } = {}) {
  context.font = `${bold ? 600 : 500} 13px ${LABEL_FONT}`
  context.textBaseline = 'middle'
  const width = context.measureText(text).width + 10
  context.fillStyle = light ? '#f4f4f0' : 'rgba(10,10,12,.82)'
  context.beginPath()
  context.roundRect(x, y, width, 19, 3)
  context.fill()
  context.fillStyle = light ? '#17181b' : '#fff'
  context.fillText(text, x + 5, y + 10)
}

function outline(context, points) {
  context.beginPath()
  points.forEach((point, index) => (index ? context.lineTo(...point) : context.moveTo(...point)))
  context.closePath()
  context.stroke()
}

/** Corners, in picture coordinates, of a straightened box around both bar sets of an element. */
function boxAround(element, [a, b, c, d]) {
  const corners = DIRECTIONS.flatMap((direction) => {
    const line = element.scan[direction]
    const [x, y] = midpoint(line)
    const [ux, uy] = [(line[2] - line[0]) * 0.44, (line[3] - line[1]) * 0.44]
    return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([p, q]) => [x + p * ux - q * uy, y + p * uy + q * ux])
  }).map(([x, y]) => [a * x + b * y, c * x + d * y])
  const [us, vs] = [corners.map(([u]) => u), corners.map(([, v]) => v)]
  const [left, right, top, bottom] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]
  return [[left, top], [right, top], [right, bottom], [left, bottom]].map(([u, v]) => [a * u + c * v, b * u + d * v])
}

/** The image with the overlay: pan, zoom, pick a bar set, draw a measuring line. `elements` is empty before the result. */
export default function Viewer({ ref, picture, result, elements, cutoff, limit, selected, onSelect, onStep, line, onLine, pixelSize, styleId, onStyle, children }) {
  const canvasRef = useRef(null)
  const overviewRef = useRef(null)
  const frameRef = useRef(null)
  const imageRef = useRef(null) // the picture with the display settings applied
  const levelsRef = useRef(null)
  const cameraRef = useRef({ x: 0, y: 0, scale: 1 })
  const drawRef = useRef(() => {})
  const requestRef = useRef(0)
  const animationRef = useRef(0)
  const touchedRef = useRef(false)
  const pointersRef = useRef(new Map())
  const actionRef = useRef(null)
  const [size, setSize] = useState([0, 0])
  const [measuring, setMeasuring] = useState(false)
  const [straight, setStraight] = useState(true)
  const [overlay, setOverlay] = useState(true)
  const [shownLines, setShownLines] = useState('both')
  const [labels, setLabels] = useState(true)
  const [display, setDisplay] = useState(plain)
  const [menuOpen, setMenuOpen] = useState(false)
  const [tip, setTip] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [whole, setWhole] = useState(true)

  const matrix = viewMatrix(straight, result)
  const selectedElement = elements.find((element) => element.name === selected)
  const screen = (point) => toScreen(point, cameraRef.current, matrix, size)
  const spot = (point) => toPicture(point, cameraRef.current, matrix, size)

  function redraw() {
    if (!requestRef.current) requestRef.current = requestAnimationFrame(() => { requestRef.current = 0; drawRef.current() })
  }

  function draw() {
    const image = imageRef.current
    const [width, height] = size
    if (!image || !width) return
    const density = Math.min(2, window.devicePixelRatio || 1)
    const camera = cameraRef.current
    const canvas = canvasRef.current
    if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
      Object.assign(canvas, { width: Math.round(width * density), height: Math.round(height * density) })
    }
    const context = canvas.getContext('2d')
    paint(context, image, camera, matrix, size, density)
    if (overlay) drawElements(context, camera)
    if (line) {
      const [a, b] = [screen(line.slice(0, 2)), screen(line.slice(2))]
      strokeScan(context, [...a, ...b], '#fff', 2)
      for (const end of [a, b]) {
        context.beginPath()
        context.arc(...end, 6, 0, 7)
        Object.assign(context, { fillStyle: '#fff', strokeStyle: '#111', lineWidth: 2 })
        context.fill()
        context.stroke()
      }
      const length = lengthOf(line)
      tag(context, pixelSize ? microns(length * pixelSize) : `${length.toFixed(1)} px`, (a[0] + b[0]) / 2 + 10, (a[1] + b[1]) / 2 + 8, { light: true, bold: true })
    }

    const fitted = fitScale(picture, matrix, width, height)
    setZoom(camera.scale)
    setWhole(camera.scale < fitted * 1.3)
    const overview = overviewRef.current
    if (overview?.clientWidth) {
      const small = [overview.clientWidth, overview.clientHeight]
      Object.assign(overview, { width: small[0] * density, height: small[1] * density })
      const all = { x: picture.width / 2, y: picture.height / 2, scale: fitScale(picture, matrix, ...small) }
      const smallContext = overview.getContext('2d')
      paint(smallContext, image, all, matrix, small, density)
      Object.assign(smallContext, { strokeStyle: '#fff', lineWidth: 1.5 })
      outline(smallContext, [[0, 0], [width, 0], [width, height], [0, height]].map((corner) => toScreen(spot(corner), all, matrix, small)))
    }
  }

  function drawElements(context, camera) {
    const style = findStyle(styleId)
    for (const element of elements) {
      const across = element.size * camera.scale
      for (const direction of DIRECTIONS) {
        if (!element.measurable[direction] || (shownLines !== 'both' && shownLines !== direction)) continue
        const scan = element.scan[direction]
        const width = across < 30 ? 1 : element.name === selected ? 2.5 : 1.75
        strokeScan(context, [...screen(scan.slice(0, 2)), ...screen(scan.slice(2))], style[direction], width, element.contrast[direction] < cutoff)
      }
    }
    let box
    if (selectedElement) {
      box = boxAround(selectedElement, matrix).map(screen)
      Object.assign(context, { strokeStyle: '#fff', lineWidth: 1.5 })
      outline(context, box)
    }
    if (!labels) return
    // only where there is room, the selected element and the limit first
    const taken = []
    const rank = ({ name }) => (name === selected ? 0 : name === limit ? 1 : 2)
    for (const element of [...elements].sort((a, b) => rank(a) - rank(b) || a.order - b.order)) {
      const important = rank(element) < 2
      if (!important && (element.size * camera.scale < 44 || !DIRECTIONS.some((direction) => element.measurable[direction]))) continue
      const text = element.name === limit ? `${element.name}  limit` : element.name
      context.font = `600 13px ${LABEL_FONT}`
      const width = context.measureText(text).width + 10
      let [x, y] = [0, 0]
      if (element.name === selected) {
        x = Math.min(...box.map((point) => point[0]))
        y = Math.min(...box.map((point) => point[1])) - 22
      } else {
        // at the end of the vertical lines' scan that points away from the horizontal ones
        const scan = element.scan.vertical
        const other = screen(midpoint(element.scan.horizontal))
        const ends = [screen(scan.slice(0, 2)), screen(scan.slice(2))].sort((p, q) => Math.hypot(q[0] - other[0], q[1] - other[1]) - Math.hypot(p[0] - other[0], p[1] - other[1]))
        x = ends[0][0] < ends[1][0] ? ends[0][0] - width - 5 : ends[0][0] + 5
        y = ends[0][1] - 9
      }
      if (taken.some((other) => x < other[0] + other[2] && x + width > other[0] && y < other[1] + 19 && y + 19 > other[1])) continue
      taken.push([x, y, width])
      tag(context, text, x, y, { light: element.name === selected, bold: important })
    }
  }

  // the canvas shows whatever the last render says
  useEffect(() => {
    drawRef.current = draw
    redraw()
  })

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setSize([Math.round(contentRect.width), Math.round(contentRect.height)]))
    observer.observe(frameRef.current)
    document.fonts?.ready.then(redraw)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(requestRef.current)
      cancelAnimationFrame(animationRef.current)
      requestRef.current = 0
    }
  }, [])

  useEffect(() => {
    levelsRef.current = levels(picture)
    imageRef.current = document.createElement('canvas')
  }, [picture])

  useEffect(() => {
    drawPicture(imageRef.current, picture, levelsRef.current, display)
    redraw()
  }, [picture, display])

  function moveTo(x, y, wanted, animate = true) {
    cancelAnimationFrame(animationRef.current)
    const from = { ...cameraRef.current }
    const scale = clamp(wanted, SMALLEST, LARGEST)
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cameraRef.current = { x, y, scale }
      redraw()
      return
    }
    const start = performance.now()
    function step(now) {
      const eased = 1 - (1 - clamp((now - start) / 320, 0, 1)) ** 3
      const current = from.scale * (scale / from.scale) ** eased
      // pan in step with the zoom, so the target moves straight to the middle
      const share = Math.abs(scale / from.scale - 1) < 1e-3 ? eased : (1 / from.scale - 1 / current) / (1 / from.scale - 1 / scale)
      cameraRef.current = { x: from.x + (x - from.x) * share, y: from.y + (y - from.y) * share, scale: current }
      redraw()
      if (eased < 1) animationRef.current = requestAnimationFrame(step)
    }
    animationRef.current = requestAnimationFrame(step)
  }

  const showAll = (animate) => moveTo(picture.width / 2, picture.height / 2, fitScale(picture, matrix, ...size), animate)
  const goTo = (element, share = 0.3) => moveTo(...element.middle, (Math.min(...size) * share) / element.size)
  const limitElement = elements.find((element) => element.name === limit)

  function goToLimit() {
    if (!limitElement) return
    onSelect(limit)
    goTo(limitElement)
  }

  function zoomAt(point, factor) {
    cancelAnimationFrame(animationRef.current)
    touchedRef.current = true
    const before = spot(point)
    cameraRef.current.scale = clamp(cameraRef.current.scale * factor, SMALLEST, LARGEST)
    const after = spot(point)
    cameraRef.current.x += before[0] - after[0]
    cameraRef.current.y += before[1] - after[1]
    redraw()
  }

  const zoomBy = (factor) => {
    touchedRef.current = true
    moveTo(cameraRef.current.x, cameraRef.current.y, cameraRef.current.scale * factor)
  }

  // a new picture is shown whole; its result moves in on the limit, unless the user is already looking around
  const ready = size[0] > 0
  const dimensions = `${picture.width}x${picture.height}`
  const viewRef = useRef({})
  useEffect(() => {
    if (!ready) return
    const last = viewRef.current
    viewRef.current = { dimensions, result }
    if (last.dimensions !== dimensions || (last.result && !result)) {
      touchedRef.current = false
      showAll(false)
    }
    if (result && result !== last.result && !touchedRef.current) {
      const closest = limitElement || elements[elements.length - 1]
      if (closest) goTo(closest, 0.11)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, dimensions, result])

  // turning the view changes what fits: keep the whole image in view if it was
  const fittedRef = useRef(straight)
  useEffect(() => {
    if (fittedRef.current === straight) return
    fittedRef.current = straight
    if (whole) showAll(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [straight])

  useImperativeHandle(ref, () => ({ goTo: (element) => { touchedRef.current = true; goTo(element) } }))

  function position(event) {
    const box = canvasRef.current.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }

  function elementAt(point) {
    if (!overlay) return null
    const at = spot(point)
    let [nearest, closest] = [null, 1]
    for (const element of elements) {
      for (const direction of DIRECTIONS) {
        const [x, y] = midpoint(element.scan[direction])
        const distance = Math.hypot(at[0] - x, at[1] - y) / Math.max(lengthOf(element.scan[direction]) * 0.45, 7 / cameraRef.current.scale)
        if (distance < closest) [nearest, closest] = [element, distance]
      }
    }
    return nearest
  }

  function onPointerDown(event) {
    cancelAnimationFrame(animationRef.current)
    canvasRef.current.setPointerCapture(event.pointerId)
    const point = position(event)
    pointersRef.current.set(event.pointerId, point)
    setMenuOpen(false)
    setTip(null)
    if (pointersRef.current.size === 2) {
      if (actionRef.current?.fresh) onLine(null)
      const [p, q] = [...pointersRef.current.values()]
      actionRef.current = { type: 'pinch', distance: Math.hypot(p[0] - q[0], p[1] - q[1]), middle: midpoint([...p, ...q]) }
      return
    }
    const end = line ? [0, 2].find((index) => { const p = screen(line.slice(index, index + 2)); return Math.hypot(p[0] - point[0], p[1] - point[1]) < 12 }) : undefined
    if (end !== undefined) actionRef.current = { type: 'end', end, line }
    else if (measuring && event.button === 0) actionRef.current = { type: 'end', end: 2, line: [...spot(point), ...spot(point)], fresh: true, start: point }
    else actionRef.current = { type: 'pan', point }
  }

  function onPointerMove(event) {
    const point = position(event)
    const action = actionRef.current
    if (pointersRef.current.has(event.pointerId)) pointersRef.current.set(event.pointerId, point)
    if (action?.type === 'pinch' && pointersRef.current.size >= 2) {
      const [p, q] = [...pointersRef.current.values()]
      const [distance, middle] = [Math.hypot(p[0] - q[0], p[1] - q[1]), midpoint([...p, ...q])]
      zoomAt(action.middle, distance / action.distance)
      pan(action.middle, middle)
      Object.assign(action, { distance, middle })
    } else if (action?.type === 'pan') {
      if (!action.moved && Math.hypot(point[0] - action.point[0], point[1] - action.point[1]) < 4) return
      action.moved = true
      touchedRef.current = true
      pan(action.point, point)
      action.point = point
    } else if (action?.type === 'end') {
      if (action.fresh && Math.hypot(point[0] - action.start[0], point[1] - action.start[1]) < 5) return
      action.fresh = false
      action.line = [...action.line]
      action.line.splice(action.end, 2, ...spot(point))
      onLine(action.line)
    } else {
      const element = measuring ? null : elementAt(point)
      setTip(element && { element, point })
    }
  }

  function pan(from, to) {
    const [a, b] = [spot(from), spot(to)]
    cameraRef.current.x += a[0] - b[0]
    cameraRef.current.y += a[1] - b[1]
    redraw()
  }

  function onPointerUp(event) {
    const action = actionRef.current
    pointersRef.current.delete(event.pointerId)
    actionRef.current = null
    if (event.type === 'pointerup' && action?.type === 'pan' && !action.moved) {
      const element = elementAt(position(event))
      if (element) onSelect(element.name)
    }
  }

  // React listens to wheel passively, which can't stop the page from scrolling
  const wheelRef = useRef(null)
  useEffect(() => {
    wheelRef.current = (event) => {
      event.preventDefault()
      setTip(null)
      const distance = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      zoomAt(position(event), Math.exp(-clamp(distance, -120, 120) * 0.0022 * (event.ctrlKey ? 3 : 1)))
    }
  })
  useEffect(() => {
    const canvas = canvasRef.current
    const onWheel = (event) => wheelRef.current(event)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  function onOverview(event) {
    if (event.type === 'pointermove' && !event.buttons) return
    cancelAnimationFrame(animationRef.current)
    touchedRef.current = true
    const overview = overviewRef.current
    const box = overview.getBoundingClientRect()
    const small = [overview.clientWidth, overview.clientHeight]
    const all = { x: picture.width / 2, y: picture.height / 2, scale: fitScale(picture, matrix, ...small) }
    const [x, y] = toPicture([event.clientX - box.left, event.clientY - box.top], all, matrix, small)
    Object.assign(cameraRef.current, { x, y })
    redraw()
  }

  useEffect(() => {
    function onKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      if (event.target.closest?.('input, select, textarea, [role="dialog"]')) return
      const action = {
        m: () => setMeasuring(!measuring),
        s: () => result && setStraight(!straight),
        o: () => setOverlay(!overlay),
        f: () => showAll(),
        l: goToLimit,
        '+': () => zoomBy(1.6),
        '=': () => zoomBy(1.6),
        '-': () => zoomBy(1 / 1.6),
        arrowleft: () => onStep(-1),
        arrowright: () => onStep(1),
        escape: () => { setMenuOpen(false); setMeasuring(false); onLine(null) },
      }[event.key.toLowerCase()]
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <section className="viewer" ref={frameRef} aria-label="Image viewer">
      <canvas ref={canvasRef} className={measuring ? 'viewer-canvas measuring' : tip ? 'viewer-canvas picking' : 'viewer-canvas'} role="img" aria-label="The image. Drag to move, scroll to zoom, click a bar set to inspect it."
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => setTip(null)}
        onDoubleClick={(event) => { const element = !measuring && elementAt(position(event)); if (element) goTo(element) }} />

      <div className="viewer-tools">
        <button type="button" className="button" aria-pressed={measuring} onClick={() => setMeasuring(!measuring)} title="Draw a line to measure along it (M)">Measure</button>
        {result && <button type="button" className="button" aria-pressed={straight} onClick={() => setStraight(!straight)} title="Turn the view so the bars stand straight (S)">Straighten</button>}
        {result && <button type="button" className="button" aria-pressed={overlay} onClick={() => setOverlay(!overlay)} title="Show or hide the overlay (O)">Overlay</button>}
        <button type="button" className="button" aria-expanded={menuOpen} aria-controls="view-menu" onClick={() => setMenuOpen(!menuOpen)}>View options</button>
      </div>

      {menuOpen && <div className="viewer-menu" id="view-menu">
        {result && <>
          <label htmlFor="view-lines">Lines<select id="view-lines" value={shownLines} onChange={(event) => setShownLines(event.target.value)}><option value="both">Both</option><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select></label>
          <label htmlFor="view-color">Color<select id="view-color" value={styleId} onChange={(event) => onStyle(event.target.value)}>{overlayStyles.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}</select></label>
          <label htmlFor="view-labels">Labels<input id="view-labels" type="checkbox" checked={labels} onChange={(event) => setLabels(event.target.checked)} /></label>
        </>}
        <label htmlFor="view-brightness">Brightness<input id="view-brightness" type="range" min="0.4" max="3" step="0.05" value={display.brightness} onChange={(event) => setDisplay({ ...display, brightness: Number(event.target.value) })} /></label>
        <label htmlFor="view-invert">Invert<input id="view-invert" type="checkbox" checked={display.invert} onChange={(event) => setDisplay({ ...display, invert: event.target.checked })} /></label>
        <p>Brightness and invert only change the view, not the measurements.</p>
      </div>}

      {tip && <div className="viewer-tip" style={{ left: Math.min(tip.point[0] + 16, size[0] - 220), top: Math.min(tip.point[1] + 18, size[1] - 56) }}>
        <strong>{tip.element.name}</strong>, {linePairs(tip.element.lp)} lp/mm<br />Horizontal {contrastText(tip.element, 'horizontal')}, vertical {contrastText(tip.element, 'vertical')}
      </div>}

      <canvas ref={overviewRef} className="viewer-overview" hidden={whole} aria-hidden="true" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); onOverview(event) }} onPointerMove={onOverview} />

      <div className="viewer-zoom">
        {limitElement && <button type="button" className="button" onClick={goToLimit} title="Zoom to the finest resolved element (L)">Go to limit</button>}
        <button type="button" className="button" onClick={() => showAll()} title="Show the whole image (F)">Fit</button>
        <div className="button-group">
          <button type="button" className="button" onClick={() => zoomBy(1 / 1.6)} aria-label="Zoom out">−</button>
          <button type="button" className="button zoom-level" onClick={() => zoomBy(1 / cameraRef.current.scale)} title="Show at 100 %">{Math.round(zoom * 100)} %</button>
          <button type="button" className="button" onClick={() => zoomBy(1.6)} aria-label="Zoom in">+</button>
        </div>
      </div>
      {children}
    </section>
  )
}
