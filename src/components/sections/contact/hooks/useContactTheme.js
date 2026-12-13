import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { getWireThemeConfig, WIRE_THEME_PALETTES } from '../neuralWire/wireThemeConfig'
import { useThemeContext } from '@/context/ThemeContext'

function subscribe(onChange) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

const getSnapshot = () => document.documentElement.getAttribute('data-theme')
const getServerSnapshot = () => null

// The applied attribute also covers overrides made outside the theme picker.
// Resolve it once above both canvases so they always receive the same key.
export function useContactTheme() {
  const { theme } = useThemeContext()
  const appliedTheme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const key = appliedTheme || theme || 'obsidian'
  const initial = useMemo(() => getWireThemeConfig(key), [key])
  const [settled, setSettled] = useState(null)

  // Custom palettes use computed CSS colors. During a root color transition
  // the first read may still describe the previous theme. Share the final
  // sample between the scenes and ignore superseded transitions.
  useLayoutEffect(() => {
    if (Object.hasOwn(WIRE_THEME_PALETTES, key)) return
    let active = true
    const transitions = document.documentElement.getAnimations()
      .filter(animation => animation.transitionProperty?.startsWith('--accent'))
    Promise.allSettled(transitions.map(animation => animation.finished)).then(() => {
      if (active) setSettled({ initial, colors: getWireThemeConfig(key) })
    })
    return () => { active = false }
  }, [initial, key])

  return { key, wireTheme: settled?.initial === initial ? settled.colors : initial }
}
