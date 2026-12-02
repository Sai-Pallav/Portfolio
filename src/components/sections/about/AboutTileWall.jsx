import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import './about-tile-wall.css'

gsap.registerPlugin(ScrollTrigger)

const GAP = 3.5
const HOVER = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
const DESKTOP = '(min-width: 768px)'
const FINE_POINTER = '(hover: hover) and (pointer: fine)'
const STANDARD_TILE_TURN = 0.19
const WIDE_TILE_TURN = 0.14
const LAST_TILE_END = 0.98
const SLOT_LEAD = 0.014
const FLAT_ANGLE = 3.2
const SETTLED_AT = 0.985
const easeTurn = gsap.parseEase('power2.inOut')
const COPY_WINDOWS = {
  headline: [0.32, 0.57],
  lead: [0.48, 0.62],
  bio: [0.62, 0.75],
  details: [0.7, 0.83],
}

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {Point & { width: number, height: number }} Plane */
/** @typedef {ReturnType<typeof measure>} WallLayout */
/** @typedef {import('./PhotoCard').PortraitAsset} PortraitAsset */
/** @typedef {import('react').CSSProperties & Record<`--${string}`, string | number | undefined>} WallStyle */

/**
 * @param {HTMLElement} section
 * @param {HTMLElement} figure
 * @param {HTMLDivElement} intro
 */
function measure(section, figure, intro, desktop = false, depth = false) {
  const bounds = section.getBoundingClientRect()
  const { width, height } = bounds
  const box = (/** @type {HTMLElement} */ node) => {
    const { left, top, width, height } = node.getBoundingClientRect()
    return { x: left - bounds.left, y: top - bounds.top, width, height }
  }

  const target = desktop ? 86 : 59
  const columns = Math.max(6, Math.round((width + GAP) / (target + GAP)))
  const size = (width - (columns - 1) * GAP) / columns
  const pitch = size + GAP
  const rows = Math.ceil((height + GAP) / pitch)
  // Keep every tile square and crop the outer rows symmetrically at the section edge.
  const top = (height - rows * pitch + GAP) / 2
  const portrait = box(figure)
  const copy = box(intro)
  const heading = box(intro.querySelector('h2') ?? intro)
  const key = [Number(desktop), Number(depth), width, height, ...Object.values(portrait), ...Object.values(copy)]
    .map((value) => value.toFixed(2)).join(':')

  return { width, height, columns, rows, size, pitch, top, portrait, copy, heading, desktop, depth, key }
}

/** @param {Plane} frame @param {PortraitAsset | null} source */
function portraitBounds(frame, source) {
  if (!source?.src) return null
  const scale = Math.min(frame.width / source.width, frame.height / source.height)
  const width = source.width * scale
  const height = source.height * scale

  // Match the centered object-fit placement so the visible slices and image agree.
  return { x: frame.x + (frame.width - width) / 2, y: frame.y + (frame.height - height) / 2, width, height }
}

/** @param {HTMLImageElement} source @param {Plane} image */
function samplePortrait(source, image) {
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = Math.max(1, Math.round(canvas.width * source.naturalHeight / source.naturalWidth))
  const context = canvas.getContext('2d')
  if (!context) return (/** @type {number} */ x, /** @type {number} */ y) => (
    x >= image.x && x < image.x + image.width && y >= image.y && y < image.y + image.height
  )
  const { width, height } = canvas
  context.drawImage(source, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)

  return (/** @type {number} */ x, /** @type {number} */ y) => {
    const column = Math.floor((x - image.x) / image.width * width)
    const row = Math.floor((y - image.y) / image.height * height)
    return column >= 0 && column < width && row >= 0 && row < height && data[(row * width + column) * 4 + 3] > 40
  }
}

/** @param {WallLayout} layout @param {Plane | null} image */
function makeCells(layout, image) {
  const { columns, rows, pitch, size, top, portrait, copy } = layout
  const beside = portrait.x >= copy.x + copy.width
  const seam = beside
    ? (portrait.x + copy.x + copy.width) / 2
    : (portrait.y + portrait.height + copy.y) / 2

  return Array.from({ length: columns * rows }, (_, index) => {
    const x = index % columns * pitch
    const y = top + Math.floor(index / columns) * pitch
    const slice = image &&
      x < image.x + image.width && x + size > image.x &&
      y < image.y + image.height && y + size > image.y
    return {
      x,
      y,
      portrait: Boolean(slice) || (beside ? x + size / 2 >= seam : y + size / 2 <= seam),
      feather: Boolean(slice && y + size > image.y + image.height * 0.91),
      slice: slice ? /** @type {WallStyle} */ ({
        '--slice-x': `${image.x - x}px`,
        '--slice-y': `${image.y - y}px`,
      }) : undefined,
    }
  })
}

/** @param {WallLayout} layout */
function makeSchedule(layout) {
  const { columns, rows, width, depth, pitch, size, top, portrait, copy, heading } = layout
  // On wider walls, shorten each flip so fewer slabs turn at the same time.
  // The same normalized sweep and scroll bounds still apply to the entire grid.
  const wideRatio = depth ? gsap.utils.clamp(0, 1, (width - 1440) / 480) : 0
  const tileTurn = gsap.utils.interpolate(STANDARD_TILE_TURN, WIDE_TILE_TURN, wideRatio)
  const lastStart = LAST_TILE_END - tileTurn
  const diagonalAt = (/** @type {number} */ column, /** @type {number} */ row) => (
    ((columns - 1 - column) / Math.max(1, columns - 1) + row / Math.max(1, rows - 1)) / 2
  )
  const canHoldText = depth && copy.x < portrait.x && copy.y < portrait.y + portrait.height
  const headingColumn = (heading.x + heading.width / 2 - size / 2) / pitch
  const headingRow = (heading.y + heading.height / 2 - top - size / 2) / pitch
  const textHold = canHoldText ? gsap.utils.clamp(
    COPY_WINDOWS.headline[0], COPY_WINDOWS.headline[1],
    diagonalAt(headingColumn, headingRow) * lastStart + tileTurn / 2,
  ) : null
  // power2.inOut is cubic at the threshold, so the face moves by 180 * 4 * t³.
  const prepareOffset = tileTurn * Math.cbrt(FLAT_ANGLE / (4 * 180)) - SLOT_LEAD
  const tiles = Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const start = diagonalAt(column, row) * lastStart
    const textSide = canHoldText && column * pitch + size <= portrait.x
    return { index, row, column, start, slot: -1, textSide }
  })
  const heldTiles = textHold === null ? [] : tiles.flatMap(({ index, row, column, start, textSide }) => {
    if (!textSide || textHold <= start || textHold >= start + tileTurn) return []
    const angle = 180 * easeTurn((textHold - start) / tileTurn)
    return angle > FLAT_ANGLE && angle < 180 - FLAT_ANGLE ? [{ index, x: column * pitch, y: top + row * pitch, angle }] : []
  })
  const availableAfter = /** @type {number[]} */ ([])
  if (layout.depth) {
    // Tiles with non-overlapping turn times can reuse the same three rendered faces.
    for (const tile of [...tiles].sort((a, b) => a.start - b.start)) {
      const reusable = availableAfter.findIndex(end => end <= tile.start + prepareOffset)
      tile.slot = reusable < 0 ? availableAfter.length : reusable
      availableAfter[tile.slot] = tile.start + tileTurn - prepareOffset
    }
  }
  return { tiles, tileTurn, prepareOffset, slotCount: availableAfter.length, textHold: heldTiles.length ? textHold : null, heldTiles }
}

/**
 * @param {{
 *   sectionRef: import('react').RefObject<HTMLElement | null>,
 *   introRef: import('react').RefObject<HTMLDivElement | null>,
 *   portraitRef: import('react').RefObject<HTMLElement | null>,
 *   portrait: PortraitAsset | null,
 *   scrubEnabled: boolean,
 *   onSettled: (settled: boolean) => void
 * }} props
 */
export default function AboutTileWall({ sectionRef, introRef, portraitRef, portrait, scrubEnabled, onSettled }) {
  const gridRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const turnLayerRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const textPoseRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const wallRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const portraitLayerRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const liftsRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const geometryKey = useRef(/** @type {string | null} */ (null))
  const triggerRef = useRef(/** @type {ScrollTrigger | null} */ (null))
  const resizeProgress = useRef(/** @type {number | null} */ (null))
  const hover = useRef({ enabled: false, clear: /** @type {(() => void) | null} */ (null) })
  const [layout, setLayout] = useState(/** @type {WallLayout | null} */ (null))
  const schedule = useMemo(() => layout && makeSchedule(layout), [layout])
  const image = layout && portraitBounds(layout.portrait, portrait)
  const frame = image ?? layout?.portrait

  useEffect(() => {
    const section = sectionRef.current
    const figure = portraitRef.current
    const intro = introRef.current
    if (!section || !figure || !intro) return

    const media = gsap.matchMedia()
    media.add({ desktop: DESKTOP, finePointer: FINE_POINTER, any: 'all' }, ({ conditions }) => {
      const desktop = Boolean(conditions?.desktop)
      const depth = desktop && Boolean(conditions?.finePointer)
      let timer = 0
      let viewportWidth = window.innerWidth
      const update = () => {
        const next = measure(section, figure, intro, desktop, depth)
        if (next.size <= 0) return
        if (next.key === geometryKey.current) {
          triggerRef.current?.refresh()
          return
        }
        resizeProgress.current = triggerRef.current?.animation?.totalProgress() ?? null
        geometryKey.current = next.key
        setLayout(next)
      }
      const schedule = () => {
        window.clearTimeout(timer)
        if (geometryKey.current === null) update()
        else timer = window.setTimeout(update, 120)
      }
      const resize = () => {
        const width = window.innerWidth
        if (desktop || width !== viewportWidth) schedule()
        viewportWidth = width
      }
      const observer = new ResizeObserver(schedule)
      observer.observe(section)
      observer.observe(figure)
      observer.observe(intro)
      window.addEventListener('resize', resize, { passive: true })
      schedule()
      return () => {
        observer.disconnect()
        window.clearTimeout(timer)
        window.removeEventListener('resize', resize)
      }
    })
    return () => media.revert()
  }, [introRef, portraitRef, sectionRef])

  useLayoutEffect(() => {
    if (!layout || !schedule || !scrubEnabled) return
    const section = sectionRef.current
    const intro = introRef.current
    const grid = gridRef.current
    const wall = wallRef.current
    const turnLayer = turnLayerRef.current
    if (!section || !intro || !grid || !wall) return
    const light = section.querySelector('.about-wall__portrait-light')
    const portraitLayer = portraitLayerRef.current
    const lifts = liftsRef.current
    const lines = intro.querySelectorAll('[data-about-line]')
    const { pitch, size, top: gridTop, desktop, depth } = layout
    const { tileTurn, prepareOffset, textHold } = schedule
    const textPose = textPoseRef.current
    const sectionBox = section.getBoundingClientRect()
    const stacked = layout.copy.y >= layout.portrait.y + layout.portrait.height
    const turns = schedule.tiles.map((tile) => {
      const cell = grid.children[tile.index]
      const rotor = cell.firstElementChild
      return {
        ...tile,
        cell,
        rotor: rotor instanceof HTMLElement ? rotor : null,
        slice: /** @type {HTMLElement | null} */ (cell.querySelector('.about-wall__settled-slice')),
        x: tile.column * pitch,
        y: gridTop + tile.row * pitch,
        rotationY: 0,
        paintedAngle: 0,
      }
    })
    const slots = Array.from(turnLayer?.children ?? []).flatMap((node) => {
      const rotor = node.firstElementChild
      const face = node.querySelector('.about-wall__slab-face')
      if (!(node instanceof HTMLElement && rotor instanceof HTMLElement && face instanceof HTMLElement)) return []
      return [{
        node, rotor, face,
        index: -1, angle: -1, active: false, facingBack: false,
      }]
    })
    const observer = turnLayer && new IntersectionObserver(([entry]) => {
      turnLayer.toggleAttribute('data-near-viewport', entry.isIntersecting)
    }, { rootMargin: '100px 0px' })
    if (observer) observer.observe(section)
    const usedSlots = new Uint8Array(slots.length)
    const scheduledTurns = depth ? [...turns].sort((a, b) => a.start - b.start) : []
    const portraitTurns = scheduledTurns.filter(turn => turn.slice)
    const hoverGate = hover.current
    const context = gsap.context(() => {
      const timeline = gsap.timeline({ paused: true })
      const wave = { progress: 0 }
      timeline.to(wave, { progress: 1, duration: 1, ease: 'none' }, 0)
      // Tween numbers so the first flip never needs to read or parse a tile's computed transform.
      timeline.to(turns, {
        rotationY: 180, duration: tileTurn, ease: 'power2.inOut', stagger: (index) => turns[index].start,
      }, 0)

      let previousEntrance = 0
      for (const line of lines) {
        const box = line.getBoundingClientRect()
        const left = box.left - sectionBox.left
        const top = box.top - sectionBox.top
        const crossing = turns.filter(({ x, y }) => (
          x + size > left && x < left + box.width &&
          y + size > top && y < top + box.height
        )).map(({ start }) => start + tileTurn * 0.52).sort((a, b) => a - b)
        const stage = /** @type {keyof typeof COPY_WINDOWS} */ (line.getAttribute('data-about-line'))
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

      if (light && !desktop) {
        timeline.fromTo(light, {
          xPercent: 100, yPercent: -20,
        }, {
          xPercent: -100, yPercent: 20, duration: 0.46, ease: 'sine.inOut', immediateRender: false,
        }, 0.28)
        timeline.to(light, { opacity: 0.46, duration: 0.14, ease: 'sine.out' }, 0.34)
        timeline.to(light, { opacity: 0, duration: 0.17, ease: 'sine.inOut' }, 0.57)
      }
      if (portraitLayer) timeline.to(portraitLayer, { opacity: 1, duration: 0.1, ease: 'sine.inOut' }, 0.825)
      timeline.to(wall, {
        autoAlpha: 0, duration: 0.065, ease: 'sine.inOut',
      }, SETTLED_AT - 0.065)
      if (lifts) timeline.to(lifts, { opacity: 1, duration: 0.035, ease: 'sine.inOut' }, SETTLED_AT - 0.035)

      let lastSettled = /** @type {boolean | null} */ (null)
      let sectionTop = sectionBox.top + window.scrollY
      let viewportHeight = window.innerHeight
      let refreshProgress = /** @type {number | null} */ (null)
      let ready = false
      let firstTurn = 0
      let lastTurn = 0
      let openPortraitTiles = 0
      let textHeld = false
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
        const holdText = textHold !== null && progress >= textHold
        if (textHeld !== holdText) {
          textPose?.toggleAttribute('data-held', holdText)
          textHeld = holdText
        }
        const trigger = triggerRef.current
        const scroll = trigger?.scroll() ?? window.scrollY
        syncHover(trigger ? progressAtScroll(trigger, scroll) : progress)
        const viewportTop = scroll - sectionTop
        const viewportBottom = viewportTop + viewportHeight
        if (!depth) {
          for (const turn of turns) {
            if (!turn.rotor || turn.paintedAngle === turn.rotationY) continue
            // Keep settled states current, but skip rotating tiles outside the viewport.
            // The extra row includes perspective and room for mobile browser chrome.
            if (turn.rotationY > 0 && turn.rotationY < 180 &&
                (turn.y + size * 2 < viewportTop || turn.y - size > viewportBottom)) continue
            turn.rotor.style.transform = `rotateY(${turn.rotationY}deg)`
            turn.paintedAngle = turn.rotationY
          }
          return
        }
        // Allow for the beveled edge and up to two frames of scroll travel.
        const overscan = Math.min(size / 2, Math.max(12, Math.abs(trigger?.getVelocity() ?? 0) / 30))
        const after = progress - (tileTurn - prepareOffset)
        const before = progress - prepareOffset
        // The tiles are time-ordered. Move both boundaries with the scrub in either direction.
        while (firstTurn < scheduledTurns.length && scheduledTurns[firstTurn].start <= after) firstTurn += 1
        while (firstTurn > 0 && scheduledTurns[firstTurn - 1].start > after) firstTurn -= 1
        while (lastTurn < scheduledTurns.length && scheduledTurns[lastTurn].start < before) lastTurn += 1
        while (lastTurn > 0 && scheduledTurns[lastTurn - 1].start >= before) lastTurn -= 1

        usedSlots.fill(0)
        for (let cursor = firstTurn; cursor < lastTurn; cursor += 1) {
          const { x, y, slice, rotationY, index, textSide, slot: slotIndex } = scheduledTurns[cursor]
          if (textHeld && textSide) continue
          if (y + size + overscan <= viewportTop || y - overscan >= viewportBottom) continue
          const slot = slots[slotIndex]
          if (slot.index !== index) {
            // Placement and rotation share one layer, with placement fixed for the whole turn.
            slot.rotor.style.translate = `${x}px ${y}px calc(-1 * var(--slab-half))`
            slot.node.dataset.slice = String(Boolean(slice))
            if (slice) {
              slot.face.style.cssText = slice.style.cssText
              slot.face.dataset.feather = slice.dataset.feather
            }
            slot.index = index
          }
          // On the edge-on frame, switch the same surface to the side facing the viewer.
          const facingBack = Boolean(slice) && rotationY >= 90
          if (slot.facingBack !== facingBack) {
            slot.face.toggleAttribute('data-facing-back', facingBack)
            slot.facingBack = facingBack
          }
          // Below this angle the projected face is still flush to within a pixel.
          const active = rotationY > FLAT_ANGLE && rotationY < 180 - FLAT_ANGLE
          usedSlots[slotIndex] = Number(active)
          if ((active || slot.angle < 0) && slot.angle !== rotationY) {
            slot.rotor.style.transform = `perspective(760px) rotateY(${rotationY}deg)`
            slot.angle = rotationY
          }
        }
        while (openPortraitTiles < portraitTurns.length && portraitTurns[openPortraitTiles].rotationY >= 180 - FLAT_ANGLE) {
          portraitTurns[openPortraitTiles].cell.classList.add('is-open')
          openPortraitTiles += 1
        }
        while (openPortraitTiles > 0 && portraitTurns[openPortraitTiles - 1].rotationY < 180 - FLAT_ANGLE) {
          openPortraitTiles -= 1
          portraitTurns[openPortraitTiles].cell.classList.remove('is-open')
        }
        slots.forEach((slot, index) => {
          const active = Boolean(usedSlots[index])
          if (slot.active === active) return
          slot.active = active
          slot.node.classList.toggle('is-angled', active)
        })
      }

      timeline.eventCallback('onUpdate', update)
      /** @param {ScrollTrigger} trigger @param {number} rendered */
      function resumeScrub(trigger, rendered) {
        const target = progressAtScroll(trigger, trigger.scroll())
        timeline.totalProgress(rendered, true)
        if (Math.abs(rendered - target) > 0.000001) {
          trigger.getTween()?.resetTo('totalProgress', target, rendered)
        }
        update()
      }

      const trigger = ScrollTrigger.create({
        id: 'about-reveal',
        animation: timeline,
        trigger: section,
        start: desktop ? 'top 55%' : 'top 85%',
        end: desktop ? 'center center' : 'center 46%',
        scrub: 0.6,
        invalidateOnRefresh: true,
        onUpdate: (self) => syncHover(self.progress),
        onRefreshInit: () => {
          if (ready) refreshProgress = timeline.totalProgress()
        },
        onRefresh: (self) => {
          sectionTop = section.getBoundingClientRect().top + self.scroll()
          viewportHeight = window.innerHeight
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
      triggerRef.current = null
      observer?.disconnect()
      turnLayer?.removeAttribute('data-near-viewport')
      textPose?.removeAttribute('data-held')
      for (const { cell } of portraitTurns) cell.classList.remove('is-open')
      if (!depth) {
        for (const { rotor } of turns) rotor?.style.removeProperty('transform')
      }
      for (const { node, rotor, face } of slots) {
        node.classList.remove('is-angled')
        face.removeAttribute('data-facing-back')
        rotor.style.removeProperty('translate')
        rotor.style.removeProperty('transform')
      }
      context.revert()
    }
  }, [introRef, layout, onSettled, schedule, scrubEnabled, sectionRef])

  useEffect(() => {
    if (!scrubEnabled || !layout) return
    const section = sectionRef.current
    const source = portraitRef.current?.querySelector('img')
    const image = portraitBounds(layout.portrait, portrait)
    if (!section || !image || !source) return

    const { columns, rows, pitch, top } = layout
    const media = window.matchMedia(HOVER)
    const hoverGate = hover.current
    const lifts = Array.from(liftsRef.current?.querySelectorAll('.about-wall__lift') ?? []).flatMap((root) => {
      const recess = root.querySelector('.about-wall__recess')
      const block = root.querySelector('.about-wall__block')
      const slice = root.querySelector('.about-wall__slice')
      return recess && block && slice ? [{ root, recess, block, slice, index: -1, active: false }] : []
    })
    const neutral = { z: 0, rotationX: 0, rotationY: 0, transformPerspective: 650, opacity: 0 }
    const easing = { ease: 'power2.out', overwrite: true }
    let contains = /** @type {ReturnType<typeof samplePortrait> | undefined} */ (undefined)
    let activeIndex = -1
    let frame = 0
    let pointerX = 0
    let pointerY = 0

    /** @param {number} index */
    function showTile(index) {
      if (index === activeIndex || !image) return
      activeIndex = index
      for (const slot of lifts) {
        if (!slot.active || slot.index === index) continue
        slot.active = false
        gsap.to(slot.recess, { ...easing, opacity: 0, duration: 0.26 })
        gsap.to(slot.block, { ...easing, ...neutral, duration: 0.26 })
      }
      if (index < 0) return

      const slot = lifts.find(item => item.index === index) ??
        lifts.find(item => !item.active && !gsap.isTweening(item.block)) ??
        lifts.find(item => !item.active)
      if (!slot) return
      const x = index % columns * pitch
      const y = top + Math.floor(index / columns) * pitch
      if (slot.index !== index) {
        gsap.killTweensOf([slot.recess, slot.block])
        gsap.set(slot.root, { x, y, '--lift-surface-x': `${-x}px`, '--lift-surface-y': `${-y}px` })
        gsap.set(slot.recess, { opacity: 0 })
        gsap.set(slot.block, neutral)
        gsap.set(slot.slice, { backgroundPosition: `${image.x - x}px ${image.y - y}px`, maskPosition: `0 ${image.y - y}px` })
        slot.index = index
      }
      gsap.to(slot.recess, { ...easing, opacity: 1, duration: 0.2 })
      gsap.to(slot.block, { ...easing, z: 11, rotationX: -4, rotationY: 5, opacity: 1, duration: 0.24 })
      slot.active = true
    }

    function clear() {
      window.cancelAnimationFrame(frame)
      frame = 0
      showTile(-1)
    }

    function update() {
      frame = 0
      if (!hoverGate.enabled || !section || !source || !image) return
      const rect = section.getBoundingClientRect()
      const x = pointerX - rect.left
      const y = pointerY - rect.top
      contains ??= samplePortrait(source, image)
      if (!contains(x, y)) {
        showTile(-1)
        return
      }

      const column = Math.max(0, Math.min(columns - 1, Math.floor((x + GAP / 2) / pitch)))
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
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    section.addEventListener('pointermove', move, { passive: true })
    hoverGate.clear = clear
    section.addEventListener('pointerleave', clear)
    section.addEventListener('pointercancel', clear)
    window.addEventListener('scroll', clear, { passive: true })
    media.addEventListener('change', clear)
    return () => {
      section.removeEventListener('pointermove', move)
      section.removeEventListener('pointerleave', clear)
      section.removeEventListener('pointercancel', clear)
      window.removeEventListener('scroll', clear)
      media.removeEventListener('change', clear)
      hoverGate.clear = null
      window.cancelAnimationFrame(frame)
      for (const { recess, block } of lifts) {
        gsap.killTweensOf([recess, block])
        gsap.set([recess, block], { opacity: 0 })
      }
    }
  }, [layout, portrait, portraitRef, scrubEnabled, sectionRef])

  if (!layout) return null
  const cells = scrubEnabled ? makeCells(layout, frame ?? null) : []

  return (
    <div
      className="about-wall"
      data-mapped={Boolean(image)}
      style={/** @type {WallStyle} */ ({
        '--wall-columns': layout.columns,
        '--wall-rows': layout.rows,
        '--wall-square': `${layout.size}px`,
        '--wall-pitch': `${layout.pitch}px`,
        '--wall-top': `${layout.top}px`,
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
      {scrubEnabled && (
        <div ref={wallRef} className="about-wall__tiles">
          <div className="about-wall__seams" />
          <div ref={gridRef} className="about-wall__grid">
            {cells.map(({ x, y, portrait: isPortrait, feather, slice }, index) => (
              <div key={index} className="about-wall__tile" data-portrait={isPortrait} style={/** @type {WallStyle} */ ({ '--tile-x': `${-x}px`, '--tile-y': `${-y}px` })}>
                {!layout.depth && (
                  <div className="about-wall__rotor">
                    <div className="about-wall__face about-wall__front" />
                    <div className="about-wall__face about-wall__back">
                      {slice && <span className="about-wall__slice" data-feather={feather} style={slice} />}
                    </div>
                  </div>
                )}
                {slice && layout.depth && <span className="about-wall__slice about-wall__settled-slice" data-feather={feather} style={slice} />}
              </div>
            ))}
          </div>
          {layout.depth && schedule && (
            <div ref={turnLayerRef} className="about-wall__turn-layer">
              {Array.from({ length: schedule.slotCount }, (_, index) => (
                <div key={index} className="about-wall__tile about-wall__turn-slot">
                  <div className="about-wall__rotor">
                    <div className="about-wall__face about-wall__slab-face">
                      <span className="about-wall__slice" data-feather="true" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {scrubEnabled && Boolean(schedule?.heldTiles.length) && (
        <div ref={textPoseRef} className="about-wall__text-pose">
          {schedule?.heldTiles.map(({ index, x, y, angle }) => (
            <div key={index} className="about-wall__tile about-wall__turn-slot is-angled" data-slice="false">
              <div className="about-wall__rotor" style={{
                translate: `${x}px ${y}px calc(-1 * var(--slab-half))`,
                transform: `perspective(760px) rotateY(${angle}deg)`,
              }}>
                <div className="about-wall__face about-wall__slab-face" />
              </div>
            </div>
          ))}
        </div>
      )}
      {frame && (
        <div
          ref={portraitLayerRef}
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
      {frame && scrubEnabled && (
        <div
          className="about-wall__portrait-mask"
          style={/** @type {WallStyle} */ ({
            left: frame.x,
            top: frame.y,
            width: frame.width,
            height: frame.height,
            '--portrait-grid-x': `${-frame.x}px`,
            '--portrait-grid-y': `${layout.top - frame.y}px`,
          })}
        >
          <div className="about-wall__portrait-grid-mask">
            <div className="about-wall__portrait-light" />
          </div>
        </div>
      )}
    </div>
  )
}
