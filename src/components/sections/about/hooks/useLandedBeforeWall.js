import { useEffect, useState } from 'react'

/**
 * True once the visitor has scrolled to where the reveal ends while the wall is still loading. The
 * copy and portrait are then shown settled, so a slow connection never lands on an empty section.
 *
 * @param {import('react').RefObject<HTMLElement | null>} sectionRef
 * @param {boolean} waiting
 * @param {boolean} desktop
 */
export function useLandedBeforeWall(sectionRef, waiting, desktop) {
  const [landed, setLanded] = useState(false)

  useEffect(() => {
    const section = sectionRef.current
    if (!waiting || landed || !section) return undefined
    // The same end positions as the wall's ScrollTrigger in AboutTileWall: the section's top at the top
    // of the screen, or on mobile its bottom 5% below the screen. The far margins keep the section
    // on the right side of the line however far a jump goes.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting === desktop) setLanded(true)
      },
      { rootMargin: desktop ? '100000px 0px -99.8% 0px' : '-105% 0px 100000px 0px' },
    )
    observer.observe(section)
    return () => observer.disconnect()
  }, [desktop, landed, sectionRef, waiting])

  return waiting && landed
}
