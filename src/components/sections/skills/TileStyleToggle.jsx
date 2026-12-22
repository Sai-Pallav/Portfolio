import { memo, useRef } from 'react'
import { TILE_STYLES } from './tileStyles'

/**
 * Pill switch for the 3D canvas tile edge style.
 *
 * @param {{ value: string, onChange: (id: string) => void }} props
 */
const TileStyleToggle = memo(function TileStyleToggle({ value, onChange }) {
  const buttonRefs = useRef({})
  const activeIndex = Math.max(
    0,
    TILE_STYLES.findIndex(({ id }) => id === value),
  )

  const handleKeyDown = (e, index) => {
    const isNext = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    const isPrevious = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
    if (!isNext && !isPrevious) return
    e.preventDefault()
    const nextIndex = (index + (isNext ? 1 : -1) + TILE_STYLES.length) % TILE_STYLES.length
    const { id } = TILE_STYLES[nextIndex]
    onChange(id)
    buttonRefs.current[id]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label="Tile style"
      className="relative z-20 mx-auto mt-4 w-[min(100%,21rem)] rounded-full border border-white/[0.06] bg-[var(--bg-surface)]/60 p-1 backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.02),0_12px_40px_rgba(0,0,0,0.5)]"
    >
      <div role="presentation" className="relative grid grid-cols-3 items-center">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1/3 pointer-events-none transition-transform duration-[250ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{ transform: `translate3d(${activeIndex * 100}%, 0, 0)` }}
        >
          <div className="absolute inset-0.5 rounded-full bg-[#FAFAFA] shadow-[0_4px_12px_rgba(0,0,0,0.25)]" />
        </div>
        {TILE_STYLES.map(({ id, label }, index) => {
          const isActive = index === activeIndex
          return (
            <button
              key={id}
              ref={(el) => {
                buttonRefs.current[id] = el
              }}
              type="button"
              role="radio"
              aria-checked={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className="relative z-10 min-h-10 [@media(pointer:coarse)]:min-h-11 rounded-full py-2 text-center text-[11px] font-bold tracking-wide whitespace-nowrap transition-colors duration-[250ms] motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{ color: isActive ? 'var(--bg)' : 'var(--text-secondary)' }}
            >
              <span className="mr-1.5 font-mono opacity-60">{id.toUpperCase()}</span>
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
})

export default TileStyleToggle
