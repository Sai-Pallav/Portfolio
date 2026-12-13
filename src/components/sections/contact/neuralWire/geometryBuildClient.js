import { generateSideWireBuffers } from './generateWireGeometry.js'
import { getGeometryMath } from './geometryTransfer.js'
import { generateMergedNeuralFieldBuffers } from './neuralFieldGeometry.js'

let nextId = 0
let consumers = 0
let worker = null
let disabled = false
// One worker executes one request. Each owner (left, right, merged) has at
// most one replaceable snapshot waiting on the main thread.
let inFlight = null
const pendingLatest = new Map()

export function isGeometryBuildPending() {
  return inFlight !== null || pendingLatest.size > 0
}

function stopWorker() {
  if (worker) {
    worker.onmessage = worker.onerror = null
    worker.removeEventListener('messageerror', failWorker)
    worker.terminate()
    worker = null
  }
  inFlight = null
}

function finish(job, payload) {
  job.signal?.removeEventListener('abort', job.abort)
  job.resolve(payload)
}

/** Keep the in-flight ticket until its reply arrives, even when superseded. */
export function cancel(requestId) {
  if (inFlight && inFlight.requestId === requestId && !inFlight.cancelled) {
    inFlight.cancelled = true
    finish(inFlight, null)
    return
  }
  for (const [slot, job] of pendingLatest) {
    if (job.requestId === requestId) {
      pendingLatest.delete(slot)
      finish(job, null)
      return
    }
  }
}

function failWorker(event) {
  event?.preventDefault()
  disabled = true
  if (inFlight && !inFlight.cancelled) pendingLatest.set(inFlight.slotKey, inFlight)
  stopWorker()
  queueMicrotask(dispatch)
}

function receive({ data }) {
  if (!inFlight) return
  // A corrupt reply cannot complete the active ticket. Recover through the
  // same path as messageerror, retaining the latest request for each owner.
  if (!Number.isSafeInteger(data?.requestId)) {
    failWorker()
    return
  }
  if (data.requestId !== inFlight.requestId) return
  if (!data.ok || !data.payload) {
    failWorker()
    return
  }
  const job = inFlight
  inFlight = null
  if (!job.cancelled) finish(job, data.payload)
  dispatch()
}

function dispatch() {
  if (inFlight || !pendingLatest.size) return
  const job = pendingLatest.values().next().value
  pendingLatest.delete(job.slotKey)
  const { requestId, kind, params } = job
  if (disabled || typeof Worker === 'undefined') {
    const build = kind === 'build-side-wire' ? generateSideWireBuffers : generateMergedNeuralFieldBuffers
    finish(job, build(params, getGeometryMath()))
    queueMicrotask(dispatch)
    return
  }
  inFlight = job
  try {
    if (!worker) {
      worker = new Worker(new URL('./neuralGeometry.worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = receive
      worker.onerror = failWorker
      // Chromium dispatches this event even without an onmessageerror property.
      worker.addEventListener('messageerror', failWorker)
    }
    worker.postMessage({ requestId, kind, params })
  } catch {
    failWorker()
  }
}

function request(kind, params, slotKey, signal) {
  if (signal?.aborted) return Promise.resolve(null)
  if (inFlight?.slotKey === slotKey) cancel(inFlight.requestId)
  const previous = pendingLatest.get(slotKey)
  if (previous) finish(previous, null)
  const requestId = ++nextId
  return new Promise(resolve => {
    const abort = () => cancel(requestId)
    pendingLatest.set(slotKey, { requestId, kind, params, slotKey, signal, abort, resolve })
    signal?.addEventListener('abort', abort, { once: true })
    // StrictMode can release/reacquire before the first worker is constructed.
    queueMicrotask(dispatch)
  })
}

export function buildSideWireAsync(params, { signal, slotKey = `side-wire:${params.side}` } = {}) {
  return request('build-side-wire', params, slotKey, signal)
}

export function buildMergedNeuralFieldAsync(params, { signal, slotKey = 'neural-field:merged' } = {}) {
  return request('build-merged-neural-field', params, slotKey, signal)
}

/** One lease per mounted geometry consumer, independent of config changes. */
export function acquireGeometryWorkerClient() {
  consumers++
  return { buildSideWireAsync, buildMergedNeuralFieldAsync, cancel }
}

export function releaseGeometryWorkerClient() {
  if (!consumers || --consumers) return
  if (inFlight) cancel(inFlight.requestId)
  for (const job of pendingLatest.values()) finish(job, null)
  pendingLatest.clear()
  stopWorker()
}
