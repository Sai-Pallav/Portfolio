import { memo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import NavbarLinks from './NavbarLinks'

const FloatingNavbar = memo(function FloatingNavbar({
  panelRef, backdropRef, activeSection, isOpen, onClose, onNavClick, animation,
}) {
  // This boundary receives the new state even while Presence retains the old children.
  return (
    <div className="contents" inert={!isOpen}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="backdrop"
            ref={backdropRef}
            aria-hidden="true"
            {...animation.backdrop}
            onClick={onClose}
            className="fixed inset-0 z-[90]"
            style={{ background: 'rgba(0,0,0,0.55)' }}
          />
        )}
        {isOpen && (
          <motion.nav
            key="panel"
            ref={panelRef}
            id="primary-navigation-panel"
            aria-label="Primary navigation"
            {...animation.panel}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-[95] flex items-center justify-center max-w-[calc(100vw-24px)] rounded-[28px] md:rounded-full overflow-hidden"
            style={{
              background: 'color-mix(in srgb, var(--bg-surface) 82%, transparent)',
              backdropFilter: 'blur(16px) saturate(140%)',
              WebkitBackdropFilter: 'blur(16px) saturate(140%)',
              border: '1px solid color-mix(in srgb, var(--text-primary) 10%, var(--border-glow) 45%)',
              boxShadow: '0 12px 36px rgba(0,0,0,0.45), 0 0 24px -6px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.08)',
            }}
          >
            <NavbarLinks activeSection={activeSection} onNavClick={onNavClick} animation={animation} />
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  )
})

export default FloatingNavbar
