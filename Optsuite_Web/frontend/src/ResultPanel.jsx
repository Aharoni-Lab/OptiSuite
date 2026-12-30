import { useEffect, useMemo, useRef } from 'react'
import { contrastText, describeResult, DIRECTIONS, drawBarSet, lengthOf, levels, linePairs, microns, percent, profile, straightMatrix } from './analysis.js'

const NAMES = { horizontal: 'Horizontal', vertical: 'Vertical' }

function Plot({ values, low, high, color, label }) {
  const points = values.map((value, i) => `${((i / (values.length - 1)) * 200).toFixed(1)},${(58 - ((value - low) / Math.max(high - low, 1e-9)) * 54).toFixed(1)}`)
  return <svg className="plot" viewBox="0 0 200 60" preserveAspectRatio="none" role="img" aria-label={label}>
    <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  </svg>
}

function CloseUp({ picture, low, matrix, element, direction }) {
  const canvasRef = useRef(null)
  useEffect(() => drawBarSet(canvasRef.current, picture, low, element, direction, matrix, 264), [picture, low, matrix, element, direction])
  return <canvas ref={canvasRef} />
}

/** The answer first, then the selected bar set, then the measuring line if there is one. */
export default function ResultPanel({ picture, result, elements, selected, onStep, onGoTo, line, onClearLine }) {
  const { best } = result
  const matrix = useMemo(() => straightMatrix(result), [result])
  const low = useMemo(() => levels(picture)[0], [picture])
  const index = elements.findIndex((element) => element.name === selected)
  const element = elements[index]
  const scans = element && { horizontal: profile(picture, element.scan.horizontal), vertical: profile(picture, element.scan.vertical) }
  const ends = scans && [Math.min(...scans.horizontal, ...scans.vertical), Math.max(...scans.horizontal, ...scans.vertical)]
  const limits = { horizontal: result.limit_horizontal_lines, vertical: result.limit_vertical_lines }
  const lineRef = useRef(null)
  const measuring = Boolean(line)
  useEffect(() => { if (measuring) lineRef.current?.scrollIntoView({ block: 'nearest' }) }, [measuring])
  const values = line && profile(picture, line, 5)
  const [darkest, brightest] = line ? [Math.min(...values), Math.max(...values)] : []

  return <>
    <section className="panel-section" aria-live="polite">
      <div className="answer">{best ? <><strong>{linePairs(best.lp_per_mm)}</strong><span>lp/mm</span><b>G{best.group}E{best.element}</b></> : <strong className="none">No limit found</strong>}</div>
      <p>{describeResult(result)}</p>
      <dl className="facts">
        {DIRECTIONS.map((direction) => <div key={direction}><dt><i className={`swatch ${direction}`} />{NAMES[direction]} lines</dt><dd>{limits[direction] ? `to ${limits[direction]}` : 'none'}</dd></div>)}
      </dl>
      {result.warnings.map((warning) => <p className="warning" role="alert" key={warning}>{warning}</p>)}
    </section>

    {element && <section className="panel-section">
      <div className="panel-heading">
        <h2>{element.name}, {linePairs(element.lp)} lp/mm</h2>
        <button type="button" className="button" onClick={() => onStep(-1)} disabled={index === 0} aria-label="Coarser element">←</button>
        <button type="button" className="button" onClick={() => onStep(1)} disabled={index === elements.length - 1} aria-label="Finer element">→</button>
        <button type="button" className="button" onClick={() => onGoTo(element)}>Zoom</button>
      </div>
      <div className="close-ups">
        {DIRECTIONS.map((direction) => <figure key={direction}>
          <CloseUp picture={picture} low={low} matrix={matrix} element={element} direction={direction} />
          <figcaption>{NAMES[direction]}<b className={element.measurable[direction] ? undefined : 'none'}>{contrastText(element, direction)}</b></figcaption>
          {element.measurable[direction] && <Plot values={scans[direction]} low={ends[0]} high={ends[1]} color={`var(--${direction})`} label={`Brightness across the ${direction} lines`} />}
        </figure>)}
      </div>
      <p className="muted">Each line is {microns(element.um)} wide, {(element.um / result.pixel_size_um).toFixed(1)} pixels.</p>
    </section>}

    {line && <section className="panel-section" ref={lineRef}>
      <div className="panel-heading"><h2>Your line, {microns(lengthOf(line) * result.pixel_size_um)}</h2><button type="button" className="button" onClick={onClearLine}>Remove</button></div>
      <Plot values={values} low={Math.min(0, darkest)} high={brightest} color="var(--ink)" label="Brightness along your line" />
      <p className="muted">Contrast {brightest + darkest > 0 ? percent((brightest - darkest) / (brightest + darkest)) : 'not defined'}. Brightness {Math.round(darkest)} to {Math.round(brightest)}.</p>
    </section>}
  </>
}
