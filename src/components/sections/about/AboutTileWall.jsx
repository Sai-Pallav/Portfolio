import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CubeWallGL } from './cubeWall/CubeWallGL'
import { cubeState, END_YAW, SEQUENCE_SPACING, START_JITTER } from './cubeWall/cubeMotion'
import './about-tile-wall.css'

gsap.registerPlugin(ScrollTrigger)

const GAP = 3.5
const MIN_COPY_FIT = 0.6
const DESKTOP = '(min-width: 768px)'
const LAST_TILE_END = 0.97
const MIN_TILE_TURN = 0.04
const MAX_TILE_TURN = 0.2
const SETTLED_AT = 0.985
const TEXT_AFTER_TURN = 0.95
const TEXT_FADE = 0.05

const REST_RECESS = [0.05, 0.16]
const BEHIND_COPY_RECESS = 0.1

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { width: number, height: number }} Plane */
/** @typedef {Plane} LineBox */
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
  const heading = box(intro.querySelector('h2') ?? intro)
  /** @type {LineBox[]} */
  const lineBoxes = []
  for (const line of intro.querySelectorAll('[data-about-line]')) {
    const r = line.getBoundingClientRect()
    lineBoxes.push({ x: r.left - bounds.left, y: r.top - bounds.top, width: r.width, height: r.height })
  }
  const key = [Number(desktop), Number(scrubEnabled), target, fit, width, height, left, top, ...Object.values(portrait), ...Object.values(copy)]
    .map((value) => value.toFixed(2)).join(':')

  return {
    width, height, columns, rows, size, pitch, left, top,
    portrait, copy, heading, lineBoxes, desktop, appliedHeight, key,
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
 */
function makeWaveSchedule(layout, portraitRect) {
  const { columns, rows, left: gridLeft, top: gridTop, size, pitch } = layout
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
    starts[index] = startAt(index % columns, Math.floor(index / columns)) + seed * START_JITTER * tileTurn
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
    portraitEnd = LAST_TILE_END
  }
  // Reveal static DOM portrait only after the last portrait tile is 100% sealed (seal = 1 @ t >= 0.96).
  const portraitHandoffStart = Math.max(portraitStart, portraitEnd - Math.min(0.004, tileTurn * 0.03))

  return {
    tileTurn, starts, seeds, portraitHandoffStart, portraitHandoffEnd: portraitEnd,
  }
}

/**
 * Compute resting cube buffers and resolved cube descriptors from either Auto Cascade or Custom layout.
 *
 * @param {WallLayout} layout
 * @param {Plane} portraitRect
 * @param {AboutConfig} config
 */
function computeRestCubes(layout, portraitRect, config) {
  const { columns, rows, desktop, width, copy, left: gridLeft, top: gridTop, size, pitch } = layout
  const count = columns * rows
  const keep = new Uint8Array(count)
  const tiltY = new Float32Array(count)
  const tiltX = new Float32Array(count)
  const recess = new Float32Array(count)
  const tone = new Float32Array(count).fill(1)
  const offsetX = new Float32Array(count)
  const offsetY = new Float32Array(count)
  const scaleMul = new Float32Array(count).fill(1)
  /** @type {AboutConfig['customCubes']} */
  const resolvedCubes = []
  let hasLeftovers = false

  const reach = size * 0.25
  const behindCopyTone = config.style.behindCopyTone

  if (config.cubeMode === 'custom' && desktop) {
    for (const item of config.customCubes) {
      const row = Math.max(0, Math.min(rows - 1, Math.round(item.row)))
      const col = Math.max(0, Math.min(columns - 1, Math.round(item.col)))
      const index = row * columns + col
      const x = gridLeft + col * pitch + item.offsetX
      const y = gridTop + row * pitch + item.offsetY
      const behindCopy = x + size > copy.x - reach && x < copy.x + copy.width + reach &&
        y + size > copy.y - reach && y < copy.y + copy.height + reach
      const resolvedTone = item.toneMode === 'bright'
        ? 1
        : item.toneMode === 'dim'
          ? behindCopyTone
          : behindCopy
            ? behindCopyTone
            : 1

      keep[index] = 1
      tiltX[index] = item.pitch
      tiltY[index] = item.yaw
      recess[index] = item.recess
      tone[index] = resolvedTone
      offsetX[index] = item.offsetX
      offsetY[index] = item.offsetY
      scaleMul[index] = item.scale
      hasLeftovers = true
      resolvedCubes.push({
        ...item,
        row,
        col,
        tone: resolvedTone,
      })
    }
    return { keep, tiltY, tiltX, recess, tone, offsetX, offsetY, scaleMul, hasLeftovers, resolvedCubes }
  }

  const halfCols = desktop ? config.auto.halfColsDesktop : config.auto.halfColsMobile
  const half = halfCols * pitch / width
  const portraitPad = size * 0.1
  const maxCubes = desktop ? config.auto.maxCubesDesktop : config.auto.maxCubesMobile
  const restPitch = config.style.pitch
  const restYaw = config.style.yaw
  const ribbonTopX = config.auto.topX
  const ribbonBottomX = desktop ? config.auto.bottomX : Math.max(config.auto.bottomX, 0.46)
  const ribbonMaxX = desktop ? config.auto.maxX : Math.max(config.auto.maxX, 0.64)

  /** @type {{ index: number, row: number, column: number, weight: number, x: number, y: number }[][]} */
  const byRow = Array.from({ length: rows }, () => [])

  for (let row = 0; row < rows; row += 1) {
    const along = rows > 1 ? row / (rows - 1) : 0
    const wander = (hash(row * 7 + 3) - 0.5) * 0.5 * pitch / width
    const centre = ribbonTopX + (ribbonBottomX - ribbonTopX) * along + wander
    for (let column = 0; column < columns; column += 1) {
      const x = gridLeft + column * pitch
      const y = gridTop + row * pitch
      const fx = (x + size / 2) / width
      if (fx > ribbonMaxX) continue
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
  for (let row = 0; row < rows && keptCount < maxCubes; row += 1) {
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
      const cPitch = restPitch * (0.93 + 0.14 * hash(index * 5 + 2))
      const cYaw = restYaw * (0.88 + 0.24 * hash(index * 3 + 1))
      const baseRecess = REST_RECESS[0] + (REST_RECESS[1] - REST_RECESS[0]) * hash(index * 7 + 4)
      const safeTopRecess = row === 0 ? Math.max(baseRecess, 0.12) : baseRecess
      const cRecess = safeTopRecess + (behindCopy ? BEHIND_COPY_RECESS : 0)
      const cTone = behindCopy ? behindCopyTone : 1

      tiltX[index] = cPitch
      tiltY[index] = cYaw
      recess[index] = cRecess
      tone[index] = cTone
      keptCount += 1
      hasLeftovers = true
      resolvedCubes.push({
        id: `auto-${row}-${column}`,
        row,
        col: column,
        offsetX: 0,
        offsetY: 0,
        pitch: Math.round(cPitch * 10) / 10,
        yaw: Math.round(cYaw * 10) / 10,
        recess: Math.round(cRecess * 1000) / 1000,
        scale: 1,
        toneMode: 'auto',
        tone: cTone,
      })
      break
    }
  }

  return { keep, tiltY, tiltX, recess, tone, offsetX, offsetY, scaleMul, hasLeftovers, resolvedCubes }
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
 *   onWallSnapshot?: (snapshot: { layout: WallLayout, portraitRect: Plane, autoCubes: AboutConfig['customCubes'] }) => void,
 *   onSettled: (settled: boolean) => void,
 *   onUnsupported: () => void
 * }} props
 */
export default function AboutTileWall({ sectionRef, contentRef, introRef, portraitRef, portrait, scrubEnabled, config, onWallSnapshot, onSettled, onUnsupported }) {
  const wallRef = useRef(/** @type {HTMLDivElement | null} */(null))
  const glRef = useRef(/** @type {CubeWallGL | null} */(null))
  const canvasRef = useRef(/** @type {HTMLCanvasElement | null} */(null))
  const geometryKey = useRef(/** @type {string | null} */(null))
  const triggerRef = useRef(/** @type {ScrollTrigger | null} */(null))
  const resizeProgress = useRef(/** @type {number | null} */(null))
  const measureNowRef = useRef(/** @type {(() => void) | null} */(null))
  const [layout, setLayout] = useState(/** @type {WallLayout | null} */(null))
  const image = useMemo(() => (layout ? portraitBounds(layout.portrait, portrait) : null), [layout, portrait])
  const frame = image ?? layout?.portrait ?? null
  const waveSchedule = useMemo(
    () => (scrubEnabled && layout && frame ? makeWaveSchedule(layout, frame) : null),
    [frame, layout, scrubEnabled],
  )
  const restData = useMemo(
    () => (scrubEnabled && layout && frame ? computeRestCubes(layout, frame, config) : null),
    [config, frame, layout, scrubEnabled],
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
      autoCubes: restData.resolvedCubes,
    })
  }, [frame, layout, onWallSnapshot, restData])

  // Keep WebGL context and IntersectionObserver warm across resizes and portrait decodes.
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
  }, [hasSchedule, onUnsupported, scrubEnabled, sectionRef])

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
    }).catch(() => { })
    return () => { cancelled = true }
  }, [layout, portrait, portraitRef, scrubEnabled])

  useLayoutEffect(() => {
    const gl = glRef.current
    if (!gl || !layout || !waveSchedule || !scrubEnabled) return
    const section = sectionRef.current
    const intro = introRef.current
    const wall = wallRef.current
    const portraitNode = portraitRef.current
    if (!section || !intro || !wall) return

    const lines = intro.querySelectorAll('[data-about-line]')
    const { desktop, size, pitch, left: gridLeft, top: gridTop, lineBoxes } = layout
    const { tileTurn, starts, seeds, portraitHandoffStart, portraitHandoffEnd } = waveSchedule
    const stacked = layout.copy.y >= layout.portrait.y + layout.portrait.height

    gl.setLayout({ ...layout, gap: GAP, desktop })
    gl.setFeather(config.image.feather)
    const imgRect = portraitBounds(layout.portrait, portrait)
    if (imgRect && portrait?.src) {
      const existingImg = portraitNode?.querySelector('img')
      if (existingImg && existingImg.complete && existingImg.naturalWidth > 0) {
        gl.setPortrait(existingImg, imgRect)
      }
    }

    const count = starts.length
    const invTurn = 1 / tileTurn
    const cube = { yaw: 0, pitch: 0, roll: 0, lift: 0, alpha: 1, settle: 0, seal: 0 }
    // 1 = closed @ 0, 2 = active (0 < t < 1), 3 = settled @ 1
    const writtenPhase = new Uint8Array(count).fill(1)

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ paused: true })
      const wave = { progress: 0 }
      timeline.to(wave, { progress: 1, duration: 1, ease: 'none' }, 0)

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

      /** @param {number} scrollProgress */
      function syncSettled(scrollProgress) {
        const settled = previewSettledRef.current || (scrollProgress >= SETTLED_AT && timeline.progress() >= SETTLED_AT)
        if (settled === lastSettled) return
        onSettled(settled)
        lastSettled = settled
      }

      /** @param {ScrollTrigger} trigger @param {number} scroll */
      function progressAtScroll(trigger, scroll) {
        return gsap.utils.clamp(0, 1, (scroll - trigger.start) / (trigger.end - trigger.start))
      }

      function update() {
        const rest = restDataRef.current
        if (!rest) return
        const forced = previewSettledRef.current
        const progress = forced ? 1 : timeline.time()
        if (ready && progress === lastProgress) return
        lastProgress = progress

        const trigger = triggerRef.current
        const scroll = trigger?.scroll() ?? window.scrollY
        syncSettled(forced ? 1 : (trigger ? progressAtScroll(trigger, scroll) : progress))

        if (!rest.hasLeftovers && progress >= LAST_TILE_END) {
          const fade = Math.max(0, 1 - (progress - LAST_TILE_END) / Math.max(0.001, SETTLED_AT - LAST_TILE_END))
          wall.style.opacity = String(fade)
        } else {
          wall.style.opacity = '1'
        }

        // Instant zero-flash cutover once the last portrait tile finishes flipping.
        gl.setPortraitFade(progress >= portraitHandoffEnd ? 0 : 1)

        const { keep, tiltY, tiltX, recess, tone, offsetX, offsetY, scaleMul } = rest

        for (let index = 0; index < count; index += 1) {
          const t = (progress - starts[index]) * invTurn
          if (t <= 0) {
            if (writtenPhase[index] === 1) continue
            writtenPhase[index] = 1
            gl.setCube(index, 0, 0, 1)
          } else if (t >= 1) {
            if (writtenPhase[index] === 3) continue
            writtenPhase[index] = 3
            if (keep[index]) {
              gl.setCube(
                index,
                0,
                -recess[index] * size,
                1,
                0,
                0,
                tiltY[index],
                tiltX[index],
                tone[index],
                1,
                false,
                0,
                offsetX[index],
                offsetY[index],
                scaleMul[index],
              )
            } else {
              gl.setCube(index, END_YAW, 0, 0, 0, 0, 0, 0, 1, 0, true, 1)
            }
          } else {
            writtenPhase[index] = 2
            if (keep[index]) {
              cubeState(t, seeds[index], cube, true)
              const settle = cube.settle
              gl.setCube(
                index,
                0,
                -recess[index] * size * settle,
                1,
                0,
                0,
                tiltY[index] * settle,
                tiltX[index] * settle,
                1 + (tone[index] - 1) * settle,
                settle,
                false,
                0,
                offsetX[index] * settle,
                offsetY[index] * settle,
                1 + (scaleMul[index] - 1) * settle,
              )
            } else {
              cubeState(t, seeds[index], cube)
              gl.setCube(
                index,
                cube.yaw,
                cube.lift * size,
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

      redrawRef.current = () => {
        const trigger = triggerRef.current
        if (previewSettledRef.current) {
          timeline.totalProgress(1, true)
        } else if (trigger) {
          timeline.totalProgress(progressAtScroll(trigger, trigger.scroll()), true)
        }
        writtenPhase.fill(0)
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
        end: desktop ? 'bottom 106%' : 'bottom 105%',
        scrub: 0.6,
        invalidateOnRefresh: true,
        onUpdate: (self) => syncSettled(self.progress),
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
