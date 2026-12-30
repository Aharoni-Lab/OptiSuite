// Talks to worker.js, which runs the USAF reader in the background so the page stays responsive.
let worker
let nextId = 0
const pending = new Map()

function stop(message) {
  worker?.terminate()
  worker = undefined
  for (const { reject } of pending.values()) reject(new Error(message))
  pending.clear()
}

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    const request = pending.get(data.id)
    if (!request) return
    if (data.phase) {
      request.onPhase?.(data.phase)
      return
    }
    pending.delete(data.id)
    if (data.error) request.reject(new Error(data.error))
    else request.resolve(data.value)
  }
  // the worker itself failed (out of memory, for example): drop it, and start a new one on the next request
  worker.onerror = (event) => {
    event.preventDefault()
    stop(event.message || 'The analysis engine stopped')
  }
  return worker
}

function request(message, onPhase) {
  return new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject, onPhase })
    getWorker().postMessage({ id, ...message })
  })
}

/** Downloads and starts the engine ahead of the first analysis. */
export const warmUp = () => request({ type: 'warmup' })

/** The picture of a file the browser can't display (TIFF): { width, height, values, offset, step },
 *  where a pixel is offset + step * values[y * width + x]. */
export const previewImage = (file) => request({ type: 'preview', file })

/** Reads the target. Resolves to { result, picture }; onPhase('running') is called once the engine is up. */
export const analyzeImage = (file, { contrast, pixelSize }, onPhase) =>
  request({ type: 'analyze', file, contrast, pixelSize }, onPhase)
