import { useRef, useCallback } from 'react'

export const CURSOR_TEXT_DIAMETER = 80
const FOLLOW_SPEED = 26
const REFERENCE_FRAME = 1 / 60
const MAX_FRAME_DELTA = 0.05
const SETTLE_DISTANCE_SQUARED = 0.05 ** 2

export function useCursorAnimation() {
  const state = useRef({
    targetX: -200,
    targetY: -200,
    x: -200,
    y: -200,
    snapped: false,
    lastFrameTime: null,
    frameInterval: REFERENCE_FRAME,
    isIdle: true,
  })

  const subscribeCursorPosition = useCallback(() => {
    const eventName = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove'
    const updateTarget = (e) => {
      if (e.pointerType !== 'mouse') return
      state.current.targetX = e.clientX
      state.current.targetY = e.clientY
    }
    window.addEventListener(eventName, updateTarget, { passive: true })
    return () => window.removeEventListener(eventName, updateTarget)
  }, [])

  const resetCursor = useCallback(() => {
    const s = state.current
    s.snapped = false
    s.lastFrameTime = null
  }, [])

  const animate = useCallback((timestamp) => {
    const s = state.current
    const elapsed = s.lastFrameTime === null ? s.frameInterval : (timestamp - s.lastFrameTime) / 1000
    const dt = Math.min(MAX_FRAME_DELTA, Math.max(0, elapsed))
    if (elapsed > 0 && elapsed <= MAX_FRAME_DELTA) s.frameInterval = elapsed
    s.lastFrameTime = timestamp

    if (s.snapped) {
      const follow = 1 - Math.exp(-FOLLOW_SPEED * dt)
      s.x += (s.targetX - s.x) * follow
      s.y += (s.targetY - s.y) * follow
    }

    const dx = s.targetX - s.x
    const dy = s.targetY - s.y
    s.isIdle = !s.snapped || dx * dx + dy * dy <= SETTLE_DISTANCE_SQUARED
    if (s.isIdle) {
      s.x = s.targetX
      s.y = s.targetY
      s.snapped = true
      s.lastFrameTime = null
    }
    return s
  }, [])

  return {
    subscribeCursorPosition,
    resetCursor,
    animate,
  }
}
