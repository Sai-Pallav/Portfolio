import { memo, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useCinematicNav } from '@/hooks/useCinematicNav'
import { useDismissibleOverlay } from '@/hooks/useDismissibleOverlay'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import { isModifiedClick, resolveElementById } from '@/utils/navigation'
import FloatingNavTrigger from './navbar/FloatingNavTrigger'
import FloatingNavbar from './navbar/FloatingNavbar'
import { navbarMotion, reducedNavbarMotion } from './navbar/navbarMotion'

const Navbar = memo(function Navbar({ activeSection, isOpen: controlledOpen, onOpenChange }) {
  const [localOpen, setLocalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const isOpen = controlledOpen ?? localOpen
  const triggerRef = useRef(null)
  const panelRef = useRef(null)
  const backdropRef = useRef(null)
  const handleNavClick = useCinematicNav()
  const animation = useShellReducedMotion() ? reducedNavbarMotion : navbarMotion

  const changeOpen = useCallback(open => {
    if (!isControlled) setLocalOpen(open)
    onOpenChange?.(open)
  }, [isControlled, onOpenChange])
  const open = useCallback(() => changeOpen(true), [changeOpen])
  const close = useCallback(() => changeOpen(false), [changeOpen])
  const dismiss = useDismissibleOverlay({
    isOpen,
    onClose: close,
    containerRefs: [triggerRef, panelRef, backdropRef],
    returnFocusRef: triggerRef,
  })

  useLayoutEffect(() => {
    if (!isOpen) return
    const panel = panelRef.current
    const link = panel?.querySelector('[aria-current="location"]') ?? panel?.querySelector('a')
    link?.focus({ preventScroll: true })
  }, [isOpen])

  const navigate = useCallback((event, item) => {
    if (isModifiedClick(event)) return
    close()
    handleNavClick(event, item.href)
    const target = resolveElementById(item.id)
    if (!target) return
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
  }, [close, handleNavClick])

  return (
    <>
      <FloatingNavTrigger ref={triggerRef} isOpen={isOpen} onClick={open} animation={animation} />
      <FloatingNavbar
        panelRef={panelRef}
        backdropRef={backdropRef}
        activeSection={activeSection}
        isOpen={isOpen}
        onClose={dismiss}
        onNavClick={navigate}
        animation={animation}
      />
    </>
  )
})

export default Navbar

