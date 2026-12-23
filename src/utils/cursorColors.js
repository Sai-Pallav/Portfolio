const NATIVE_CURSOR_TARGETS = '[data-custom-cursor-ignore], input, textarea, select, iframe, [contenteditable]:not([contenteditable="false"])'
const INTERACTIVE_TARGETS = 'a, button, [role="button"], input, textarea, select'
const TEXT_TARGETS = 'p, span, h1, h2, h3, h4, h5, h6, li, label, code, pre, blockquote'
const SCROLLABLE_OVERFLOW = /^(auto|scroll|hidden|overlay)$/

let textBounds = new WeakMap()
let portraitBounds = new WeakMap()
let scrollerOffsets = new WeakMap()
const viewportOffset = { x: 0, y: 0, stale: true, scroller: /** @type {Element | null} */ (null) }

export function classifyCursorTarget(target) {
  if (!(target instanceof Element) || target.closest(NATIVE_CURSOR_TARGETS)) return null
  const control = target.closest(INTERACTIVE_TARGETS)
  return {
    text: control ? null : target.closest(TEXT_TARGETS),
    interactive: Boolean(control || target.closest('svg, [class*="icon"]')),
    portrait: target.closest('[data-portal-portrait]'),
  }
}

export function clearCursorCache() {
  textBounds = new WeakMap()
  portraitBounds = new WeakMap()
  scrollerOffsets = new WeakMap()
  updateCursorScroll(window)
}

/**
 * Only marks the offset: reading a scroll position inside a scroll event makes the browser finish
 * style and layout on the spot. The next hover check reads it.
 */
export function updateCursorScroll(target) {
  if (target === window || target === document || target === document.scrollingElement) {
    viewportOffset.stale = true
    return
  }

  const offset = scrollerOffsets.get(target)
  if (offset) offset.stale = true
}

function readOffset(offset) {
  if (!offset.stale) return
  offset.stale = false
  offset.x = offset.scroller ? offset.scroller.scrollLeft : window.scrollX
  offset.y = offset.scroller ? offset.scroller.scrollTop : window.scrollY
}

// Capture the relevant scroll offsets once. Fixed UI stays stable during page
// scroll, while a nested scroller moves the text inside it independently.
function getScrollSpace(element) {
  const offsets = []
  let followsViewport = true
  for (let node = element; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    const styles = window.getComputedStyle(node)
    if (SCROLLABLE_OVERFLOW.test(styles.overflowX) || SCROLLABLE_OVERFLOW.test(styles.overflowY)) {
      let offset = scrollerOffsets.get(node)
      if (!offset) {
        offset = { x: 0, y: 0, stale: true, scroller: node }
        scrollerOffsets.set(node, offset)
      }
      offsets.push(offset)
    }
    if (styles.position === 'fixed') {
      followsViewport = false
      break
    }
  }
  if (followsViewport) offsets.push(viewportOffset)
  return { offsets, x: 0, y: 0 }
}

function updateScrollSpace(space) {
  let x = 0
  let y = 0
  for (const offset of space.offsets) {
    readOffset(offset)
    x += offset.x
    y += offset.y
  }
  space.x = x
  space.y = y
}

/**
 * Retrieves the bounding rect of the portrait element, caching it to
 * avoid layout thrashing during mouse movements.
 * @param {Element | null} el
 * @returns {{ left: number, top: number, width: number, height: number } | null}
 */
export function getPortraitRect(el) {
  if (!el) return null
  let bounds = portraitBounds.get(el)
  if (!bounds) {
    const space = getScrollSpace(el)
    updateScrollSpace(space)
    const rect = el.getBoundingClientRect()
    bounds = { space, left: rect.left + space.x, top: rect.top + space.y, width: rect.width, height: rect.height }
    portraitBounds.set(el, bounds)
  }
  updateScrollSpace(bounds.space)
  return {
    left: bounds.left - bounds.space.x,
    top: bounds.top - bounds.space.y,
    width: bounds.width,
    height: bounds.height,
  }
}

/**
 * Checks if the cursor is exactly over text lines.
 * Uses getClientRects() on the text container to get precise bounding boxes for each
 * line of text, preventing cursor flickering/shrinking in the spaces between words.
 * Stores padded line bounds in document space and samples cached scroll offsets.
 */
export function isCursorOverText(container, x, y) {
  if (!container) return false

  let bounds = textBounds.get(container)
  if (!bounds) {
    if (!container.textContent.trim()) return false
    const space = getScrollSpace(container)
    updateScrollSpace(space)
    const range = document.createRange()
    range.selectNodeContents(container)
    const rects = range.getClientRects()
    const lines = new Float64Array(rects.length * 4)
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    const padding = 5
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i]
      const l = rect.left + space.x - padding
      const t = rect.top + space.y - padding
      const r = rect.right + space.x + padding
      const b = rect.bottom + space.y + padding
      lines[i * 4] = l
      lines[i * 4 + 1] = t
      lines[i * 4 + 2] = r
      lines[i * 4 + 3] = b
      left = Math.min(left, l)
      top = Math.min(top, t)
      right = Math.max(right, r)
      bottom = Math.max(bottom, b)
    }
    bounds = { space, lines, left, top, right, bottom }
    textBounds.set(container, bounds)
  }

  const { space, lines, left, top, right, bottom } = bounds
  updateScrollSpace(space)
  const docX = x + space.x
  const docY = y + space.y
  if (docX < left || docX > right || docY < top || docY > bottom) return false
  for (let i = 0; i < lines.length; i += 4) {
    if (docX >= lines[i] && docX <= lines[i + 2] &&
        docY >= lines[i + 1] && docY <= lines[i + 3]) {
      return true
    }
  }

  return false
}
