import TimelineNode from './TimelineNode.jsx'
import { BRANCH_WIDTH } from './projectsConfig.js'

export default function TimelineOrbButton({ orbRef, title, variant, side, hasAwakened, scrollYProgress, prefersReducedMotion, onClick }) {
  const isDesktop = variant === 'desktop'
  const position = isDesktop
    ? 'top-1/2 z-30 -translate-y-1/2 -translate-x-1/2 flex items-center justify-center'
    : 'left-[11px] top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center'
  const desktopStyle = side === 'left' ? { left: `calc(100% + ${BRANCH_WIDTH}px)` } : { left: `-${BRANCH_WIDTH}px` }

  return (
    <button
      ref={orbRef}
      type="button"
      onClick={onClick}
      inert={!hasAwakened}
      aria-hidden={!hasAwakened ? true : undefined}
      tabIndex={hasAwakened ? 0 : -1}
      className={`absolute ${position} rounded-full transition-transform focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-black ${
        hasAwakened ? 'pointer-events-auto cursor-pointer active:scale-95' : 'pointer-events-none'
      }`}
      style={isDesktop ? desktopStyle : undefined}
      aria-label={`Scroll to ${title}`}
    >
      <TimelineNode scrollYProgress={scrollYProgress} hasAwakened={hasAwakened} prefersReducedMotion={prefersReducedMotion} />
    </button>
  )
}
