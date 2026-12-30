// The USAF registration reader, running in the browser: Pyodide (Python compiled to WebAssembly) with the
// repository's own Python files. Nothing is uploaded; the image never leaves this worker.
import adapterSource from './web_adapter.py?raw'
import readerSource from '../../../../USAF_registration_method/usaf_registration_reader.py?raw'
import exposureSource from '../../../../USAF_registration_method/usaf_exposure.py?raw'
import digitsSource from '../../../../USAF_matched_filter_reader/group_digits.py?raw'
import targetSource from '../../../../USAF_matched_filter_reader/generate_usaf_target.py?raw'
import templateJson from '../../../../USAF_registration_method/USAF1951_G2-G7_0.5um_px.json?raw'
import templateUrl from '../../../../USAF_registration_method/USAF1951_G2-G7_0.5um_px.png?url'

const PYODIDE_VERSION = '314.0.8'
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`

let enginePromise

async function sha256(...parts) {
  const bytes = new Uint8Array(await new Blob(parts).arrayBuffer())
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function startEngine() {
  const { loadPyodide } = await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)
  const [python, template] = await Promise.all([
    loadPyodide({ indexURL: PYODIDE_URL, packages: ['numpy', 'scipy', 'opencv-python', 'pillow'] }),
    fetch(templateUrl).then((response) => {
      if (!response.ok) throw new Error('Could not load the USAF template')
      return response.arrayBuffer()
    }),
  ])
  // the reader looks for the digit reader in the folder next to its own, as in the repository
  const method = '/app/USAF_registration_method'
  const matched = '/app/USAF_matched_filter_reader'
  python.FS.mkdirTree(method)
  python.FS.mkdirTree(matched)
  python.FS.writeFile(`${method}/usaf_registration_reader.py`, readerSource)
  python.FS.writeFile(`${method}/usaf_exposure.py`, exposureSource)
  python.FS.writeFile(`${method}/web_adapter.py`, adapterSource)
  python.FS.writeFile(`${method}/USAF1951_G2-G7_0.5um_px.json`, templateJson)
  python.FS.writeFile(`${method}/USAF1951_G2-G7_0.5um_px.png`, new Uint8Array(template))
  python.FS.writeFile(`${matched}/group_digits.py`, digitsSource)
  python.FS.writeFile(`${matched}/generate_usaf_target.py`, targetSource)
  python.runPython(`import sys; sys.path[:0] = ['${method}', '${matched}']`)
  return {
    python,
    adapter: python.pyimport('web_adapter'),
    provenance: {
      method: 'USAF_registration_method',
      algorithm_sha256: await sha256(readerSource, exposureSource, digitsSource, targetSource, adapterSource),
      template_sha256: await sha256(template, templateJson),
      pyodide: PYODIDE_VERSION,
    },
  }
}

function engine() {
  enginePromise ??= startEngine().catch((error) => {
    enginePromise = undefined // e.g. offline: let the next try start over
    throw error
  })
  return enginePromise
}

// Runs one adapter function on a file and returns its tuple as a plain array.
function callWithFile({ python, adapter }, name, bytes, ...args) {
  const path = '/tmp/image'
  python.FS.writeFile(path, bytes)
  const fn = adapter[name]
  let output
  try {
    output = fn(path, ...args)
    return output.toJs()
  } finally {
    output?.destroy()
    fn.destroy()
    python.FS.unlink(path)
  }
}

// slice() gives the 16-bit numbers a buffer of their own, aligned and transferable
const toPicture = ([width, height, bytes, offset, step]) => ({ width, height, values: new Uint16Array(bytes.slice().buffer), offset, step })

// Python's traceback ends with "SomeError: message", which is the part worth showing.
function readableError(error) {
  const lines = String(error?.message || error).trim().split('\n')
  return lines[lines.length - 1].replace(/^\w*Error: /, '')
}

self.onmessage = async ({ data: { id, type, file, contrast, pixelSize } }) => {
  try {
    const ready = await engine()
    if (type === 'warmup') {
      self.postMessage({ id, done: true })
      return
    }
    self.postMessage({ id, phase: 'running' })
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (type === 'preview') {
      const picture = toPicture(callWithFile(ready, 'preview', bytes))
      self.postMessage({ id, done: true, value: picture }, [picture.values.buffer])
    } else {
      const [json, ...pixels] = callWithFile(ready, 'analyze', bytes, contrast, pixelSize ?? undefined)
      const result = { provenance: ready.provenance, ...JSON.parse(json) }
      const picture = toPicture(pixels)
      self.postMessage({ id, done: true, value: { result, picture } }, [picture.values.buffer])
    }
  } catch (error) {
    self.postMessage({ id, error: readableError(error) })
  }
}
