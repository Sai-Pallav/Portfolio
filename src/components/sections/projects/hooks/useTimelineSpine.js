import { useEffect, useLayoutEffect, useRef } from 'react'
import { animate, useInView, useMotionValue, useTransform } from 'framer-motion'
import { SPINE_DRAW_TRANSITIONS, TIMELINE_VIEWPORT } from '../projectsConfig.js'

/** @param {number} progress */
function getSpineClipPath(progress) {
  return `inset(0 0 ${Math.max(0, (1 - progress) * 100)}% 0)`
}

export function useTimelineSpine(prefersReducedMotion) {
  const timelineRef = useRef(null)
  const timelineInView = useInView(timelineRef, TIMELINE_VIEWPORT)
  const lineProgress = useMotionValue(prefersReducedMotion ? 1 : 0)
  const mobileLineProgress = useMotionValue(prefersReducedMotion ? 1 : 0)
  const lineClipPath = useTransform(lineProgress, getSpineClipPath)
  const mobileLineClipPath = useTransform(mobileLineProgress, getSpineClipPath)

  return { timelineRef, timelineInView, lineProgress, mobileLineProgress, lineClipPath, mobileLineClipPath }
}

export function useTimelineSpineDraw({ spineReplayKey, isMobile, prefersReducedMotion, timelineInView, lineProgress, mobileLineProgress }) {
  const lastReplayKey = useRef(spineReplayKey)

  useLayoutEffect(() => {
    const shouldReplay = lastReplayKey.current !== spineReplayKey
    lastReplayKey.current = spineReplayKey

    if (prefersReducedMotion) {
      lineProgress.jump(1)
      mobileLineProgress.jump(1)
    } else if (shouldReplay) {
      lineProgress.jump(0)
      mobileLineProgress.jump(0)
    }
  }, [spineReplayKey, prefersReducedMotion, lineProgress, mobileLineProgress])

  useEffect(() => {
    if (prefersReducedMotion || !timelineInView) return

    const progress = isMobile ? mobileLineProgress : lineProgress
    if (progress.get() === 1) return

    const transition = isMobile ? SPINE_DRAW_TRANSITIONS.mobile : SPINE_DRAW_TRANSITIONS.desktop
    const controls = animate(progress, 1, transition)
    return () => controls.stop()
  }, [spineReplayKey, isMobile, prefersReducedMotion, timelineInView, lineProgress, mobileLineProgress])
}
