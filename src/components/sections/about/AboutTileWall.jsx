import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CubeWallGL } from './cubeWall/CubeWallGL'
import { assignStartCells, cellStep, computeChevron, projectChevron, scheduleSlots } from './cubeWall/chevronLayout'
import { createCubeState, REST_DELAY, restingState, SEQUENCE_SPACING, START_JITTER, turningState } from './cubeWall/cubeMotion'
import './about-tile-wall.css'

gsap.registerPlugin(ScrollTrigger)

const GAP = 3.5
const MIN_COPY_FIT = 0.6
const DESKTOP = '(min-width: 768px)'
const MAX_TILE_TURN = 0.2
const SETTLED_AT = 0.985
/**
 * The copy mask trails the cleared tiles, in diagonal steps of the wave. A tile spans one step to
 * either side of its own diagonal; the rest covers the swing of tiles still turning.
 */
const MASK_LAG = 2
/** Lag needed behind a resting cube that waits: it only has to have left the wall plane, not landed. */
const WAITING_LAG = 0.8
/** Share of the copy width that text fills in the headline, bio and details blocks. */
const COPY_REACH = [0.62, 0.95, 0.94]
/** Distance from a cube's centre to the copy, in cubes, where its dimming is full and where it ends. */
const COPY_NEAR = 0.3
const COPY_FAR = 1
/** Width of the mask's soft edge, in diagonal steps. */
const MASK_FEATHER = 1

/** Stacked layout only; desktop uses the parametric chevron. */
const MOBILE_CASCADE = { topX: 0.13, bottomX: 0.46, maxX: 0.64, halfCols: 1.4, maxCubes: 8, pitch: 41, yaw: -17, restZ: -1.3, scale: 0.92 }

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { width: number, height: number }} Plane */
/** @typedef {ReturnType<typeof measure>} WallLayout */
/** @typedef {import('./PhotoCard').PortraitAsset} PortraitAsset */
/** @typedef {ReturnType<typeof import('./aboutConfig').sanitizeAboutConfig>} AboutConfig */

/**
 * Scale copy via CSS `zoom` when a wide, short screen makes natural copy taller than the scene.
 *
 * @param {HTMLElement} section
 * @param {HTMLDivElement} content
 * @param {HTMLDivElement} intro
 */
function fitCopy(section, content, intro) {
  const style = getComputedStyle(content)
  const sideBySide = style.gridTemplateColumns.trim().split(/\s+/).length > 1
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const sceneHeight = parseFloat(style.minHeight) || 0
  const available = sideBySide
    ? sceneHeight
    : sceneHeight - 12 * rem - (parseFloat(style.rowGap) || 0)
  const apply = (/** @type {number} */ value) => section.style.setProperty('--about-fit', String(Math.round(value * 1000) / 1000))

  apply(1)
  const natural = intro.getBoundingClientRect().height
  if (!(natural > 0) || !(available > 0) || natural <= available) return 1
  let fit = Math.max(MIN_COPY_FIT, available / natural)
  apply(fit)
  const scaled = intro.getBoundingClientRect().height
  if (scaled > available + 1) {
    fit = Math.max(MIN_COPY_FIT, fit * available / scaled)
    apply(fit)
  }
  return fit
}

/**
 * Compute an exact flush-edge square-cube grid (left = 0, top = 0, zero partial/cropped blocks).
 *
 * @param {HTMLElement} section
 * @param {HTMLDivElement} content
 * @param {HTMLElement} figure
 * @param {HTMLDivElement} intro
 */
function measure(section, content, figure, intro, desktop = false, scrubEnabled = true, targetDesktop = 94, targetMobile = 74) {
  const fit = fitCopy(section, content, intro)
  let bounds = section.getBoundingClientRect()
  const { width } = bounds
  const styles = getComputedStyle(section)
  const paddingTop = parseFloat(styles.paddingTop) || 0
  const paddingBottom = parseFloat(styles.paddingBottom) || 0
  const contentBox = content.getBoundingClientRect()
  const naturalHeight = contentBox.height + paddingTop + paddingBottom

  const target = desktop ? targetDesktop : targetMobile
  const minCols = 5
  let columns = Math.max(minCols, Math.round((width + GAP) / (target + GAP)))
  let size = (width - (columns - 1) * GAP) / columns
  let pitch = size + GAP
  let rows = Math.max(3, Math.floor((naturalHeight + GAP) / pitch))
  let appliedHeight = 0

  if (scrubEnabled) {
    let best = /** @type {{ columns: number, rows: number, size: number, pitch: number, height: number, score: number } | null} */ (null)
    for (let c = Math.max(minCols, columns - 2); c <= columns + 3; c += 1) {
      const s = (width - (c - 1) * GAP) / c
      if (s < target * 0.72 || s > target * 1.35) continue
      const p = s + GAP
      const r = Math.max(3, Math.ceil((naturalHeight - 0.5 + GAP) / p))
      const h = r * p - GAP
      const score = Math.abs(h - naturalHeight) + Math.abs(s - target) * 0.35
      if (!best || score < best.score) {
        best = { columns: c, rows: r, size: s, pitch: p, height: h, score }
      }
    }
    if (best) {
      columns = best.columns
      rows = best.rows
      size = best.size
      pitch = best.pitch
    }
    const sectionHeight = Math.round(rows * pitch - GAP)
    appliedHeight = sectionHeight
    if (Math.abs(bounds.height - sectionHeight) > 0.5) {
      section.style.setProperty('--about-section-height', `${sectionHeight}px`)
      bounds = section.getBoundingClientRect()
    }
  } else {
    section.style.removeProperty('--about-section-height')
    bounds = section.getBoundingClientRect()
    rows = Math.max(3, Math.floor((bounds.height + GAP) / pitch))
  }

  const left = 0
  const top = 0
  const { height } = bounds
  const box = (/** @type {HTMLElement} */ node) => {
    const { left: nodeLeft, top: nodeTop, width: nodeWidth, height: nodeHeight } = node.getBoundingClientRect()
    return { x: nodeLeft - bounds.left, y: nodeTop - bounds.top, width: nodeWidth, height: nodeHeight }
  }
  const portrait = box(figure)
  const copy = box(intro)
  // Blocks the cubes dim behind. Each ends where its longest line can end (the role line is typed
  // live), so cubes in the free space beside the text keep their light.
  const copyBlocks = [...intro.children].map((node, i) => {
    const block = box(/** @type {HTMLElement} */ (node))
    return { ...block, width: block.width * (COPY_REACH[i] ?? 1) }
  })
  const viewportHeight = window.innerHeight
  // Section links land with the section centred, so the overflow is shared by top and bottom.
  if (scrubEnabled) section.style.scrollMarginTop = `${Math.min(0, (viewportHeight - height) / 2)}px`
  else section.style.removeProperty('scroll-margin-top')
  const key = [Number(desktop), Number(scrubEnabled), target, fit, width, height, desktop ? viewportHeight : 0, window.devicePixelRatio, left, top, ...Object.values(portrait), ...Object.values(copy)]
    .map((value) => value.toFixed(2)).join(':')

  return {
    width, height, columns, rows, size, pitch, left, top,
    portrait, copy, copyBlocks, viewportHeight, desktop, appliedHeight, key,
  }
}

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
 */
function makeWaveSchedule(layout, portraitRect, maskLag) {
  const { columns, rows, left: gridLeft, top: gridTop, size, pitch, copy } = layout
  const totalSteps = Math.max(0, rows - 1) + Math.max(0, columns - 1)

  // Diagonal coordinate of the wave: a tile's centre sits at its own step number, and larger
  // values open later. Everything (tiles, trailing resting cubes, copy mask) must be done by
  // SETTLED_AT, so the turn length is solved from the longest of the three.
  const diagonal = (/** @type {number} */ x, /** @type {number} */ y) => (
    (y - gridTop - (x - gridLeft)) / pitch + columns - 1
  )
  const maskSteps = diagonal(copy.x, copy.y + copy.height) + maskLag + MASK_FEATHER
  const turns = Math.max(totalSteps * SEQUENCE_SPACING + REST_DELAY, maskSteps * SEQUENCE_SPACING) + 1 + START_JITTER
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
  /** @param {number} progress @returns {number} end of the visible part of the copy, 0 -> 1 + feather */
  const maskAt = (progress) => (
    (progress / tileTurn - 1 - START_JITTER) / SEQUENCE_SPACING - maskLag - maskOrigin
  ) / maskSpan
  const maskFeather = MASK_FEATHER / maskSpan

  return {
    tileTurn, step, starts, portraitHandoffStart, portraitHandoffEnd: portraitEnd, maskAt, maskFeather,
  }
}

/** @param {number} luminance relative luminance @returns {number} factor for sRGB-encoded colour */
function toneFactor(luminance) {
  return luminance ** (1 / 2.2)
}

/**
 * How far a cube stands behind the copy, from its centre: 1 behind text, 0 in the open. Each cube
 * gets a single value, so its faces always stay evenly lit.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} cubeSize
 * @param {Plane[]} blocks
 */
function copyOverlap(x, y, cubeSize, blocks) {
  let distance = Infinity
  for (const block of blocks) {
    const dx = Math.max(block.x - x, 0, x - block.x - block.width)
    const dy = Math.max(block.y - y, 0, y - block.y - block.height)
    distance = Math.min(distance, Math.hypot(dx, dy))
  }
  const t = Math.min(1, Math.max(0, (COPY_FAR - distance / cubeSize) / (COPY_FAR - COPY_NEAR)))
  return t * t * (3 - 2 * t)
}

/** @param {number} count */
function createRestBuffers(count) {
  return {
    keep: new Uint8Array(count),
    start: new Float32Array(count),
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
 * Which closed cell travels to which chevron slot, when, and how far the copy mask must trail so that
 * it never uncovers text above a cube that is still waiting in the wall.
 *
 * @param {WallLayout} layout
 * @param {Plane} portraitRect
 * @param {AboutConfig} config
 */
function planChevron(layout, portraitRect, config) {
  const chevron = computeChevron(layout, portraitRect, config.chevron)
  const cells = assignStartCells(layout, portraitRect, chevron)
  const world = projectChevron(layout, chevron, config.chevron)
  const slotSteps = scheduleSlots(layout, world, cells)
  const { columns, left, top, size, pitch, copy } = layout
  let maskLag = MASK_LAG
  for (let slot = 0; slot < cells.length; slot += 1) {
    const cell = cells[slot]
    if (cell < 0) continue
    const x = left + (cell % columns) * pitch
    const y = top + Math.floor(cell / columns) * pitch
    const coversCopy = x < copy.x + copy.width && x + size > copy.x && y < copy.y + copy.height && y + size > copy.y
    if (coversCopy) maskLag = Math.max(maskLag, slotSteps[slot] - cellStep(cell, columns) + WAITING_LAG)
  }
  return { chevron, world, cells, slotSteps, maskLag }
}

/**
 * Desktop resting pose: every kept wall cube travels from its closed cell to one slot of the
 * parametric chevron. All cubes share the same size, depth and rotation.
 *
 * @param {WallLayout} layout
 * @param {ReturnType<typeof planChevron>} plan
 * @param {AboutConfig} config
 * @param {ReturnType<typeof makeWaveSchedule>} wave
 */
function computeRestChevron(layout, plan, config, wave) {
  const { columns, rows, left, top, size, pitch } = layout
  const params = config.chevron
  const rest = createRestBuffers(columns * rows)
  const { chevron, world, cells, slotSteps } = plan

  for (let slot = 0; slot < cells.length; slot += 1) {
    const index = cells[slot]
    if (index < 0) continue
    rest.keep[index] = 1
    rest.start[index] = slotSteps[slot] * wave.step + REST_DELAY * wave.tileTurn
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
    const overlap = copyOverlap(chevron.x[slot], chevron.y[slot], chevron.cubeSize, layout.copyBlocks)
    rest.tone[index] = toneFactor(1 + (config.style.behindCopyTone - 1) * overlap)
  }
  return { ...rest, chevron }
}

/**
 * Stacked mobile resting pose: a sparse cascade of cubes that stay in their own wall cells.
 *
 * @param {WallLayout} layout
 * @param {Plane} portraitRect
 * @param {AboutConfig} config
 * @param {ReturnType<typeof makeWaveSchedule>} wave
 */
function computeRestCascade(layout, portraitRect, config, wave) {
  const { columns, rows, width, copy, left: gridLeft, top: gridTop, size, pitch } = layout
  const rest = createRestBuffers(columns * rows)
  const { keep, tiltY, tiltX, lift, tone } = rest
  const reach = size * 0.25
  const { behindCopyTone } = config.style

  const half = MOBILE_CASCADE.halfCols * pitch / width
  const portraitPad = size * 0.1

  /** @type {{ index: number, row: number, column: number, weight: number, x: number, y: number }[][]} */
  const byRow = Array.from({ length: rows }, () => [])

  for (let row = 0; row < rows; row += 1) {
    const along = rows > 1 ? row / (rows - 1) : 0
    const wander = (hash(row * 7 + 3) - 0.5) * 0.5 * pitch / width
    const centre = MOBILE_CASCADE.topX + (MOBILE_CASCADE.bottomX - MOBILE_CASCADE.topX) * along + wander
    for (let column = 0; column < columns; column += 1) {
      const x = gridLeft + column * pitch
      const y = gridTop + row * pitch
      const fx = (x + size / 2) / width
      if (fx > MOBILE_CASCADE.maxX) continue
      const underPortrait =
        x < portraitRect.x + portraitRect.width + portraitPad &&
        x + size > portraitRect.x - portraitPad &&
        y < portraitRect.y + portraitRect.height + portraitPad &&
        y + size > portraitRect.y - portraitPad
      if (underPortrait) continue
      const closeness = 1 - Math.abs(fx - centre) / half
      if (closeness <= 0) continue
      const index = row * columns + column
      byRow[row].push({
        index,
        row,
        column,
        weight: closeness * (0.55 + 0.45 * hash(index * 11 + 6)),
        x,
        y,
      })
    }
  }

  let keptCount = 0
  for (let row = 0; row < rows && keptCount < MOBILE_CASCADE.maxCubes; row += 1) {
    const rowCandidates = byRow[row]
    rowCandidates.sort((a, b) => b.weight - a.weight)
    for (const { index, column, weight, x, y } of rowCandidates) {
      if (weight < 0.05) break
      let touching = false
      if (row > 0 && keep[(row - 1) * columns + column]) touching = true
      if (row + 1 < rows && keep[(row + 1) * columns + column]) touching = true
      if (column > 0 && keep[row * columns + (column - 1)]) touching = true
      if (column + 1 < columns && keep[row * columns + (column + 1)]) touching = true
      if (touching) continue

      const behindCopy = x + size > copy.x - reach && x < copy.x + copy.width + reach &&
        y + size > copy.y - reach && y < copy.y + copy.height + reach
      keep[index] = 1
      rest.scaleMul[index] = MOBILE_CASCADE.scale
      rest.start[index] = wave.starts[index] + REST_DELAY * wave.tileTurn
      tiltX[index] = MOBILE_CASCADE.pitch * (0.93 + 0.14 * hash(index * 5 + 2))
      tiltY[index] = MOBILE_CASCADE.yaw * (0.88 + 0.24 * hash(index * 3 + 1))
      lift[index] = (MOBILE_CASCADE.restZ + 0.5) * size
      tone[index] = behindCopy ? toneFactor(behindCopyTone) : 1
      keptCount += 1
      break
    }
  }

  return { ...rest, chevron: null }
}

/**
 * @param {{
 *   sectionRef: import('react').RefObject<HTMLElement | null>,
 *   contentRef: import('react').RefObject<HTMLDivElement | null>,
 *   introRef: import('react').RefObject<HTMLDivElement | null>,
 *   portraitRef: import('react').RefObject<HTMLElement | null>,
 *   portrait: PortraitAsset | null,
 *   scrubEnabled: boolean,
 *   config: AboutConfig,
 *   onWallSnapshot?: (snapshot: { layout: WallLayout, portraitRect: Plane, chevron: ReturnType<typeof computeChevron> | null }) => void,
 *   onSettled: (settled: boolean) => void,
 *   onUnsupported: () => void
 * }} props
 */
export default function AboutTileWall({ sectionRef, contentRef, introRef, portraitRef, portrait, scrubEnabled, config, onWallSnapshot, onSettled, onUnsupported }) {
  const wallRef = useRef(/** @type {HTMLDivElement | null} */(null))
  const glRef = useRef(/** @type {CubeWallGL | null} */(null))
  const geometryKey = useRef(/** @type {string | null} */(null))
  const triggerRef = useRef(/** @type {ScrollTrigger | null} */(null))
  const resizeProgress = useRef(/** @type {number | null} */(null))
  const measureNowRef = useRef(/** @type {(() => void) | null} */(null))
  const [layout, setLayout] = useState(/** @type {WallLayout | null} */(null))
  const image = useMemo(() => (layout ? portraitBounds(layout.portrait, portrait) : null), [layout, portrait])
  const frame = image ?? layout?.portrait ?? null
  const plan = useMemo(
    () => (scrubEnabled && layout?.desktop && frame ? planChevron(layout, frame, config) : null),
    [config, frame, layout, scrubEnabled],
  )
  const maskLag = plan?.maskLag ?? MASK_LAG
  const waveSchedule = useMemo(
    () => (scrubEnabled && layout && frame ? makeWaveSchedule(layout, frame, maskLag) : null),
    [frame, layout, maskLag, scrubEnabled],
  )
  const restData = useMemo(
    () => {
      if (!waveSchedule || !layout || !frame) return null
      return plan
        ? computeRestChevron(layout, plan, config, waveSchedule)
        : computeRestCascade(layout, frame, config, waveSchedule)
    },
    [config, frame, layout, plan, waveSchedule],
  )
  const restDataRef = useRef(restData)
  const previewSettledRef = useRef(config.previewSettled)
  const targetDesktopRef = useRef(config.style.targetDesktop)
  const targetMobileRef = useRef(config.style.targetMobile)
  const redrawRef = useRef(/** @type {(() => void) | null} */(null))
  const hasSchedule = Boolean(waveSchedule)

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
        const next = measure(section, content, figure, intro, desktop, scrubEnabled, targetDesktopRef.current, targetMobileRef.current)
        if (next.size <= 0) return
        lastWidth = next.width
        lastAppliedHeight = next.appliedHeight
        if (next.key === geometryKey.current) {
          triggerRef.current?.refresh()
          return
        }
        resizeProgress.current = triggerRef.current?.animation?.totalProgress() ?? null
        geometryKey.current = next.key
        setLayout(next)
      }
      measureNowRef.current = update
      /** @param {ResizeObserverEntry[]} [entries] */
      const scheduleMeasure = (entries) => {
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
      const onWinResize = () => scheduleMeasure()
      window.addEventListener('resize', onWinResize, { passive: true })
      scheduleMeasure()
      return () => {
        measureNowRef.current = null
        window.removeEventListener('resize', onWinResize)
        observer.disconnect()
        window.clearTimeout(timer)
      }
    })
    return () => {
      media.revert()
      section.style.removeProperty('--about-section-height')
      section.style.removeProperty('--about-fit')
      section.style.removeProperty('scroll-margin-top')
    }
  }, [contentRef, introRef, portraitRef, scrubEnabled, sectionRef])

  useLayoutEffect(() => {
    targetDesktopRef.current = config.style.targetDesktop
    targetMobileRef.current = config.style.targetMobile
    measureNowRef.current?.()
  }, [config.image.scale, config.image.x, config.image.y, config.style.targetDesktop, config.style.targetMobile])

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
    const wall = wallRef.current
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

    return () => {
      visibility.disconnect()
      glRef.current = null
      gl.dispose()
      canvas.remove()
    }
  }, [hasSchedule, onUnsupported, sectionRef])

  useLayoutEffect(() => {
    const gl = glRef.current
    if (!gl || !layout || !waveSchedule || !scrubEnabled) return
    const section = sectionRef.current
    const intro = introRef.current
    const wall = wallRef.current
    const portraitNode = portraitRef.current
    if (!section || !intro || !wall) return

    const { desktop, size } = layout
    const { tileTurn, starts, portraitHandoffStart, portraitHandoffEnd, maskAt, maskFeather } = waveSchedule

    gl.setLayout({ ...layout, gap: GAP, desktop })
    gl.setFeather(config.image.feather)
    // `portrait` is set once the <img> has decoded, so the texture can share that element.
    gl.setPortrait(portraitNode?.querySelector('img') ?? null, portraitBounds(layout.portrait, portrait))

    const count = starts.length
    const invTurn = 1 / tileTurn
    const cube = createCubeState()
    // 1 = closed @ 0, 2 = active (0 < t < 1), 3 = settled @ 1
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

      /** @param {number} progress */
      function syncSettled(progress) {
        const settled = progress >= SETTLED_AT
        if (settled === lastSettled) return
        onSettled(settled)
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

        // Instant zero-flash cutover once the last portrait tile finishes flipping.
        gl.setPortraitFade(progress >= portraitHandoffEnd ? 0 : 1)

        const { keep, start, tiltY, tiltX, roll, lift, tone, offsetX, offsetY, scaleMul, shearX, shearY } = rest

        for (let index = 0; index < count; index += 1) {
          const t = (progress - (keep[index] ? start[index] : starts[index])) * invTurn
          if (t <= 0) {
            if (writtenPhase[index] === 1) continue
            writtenPhase[index] = 1
            gl.closeCube(index)
          } else if (t >= 1) {
            if (writtenPhase[index] === 3) continue
            writtenPhase[index] = 3
            if (keep[index]) {
              gl.setCube(
                index,
                0,
                lift[index],
                1,
                0,
                roll[index],
                tiltY[index],
                tiltX[index],
                tone[index],
                1,
                false,
                0,
                offsetX[index],
                offsetY[index],
                scaleMul[index],
                shearX[index],
                shearY[index],
                1,
              )
            } else {
              gl.landCube(index)
            }
          } else {
            writtenPhase[index] = 2
            if (keep[index]) {
              restingState(t, cube)
              const { recede, settle } = cube
              gl.setCube(
                index,
                0,
                lift[index] * recede,
                1,
                0,
                roll[index] * settle,
                tiltY[index] * settle,
                tiltX[index] * settle,
                1 + (tone[index] - 1) * recede,
                recede,
                false,
                0,
                offsetX[index] * settle,
                offsetY[index] * settle,
                1 + (scaleMul[index] - 1) * (scaleMul[index] < 1 ? cube.shrink : cube.grow),
                shearX[index] * settle,
                shearY[index] * settle,
                cube.depth,
              )
            } else {
              turningState(t, cube)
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
                0,
                0,
                cube.scale,
                0,
                0,
                cube.depth,
              )
            }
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
        scrub: 0.6,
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
      const currentProgress = resizeProgress.current ?? progressAtScroll(trigger, trigger.scroll())
      resizeProgress.current = null
      ready = true
      resumeScrub(trigger, currentProgress)
    })

    return () => {
      redrawRef.current = null
      if (resizeProgress.current === null) {
        resizeProgress.current = triggerRef.current?.animation?.totalProgress() ?? null
      }
      triggerRef.current = null
      context.revert()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introRef, layout, onSettled, portraitRef, scrubEnabled, sectionRef, waveSchedule])

  useLayoutEffect(() => {
    restDataRef.current = restData
    previewSettledRef.current = config.previewSettled
    const gl = glRef.current
    if (gl) gl.setFeather(config.image.feather)
    redrawRef.current?.()
  }, [restData, config.previewSettled, config.image.feather])

  if (!layout || !waveSchedule) return null
  return (
    <div className="about-wall" aria-hidden="true">
      <div ref={wallRef} className="about-wall__tiles" />
    </div>
  )
}
