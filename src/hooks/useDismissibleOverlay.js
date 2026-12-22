import { useCallback, useEffect, useEffectEvent } from 'react'

const INTERACTIVE = 'a, button, input, textarea, select, [tabindex]:not([tabindex="-1"]), [contenteditable]'

/**
 * Listen only while a fixed overlay is open. Each container ref marks an
 * inside boundary (including the trigger). Escape and outside interaction
 * return focus to the opener. Navigation can call onClose directly instead.
 * @param {{ isOpen: boolean, onClose: () => void,
 *   containerRefs: import('react').RefObject<HTMLElement | null>[],
 *   returnFocusRef: import('react').RefObject<HTMLElement | null> }} options
 */
export function useDismissibleOverlay({ isOpen, onClose, containerRefs, returnFocusRef }) {
  const dismiss = useCallback(() => {
    onClose()
    returnFocusRef.current?.focus({ preventScroll: true })
  }, [onClose, returnFocusRef])

  const onEscape = useEffectEvent(event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.stopPropagation()
    event.preventDefault()
    dismiss()
  })

  const onOutside = useEffectEvent(event => {
    if (containerRefs.some(ref => ref.current?.contains(event.target))) return
    // Empty space (including the programmatically focusable main landmark)
    // must not steal focus via a mouse down or the compatibility click after a tap.
    if (event.cancelable && !event.target.closest?.(INTERACTIVE)) {
      event.preventDefault()
    }
    dismiss()
  })

  useEffect(() => {
    if (!isOpen) return
    document.addEventListener('keydown', onEscape)
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('touchstart', onOutside, { passive: false })
    return () => {
      document.removeEventListener('keydown', onEscape)
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('touchstart', onOutside)
    }
  }, [isOpen])

  return dismiss
}
