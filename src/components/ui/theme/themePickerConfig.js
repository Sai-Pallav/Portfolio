import { themes } from '@/data/themes'

export const FAB_SIZE = 48
export const SWATCH_SIZE = 40
export const VISIBLE_COUNT = 4
export const THEME_COUNT = themes.length
export const MAX_OFFSET = Math.max(0, THEME_COUNT - VISIBLE_COUNT)
export const OPEN_MS = 450
export const DISMISS_MS = 350
export const MOMENTUM = 0.15
export const SETTLE_THRESHOLD = 0.001
export const WHEEL_STEP = 0.45
export const WHEEL_SUPPRESSION_MS = 600
export const TOUCH_STEP = 65
export const MOUSE = { minRadius: 55, maxRadius: 110, minAngle: 160, maxAngle: 290 }
export const ORBIT = { radius: 82, start: 169, end: 281, buffer: 0.5 }
export const HIDDEN_OPACITY = 0.01
export const ACTIVE_SCALE = 1.08
export const DOT_SIZE = { active: 18, inactive: 15 }

const collapsed = { opacity: 0, x: 0, y: 0, scale: 0 }
const labelClosed = { opacity: 0, y: 10, scale: 0.95 }
const instant = { duration: 0 }

export const pickerMotion = {
  fab: {
    whileHover: { scale: 1.04, y: -2 },
    whileTap: { scale: 0.95 },
    transition: { type: 'spring', stiffness: 300, damping: 20 },
  },
  icon: open => ({
    animate: open ? { rotate: 180, scale: 0.9 } : { rotate: 0, scale: 1 },
    whileHover: !open ? { rotate: 30, scale: 1.15 } : {},
    transition: { type: 'spring', stiffness: 260, damping: 20 },
  }),
  label: {
    initial: labelClosed, animate: { opacity: 1, y: 0, scale: 1 }, exit: labelClosed,
    transition: { type: 'spring', stiffness: 300, damping: 22 },
  },
  swatch: (index, fullyOpen, active, { canHover, scale, opacity }) => ({
    initial: collapsed,
    exit: {
      ...collapsed,
      transition: { type: 'spring', stiffness: 320, damping: 26, delay: (THEME_COUNT - 1 - index) * 0.025 },
    },
    transition: fullyOpen
      ? {
          x: instant, y: instant,
          scale: { type: 'spring', stiffness: 300, damping: 25 },
          opacity: { duration: 0.12, ease: 'easeOut' },
        }
      : { type: 'spring', stiffness: 260, damping: 22, mass: 0.8, delay: index * 0.045 },
    whileHover: {
      scale: canHover ? (active ? 1.15 : 1.1) : scale,
      transition: { scale: { type: 'spring', stiffness: 350, damping: 18 } },
    },
    whileTap: { scale: opacity > 0 ? 0.92 : 0 },
  }),
  dot: active => active
    ? { animate: { scale: [1, ACTIVE_SCALE, 1] }, transition: { repeat: Infinity, duration: 3, ease: 'easeInOut' } }
    : { animate: { scale: 1 }, transition: { duration: 0.3 } },
  ring: { layoutId: 'activeThemeRing', transition: { type: 'spring', stiffness: 280, damping: 22 } },
}

export const reducedPickerMotion = {
  fab: { transition: instant },
  icon: () => ({ animate: { rotate: 0, scale: 1 }, transition: instant }),
  label: { initial: false, animate: pickerMotion.label.animate, transition: instant },
  swatch: () => ({ initial: false, transition: instant }),
  dot: () => ({ animate: { scale: 1 }, transition: instant }),
  ring: { transition: instant },
}
