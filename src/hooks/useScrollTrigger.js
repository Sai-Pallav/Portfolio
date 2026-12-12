import { useEffect, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { resolveElementById } from '@/utils/navigation'

gsap.registerPlugin(ScrollTrigger)

/**
 * Active-section tracker using GSAP ScrollTrigger.
 *
 * Creates one ScrollTrigger per section. The trigger fires when the
 * section's top edge crosses the viewport center (start: 'top center')
 * and deactivates when its bottom edge passes the center
 * (end: 'bottom center').
 *
 * This is more reliable than IntersectionObserver for scroll-driven
 * UIs because it integrates natively with Lenis via the shared
 * ScrollTrigger.update pipeline set up in SmoothScroll.
 */
export function useScrollTrigger(sectionIds) {
  const [activeSection, setActiveSection] = useState(sectionIds[0])

  useEffect(() => {
    const triggers = []
    const mountedEntries = sectionIds
      .map(id => ({ id, el: resolveElementById(id) }))
      .filter(entry => Boolean(entry.el))

    mountedEntries.forEach(({ id, el }, index) => {
      const next = mountedEntries[index + 1]
      const previous = mountedEntries[index - 1]
      const trigger = ScrollTrigger.create({
        trigger: el,
        start: 'top center',
        end: 'bottom center',
        onEnter: () => setActiveSection(id),
        onEnterBack: () => setActiveSection(id),
        onLeave: () => {
          if (next) setActiveSection(next.id)
        },
        onLeaveBack: () => {
          if (previous) setActiveSection(previous.id)
        },
      })

      triggers.push(trigger)
    })

    ScrollTrigger.refresh()

    return () => {
      triggers.forEach(trigger => trigger.kill())
    }
  }, [sectionIds])

  return sectionIds.includes(activeSection) ? activeSection : sectionIds[0]
}
