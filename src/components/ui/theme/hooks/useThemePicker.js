import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useThemeContext } from '@/context/ThemeContext'
import { useDismissibleOverlay } from '@/hooks/useDismissibleOverlay'
import { useShellReducedMotion } from '@/hooks/useShellReducedMotion'
import {
  DISMISS_MS, MOMENTUM, OPEN_MS, SETTLE_THRESHOLD, THEME_COUNT, TOUCH_STEP,
  WHEEL_STEP, WHEEL_SUPPRESSION_MS, pickerMotion, reducedPickerMotion,
} from '../themePickerConfig'
import { clampOffset, initialOffset, mouseOffset, swatchGeometry } from '../themePickerGeometry'

function nextIndex(key, index) {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp': return (index + THEME_COUNT - 1) % THEME_COUNT
    case 'ArrowRight':
    case 'ArrowDown': return (index + 1) % THEME_COUNT
    case 'Home': return 0
    case 'End': return THEME_COUNT - 1
    default: return null
  }
}

export function useThemePicker(showPicker, setShowPicker) {
  const { themes, theme, setTheme, currentTheme } = useThemeContext()
  const reduced = useShellReducedMotion()
  const activeIndex = themes.findIndex(t => t.key === theme)
  const pickerRef = useRef(null)
  const fabRef = useRef(null)
  const dismissTimer = useRef(null)
  const touch = useRef(null)
  const lastWheel = useRef(0)
  const [fullyOpen, setFullyOpen] = useState(false)
  const [hovered, setHovered] = useState(null)
  const [offset, setOffset] = useState(null)
  const scrollOffset = offset ?? initialOffset(activeIndex)
  const target = useRef(scrollOffset)
  const current = useRef(scrollOffset)
  const rafIdRef = useRef(null)
  const [focusIndex, setFocusIndex] = useState(null)
  const [keyboardTarget, setKeyboardTarget] = useState(null)

  const cancelDismiss = useCallback(() => {
    clearTimeout(dismissTimer.current)
    dismissTimer.current = null
  }, [])
  const close = useCallback(() => {
    cancelDismiss()
    setShowPicker(false)
  }, [cancelDismiss, setShowPicker])
  const dismiss = useDismissibleOverlay({
    isOpen: showPicker, onClose: close, containerRefs: [pickerRef], returnFocusRef: fabRef,
  })

  function toggle(event) {
    if (showPicker) return dismiss()
    cancelDismiss()
    if (event.detail === 0) setFocusIndex(activeIndex)
    setShowPicker(true)
  }

  // A null offset follows the saved theme until the first interaction of each opening.
  useLayoutEffect(() => {
    if (offset === null) current.current = target.current = scrollOffset
  }, [offset, scrollOffset])

  useLayoutEffect(() => {
    if (!showPicker) return
    const timer = setTimeout(() => setFullyOpen(true), OPEN_MS)
    return () => {
      clearTimeout(timer)
      cancelDismiss()
      touch.current = null
      lastWheel.current = 0
      setFullyOpen(false)
      setHovered(null)
      setFocusIndex(null)
      setKeyboardTarget(null)
      setOffset(null)
    }
  }, [showPicker, cancelDismiss])

  const startMomentum = useCallback(() => {
    if (!showPicker || reduced || rafIdRef.current !== null || target.current === current.current) return

    function step() {
      rafIdRef.current = null
      const diff = target.current - current.current
      if (Math.abs(diff) <= SETTLE_THRESHOLD) {
        if (diff !== 0) {
          current.current = target.current
          setOffset(current.current)
        }
        return
      }
      current.current += diff * MOMENTUM
      setOffset(current.current)
      rafIdRef.current = requestAnimationFrame(step)
    }
    rafIdRef.current = requestAnimationFrame(step)
  }, [showPicker, reduced])

  const moveTo = useCallback((value, keyIndex = null) => {
    setKeyboardTarget(keyIndex)
    target.current = clampOffset(value)
    if (reduced) {
      current.current = target.current
      setOffset(current.current)
    } else {
      startMomentum()
    }
  }, [reduced, startMomentum, setOffset])

  useLayoutEffect(() => {
    if (!showPicker) return
    if (reduced) moveTo(target.current)
    else startMomentum()
    return () => {
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
  }, [showPicker, reduced, moveTo, startMomentum])

  useLayoutEffect(() => {
    if (!showPicker) return

    function wheel(event) {
      if (!pickerRef.current?.contains(event.target)) return
      event.preventDefault()
      lastWheel.current = Date.now()
      setFullyOpen(true)
      moveTo(target.current + Math.sign(event.deltaY) * WHEEL_STEP)
    }
    function track(event) {
      if (!pickerRef.current || Date.now() - lastWheel.current < WHEEL_SUPPRESSION_MS) return
      const rect = pickerRef.current.getBoundingClientRect()
      const value = mouseOffset(event.clientX - (rect.left + rect.width / 2), event.clientY - (rect.top + rect.height / 2))
      if (value !== null) moveTo(value)
    }

    window.addEventListener('wheel', wheel, { passive: false })
    if (fullyOpen) window.addEventListener('mousemove', track)
    return () => {
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('mousemove', track)
    }
  }, [showPicker, fullyOpen, moveTo])

  function startTouch(event) {
    if (!showPicker || event.touches.length !== 1) return
    touch.current = { y: event.touches[0].clientY, offset: target.current }
    setFullyOpen(true)
  }
  function moveTouch(event) {
    if (!touch.current || event.touches.length !== 1) return
    moveTo(touch.current.offset + (touch.current.y - event.touches[0].clientY) / TOUCH_STEP)
  }
  function endTouch() {
    touch.current = null
  }

  const slots = themes.map((_, index) => swatchGeometry(index, scrollOffset, index === activeIndex))
  const preferred = focusIndex ?? activeIndex
  // Keep rapid keys aimed at the requested swatch while it moves onto the arc.
  // ThemeSwatch parks focus on the opener until the destination is visible.
  const tabIndex = keyboardTarget ?? (slots[preferred]?.isHidden === false ? preferred : slots.findIndex(slot => !slot.isHidden))

  function handleKey(event) {
    if (!showPicker || event.metaKey || event.ctrlKey || event.altKey) return
    const index = nextIndex(event.key, tabIndex)
    if (index === null) return
    event.preventDefault()
    cancelDismiss()
    setFullyOpen(true)
    setHovered(null)
    setOffset(current.current)
    moveTo(initialOffset(index), index)
    setFocusIndex(index)
    setTheme(themes[index].key)
  }

  function handleGroupBlur(event) {
    if (keyboardTarget !== null && event.relatedTarget === fabRef.current) return
    if (!event.target.inert && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
      setKeyboardTarget(null)
      setFocusIndex(null)
    }
  }

  function select(index) {
    cancelDismiss()
    setFocusIndex(index)
    setOffset(current.current)
    moveTo(initialOffset(index))
    setTheme(themes[index].key)
    dismissTimer.current = setTimeout(dismiss, DISMISS_MS)
  }

  return {
    themes, activeIndex, currentTheme, hovered, setHovered, slots, fullyOpen,
    tabIndex, focusIndex, setFocusIndex, handleGroupBlur, select, fabRef, toggle,
    animation: reduced ? reducedPickerMotion : pickerMotion,
    pickerProps: {
      ref: pickerRef, onKeyDown: handleKey,
      onTouchStart: startTouch, onTouchMove: moveTouch,
      onTouchEnd: endTouch, onTouchCancel: endTouch,
    },
  }
}
