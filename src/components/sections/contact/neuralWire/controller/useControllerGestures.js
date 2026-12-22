import { useLayoutEffect, useRef, useState } from 'react'
import { clampPositionToViewport } from './controllerSchema'

const DEFAULT_SIZE = { width: 390, height: null }
const ARROWS = {
  ArrowLeft: [-10, 0], ArrowRight: [10, 0],
  ArrowUp: [0, -10], ArrowDown: [0, 10],
}

function resizeFrom(rect, dw, dh) {
  const maxWidth = Math.min(620, window.innerWidth * 0.92, window.innerWidth - rect.left - 12)
  const maxHeight = Math.min(window.innerHeight - 32, window.innerHeight - rect.top - 12)
  return {
    width: Math.max(300, Math.min(maxWidth, rect.width + dw)),
    height: Math.max(280, Math.min(maxHeight, rect.height + dh)),
  }
}

export function useControllerGestures(rootRef, isInView, isExpanded) {
  const [position, setPosition] = useState(null)
  const [size, setSize] = useState(DEFAULT_SIZE)
  const cleanupRef = useRef(null)
  const pillTimer = useRef(null)
  const pillMoved = useRef(false)
  const floating = position !== null

  function cancelGesture() {
    cleanupRef.current?.()
    clearTimeout(pillTimer.current)
    pillTimer.current = null
    pillMoved.current = false
  }

  useLayoutEffect(() => cancelGesture, [isExpanded, isInView])

  // Only the initiating pointer can move or finish the current gesture.
  function startGesture(event, onMove, onRelease) {
    if (!isInView || event.button !== 0) return
    cancelGesture()
    const { pointerId, clientX, clientY } = event
    const move = (e) => {
      if (e.pointerId === pointerId) onMove(e.clientX - clientX, e.clientY - clientY)
    }
    const end = (e) => {
      if (e.pointerId !== pointerId) return
      if (e.type === 'pointercancel') return cancelGesture()
      cleanup()
      onRelease?.()
    }
    function cleanup() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('blur', cancelGesture)
      document.removeEventListener('visibilitychange', cancelGesture)
      cleanupRef.current = null
    }
    cleanupRef.current = cleanup
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('blur', cancelGesture)
    document.addEventListener('visibilitychange', cancelGesture)
  }

  // Re-clamp when switching between the pill and the panel, opening a
  // scrubber, changing tabs, or shrinking the viewport.
  useLayoutEffect(() => {
    if (!floating || !isInView) return
    const root = rootRef.current
    const clamp = () => {
      const { width, height } = root.getBoundingClientRect()
      setPosition(prev => {
        if (!prev) return null
        const next = clampPositionToViewport(prev.x, prev.y, width, height)
        return next.x === prev.x && next.y === prev.y ? prev : next
      })
    }
    clamp()
    const observer = new ResizeObserver(clamp)
    observer.observe(root)
    window.addEventListener('resize', clamp)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', clamp)
    }
  }, [rootRef, floating, isExpanded, isInView])

  function nudgePosition(dx, dy, rect = rootRef.current.getBoundingClientRect()) {
    setPosition(clampPositionToViewport(rect.left + dx, rect.top + dy, rect.width, rect.height))
  }

  function nudgeSize(dw, dh, rect = rootRef.current.getBoundingClientRect()) {
    setPosition({ x: rect.left, y: rect.top })
    setSize(resizeFrom(rect, dw, dh))
  }

  function resetBounds() {
    cancelGesture()
    setPosition(null)
    setSize(DEFAULT_SIZE)
  }

  function handleKey(event, nudge) {
    if (event.key === 'Home') {
      event.preventDefault()
      resetBounds()
    } else if (Object.hasOwn(ARROWS, event.key)) {
      event.preventDefault()
      cancelGesture()
      nudge(...ARROWS[event.key])
    }
  }

  function startMove(event) {
    const rect = rootRef.current.getBoundingClientRect()
    startGesture(event, (dx, dy) => {
      if (!isExpanded && !pillMoved.current) {
        if (Math.hypot(dx, dy) <= 4) return
        pillMoved.current = true
      }
      nudgePosition(dx, dy, rect)
    }, () => {
      // Ignore the click dispatched immediately after a completed pill drag.
      if (pillMoved.current) {
        pillTimer.current = setTimeout(() => {
          pillMoved.current = false
          pillTimer.current = null
        }, 0)
      }
    })
  }

  function startResize(event) {
    const rect = rootRef.current.getBoundingClientRect()
    startGesture(event, (dw, dh) => nudgeSize(dw, dh, rect))
  }

  return {
    position, size, startGesture, nudgePosition, nudgeSize, resetBounds,
    dock: () => setPosition(null),
    resetSize: () => setSize(DEFAULT_SIZE),
    shouldExpand: event => event.detail === 0 || !pillMoved.current,
    moveHandle: {
      'data-custom-cursor-ignore': true,
      style: { touchAction: 'none' },
      onPointerDown: startMove,
      onKeyDown: event => handleKey(event, nudgePosition),
    },
    resizeHandle: {
      'data-custom-cursor-ignore': true,
      style: { touchAction: 'none' },
      onPointerDown: startResize,
      onKeyDown: event => handleKey(event, nudgeSize),
    },
  }
}
