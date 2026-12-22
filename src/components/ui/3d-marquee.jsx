import { motion, useInView, useReducedMotion } from 'framer-motion'
import { createPortal } from 'react-dom'
import { useRef, useState, useEffect, useCallback, useMemo, memo } from 'react'
import { cn } from '@/lib/utils'
import {
  DEFAULT_DIRECTION_PATTERN,
  MARQUEE_HEADER_OFFSETS,
  MARQUEE_PRELOAD_VIEWPORT,
  MARQUEE_SCROLL_CONFIG,
  MARQUEE_TOOLTIP_TRANSITION,
  MARQUEE_TOOLTIP_VARIANTS,
  MARQUEE_VIEWPORT_CONFIG,
} from '@/components/sections/skills/skillsConfig'
import { useMarqueeHoverTooltip } from '@/components/sections/skills/hooks/useMarqueeHoverTooltip'
import SkillTilePlinth, { SkillTilePlinthDefs } from '@/components/sections/skills/SkillTilePlinth'

const REDUCED_MOTION_TRANSITION = { duration: 0 }
const REDUCED_TOOLTIP_VARIANTS = {
  hidden: { opacity: 0, scale: 1 },
  visible: { opacity: 1, scale: 1 },
}
const TILE_SIZE_STYLE = {
  width: 'var(--marquee-tile-size)',
  height: 'var(--marquee-tile-size)',
  contain: 'layout style',
}
const MARQUEE_GEOMETRY_STYLE = {
  '--marquee-tile-size': `calc(${MARQUEE_SCROLL_CONFIG.TILE_SIZE} * var(--marquee-unit) * var(--marquee-grid-scale, 1))`,
  '--marquee-tile-gap': `calc(${MARQUEE_SCROLL_CONFIG.TILE_GAP} * var(--marquee-unit) * var(--marquee-grid-scale, 1) * var(--marquee-gap-scale, 1) - var(--marquee-gap-reduction))`,
}
// Keep tile-width columns when the canvas is narrower than the tilted grid.
const MARQUEE_GRID_CLASSES = 'relative grid shrink-0 grid-flow-col auto-cols-[var(--marquee-tile-size)] transform-3d origin-center'
const COLUMN_GRID_STYLE = {
  transform: 'rotateX(55deg) rotateY(0deg) rotateZ(-45deg)',
  columnGap: 'var(--marquee-tile-gap)',
}
const HEADER_GRID_STYLE = {
  transform: 'rotateX(55deg) rotateY(0deg) rotateZ(-45deg) translateZ(calc(30 * var(--marquee-unit)))',
  columnGap: 'var(--marquee-tile-gap)',
}
const TOOLTIP_SURFACE_STYLE = {
  background: `
    radial-gradient(
      120% 80% at 50% 0%,
      rgba(255, 255, 255, 0.05) 0%,
      transparent 60%
    ),
    linear-gradient(
      180deg,
      rgba(20, 21, 23, 0.96) 0%,
      rgba(12, 12, 14, 0.98) 100%
    )
  `,
  boxShadow: `
    0 24px 48px -12px rgba(0, 0, 0, 0.5),
    inset 0 1px 1px rgba(255, 255, 255, 0.06)
  `,
}
const HEADER_PILL_STYLE = {
  background: 'rgba(12, 12, 16, 0.98)',
  color: 'var(--text-primary)',
  borderColor: 'color-mix(in srgb, var(--accent) 30%, rgba(255, 255, 255, 0.12))',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
  transform: 'translate3d(0, 0, 0)',
  WebkitFontSmoothing: 'antialiased',
  MozOsxFontSmoothing: 'grayscale',
}

function defaultRenderCardContent(item, { shouldEagerLoad = false } = {}) {
  const src = typeof item === 'string' ? item : item?.url
  if (!src) return null
  return (
    <div className="z-10 skills-marquee-icon-size flex items-center justify-center">
      <img
        src={src}
        alt=""
        width={80}
        height={80}
        loading={shouldEagerLoad ? 'eager' : 'lazy'}
        decoding="async"
        className="w-full h-full object-contain pointer-events-none"
      />
    </div>
  )
}

function defaultRenderTooltip(item) {
  const label = typeof item === 'string' ? item : item?.name || item?.title || item?.label
  if (!label) return null
  return (
    <div className="relative z-10 font-body text-left text-sm font-semibold text-white/95 truncate">
      {label}
    </div>
  )
}

// ─── Single card component with tactile key states ──────────────────────────
const MarqueeCard = memo(function MarqueeCard({
  item,
  slotIndex,
  copyIndex,
  prefersReducedMotion,
  shouldEagerLoad,
  tooltipId,
  onItemHover,
  subarrayLength,
  onPause,
  onResume,
  renderCardContent,
  getItemAriaLabel,
  getHoverPayload,
}) {
  const [isFocused, setIsFocused] = useState(false)
  const [isKeyPressed, setIsKeyPressed] = useState(false)

  const isKeyboardTabStop = copyIndex === 1 && slotIndex < subarrayLength
  const resolveHoverPayload = () => (getHoverPayload ? getHoverPayload(item) : item)

  return (
    <div
      onPointerEnter={(e) => {
        onPause()
        const payload = resolveHoverPayload()
        if (payload) onItemHover(payload, 'mouse', e)
      }}
      onPointerLeave={() => {
        onResume()
        onItemHover(null, 'mouse')
      }}
      onFocus={(e) => {
        if (!e.currentTarget.matches(':focus-visible')) return
        setIsFocused(true)
        onPause()
        const payload = resolveHoverPayload()
        if (payload) onItemHover(payload, 'keyboard', e)
      }}
      onBlur={() => {
        if (isFocused) {
          setIsFocused(false)
          setIsKeyPressed(false)
          onResume()
          onItemHover(null, 'keyboard')
        } else {
          setIsKeyPressed(false)
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          setIsKeyPressed(true)
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          setIsKeyPressed(false)
        }
      }}
      tabIndex={isKeyboardTabStop ? 0 : -1}
      className={cn(
        'skills-marquee-tile relative cursor-default pointer-events-auto group/tile focus-visible:outline-none',
        isFocused && 'skills-marquee-tile--focused',
        isKeyPressed && 'skills-marquee-tile--pressed',
        prefersReducedMotion && 'skills-marquee-tile--reduced',
      )}
      style={TILE_SIZE_STYLE}
      role={isKeyboardTabStop ? 'listitem' : undefined}
      aria-label={
        isKeyboardTabStop
          ? (getItemAriaLabel
            ? getItemAriaLabel(item, slotIndex)
            : (item?.ariaLabel || `Marquee item ${slotIndex + 1}`))
          : undefined
      }
      aria-describedby={isFocused ? tooltipId : undefined}
      aria-hidden={!isKeyboardTabStop ? 'true' : undefined}
    >
      <SkillTilePlinth />
      <div className="skills-marquee-surface absolute inset-0 overflow-hidden border border-white/[0.04] flex flex-col items-center justify-center group-focus-visible/tile:outline group-focus-visible/tile:outline-2 group-focus-visible/tile:outline-[var(--accent)] group-focus-visible/tile:outline-offset-4">
        <div className="absolute inset-0 pointer-events-none bg-white/[0.02]" />
        <div className="skills-marquee-highlight absolute inset-0 pointer-events-none" />

        {renderCardContent
          ? renderCardContent(item, { prefersReducedMotion, shouldEagerLoad })
          : defaultRenderCardContent(item, { shouldEagerLoad })}

        <div className="skills-marquee-accent-border absolute inset-0 pointer-events-none" />
      </div>
    </div>
  )
})

// ─── Single column: pure CSS track, imperatively paused/resumed ─────────────
const MarqueeColumn = memo(function MarqueeColumn({
  subarray,
  colIndex,
  columnHeader,
  isActive,
  isInView,
  maxItems,
  direction,
  tooltipId,
  onItemHover,
  prefersReducedMotion = false,
  shouldEagerLoad = false,
  renderCardContent,
  getItemAriaLabel,
  getHoverPayload,
}) {
  const trackRef = useRef(null)
  const isPausedRef = useRef(false)
  const isInViewRef = useRef(isInView)
  const prefersReducedMotionRef = useRef(prefersReducedMotion)

  const syncPlayState = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    const shouldRun =
      isInViewRef.current && !prefersReducedMotionRef.current && !isPausedRef.current
    track.style.animationPlayState = shouldRun ? 'running' : 'paused'
  }, [])

  useEffect(() => {
    if (!isActive) {
      isPausedRef.current = false
    }
    isInViewRef.current = isInView
    prefersReducedMotionRef.current = prefersReducedMotion
    syncPlayState()
  }, [isActive, isInView, prefersReducedMotion, syncPlayState])

  const duplicatedArray = useMemo(() => {
    if (!Array.isArray(subarray) || subarray.length === 0 || maxItems <= 0) {
      return []
    }
    const padded = Array.from({ length: maxItems }, (_, i) => subarray[i % subarray.length])
    return [
      ...padded.map((item, i) => ({ item, copyIndex: 0, slotIndex: i })),
      ...padded.map((item, i) => ({ item, copyIndex: 1, slotIndex: i })),
      ...padded.map((item, i) => ({ item, copyIndex: 2, slotIndex: i })),
    ]
  }, [subarray, maxItems])

  const trackStyle = useMemo(() => {
    const itemHeight = MARQUEE_SCROLL_CONFIG.TILE_SIZE + MARQUEE_SCROLL_CONFIG.TILE_GAP
    const totalHeight = maxItems * itemHeight
    const cycleDuration = totalHeight / MARQUEE_SCROLL_CONFIG.SPEED_PX_PER_S
    return {
      '--marquee-half-travel': `calc(${maxItems / 2} * (var(--marquee-tile-size) + var(--marquee-tile-gap)))`,
      rowGap: 'var(--marquee-tile-gap)',
      animationDuration: `${cycleDuration}s`,
      animationDelay: `${-(cycleDuration / 2)}s`,
    }
  }, [maxItems])

  const handlePause = useCallback(() => {
    isPausedRef.current = true
    syncPlayState()
  }, [syncPlayState])

  const handleResume = useCallback(() => {
    isPausedRef.current = false
    syncPlayState()
  }, [syncPlayState])

  if (!Array.isArray(subarray) || subarray.length === 0) {
    return null
  }

  return (
    <div
      ref={trackRef}
      className={cn(
        'skills-marquee-track flex flex-col items-start',
        direction >= 0 && 'skills-marquee-track--down',
      )}
      style={trackStyle}
      role="list"
      aria-label={columnHeader ? `${columnHeader} skills column` : `Marquee column ${colIndex + 1}`}
    >
      {duplicatedArray.map(({ item, copyIndex, slotIndex }) => {
        const stableKey = `c${colIndex}-s${slotIndex}-x${copyIndex}`
        return (
          <MarqueeCard
            key={stableKey}
            item={item}
            slotIndex={slotIndex}
            copyIndex={copyIndex}
            prefersReducedMotion={prefersReducedMotion}
            shouldEagerLoad={shouldEagerLoad}
            tooltipId={tooltipId}
            onItemHover={onItemHover}
            subarrayLength={subarray.length}
            onPause={handlePause}
            onResume={handleResume}
            renderCardContent={renderCardContent}
            getItemAriaLabel={getItemAriaLabel}
            getHoverPayload={getHoverPayload}
          />
        )
      })}
    </div>
  )
})

// ─── Main Marquee ─────────────────────────────────────────────────────────────
export const ThreeDMarquee = memo(function ThreeDMarquee({
  images,
  className,
  isActive = true,
  directionPattern = DEFAULT_DIRECTION_PATTERN,
  columnHeaders = null,
  headerOffsets = MARQUEE_HEADER_OFFSETS,
  prefersReducedMotion: prefersReducedMotionProp,
  renderCardContent,
  renderTooltip,
  getItemAriaLabel,
  getHoverPayload,
}) {
  const systemReducedMotion = Boolean(useReducedMotion())
  const prefersReducedMotion = prefersReducedMotionProp ?? systemReducedMotion

  const {
    tooltipId,
    hoveredItem,
    cursorX,
    cursorY,
    handleItemHover,
    handleContainerPointerMove,
    clearHover,
  } = useMarqueeHoverTooltip(prefersReducedMotion)

  useEffect(() => {
    if (!isActive) {
      clearHover()
    }
  }, [isActive, clearHover])

  const { chunks, maxItems } = useMemo(() => {
    if (!Array.isArray(images) || images.length === 0) {
      return { chunks: [], maxItems: 0 }
    }

    // Support explicitly grouped columns (2D array)
    if (Array.isArray(images[0])) {
      const max = Math.max(...images.map((col) => col.length), 4)
      return { chunks: images, maxItems: max }
    }

    // Fallback: auto-distribute flat array
    const columns = 5
    const max = Math.max(Math.ceil(images.length / columns), 4)

    const generatedChunks = Array.from({ length: columns }, (_, colIndex) =>
      Array.from({ length: max }, (_, itemIndex) => {
        const globalIndex = colIndex * max + itemIndex
        return images[globalIndex % images.length]
      }),
    )

    return { chunks: generatedChunks, maxItems: max }
  }, [images])

  const ref = useRef(null)
  const isInView = useInView(ref, MARQUEE_VIEWPORT_CONFIG)
  const shouldEagerLoad = useInView(ref, MARQUEE_PRELOAD_VIEWPORT)

  if (chunks.length === 0) {
    return null
  }

  const resolvedPattern =
    Array.isArray(directionPattern) && directionPattern.length > 0
      ? directionPattern
      : DEFAULT_DIRECTION_PATTERN
  const hasColumnHeaders = Array.isArray(columnHeaders) && columnHeaders.length > 0

  return (
    <div
      ref={ref}
      className={cn('relative w-full', className)}
      onPointerMove={handleContainerPointerMove}
    >
      {/* ── Shared SVG defs for 3D tile mechanical plinths ── */}
      <SkillTilePlinthDefs />

      {/* ── Tooltip: Cursor-following Card. Portaled because the section's layout
          containment would otherwise anchor position: fixed to the section ── */}
      {createPortal(
        <motion.div
          id={tooltipId}
          role="tooltip"
          aria-hidden={!hoveredItem ? 'true' : undefined}
          className="fixed top-0 left-0 z-[100] pointer-events-none select-none"
          style={{
            x: cursorX,
            y: cursorY,
            translateX: '-50%',
            translateY: '-120%',
          }}
          initial="hidden"
          animate={hoveredItem ? 'visible' : 'hidden'}
          variants={prefersReducedMotion ? REDUCED_TOOLTIP_VARIANTS : MARQUEE_TOOLTIP_VARIANTS}
          transition={prefersReducedMotion ? REDUCED_MOTION_TRANSITION : MARQUEE_TOOLTIP_TRANSITION}
        >
          <div
            className="relative p-4 rounded-2xl min-w-[230px] max-w-[275px] border border-white/[0.06] backdrop-blur-md overflow-hidden"
            style={TOOLTIP_SURFACE_STYLE}
          >
            {hoveredItem && (
              renderTooltip
                ? renderTooltip(hoveredItem)
                : defaultRenderTooltip(hoveredItem)
            )}
          </div>
        </motion.div>,
        document.body,
      )}

      {hasColumnHeaders && (
        <ul aria-hidden="true" className="skills-marquee-category-legend">
          {columnHeaders.map((header, index) => (
            <li key={index}>{header}</li>
          ))}
        </ul>
      )}

      {/* ── The actual 3D grid (overflow-hidden for edge clipping) ── */}
      <div
        className="skills-marquee-mask relative w-full overflow-hidden rounded-3xl"
        style={MARQUEE_GEOMETRY_STYLE}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            style={COLUMN_GRID_STYLE}
            className={cn(MARQUEE_GRID_CLASSES, 'pointer-events-none')}
          >
            {chunks.map((subarray, colIndex) => {
              const direction = resolvedPattern[colIndex % resolvedPattern.length] ?? -1
              return (
                <MarqueeColumn
                  key={colIndex}
                  subarray={subarray}
                  colIndex={colIndex}
                  columnHeader={columnHeaders?.[colIndex]}
                  isActive={isActive}
                  isInView={isInView && isActive}
                  maxItems={maxItems}
                  direction={direction}
                  tooltipId={tooltipId}
                  onItemHover={handleItemHover}
                  prefersReducedMotion={prefersReducedMotion}
                  shouldEagerLoad={shouldEagerLoad}
                  renderCardContent={renderCardContent}
                  getItemAriaLabel={getItemAriaLabel}
                  getHoverPayload={getHoverPayload}
                />
              )
            })}
          </div>
        </div>

        {hasColumnHeaders && (
          <div
            aria-hidden="true"
            className="skills-marquee-floating-categories absolute inset-0 flex items-center justify-center pointer-events-none z-10"
          >
            <div
              style={HEADER_GRID_STYLE}
              className={MARQUEE_GRID_CLASSES}
            >
              {columnHeaders.map((header, i) => {
                const topPos = headerOffsets[i] ?? (-360 + i * 114)
                return (
                  <div
                    key={i}
                    className="relative flex justify-center"
                  >
                    <div
                      className="absolute transition-opacity duration-300"
                      style={{ top: `calc(${topPos} * var(--marquee-unit))`, opacity: hoveredItem ? 0 : 1 }}
                    >
                      <div
                        className="flex items-center justify-center px-[clamp(0.5rem,2cqi,1.25rem)] py-[clamp(0.1875rem,0.8cqi,0.5rem)] rounded-full text-[clamp(0.4375rem,1.1cqi,0.625rem)] font-mono font-bold tracking-[0.2em] uppercase whitespace-nowrap border transition-opacity duration-300"
                        style={HEADER_PILL_STYLE}
                      >
                        {header}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
})

export default ThreeDMarquee
