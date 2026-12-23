// Section height and copy fit of the About scene. This stays in the page bundle, apart from the
// WebGL wall, so the section has its final size long before the wall is loaded.

export const GAP = 3.5
const MIN_COPY_FIT = 0.6
/** Share of the copy width that text fills in the headline, bio and details blocks. */
const COPY_REACH = [0.62, 0.95, 0.94]
/** Light behind the portrait: centre and radii, as shares of the figure. */
const LIGHT = { x: 0.5, y: 0.34, rx: 0.72, ry: 0.62 }

/** @typedef {ReturnType<typeof measure>} WallLayout */

/** Everything a measurement depends on. @param {HTMLElement[]} nodes */
export function sizesOf(nodes) {
  return [
    window.innerWidth, window.innerHeight, window.devicePixelRatio * 100,
    ...nodes.flatMap((node) => {
      const { width, height } = node.getBoundingClientRect()
      return [width, height]
    }),
  ]
}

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
export function measure(section, content, figure, intro, desktop = false, scrubEnabled = true, targetDesktop = 94, targetMobile = 74) {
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
  // The page paints this light and the turning portrait tiles repeat it, so both take it from here.
  const light = {
    x: portrait.x + portrait.width * LIGHT.x,
    y: portrait.y + portrait.height * LIGHT.y,
    rx: portrait.width * LIGHT.rx,
    ry: portrait.height * LIGHT.ry,
  }
  const measured = sizesOf([section, content, figure, intro])
  // Blocks the cubes dim behind. Each ends where its longest line can end (the role line is typed
  // live), so cubes in the free space beside the text keep their light.
  const copyBlocks = [...intro.children].map((node, i) => {
    const block = box(/** @type {HTMLElement} */ (node))
    return { ...block, width: block.width * (COPY_REACH[i] ?? 1) }
  })
  section.style.setProperty('--light-at', `${light.x.toFixed(1)}px ${light.y.toFixed(1)}px`)
  section.style.setProperty('--light-size', `${light.rx.toFixed(1)}px ${light.ry.toFixed(1)}px`)
  const viewportHeight = window.innerHeight
  // Section links land with the section centred, so the overflow is shared by top and bottom.
  if (scrubEnabled) section.style.scrollMarginTop = `${Math.min(0, (viewportHeight - height) / 2)}px`
  else section.style.removeProperty('scroll-margin-top')
  const key = [Number(desktop), Number(scrubEnabled), target, fit, width, height, desktop ? viewportHeight : 0, window.devicePixelRatio, left, top, ...Object.values(portrait), ...Object.values(copy)]
    .map((value) => value.toFixed(2)).join(':')

  return {
    width, height, columns, rows, size, pitch, left, top,
    portrait, light, copy, copyBlocks, viewportHeight, desktop, appliedHeight, measured, key,
  }
}
