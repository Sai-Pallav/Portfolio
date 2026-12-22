import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useMotionValue, useSpring } from 'framer-motion'
import {
  MARQUEE_TOOLTIP_BOUNDS,
  MARQUEE_TOOLTIP_SPRING,
} from '../skillsConfig'

/**
 * Clamp tooltip X position inside the viewport with symmetric edge padding.
 *
 * @param {number} x
 * @param {number} [viewportWidth]
 * @returns {number}
 */
export function clampTooltipX(
  x,
  viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024,
) {
  const minX = MARQUEE_TOOLTIP_BOUNDS.HALF_WIDTH + MARQUEE_TOOLTIP_BOUNDS.EDGE_PADDING
  const maxX =
    viewportWidth -
    MARQUEE_TOOLTIP_BOUNDS.HALF_WIDTH -
    MARQUEE_TOOLTIP_BOUNDS.EDGE_PADDING
  return Math.max(minX, Math.min(x, maxX))
}

/**
 * Resolve tooltip Y. The card renders above its anchor (translateY -120%), and
 * flips below the whole tile when it would run under the floating nav, so it
 * never covers the tile's lit front edge.
 *
 * @param {number} anchorTop
 * @param {number} [tileBottom=anchorTop]
 * @returns {number}
 */
export function resolveTooltipY(anchorTop, tileBottom = anchorTop) {
  const { HEIGHT, TOP_SAFE_AREA, TILE_GAP } = MARQUEE_TOOLTIP_BOUNDS
  const riseAboveAnchor = HEIGHT * 1.2
  if (anchorTop - riseAboveAnchor >= TOP_SAFE_AREA) return anchorTop
  return Math.max(tileBottom + TILE_GAP, TOP_SAFE_AREA) + riseAboveAnchor
}

/**
 * Manage floating marquee tooltip state and spring-damped pointer/keyboard coordinates.
 *
 * @template T
 * @param {boolean} [prefersReducedMotion=false]
 * @returns {{
 *   tooltipId: string,
 *   hoveredItem: T | null,
 *   cursorX: import('framer-motion').MotionValue<number>,
 *   cursorY: import('framer-motion').MotionValue<number>,
 *   handleItemHover: (item: T | null, source?: 'mouse' | 'keyboard', event?: any) => void,
 *   handleContainerPointerMove: (event: any) => void,
 *   clearHover: () => void,
 * }}
 */
export function useMarqueeHoverTooltip(prefersReducedMotion = false) {
  const tooltipId = useId()
  const [hoveredItem, setHoveredItem] = useState(null)
  const hoveredItemRef = useRef(null)
  const hoveredTileRef = useRef(null)
  const viewportWidthRef = useRef(typeof window !== 'undefined' ? window.innerWidth : 1024)
  const pointerRafRef = useRef(0)
  const pendingPointerRef = useRef({ clientX: 0, clientY: 0 })

  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)

  const springX = useSpring(mouseX, MARQUEE_TOOLTIP_SPRING)
  const springY = useSpring(mouseY, MARQUEE_TOOLTIP_SPRING)

  const cursorX = prefersReducedMotion ? mouseX : springX
  const cursorY = prefersReducedMotion ? mouseY : springY

  const cancelPointerRaf = useCallback(() => {
    if (pointerRafRef.current) {
      window.cancelAnimationFrame(pointerRafRef.current)
      pointerRafRef.current = 0
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const handleResize = () => {
      viewportWidthRef.current = window.innerWidth
    }
    window.addEventListener('resize', handleResize, { passive: true })
    return () => {
      window.removeEventListener('resize', handleResize)
      cancelPointerRaf()
    }
  }, [cancelPointerRaf])

  const clearHover = useCallback(() => {
    cancelPointerRaf()
    hoveredItemRef.current = null
    setHoveredItem(null)
  }, [cancelPointerRaf])

  const handleContainerPointerMove = useCallback((e) => {
    if (!hoveredItemRef.current) return
    pendingPointerRef.current.clientX = e.clientX
    pendingPointerRef.current.clientY = e.clientY
    if (pointerRafRef.current) return
    pointerRafRef.current = window.requestAnimationFrame(() => {
      pointerRafRef.current = 0
      if (!hoveredItemRef.current) return
      mouseX.set(clampTooltipX(pendingPointerRef.current.clientX, viewportWidthRef.current))
      mouseY.set(
        resolveTooltipY(
          pendingPointerRef.current.clientY,
          hoveredTileRef.current?.getBoundingClientRect().bottom,
        ),
      )
    })
  }, [mouseX, mouseY])

  const handleItemHover = useCallback((item, source = 'mouse', e = null) => {
    if (item) {
      hoveredTileRef.current = e?.currentTarget ?? null
      if (source === 'mouse' && e) {
        mouseX.set(clampTooltipX(e.clientX, viewportWidthRef.current))
        mouseY.set(resolveTooltipY(e.clientY, e.currentTarget?.getBoundingClientRect().bottom))
      } else if (source === 'keyboard' && e?.currentTarget) {
        const rect = e.currentTarget.getBoundingClientRect()
        mouseX.set(clampTooltipX(rect.left + rect.width / 2, viewportWidthRef.current))
        mouseY.set(resolveTooltipY(rect.top, rect.bottom))
      }
      hoveredItemRef.current = item
      setHoveredItem(item)
    } else {
      cancelPointerRaf()
      hoveredItemRef.current = null
      setHoveredItem(null)
    }
  }, [cancelPointerRaf, mouseX, mouseY])

  return {
    tooltipId,
    hoveredItem,
    cursorX,
    cursorY,
    handleItemHover,
    handleContainerPointerMove,
    clearHover,
  }
}
