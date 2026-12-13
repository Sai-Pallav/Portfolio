import { useLayoutEffect, useRef, useState } from 'react'
import { motion, useIsPresent } from 'framer-motion'
import { DOT_SIZE, HIDDEN_OPACITY, SWATCH_SIZE } from './themePickerConfig'

export default function ThemeSwatch({
  theme, index, active, slot, fullyOpen, animation, roving, shouldFocus, fabRef, onFocus, onHover, onSelect,
}) {
  const buttonRef = useRef(null)
  const isPresent = useIsPresent()
  const motionProps = animation.swatch(index, fullyOpen, active, slot)
  const { x, y, scale, opacity, canHover, zIndex } = slot
  const [visible, setVisible] = useState(() => motionProps.initial === false && !slot.isHidden)
  // A slot can already be on the arc while its staggered entrance is still transparent.
  const isHidden = slot.isHidden || !visible
  const dotSize = active ? DOT_SIZE.active : DOT_SIZE.inactive

  useLayoutEffect(() => {
    if (!isPresent || !shouldFocus) return
    // Keep rapid keystrokes inside the picker even when a fade reverses.
    const target = isHidden ? fabRef.current : buttonRef.current
    target?.focus({ preventScroll: true })
  }, [shouldFocus, isHidden, fabRef, isPresent])

  return (
    <motion.button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={`Switch to ${theme.label}`}
      inert={isHidden}
      aria-hidden={isHidden || undefined}
      tabIndex={roving && !isHidden ? 0 : -1}
      {...motionProps}
      animate={{ opacity, scale, x, y }}
      onUpdate={values => {
        const showing = values.opacity > HIDDEN_OPACITY
        if (showing !== visible) setVisible(showing)
      }}
      onMouseEnter={() => { if (canHover) onHover(theme) }}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onFocus(index)}
      onClick={() => onSelect(index)}
      style={{
        width: SWATCH_SIZE,
        height: SWATCH_SIZE,
        borderColor: active ? `${theme.preview}aa` : 'rgba(255, 255, 255, 0.1)',
        boxShadow: active
          ? `0 0 20px ${theme.preview}33, 0 4px 12px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255, 255, 255, 0.05)`
          : '0 4px 12px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        zIndex,
        pointerEvents: canHover ? 'auto' : 'none',
      }}
      className="absolute rounded-full bg-surface/85 flex items-center justify-center backdrop-blur-md border cursor-pointer group transition-colors duration-300 focus-visible:outline-hidden focus-visible:ring-2! focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
    >
      <motion.span
        {...animation.dot(active)}
        className="rounded-full flex-shrink-0 relative transition-all duration-300"
        style={{
          background: theme.preview,
          width: dotSize,
          height: dotSize,
          boxShadow: active
            ? `0 0 16px ${theme.preview}66, inset 0 1px 1px rgba(255,255,255,0.2)`
            : '0 2px 4px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
        }}
      />
      {active && (
        <motion.div
          {...animation.ring}
          className="absolute -inset-0.5 border-2 rounded-full pointer-events-none"
          style={{ borderColor: theme.preview }}
        />
      )}
      <span
        className="absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
        style={{
          boxShadow: `0 0 14px 4px ${theme.preview}22`,
          background: `radial-gradient(circle, ${theme.preview}08 0%, transparent 70%)`,
        }}
      />
    </motion.button>
  )
}
