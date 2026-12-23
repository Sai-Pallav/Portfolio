import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { measure, sizesOf } from '../aboutLayout'

const DESKTOP = '(min-width: 768px)'
/** Milliseconds without a size change before measuring again. */
const RESIZE_DEBOUNCE = 150

/**
 * Owns the section height and copy fit. It runs before the first paint and does not need the wall,
 * so mounting the wall later never changes the layout of this or any other section.
 *
 * @param {{
 *   sectionRef: import('react').RefObject<HTMLElement | null>,
 *   contentRef: import('react').RefObject<HTMLDivElement | null>,
 *   introRef: import('react').RefObject<HTMLDivElement | null>,
 *   portraitRef: import('react').RefObject<HTMLElement | null>,
 *   scrubEnabled: boolean,
 *   config: ReturnType<typeof import('../aboutConfig').sanitizeAboutConfig>,
 * }} options
 */
export function useAboutLayout({ sectionRef, contentRef, introRef, portraitRef, scrubEnabled, config }) {
  /** The wall's scroll trigger, once it is mounted. */
  const triggerRef = useRef(/** @type {import('gsap/ScrollTrigger').ScrollTrigger | null} */(null))
  /** Progress shown before a resize, so the rebuilt timeline resumes from it. */
  const resizeProgressRef = useRef(/** @type {number | null} */(null))
  const geometryKey = useRef(/** @type {string | null} */(null))
  const measureNowRef = useRef(/** @type {(() => void) | null} */(null))
  const targetDesktopRef = useRef(config.style.targetDesktop)
  const targetMobileRef = useRef(config.style.targetMobile)
  const [layout, setLayout] = useState(/** @type {import('../aboutLayout').WallLayout | null} */(null))

  // Before the effect below: on mount there is nothing to update yet, so it measures only once.
  useLayoutEffect(() => {
    targetDesktopRef.current = config.style.targetDesktop
    targetMobileRef.current = config.style.targetMobile
    measureNowRef.current?.()
  }, [config.image.scale, config.image.x, config.image.y, config.style.targetDesktop, config.style.targetMobile])

  useLayoutEffect(() => {
    const section = sectionRef.current
    const content = contentRef.current
    const figure = portraitRef.current
    const intro = introRef.current
    if (!section || !content || !figure || !intro) return

    const media = gsap.matchMedia()
    media.add({ desktop: DESKTOP, any: 'all' }, ({ conditions }) => {
      const desktop = Boolean(conditions?.desktop)
      let timer = 0
      let measured = /** @type {number[]} */ ([])
      const nodes = [section, content, figure, intro]
      const update = () => {
        const next = measure(section, content, figure, intro, desktop, scrubEnabled, targetDesktopRef.current, targetMobileRef.current)
        if (next.size <= 0) return
        measured = next.measured
        if (next.key === geometryKey.current) {
          triggerRef.current?.refresh()
          return
        }
        resizeProgressRef.current = triggerRef.current?.animation?.totalProgress() ?? null
        geometryKey.current = next.key
        setLayout(next)
      }
      measureNowRef.current = update
      // The first delivery of the observer and the sizes a measurement itself sets end here.
      const updateIfChanged = () => {
        if (sizesOf(nodes).some((value, i) => !(Math.abs(value - measured[i]) < 0.5))) update()
      }
      const scheduleMeasure = () => {
        window.clearTimeout(timer)
        if (geometryKey.current === null) update()
        else timer = window.setTimeout(updateIfChanged, RESIZE_DEBOUNCE)
      }
      const observer = new ResizeObserver(scheduleMeasure)
      nodes.forEach((node) => observer.observe(node))
      // The viewport height and pixel ratio can change without resizing any of the elements.
      window.addEventListener('resize', scheduleMeasure, { passive: true })
      scheduleMeasure()
      return () => {
        measureNowRef.current = null
        window.removeEventListener('resize', scheduleMeasure)
        observer.disconnect()
        window.clearTimeout(timer)
      }
    })
    return () => {
      media.revert()
      // The height goes with the styles below, so a replayed effect has to measure at once.
      geometryKey.current = null
      section.style.removeProperty('--about-section-height')
      section.style.removeProperty('--about-fit')
      section.style.removeProperty('--light-at')
      section.style.removeProperty('--light-size')
      section.style.removeProperty('scroll-margin-top')
    }
  }, [contentRef, introRef, portraitRef, scrubEnabled, sectionRef])

  return { layout, triggerRef, resizeProgressRef }
}
