const ease = [0.23, 1, 0.32, 1]
const tap = { scale: 0.95 }
const fadeOut = { opacity: 0 }
const visible = { opacity: 1 }

export const navbarMotion = {
  reduced: false,
  tap,
  trigger: {
    initial: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -16, scale: 0.85 },
    transition: { duration: 0.25, ease },
  },
  hover: hovered => ({
    animate: { scale: hovered ? 1.05 : 1 }, transition: { duration: 0.25 },
  }),
  sweep: {
    initial: { x: '-100%', opacity: 0 },
    animate: { x: '220%', opacity: [0, 0.6, 0] },
    exit: fadeOut,
    transition: { duration: 0.55, ease: 'easeInOut' },
  },
  backdrop: { initial: fadeOut, animate: visible, exit: fadeOut, transition: { duration: 0.25 } },
  panel: {
    initial: { width: 130, height: 52, opacity: 0.4, borderRadius: 16 },
    animate: { width: 'auto', height: 'auto', opacity: 1, borderRadius: 16 },
    exit: { width: 130, height: 52, opacity: 0 },
    transition: { duration: 0.45, ease },
  },
  link: index => ({
    initial: { opacity: 0, y: -8 },
    animate: { opacity: 1, y: 0 },
    exit: fadeOut,
    transition: { delay: index * 0.04, duration: 0.25 },
    whileHover: { y: -3 },
    whileTap: tap,
  }),
  indicator: { layoutId: 'activeIndicator', transition: { type: 'spring', stiffness: 380, damping: 30 } },
  divider: {
    initial: { opacity: 0, scaleY: 0 }, animate: { opacity: 1, scaleY: 1 },
    exit: fadeOut, transition: { delay: 0.3 },
  },
  resume: {
    initial: { opacity: 0, scale: 0.85 }, animate: { opacity: 1, scale: 1 },
    exit: fadeOut, transition: { delay: 0.32, duration: 0.25 },
    whileHover: { scale: 1.05, y: -2 }, whileTap: tap,
  },
  resumeSweep: {
    initial: { x: '-100%' }, whileHover: { x: '100%' }, transition: { duration: 0.45 },
  },
}

const instant = { duration: 0 }
const still = animate => ({ initial: false, animate, transition: instant })
const staticLink = still({ opacity: 1, y: 0, scale: 1 })

export const reducedNavbarMotion = {
  reduced: true,
  trigger: staticLink,
  hover: () => still({ scale: 1 }),
  backdrop: still(visible),
  panel: still(navbarMotion.panel.animate),
  link: () => staticLink,
  divider: still(navbarMotion.divider.animate),
  resume: staticLink,
  resumeSweep: still({ x: '-100%' }),
}
