import { useEffect, useMemo, useRef, useState } from 'react'
import AccountControls from './AccountControls.jsx'
import { decodePicture, listElements, resultAtCutoff } from './analysis.js'
import Ladder from './Ladder.jsx'
import MicroscopeProfiles from './MicroscopeProfiles.jsx'
import { overlayStyles, overlayUrl } from './overlay.js'
import { snapshotProfile } from './profileSnapshot.js'
import { analyzeImage, previewImage, warmUp } from './reader/index.js'
import ReportsPage from './ReportsPage.jsx'
import ResultPanel from './ResultPanel.jsx'
import { saveCharacterizationReport } from './saveReport.js'
import { supabase } from './supabaseClient.js'
import Viewer from './Viewer.jsx'
import './App.css'

const IMAGE_FILE = /\.(png|jpe?g|tiff?|bmp|webp)$/i
const TIFF_FILE = /\.tiff?$/i
const DEFAULT_CUTOFF = 20
const STYLE_KEY = 'optisuite-overlay-style'
const NO_ELEMENTS = []

const PROGRESS = {
  opening: 'Opening the image…',
  loading: 'Starting the reader… (about 35 MB on the first visit)',
  running: 'Reading the target… (usually 10 to 30 seconds)',
}

const nameOf = (best) => (best ? `G${best.group}E${best.element}` : null)
const isReports = () => window.location.hash === '#/reports'

function savedStyle() {
  try {
    const id = localStorage.getItem(STYLE_KEY)
    if (overlayStyles.some((style) => style.id === id)) return id
  } catch { /* storage may be blocked */ }
  return overlayStyles[0].id
}

function download(url, name) {
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function App() {
  const [reportsOpen, setReportsOpen] = useState(isReports)
  const fileInputRef = useRef(null)
  const viewerRef = useRef(null)
  const requestRef = useRef(0)
  const sessionUserIdRef = useRef(null)
  const [file, setFile] = useState(null)
  const [picture, setPicture] = useState(null)
  const [reading, setReading] = useState(null) // the reader's result, at the cutoff it ran with
  const [readingId, setReadingId] = useState(null)
  const [phase, setPhase] = useState('idle')
  const [error, setError] = useState('')
  const [cutoff, setCutoff] = useState(DEFAULT_CUTOFF)
  const [selected, setSelected] = useState(null)
  const [line, setLine] = useState(null)
  const [pixelSizeText, setPixelSizeText] = useState('')
  const [styleId, setStyleId] = useState(savedStyle)
  const [dragging, setDragging] = useState(false)
  const [session, setSession] = useState(null)
  const [sessionLoading, setSessionLoading] = useState(Boolean(supabase))
  const [profile, setProfile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [savedKey, setSavedKey] = useState(null)
  const [notice, setNotice] = useState(null)

  const busy = phase in PROGRESS
  const result = useMemo(() => reading && resultAtCutoff(reading, cutoff), [reading, cutoff])
  const elements = useMemo(() => (reading ? listElements(reading) : NO_ELEMENTS), [reading])
  const limit = nameOf(result?.best)
  const pixelSize = pixelSizeText.trim() ? Number(pixelSizeText) : undefined
  const pixelSizeValid = pixelSize === undefined || (pixelSize >= 0.001 && pixelSize <= 1000)
  const reportKey = session?.user && readingId ? `${session.user.id}:${readingId}:${cutoff}:${profile?.id}` : null

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession?.user?.id !== sessionUserIdRef.current) setProfile(null)
      sessionUserIdRef.current = nextSession?.user?.id || null
      setSession(nextSession)
      setSessionLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const onHashChange = () => setReportsOpen(isReports())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  function showReading(nextResult, nextPicture) {
    const at = nameOf(resultAtCutoff(nextResult, cutoff).best)
    setPicture(nextPicture)
    setReading(nextResult)
    setReadingId(crypto.randomUUID())
    setSelected(at || listElements(nextResult).at(-1)?.name || null)
    setPhase('done')
  }

  async function measure(image, size) {
    const request = ++requestRef.current
    const current = () => request === requestRef.current
    setError('')
    setNotice(null)
    setReading(null)
    setLine(null)
    try {
      if (image !== file) {
        setFile(image)
        setPicture(null)
        setPhase('opening')
        // most browsers can't open TIFF: the reader's own decoder makes the picture, once it is loaded
        if (TIFF_FILE.test(image.name)) setPhase('loading')
        const opened = await (TIFF_FILE.test(image.name) ? previewImage(image) : decodePicture(image))
        if (!current()) return
        setPicture(opened)
      }
      setPhase('loading')
      const next = await analyzeImage(image, { contrast: cutoff / 100, pixelSize: size }, (value) => { if (current()) setPhase(value) })
      if (current()) showReading(next.result, next.picture)
    } catch (failure) {
      if (!current()) return
      setPhase('failed')
      setError(failure.message)
    }
  }

  function openFile(image) {
    if (!image || busy || saving) return
    if (!IMAGE_FILE.test(image.name)) {
      setNotice({ type: 'error', text: 'Choose a PNG, TIFF, JPG, BMP or WebP image.' })
      return
    }
    setPixelSizeText('')
    measure(image, undefined)
  }

  function chooseFile() {
    warmUp().catch(() => { /* reported when the image is measured */ })
    fileInputRef.current?.click()
  }

  function moveCutoff(value) {
    const next = nameOf(resultAtCutoff(reading, value).best)
    if (next && (selected === limit || !selected)) setSelected(next) // stay on the limit
    setCutoff(value)
  }

  function select(name) {
    setSelected(name)
    if (name !== selected) viewerRef.current?.goTo(elements.find((element) => element.name === name))
  }

  function step(by) {
    const next = elements[elements.findIndex((element) => element.name === selected) + by]
    if (next) select(next.name)
  }

  function changeStyle(id) {
    setStyleId(id)
    try { localStorage.setItem(STYLE_KEY, id) } catch { /* kept for this visit only */ }
  }

  const fileStem = file?.name.replace(/\.[^.]+$/, '')
  const drawOverlay = () => overlayUrl(picture, elements, { cutoff: cutoff / 100, limit, styleId })

  async function exportAs(kind) {
    try {
      if (kind === 'overlay') download(await drawOverlay(), `${fileStem}-overlay.png`)
      else download(URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' })), `${fileStem}-results.json`)
    } catch (failure) {
      setNotice({ type: 'error', text: `Could not export: ${failure.message}` })
    }
  }

  async function saveReport() {
    if (!supabase || !reportKey || !file || !result?.best || !profile || saving || savedKey === reportKey) return
    setSaving(true)
    setNotice(null)
    let overlay
    try {
      overlay = await drawOverlay()
      await saveCharacterizationReport({
        client: supabase,
        userId: session.user.id,
        file,
        overlayUrl: overlay,
        result,
        overlayStyle: styleId,
        flipped: result.mirrored,
        profile: { ...snapshotProfile(profile), overlay_style: styleId },
        provenance: result.provenance,
      })
      setSavedKey(reportKey)
      setNotice({ type: 'success', text: 'Report saved to your account.' })
    } catch (failure) {
      setNotice({ type: 'error', text: `Could not save report: ${failure.message || 'Please try again.'}` })
    } finally {
      if (overlay) URL.revokeObjectURL(overlay)
      setSaving(false)
    }
  }

  useEffect(() => {
    function onKeyDown(event) {
      if (reportsOpen || event.target.closest?.('[role="dialog"]')) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        if (!busy && !saving) chooseFile()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (reportsOpen) return <ReportsPage session={session} sessionLoading={sessionLoading} />

  const saveLabel = saving ? 'Saving…' : savedKey && savedKey === reportKey ? 'Saved' : 'Save report'

  return (
    <div className="app" onDragOver={(event) => { event.preventDefault(); if (!busy && !saving) setDragging(true) }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); openFile(event.dataTransfer.files[0]) }}>
      <header className="app-header">
        <a className="brand" href="#/">OptiSuite Web</a>
        <span className="file-name" title={file?.name}>{file?.name}</span>
        <input ref={fileInputRef} className="visually-hidden" type="file" tabIndex={-1} aria-label="Image file" accept="image/*,.tif,.tiff" onChange={(event) => { openFile(event.target.files?.[0]); event.target.value = '' }} />
        {result && <select className="button" aria-label="Export" value="" onChange={(event) => exportAs(event.target.value)}>
          <option value="" disabled hidden>Export</option>
          <option value="overlay">Image with overlay (PNG)</option>
          <option value="json">Results (JSON)</option>
        </select>}
        {session?.user && file && <button type="button" className="button" onClick={saveReport} disabled={!result?.best || !profile || saving || savedKey === reportKey} title={profile ? undefined : 'Choose a microscope under Setup first'}>{saveLabel}</button>}
        {session?.user && <a className="button" href="#/reports">My reports</a>}
        {file && <button type="button" className="button primary" onClick={chooseFile} disabled={busy || saving} title="Ctrl+O">Open image</button>}
        <AccountControls session={session} sessionLoading={sessionLoading} signOutDisabled={saving} />
      </header>

      {!file ? <main className="start">
        <h1>Measure your microscope&apos;s resolution</h1>
        <p>Open an image of a USAF 1951 target to find the finest lines your microscope resolves. The image stays on your computer unless you save a report.</p>
        <button type="button" className="button primary" onClick={chooseFile}>Open an image</button>
        <span className="muted">or drop a PNG, TIFF or JPG anywhere</span>
      </main> : <main className={reading ? 'app-body' : 'app-body without-ladder'}>
        {picture ? (
          <Viewer ref={viewerRef} picture={picture} result={result} elements={elements} cutoff={cutoff / 100} limit={limit} selected={selected} onSelect={setSelected} onStep={step}
            line={line} onLine={setLine} pixelSize={result?.pixel_size_um} styleId={styleId} onStyle={changeStyle}>
            {busy && <div className="viewer-progress" role="status">{PROGRESS[phase]}</div>}
          </Viewer>
        ) : <section className="viewer viewer-empty">{busy ? <div className="viewer-progress" role="status">{PROGRESS[phase]}</div> : <p>Drop an image here, or use Open image.</p>}</section>}

        <aside className="panel" aria-label="Results">
          {phase === 'failed' && <section className="panel-section" role="alert">
            <h2>This image could not be read</h2>
            <p>{error.charAt(0).toUpperCase() + error.slice(1).replace(/\.$/, '')}.</p>
            <p className="muted">The reader needs a USAF 1951 target with several groups of bars in view and in focus.</p>
            <button type="button" className="button" onClick={() => measure(file, pixelSizeValid ? pixelSize : undefined)}>Try again</button>
          </section>}

          {busy && picture && <section className="panel-section"><h2>Measuring</h2><p className="muted">You can already look around the image.</p></section>}

          {result && <ResultPanel picture={picture} result={result} elements={elements} selected={selected} onStep={step} onGoTo={(element) => viewerRef.current?.goTo(element)} line={line} onClearLine={() => setLine(null)} />}

          <details className="panel-section" open={result?.warnings.length > 0 || undefined}>
            <summary>Setup</summary>
            <MicroscopeProfiles key={session?.user?.id || 'anonymous'} userId={session?.user?.id} selectedProfile={profile} onSelect={setProfile} disabled={saving} />
            <form className="pixel-size" onSubmit={(event) => { event.preventDefault(); if (!busy && !saving && pixelSizeValid) measure(file, pixelSize) }}>
              <label htmlFor="pixel-size">Pixel size in µm</label>
              <input id="pixel-size" inputMode="decimal" placeholder="Automatic" value={pixelSizeText} onChange={(event) => setPixelSizeText(event.target.value)} aria-invalid={!pixelSizeValid} aria-describedby="pixel-size-help" disabled={busy} />
              <button type="submit" className="button" disabled={busy || saving || !pixelSizeValid}>Measure again</button>
              <p id="pixel-size-help" className="muted">{pixelSizeValid ? 'Camera pixel size divided by the magnification. Only needed when the reader is unsure of the group.' : 'Enter a number between 0.001 and 1000, or leave it empty.'}</p>
            </form>
          </details>

          {result && <details className="panel-section">
            <summary>Run details</summary>
            <dl className="facts">
              <div><dt>Pixel size</dt><dd>{Number(result.pixel_size_um).toPrecision(4)} µm{result.pixel_size_given ? ', given' : ''}</dd></div>
              <div><dt>Image</dt><dd>{result.image.width} × {result.image.height}{result.mirrored ? ', mirrored' : ''}</dd></div>
              <div><dt>Bar sets matched</dt><dd>{result.bar_sets_matched}</dd></div>
              {result.exposure_corrected_bar_sets > 0 && result.limit_without_exposure_correction !== limit && <div><dt>Limit without overexposure correction</dt><dd>{result.limit_without_exposure_correction ?? 'none'}</dd></div>}
            </dl>
            {result.notes.length > 0 && <ul className="notes">{result.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
          </details>}
        </aside>

        {reading && elements.length > 0 && <Ladder picture={picture} result={reading} elements={elements} cutoff={cutoff / 100} onCutoff={moveCutoff} selected={selected} limit={limit} onSelect={select} disabled={saving} />}
      </main>}

      {dragging && <div className="drop-hint">Drop the image to measure it</div>}
      {notice && <div className={`notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}<button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}>×</button></div>}
    </div>
  )
}
