import { useCallback, useEffect, useRef, useState } from 'react'
import { useShellReducedMotion } from '../../../../../hooks/useShellReducedMotion'

export default function HorizontalScrollContainer({ children, className, startGesture, activeTab }) {
  const prefersReducedMotion = useShellReducedMotion()
  const behavior = prefersReducedMotion ? 'auto' : 'smooth'
  const moved = useRef(false)
  const scrollRef = useRef(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  useEffect(() => {
    if (!activeTab) return
    const button = scrollRef.current.querySelector('[aria-selected="true"]')
    button?.scrollIntoView({ behavior, inline: 'center', block: 'nearest' })
  }, [activeTab, behavior])

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4)
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    updateScrollState()
    el.addEventListener('scroll', updateScrollState, { passive: true })
    window.addEventListener('resize', updateScrollState)

    const mo = new MutationObserver(updateScrollState)
    mo.observe(el, { childList: true, subtree: true })

    let ro = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollState)
      ro.observe(el)
    }

    return () => {
      el.removeEventListener('scroll', updateScrollState)
      window.removeEventListener('resize', updateScrollState)
      mo.disconnect()
      ro?.disconnect()
    }
  }, [updateScrollState])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const handleWheel = (e) => {
      e.stopPropagation()
      e.preventDefault()
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      el.scrollLeft += delta
      updateScrollState()
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [updateScrollState])

  function handlePointerDown(event) {
    const el = scrollRef.current
    const start = el.scrollLeft
    moved.current = false
    startGesture(event, dx => {
      if (Math.abs(dx) > 3) moved.current = true
      el.scrollLeft = start - dx
      updateScrollState()
    })
  }

  function handleClickCapture(event) {
    if (moved.current && event.detail !== 0) {
      event.stopPropagation()
      event.preventDefault()
      moved.current = false
    }
  }

  const scrollByDelta = (dx) => {
    scrollRef.current?.scrollBy({ left: dx, behavior })
  }

  return (
    <div className="relative wf-scroll-arrows w-full overflow-hidden">
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByDelta(-140)}
          className="absolute left-0 top-0 bottom-0 z-20 w-6 flex items-center justify-center bg-gradient-to-r from-neutral-950 via-neutral-950/90 to-transparent wf-accent-text hover:text-white font-bold text-sm transition-all"
          aria-label="Scroll left"
          title="Scroll left"
        >
          ‹
        </button>
      )}

      <div
        ref={scrollRef}
        onPointerDown={handlePointerDown}
        onClickCapture={handleClickCapture}
        data-scroll-x="true"
        role={activeTab ? 'tablist' : 'group'}
        aria-label={activeTab ? 'Wireframe parameter categories' : 'Quick presets'}
        style={{ touchAction: 'none' }}
        className={`wf-scroll-x overflow-x-auto cursor-grab active:cursor-grabbing select-none ${className}`}
      >
        {children}
      </div>

      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByDelta(140)}
          className="absolute right-0 top-0 bottom-0 z-20 w-6 flex items-center justify-center bg-gradient-to-l from-neutral-950 via-neutral-950/90 to-transparent wf-accent-text hover:text-white font-bold text-sm transition-all"
          aria-label="Scroll right"
          title="Scroll right"
        >
          ›
        </button>
      )}
    </div>
  )
}
