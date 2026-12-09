import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CubeWallGL } from './cubeWall/CubeWallGL'
import { cubeState, SEQUENCE_SPACING, START_JITTER } from './cubeWall/cubeMotion'
import './about-tile-wall.css'

gsap.registerPlugin(ScrollTrigger)

const GAP = 3.5
const HOVER = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
const DESKTOP = '(min-width: 768px)'
// The last cube finishes its turn here; the rest of the scroll range lets the portrait settle.
const LAST_TILE_END = 0.93
const MIN_TILE_TURN = 0.04
const MAX_TILE_TURN = 0.2
const SETTLED_AT = 0.985
const HOVER_FADE_START = 0.96
const COPY_WINDOWS = {
  headline: [0.32, 0.57],
  lead: [0.48, 0.62],
  bio: [0.62, 0.75],
  details: [0.7, 0.83],
}

const NEUTRAL_POSE = { z: 0, rotationX: 0, rotationY: 0, transformPerspective: 650, opacity: 0 }
const HOVER_RECESS_IN = { opacity: 1, duration: 0.2, ease: 'power2.out', overwrite: true }
const HOVER_BLOCK_IN = { z: 11, rotationX: -4, rotationY: 5, opacity: 1, duration: 0.24, ease: 'power2.out', overwrite: true }

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { width: number, height: number }} Plane */
/** @typedef {Plane & { stage: keyof typeof COPY_WINDOWS }} LineBox */
/** @typedef {ReturnType<typeof measure>} WallLayout */
/** @typedef {import('./PhotoCard').PortraitAsset} PortraitAsset */
/** @typedef {import('react').CSSProperties & Record<`--${string}`, string | number | undefined>} WallStyle */

/**
 * @param {HTMLElement} section
 * @param {HTMLDivElement} content
 * @param {HTMLElement} figure
 * @param {HTMLDivElement} intro
 */
function measure(section, content, figure, intro, desktop = false, scrubEnabled = true) {
  let bounds = section.getBoundingClientRect()
  const { width } = bounds
  const styles = getComputedStyle(section)
  const paddingTop = parseFloat(styles.paddingTop) || 0
  const paddingBottom = parseFloat(styles.paddingBottom) || 0
  const contentBox = content.getBoundingClientRect()
  const naturalHeight = contentBox.height + paddingTop + paddingBottom

  const target = desktop ? 96 : 80
  const columns = Math.max(5, Math.round((width - GAP) / (target + GAP)))
  const size = (width - (columns + 1) * GAP) / columns
  const pitch = size + GAP
  const left = (width - (columns * pitch - GAP)) / 2

  let rows
  let appliedHeight = 0
  if (scrubEnabled) {
    // Leave a clean 16px framing margin at top and bottom so Row 1 has breathing room below
    // the Hero boundary and rotating cubes stay clear of the top edge, while sizing the
    // section height to an exact integer number of square rows.
    const outerGapY = 16
    const minGridHeight = Math.max(naturalHeight - 2 * outerGapY, size)
    rows = Math.max(3, Math.ceil((minGridHeight + GAP) / pitch))
    const sectionHeight = rows * pitch - GAP + 2 * outerGapY
    appliedHeight = sectionHeight
    if (Math.abs(bounds.height - sectionHeight) > 0.5) {
      section.style.setProperty('--about-section-height', `${sectionHeight.toFixed(2)}px`)
      bounds = section.getBoundingClientRect()
    }
  } else {
    section.style.removeProperty('--about-section-height')
    bounds = section.getBoundingClientRect()
    rows = Math.max(3, Math.floor((bounds.height - GAP) / pitch))
  }

  const { height } = bounds
  const docLeft = bounds.left + window.scrollX
  const docTop = bounds.top + window.scrollY
  const box = (/** @type {HTMLElement} */ node) => {
    const { left: nodeLeft, top: nodeTop, width: nodeWidth, height: nodeHeight } = node.getBoundingClientRect()
    return { x: nodeLeft - bounds.left, y: nodeTop - bounds.top, width: nodeWidth, height: nodeHeight }
  }
  const top = (height - (rows * pitch - GAP)) / 2
  const portrait = box(figure)
  const copy = box(intro)
  const heading = box(intro.querySelector('h2') ?? intro)
  /** @type {LineBox[]} */
  const lineBoxes = []
  for (const line of intro.querySelectorAll('[data-about-line]')) {
    const r = line.getBoundingClientRect()
    const stage = /** @type {keyof typeof COPY_WINDOWS} */ (line.getAttribute('data-about-line'))
    lineBoxes.push({ x: r.left - bounds.left, y: r.top - bounds.top, width: r.width, height: r.height, stage })
  }
  const key = [Number(desktop), Number(scrubEnabled), width, height, left, top, ...Object.values(portrait), ...Object.values(copy)]
    .map((value) => value.toFixed(2)).join(':')

  return {
    width, height, columns, rows, size, pitch, left, top,
    portrait, copy, heading, lineBoxes, desktop, docLeft, docTop, appliedHeight, key,
  }
}

/** @param {Plane} frame @param {PortraitAsset | null} source */
function portraitBounds(frame, source) {
  if (!source || !('width' in source)) return null
  const scale = Math.min(frame.width / source.width, frame.height / source.height)
  const width = source.width * scale
  const height = source.height * scale

  // Match the centered object-fit placement so the visible slices and image agree.
  return { x: frame.x + (frame.width - width) / 2, y: frame.y + (frame.height - height) / 2, width, height }
}

/** @param {HTMLImageElement} source @param {Plane} image */
function samplePortrait(source, image) {
  const canvas = document.createElement('canvas')
  const width = 192
  const height = Math.max(1, Math.round(width * source.naturalHeight / source.naturalWidth))
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    return (/** @type {number} */ x, /** @type {number} */ y) => (
      x >= image.x && x < image.x + image.width && y >= image.y && y < image.y + image.height
    )
  }
  context.drawImage(source, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)
  // Store only a compact 1-byte alpha mask so the RGBA ImageData buffer can be GC'd immediately.
  const alphaMask = new Uint8Array(width * height)
  for (let i = 0; i < alphaMask.length; i += 1) {
    alphaMask[i] = data[i * 4 + 3] > 40 ? 1 : 0
  }
  const invW = width / image.width
  const invH = height / image.height
  const imgX = image.x
  const imgY = image.y

  return (/** @type {number} */ x, /** @type {number} */ y) => {
    const column = Math.floor((x - imgX) * invW)
    const row = Math.floor((y - imgY) * invH)
    return column >= 0 && column < width && row >= 0 && row < height && alphaMask[row * width + column] === 1
  }
}

/** @param {number} n */
function hash(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/**
 * The wave runs from the top-right corner to the bottom-left. A turning cube sweeps a circle wider
 * than its grid pitch, so two cubes that are neighbours *along the axis it sweeps* must never turn
 * together: each one waits until the previous has been pushed back flush (SEQUENCE_SPACING of a
 * turn). Cubes that are neighbours across that axis can turn side by side.
 *
 * So the flip axis is chosen to put that sequencing along the shorter side of the grid: a
 * horizontal axis (cubes tip forward and down) on wide desktop walls, a vertical axis on the
 * narrow mobile wall. The wave then covers the whole grid in the scroll range with the longest
 * turn that still keeps neighbours apart.
 *
 * @param {WallLayout} layout
 */
function makeSchedule(layout) {
  const { columns, rows, desktop, portrait, copy, heading, size, pitch, left, top } = layout
  const axis = /** @type {'x' | 'y'} */ (desktop ? 'x' : 'y')
  const sequenced = axis === 'x' ? rows : columns
  const across = axis === 'x' ? columns : rows
  // Along the sequenced axis: (sequenced - 1) steps. The other axis spans the same duration so the
  // front reads as a diagonal; the last cube's turn must still end by LAST_TILE_END.
  const tileTurn = gsap.utils.clamp(
    MIN_TILE_TURN, MAX_TILE_TURN, LAST_TILE_END / (1 + 2 * (sequenced - 1) * SEQUENCE_SPACING),
  )
  const stepAlong = SEQUENCE_SPACING * tileTurn
  const stepAcross = across > 1 ? (sequenced - 1) * stepAlong / (across - 1) : 0
  // Fractional coordinates are allowed so the headline's position can be queried too.
  const startAt = (/** @type {number} */ column, /** @type {number} */ row) => {
    const fromRight = columns - 1 - column
    return axis === 'x' ? row * stepAlong + fromRight * stepAcross : fromRight * stepAlong + row * stepAcross
  }
  const canHoldText = desktop && copy.x < portrait.x && copy.y < portrait.y + portrait.height
  const headingColumn = (heading.x + heading.width / 2 - left - size / 2) / pitch
  const headingRow = (heading.y + heading.height / 2 - top - size / 2) / pitch
  const textHold = canHoldText ? gsap.utils.clamp(
    COPY_WINDOWS.headline[0], COPY_WINDOWS.headline[1],
    startAt(headingColumn, headingRow) + tileTurn / 2,
  ) : null
  const count = columns * rows
  const starts = new Float32Array(count)
  const seeds = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    const seed = hash(index)
    seeds[index] = seed
    // Per-cube timing variance. Its range stays inside the margin SEQUENCE_SPACING leaves, so
    // it can never bring two neighbours' turns into contact.
    starts[index] = startAt(index % columns, Math.floor(index / columns)) + (seed - 0.5) * START_JITTER * tileTurn
      + START_JITTER * tileTurn / 2
  }
  return { axis, tileTurn, starts, seeds, textHold }
}

/**
 * @param {{
 *   sectionRef: import('react').RefObject<HTMLElement | null>,
 *   contentRef: import('react').RefObject<HTMLDivElement | null>,
 *   introRef: import('react').RefObject<HTMLDivElement | null>,
 *   portraitRef: import('react').RefObject<HTMLElement | null>,
 *   portrait: PortraitAsset | null,
 *   scrubEnabled: boolean,
 *   onSettled: (settled: boolean) => void,
 *   onUnsupported: () => void
 * }} props
 */
export default function AboutTileWall({ sectionRef, contentRef, introRef, portraitRef, portrait, scrubEnabled, onSettled, onUnsupported }) {
  const wallRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const liftsRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const glRef = useRef(/** @type {CubeWallGL | null} */ (null))
  const canvasRef = useRef(/** @type {HTMLCanvasElement | null} */ (null))
  const geometryKey = useRef(/** @type {string | null} */ (null))
  const triggerRef = useRef(/** @type {ScrollTrigger | null} */ (null))
  const resizeProgress = useRef(/** @type {number | null} */ (null))
  const sectionDocPos = useRef({ left: 0, top: 0 })
  const hover = useRef({
    enabled: false,
    clear: /** @type {(() => void) | null} */ (null),
    reset: /** @type {(() => void) | null} */ (null),
  })
  const [layout, setLayout] = useState(/** @type {WallLayout | null} */ (null))
  const schedule = useMemo(() => scrubEnabled && layout ? makeSchedule(layout) : null, [layout, scrubEnabled])
  const image = layout && portraitBounds(layout.portrait, portrait)
  const frame = image ?? layout?.portrait

  useEffect(() => {
    const section = sectionRef.current
    const content = contentRef.current
    const figure = portraitRef.current
    const intro = introRef.current
    if (!section || !content || !figure || !intro) return

    const media = gsap.matchMedia()
    media.add({ desktop: DESKTOP, any: 'all' }, ({ conditions }) => {
      const desktop = Boolean(conditions?.desktop)
      let timer = 0
      let lastWidth = 0
      let lastAppliedHeight = 0
      const update = () => {
        const next = measure(section, content, figure, intro, desktop, scrubEnabled)
        if (next.size <= 0) return
        lastWidth = next.width
        lastAppliedHeight = next.appliedHeight
        sectionDocPos.current.left = next.docLeft
        sectionDocPos.current.top = next.docTop
        if (next.key === geometryKey.current) {
          triggerRef.current?.refresh()
          return
        }
        resizeProgress.current = triggerRef.current?.animation?.totalProgress() ?? null
        geometryKey.current = next.key
        setLayout(next)
      }
      /** @param {ResizeObserverEntry[]} [entries] */
      const scheduleMeasure = (entries) => {
        // Ignore the immediate self-echo caused by setting --about-section-height when width is unchanged.
        if (entries && entries.length === 1 && entries[0].target === section && lastAppliedHeight > 0) {
          const rect = entries[0].contentRect
          if (Math.abs(rect.width - lastWidth) < 0.5 && Math.abs(rect.height - lastAppliedHeight) < 0.5) {
            return
          }
        }
        window.clearTimeout(timer)
        if (geometryKey.current === null) update()
        else timer = window.setTimeout(update, 120)
      }
      const observer = new ResizeObserver(scheduleMeasure)
      observer.observe(section)
      observer.observe(content)
      observer.observe(figure)
      observer.observe(intro)
      scheduleMeasure()
      return () => {
        observer.disconnect()
        window.clearTimeout(timer)
      }
    })
    return () => {
      media.revert()
      section.style.removeProperty('--about-section-height')
    }
  }, [contentRef, introRef, portraitRef, scrubEnabled, sectionRef])

  // Manage the WebGL renderer lifecycle independently of layout/portrait updates so shaders and
  // the WebGL context stay warm across resizes and portrait decoding.
  useLayoutEffect(() => {
    const section = sectionRef.current
    const wall = wallRef.current
    if (!scrubEnabled || !section || !wall) return

    let gl = glRef.current
    if (!gl) {
      const canvas = document.createElement('canvas')
      canvas.className = 'about-wall__gl'
      try {
        wall.prepend(canvas)
        gl = new CubeWallGL(canvas, wall)
        glRef.current = gl
        canvasRef.current = canvas
      } catch {
        canvas.remove()
        onUnsupported()
        return
      }
    }

    const visibility = new IntersectionObserver(
      ([entry]) => glRef.current?.setVisible(entry.isIntersecting),
      { rootMargin: '200px 0px' },
    )
    visibility.observe(section)

    return () => {
      visibility.disconnect()
    }
  }, [layout, onUnsupported, scrubEnabled, sectionRef])

  // Dispose WebGL resources strictly on unmount or when scrubEnabled turns off.
  useEffect(() => {
    if (scrubEnabled) return
    const gl = glRef.current
    if (gl) {
      gl.dispose()
      glRef.current = null
    }
    if (canvasRef.current) {
      canvasRef.current.remove()
      canvasRef.current = null
    }
  }, [scrubEnabled])

  useEffect(() => {
    return () => {
      const gl = glRef.current
      if (gl) {
        gl.dispose()
        glRef.current = null
      }
      if (canvasRef.current) {
        canvasRef.current.remove()
        canvasRef.current = null
      }
    }
  }, [])

  // Upload the portrait texture to the existing WebGL context once decoded, avoiding context churn.
  useEffect(() => {
    const gl = glRef.current
    if (!gl || !layout || !scrubEnabled) return
    const imgRect = portraitBounds(layout.portrait, portrait)
    if (!imgRect || !portrait?.src) return

    const existingImg = portraitRef.current?.querySelector('img')
    if (existingImg && existingImg.complete && existingImg.naturalWidth > 0) {
      gl.setPortrait(existingImg, imgRect)
      gl.render()
      return
    }

    let cancelled = false
    const textureImg = new Image()
    textureImg.decoding = 'async'
    textureImg.src = portrait.src
    textureImg.decode().then(() => {
      if (cancelled || gl.disposed) return
      gl.setPortrait(textureImg, imgRect)
      gl.render()
    }).catch(() => {})
    return () => { cancelled = true }
  }, [layout, portrait, portraitRef, scrubEnabled])

  useLayoutEffect(() => {
    const gl = glRef.current
    if (!gl || !layout || !schedule || !scrubEnabled) return
    const section = sectionRef.current
    const intro = introRef.current
    const wall = wallRef.current
    if (!section || !intro || !wall) return

    const lifts = liftsRef.current
    const lines = intro.querySelectorAll('[data-about-line]')
    const { desktop, size, pitch, left: gridLeft, top: gridTop, lineBoxes } = layout
    const { tileTurn, textHold, starts, seeds, axis } = schedule
    const stacked = layout.copy.y >= layout.portrait.y + layout.portrait.height

    gl.setLayout({ ...layout, gap: GAP, axis, desktop })
    const imgRect = portraitBounds(layout.portrait, portrait)
    if (imgRect && portrait?.src) {
      const existingImg = portraitRef.current?.querySelector('img')
      if (existingImg && existingImg.complete && existingImg.naturalWidth > 0) {
        gl.setPortrait(existingImg, imgRect)
      }
    }

    const count = starts.length
    const invTurn = 1 / tileTurn
    const cube = { yaw: 0, lift: 0, alpha: 1 }
    // 0 = unwritten, 1 = settled at 0 (yaw=0, alpha=1), 2 = active (0<t<1), 3 = settled at 1 (yaw=180, alpha=0).
    // gl.setLayout initialized all cubes to the closed 0 pose.
    const writtenPhase = new Uint8Array(count).fill(1)
    const scheduleOrder = Array.from({ length: count }, (_, index) => index).sort((a, b) => starts[a] - starts[b])
    const hoverGate = hover.current

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ paused: true })
      const wave = { progress: 0 }
      timeline.to(wave, { progress: 1, duration: 1, ease: 'none' }, 0)

      let previousEntrance = 0
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i]
        const box = lineBoxes[i]
        if (!box) continue
        const left = box.x
        const topEdge = box.y
        const crossing = scheduleOrder.filter((index) => {
          const x = gridLeft + (index % layout.columns) * pitch
          const y = gridTop + Math.floor(index / layout.columns) * pitch
          return x + size > left && x < left + box.width && y + size > topEdge && y < topEdge + box.height
        }).map((index) => starts[index] + tileTurn * 0.52)
        const stage = box.stage
        const [earliest, latest] = COPY_WINDOWS[stage]
        const localOpening = crossing[Math.floor(crossing.length * 0.35)] ?? earliest
        const entrance = stage === 'headline' && textHold !== null
          ? textHold
          : Math.min(latest, Math.max(earliest, previousEntrance + 0.045, localOpening))
        timeline.fromTo(line, { opacity: 0, x: stacked ? 0 : 8, y: -6 }, {
          opacity: 1, x: 0, y: 0, duration: 0.16, ease: 'sine.out', immediateRender: false,
        }, entrance)
        previousEntrance = entrance
      }

      // Every cube has dissolved into the DOM portrait well before this; the layer is then switched off.
      timeline.to(wall, {
        autoAlpha: 0, duration: 0.065, ease: 'sine.inOut',
      }, SETTLED_AT - 0.065)
      if (lifts) timeline.to(lifts, { opacity: 1, duration: SETTLED_AT - HOVER_FADE_START, ease: 'sine.inOut' }, HOVER_FADE_START)

      let lastSettled = /** @type {boolean | null} */ (null)
      let refreshProgress = /** @type {number | null} */ (null)
      let ready = false
      let hoverMayShow = false
      let lastProgress = -1

      /** @param {number} scrollProgress */
      function syncHover(scrollProgress) {
        const settled = scrollProgress >= SETTLED_AT && timeline.progress() >= SETTLED_AT
        if (settled === lastSettled) return
        hoverGate.enabled = settled
        if (!settled) hoverGate.clear?.()
        onSettled(settled)
        lastSettled = settled
      }

      /** @param {ScrollTrigger} trigger @param {number} scroll */
      function progressAtScroll(trigger, scroll) {
        return gsap.utils.clamp(0, 1, (scroll - trigger.start) / (trigger.end - trigger.start))
      }

      function update() {
        const progress = timeline.time()
        if (ready && progress === lastProgress) return
        lastProgress = progress

        const trigger = triggerRef.current
        const scroll = trigger?.scroll() ?? window.scrollY
        syncHover(trigger ? progressAtScroll(trigger, scroll) : progress)

        // The lift layer fades to zero before any scrubbed cube turns back.
        if (hoverMayShow && progress <= HOVER_FADE_START) hoverGate.reset?.()
        hoverMayShow = progress > HOVER_FADE_START

        const isSettled = progress >= SETTLED_AT
        gl.setSettled(isSettled)

        // The whole wall is a pure function of the scrub position, so it reverses exactly.
        // Cubes already settled at 0 or 1 skip matrix/trig recalculation entirely.
        for (let index = 0; index < count; index += 1) {
          const t = (progress - starts[index]) * invTurn
          if (t <= 0) {
            if (writtenPhase[index] === 1) continue
            writtenPhase[index] = 1
            gl.setCube(index, 0, 0, 1, 1)
          } else if (t >= 1) {
            if (writtenPhase[index] === 3) continue
            writtenPhase[index] = 3
            gl.setCube(index, 180, 0, 0, 0)
          } else {
            writtenPhase[index] = 2
            cubeState(t, seeds[index], cube)
            gl.setCube(index, cube.yaw, cube.lift * size, cube.alpha, cube.alpha)
          }
        }
        gl.render()
      }

      timeline.eventCallback('onUpdate', update)
      /** @param {ScrollTrigger} trigger @param {number} rendered */
      function resumeScrub(trigger, rendered) {
        const target = progressAtScroll(trigger, trigger.scroll())
        timeline.totalProgress(rendered, true)
        if (Math.abs(rendered - target) > 0.000001) {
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
        end: desktop ? 'center center' : 'center 46%',
        scrub: 0.6,
        invalidateOnRefresh: true,
        onUpdate: (self) => syncHover(self.progress),
        onRefreshInit: () => {
          if (ready) refreshProgress = timeline.totalProgress()
        },
        onRefresh: (self) => {
          const bounds = section.getBoundingClientRect()
          sectionDocPos.current.left = bounds.left + window.scrollX
          sectionDocPos.current.top = bounds.top + window.scrollY
          if (refreshProgress !== null) {
            const rendered = refreshProgress
            refreshProgress = null
            resumeScrub(self, rendered)
          }
        },
      })
      triggerRef.current = trigger
      trigger.refresh()
      const currentProgress = resizeProgress.current ?? progressAtScroll(trigger, trigger.scroll())
      resizeProgress.current = null
      ready = true
      resumeScrub(trigger, currentProgress)
    })

    return () => {
      hoverGate.enabled = false
      hoverGate.clear?.()
      if (resizeProgress.current === null) {
        resizeProgress.current = triggerRef.current?.animation?.totalProgress() ?? null
      }
      triggerRef.current = null
      context.revert()
    }
    // `portrait` is intentionally omitted: portrait texture uploads are handled without rebuilding the timeline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introRef, layout, onSettled, portraitRef, schedule, scrubEnabled, sectionRef])

  useEffect(() => {
    if (!scrubEnabled || !layout) return
    const section = sectionRef.current
    const source = portraitRef.current?.querySelector('img')
    const imgRect = portraitBounds(layout.portrait, portrait)
    if (!section || !imgRect || !source) return

    const { columns, rows, pitch, left, top } = layout
    const media = window.matchMedia(HOVER)
    const hoverGate = hover.current
    const lifts = Array.from(liftsRef.current?.querySelectorAll('.about-wall__lift') ?? []).flatMap((root) => {
      const recess = /** @type {HTMLElement | null} */ (root.querySelector('.about-wall__recess'))
      const block = /** @type {HTMLElement | null} */ (root.querySelector('.about-wall__block'))
      const slice = /** @type {HTMLElement | null} */ (root.querySelector('.about-wall__slice'))
      return recess && block && slice ? [{ root, recess, block, slice, index: -1, active: false }] : []
    })

    let contains = /** @type {ReturnType<typeof samplePortrait> | undefined} */ (undefined)
    let idleSamplerHandle = 0
    if (source.complete && source.naturalWidth > 0) {
      if (typeof window.requestIdleCallback === 'function') {
        idleSamplerHandle = window.requestIdleCallback(() => {
          contains ??= samplePortrait(source, imgRect)
        })
      } else {
        idleSamplerHandle = window.setTimeout(() => {
          contains ??= samplePortrait(source, imgRect)
        }, 0)
      }
    }

    let activeIndex = -1
    let frameId = 0
    let pointerX = 0
    let pointerY = 0

    /** @param {typeof lifts[number]} slot */
    function clearWillChangeIfIdle(slot) {
      if (!slot.active) {
        slot.block.style.willChange = ''
        slot.recess.style.willChange = ''
      }
    }

    /** @param {number} index */
    function showTile(index) {
      if (index === activeIndex) return
      activeIndex = index
      for (const slot of lifts) {
        if (!slot.active || slot.index === index) continue
        slot.active = false
        gsap.to(slot.recess, { opacity: 0, duration: 0.26, ease: 'power2.out', overwrite: true })
        gsap.to(slot.block, {
          ...NEUTRAL_POSE,
          duration: 0.26,
          ease: 'power2.out',
          overwrite: true,
          onComplete: () => clearWillChangeIfIdle(slot),
        })
      }
      if (index < 0) return

      const slot = lifts.find(item => item.index === index) ??
        lifts.find(item => !item.active && !gsap.isTweening(item.block)) ??
        lifts.find(item => !item.active)
      if (!slot) return
      const x = left + (index % columns) * pitch
      const y = top + Math.floor(index / columns) * pitch
      if (slot.index !== index) {
        gsap.killTweensOf([slot.recess, slot.block])
        gsap.set(slot.root, { x, y, '--lift-surface-x': `${-x}px`, '--lift-surface-y': `${-y}px` })
        gsap.set(slot.recess, { opacity: 0 })
        gsap.set(slot.block, NEUTRAL_POSE)
        gsap.set(slot.slice, { backgroundPosition: `${imgRect.x - x}px ${imgRect.y - y}px`, maskPosition: `0 ${imgRect.y - y}px` })
        slot.index = index
      }
      slot.active = true
      slot.recess.style.willChange = 'opacity'
      slot.block.style.willChange = 'transform, opacity'
      gsap.to(slot.recess, HOVER_RECESS_IN)
      gsap.to(slot.block, HOVER_BLOCK_IN)
    }

    function clear() {
      window.cancelAnimationFrame(frameId)
      frameId = 0
      showTile(-1)
    }

    function reset() {
      window.cancelAnimationFrame(frameId)
      frameId = 0
      activeIndex = -1
      for (const slot of lifts) {
        slot.active = false
        gsap.killTweensOf([slot.recess, slot.block])
        gsap.set(slot.recess, { opacity: 0 })
        gsap.set(slot.block, NEUTRAL_POSE)
        slot.recess.style.willChange = ''
        slot.block.style.willChange = ''
      }
    }

    function updateHover() {
      frameId = 0
      if (!hoverGate.enabled) return
      const docPos = sectionDocPos.current
      const x = pointerX - (docPos.left - window.scrollX)
      const y = pointerY - (docPos.top - window.scrollY)
      contains ??= samplePortrait(source, imgRect)
      if (!contains(x, y)) {
        showTile(-1)
        return
      }

      const column = Math.max(0, Math.min(columns - 1, Math.floor((x - left + GAP / 2) / pitch)))
      const row = Math.max(0, Math.min(rows - 1, Math.floor((y - top + GAP / 2) / pitch)))
      showTile(row * columns + column)
    }

    /** @param {PointerEvent} event */
    function move(event) {
      if (!hoverGate.enabled || !media.matches || event.pointerType === 'touch') return
      if (event.buttons !== 0) {
        clear()
        return
      }
      pointerX = event.clientX
      pointerY = event.clientY
      if (!frameId) frameId = window.requestAnimationFrame(updateHover)
    }

    section.addEventListener('pointermove', move, { passive: true })
    hoverGate.clear = clear
    hoverGate.reset = reset
    section.addEventListener('pointerleave', clear)
    section.addEventListener('pointercancel', clear)
    window.addEventListener('scroll', clear, { passive: true })
    media.addEventListener('change', clear)
    return () => {
      if (idleSamplerHandle) {
        if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleSamplerHandle)
        else window.clearTimeout(idleSamplerHandle)
      }
      section.removeEventListener('pointermove', move)
      section.removeEventListener('pointerleave', clear)
      section.removeEventListener('pointercancel', clear)
      window.removeEventListener('scroll', clear)
      media.removeEventListener('change', clear)
      hoverGate.clear = null
      hoverGate.reset = null
      reset()
    }
  }, [layout, portrait, portraitRef, scrubEnabled, sectionRef])

  if (!layout) return null
  return (
    <div
      className="about-wall"
      data-mapped={Boolean(image)}
      style={/** @type {WallStyle} */ ({
        '--cube-size': `${layout.size}px`,
        '--wall-gap': `${GAP}px`,
        '--wall-width': `${layout.width}px`,
        '--wall-height': `${layout.height}px`,
        '--portrait-image': image && portrait?.src ? `url(${JSON.stringify(portrait.src)})` : undefined,
        '--portrait-size': frame ? `${frame.width}px ${frame.height}px` : undefined,
        '--portrait-height': frame ? `${frame.height}px` : undefined,
      })}
      aria-hidden="true"
    >
      <div className="about-wall__environment" />
      {schedule && <div ref={wallRef} className="about-wall__tiles" />}
      {frame && (
        <div
          className="about-wall__portrait-rest"
          style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}
        />
      )}
      {scrubEnabled && (
        <div ref={liftsRef} className="about-wall__lifts">
          {image && [0, 1, 2].map((slot) => (
            <div key={slot} className="about-wall__lift">
              <div className="about-wall__recess" />
              <div className="about-wall__block">
                <span className="about-wall__slice" data-feather="true" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
