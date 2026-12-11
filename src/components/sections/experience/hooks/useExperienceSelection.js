import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { ACTIVE_NODE_SCALE, BEAM_NODE_OFFSET } from '../experienceConfig'

/**
 * @typedef {Object} BeamCoords
 * @property {number} nodeIndex
 * @property {number} startX
 * @property {number} startY
 * @property {number} endX
 * @property {number} endY
 * @property {number} width
 * @property {number} height
 */

/**
 * Computes settled EnergyBeam anchor coordinates from a single layout read of
 * the orbit container and target node, using scale-invariant node centering.
 *
 * @param {HTMLDivElement | null} containerEl
 * @param {HTMLButtonElement | null} nodeEl
 * @param {number} index
 * @returns {BeamCoords | null}
 */
function measureBeamCoords(containerEl, nodeEl, index) {
  if (!containerEl || !nodeEl) return null

  const containerRect = containerEl.getBoundingClientRect()
  const nodeRect = nodeEl.getBoundingClientRect()

  const nodeCenterX = nodeRect.left + nodeRect.width / 2 - containerRect.left
  const nodeCenterY = nodeRect.top + nodeRect.height / 2 - containerRect.top

  const settledW = nodeEl.offsetWidth * ACTIVE_NODE_SCALE
  const settledH = nodeEl.offsetHeight * ACTIVE_NODE_SCALE

  return {
    nodeIndex: index,
    startX: containerRect.width / 2,
    startY: containerRect.height / 2,
    endX: nodeCenterX - settledW / 2 + BEAM_NODE_OFFSET,
    endY: nodeCenterY - settledH / 2 + BEAM_NODE_OFFSET,
    width: containerRect.width,
    height: containerRect.height,
  }
}

/**
 * Manages active experience node selection, synchronous beam + panel geometry,
 * focus management, mobile-resize reset, and Escape / outside-pointerdown dismissal.
 *
 * @param {number} itemCount
 * @param {import('react').RefObject<HTMLDivElement | null>} orbitContainerRef
 * @param {boolean} isMobile
 */
export function useExperienceSelection(itemCount, orbitContainerRef, isMobile) {
  const [selectedNodeIndex, setSelectedNodeIndex] = useState(-1)
  const [detailsPosition, setDetailsPosition] = useState(/** @type {'left' | 'right'} */ ('left'))
  const [beamCoords, setBeamCoords] = useState(/** @type {BeamCoords | null} */ (null))
  const [prevIsMobile, setPrevIsMobile] = useState(isMobile)

  const detailsRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const nodeRefs = useRef(/** @type {(HTMLButtonElement | null)[]} */ ([]))
  const selectedIndexRef = useRef(-1)

  // Reset desktop selection state immediately when viewport crosses into mobile
  if (isMobile !== prevIsMobile) {
    setPrevIsMobile(isMobile)
    if (isMobile && selectedNodeIndex !== -1) {
      setSelectedNodeIndex(-1)
      setBeamCoords(null)
    }
  }

  useEffect(() => {
    selectedIndexRef.current = selectedNodeIndex
  }, [selectedNodeIndex])

  const handleNodeSelect = useCallback((index) => {
    if (selectedIndexRef.current === index) {
      selectedIndexRef.current = -1
      setSelectedNodeIndex(-1)
      setBeamCoords(null)
      return
    }

    const nodeEl = nodeRefs.current[index]
    const containerEl = orbitContainerRef.current

    if (nodeEl) {
      const nodeRect = nodeEl.getBoundingClientRect()
      const centerX = window.innerWidth / 2
      const nodeCenterViewportX = nodeRect.left + nodeRect.width / 2
      setDetailsPosition(nodeCenterViewportX >= centerX ? 'left' : 'right')

      if (containerEl) {
        const containerRect = containerEl.getBoundingClientRect()
        const nodeCenterX = nodeCenterViewportX - containerRect.left
        const nodeCenterY = nodeRect.top + nodeRect.height / 2 - containerRect.top
        const settledW = nodeEl.offsetWidth * ACTIVE_NODE_SCALE
        const settledH = nodeEl.offsetHeight * ACTIVE_NODE_SCALE

        setBeamCoords({
          nodeIndex: index,
          startX: containerRect.width / 2,
          startY: containerRect.height / 2,
          endX: nodeCenterX - settledW / 2 + BEAM_NODE_OFFSET,
          endY: nodeCenterY - settledH / 2 + BEAM_NODE_OFFSET,
          width: containerRect.width,
          height: containerRect.height,
        })
      } else {
        setBeamCoords(null)
      }
    } else {
      setBeamCoords(null)
    }

    selectedIndexRef.current = index
    setSelectedNodeIndex(index)
  }, [orbitContainerRef])

  const handleCloseDetails = useCallback(() => {
    const prevIndex = selectedIndexRef.current
    if (prevIndex !== -1 && nodeRefs.current[prevIndex]) {
      nodeRefs.current[prevIndex].focus({ preventScroll: true })
    }
    selectedIndexRef.current = -1
    setSelectedNodeIndex(-1)
    setBeamCoords(null)
  }, [])

  // Re-measure beam anchor only when viewport resizes while a node is selected on desktop
  useEffect(() => {
    if (selectedNodeIndex === -1 || isMobile) return undefined

    const handleResize = () => {
      const next = measureBeamCoords(
        orbitContainerRef.current,
        nodeRefs.current[selectedNodeIndex],
        selectedNodeIndex,
      )
      if (next) setBeamCoords(next)
    }

    window.addEventListener('resize', handleResize, { passive: true })
    return () => window.removeEventListener('resize', handleResize)
  }, [selectedNodeIndex, isMobile, orbitContainerRef])

  // Move focus into panel when it opens; restore on close via handleCloseDetails
  useEffect(() => {
    if (selectedNodeIndex !== -1 && !isMobile && detailsRef.current) {
      // Small timeout to let the enter animation start before focusing
      const timer = setTimeout(() => detailsRef.current?.focus({ preventScroll: true }), 100)
      return () => clearTimeout(timer)
    }
  }, [selectedNodeIndex, isMobile])

  // Escape key closes the details panel
  useEffect(() => {
    if (selectedNodeIndex === -1 || isMobile) return undefined

    const handler = (e) => {
      if (e.key === 'Escape') handleCloseDetails()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [selectedNodeIndex, isMobile, handleCloseDetails])

  // Click anywhere outside closes the details panel (matching toggle behavior)
  useEffect(() => {
    if (selectedNodeIndex === -1 || isMobile) return undefined

    const handleClickOutside = (e) => {
      // If click was inside the details panel, do nothing
      if (detailsRef.current && detailsRef.current.contains(e.target)) {
        return
      }
      // If clicked on the active node, let its own click handler toggle/close it
      if (nodeRefs.current[selectedNodeIndex]?.contains(e.target)) {
        return
      }
      handleCloseDetails()
    }

    const timer = setTimeout(() => {
      document.addEventListener('pointerdown', handleClickOutside)
    }, 50)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', handleClickOutside)
    }
  }, [selectedNodeIndex, isMobile, handleCloseDetails])

  // Stable ref callbacks so memoized ExperienceNode children keep identical callback refs
  const nodeRefCallbacks = useMemo(() => {
    return Array.from({ length: itemCount }).map((_, i) => (el) => {
      // eslint-disable-next-line react-hooks/refs
      nodeRefs.current[i] = el
    })
  }, [itemCount])

  return {
    selectedNodeIndex,
    detailsPosition,
    beamCoords,
    detailsRef,
    nodeRefCallbacks,
    handleNodeSelect,
    handleCloseDetails,
  }
}
