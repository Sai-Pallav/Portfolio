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
            className="fixed top-5 left-1/2 -translate-x-1/2 z-[95] flex items-center justify-center max-w-[calc(100vw-24px)] rounded-[28px] md:rounded-full"
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 blur-xl rounded-[28px] md:rounded-full pointer-events-none"
              style={{ background: 'var(--accent)', opacity: 0.22 }}
            />
            <div
              aria-hidden="true"
              className="absolute -inset-[2px] rounded-[28px] md:rounded-full blur-sm pointer-events-none"
              style={{ background: 'var(--accent)', opacity: 0.32 }}
            />
            <div
              className="relative flex items-center justify-center rounded-[28px] md:rounded-full overflow-hidden"
              style={{
                background: 'color-mix(in srgb, var(--bg) 96%, var(--bg-surface) 4%)',
                border: '1.5px solid var(--border-glow)',
              }}
            >
              <NavbarLinks activeSection={activeSection} onNavClick={onNavClick} animation={animation} />
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  )
})

export default FloatingNavbar
