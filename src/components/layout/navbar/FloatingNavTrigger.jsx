import { memo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import './navbar.css'

const FloatingNavTrigger = memo(function FloatingNavTrigger({ ref, isOpen, onClick, animation }) {
  const [isHovered, setIsHovered] = useState(false)
  const { reduced } = animation
  const floatClass = isHovered ? 'nav-pill-float--paused' : 'nav-pill-float'

  // Keep the disclosure button mounted for aria-expanded and focus restoration.
  // Only the visual pill and its repeating animations exit.
  return (
    <motion.button
      ref={ref}
      type="button"
      aria-expanded={isOpen}
      aria-controls="primary-navigation-panel"
      aria-label="Open navigation menu"
      tabIndex={isOpen ? -1 : 0}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      whileTap={animation.tap}
      transition={animation.trigger.transition}
      className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] cursor-pointer aria-expanded:pointer-events-none focus-visible:rounded-full focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
    >
      <AnimatePresence>
        {!isOpen && (
          <motion.div {...animation.trigger}>
            <motion.div {...animation.hover(isHovered)} className="relative">
              <div
                className={`absolute inset-0 blur-xl rounded-full ${reduced ? '' : 'nav-ambient-glow'}`}
                style={{ background: 'var(--accent)', opacity: 0.35 }}
              />
              <div
                className={`absolute -inset-[2px] rounded-full blur-sm ${reduced ? '' : 'nav-border-glow'}`}
                style={{ background: 'var(--accent)', opacity: 0.5 }}
              />
              <div
                className={`relative flex items-center justify-center px-10 py-3 rounded-full overflow-hidden ${reduced ? '' : floatClass}`}
                style={{ background: 'var(--bg-surface)', border: '1.5px solid var(--border-glow)' }}
              >
                <AnimatePresence>
                  {isHovered && animation.sweep && (
                    <motion.div
                      {...animation.sweep}
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.18) 50%, transparent 60%)',
                      }}
                    />
                  )}
                </AnimatePresence>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${reduced ? '' : 'nav-dot-pulse'}`}
                  style={{ background: 'var(--accent)' }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.button>
  )
})

export default FloatingNavTrigger
