import { memo, useCallback, useEffect, useRef } from 'react'
import {
  getDeviconUrl,
  getPrimaryTag,
  getSkillProgressRatio,
  isDarkSkillIcon,
} from './skillUtils'

/**
 * Individual skill card inside a SkillsGrid category column.
 *
 * @param {{ item: import('@/data/skills').SkillItem }} props
 */
const SkillItemCard = memo(function SkillItemCard({ item }) {
  const cardRef = useRef(null)
  const rectRef = useRef(null)
  const rafIdRef = useRef(0)
  const pointerPosRef = useRef({ clientX: 0, clientY: 0 })
  const listenersAttachedRef = useRef(false)

  const isPrimary = item.level === 'primary'
  const isDark = isDarkSkillIcon(item.icon)
  const progressRatio = getSkillProgressRatio(item.years)
  const primaryTag = getPrimaryTag(item.tag)

  const invalidateRect = useCallback(() => {
    rectRef.current = null
  }, [])

  const detachListeners = useCallback(() => {
    if (!listenersAttachedRef.current) return
    window.removeEventListener('scroll', invalidateRect)
    window.removeEventListener('resize', invalidateRect)
    listenersAttachedRef.current = false
  }, [invalidateRect])

  const cancelPendingRaf = useCallback(() => {
    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = 0
    }
  }, [])

  useEffect(() => {
    return () => {
      cancelPendingRaf()
      detachListeners()
    }
  }, [cancelPendingRaf, detachListeners])

  const handlePointerEnter = useCallback((e) => {
    rectRef.current = e.currentTarget.getBoundingClientRect()
    if (!listenersAttachedRef.current) {
      window.addEventListener('scroll', invalidateRect, { passive: true })
      window.addEventListener('resize', invalidateRect, { passive: true })
      listenersAttachedRef.current = true
    }
  }, [invalidateRect])

  const handlePointerLeave = useCallback(() => {
    rectRef.current = null
    cancelPendingRaf()
    detachListeners()
  }, [cancelPendingRaf, detachListeners])

  const handlePointerMove = useCallback((e) => {
    pointerPosRef.current.clientX = e.clientX
    pointerPosRef.current.clientY = e.clientY
    if (rafIdRef.current) return
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = 0
      const el = cardRef.current
      if (!el) return
      const rect = rectRef.current || el.getBoundingClientRect()
      rectRef.current = rect
      const x = pointerPosRef.current.clientX - rect.left
      const y = pointerPosRef.current.clientY - rect.top
      el.style.setProperty('--mouse-x', `${x}px`)
      el.style.setProperty('--mouse-y', `${y}px`)
    })
  }, [])

  return (
    <div
      ref={cardRef}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerMove={handlePointerMove}
      className={`flex flex-col gap-2 p-[clamp(0.625rem,1.2vw,0.875rem)] rounded-2xl bg-[var(--bg-raised)]/45 border border-white/[0.04] transition-[border-color,background-color,opacity] duration-300 relative group/item overflow-hidden ${
        !isPrimary ? 'opacity-70 hover:opacity-100' : 'opacity-100'
      }`}
    >
      {/* Spotlight glow overlay */}
      <div className="absolute inset-0 opacity-0 group-hover/item:opacity-100 transition-opacity duration-300 pointer-events-none z-0 skill-item-spotlight" />

      {/* Vercel-style illuminated border overlay */}
      <div className="absolute inset-0 rounded-2xl opacity-0 group-hover/item:opacity-100 transition-opacity duration-300 pointer-events-none border border-[var(--accent)] z-0 skill-item-border-mask" />

      {/* Top Row: Icon, Name, Years */}
      <div className="flex items-center gap-2 sm:gap-3 relative z-10">
        <div className="size-8 sm:size-9 shrink-0 relative flex items-center justify-center bg-white/5 rounded-xl border border-white/10 p-1.5 overflow-hidden transition-colors duration-300 group-hover/item:bg-white/10 group-hover/item:border-white/20">
          <img
            src={getDeviconUrl(item.icon)}
            alt=""
            width={36}
            height={36}
            loading="lazy"
            decoding="async"
            className="size-full object-contain transition-transform duration-300 group-hover/item:scale-110"
            style={{ filter: isDark ? 'invert(1)' : 'none' }}
            onError={(e) => {
              e.currentTarget.style.opacity = '0'
            }}
          />
        </div>
        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-sm leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]">
              {item.name}
            </span>
            <span
              aria-hidden="true"
              className={`size-1.5 shrink-0 rounded-full transition-[transform,opacity] duration-300 ${
                isPrimary
                  ? 'bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] group-hover/item:scale-125'
                  : 'bg-white/20'
              }`}
              title={isPrimary ? 'Primary Skill' : 'Secondary Skill'}
            />
            <span className="sr-only">
              {isPrimary ? 'Primary skill' : 'Secondary skill'}
            </span>
          </div>
          <span className="text-[11px] text-[var(--text-muted)] [overflow-wrap:anywhere] font-mono">
            {primaryTag ? `#${primaryTag}` : ''}
          </span>
        </div>
        <div className="shrink-0 whitespace-nowrap text-[10px] font-mono text-[var(--text-secondary)] bg-white/5 px-1.5 sm:px-2 py-1 rounded-lg border border-white/10">
          {item.years} {item.years === 1 ? 'yr' : 'yrs'}
        </div>
      </div>

      {/* Proficiency Bar */}
      <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden mt-1 relative z-10">
        <div
          className="h-full w-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-hover)] rounded-full origin-left"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      {/* Bottom: Example Project */}
      {item.project && (
        <div className="text-[11px] text-[var(--text-secondary)] leading-snug italic [overflow-wrap:anywhere] pl-2 border-l border-white/10 mt-1 relative z-10">
          Focus: {item.project}
        </div>
      )}
    </div>
  )
})

export default SkillItemCard
