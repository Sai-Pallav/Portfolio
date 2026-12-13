import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { WebGLRenderer } from 'three'

const CONTEXT_OPTIONS = {
  alpha: true,
  antialias: true,
  depth: false,
  stencil: false,
  powerPreference: 'high-performance',
}
const IDLE_SESSION = { status: 'idle', canvasKey: 0 }

export function probeWebGLSupport() {
  try {
    const canvas = document.createElement('canvas')
    for (const name of ['webgl2', 'webgl', 'experimental-webgl']) {
      const context = canvas.getContext(name, CONTEXT_OPTIONS)
      if (context) {
        context.getExtension('WEBGL_lose_context')?.loseContext()
        return true
      }
    }
  } catch {
    // Browser privacy settings can block context creation altogether.
  }
  return false
}

// Share only the initial check within a commit (including StrictMode replay).
// Later mounts and explicit retries must be able to observe a changed device.
let mountSupport
function probeOnMount() {
  if (mountSupport === undefined) {
    mountSupport = probeWebGLSupport()
    queueMicrotask(() => { mountSupport = undefined })
  }
  return mountSupport
}

function releaseContext(context) {
  try {
    if (context && !context.isContextLost()) {
      context.getExtension('WEBGL_lose_context')?.loseContext()
    }
  } catch {
    // An interrupted initialization can also make extension access unavailable.
  }
}

// R3F 9.6.1 awaits gl() without a rejection handler. Returning null would
// invoke its default constructor again. Finish configuration with an empty
// root so onCreated can report failure and R3F can dispose the root normally.
function failedRenderer(canvas, error) {
  return {
    domElement: canvas,
    initError: error,
    setPixelRatio() {},
    setSize() {},
    render() {},
  }
}

/**
 * Owns one independent canvas generation, including its detached restore target.
 * @param {{enabled?: boolean, label: string}} options
 * @returns {{
 *   status: 'idle' | 'ready' | 'unsupported' | 'init-failed' | 'context-lost',
 *   canRenderCanvas: boolean, isFallbackActive: boolean, canvasKey: number,
 *   createRenderer: Function, handleCanvasCreated: Function,
 *   handleBoundaryError: Function, handleRendererInitError: Function, retry: () => void
 * }}
 */
export function useContactWebGL({ enabled = true, label }) {
  const [session, setSession] = useState(IDLE_SESSION)
  const { status, canvasKey } = enabled ? session : IDLE_SESSION
  const isMountedRef = useRef(false)
  const generationRef = useRef(0)
  const canvasElementRef = useRef(null)
  const pendingRendererRef = useRef(null)
  const cleanupRef = useRef(null)

  const detach = useCallback(() => {
    cleanupRef.current?.()
    pendingRendererRef.current?.dispose()
    pendingRendererRef.current = null
    cleanupRef.current = null
    canvasElementRef.current = null
  }, [])

  const start = useCallback((supported) => {
    generationRef.current += 1
    detach()
    setSession({
      canvasKey: generationRef.current,
      status: supported ? 'idle' : 'unsupported',
    })
  }, [detach])

  useLayoutEffect(() => {
    isMountedRef.current = true
    if (enabled) start(probeOnMount())
    return () => {
      // Invalidate the owner before R3F's delayed forceContextLoss().
      isMountedRef.current = false
      generationRef.current += 1
      detach()
    }
  }, [enabled, start, detach])

  const isCurrent = useCallback(() => (
    enabled && isMountedRef.current && generationRef.current === canvasKey
  ), [enabled, canvasKey])

  const retry = useCallback(() => {
    if (isCurrent()) start(probeWebGLSupport())
  }, [isCurrent, start])

  const handleRendererInitError = useCallback(() => {
    if (!isCurrent()) return
    detach()
    setSession({ canvasKey, status: 'init-failed' })
  }, [canvasKey, detach, isCurrent])

  const createRenderer = useCallback(({ canvas, ...defaults }) => {
    let context
    try {
      if (!isCurrent()) throw new Error(`Retired ${label} canvas`)
      canvasElementRef.current = canvas
      // Three requires WebGL2. Check the actual canvas too, since allocation
      // can still fail after a successful probe (for example, a context limit).
      context = canvas.getContext('webgl2', CONTEXT_OPTIONS)
      if (!context) throw new Error(`WebGL2 unavailable for ${label}`)
      const renderer = new WebGLRenderer({ ...defaults, ...CONTEXT_OPTIONS, canvas, context })
      // The component may unmount while configure() is awaiting this factory.
      pendingRendererRef.current = renderer
      return renderer
    } catch (error) {
      releaseContext(context)
      return failedRenderer(canvas, error)
    }
  }, [isCurrent, label])

  const handleCanvasCreated = useCallback(({ gl }) => {
    const canvas = gl.domElement
    const ownsCanvas = () => isCurrent() && canvasElementRef.current === canvas
    if (!ownsCanvas()) return
    if ('initError' in gl) {
      handleRendererInitError(gl.initError)
      return
    }

    if (pendingRendererRef.current !== gl) return
    pendingRendererRef.current = null
    let lost = false
    const onLost = (event) => {
      if (!ownsCanvas() || lost) return
      event?.preventDefault()
      lost = true
      // Retire Three's own restore listener. This renderer will not be reused.
      canvas.removeEventListener('webglcontextlost', onLost)
      gl.dispose()
      setSession({ canvasKey, status: 'context-lost' })
    }
    const onRestored = () => {
      // The lost Canvas subtree has unmounted. Recreate it with a fresh root.
      if (!lost || !ownsCanvas()) return
      releaseContext(gl.getContext())
      retry()
    }

    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    cleanupRef.current = () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      if (!lost) gl.dispose()
    }
    if (gl.getContext().isContextLost()) {
      onLost()
      return
    }
    setSession({ canvasKey, status: 'ready' })
  }, [canvasKey, handleRendererInitError, isCurrent, retry])

  return {
    status,
    canRenderCanvas: enabled && (status === 'idle' || status === 'ready'),
    isFallbackActive: status === 'unsupported' || status === 'init-failed' || status === 'context-lost',
    canvasKey,
    createRenderer,
    handleCanvasCreated,
    handleBoundaryError: handleRendererInitError,
    handleRendererInitError,
    retry,
  }
}
