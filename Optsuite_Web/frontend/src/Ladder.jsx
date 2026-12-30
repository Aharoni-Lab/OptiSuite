import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { clamp, contrastText, DIRECTIONS, drawBarSet, levels, linePairs, percent, straightMatrix } from './analysis.js'

const COLORS = { horizontal: 'var(--horizontal)', vertical: 'var(--vertical)' }
const CHART_HEIGHT = 108

/** One column per element between the coarsest and the finest one, null where one wasn't measured. */
function columnsOf(elements) {
  const byOrder = new Map(elements.map((element) => [element.order, element]))
  const [first, last] = [elements[0].order, elements[elements.length - 1].order]
  return Array.from({ length: last - first + 1 }, (_, i) => ({ order: first + i, element: byOrder.get(first + i) || null }))
}

const BarSet = memo(function BarSet({ picture, low, matrix, element, direction, faded }) {
  const canvasRef = useRef(null)
  useEffect(() => drawBarSet(canvasRef.current, picture, low, element, direction, matrix, 72), [picture, low, matrix, element, direction])
  return <canvas ref={canvasRef} className={faded ? 'faded' : undefined} />
})

function Chart({ columns, cutoff, selected, limit, onSelect }) {
  const svgRef = useRef(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setWidth(contentRect.width))
    observer.observe(svgRef.current)
    return () => observer.disconnect()
  }, [])
  const step = width / columns.length
  const x = (index) => (index + 0.5) * step
  const y = (value) => CHART_HEIGHT - 6 - clamp(value, 0, 1) * (CHART_HEIGHT - 28)
  const at = (name) => columns.findIndex(({ element }) => element?.name === name)
  const [selectedAt, limitAt] = [at(selected), at(limit)]
  const limitRoom = limitAt >= 0 && width - x(limitAt) > 100

  return <svg ref={svgRef} className="ladder-chart" height={CHART_HEIGHT} role="img" aria-label={`Contrast from coarse to fine elements. ${limit ? `The limit is ${limit}.` : 'No element reaches the cutoff.'}`}
    onClick={(event) => { const column = columns[Math.floor((event.clientX - svgRef.current.getBoundingClientRect().left) / step)]; if (column?.element) onSelect(column.element.name) }}>
    {width > 0 && <>
      <clipPath id="ladder-above"><rect x="0" y="0" width={width} height={y(cutoff)} /></clipPath>
      <clipPath id="ladder-below"><rect x="0" y={y(cutoff)} width={width} height={CHART_HEIGHT} /></clipPath>
      {columns.map(({ order }, i) => (i === 0 || (order - 1) % 6 === 0) && <g key={order}>
        {i > 0 && <line x1={i * step} x2={i * step} y1="4" y2={CHART_HEIGHT} className="ladder-rule" />}
        {(i > 0 || (order - 1) % 6 < 4) && <text x={i * step + 5} y="13" className="ladder-group">Group {Math.floor((order - 1) / 6)}</text>}
      </g>)}
      {selectedAt >= 0 && <rect x={selectedAt * step + 1} y="19" width={step - 2} height={CHART_HEIGHT - 19} className="ladder-selected" />}
      <line x1="0" x2={width} y1={y(0)} y2={y(0)} className="ladder-rule" />
      <line x1="0" x2={width} y1={y(cutoff)} y2={y(cutoff)} className="ladder-cutoff" />
      {limitAt >= 0 && <>
        <line x1={x(limitAt)} x2={x(limitAt)} y1="22" y2={CHART_HEIGHT} className="ladder-limit" />
        <text x={x(limitAt) + (limitRoom ? 1 : -1) * (step / 2 + 5)} y="31" textAnchor={limitRoom ? 'start' : 'end'} className="ladder-limit-name">Limit {limit}</text>
      </>}
      {DIRECTIONS.map((direction) => {
        const known = (i) => columns[i]?.element?.contrast[direction] != null && columns[i].element.measurable[direction]
        const path = columns.map(({ element }, i) => (known(i) ? `${known(i - 1) ? 'L' : 'M'}${x(i).toFixed(1)} ${y(element.contrast[direction]).toFixed(1)}` : '')).join('')
        return <g key={direction}>
          {['above', 'below'].map((side) => <path key={side} d={path} fill="none" stroke={COLORS[direction]} strokeWidth="2" strokeLinejoin="round" clipPath={`url(#ladder-${side})`} className={`ladder-${side}`} />)}
          {columns.map(({ order, element }, i) => known(i) && ((!known(i - 1) && !known(i + 1)) || i === selectedAt) &&
            <circle key={order} cx={x(i)} cy={y(element.contrast[direction])} r={i === selectedAt ? 4.5 : 2.5} fill={COLORS[direction]} className={i === selectedAt ? 'ladder-dot' : undefined} />)}
        </g>
      })}
    </>}
  </svg>
}

/** Every bar set from coarse to fine at the same size, under its contrast. The curves end where the bars are too blurred to
 *  measure; the crops go on, as they show just that. */
export default function Ladder({ picture, result, elements, cutoff, onCutoff, selected, limit, onSelect, disabled }) {
  const scrollRef = useRef(null)
  const columns = useMemo(() => columnsOf(elements), [elements])
  const matrix = useMemo(() => straightMatrix(result), [result])
  const low = useMemo(() => levels(picture)[0], [picture])

  // on narrow screens the ladder scrolls: keep the selected element in sight
  useEffect(() => {
    const scroller = scrollRef.current
    const column = scroller.querySelector('[aria-pressed="true"]')
    if (!column || scroller.scrollWidth <= scroller.clientWidth) return
    const [outer, inner] = [scroller.getBoundingClientRect(), column.getBoundingClientRect()]
    if (inner.left < outer.left + 130 || inner.right > outer.right) scroller.scrollLeft += inner.left - outer.left - (outer.width + 100) / 2
  }, [selected, columns])

  return <section className="ladder" ref={scrollRef} aria-label="Resolution ladder">
    <div className="ladder-grid" style={{ '--columns': columns.length }}>
      <div className="ladder-name ladder-setting" title="An element counts as resolved when its horizontal and vertical lines both reach this contrast">
        <label htmlFor="cutoff">Contrast cutoff <strong>{percent(cutoff)}</strong></label>
        <input id="cutoff" type="range" min="5" max="60" value={Math.round(cutoff * 100)} onChange={(event) => onCutoff(Number(event.target.value))} disabled={disabled} />
      </div>
      <Chart columns={columns} cutoff={cutoff} selected={selected} limit={limit} onSelect={onSelect} />
      <div className="ladder-names">
        <span className="ladder-name"><i className="swatch horizontal" />Horizontal lines</span>
        <span className="ladder-name"><i className="swatch vertical" />Vertical lines</span>
        <span className="ladder-name small">Group.element</span>
      </div>
      <div className="ladder-columns">
        {columns.map(({ order, element }) => {
          const number = `${Math.floor((order - 1) / 6)}.${((order - 1) % 6 + 6) % 6 + 1}`
          if (!element) return <span key={order} className="ladder-missing" title={`${number}: not measured in this image`}>–</span>
          const description = `${element.name}, ${linePairs(element.lp)} lp/mm. Contrast: horizontal ${contrastText(element, 'horizontal')}, vertical ${contrastText(element, 'vertical')}`
          return <button key={order} type="button" className={element.name === limit ? 'ladder-column limit' : 'ladder-column'} aria-pressed={element.name === selected} aria-label={description} title={description} onClick={() => onSelect(element.name)}>
            {DIRECTIONS.map((direction) => <BarSet key={direction} picture={picture} low={low} matrix={matrix} element={element} direction={direction} faded={element.contrast[direction] < cutoff} />)}
            <span>{number}</span>
          </button>
        })}
      </div>
    </div>
  </section>
}
