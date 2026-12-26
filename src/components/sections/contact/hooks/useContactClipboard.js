import { useCallback, useEffect, useRef, useState } from 'react'

function copyWithSelection(value) {
  const previousFocus = document.activeElement
  const field = document.createElement('textarea')
  try {
    field.value = value
    field.readOnly = true
    field.tabIndex = -1
    field.style.position = 'fixed'
    field.style.opacity = '0'
    document.body.appendChild(field)
    field.select()
    return document.execCommand('copy') === true
  } catch {
    return false
  } finally {
    field.remove()
    previousFocus?.focus({ preventScroll: true })
  }
}

/**
 * One instance serves the globe and the footer, so both report a copy the same way.
 * Only the most recent request can report a result or reset the feedback.
 * @param {number} resetDelayMs Duration of the success feedback in milliseconds.
 * @returns {{
 *   copiedId: string | null,
 *   announcement: string,
 *   copyText: (id: string, value: string) => Promise<void>
 * }}
 */
export function useContactClipboard(resetDelayMs = 1500) {
  const [copiedId, setCopiedId] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const isMountedRef = useRef(false)
  const requestIdRef = useRef(0)
  const resetTimerRef = useRef(null)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      requestIdRef.current += 1
      clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }, [])

  const copyText = useCallback(async (id, value) => {
    const requestId = ++requestIdRef.current
    const isCurrent = () => isMountedRef.current && requestIdRef.current === requestId
    clearTimeout(resetTimerRef.current)
    resetTimerRef.current = null
    setCopiedId(null)
    setAnnouncement('')

    let copied = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
        copied = true
      }
    } catch {
      // A denied clipboard request may still allow a selection-based copy.
    }

    if (!isCurrent()) return
    if (!copied) copied = copyWithSelection(value)
    if (!isCurrent()) return
    if (!copied) {
      setAnnouncement('Unable to copy email address.')
      return
    }

    setCopiedId(id)
    setAnnouncement('Email address copied to clipboard.')
    resetTimerRef.current = setTimeout(() => {
      if (!isCurrent()) return
      resetTimerRef.current = null
      setCopiedId(null)
      setAnnouncement('')
    }, resetDelayMs)
  }, [resetDelayMs])

  return { copiedId, announcement, copyText }
}
