import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { themes, DEFAULT_THEME } from '@/data/themes'

const STORAGE_KEY = 'portfolio-theme'

function readTheme() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    return themes.some(t => t.key === saved) ? saved : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

function persistTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Keep the in-memory selection when storage is blocked or full.
  }
}

export function useTheme() {
  const [theme, setTheme] = useState(readTheme)
  const appliedThemeRef = useRef(null)

  useEffect(() => {
    const root = document.documentElement
    const previous = appliedThemeRef.current
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const animate = previous !== null && previous !== theme && !motion?.matches
    let timer

    function finishTransition() {
      clearTimeout(timer)
      motion?.removeEventListener?.('change', finishTransition)
      root.classList.remove('theme-transitioning')
    }

    if (animate) root.classList.add('theme-transitioning')
    root.setAttribute('data-theme', theme)
    appliedThemeRef.current = theme
    persistTheme(theme)

    if (animate) {
      timer = setTimeout(finishTransition, 550)
      motion?.addEventListener?.('change', finishTransition)
    }
    return finishTransition
  }, [theme])

  const cycleTheme = useCallback(() => {
    setTheme(prevTheme => {
      const idx = themes.findIndex(t => t.key === prevTheme)
      const next = themes[(idx + 1) % themes.length]
      return next.key
    })
  }, [])

  const currentTheme = useMemo(() => {
    return themes.find(t => t.key === theme) || themes[0]
  }, [theme])

  const contextValue = useMemo(() => ({
    theme,
    setTheme,
    cycleTheme,
    currentTheme,
    themes
  }), [theme, cycleTheme, currentTheme])

  return contextValue
}
