import { useSyncExternalStore } from 'react'

const MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function getSnapshot() {
  return typeof window !== 'undefined' && window.matchMedia?.(MOTION_QUERY).matches === true
}

function subscribe(onChange) {
  const media = window.matchMedia?.(MOTION_QUERY)
  if (!media) return () => {}

  if (media.addEventListener) {
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }

  media.addListener?.(onChange)
  return () => media.removeListener?.(onChange)
}

export function useProjectsReducedMotion() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
