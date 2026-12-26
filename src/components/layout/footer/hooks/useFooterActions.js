import { useCallback } from 'react'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import { getLenisInstance, resolveElementById } from '@/utils/navigation'

function focusContact(section) {
  const name = section.querySelector('input#name:enabled')
  if (name && !name.closest('[inert], [hidden], [aria-hidden="true"]') &&
      name.getClientRects().length && getComputedStyle(name).visibility === 'visible' &&
      name.checkVisibility?.({ checkOpacity: true }) !== false) {
    name.focus({ preventScroll: true })
    if (document.activeElement === name) return
  }

  // The current Contact layout mounts its heading without the optional form.
  const target = section.querySelector('h2') ?? section
  if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus({ preventScroll: true })
}

/** @returns {{ handleStartConversation: () => void }} */
export function useFooterActions() {
  const prefersReducedMotion = useShellReducedMotion()

  const handleStartConversation = useCallback(() => {
    const contact = resolveElementById('contact')
    if (!contact) return

    const lenis = getLenisInstance()
    if (lenis) {
      lenis.scrollTo(contact, { immediate: prefersReducedMotion })
    } else {
      contact.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' })
    }
    // Focus synchronously without interrupting the scroll or retaining a timer.
    focusContact(contact)
  }, [prefersReducedMotion])

  return { handleStartConversation }
}
