import { useEffect, useRef, useState } from 'react'
import AccountControls from './AccountControls.jsx'
import LandingPage from './LandingPage.jsx'
import MicroscopeProfiles from './MicroscopeProfiles.jsx'
import { overlayStyles, overlayUrl as drawOverlay, pictureUrl } from './overlay.js'
import { snapshotProfile } from './profileSnapshot.js'
import { analyzeImage, previewImage, warmUp } from './reader/index.js'
import ReportsPage from './ReportsPage.jsx'
import { saveCharacterizationReport } from './saveReport.js'
import { supabase } from './supabaseClient.js'
import './App.css'

const IMAGE_FILE = /\.(png|jpe?g|tiff?|bmp|webp)$/i
const TIFF_FILE = /\.tiff?$/i
const DEFAULT_CUTOFF = '20'

function pageFromHash() {
  if (window.location.hash === '#/reports') return 'reports'
  if (window.location.hash === '#/analysis') return 'workspace'
  return 'landing'
}

function formatSize(bytes) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`
}

function formatResolution(value) {
  const mm = Number(value)
  return `${mm.toFixed(4)} mm (${(mm * 1000).toFixed(1)} µm)`
}

/** Why the result is coarser than one line direction alone, or null when both directions agree within an element. */
function describeDirections(horizontal, vertical, best) {
  // "G5E4" as a count of elements: each group has six
  const order = (name) => (name ? 6 * Number(name.slice(1, -2)) + Number(name.slice(-1)) : -Infinity)
  const gap = order(horizontal) - order(vertical)
  if (!(Math.abs(gap) > 1)) return null
  const [finer, coarser, across] = gap > 0 ? ['horizontal', 'vertical', 'from side to side'] : ['vertical', 'horizontal', 'up and down']
  if (!best) return `Only the ${finer} lines reach the cutoff, up to ${gap > 0 ? horizontal : vertical}: the image looks blurrier ${across}.`
  return `The ${coarser} lines fade first: the image looks blurrier ${across}. The result is the finest element that is clear in both directions.`
}

// The text of an optional number field: undefined when empty, NaN when it isn't a number in range.
function parseField(text, min, max) {
  if (!text.trim()) return undefined
  const value = Number(text)
  return value >= min && value <= max ? value : NaN
}

export default function App() {
  const [page, setPage] = useState(pageFromHash)
  const fileInputRef = useRef(null)
  const requestRef = useRef(0)
  const previewObjectUrlRef = useRef(null)
  const overlayObjectUrlRef = useRef(null)
  const sessionUserIdRef = useRef(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [imageDimensions, setImageDimensions] = useState('')
  const [overlayUrl, setOverlayUrl] = useState(null)
  const [overlayStyle, setOverlayStyle] = useState('classic')
  const [cutoffText, setCutoffText] = useState(DEFAULT_CUTOFF)
  const [pixelSizeText, setPixelSizeText] = useState('')
  const [selectedProfile, setSelectedProfile] = useState(null)
  const [runProfile, setRunProfile] = useState(null)
  const [analysisJob, setAnalysisJob] = useState(null)
  const [analysisResult, setAnalysisResult] = useState(null)
  const [analysisPicture, setAnalysisPicture] = useState(null)
  const [phase, setPhase] = useState('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [view, setView] = useState('original')
  const [zoom, setZoom] = useState('fit')
  const [dragging, setDragging] = useState(false)
  const [overlayLoading, setOverlayLoading] = useState(false)
  const [jsonOpen, setJsonOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [session, setSession] = useState(null)
  const [sessionLoading, setSessionLoading] = useState(Boolean(supabase))
  const [savePending, setSavePending] = useState(false)
  const [savedReportKey, setSavedReportKey] = useState(null)
  const [saveNotice, setSaveNotice] = useState(null)

  const busy = ['loading', 'running'].includes(phase)
  const done = phase === 'done'
  const currentReportKey = session?.user && analysisJob ? `${session.user.id}:${analysisJob.id}` : null
  const cutoffPercent = parseField(cutoffText, 1, 90)
  const pixelSize = parseField(pixelSizeText, 0.001, 1000)
  const settingsError = !(cutoffPercent > 0) ? 'The contrast cutoff must be between 1 and 90 %.'
    : Number.isNaN(pixelSize) ? 'The pixel size must be a number in µm, or empty.' : ''
  const selectedStyle = overlayStyles.find((style) => style.id === overlayStyle)
  const statusText = errorMessage || {
    idle: 'Ready — open an image to begin',
    ready: 'Image loaded — press Analyze',
    loading: 'Loading the analysis engine… (about 35 MB on the first visit)',
    running: 'Analyzing image… (usually 10 to 30 seconds)',
    done: 'Analysis complete',
    error: 'Analysis failed',
  }[phase]

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession?.user?.id !== sessionUserIdRef.current) {
        setSelectedProfile(null)
        setRunProfile(null)
      }
      sessionUserIdRef.current = nextSession?.user?.id || null
      setSession(nextSession)
      setSessionLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    function onHashChange() {
      setPage(pageFromHash())
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  function replaceOverlayUrl(url) {
    if (overlayObjectUrlRef.current) URL.revokeObjectURL(overlayObjectUrlRef.current)
    overlayObjectUrlRef.current = url
    setOverlayUrl(url)
  }

  function replacePreviewUrl(url) {
    if (previewObjectUrlRef.current) URL.revokeObjectURL(previewObjectUrlRef.current)
    previewObjectUrlRef.current = url
    setPreviewUrl(url)
  }

  useEffect(() => () => {
    if (previewObjectUrlRef.current) URL.revokeObjectURL(previewObjectUrlRef.current)
    if (overlayObjectUrlRef.current) URL.revokeObjectURL(overlayObjectUrlRef.current)
  }, [])

  // start downloading the engine as soon as the workspace opens, so the first analysis waits less
  useEffect(() => {
    if (page === 'workspace') warmUp().catch(() => { /* reported when an analysis is started */ })
  }, [page])

  useEffect(() => {
    if (!previewUrl) return
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (!cancelled) setImageDimensions(`${image.naturalWidth} × ${image.naturalHeight}`)
    }
    image.src = previewUrl
    return () => { cancelled = true }
  }, [previewUrl])

  useEffect(() => {
    if (!analysisPicture || !analysisResult) return
    let cancelled = false
    drawOverlay(analysisPicture, analysisResult.elements, overlayStyle)
      .then((url) => {
        if (cancelled) URL.revokeObjectURL(url)
        else replaceOverlayUrl(url)
      })
      .catch((error) => {
        if (!cancelled) setErrorMessage(`Could not draw the overlay: ${error.message}`)
      })
      .finally(() => {
        if (!cancelled) setOverlayLoading(false)
      })
    return () => { cancelled = true }
  }, [analysisPicture, analysisResult, overlayStyle])

  function clearAnalysis() {
    setAnalysisJob(null)
    setAnalysisResult(null)
    setAnalysisPicture(null)
    replaceOverlayUrl(null)
    setOverlayLoading(false)
    setErrorMessage('')
    setView('original')
    setSaveNotice(null)
    setSavedReportKey(null)
    setRunProfile(null)
  }

  function loadFile(file) {
    if (!file || savePending) return
    if (!IMAGE_FILE.test(file.name)) {
      setErrorMessage('Choose a PNG, TIFF, JPG, BMP or WebP image.')
      return
    }
    const requestId = ++requestRef.current
    clearAnalysis()
    setSelectedFile(file)
    setImageDimensions('')
    setPhase('ready')
    setZoom('fit')
    setJsonOpen(false)
    if (!TIFF_FILE.test(file.name)) {
      replacePreviewUrl(URL.createObjectURL(file))
      return
    }
    // most browsers can't display TIFF: the reader's own decoder makes the picture
    replacePreviewUrl(null)
    previewImage(file).then(pictureUrl).then((url) => {
      if (requestId === requestRef.current) replacePreviewUrl(url)
      else URL.revokeObjectURL(url)
    }).catch((error) => {
      if (requestId === requestRef.current) setErrorMessage(`Could not open this image: ${error.message}`)
    })
  }

  async function submitImage() {
    if (!selectedFile || busy || savePending) return
    if (settingsError) {
      setErrorMessage(settingsError)
      return
    }
    const requestId = previewUrl ? ++requestRef.current : requestRef.current // (a TIFF's preview may still be coming)
    clearAnalysis()
    setRunProfile(snapshotProfile(selectedProfile))
    setPhase('loading')
    try {
      const { result, picture } = await analyzeImage(selectedFile, { contrast: cutoffPercent / 100, pixelSize }, (next) => {
        if (requestId === requestRef.current) setPhase(next)
      })
      if (requestId !== requestRef.current) return
      setAnalysisJob({ id: crypto.randomUUID() })
      setAnalysisPicture(picture)
      setAnalysisResult(result)
      setPhase('done')
      setView('overlay')
      setOverlayLoading(true)
    } catch (error) {
      if (requestId !== requestRef.current) return
      setPhase('error')
      setErrorMessage(`Analysis failed: ${error.message}`)
    }
  }

  function changeSetting(setValue, value) {
    if (busy || savePending) return
    setValue(value)
    if (!analysisResult && !errorMessage) return
    clearAnalysis()
    setPhase(selectedFile ? 'ready' : 'idle')
  }

  async function saveReport() {
    if (!supabase || !currentReportKey || !selectedFile || !overlayUrl || !analysisResult?.best || savePending || savedReportKey === currentReportKey) return
    if (!runProfile) {
      setSaveNotice({ type: 'error', text: 'Choose a microscope profile and analyze again before saving.' })
      return
    }
    if (!analysisResult.provenance) {
      setSaveNotice({ type: 'error', text: 'Run provenance is missing. Analyze again before saving.' })
      return
    }
    setSavePending(true)
    setSaveNotice(null)
    try {
      await saveCharacterizationReport({
        client: supabase,
        userId: session.user.id,
        file: selectedFile,
        overlayUrl,
        result: analysisResult,
        overlayStyle,
        flipped: analysisResult.mirrored,
        profile: { ...runProfile, overlay_style: overlayStyle },
        provenance: analysisResult.provenance,
      })
      setSavedReportKey(currentReportKey)
      setSaveNotice({ type: 'success', text: 'Report saved to your account.' })
    } catch (error) {
      setSaveNotice({ type: 'error', text: `Could not save report: ${error.message || 'Please try again.'}` })
    } finally {
      setSavePending(false)
    }
  }

  useEffect(() => {
    function onKeyDown(event) {
      if (page !== 'workspace') return
      if (event.target.closest?.('[role="dialog"]')) return
      if (savePending) return
      if (!(event.ctrlKey || event.metaKey)) return
      if (event.key.toLowerCase() === 'o') {
        event.preventDefault()
        fileInputRef.current?.click()
      } else if (event.key === 'Enter') {
        event.preventDefault()
        submitImage()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function downloadResults() {
    if (!analysisResult || !analysisJob) return
    const blob = new Blob([JSON.stringify(analysisResult, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `usaf-analysis-${analysisJob.id}-results.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function copyResults() {
    if (!analysisResult) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(analysisResult, null, 2))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    } catch {
      setCopied(false)
    }
  }

  const currentStep = !selectedFile ? 0 : done ? 3 : busy ? 2 : 1
  const steps = ['Open an image', 'Set measurement options', 'Analyze and export']
  const best = analysisResult?.best
  // overexposed images: the limit as the clipped bars appear, when correcting them changed it
  const uncorrected = analysisResult?.limit_without_exposure_correction
  const correctionMattered = best && analysisResult.exposure_corrected_bar_sets > 0 && uncorrected !== `G${best.group}E${best.element}`
  // each line direction alone: far apart when the image is blurrier in one direction
  const horizontalLimit = analysisResult?.limit_horizontal_lines
  const verticalLimit = analysisResult?.limit_vertical_lines
  const directionNote = describeDirections(horizontalLimit, verticalLimit, best)
  const resultRows = best ? [
    ['Group', best.group],
    ['Element', best.element],
    ['lp/mm', Number(best.lp_per_mm).toFixed(3)],
    ['Resolution', formatResolution(best.resolution_mm)],
    ['Contrast', `≥ ${Math.round(analysisResult.contrast_threshold * 100)} %, both directions`],
    ['Horizontal', `lines to ${horizontalLimit}`],
    ['Vertical', `lines to ${verticalLimit}`],
    ...(correctionMattered ? [['Uncorrected', `${uncorrected ?? 'none'} (overexposed)`]] : []),
    ['Pixel size', `${Number(analysisResult.pixel_size_um).toPrecision(4)} µm/px${analysisResult.pixel_size_given ? ' (given)' : ''}`],
    ['Mirrored', analysisResult.mirrored ? 'Yes' : 'No'],
    ['Image', analysisResult.image ? `${analysisResult.image.width} × ${analysisResult.image.height}` : imageDimensions],
  ] : []
  const shownImage = view === 'overlay' && overlayUrl ? overlayUrl : previewUrl

  function selectProfile(profile) {
    setSelectedProfile(profile)
    if (!analysisJob && profile) {
      setOverlayStyle(profile.overlay_style)
    }
  }

  if (page === 'reports') {
    return <ReportsPage session={session} sessionLoading={sessionLoading} />
  }

  if (page === 'landing') {
    return <LandingPage />
  }

  return (
    <main className="workspace">
      <header className="toolbar">
        <a className="brand" href="#/">OptiSuite Web</a>
        <span className="toolbar-divider" />
        <button className="tool-button" type="button" onClick={() => fileInputRef.current?.click()} disabled={busy || savePending} title="Ctrl+O">Open image…</button>
        <button className="tool-button primary" type="button" onClick={submitImage} disabled={!selectedFile || busy || savePending || !!settingsError} title="Ctrl+Enter"><span className="play-icon" />{busy ? 'Analyzing…' : done ? 'Re-analyze' : 'Analyze'}</button>
        <span className="toolbar-divider" />
        <a className={`tool-button ${!overlayUrl || overlayLoading ? 'disabled' : ''}`} href={overlayUrl || undefined} download={analysisJob ? `usaf-analysis-${analysisJob.id}-overlay.png` : undefined} aria-disabled={!overlayUrl || overlayLoading} onClick={(event) => { if (!overlayUrl || overlayLoading) event.preventDefault() }}>Export overlay</a>
        <button className="tool-button" type="button" onClick={downloadResults} disabled={!analysisResult}>Export JSON</button>
        {session?.user && <button className="tool-button account-sign-up" type="button" onClick={saveReport} title={!runProfile ? 'Select a microscope profile and analyze an image first' : undefined} disabled={!done || !best || !runProfile || !overlayUrl || overlayLoading || savePending || savedReportKey === currentReportKey}>{savePending ? 'Saving…' : savedReportKey === currentReportKey ? 'Saved' : 'Save report'}</button>}
        <div className="toolbar-spacer" />
        <div className="segmented" aria-label="Image view">
          <button type="button" className={view === 'overlay' && done ? 'active' : ''} onClick={() => setView('overlay')} disabled={!overlayUrl}>Overlay</button>
          <button type="button" className={view === 'original' ? 'active' : ''} onClick={() => setView('original')} disabled={!selectedFile}>Original</button>
        </div>
        <div className="segmented" aria-label="Image zoom">
          <button type="button" className={zoom === 'fit' ? 'active' : ''} onClick={() => setZoom('fit')} disabled={!selectedFile}>Fit</button>
          <button type="button" className={zoom === 'actual' ? 'active' : ''} onClick={() => setZoom('actual')} disabled={!selectedFile}>1:1</button>
        </div>
        {session?.user && <a className="tool-button" href="#/reports">My reports</a>}
        <AccountControls session={session} sessionLoading={sessionLoading} signOutDisabled={savePending} />
      </header>

      <div className="workspace-body">
        <aside className="side-panel left-panel">
          <section className="panel-section workflow-section">
            <h2>Workflow</h2>
            <ol className="workflow-list">
              {steps.map((step, index) => (
                <li className={index === currentStep ? 'current' : index < currentStep ? 'complete' : ''} key={step}>
                  <span className="step-mark">{index < currentStep ? '✓' : index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>
          <MicroscopeProfiles key={session?.user?.id || 'anonymous'} userId={session?.user?.id} selectedProfile={selectedProfile} onSelect={selectProfile} disabled={busy || savePending || done} />
          <section className="panel-section input-section">
            <h2>Input</h2>
            {selectedFile ? (
              <dl className="input-details">
                <dt>Name</dt><dd title={selectedFile.name}>{selectedFile.name}</dd>
                <dt>Size</dt><dd>{formatSize(selectedFile.size)}</dd>
                <dt>Type</dt><dd>{(selectedFile.type.split('/')[1] || 'Image').toUpperCase()}</dd>
                <dt>Pixels</dt><dd>{imageDimensions || '—'}</dd>
              </dl>
            ) : <p className="muted">No image loaded</p>}
          </section>
          <section className="panel-section measure-section">
            <h2>Measurement</h2>
            <label title="The finest element whose horizontal and vertical lines both reach this contrast is reported">
              <span>Contrast cutoff</span>
              <span className="measure-field"><input inputMode="decimal" value={cutoffText} onChange={(event) => changeSetting(setCutoffText, event.target.value)} disabled={busy || savePending} aria-invalid={!(cutoffPercent > 0)} />%</span>
            </label>
            <label title="Camera pixel size divided by magnification. Measured from the target when left empty">
              <span>Pixel size <small>(optional)</small></span>
              <span className="measure-field"><input inputMode="decimal" value={pixelSizeText} placeholder="auto" onChange={(event) => changeSetting(setPixelSizeText, event.target.value)} disabled={busy || savePending} aria-invalid={Number.isNaN(pixelSize)} />µm</span>
            </label>
            {settingsError && <p className="measure-error" role="alert">{settingsError}</p>}
          </section>
          <section className="panel-section style-section">
            <h2>Overlay style</h2>
            <div className="style-options" role="radiogroup" aria-label="Overlay style">
              {overlayStyles.map((style) => (
                <button key={style.id} type="button" role="radio" aria-checked={style.id === overlayStyle} className={`style-option ${style.id === overlayStyle ? 'selected' : ''}`} onClick={() => { setOverlayStyle(style.id); if (analysisResult) { replaceOverlayUrl(null); setOverlayLoading(true) } }} disabled={savePending}>
                  <span className="radio-ring"><span /></span>
                  <span className="style-label"><span>{style.name}</span><small>{style.detail}</small></span>
                  <span className="style-swatch"><span className="swatch-label" style={{ color: style.label }}>G3E6</span><span className="swatch-line" style={{ background: style.line }} /></span>
                </button>
              ))}
            </div>
          </section>
        </aside>

        <section className={`viewer ${dragging ? 'dragging' : ''}`} aria-label="Image viewer" onDragOver={(event) => { event.preventDefault(); if (!savePending) setDragging(true) }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }} onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy && !savePending) loadFile(event.dataTransfer.files[0]) }}>
          <input ref={fileInputRef} className="visually-hidden" type="file" accept="image/*,.tif,.tiff" onChange={(event) => { loadFile(event.target.files?.[0]); event.target.value = '' }} />
          {!selectedFile ? (
            <button className="drop-zone" type="button" onClick={() => fileInputRef.current?.click()}>
              <strong>{dragging ? 'Release to open' : 'Drop an image here or click to browse'}</strong>
              <span>PNG, TIFF or JPG with a USAF 1951 target in frame</span>
              <span className="shortcut">or press <kbd>Ctrl</kbd> <kbd>O</kbd></span>
            </button>
          ) : shownImage && <img className={`viewer-image ${zoom === 'fit' ? 'fit' : 'actual'}`} src={shownImage} alt={view === 'overlay' && overlayUrl ? 'USAF group and element overlay' : 'Selected microscope image'} />}
          {busy && <div className="viewer-progress" />}
          {(busy || overlayLoading) && <span className="viewer-status">{overlayLoading ? 'Rendering overlay…' : statusText}</span>}
        </section>

        <aside className="side-panel right-panel">
          <section className="panel-section results-section">
            <h2>Results</h2>
            {!best ? <p className="muted">{busy ? 'Analyzing…' : done ? 'No element reaches the contrast cutoff in this image.' : selectedFile ? 'Press Analyze to measure this image.' : 'No results yet.'}</p> : (
              <div className="results-content">
                <div className="power-card"><span>Finest element at the contrast cutoff</span><div><strong>{Number(best.lp_per_mm).toFixed(2)}</strong><span>lp/mm</span></div></div>
                <dl className="result-table">{resultRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd title={String(value)}>{value}</dd></div>)}</dl>
              </div>
            )}
            {directionNote && <p className="direction-note">{directionNote}</p>}
            {analysisResult?.warnings.map((warning) => <p className="result-warning" role="alert" key={warning}>{warning}</p>)}
            {analysisResult?.notes.length > 0 && <div className="result-notes"><h3>Notes</h3><ul>{analysisResult.notes.map((note) => <li key={note}>{note}</li>)}</ul></div>}
          </section>
          {analysisResult && <section className="json-section"><div className="json-heading"><button type="button" onClick={() => setJsonOpen(!jsonOpen)} aria-expanded={jsonOpen}><span className={jsonOpen ? 'chevron open' : 'chevron'}>▸</span> Raw JSON</button><button type="button" className="copy-button" onClick={copyResults}>{copied ? 'Copied' : 'Copy'}</button></div>{jsonOpen && <pre>{JSON.stringify(analysisResult, null, 2)}</pre>}</section>}
        </aside>
      </div>

      <footer className="status-bar"><span className={`status-dot ${busy ? 'busy' : done ? 'done' : selectedFile ? 'ready' : ''}`} /><span className="status-message" title={statusText}>{statusText}</span><span className="status-spacer" />{runProfile && <span>Run: {runProfile.name}</span>}<span>Overlay: {selectedStyle.name}</span>{imageDimensions && <span>{imageDimensions} px</span>}</footer>
      {saveNotice && <div className={`save-notice ${saveNotice.type}`} role={saveNotice.type === 'error' ? 'alert' : 'status'}>{saveNotice.text}<button type="button" aria-label="Dismiss save message" onClick={() => setSaveNotice(null)}>×</button></div>}
    </main>
  )
}
