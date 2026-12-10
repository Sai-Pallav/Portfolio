import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CubeWallGL } from './cubeWall/CubeWallGL'
import { cubeState, END_YAW, SEQUENCE_SPACING, START_JITTER } from './cubeWall/cubeMotion'
import './about-tile-wall.css'

gsap.registerPlugin(ScrollTrigger)

const GAP = 3.5
// The copy never scales below this when the screen is too short for it at full size.
const MIN_COPY_FIT = 0.6
const HOVER = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
const DESKTOP = '(min-width: 768px)'
// The scrub runs from the section entering the viewport to the section's bottom edge reaching the
// viewport's bottom edge. The last cube is gone just before that point, so the wall is only fully
// open once the whole section has been scrolled into view.
const LAST_TILE_END = 0.97
const MIN_TILE_TURN = 0.04
const MAX_TILE_TURN = 0.2
const SETTLED_AT = 0.985
const HOVER_FADE_START = LAST_TILE_END
// A line of copy fades in only once every cube standing over it is on its way out: this far into
// the last covering cube's turn (see cubeMotion: the dissolve runs from 0.88 to 0.99 of a turn).
const TEXT_AFTER_TURN = 0.95
const TEXT_FADE = 0.05
// A ribbon of real cubes is left standing once the reveal is complete: it sweeps from the
// top-left of the wall diagonally down to near the middle of the bottom edge, in an irregular,
// staggered band. These cubes flip like the rest, then ease out of the turn into a resting pose:
// pitched forward so the top face shows, turned a little left so the right face catches the light.
// Positions are fractions of the wall width; nothing is left over the portrait (x > RIBBON_MAX_X,
// or any cell under the portrait image). No two ribbon cubes are ever in neighbouring cells, so
// the pitched cubes (which overhang their cell) can never touch one another.
const RIBBON_TOP_X = 0.13
const RIBBON_BOTTOM_X = 0.4
const RIBBON_MAX_X = 0.54
/** Half the band's width, in columns. */
const RIBBON_HALF_COLUMNS = 2.2
/**
 * Resting pose, applied after the turn: pitch about the horizontal axis (top face toward the
 * viewer) and then a turn about the vertical axis (right face toward the viewer), in degrees. The
 * pitch comes first, so the ridge between the front and top faces stays level (no roll). Each cube
 * varies a little around these. Recess is a share of the cube's size.
 */
const REST_PITCH = 35
const REST_YAW = -17
const REST_RECESS = [0.05, 0.16]
/** Extra recess and dimming for cubes directly behind the copy, so every word stays sharp. */
const BEHIND_COPY_RECESS = 0.1
const BEHIND_COPY_TONE = 0.42

const NEUTRAL_POSE = { z: 0, rotationX: 0, rotationY: 0, transformPerspective: 650, autoAlpha: 0 }
const HOVER_RECESS_IN = { autoAlpha: 1, duration: 0.2, ease: 'power2.out', overwrite: true }
const HOVER_BLOCK_IN = { z: 11, rotationX: -4, rotationY: 5, autoAlpha: 1, duration: 0.24, ease: 'power2.out', overwrite: true }

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { width: number, height: number }} Plane */
/** @typedef {Plane} LineBox */
/** @typedef {ReturnType<typeof measure>} WallLayout */
/** @typedef {import('./PhotoCard').PortraitAsset} PortraitAsset */
/** @typedef {import('react').CSSProperties & Record<`--${string}`, string | number | undefined>} WallStyle */

/**
 * The copy's type, margins and gaps are sized from the viewport's width (vw) and rem, while the
 * scene's height is the viewport's height, so on a wide, short screen the copy is taller than the
 * scene and the section overflows the screen. This scales the copy (the CSS `zoom` on the intro,
 * which scales type, spacing and layout together) by exactly the factor that makes it fit the
 * height the scene has for it, and leaves it at 1 whenever it already fits.
 *
 * Side by side, the copy has the scene's full height; stacked, it has what the portrait row
 * leaves (the portrait's own minimum is kept).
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
  // The zoomed copy has more room to wrap in, so it is usually a little shorter than predicted;
  // if it is somehow still too tall, scale it down once more by the remaining excess.
  const scaled = intro.getBoundingClientRect().height
  if (scaled > available + 1) {
    fit = Math.max(MIN_COPY_FIT, fit * available / scaled)
    apply(fit)
  }
  return fit
}

/**
 * @param {HTMLElement} section
 * @param {HTMLDivElement} content
 * @param {HTMLElement} figure
 * @param {HTMLDivElement} intro
 */
function measure(section, content, figure, intro, desktop = false, scrubEnabled = true) {
  const fit = fitCopy(section, content, intro)
  let bounds = section.getBoundingClientRect()
  const { width } = bounds
  const styles = getComputedStyle(section)
  const paddingTop = parseFloat(styles.paddingTop) || 0
  const paddingBottom = parseFloat(styles.paddingBottom) || 0
  const contentBox = content.getBoundingClientRect()
  const naturalHeight = contentBox.height + paddingTop + paddingBottom

  const target = desktop ? 96 : 80
  let columns = Math.max(5, Math.round((width - GAP) / (target + GAP)))
  let size = (width - (columns + 1) * GAP) / columns
  let pitch = size + GAP

  let rows
  let appliedHeight = 0
  if (scrubEnabled) {
    // The section is exactly as tall as the screen allows (its copy's natural height, which is at
    // least one viewport), never rounded up to a whole extra row. The cubes are then sized so a
    // whole number of square rows fills that height between 16px framing margins; any width left
    // over becomes an even margin at the sides.
    const outerGapY = 16
    const sectionHeight = Math.round(naturalHeight)
    const gridHeight = Math.max(sectionHeight - 2 * outerGapY, target)
    rows = Math.max(3, Math.round((gridHeight + GAP) / (target + GAP)))
    const fitSize = (gridHeight - (rows - 1) * GAP) / rows
    const fitColumns = Math.floor((width + GAP) / (fitSize + GAP))
    if (fitColumns >= 5) {
      size = fitSize
      pitch = size + GAP
      columns = fitColumns
    } else {
      // A narrow screen keeps its width-fitted cubes; the rows that fit are centred vertically.
      rows = Math.max(3, Math.floor((gridHeight + GAP) / pitch))
    }
    appliedHeight = sectionHeight
    if (Math.abs(bounds.height - sectionHeight) > 0.5) {
      section.style.setProperty('--about-section-height', `${sectionHeight}px`)
      bounds = section.getBoundingClientRect()
    }
  } else {
    section.style.removeProperty('--about-section-height')
    bounds = section.getBoundingClientRect()
    rows = Math.max(3, Math.floor((bounds.height - GAP) / pitch))
  }
  const left = (width - (columns * pitch - GAP)) / 2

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
    lineBoxes.push({ x: r.left - bounds.left, y: r.top - bounds.top, width: r.width, height: r.height })
  }
  const key = [Number(desktop), Number(scrubEnabled), fit, width, height, left, top, ...Object.values(portrait), ...Object.values(copy)]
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
 * The diagonal wave runs from top-right to bottom-left. Because every cube executes a 3D
 * diagonal tumble (ZXY yaw + pitch + roll), adjacent cubes along both axes wait by
 * SEQUENCE_SPACING of a turn so lifted/rotating corners clear every neighbor cleanly.
 *
 * @param {WallLayout} layout
 */
function makeSchedule(layout) {
  const { columns, rows, desktop, width, portrait, copy, left: gridLeft, top: gridTop, size, pitch } = layout
  const axis = /** @type {'x' | 'y'} */ (desktop ? 'x' : 'y')
  const totalSteps = Math.max(0, rows - 1) + Math.max(0, columns - 1)
  const tileTurn = gsap.utils.clamp(
    MIN_TILE_TURN, MAX_TILE_TURN, LAST_TILE_END / (1 + totalSteps * SEQUENCE_SPACING + START_JITTER),
  )
  const step = SEQUENCE_SPACING * tileTurn
  const startAt = (/** @type {number} */ column, /** @type {number} */ row) => (
    (row + (columns - 1 - column)) * step
  )
  const count = columns * rows
  const starts = new Float32Array(count)
  const seeds = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    const seed = hash(index)
    seeds[index] = seed
    // Per-cube timing variance kept strictly inside [0, START_JITTER * tileTurn] so every cube
    // finishes by LAST_TILE_END and never contacts a neighbor.
    starts[index] = startAt(index % columns, Math.floor(index / columns)) + seed * START_JITTER * tileTurn
  }

  // The ribbon. Cells near a diagonal path (its centre wandering a little row to row) are
  // candidates, weighted towards the path's centre; they are taken best-first, skipping any cell
  // beside one already taken, which gives an irregular, spaced-out diagonal rather than a block.
  const keep = new Uint8Array(count)
  const tiltY = new Float32Array(count)
  const tiltX = new Float32Array(count)
  const recess = new Float32Array(count)
  const tone = new Float32Array(count).fill(1)
  let hasLeftovers = false
  const half = RIBBON_HALF_COLUMNS * pitch / width
  const reach = size * 0.25
  const candidates = /** @type {{ index: number, row: number, column: number, weight: number, x: number, y: number }[]} */ ([])
  for (let row = 0; row < rows; row += 1) {
    const along = rows > 1 ? row / (rows - 1) : 0
    const wander = (hash(row * 7 + 3) - 0.5) * 0.8 * pitch / width
    const centre = RIBBON_TOP_X + (RIBBON_BOTTOM_X - RIBBON_TOP_X) * along + wander
    for (let column = 0; column < columns; column += 1) {
      const x = gridLeft + column * pitch
      const y = gridTop + row * pitch
      const fx = (x + size / 2) / width
      if (fx > RIBBON_MAX_X) continue
      const underPortrait = x < portrait.x + portrait.width && x + size > portrait.x &&
        y < portrait.y + portrait.height && y + size > portrait.y
      if (underPortrait) continue
      const closeness = 1 - Math.abs(fx - centre) / half
      if (closeness <= 0) continue
      const index = row * columns + column
      candidates.push({ index, row, column, weight: closeness * (0.55 + 0.45 * hash(index * 11 + 6)), x, y })
    }
  }
  candidates.sort((a, b) => b.weight - a.weight)
  for (const { index, row, column, weight, x, y } of candidates) {
    if (weight < 0.12) break
    let crowded = false
    for (let dr = -1; dr <= 1 && !crowded; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r = row + dr
        const c = column + dc
        if (r < 0 || r >= rows || c < 0 || c >= columns) continue
        if (keep[r * columns + c]) { crowded = true; break }
      }
    }
    if (crowded) continue
    const behindCopy = x + size > copy.x - reach && x < copy.x + copy.width + reach &&
      y + size > copy.y - reach && y < copy.y + copy.height + reach
    keep[index] = 1
    tiltX[index] = REST_PITCH * (0.93 + 0.14 * hash(index * 5 + 2))
    tiltY[index] = REST_YAW * (0.88 + 0.24 * hash(index * 3 + 1))
    recess[index] = REST_RECESS[0] + (REST_RECESS[1] - REST_RECESS[0]) * hash(index * 7 + 4) +
      (behindCopy ? BEHIND_COPY_RECESS : 0)
    tone[index] = behindCopy ? BEHIND_COPY_TONE : 1
    hasLeftovers = true
  }
  let portraitStart = Infinity
  let portraitEnd = 0
  for (let row = 0; row < rows; row += 1) {
    const y = gridTop + row * pitch
    for (let column = 0; column < columns; column += 1) {
      const x = gridLeft + column * pitch
      if (x < portrait.x + portrait.width && x + size > portrait.x &&
        y < portrait.y + portrait.height && y + size > portrait.y) {
        const start = starts[row * columns + column]
        portraitStart = Math.min(portraitStart, start)
        portraitEnd = Math.max(portraitEnd, start + tileTurn)
      }
    }
  }
  if (!Number.isFinite(portraitStart) || portraitEnd <= portraitStart) {
    portraitStart = 0
    portraitEnd = LAST_TILE_END
  }
  const portraitHandoffStart = Math.min(
    portraitEnd - 0.004,
    Math.max(portraitStart + 0.98 * (portraitEnd - portraitStart), portraitEnd - 0.12 * tileTurn),
  )

  return {
    axis, tileTurn, starts, seeds, keep, tiltY, tiltX, recess, tone, hasLeftovers,
    portraitHandoffStart, portraitHandoffEnd: portraitEnd,
  }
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
  const portraitRestRef = useRef(/** @type {HTMLDivElement | null} */ (null))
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
      section.style.removeProperty('--about-fit')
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
    const portraitRest = portraitRestRef.current
    const lines = intro.querySelectorAll('[data-about-line]')
    const { desktop, size, pitch, left: gridLeft, top: gridTop, lineBoxes } = layout
    const { tileTurn, starts, seeds, keep, tiltY, tiltX, recess, tone, hasLeftovers, axis, portraitHandoffStart, portraitHandoffEnd } = schedule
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
    const cube = { yaw: 0, pitch: 0, roll: 0, lift: 0, alpha: 1, settle: 0, seal: 0 }
    // 0 = unwritten, 1 = settled at 0 (yaw=0, alpha=1), 2 = active (0<t<1), 3 = settled at 1 (yaw=END_YAW, alpha=0, or the resting pose for a kept cube).
    // gl.setLayout initialized all cubes to the closed 0 pose.
    const writtenPhase = new Uint8Array(count).fill(1)
    const hoverGate = hover.current

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ paused: true })
      const wave = { progress: 0 }
      timeline.to(wave, { progress: 1, duration: 1, ease: 'none' }, 0)

      // Each line of copy appears only after the cubes standing over it have cleared, not while
      // they are still turning, so the text is never revealed ahead of the wave.
      let previousEntrance = 0
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i]
        const box = lineBoxes[i]
        if (!box) continue
        let lastCover = -1
        for (let index = 0; index < count; index += 1) {
          const x = gridLeft + (index % layout.columns) * pitch
          const y = gridTop + Math.floor(index / layout.columns) * pitch
          if (x + size > box.x && x < box.x + box.width && y + size > box.y && y < box.y + box.height) {
            lastCover = Math.max(lastCover, starts[index])
          }
        }
        const cleared = lastCover < 0 ? 0 : lastCover + tileTurn * TEXT_AFTER_TURN
        const entrance = Math.min(SETTLED_AT - 0.02, Math.max(cleared, previousEntrance + 0.01))
        timeline.fromTo(line, { opacity: 0, x: stacked ? 0 : 8, y: -6 }, {
          opacity: 1, x: 0, y: 0, duration: Math.min(TEXT_FADE, SETTLED_AT - entrance), ease: 'sine.out', immediateRender: false,
        }, entrance)
        previousEntrance = entrance
      }

      // Keep the DOM portrait hidden until portrait-zone WebGL cubes finish flipping and sealing
      // (portraitHandoffStart -> portraitHandoffEnd), then swap seamlessly without waiting for 100%.
      if (portraitRest) {
        timeline.fromTo(portraitRest, { opacity: 0 }, {
          opacity: 1, duration: 0.001, ease: 'none', immediateRender: true,
        }, portraitHandoffStart)
      }
      if (!hasLeftovers) {
        timeline.to(wall, {
          autoAlpha: 0, duration: SETTLED_AT - LAST_TILE_END, ease: 'none',
        }, LAST_TILE_END)
      }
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
        const portraitFade = 1 - gsap.utils.clamp(
          0, 1, (progress - portraitHandoffStart) / Math.max(0.001, portraitHandoffEnd - portraitHandoffStart),
        )
        gl.setPortraitFade(portraitFade)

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
            if (keep[index]) {
              gl.setCube(index, 0, -recess[index] * size, 1, 0, 0, 0, tiltY[index], tiltX[index], tone[index], 1, false)
            } else {
              gl.setCube(index, END_YAW, 0, 0, 0, 0, 0, 0, 0, 1, 0, true, 1)
            }
          } else {
            writtenPhase[index] = 2
            if (keep[index]) {
              cubeState(t, seeds[index], cube, true)
              // Resting cubes glide directly from (0,0,0) @ z=0 into their final tilted/recessed pose.
              const settle = cube.settle
              const socketAlpha = Math.max(0, 1 - settle * 4)
              gl.setCube(
                index,
                0,
                -recess[index] * size * settle,
                1,
                socketAlpha,
                0,
                0,
                tiltY[index] * settle,
                tiltX[index] * settle,
                1 + (tone[index] - 1) * settle,
                settle,
                false,
              )
            } else {
              cubeState(t, seeds[index], cube)
              gl.setCube(
                index,
                cube.yaw,
                cube.lift * size,
                cube.alpha,
                cube.alpha,
                cube.pitch,
                cube.roll,
                0,
                0,
                1,
                0,
                true,
                cube.seal,
              )
            }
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
        end: desktop ? 'bottom 106%' : 'bottom 105%',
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
        gsap.to(slot.recess, { autoAlpha: 0, duration: 0.26, ease: 'power2.out', overwrite: true })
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
        gsap.set(slot.recess, { autoAlpha: 0 })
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
        gsap.set(slot.recess, { autoAlpha: 0 })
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
          ref={portraitRestRef}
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
