import { useEffect, useState } from 'react'

/**
 * Loads a component once `enabled`, and keeps it. Nothing is requested before that.
 *
 * @template {import('react').ComponentType<any>} C
 * @param {{ cached: () => C | null, load: () => Promise<C> }} loader
 * @param {boolean} enabled
 */
export function useDeferredComponent(loader, enabled) {
  const [Component, setComponent] = useState(loader.cached)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!enabled || Component) return undefined
    let current = true
    loader.load().then(
      (Loaded) => { if (current) setComponent(() => Loaded) },
      () => { if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [Component, enabled, loader])

  return { Component, failed }
}
