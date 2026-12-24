import { useEffect, useRef, useState } from 'react'
import {
  WARMUP_GAP_MS,
  WARMUP_HOLD_MS,
  WARMUP_SETTLE_MS,
  WARMUP_STAGES,
  WARMUP_STEP_FRAMES,
  WARMUP_STEP_MS,
} from '../experienceConfig'

/**
 * @typedef {Object} Warmup
 * @property {'idle' | 'beam' | 'panel' | 'ring' | 'node' | 'done'} stage
 * @property {number} step Progress through the current stage, counted from 1
 * @property {number} orbitSize Width of the orbit box in px, measured as the stage starts
 */

/** @type {Warmup} */
const IDLE = { stage: 'idle', step: 0, orbitSize: 0 }
/** @type {Warmup} */
const DONE = { stage: 'done', step: 0, orbitSize: 0 }

/**
 * Draws each selection effect once, before the first click, so the GPU has already compiled its
 * shaders. Stages run one at a time, only while the orbit is on screen and scrolling has stopped.
 *
 * A stage interrupted by scrolling away runs again on return. A real selection ends the warm-up
 * for good, because the click itself draws everything.
 *
 * @param {{
 *   enabled: boolean,
 *   isSelected: boolean,
 *   targetRef: import('react').RefObject<HTMLElement | null>
 * }} options
 * @returns {Warmup}
 */
export function useExperienceWarmup({ enabled, isSelected, targetRef }) {
  const [warmup, setWarmup] = useState(IDLE)
  const nextStageRef = useRef(0)
  const isDone = warmup === DONE

  // Adjusted during render so a warm-up layer never shares a commit with the real effect
  if (isSelected && !isDone) {
    setWarmup(DONE)
  } else if (!enabled && !isDone && warmup !== IDLE) {
    setWarmup(IDLE)
  }

  useEffect(() => {
    const target = targetRef.current
    if (!enabled || isDone || !target) return undefined

    let timer = 0
    let frame = 0
    let isTargetVisible = false
    let isStageRunning = false
    let quietDelay = WARMUP_SETTLE_MS

    // Restarted by every scroll event, so a stage never starts in the middle of a scroll
    const scheduleNextStage = () => {
      if (isStageRunning) return
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      if (!isTargetVisible) return
      timer = setTimeout(() => {
        frame = requestAnimationFrame(startStage)
      }, quietDelay)
    }

    const startStage = () => {
      isStageRunning = true
      const { name, steps } = WARMUP_STAGES[nextStageRef.current]
      const orbitSize = target.clientWidth

      const runStep = (step) => {
        setWarmup({ stage: name, step, orbitSize })
        const isLastStep = step === steps
        const minDuration = isLastStep ? WARMUP_HOLD_MS : WARMUP_STEP_MS
        const startedAt = performance.now()
        let frames = 0

        // Frames stall while the GPU compiles, so counting them paces the steps to the device
        const countFrame = () => {
          frames += 1
          if (frames < WARMUP_STEP_FRAMES || performance.now() - startedAt < minDuration) {
            frame = requestAnimationFrame(countFrame)
          } else if (isLastStep) {
            finishStage()
          } else {
            runStep(step + 1)
          }
        }
        frame = requestAnimationFrame(countFrame)
      }
      runStep(1)
    }

    const finishStage = () => {
      isStageRunning = false
      nextStageRef.current += 1
      if (nextStageRef.current >= WARMUP_STAGES.length) {
        setWarmup(DONE)
        return
      }
      setWarmup(IDLE)
      quietDelay = WARMUP_GAP_MS
      scheduleNextStage()
    }

    const observer = new IntersectionObserver(([entry]) => {
      isTargetVisible = entry.intersectionRatio >= 0.5
      scheduleNextStage()
    }, { threshold: 0.5 })
    observer.observe(target)
    window.addEventListener('scroll', scheduleNextStage, { passive: true })

    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', scheduleNextStage)
    }
  }, [enabled, isDone, targetRef])

  return warmup
}
