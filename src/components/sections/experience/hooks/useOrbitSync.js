import { useEffect, useRef } from 'react'

/**
 * Keeps the orbital parent (`orbit-cw`) and counter-rotating node wrappers (`orbit-ccw`)
 * synchronized via the Web Animations API across selection, off-screen viewport pausing,
 * reduced-motion, and tab visibility changes.
 * Defers all WAAPI tree queries until the orbit is first activated in the viewport.
 *
 * @param {import('react').RefObject<HTMLDivElement | null>} orbitContainerRef
 * @param {boolean} isPaused
 * @param {boolean} [enabled=true]
 */
export function useOrbitSync(orbitContainerRef, isPaused, enabled = true) {
  const hasActivatedRef = useRef(false)

  useEffect(() => {
    if (!enabled) {
      hasActivatedRef.current = false
      return undefined
    }
    if (isPaused && !hasActivatedRef.current) return undefined

    if (!isPaused) {
      hasActivatedRef.current = true
    }

    const syncAndControlAnimations = () => {
      const container = orbitContainerRef.current
      if (!container) return

      const anims = container.getAnimations({ subtree: true })
      const parentAnim = anims.find(a => a.animationName === 'orbit-cw')
      const nodeAnims = anims.filter(a => a.animationName === 'orbit-ccw')

      if (parentAnim) {
        if (isPaused) {
          // Pause parent and all node animations
          parentAnim.pause()
          nodeAnims.forEach(nAnim => {
            nAnim.pause()
            nAnim.currentTime = parentAnim.currentTime
          })
        } else {
          // Play parent and all node animations
          parentAnim.play()
          nodeAnims.forEach(nAnim => {
            nAnim.play()
            if (parentAnim.startTime !== null) {
              nAnim.startTime = parentAnim.startTime
            } else {
              nAnim.currentTime = parentAnim.currentTime
            }
          })
        }
      }
    }

    // Run immediately and after a short timeout to catch mounting animations
    syncAndControlAnimations()
    const timer = setTimeout(syncAndControlAnimations, 50)

    // Synchronize when tab becomes visible (browser may throttle backgrounded animations differently)
    const handleVisibilityChange = () => {
      if (!hasActivatedRef.current || isPaused || document.hidden) return
      syncAndControlAnimations()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [orbitContainerRef, isPaused, enabled])
}
