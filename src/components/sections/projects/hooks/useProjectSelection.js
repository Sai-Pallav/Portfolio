import { useEffect, useMemo, useRef, useState } from 'react'
import { projects } from '@/data/projects.js'
import { PROJECT_CATEGORIES } from '../projectsConfig.js'
import { filterProjectsByCategory, resolveLinkedProjectFromHash } from '../projectUtils.js'

function initialSelection() {
  return {
    activeCategory: /** @type {import('@/data/projects.js').ProjectFilterKey} */ ('all'),
    linkedProject: typeof window !== 'undefined' ? resolveLinkedProjectFromHash(window.location.hash) : null,
    spineReplayKey: 0,
    linkRequestKey: 0,
  }
}

function cancelCategoryFrame(frameRef) {
  if (frameRef.current) window.cancelAnimationFrame(frameRef.current)
  frameRef.current = 0
}

export function useProjectSelection() {
  const [selection, setSelection] = useState(initialSelection)
  const [pillCategory, setPillCategory] = useState(selection.activeCategory)
  const committed = useRef(selection)
  const categoryFrameRef = useRef(0)
  const { activeCategory, linkedProject, spineReplayKey, linkRequestKey } = selection

  useEffect(() => {
    function followProjectLink() {
      cancelCategoryFrame(categoryFrameRef)
      const current = committed.current
      const project = resolveLinkedProjectFromHash(window.location.hash)
      const category = project && current.activeCategory !== 'all' ? project.category : current.activeCategory
      setPillCategory(category)

      const next = {
        activeCategory: category,
        linkedProject: project,
        spineReplayKey: current.spineReplayKey + Number(category !== current.activeCategory),
        linkRequestKey: current.linkRequestKey + Number(Boolean(project)),
      }
      committed.current = next
      setSelection(next)
    }

    window.addEventListener('hashchange', followProjectLink)
    return () => {
      window.removeEventListener('hashchange', followProjectLink)
      cancelCategoryFrame(categoryFrameRef)
    }
  }, [])

  useEffect(() => {
    const anchor = linkedProject?.anchor
    if (!anchor) return
    const frame = window.requestAnimationFrame(() => {
      if (committed.current.linkRequestKey !== linkRequestKey || window.location.hash !== '#' + anchor) return
      const target = document.getElementById(anchor)
      if (!target) return
      if (window.lenis) window.lenis.scrollTo(target, { immediate: true, force: true })
      else target.scrollIntoView({ block: 'start', behavior: 'instant' })
      target.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [linkedProject, linkRequestKey])

  /** @param {import('@/data/projects.js').ProjectFilterKey} category */
  function selectCategory(category) {
    cancelCategoryFrame(categoryFrameRef)
    setPillCategory(category)
    if (category === committed.current.activeCategory) return

    categoryFrameRef.current = window.requestAnimationFrame(() => {
      categoryFrameRef.current = window.requestAnimationFrame(() => {
        categoryFrameRef.current = 0
        const current = committed.current
        if (category === current.activeCategory) return

        const excludesLinkedProject = current.linkedProject && category !== 'all' && category !== current.linkedProject.category
        if (excludesLinkedProject) {
          window.history.replaceState(window.history.state, '', '#projects')
        }

        // The spine owns the live motion preference and consumes this committed replay key.
        const next = {
          ...current,
          activeCategory: category,
          linkedProject: excludesLinkedProject ? null : current.linkedProject,
          spineReplayKey: current.spineReplayKey + 1,
        }
        committed.current = next
        setSelection(next)
      })
    })
  }

  const filteredProjects = useMemo(() => filterProjectsByCategory(projects, activeCategory), [activeCategory])
  const pillIndex = Math.max(0, PROJECT_CATEGORIES.findIndex((category) => category.id === pillCategory))

  return { activeCategory, pillCategory, linkedProject, filteredProjects, pillIndex, selectCategory, spineReplayKey }
}
