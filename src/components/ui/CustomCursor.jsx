import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { classifyCursorTarget, isCursorOverText, getPortraitRect, clearCursorCache, updateCursorScroll } from '@/utils/cursorColors'
import { CURSOR_TEXT_DIAMETER, useCursorAnimation } from '@/hooks/useCursorAnimation'

const CURSOR_MEDIA = '(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)'
const DEFAULT_DIAMETER = 16
const SIZE_DURATION = 0.9
const OPACITY_DURATION = 0.356

// Sample the previous exponential curves more densely at the start of each transition.
function exponentialEasing(rate, duration, fallback) {
  if (!CSS.supports('transition-timing-function', 'linear(0, 1)')) return fallback
  const segments = 48
  const stops = Array.from({ length: segments + 1 }, (_, i) => {
    const t = (i / segments) ** 2
    const progress = i === segments ? 1 : 1 - Math.exp(-rate * duration * t)
    return `${progress.toFixed(6)} ${(t * 100).toFixed(4)}%`
  })
  return `linear(${stops.join(', ')})`
}

function subscribeCursorAvailability(callback) {
  const media = window.matchMedia(CURSOR_MEDIA)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}

function getCursorAvailability() {
  return window.matchMedia(CURSOR_MEDIA).matches
}

function getServerCursorAvailability() {
  return false
}

/**
 * Custom cursor with foreground-colored circle + mix-blend-mode: difference.
 * For each pixel under the circle: result = |pixel − foreground|, which swaps
 * foreground and background exactly when only those two colors are present.
 * Transforms into the shape of hovered buttons and symbols.
 */
export function CustomCursor() {
  const enabled = useSyncExternalStore(subscribeCursorAvailability, getCursorAvailability, getServerCursorAvailability)
  const cursorRef = useRef(null)
  const artRef = useRef(null)
  const circleRef = useRef(null)
  const portalWrapperRef = useRef(null)
  const portalImgRef = useRef(null)
  const { subscribeCursorPosition, resetCursor, animate } = useCursorAnimation()

  useEffect(() => {
    if (!enabled) return undefined

    const cursor = cursorRef.current
    const art = artRef.current
    const circle = circleRef.current
    if (!cursor || !art || !circle) return undefined
    const cursorStyle = cursor.style
    const artStyle = art.style
    const circleStyle = circle.style
    const wrapperStyle = portalWrapperRef.current?.style
    const img = portalImgRef.current
    const sizeEasing = exponentialEasing(-60 * Math.log1p(-0.14), SIZE_DURATION, 'cubic-bezier(.12, .8, .24, 1)')
    const opacityEasing = exponentialEasing(-60 * Math.log1p(-0.22), OPACITY_DURATION, 'cubic-bezier(.19, .8, .28, 1)')
    const sizeTransition = `${SIZE_DURATION}s ${sizeEasing}`
    const fadeTransition = `opacity ${OPACITY_DURATION}s ${opacityEasing} -${1 / 60}s`

    const styleEl = document.createElement('style')
    styleEl.id = 'custom-cursor-hide-native'
    styleEl.textContent =
      'html.custom-cursor-active, html.custom-cursor-active * { cursor: none !important; }'
    document.head.appendChild(styleEl)

    let rafId = null
    let customCursorVisible = false
    let pendingHover = null
    let lastTarget = null
    let hoverTarget = null
    let renderedX
    let renderedY
    let diameter = DEFAULT_DIAMETER
    let portraitRect = null
    let imgX
    let imgY

    const startTick = () => {
      if (rafId === null) rafId = requestAnimationFrame(tick)
    }

    const restoreNativeCursor = () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      rafId = null
      pendingHover = null
      if (customCursorVisible) {
        document.documentElement.classList.remove('custom-cursor-active')
        artStyle.transition = 'none'
        artStyle.opacity = '0'
        circleStyle.transition = 'none'
        circleStyle.transform = `scale(${DEFAULT_DIAMETER / CURSOR_TEXT_DIAMETER})`
        if (wrapperStyle) {
          wrapperStyle.transition = 'none'
          wrapperStyle.clipPath = `circle(${DEFAULT_DIAMETER / 2}px)`
        }
        diameter = DEFAULT_DIAMETER
        customCursorVisible = false
      }
      resetCursor()
    }

    const setTarget = (target) => {
      if (target !== lastTarget) {
        lastTarget = target
        hoverTarget = classifyCursorTarget(target)
      }
      return hoverTarget
    }

    const onPointerMove = (e) => {
      if (e.pointerType !== 'mouse' || !(e.target instanceof Element) || (e.target === lastTarget && !hoverTarget)) {
        restoreNativeCursor()
        return
      }

      pendingHover = e
      startTick()
    }

    const readHover = (target, e) => {
      const isText = isCursorOverText(target.text, e.clientX, e.clientY)
      const rect = getPortraitRect(target.portrait)
      return {
        rect,
        img: rect ? target.portrait.getAttribute('data-portal-image') || '/hero-portrait-alternate.webp' : null,
        size: rect ? 180 : isText ? CURSOR_TEXT_DIAMETER : target.interactive ? 48 : DEFAULT_DIAMETER,
      }
    }

    const onPointerOver = (e) => {
      if (e.pointerType === 'mouse' && !setTarget(e.target)) restoreNativeCursor()
    }

    const onPointerOut = (e) => {
      if (e.relatedTarget !== null) return
      setTarget(null)
      restoreNativeCursor()
    }

    const onPointerDown = (e) => {
      if (e.pointerType !== 'mouse' || !setTarget(e.target)) restoreNativeCursor()
    }

    const onKeyDown = (e) => {
      if (e.key === 'Tab') restoreNativeCursor()
    }

    const onVisibilityChange = () => {
      if (document.hidden) restoreNativeCursor()
    }

    const applyHover = ({ rect, img: image, size }) => {
      if (size !== diameter) {
        circleStyle.transform = `scale(${size / CURSOR_TEXT_DIAMETER})`
        if (wrapperStyle) wrapperStyle.clipPath = `circle(${size / 2}px)`
        diameter = size
      }
      if (!wrapperStyle || !img) return
      const showPortrait = Boolean(rect)
      if (showPortrait !== Boolean(portraitRect)) {
        cursorStyle.mixBlendMode = showPortrait ? 'normal' : 'difference'
        circleStyle.visibility = showPortrait ? 'hidden' : 'visible'
        wrapperStyle.visibility = showPortrait ? 'visible' : 'hidden'
      }
      if (rect) {
        if (img.getAttribute('src') !== image) img.src = image
        if (rect.width !== portraitRect?.width) img.style.width = `${rect.width}px`
        if (rect.height !== portraitRect?.height) img.style.height = `${rect.height}px`
      }
      portraitRect = rect
    }

    const updatePosition = ({ x, y }) => {
      const snappedX = Math.round(x * 2) / 2
      const snappedY = Math.round(y * 2) / 2
      if (snappedX !== renderedX || snappedY !== renderedY) {
        cursorStyle.transform = `translate3d(${snappedX}px, ${snappedY}px, 0)`
        renderedX = snappedX
        renderedY = snappedY
      }
      if (!portraitRect || !img) return
      const nextImgX = portraitRect.left - snappedX
      const nextImgY = portraitRect.top - snappedY
      if (nextImgX !== imgX || nextImgY !== imgY) {
        img.style.transform = `translate3d(${nextImgX}px, ${nextImgY}px, 0)`
        imgX = nextImgX
        imgY = nextImgY
      }
    }

    const tick = (timestamp) => {
      rafId = null
      let hover = null
      if (pendingHover) {
        const e = pendingHover
        pendingHover = null
        // Cover a pointer already over the page when the cursor first mounts.
        const target = setTarget(e.target)
        if (!target) {
          restoreNativeCursor()
          return
        }
        hover = readHover(target, e)
      }
      const frame = animate(timestamp)
      if (!customCursorVisible) {
        circleStyle.transition = `transform ${sizeTransition}`
        if (wrapperStyle) wrapperStyle.transition = `clip-path ${sizeTransition}`
      }
      if (hover) applyHover(hover)
      updatePosition(frame)
      if (!customCursorVisible) {
        artStyle.transition = fadeTransition
        artStyle.opacity = '1'
        document.documentElement.classList.add('custom-cursor-active')
        customCursorVisible = true
      }
      if (!frame.isIdle) startTick()
    }

    const onScroll = (e) => updateCursorScroll(e.target)
    updateCursorScroll(window)
    const stopTrackingPosition = subscribeCursorPosition()
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerover', onPointerOver, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('pointerout', onPointerOut, { passive: true })
    window.addEventListener('pointercancel', restoreNativeCursor, { passive: true })
    window.addEventListener('blur', restoreNativeCursor)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('keydown', onKeyDown, { passive: true })
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('resize', clearCursorCache, { passive: true })

    return () => {
      restoreNativeCursor()
      stopTrackingPosition()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerover', onPointerOver)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerout', onPointerOut)
      window.removeEventListener('pointercancel', restoreNativeCursor)
      window.removeEventListener('blur', restoreNativeCursor)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', clearCursorCache)
      clearCursorCache()
      styleEl.remove()
    }
  }, [enabled, subscribeCursorPosition, resetCursor, animate])

  if (!enabled) return null

  return createPortal(
    <div
      ref={cursorRef}
      aria-hidden
      data-custom-cursor-ignore
      className="fixed pointer-events-none"
      style={{
        left: -CURSOR_TEXT_DIAMETER / 2,
        top: -CURSOR_TEXT_DIAMETER / 2,
        width: CURSOR_TEXT_DIAMETER,
        height: CURSOR_TEXT_DIAMETER,
        zIndex: 99999,
        // The translated group blends its scaled content against the page.
        mixBlendMode: 'difference',
        willChange: 'transform',
      }}
    >
      <div
        ref={artRef}
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0,
          willChange: 'opacity',
        }}
      >
        <div
          ref={circleRef}
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgb(250, 250, 250)',
            borderRadius: '50%',
            transform: `scale(${DEFAULT_DIAMETER / CURSOR_TEXT_DIAMETER})`,
            willChange: 'transform',
          }}
        />
        <div
          ref={portalWrapperRef}
          style={{
            position: 'absolute',
            inset: 0,
            visibility: 'hidden',
            clipPath: `circle(${DEFAULT_DIAMETER / 2}px)`,
          }}
        >
          <img
            ref={portalImgRef}
            alt=""
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              maxWidth: 'none',
              objectFit: 'cover',
              objectPosition: 'center',
              WebkitMaskImage: 'radial-gradient(ellipse at 50% 45%, black 20%, transparent 75%)',
              maskImage: 'radial-gradient(ellipse at 50% 45%, black 20%, transparent 75%)',
              willChange: 'transform',
            }}
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default CustomCursor
