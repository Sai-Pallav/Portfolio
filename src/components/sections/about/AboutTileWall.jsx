import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CubeWallGL, SWAY_FROM } from './cubeWall/CubeWallGL'
import { CHEVRON_COLUMNS, CHEVRON_ROWS } from './cubeWall/chevronDefaults'
import { assignStartCells, cellStep, computeChevron, diagonalReach, projectChevron, restSteps, rowStepsFromEdge } from './cubeWall/chevronLayout'
import { cameraDistance } from './cubeWall/camera'
import { createCubeState, perspectivePull, SEQUENCE_SPACING, START_JITTER, turningState } from './cubeWall/cubeMotion'
import { GAP } from './aboutLayout'

gsap.registerPlugin(ScrollTrigger)

/**
 * New whenever a hot update runs this file again, also for edits in cubeWall/. As the wall's key it
 * rebuilds the wall: in StrictMode, React renders the new code but does not re-run effects, so the
 * renderer would keep the old code until the page is reloaded.
 */
const REVISION = import.meta.env.DEV ? Date.now() : 0
const MAX_TILE_TURN = 0.2
/** Milliseconds without cursor movement after which the next one starts a new stroke. */
const STROKE_PAUSE = 80
const SETTLED_AT = 0.985
/**
 * How far the haze over copy and resting cubes trails the turned tiles, in diagonal steps of the wave. It
 * starts to clear where the last tiles dissolve, so no empty dark band shows between the two.
 */
const MASK_LAG = 0.55
/**
 * Luminance of the outer rows. The row below the first one lies behind the headline, whose blue needs a
 * dark ground, and the steps between the rows are equal, so this also sets the light behind the headline.
 * The lower value is for narrow, tall screens, where the first row itself is behind the headline.
 */
const OUTER_TONE = { open: 0.46, behindCopy: 0.35 }
/**
 * Extra light for the last row, less for the ones above it down to none at the tip. The tops of the lower
 * cubes are seen more edge-on and reflect less, so without it the lower half looks darker than the upper.
 */
const LOWER_LIFT = 0.1
/**
 * Length of the fade from there to fully clear, in diagonal steps. It follows a smoothstep, in the copy's
 * mask (about-scene.css) and in the cubes' shader alike, so neither end of it shows as a line.
 */
const MASK_FEATHER = 1.4
/** The same fade on the resting cubes. */
const HAZE_FEATHER = MASK_FEATHER
/** Visible share of a resting cube from which it follows the cursor. */
const FOLLOWS_FROM = 0.7

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { width: number, height: number }} Plane */
/** @typedef {import('./aboutLayout').WallLayout} WallLayout */
/** @typedef {import('./PhotoCard').PortraitAsset} PortraitAsset */
/** @typedef {ReturnType<typeof import('./aboutConfig').sanitizeAboutConfig>} AboutConfig */

/** @param {Plane} frame @param {PortraitAsset | null} source */
function portraitBounds(frame, source) {
  if (!source || !('width' in source)) return null
  const scale = Math.min(frame.width / source.width, frame.height / source.height)
  const width = source.width * scale
  const height = source.height * scale
  return { x: frame.x + (frame.width - width) / 2, y: frame.y + (frame.height - height) / 2, width, height }
}

/** @param {number} n */
function hash(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Diagonal wave schedule (top-right -> bottom-left) and exact portrait handoff boundaries.
 *
 * @param {WallLayout} layout
 * @param {Plane} portraitRect
 * @param {number} maskLag how far the copy mask trails the cleared tiles, in diagonal steps
 * @param {number} lastRestStep wave step up to which resting cubes reach
 */
function makeWaveSchedule(layout, portraitRect, maskLag, lastRestStep) {
  const { columns, rows, left: gridLeft, top: gridTop, size, pitch, copy } = layout
  const totalSteps = Math.max(0, rows - 1) + Math.max(0, columns - 1)

  // Diagonal coordinate of the wave: a tile's centre sits at its own step number, and larger
  // values open later. Everything (tiles, trailing resting cubes, copy mask) must be done by
  // SETTLED_AT, so the turn length is solved from the longest of the three.
  const diagonal = (/** @type {number} */ x, /** @type {number} */ y) => (
    (y - gridTop - (x - gridLeft)) / pitch + columns - 1
  )
  const maskSteps = maskLag + Math.max(diagonal(copy.x, copy.y + copy.height) + MASK_FEATHER, lastRestStep + HAZE_FEATHER)
  const turns = Math.max(totalSteps, maskSteps) * SEQUENCE_SPACING + 1 + START_JITTER
  const tileTurn = Math.min(MAX_TILE_TURN, SETTLED_AT / turns)
  const step = SEQUENCE_SPACING * tileTurn
  const count = columns * rows
  const starts = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    starts[index] = cellStep(index, columns) * step + hash(index) * START_JITTER * tileTurn
  }

  let portraitStart = Infinity
  let portraitEnd = 0
  for (let row = 0; row < rows; row += 1) {
    const y = gridTop + row * pitch
    for (let column = 0; column < columns; column += 1) {
      const x = gridLeft + column * pitch
      if (
        x < portraitRect.x + portraitRect.width &&
        x + size > portraitRect.x &&
        y < portraitRect.y + portraitRect.height &&
        y + size > portraitRect.y
      ) {
        const start = starts[row * columns + column]
        portraitStart = Math.min(portraitStart, start)
        portraitEnd = Math.max(portraitEnd, start + tileTurn)
      }
    }
  }
  if (!Number.isFinite(portraitStart) || portraitEnd <= portraitStart) {
    portraitStart = 0
    portraitEnd = SETTLED_AT
  }
  // Reveal static DOM portrait only after the last portrait tile is 100% sealed (seal = 1 @ t >= 0.96).
  const portraitHandoffStart = Math.max(portraitStart, portraitEnd - Math.min(0.004, tileTurn * 0.03))

  // The mask is a 225deg gradient on the copy box. Its position is a percentage along that axis,
  // which stays correct under the copy's CSS zoom.
  const maskSpan = (copy.width + copy.height) / pitch
  const maskOrigin = diagonal(copy.x + copy.width, copy.y)
  /** @param {number} progress @returns {number} wave step up to which copy and resting cubes show */
  const hazeAt = (progress) => (progress / tileTurn - 1 - START_JITTER) / SEQUENCE_SPACING - maskLag
  /** @param {number} progress @returns {number} end of the visible part of the copy, 0 -> 1 + feather */
  const maskAt = (progress) => (hazeAt(progress) - maskOrigin) / maskSpan
  const maskFeather = MASK_FEATHER / maskSpan

  return {
    tileTurn, step, starts, portraitHandoffStart, portraitHandoffEnd: portraitEnd, hazeAt, maskAt, maskFeather,
  }
}

/** @param {number} luminance relative luminance @returns {number} factor for sRGB-encoded colour */
function toneFactor(luminance) {
  return luminance ** (1 / 2.2)
}

/**
 * Brightness of a resting cube. It falls in equal steps from the outer rows to the tip. All cubes of a
 * row share one value, so the light follows the shape and not the text.
 *
 * @param {number} row
 * @param {number} brightest luminance of the outer rows
 * @param {number} darkest luminance of the row at the tip
 */
function rowTone(row, brightest, darkest) {
  const outward = 1 - rowStepsFromEdge(row) / rowStepsFromEdge((CHEVRON_ROWS - 1) / 2)
  // Linear, because the silver tops dominate a cube and fade with about the cube of this value (see `open`
  // in CubeWallGL.js), while perceived lightness follows the cube root: the two cancel out.
  const light = darkest + (Math.max(brightest, darkest) - darkest) * outward
  const lift = row > (CHEVRON_ROWS - 1) / 2 ? 1 + LOWER_LIFT * outward : 1
  return toneFactor(Math.min(1, light * lift))
}

/** @param {number} count */
function createRestBuffers(count) {
  return {
    keep: new Uint8Array(count),
    slotStep: new Float32Array(count),
    tiltY: new Float32Array(count),
    tiltX: new Float32Array(count),
    roll: new Float32Array(count),
    lift: new Float32Array(count),
    tone: new Float32Array(count).fill(1),
    offsetX: new Float32Array(count),
    offsetY: new Float32Array(count),
    scaleMul: new Float32Array(count).fill(1),
    shearX: new Float32Array(count),
    shearY: new Float32Array(count),
  }
}

/**
 * Which wall tile becomes the cube of which chevron slot, and how far the haze over copy and cubes must trail the
 * wave so that it reaches no slot whose tile is still turning.
 *
 * @param {WallLayout} layout
 * @param {Plane} portraitRect
 * @param {AboutConfig} config
 */
function planChevron(layout, portraitRect, config) {
  const chevron = computeChevron(layout, portraitRect, config.chevron, config.rows)
  const world = projectChevron(layout, chevron, config.chevron)
  const { columns } = layout
  const reach = diagonalReach(layout, chevron.cubeSize, config.chevron)
  const slotSteps = restSteps(layout, chevron)
  const cells = assignStartCells(layout, portraitRect, chevron, slotSteps.map((step) => step - reach + MASK_LAG))
  let maskLag = MASK_LAG
  for (let slot = 0; slot < cells.length; slot += 1) {
    const cell = cells[slot]
    if (cell < 0) continue
    // The haze is a full turn behind the start of the wave, which is as long as a tile takes.
    maskLag = Math.max(maskLag, cellStep(cell, columns) - (slotSteps[slot] - reach))
  }
  return { chevron, world, cells, slotSteps, reach, maskLag, lastRestStep: Math.max(...slotSteps) + reach }
}

/**
 * Desktop resting pose: every kept wall tile, once it has turned and dissolved like all others, comes back
 * as the cube in one slot of the parametric chevron, rows shifted as configured. All cubes share the same size, depth and rotation.
 *
 * @param {WallLayout} layout
 * @param {ReturnType<typeof planChevron>} plan
 * @param {AboutConfig} config
 */
function computeRestChevron(layout, plan, config) {
  const { columns, rows, left, top, size, pitch } = layout
  const params = config.chevron
  const rest = createRestBuffers(columns * rows)
  const { chevron, world, cells, slotSteps, reach } = plan
  const headlineCovered = chevron.y[0] + chevron.cubeSize / 2 > layout.copy.y
  const brightest = headlineCovered ? OUTER_TONE.behindCopy : OUTER_TONE.open

  for (let slot = 0; slot < cells.length; slot += 1) {
    const index = cells[slot]
    if (index < 0) continue
    rest.keep[index] = 1
    rest.slotStep[index] = slotSteps[slot]
    rest.offsetX[index] = world.x[slot] - (left + (index % columns) * pitch + size / 2)
    rest.offsetY[index] = world.y[slot] - (top + Math.floor(index / columns) * pitch + size / 2)
    // setCube measures lift from the closed pose, whose centre sits half a cube behind z = 0.
    rest.lift[index] = world.z + size / 2
    rest.tiltX[index] = params.restRotX
    rest.tiltY[index] = params.restRotY
    rest.roll[index] = params.restRotZ
    rest.scaleMul[index] = world.scale
    rest.shearX[index] = world.shearX[slot]
    rest.shearY[index] = world.shearY[slot]
    rest.tone[index] = rowTone(Math.floor(slot / CHEVRON_COLUMNS), brightest, config.style.behindCopyTone)
  }
  return { ...rest, chevron, reach }
}

/**
 * @param {{
 *   sectionRef: import('react').RefObject<HTMLElement | null>,
 *   introRef: import('react').RefObject<HTMLDivElement | null>,
 *   portraitRef: import('react').RefObject<HTMLElement | null>,
 *   layout: WallLayout | null,
 *   triggerRef: import('react').RefObject<ScrollTrigger | null>,
 *   resizeProgressRef: import('react').RefObject<number | null>,
 *   portrait: PortraitAsset | null,
 *   scrubEnabled: boolean,
 *   config: AboutConfig,
 *   onWallSnapshot?: (snapshot: { layout: WallLayout, portraitRect: Plane, chevron: ReturnType<typeof computeChevron> }) => void,
 *   onUnsupported: () => void
 * }} props
 */
function Wall({ sectionRef, introRef, portraitRef, layout, triggerRef, resizeProgressRef, portrait, scrubEnabled, config, onWallSnapshot, onUnsupported }) {
  // Held in state, so the renderer is created by the update after the wall is attached. StrictMode
  // replays only the mount, and therefore never opens a second WebGL context.
  const [wall, setWall] = useState(/** @type {HTMLDivElement | null} */(null))
  const glRef = useRef(/** @type {CubeWallGL | null} */(null))
  const image = useMemo(() => (layout ? portraitBounds(layout.portrait, portrait) : null), [layout, portrait])
  const frame = image ?? layout?.portrait ?? null
  const plan = useMemo(
    () => (scrubEnabled && layout?.desktop && frame ? planChevron(layout, frame, config) : null),
    [config, frame, layout, scrubEnabled],
  )
  const maskLag = plan?.maskLag ?? MASK_LAG
  const waveSchedule = useMemo(
    () => (plan && layout && frame ? makeWaveSchedule(layout, frame, maskLag, plan.lastRestStep) : null),
    [frame, layout, maskLag, plan],
  )
  const restData = useMemo(
    () => (plan && layout ? computeRestChevron(layout, plan, config) : null),
    [config, layout, plan],
  )
  const restDataRef = useRef(restData)
  const previewSettledRef = useRef(config.previewSettled)
  const redrawRef = useRef(/** @type {(() => void) | null} */(null))
  const hasSchedule = Boolean(waveSchedule)

  useEffect(() => {
    if (!onWallSnapshot || !layout || !frame || !restData) return
    onWallSnapshot({
      layout,
      portraitRect: frame,
      chevron: restData.chevron,
    })
  }, [frame, layout, onWallSnapshot, restData])

  // One effect owns the renderer: it survives resizes and portrait decodes, and is released on
  // unmount, StrictMode replay or when motion is turned off.
  useLayoutEffect(() => {
    const section = sectionRef.current
    if (!hasSchedule || !section || !wall) return

    const canvas = document.createElement('canvas')
    canvas.className = 'about-wall__gl'
    wall.append(canvas)
    let gl = /** @type {CubeWallGL | null} */ (null)
    try {
      gl = new CubeWallGL(canvas, wall)
    } catch {
      canvas.remove()
      onUnsupported()
      return
    }
    glRef.current = gl

    const visibility = new IntersectionObserver(
      ([entry]) => gl.setVisible(entry.isIntersecting),
      { rootMargin: '200px 0px' },
    )
    visibility.observe(section)

    let last = /** @type {{ x: number, y: number, time: number } | null} */ (null)
    /** The cubes follow a mouse or pen; a finger scrolls. @param {PointerEvent} event */
    const onPointerMove = (event) => {
      if (event.pointerType === 'touch') return
      const { clientX: x, clientY: y, timeStamp: time } = event
      const from = last
      last = { x, y, time }
      // Movement on screen, so scrolling the cubes past a resting cursor does not count.
      if (!from || time - from.time > STROKE_PAUSE || (x === from.x && y === from.y)) return
      const bounds = section.getBoundingClientRect()
      gl.strokeCubes(x - bounds.left, y - bounds.top, x - from.x, y - from.y, Math.max(time - from.time, 4) / 1000)
    }
    const onPointerLeave = () => { last = null }
    section.addEventListener('pointermove', onPointerMove, { passive: true })
    section.addEventListener('pointerleave', onPointerLeave, { passive: true })

    return () => {
      section.removeEventListener('pointermove', onPointerMove)
      section.removeEventListener('pointerleave', onPointerLeave)
      visibility.disconnect()
      glRef.current = null
      gl.dispose()
      canvas.remove()
    }
  }, [hasSchedule, onUnsupported, sectionRef, wall])

  useLayoutEffect(() => {
    const gl = glRef.current
    if (!gl || !layout || !waveSchedule || !scrubEnabled) return
    const section = sectionRef.current
    const intro = introRef.current
    const portraitNode = portraitRef.current
    if (!section || !intro) return

    const { desktop, size, columns, pitch, left, top, width, height } = layout
    const distance = cameraDistance(height)
    const { tileTurn, step, starts, portraitHandoffStart, portraitHandoffEnd, hazeAt, maskAt, maskFeather } = waveSchedule

    gl.setLayout({ ...layout, gap: GAP, desktop })
    gl.setFeather(config.image.feather)
    // `portrait` is set once the <img> has decoded, so the texture can share that element.
    gl.setPortrait(portraitNode?.querySelector('img') ?? null, portraitBounds(layout.portrait, portrait))

    const count = starts.length
    const invTurn = 1 / tileTurn
    const cube = createCubeState()
    // 1 = closed, 2 = turning, 3 = settled, 4 = resting but covered by the haze, 5 = being uncovered
    const writtenPhase = new Uint8Array(count).fill(1)

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ paused: true })
      const wave = { progress: 0 }
      timeline.to(wave, { progress: 1, duration: 1, ease: 'none' }, 0)

      // Single uninterrupted DOM portrait <img> sits behind WebGL: hidden while closed, shown
      // beneath opaque sealed portrait tiles right before portraitHandoffEnd, then WebGL portrait
      // tiles cull cleanly to scale(0, 0, 0) at portraitHandoffEnd.
      if (portraitNode) {
        timeline.fromTo(portraitNode, { opacity: 0 }, {
          opacity: 1, duration: 0.001, ease: 'none', immediateRender: true,
        }, portraitHandoffStart)
      }

      let lastSettled = /** @type {boolean | null} */ (null)
      let refreshProgress = /** @type {number | null} */ (null)
      let ready = false
      let lastProgress = -1

      /** Written to the DOM, because a state update would render the whole section mid-scroll. @param {number} progress */
      const syncSettled = (progress) => {
        const settled = progress >= SETTLED_AT
        if (settled === lastSettled) return
        section.dataset.settled = String(settled)
        lastSettled = settled
      }

      /** @param {ScrollTrigger} trigger @param {number} scroll */
      function progressAtScroll(trigger, scroll) {
        return gsap.utils.clamp(0, 1, (scroll - trigger.start) / (trigger.end - trigger.start))
      }

      let lastMask = ''
      /**
       * Reveal the copy strictly behind the wave. Written in the same call as the cubes, from the
       * same progress, so copy and wall cannot disagree in either scroll direction.
       * @param {number} progress
       */
      function syncMask(progress) {
        const front = maskAt(progress)
        const state = front <= 0 ? 'hidden' : front >= 1 + maskFeather ? 'open' : 'partial'
        if (state !== lastMask) {
          intro.dataset.copyMask = state
          lastMask = state
        }
        if (state === 'partial') {
          intro.style.setProperty('--copy-mask-end', `${(front * 100).toFixed(3)}%`)
          intro.style.setProperty('--copy-mask-start', `${((front - maskFeather) * 100).toFixed(3)}%`)
        }
      }

      function update() {
        const rest = restDataRef.current
        if (!rest) return
        const progress = previewSettledRef.current ? 1 : timeline.time()
        if (ready && progress === lastProgress) return
        lastProgress = progress

        syncSettled(progress)
        syncMask(progress)
        gl.setWave(progress / step)
        const haze = hazeAt(progress)
        gl.setHaze(haze, HAZE_FEATHER)

        // Instant zero-flash cutover once the last portrait tile finishes flipping.
        gl.setPortraitFade(progress >= portraitHandoffEnd ? 0 : 1)

        const { keep, slotStep, reach, tiltY, tiltX, roll, lift, tone, offsetX, offsetY, scaleMul, shearX, shearY } = rest

        for (let index = 0; index < count; index += 1) {
          const t = (progress - starts[index]) * invTurn
          // How far the haze has passed the near corner of a resting cube, and whether it is past the far one.
          const uncovered = haze - (slotStep[index] - reach)
          if (t <= 0) {
            if (writtenPhase[index] === 1) continue
            writtenPhase[index] = 1
            gl.closeCube(index)
          } else if (t < 1) {
            // Every tile turns, also those that come back as resting cubes: the wave has no holes.
            writtenPhase[index] = 2
            // Cell centre from the view axis.
            const x = left + (index % columns) * pitch + size / 2 - width / 2
            const y = top + Math.floor(index / columns) * pitch + size / 2 - height / 2
            turningState(t, cube)
            // Position and size alike, so tiles that turn side by side keep the clearance they have.
            const pull = perspectivePull(cube.lift * size, cube.depth, cube.scale, cube.face, size, distance)
            gl.setCube(
              index,
              cube.yaw,
              cube.lift * size,
              cube.alpha,
              cube.pitch,
              0,
              0,
              0,
              1,
              0,
              true,
              cube.seal,
              -x * pull,
              -y * pull,
              cube.scale * (1 - pull),
              0,
              0,
              cube.depth,
            )
          } else if (!keep[index]) {
            if (writtenPhase[index] === 3) continue
            writtenPhase[index] = 3
            gl.landCube(index)
          } else {
            // Dissolved, and in its slot from now on. The haze gets there later and uncovers it.
            const phase = uncovered <= 0 ? 4 : uncovered >= 2 * reach + HAZE_FEATHER ? 3 : 5
            if (phase !== 5 && writtenPhase[index] === phase) continue
            writtenPhase[index] = phase
            const visible = Math.min(1, Math.max(0, (uncovered - reach) / HAZE_FEATHER))
            const follows = Math.max(0, visible - FOLLOWS_FROM) / (1 - FOLLOWS_FROM)
            gl.setCube(
              index,
              0,
              lift[index],
              // Still covered: not drawn, and it must not hide what is behind it.
              phase === 4 ? 0 : 1,
              0,
              roll[index],
              tiltY[index],
              tiltX[index],
              tone[index],
              phase === 3 ? 1 : SWAY_FROM + (1 - SWAY_FROM) * follows,
              false,
              0,
              offsetX[index],
              offsetY[index],
              scaleMul[index],
              shearX[index],
              shearY[index],
              1,
            )
          }
        }
        gl.render()
      }

      function drawRestFirst() {
        if (restDataRef.current) gl.setDrawFirst(restDataRef.current.keep)
        writtenPhase.fill(0)
      }

      redrawRef.current = () => {
        const trigger = triggerRef.current
        if (previewSettledRef.current) {
          timeline.totalProgress(1, true)
        } else if (trigger) {
          timeline.totalProgress(progressAtScroll(trigger, trigger.scroll()), true)
        }
        drawRestFirst()
        lastProgress = -1
        update()
      }

      timeline.eventCallback('onUpdate', update)
      /** @param {ScrollTrigger} trigger @param {number} rendered */
      function resumeScrub(trigger, rendered) {
        const target = progressAtScroll(trigger, trigger.scroll())
        timeline.totalProgress(previewSettledRef.current ? 1 : rendered, true)
        if (!previewSettledRef.current && Math.abs(rendered - target) > 0.000001) {
          trigger.getTween()?.resetTo('totalProgress', target, rendered)
        }
        lastProgress = -1
        update()
      }

      const trigger = ScrollTrigger.create({
        id: 'about-reveal',
        animation: timeline,
        trigger: section,
        start: desktop ? 'top 80%' : 'top 85%',
        // Desktop finishes when the section fills the screen. Links land there or, once scroll-margin is
        // set, a few pixels further with the section centred; a direct #about load is always complete.
        end: desktop ? 'top top' : 'bottom 105%',
        // Short, because the page scroll is already smoothed; a longer one adds visible lag to it.
        scrub: 0.15,
        invalidateOnRefresh: true,
        onRefreshInit: () => {
          if (ready) refreshProgress = timeline.totalProgress()
        },
        onRefresh: (self) => {
          if (refreshProgress !== null) {
            const rendered = refreshProgress
            refreshProgress = null
            resumeScrub(self, rendered)
          }
        },
      })
      triggerRef.current = trigger
      trigger.refresh()
      const currentProgress = resizeProgressRef.current ?? progressAtScroll(trigger, trigger.scroll())
      resizeProgressRef.current = null
      ready = true
      resumeScrub(trigger, currentProgress)
    })

    return () => {
      redrawRef.current = null
      if (resizeProgressRef.current === null) {
        resizeProgressRef.current = triggerRef.current?.animation?.totalProgress() ?? null
      }
      triggerRef.current = null
      context.revert()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introRef, layout, portraitRef, scrubEnabled, sectionRef, wall, waveSchedule])

  useLayoutEffect(() => {
    restDataRef.current = restData
    previewSettledRef.current = config.previewSettled
    const gl = glRef.current
    if (gl) {
      gl.setFeather(config.image.feather)
      gl.setEdgeFade(restData?.chevron.edgeFade ?? 0)
    }
    redrawRef.current?.()
  }, [restData, config.previewSettled, config.image.feather, wall])

  if (!layout || !waveSchedule) return null
  return (
    <div className="about-wall" aria-hidden="true">
      <div ref={setWall} className="about-wall__tiles" />
    </div>
  )
}

/** @param {Parameters<typeof Wall>[0]} props */
export default function AboutTileWall(props) {
  return <Wall key={REVISION} {...props} />
}
