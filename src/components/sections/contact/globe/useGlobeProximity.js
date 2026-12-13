import { useLayoutEffect, useRef } from 'react'
import { SCENE_CONFIG } from './globeConfig'

/** The entrance scales around the center, so the document-space center is
 * stable while scrolling. Only size/layout changes require a fresh rectangle. */
export function useGlobeProximity(containerRef, isActive) {
  const distanceFactor = useRef(1.0)

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!isActive || !container) return

    const { maxDistance, minDistance, minFactor } = SCENE_CONFIG.proximity
    let frame = null
    let dirty = true
    let centerX, centerY, clientX, clientY

    function update() {
      frame = null
      const { scrollX, scrollY } = window
      if (dirty) {
        const bounds = container.getBoundingClientRect()
        centerX = bounds.left + bounds.width / 2 + scrollX
        centerY = bounds.top + bounds.height / 2 + scrollY
        dirty = false
      }
      const dx = clientX + scrollX - centerX
      const dy = clientY + scrollY - centerY
      const distance = Math.sqrt(dx * dx + dy * dy)
      const t = Math.max(0, Math.min(1, (distance - minDistance) / (maxDistance - minDistance)))
      distanceFactor.current = minFactor + t * t * (3 - 2 * t) * (1 - minFactor)
    }

    function schedule() {
      if (clientX !== undefined && frame === null) frame = requestAnimationFrame(update)
    }

    function invalidate() {
      dirty = true
      schedule()
    }

    function move(event) {
      clientX = event.clientX
      clientY = event.clientY
      schedule()
    }

    const observer = new ResizeObserver(invalidate)
    observer.observe(container)
    // Responsive sections above Contact can reflow after the viewport resize
    // without changing the globe's own dimensions.
    observer.observe(document.body)
    window.addEventListener('resize', invalidate, { passive: true })
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('mousemove', move, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', invalidate)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('mousemove', move)
      if (frame !== null) cancelAnimationFrame(frame)
      distanceFactor.current = 1.0
    }
  }, [containerRef, isActive])

  return distanceFactor
}
