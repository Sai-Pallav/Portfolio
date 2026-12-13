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
            className="fixed top-5 left-1/2 -translate-x-1/2 z-[95] max-w-[calc(100vw-24px)] rounded-[32px] md:rounded-full overflow-hidden"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-glow)',
              boxShadow: '0 10px 36px rgba(0,0,0,0.45), 0 0 24px -4px var(--accent-glow), inset 0 1px 0 var(--border)',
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
