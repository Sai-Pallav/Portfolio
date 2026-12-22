import { useSyncExternalStore } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import { getLenisInstance, subscribeLenis } from '@/utils/navigation'

function subscribeScroll(onChange) {
  let unbind
  function bind() {
    unbind?.()
    const lenis = getLenisInstance()
    if (lenis) {
      unbind = lenis.on('scroll', onChange)
    } else {
      window.addEventListener('scroll', onChange, { passive: true })
      unbind = () => window.removeEventListener('scroll', onChange)
    }
    onChange()
  }

  bind()
  const unsubscribe = subscribeLenis(bind)
  return () => {
    unsubscribe()
    unbind()
  }
}

const getVisibility = () => (getLenisInstance()?.scroll ?? window.scrollY) > 400
const getServerVisibility = () => false

function BackToTop({ isThemePickerOpen }) {
  const prefersReducedMotion = useShellReducedMotion()
  const isVisible = useSyncExternalStore(subscribeScroll, getVisibility, getServerVisibility)

  const scrollToTop = () => {
    const lenis = getLenisInstance()
    if (lenis) {
      lenis.scrollTo(0, prefersReducedMotion ? { immediate: true } : { duration: 1.2 })
      return
    }
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
  }

  return (
    <AnimatePresence>
      {isVisible && !isThemePickerOpen && (
        <motion.button
          onClick={scrollToTop}
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8, y: 20 }}
          transition={prefersReducedMotion ? { duration: 0 } : undefined}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
          className="fixed bottom-24 right-8 z-[999] w-12 h-12 rounded-full bg-surface border border-border text-accent hover:border-accent backdrop-blur-md grid place-items-center shadow-lg transition-colors duration-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          aria-label="Back to top"
          title="Back to top"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 10l7-7m0 0l7 7m-7-7v18" />
          </svg>
        </motion.button>
      )}
    </AnimatePresence>
  )
}

export default BackToTop
