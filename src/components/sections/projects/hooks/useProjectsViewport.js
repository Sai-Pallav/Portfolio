import { useEffect, useState } from 'react'
import { PROJECTS_MOBILE_BREAKPOINT, PROJECTS_RESIZE_DEBOUNCE_MS } from '../projectsConfig.js'

export function useProjectsViewport() {
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' ? window.innerWidth < PROJECTS_MOBILE_BREAKPOINT : false
  ))

  useEffect(() => {
    let resizeTimer
    const check = () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        setIsMobile(window.innerWidth < PROJECTS_MOBILE_BREAKPOINT)
      }, PROJECTS_RESIZE_DEBOUNCE_MS)
    }

    window.addEventListener('resize', check)
    return () => {
      clearTimeout(resizeTimer)
      window.removeEventListener('resize', check)
    }
  }, [])

  return isMobile
}
