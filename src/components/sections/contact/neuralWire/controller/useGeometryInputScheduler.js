import { createContext, useLayoutEffect, useMemo } from 'react'
import { flushSync } from 'react-dom'
import { getGeometryCacheKey } from '../generateWireGeometry'
import { buildNeuralTransformInput } from '../neuralFieldGeometry'
import { isGeometryBuildPending } from '../geometryBuildClient'

// One linked amplitude preview rebuilds three geometries. Show the first
// preview next frame, then give each completed preview time on screen.
const PREVIEW_HOLD_MS = 250

export const GeometryInputContext = createContext(null)

/**
 * The wire key includes the shared neural wave profile. Add the field's
 * transform keys, leaving wireOpacity, glowIntensity, nodeScale and speeds out.
 * Derive this once from a complete config, never in a range input handler.
 */
function geometryKeys(defaults) {
  return new Set([
    ...Object.keys(JSON.parse(getGeometryCacheKey('left', defaults)).config),
    ...Object.keys(JSON.parse(buildNeuralTransformInput(defaults))),
  ])
}

/**
 * Keep one draft per edited key for the active side selection. Let a preview
 * finish before replacing it, otherwise continuous input can starve the field.
 * Explicit actions bypass backpressure. flush returns the same patch for
 * commands that must read it before React publishes the new context.
 */
export function useGeometryInputScheduler(commit, defaults) {
  const keys = useMemo(() => geometryKeys(defaults), [defaults])
  const scheduler = useMemo(() => {
    let frame = null
    let nextPreview = 0
    let patch = null
    const drafts = new Set()

    function cancel() {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
      window.removeEventListener('pointerup', flush, true)
      window.removeEventListener('pointercancel', flush, true)
      window.removeEventListener('blur', flush)
      patch = null
      drafts.clear()
    }

    function flush() {
      nextPreview = 0
      if (!patch) return null
      const latest = patch
      for (const clearDraft of drafts) clearDraft(null)
      cancel()
      commit(latest)
      return latest
    }

    function preview(now) {
      frame = null
      const busy = isGeometryBuildPending()
      if (busy && nextPreview) nextPreview = now + PREVIEW_HOLD_MS
      if (busy || now < nextPreview) {
        frame = requestAnimationFrame(preview)
        return
      }
      // Publish the cleared thumbs and their new values together before the
      // next input or save event can observe a partially applied preview.
      flushSync(flush)
      nextPreview = performance.now() + PREVIEW_HOLD_MS
    }

    function schedule(key, value, setDraft) {
      setDraft(value)
      drafts.add(setDraft)
      if (!patch) {
        // Pointer capture can be lost before the range receives the last event.
        // Listen only while there is something to commit.
        window.addEventListener('pointerup', flush, true)
        window.addEventListener('pointercancel', flush, true)
        window.addEventListener('blur', flush)
        patch = {}
      }
      patch[key] = value
      if (frame === null) frame = requestAnimationFrame(preview)
    }

    function release(setDraft) {
      // A tab switch can remove the input without dispatching blur. The
      // provider survives that switch, so publish the patch without updating
      // the departing slider. Provider teardown itself cancels the scheduler.
      if (drafts.delete(setDraft)) flush()
    }

    return { keys, schedule, flush, release, cancel }
  }, [commit, keys])

  useLayoutEffect(() => scheduler.cancel, [scheduler])
  return scheduler
}
