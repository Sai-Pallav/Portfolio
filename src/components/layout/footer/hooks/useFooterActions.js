import { useCallback, useEffect, useRef, useState } from 'react'
import { personal } from '@/data/personal'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import { getLenisInstance, resolveElementById } from '@/utils/navigation'

const COPY_CONFIRMATION_MS = 1800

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

/**
 * @returns {{
 *   copiedKey: 'email' | null,
 *   copyAnnouncement: string,
 *   handleEmailClick: () => Promise<void>,
 *   handleStartConversation: () => void
 * }}
 */
export function useFooterActions() {
  const prefersReducedMotion = useShellReducedMotion()
  const [copiedKey, setCopiedKey] = useState(null)
  const isMountedRef = useRef(false)
  const copyRequestIdRef = useRef(0)
  const resetTimerRef = useRef(null)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      copyRequestIdRef.current += 1
      clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }, [])

  const handleEmailClick = useCallback(async () => {
    if (!personal.email) return
    const requestId = ++copyRequestIdRef.current
    clearTimeout(resetTimerRef.current)
    resetTimerRef.current = null
    setCopiedKey(null)

    try {
      const clipboard = navigator.clipboard
      if (!clipboard?.writeText) return
      await clipboard.writeText(personal.email)
    } catch {
      // The anchor still opens the mail client when clipboard access is denied.
      return
    }

    if (!isMountedRef.current || requestId !== copyRequestIdRef.current) return
    setCopiedKey('email')
    resetTimerRef.current = setTimeout(() => {
      resetTimerRef.current = null
      setCopiedKey(null)
    }, COPY_CONFIRMATION_MS)
  }, [])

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

  return {
    copiedKey,
    copyAnnouncement: copiedKey === 'email' ? 'Email address copied to clipboard.' : '',
    handleEmailClick,
    handleStartConversation,
  }
}
